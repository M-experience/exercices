# Exercices

Application web où l'enseignant affecte des exercices interactifs à ses classes, où chaque élève les fait, les enregistre et les recommence sans perdre ses tentatives, et où l'enseignant suit l'avancement et pose une évaluation légère. Développée par le **Lab-EDM**.

Spécification : https://claude.ai/artifact/3tADiBgiYNkPHXNdbZ1UkN

## Architecture
- Site statique (GitHub Pages, `exercices.ricod.net`) : `index.html`, `app.js` (socle, élève), `teacher.js` (enseignant, administration), `config.js` (adresse et clé publique Supabase).
- Projet Supabase « exercices » (eu-west-3) : comptes, base, règles d'accès par rôle (RLS sur toutes les tables).
- Fonctions serveur : `notify` (courriels depuis noreply@design-mutation.org), `sync-portail` (lecture du Portail EDM, chaque nuit et à la demande), `accept-invite` (création du compte d'un invité avec le mot de passe qu'il choisit), `claude` (aide de Claude, clé cachée, budgets).
- Tâches planifiées (pg_cron) : synchronisation du portail à 3 h 17 et rappels d'échéance à 8 h 41.
- Côté portail : `supabase/portail_exercices_export.sql` (vue en lecture seule, exposée seulement par une fonction protégée par jeton).

## Contrat d'un module (type d'exercice)
Un type = un code stable (ex. `composites`) et :
1. une fiche dans `exercise_types` (nom, version, statut, `settings_schema` en JSON Schema, dont le socle déduit le formulaire de réglages) ;
2. une migration SQL qui crée ses tables `ex_<code>_*`, rattachées à `attempts.id` (suppression en cascade) avec la règle d'accès commune `can_read_attempt` / `can_write_attempt` ;
3. une vue `ex_<code>_summary` (`attempt_id`, `progress` 0-100, `headline`, `result` JSON) utilisée par le tableau d'avancement et l'historique ;
4. un fichier `modules/<code>.js` qui appelle `EX.register(code, {version, blank, load, save, mount, anchors, classSynthesis})`.

Le socle fournit l'enregistrement automatique (tampon local, reprise hors ligne, arbitrage par la date), le rendu, les tentatives, l'évaluation et l'aide de Claude (`ctx.askClaude`). La table `attempt_payloads` (un JSON par tentative) sert à prototyper un type avant de lui écrire ses tables.

## Secrets
- Fonctions (Edge Functions > Secrets) : `SMTP_PASS` (boîte noreply@design-mutation.org, Titan), `ANTHROPIC_API_KEY`.
- Table privée `private.server_config` (non exposée) : `PORTAIL_URL`, `PORTAIL_KEY`, `PORTAIL_TOKEN` (dont seule l'empreinte est stockée dans le portail), `CRON_SECRET`, `APP_URL`.
