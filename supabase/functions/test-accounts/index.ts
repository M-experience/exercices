// Fonction « test-accounts » d'Exercices : comptes élèves de test de l'administrateur.
// - list   : comptes marqués « test » et leurs classes
// - create : crée un élève de test (adresse @exercices.ricod.net, qui ne reçoit aucun courriel) et l'inscrit dans une classe
// - login  : ouvre une session sur un compte de test, sans mot de passe (jeton de connexion à usage unique)
// Réservée aux administrateurs ; « login » refuse tout compte qui n'est pas marqué « test ».
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) return json(401, { error: "Session invalide" });
  const { data: me } = await db.from("profiles").select("id, role, active").eq("id", u.user.id).single();
  if (me?.role !== "admin" || !me.active) return json(403, { error: "Réservé à l'administrateur" });
  let body: any = {};
  try { body = await req.json(); } catch { /* vide */ }

  if (body.action === "list") {
    const { data } = await db.from("profiles").select("id, full_name, email, enrollments(status, classes(name))").eq("is_test", true).order("created_at");
    return json(200, { accounts: (data || []).map((p: any) => ({ id: p.id, full_name: p.full_name, email: p.email, classes: (p.enrollments || []).filter((e: any) => e.status !== "retire").map((e: any) => e.classes?.name).filter(Boolean) })) });
  }

  if (body.action === "create") {
    const name = String(body.full_name || "").trim().slice(0, 80) || "Élève test";
    const classId = typeof body.class_id === "string" ? body.class_id : null;
    const { count } = await db.from("profiles").select("id", { count: "exact", head: true }).eq("is_test", true);
    const n = (count || 0) + 1;
    const email = `eleve.test.${n}.${crypto.randomUUID().slice(0, 6)}@exercices.ricod.net`;
    const password = crypto.randomUUID() + crypto.randomUUID();   // jamais utilisé : connexion par jeton
    const { data: cu, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name, etablissement: "Compte de test" } });
    if (error || !cu?.user) return json(400, { error: error?.message || "Création impossible" });
    await db.from("profiles").update({ full_name: name, role: "etudiant", active: true, is_test: true, etablissement: "Compte de test" }).eq("id", cu.user.id);
    if (classId) await db.from("enrollments").upsert({ class_id: classId, student_id: cu.user.id, status: "actif" }, { onConflict: "class_id,student_id" });
    await db.from("activity").insert({ actor_id: me.id, kind: "compte_test_cree", target_type: "profile", target_id: cu.user.id, detail: { nom: name, classe: classId } });
    return json(200, { id: cu.user.id, email });
  }

  if (body.action === "enroll") {
    const { data: p } = await db.from("profiles").select("id, is_test").eq("id", body.user_id).maybeSingle();
    if (!p?.is_test) return json(403, { error: "Ce compte n'est pas un compte de test" });
    await db.from("enrollments").upsert({ class_id: body.class_id, student_id: p.id, status: "actif" }, { onConflict: "class_id,student_id" });
    return json(200, { ok: true });
  }

  if (body.action === "login") {
    const { data: p } = await db.from("profiles").select("id, email, is_test, active").eq("id", body.user_id).maybeSingle();
    if (!p?.is_test) return json(403, { error: "Ce compte n'est pas un compte de test" });
    if (!p.active) await db.from("profiles").update({ active: true }).eq("id", p.id);
    const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email: p.email });
    if (error || !link?.properties?.hashed_token) return json(400, { error: error?.message || "Jeton indisponible" });
    await db.from("activity").insert({ actor_id: me.id, kind: "compte_test_ouvert", target_type: "profile", target_id: p.id });
    return json(200, { token_hash: link.properties.hashed_token, email: p.email });
  }

  return json(400, { error: "Action inconnue" });
});
