// Fonction « notify » d'Exercices : tous les courriels applicatifs.
// Elle ne fait pas confiance à l'appelant : chaque envoi est vérifié (droits sur la classe, le cours, la tentative).
// Appel : POST { kind, ... } avec la session de l'utilisateur ; ou en tâche planifiée avec l'en-tête x-cron-secret.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { appUrl, env, frDate, loadConfig, render, send, mailer } from "./mail.ts";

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
  let body: any = {};
  try { body = await req.json(); } catch { /* vide */ }
  const kind = String(body.kind || "");
  const base = appUrl();
  const { data: st } = await db.from("app_settings").select("value").eq("key", "mail_templates").maybeSingle();
  const tpl = st?.value || {};

  // ---- tâche planifiée : rappels J-2 ----
  if (kind === "rappels") {
    if (!env("CRON_SECRET") || req.headers.get("x-cron-secret") !== env("CRON_SECRET")) return json(401, { error: "refusé" });
    if (!mailer()) return json(200, { sent: 0, note: "SMTP non configuré" });
    return json(200, await rappels(db, base, tpl));
  }

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) return json(401, { error: "Session invalide" });
  const { data: me } = await db.from("profiles").select("id, email, full_name, role, active").eq("id", u.user.id).single();
  if (!me?.active) return json(403, { error: "Compte non activé" });
  const isAdmin = me.role === "admin";
  if (!mailer()) return json(200, { sent: 0, note: "SMTP non configuré : courriel non envoyé" });
  const teacherVars = { enseignant: me.full_name || me.email, enseignant_mail: me.email };

  const teaches = async (courseId: string) => {
    if (isAdmin) return true;
    const { data } = await db.from("course_teachers").select("teacher_id").eq("course_id", courseId).eq("teacher_id", me.id).maybeSingle();
    return !!data;
  };
  const teachesClass = async (classId: string) => {
    if (isAdmin) return true;
    const { data: c } = await db.from("classes").select("owner_course").eq("id", classId).single();
    if (c?.owner_course && await teaches(c.owner_course)) return true;
    const { data: cc } = await db.from("course_classes").select("course_id").eq("class_id", classId);
    for (const r of cc || []) if (await teaches(r.course_id)) return true;
    return false;
  };
  const classInfo = async (classId: string) => {
    const { data: c } = await db.from("classes").select("id, name").eq("id", classId).single();
    const { data: cc } = await db.from("course_classes").select("courses(title)").eq("class_id", classId);
    return { classe: c?.name || "", cours: (cc || []).map((r: any) => r.courses?.title).filter(Boolean).join(", ") || "Exercices" };
  };
  let sent = 0;
  const errors: string[] = [];
  const go = async (to: string, k: string, vars: Record<string, string>, link: string, replyTo?: string) => {
    try { if (await send(to, render(k, vars, link, tpl), replyTo)) sent++; } catch (e) { errors.push(to + " : " + String((e as Error).message || e)); }
  };

  try {
    if (kind === "invitations") {
      const ids: string[] = (body.ids || []).slice(0, 200);
      // invitations en attente, ou adressées à un compte existant (inscription directe, marquée utilisée à l'instant)
      const { data: invs } = await db.from("invitations").select("*").in("id", ids).or(`used_at.is.null,used_at.gt.${new Date(Date.now() - 10 * 60000).toISOString()}`);
      for (const inv of invs || []) {
        if (inv.invited_by !== me.id && !isAdmin && !(inv.class_id && await teachesClass(inv.class_id))) continue;
        const ci = inv.class_id ? await classInfo(inv.class_id) : { classe: "", cours: "Exercices" };
        const { data: exists } = await db.from("profiles").select("id").eq("email", inv.email.toLowerCase()).maybeSingle();
        await go(inv.email, exists ? "invitation_compte" : "invitation", { ...ci, ...teacherVars }, `${base}/#invitation-${inv.token}`, me.email);
        await db.from("invitations").update({ mailed_at: new Date().toISOString() }).eq("id", inv.id);
      }
    } else if (kind === "portail") {
      if (!isAdmin) return json(403, { error: "Réservé à l'administrateur" });
      const emails: string[] = (body.emails || []).slice(0, 500);
      for (const e of emails) await go(e, "portail", {}, base + "/");
    } else if (kind === "nouvel_exercice" || kind === "relance") {
      const { data: a } = await db.from("assignments").select("*, courses(title)").eq("id", body.assignment_id).single();
      if (!a || !(await teaches(a.course_id))) return json(403, { error: "Refusé" });
      const recipients = await assignmentStudents(db, a);
      const only: string[] | null = Array.isArray(body.student_ids) ? body.student_ids : null;
      const vars = { ...teacherVars, titre: a.title, cours: a.courses?.title || "", echeance_phrase: a.due_at ? ` À rendre ${frDate(a.due_at)}.` : "",
        message: body.message ? "\n\n" + String(body.message).slice(0, 1500) : "" };
      for (const s of recipients) if (!only || only.includes(s.id)) await go(s.email, kind, vars, `${base}/#exercice-${a.id}`, me.email);
      await db.from("activity").insert({ actor_id: me.id, kind: kind === "relance" ? "relance_envoyee" : "exercice_annonce", course_id: a.course_id, target_type: "assignment", target_id: a.id, detail: { envoyes: sent } });
    } else if (kind === "evaluation") {
      const ids: string[] = (body.attempt_ids || []).slice(0, 200);
      const { data: atts } = await db.from("attempts").select("id, student_id, assignment_id, assignments(title, course_id, courses(title)), evaluations(published_at)").in("id", ids);
      for (const t of atts || []) {
        const a: any = t.assignments;
        if (!a || !(await teaches(a.course_id))) continue;
        const ev: any = Array.isArray(t.evaluations) ? t.evaluations[0] : t.evaluations;
        if (!ev?.published_at) continue;
        const { data: s } = await db.from("profiles").select("email").eq("id", t.student_id).single();
        if (s?.email) await go(s.email, "evaluation", { ...teacherVars, titre: a.title, cours: a.courses?.title || "" }, `${base}/#tentative-${t.id}`, me.email);
      }
    } else if (kind === "inscription_acceptee") {
      if (!(await teachesClass(body.class_id))) return json(403, { error: "Refusé" });
      const ci = await classInfo(body.class_id);
      const { data: rows } = await db.from("enrollments").select("student_id, profiles(email)").eq("class_id", body.class_id).eq("status", "actif").in("student_id", (body.student_ids || []).slice(0, 200));
      for (const r of rows || []) { const e = (r as any).profiles?.email; if (e) await go(e, "inscription_acceptee", { ...ci, ...teacherVars }, base + "/", me.email); }
    } else if (kind === "inscription_a_valider") {
      // appelé par l'élève juste après son inscription par code : prévient les enseignants de la classe
      const { data: en } = await db.from("enrollments").select("class_id, joined_at").eq("student_id", me.id).eq("status", "a_valider")
        .gt("joined_at", new Date(Date.now() - 15 * 60000).toISOString());
      for (const e of en || []) {
        const ci = await classInfo(e.class_id);
        const { data: cc } = await db.from("course_classes").select("course_id").eq("class_id", e.class_id);
        const { data: cl } = await db.from("classes").select("owner_course").eq("id", e.class_id).single();
        const courseIds = [...(cc || []).map((r: any) => r.course_id), cl?.owner_course].filter(Boolean);
        const { data: tch } = await db.from("course_teachers").select("profiles(email)").in("course_id", courseIds);
        const to = [...new Set((tch || []).map((r: any) => r.profiles?.email).filter(Boolean))];
        for (const t of to) await go(t as string, "inscription_a_valider", { ...ci, personne: `${me.full_name || ""} <${me.email}>` }, `${base}/#cours`);
      }
    } else {
      return json(400, { error: "Type de courriel inconnu" });
    }
  } catch (e) {
    return json(500, { sent, error: String((e as Error).message || e) });
  }
  return json(200, { sent, errors });
});

// élèves concernés par une affectation (classes visées, ou toutes les classes du cours)
async function assignmentStudents(db: any, a: any) {
  const { data: ac } = await db.from("assignment_classes").select("class_id").eq("assignment_id", a.id);
  let classIds = (ac || []).map((r: any) => r.class_id);
  if (!classIds.length) {
    const { data: cc } = await db.from("course_classes").select("class_id").eq("course_id", a.course_id);
    classIds = (cc || []).map((r: any) => r.class_id);
  }
  if (!classIds.length) return [];
  const { data: en } = await db.from("enrollments").select("student_id, profiles(id, email, active, role)").in("class_id", classIds).eq("status", "actif");
  const seen = new Set<string>();
  return (en || []).map((r: any) => r.profiles).filter((p: any) => p?.active && p.email && !seen.has(p.id) && seen.add(p.id));
}

// rappels J-2 pour les affectations dont l'option est active (settings.rappel = true)
async function rappels(db: any, base: string, tpl: any) {
  const now = Date.now();
  const from = new Date(now + 36 * 3600000).toISOString(), to = new Date(now + 60 * 3600000).toISOString();
  const { data: as } = await db.from("assignments").select("*, courses(title, archived)").eq("published", true).gte("due_at", from).lt("due_at", to);
  let sent = 0;
  for (const a of as || []) {
    if (a.courses?.archived || !a.settings?.rappel) continue;
    const { data: done } = await db.from("activity").select("id").eq("kind", "rappel_envoye").eq("target_id", a.id).limit(1);
    if (done?.length) continue;
    const studs = await assignmentStudents(db, a);
    const { data: rendus } = await db.from("attempts").select("student_id").eq("assignment_id", a.id).in("status", ["rendue", "evaluee"]);
    const ok = new Set((rendus || []).map((r: any) => r.student_id));
    for (const s of studs) {
      if (ok.has(s.id)) continue;
      try { if (await send(s.email, render("rappel_echeance", { titre: a.title, cours: a.courses?.title || "", echeance: frDate(a.due_at) }, `${base}/#exercice-${a.id}`, tpl))) sent++; } catch { /* suivant */ }
    }
    await db.from("activity").insert({ kind: "rappel_envoye", course_id: a.course_id, target_type: "assignment", target_id: a.id, detail: { envoyes: sent } });
  }
  return { sent };
}
