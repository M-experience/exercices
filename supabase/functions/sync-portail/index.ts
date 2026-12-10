// Fonction « sync-portail » d'Exercices : lit la base du Portail EDM (fonction exercices_export, lecture seule)
// et met à jour la liste des inscrits (roster), les classes du portail et leurs listes d'élèves.
// Ne crée aucun compte et ne supprime personne : les personnes sorties du portail sont signalées (roster.gone).
// Appel : chaque nuit (en-tête x-cron-secret) ou par l'administrateur (session admin).
// Secrets : PORTAIL_URL, PORTAIL_KEY (clé publique du portail), PORTAIL_TOKEN, CRON_SECRET ; SMTP_* pour les invitations.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { appUrl, env, loadConfig, render, send, mailer } from "./mail.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  await loadConfig(db);
  let actor: string | null = null;
  const cron = !!env("CRON_SECRET") && req.headers.get("x-cron-secret") === env("CRON_SECRET");
  if (!cron) {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(token);
    if (!u?.user) return json(401, { error: "Session invalide" });
    const { data: me } = await db.from("profiles").select("role, active").eq("id", u.user.id).single();
    if (me?.role !== "admin" || !me.active) return json(403, { error: "Réservé à l'administrateur" });
    actor = u.user.id;
  }
  let body: any = {};
  try { body = await req.json(); } catch { /* vide */ }
  const { data: st } = await db.from("app_settings").select("value").eq("key", "sync").maybeSingle();
  const settings = st?.value || {};
  if (cron && settings.auto === false) return json(200, { skipped: "synchronisation automatique désactivée" });

  // 1. lecture du portail
  const r = await fetch(`${env("PORTAIL_URL")}/rest/v1/rpc/exercices_export`, {
    method: "POST",
    headers: { apikey: env("PORTAIL_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: env("PORTAIL_TOKEN") }),
  });
  if (!r.ok) return json(502, { error: `Portail injoignable (${r.status}) : ${(await r.text()).slice(0, 200)}` });
  const exp = await r.json();
  const runAt = new Date().toISOString();

  // 2. classes du portail
  const classRows = (exp.classes || []).map((c: any) => ({
    portal_key: c.id, name: [c.annee_etude, c.nom].filter(Boolean).join(" "), year: c.annee_scolaire,
    semestre: c.semestre, annee_etude: c.annee_etude, source: "portail",
  }));
  if (classRows.length) {
    const { error } = await db.from("classes").upsert(classRows, { onConflict: "portal_key" });
    if (error) return json(500, { error: "classes : " + error.message });
  }
  const { data: cls } = await db.from("classes").select("id, portal_key").eq("source", "portail");
  const byKey: Record<string, string> = {};
  (cls || []).forEach((c: any) => (byKey[c.portal_key] = c.id));

  // 3. inscrits
  const people = (exp.personnes || []).filter((p: any) => p.email && p.role);
  const { data: before } = await db.from("roster").select("email, source");
  const known = new Set((before || []).map((x: any) => x.email));
  const rosterRows = people.map((p: any) => ({
    email: p.email.toLowerCase(), full_name: [p.prenom, p.nom].filter(Boolean).join(" ").trim(), role: p.role,
    promotion: p.promotion, etablissement: p.etablissement || "EDM", source: "portail", portal_id: p.portal_id,
    synced_at: runAt, gone: false,
  }));
  for (let i = 0; i < rosterRows.length; i += 200) {
    const { error } = await db.from("roster").upsert(rosterRows.slice(i, i + 200), { onConflict: "email" });
    if (error) return json(500, { error: "roster : " + error.message });
  }

  // 4. listes d'élèves des classes du portail (roster_classes, et enrollments pour les comptes existants)
  const portalClassIds = Object.values(byKey);
  const rc: { email: string; class_id: string }[] = [];
  people.forEach((p: any) => (p.classes || []).forEach((c: any) => byKey[c.id] && rc.push({ email: p.email.toLowerCase(), class_id: byKey[c.id] })));
  if (portalClassIds.length) await db.from("roster_classes").delete().in("class_id", portalClassIds);
  for (let i = 0; i < rc.length; i += 500) {
    const { error } = await db.from("roster_classes").upsert(rc.slice(i, i + 500), { onConflict: "email,class_id" });
    if (error) return json(500, { error: "roster_classes : " + error.message });
  }
  const { data: profs } = await db.from("profiles").select("id, email, source");
  const pid: Record<string, string> = {};
  (profs || []).forEach((p: any) => (pid[p.email] = p.id));
  const enr = rc.filter((x) => pid[x.email]).map((x) => ({ class_id: x.class_id, student_id: pid[x.email], status: "actif" }));
  let enrolled = 0;
  for (let i = 0; i < enr.length; i += 500) {
    const { data, error } = await db.from("enrollments").upsert(enr.slice(i, i + 500), { onConflict: "class_id,student_id", ignoreDuplicates: true }).select("student_id");
    if (!error) enrolled += (data || []).length;
  }
  // comptes existants reconnus comme venant du portail (l'activation reste à la main de l'admin)
  const portalEmails = rosterRows.map((x: any) => x.email).filter((e: string) => pid[e]);
  if (portalEmails.length) await db.from("profiles").update({ source: "portail" }).in("email", portalEmails);
  // enseignants du portail : rôle enseignant (sans jamais rétrograder un admin)
  const teacherEmails = rosterRows.filter((x: any) => x.role === "enseignant" && pid[x.email]).map((x: any) => x.email);
  if (teacherEmails.length) await db.from("profiles").update({ role: "enseignant" }).in("email", teacherEmails).eq("role", "etudiant");

  // 5. personnes sorties du portail : signalées
  const { data: goneRows } = await db.from("roster").update({ gone: true }).eq("source", "portail").lt("synced_at", runAt).eq("gone", false).select("email");

  // 6. invitations des nouveaux inscrits (si l'admin l'a choisi)
  const fresh = rosterRows.filter((x: any) => !known.has(x.email) && !pid[x.email]).map((x: any) => x.email);
  let invited = 0;
  if ((settings.invite_new || body.invite_new) && fresh.length && mailer()) {
    const { data: t } = await db.from("app_settings").select("value").eq("key", "mail_templates").maybeSingle();
    for (const e of fresh) { try { if (await send(e, render("portail", {}, appUrl() + "/", t?.value || {}))) invited++; } catch { /* suivant */ } }
  }

  const report = {
    at: runAt, by: cron ? "planifiée" : "admin", classes: classRows.length, personnes: rosterRows.length,
    nouveaux: fresh.length, inscriptions_ajoutees: enrolled, sortis: (goneRows || []).map((x: any) => x.email), invites: invited,
  };
  await db.from("app_settings").upsert({ key: "sync_last", value: report, updated_at: runAt });
  await db.from("activity").insert({ actor_id: actor, kind: "sync_portail", detail: report });
  return json(200, report);
});
