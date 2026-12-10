// Fonction « claude » d'Exercices (reprise de Memoire) : relaie les appels à l'API Anthropic,
// garde la clé côté serveur, applique le budget annuel de chaque utilisateur, vérifie que l'aide de Claude
// est activée pour l'affectation, et enregistre la consommation dans ai_usage.
import { createClient } from "jsr:@supabase/supabase-js@2";

const PRICE: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.10, 0.50],
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
};
const TASKS = new Set(["recit", "aide", "synthese"]);
const MAX_TOKENS = 4000;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const cost = (m: string, i: number, o: number) => { const p = PRICE[m] ?? PRICE["claude-sonnet-5-5"]; return (i * p[0] + o * p[1]) / 1e6; };
function yearStart() {
  const d = new Date();
  const y = d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return new Date(Date.UTC(y, 8, 1)).toISOString();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: { message: "Méthode non autorisée" } });
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json(500, { error: { message: "Aide de Claude non configurée sur le serveur (secret ANTHROPIC_API_KEY)." } });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) return json(401, { error: { message: "Session invalide : reconnectez-vous." } });
  const uid = u.user.id;
  const { data: prof } = await db.from("profiles").select("role, active, ai_budget_usd").eq("id", uid).single();
  if (!prof?.active) return json(403, { error: { message: "Compte non activé." } });

  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: { message: "Requête invalide" } }); }
  const model = PRICE[body.model] ? body.model : "claude-sonnet-5-5";
  const task = TASKS.has(body.task) ? body.task : "aide";
  const messages = Array.isArray(body.messages) ? body.messages.slice(0, 4) : null;
  if (!messages?.length) return json(400, { error: { message: "Requête invalide" } });
  const attemptId = typeof body.attempt_id === "string" ? body.attempt_id : null;
  if (!attemptId) return json(400, { error: { message: "Tentative manquante" } });

  // l'aide doit être activée sur l'affectation, et la tentative appartenir à l'appelant (ou être lue par son enseignant)
  const { data: att } = await db.from("attempts").select("student_id, status, assignments(settings, course_id)").eq("id", attemptId).single();
  const a: any = att?.assignments;
  if (!att || !a) return json(404, { error: { message: "Tentative introuvable" } });
  let allowed = att.student_id === uid;
  if (!allowed && prof.role !== "etudiant") {
    const { data: ct } = await db.from("course_teachers").select("teacher_id").eq("course_id", a.course_id).eq("teacher_id", uid).maybeSingle();
    allowed = !!ct || prof.role === "admin";
  }
  if (!allowed) return json(403, { error: { message: "Accès refusé" } });
  if (att.student_id === uid && a.settings?.aide_claude !== true) return json(403, { error: { message: "L'aide de Claude n'est pas activée pour cet exercice.", code: "not_granted" } });

  let spent = 0;
  if (prof.role !== "admin") {
    const { data: rows } = await db.from("ai_usage").select("cost_usd").eq("user_id", uid).gte("created_at", yearStart());
    spent = (rows || []).reduce((x: number, r: any) => x + Number(r.cost_usd), 0);
    if (spent >= Number(prof.ai_budget_usd)) return json(429, { error: { message: `Budget IA de l'année atteint (${Number(prof.ai_budget_usd).toFixed(2)} $).`, code: "budget" } });
  }
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: Math.min(Number(body.max_tokens) || 1500, MAX_TOKENS), messages }),
  });
  const d = await r.json().catch(() => ({}));
  const i = (d.usage?.input_tokens || 0) + (d.usage?.cache_read_input_tokens || 0) + (d.usage?.cache_creation_input_tokens || 0);
  const o = d.usage?.output_tokens || 0;
  const c = cost(model, i, o);
  if (i || o) await db.from("ai_usage").insert({ user_id: uid, attempt_id: attemptId, task, model, input_tokens: i, output_tokens: o, cost_usd: c });
  if (!r.ok) return json(502, { error: { message: d?.error?.message || `Erreur Anthropic ${r.status}` } });
  return json(200, { content: d.content, usage: { input_tokens: i, output_tokens: o, cost_usd: c }, budget: { spent: spent + c, limit: Number(prof.ai_budget_usd), unlimited: prof.role === "admin" } });
});
