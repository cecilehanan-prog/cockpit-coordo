# MCP « cockpit » (lecture seule)

Serveur MCP local qui lit le dernier **« Données & exports › Exporter JSON »** du cockpit, en fait une base SQLite
(`~/Cockpit-base/cockpit.sqlite`) et répond aux questions de Claude. Il ne modifie jamais le cockpit.

**Aucune donnée d'élève dans ce dossier ni sur GitHub.** Les tests utilisent des données inventées (`test/donnees-factices.js`).
Les champs sensibles (adresses, téléphones, responsables, suivis médicaux, profils, À savoir, MOPPS/PPS, remarques des fiches)
ne sont pas lus.

## Commandes
`etat_base`, `recharger`, `chercher`, `qui_suit_qui`, `edt_aesh`, `edt_eleve`, `heures_aesh`, `heures_eleves`, `controles`,
`absences`, `remplacement`, `creneaux_libres`, `verifier_edt`, `dates_a_venir`, `journal`, `requete_sql` (SELECT seulement).

`verifier_edt` applique les règles de la coordination : pas de trou (> 15 min), une pause déjeuner d'1 h (11h, 12h ou 13h) chaque jour
qui dépasse 13h, amplitude 8h-17h50, pas deux classes en même temps, pas de doublon avec une autre AESH, élève qui a bien cours
(EDT de classe Pronote), Q1/Q2 suivant Pronote, individuels = heures MDPH exactes, mutualisés < 2 h par classe, mutualisé vu 1 h
tous les 15 jours, quotité, plus de 36 h de présence. Il accepte aussi une **proposition** (créneaux en JSON) pour la contrôler avant de la montrer.

Les heures sont calculées comme dans le cockpit (`dureeUnique` : un créneau Q1 ou Q2 seul = 0,5 h), et la semaine Q1/Q2 d'une
date comme `quinzaineDe` (vacances sautées).

## Fabriquer et tester
```
npm install
npm test          # 18 tests + test MCP de bout en bout, données factices
npm run build     # dist/cockpit-coordo.mcpb (Claude Desktop, double-clic)
```
Pour Claude Code / Remote Control : `installer-remote-control.command` copie `paquet/server/index.mjs` dans
`~/Cockpit-base/serveur/` et fait `claude mcp add --scope user cockpit …`.

Variables : `COCKPIT_EXPORTS` (dossier des exports, Téléchargements par défaut), `COCKPIT_BASE` (dossier de la base).
