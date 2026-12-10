// Fonction « accept-invite » d'Exercices : crée le compte d'une personne invitée nominativement,
// avec le mot de passe qu'elle choisit elle-même (jamais envoyé par courriel).
// Le lien d'invitation est valable 7 jours ; l'inscription dans la classe est faite par le déclencheur handle_new_user.
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Méthode non autorisée" });
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "Requête invalide" }); }
  const token = String(body.token || "");
  const password = String(body.password || "");
  const fullName = String(body.full_name || "").trim().slice(0, 120);
  const etab = String(body.etablissement || "").trim().slice(0, 160);
  if (!/^[a-f0-9]{20,64}$/.test(token)) return json(400, { error: "Lien d'invitation invalide" });
  if (password.length < 10) return json(400, { error: "Le mot de passe doit compter au moins 10 caractères." });
  if (fullName.length < 2) return json(400, { error: "Indiquez votre nom." });

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: inv } = await db.from("invitations").select("*").eq("token", token).is("used_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (!inv) return json(400, { error: "Ce lien d'invitation n'est plus valable : demandez-en un nouveau à votre enseignant·e." });
  const email = inv.email.toLowerCase();
  const { data: exists } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (exists) return json(409, { error: "Un compte existe déjà pour cette adresse : connectez-vous, puis rouvrez le lien de l'invitation.", code: "existe" });

  const { error } = await db.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: fullName, etablissement: etab },
  });
  if (error) {
    const m = error.message || "";
    if (/weak|pwned|leaked/i.test(m)) return json(400, { error: "Ce mot de passe figure dans des fuites connues : choisissez-en un autre." });
    if (/registered|exists/i.test(m)) return json(409, { error: "Un compte existe déjà pour cette adresse : connectez-vous.", code: "existe" });
    return json(400, { error: m });
  }
  return json(200, { ok: true, email });
});
