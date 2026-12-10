// Envoi des courriels d'Exercices depuis noreply@design-mutation.org (Titan Mail).
// Secrets : SMTP_PASS (indispensable), SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_FROM, APP_URL.
import nodemailer from "npm:nodemailer@6";

// configuration : secrets de la fonction (SMTP_PASS…) puis table privée server_config (jeton du portail, secret des tâches planifiées)
const CFG: Record<string, string> = {};
export async function loadConfig(db: any) {
  if (Object.keys(CFG).length) return;
  const { data } = await db.rpc("server_config");
  Object.assign(CFG, data || {});
}
export const env = (k: string) => Deno.env.get(k) || CFG[k] || "";
export const appUrl = () => (env("APP_URL") || "https://exercices.ricod.net").replace(/\/$/, "");
export const esc = (s: string) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export const DEFAULTS: Record<string, { subject: string; body: string; button: string }> = {
  invitation: {
    subject: "Exercices : invitation à rejoindre la classe {classe}",
    body: "Bonjour,\n\n{enseignant} vous invite à rejoindre la classe {classe} dans Exercices, l'application d'exercices interactifs du Lab-EDM ({cours}).\n\nCliquez sur le bouton pour créer votre accès et choisir votre mot de passe. Ce lien est valable 7 jours.",
    button: "Rejoindre la classe",
  },
  invitation_compte: {
    subject: "Exercices : vous êtes inscrit·e dans la classe {classe}",
    body: "Bonjour,\n\n{enseignant} vous a inscrit·e dans la classe {classe} ({cours}). Vous retrouverez ses exercices dans votre liste en vous connectant avec votre compte habituel.",
    button: "Ouvrir Exercices",
  },
  portail: {
    subject: "Exercices : votre accès est prêt",
    body: "Bonjour,\n\nVos exercices interactifs sont désormais dans Exercices, l'application du Lab-EDM. Connectez-vous avec le bouton Google (adresse @ecole-edm.fr) ou demandez un lien de connexion par courriel : aucun mot de passe n'est nécessaire.",
    button: "Ouvrir Exercices",
  },
  nouvel_exercice: {
    subject: "Nouvel exercice : {titre}",
    body: "Bonjour,\n\nUn nouvel exercice vous attend dans le cours {cours} : « {titre} ».{echeance_phrase}",
    button: "Ouvrir l'exercice",
  },
  relance: {
    subject: "Rappel : {titre}",
    body: "Bonjour,\n\n{enseignant} vous rappelle l'exercice « {titre} » du cours {cours}.{echeance_phrase}{message}",
    button: "Ouvrir l'exercice",
  },
  rappel_echeance: {
    subject: "Échéance proche : {titre}",
    body: "Bonjour,\n\nL'exercice « {titre} » du cours {cours} est à rendre {echeance}. Il n'est pas encore rendu.",
    button: "Ouvrir l'exercice",
  },
  evaluation: {
    subject: "Évaluation publiée : {titre}",
    body: "Bonjour,\n\n{enseignant} a publié l'évaluation de votre tentative pour l'exercice « {titre} » ({cours}).",
    button: "Voir l'évaluation",
  },
  inscription_acceptee: {
    subject: "Exercices : inscription acceptée dans la classe {classe}",
    body: "Bonjour,\n\nVotre inscription dans la classe {classe} a été acceptée. Vos exercices sont disponibles.",
    button: "Voir mes exercices",
  },
  inscription_a_valider: {
    subject: "Exercices : nouvelle inscription à valider ({classe})",
    body: "Bonjour,\n\n{personne} s'est inscrit·e dans la classe {classe} avec un code d'inscription. L'inscription attend votre validation.",
    button: "Valider l'inscription",
  },
};

export function fill(t: string, v: Record<string, string>) {
  return t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
}

export function render(kind: string, vars: Record<string, string>, link: string, overrides: any) {
  const d = DEFAULTS[kind];
  const o = (overrides && overrides[kind]) || {};
  const subject = fill(o.subject || d.subject, vars);
  const body = fill(o.body || d.body, vars);
  const button = o.button || d.button;
  const foot = `Ce message est envoyé automatiquement par Exercices (Lab-EDM). Merci de ne pas y répondre : pour toute question, écrivez à votre enseignant·e${vars.enseignant_mail ? " (" + vars.enseignant_mail + ")" : ""}.`;
  const text = `${body}\n\n${button} : ${link}\n\n${foot}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#1E2A3F;max-width:600px">${body
    .split(/\n\n+/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}<p><a href="${esc(link)}" style="display:inline-block;background:#1E2A3F;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none">${esc(button)}</a></p><p style="color:#5b6170;font-size:13px">${esc(foot)}</p></div>`;
  return { subject, text, html };
}

let transport: any = null;
export function mailer() {
  if (!env("SMTP_PASS")) return null;
  if (!transport) {
    const port = Number(env("SMTP_PORT") || 465);
    transport = nodemailer.createTransport({
      host: env("SMTP_HOST") || "smtp.titan.email", port, secure: port === 465,
      auth: { user: env("SMTP_USER") || "noreply@design-mutation.org", pass: env("SMTP_PASS") },
    });
  }
  return transport;
}

export async function send(to: string, m: { subject: string; text: string; html: string }, replyTo?: string) {
  const t = mailer();
  if (!t) return false;
  const user = env("SMTP_USER") || "noreply@design-mutation.org";
  await t.sendMail({ from: env("SMTP_FROM") || `Exercices <${user}>`, to, subject: m.subject, text: m.text, html: m.html, replyTo: replyTo || undefined });
  return true;
}

export const frDate = (d: string | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }) : "";
