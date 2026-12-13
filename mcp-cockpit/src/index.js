#!/usr/bin/env node
// Serveur MCP « Cockpit coordo AESH » — LECTURE SEULE.
// Il lit le dernier « Exporter JSON » du cockpit, fabrique une base SQLite locale et répond aux questions de Claude.
// Aucune donnée ne part ailleurs que dans la conversation avec Claude ; rien n'est jamais écrit dans le cockpit.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { dernierExport, lireExport, remplirBase } from './charger.js';
import * as O from './outils.js';

const VERSION = '1.0.0';
const deplier = p => (p || '').replace(/^~(?=$|\/)/, os.homedir()).replace(/\$\{HOME\}/g, os.homedir());
const DOSSIER_EXPORTS = deplier(process.env.COCKPIT_EXPORTS || path.join(os.homedir(), 'Downloads'));
const DOSSIER_BASE = deplier(process.env.COCKPIT_BASE || path.join(os.homedir(), 'Cockpit-base'));

let SQL = null, M = null, DB = null, CHEMIN_BASE = null;

async function charger(fichier) {
  SQL ||= await initSqlJs();
  const f = fichier ? deplier(fichier) : dernierExport(DOSSIER_EXPORTS);
  if (!f) throw new Error(`Aucun export du cockpit trouvé dans ${DOSSIER_EXPORTS}. Dans le cockpit : « Données & exports › Exporter JSON », puis redemande.`);
  const m = lireExport(f);
  const db = remplirBase(SQL, m);
  fs.mkdirSync(DOSSIER_BASE, { recursive: true });
  const chemin = path.join(DOSSIER_BASE, 'cockpit.sqlite');
  fs.writeFileSync(chemin, Buffer.from(db.export()));
  if (DB) DB.close();
  M = m; DB = db; CHEMIN_BASE = chemin;
  return m;
}
async function pret() {
  // Recharge tout seul si un export plus récent est arrivé dans le dossier
  const f = dernierExport(DOSSIER_EXPORTS);
  if (!M || (!M._choisi && f && (f !== M.fichier || fs.statSync(f).mtimeMs > (M._mtime || 0)))) {
    await charger(); M._mtime = fs.statSync(M.fichier).mtimeMs;
  }
  return M;
}

const server = new McpServer({ name: 'cockpit-coordo', version: VERSION }, {
  instructions: [
    'Serveur en LECTURE SEULE sur les données du cockpit de coordination AESH (élèves, AESH, EDT, heures, absences, dates).',
    'Règles de la coordinatrice : toujours écrire NOM Prénom de chaque élève avec sa classe (jamais « la 6e 2 » seule), regrouper les élèves par classe.',
    'Individuels : heures MDPH exactes, ni plus ni moins. Pas de trou dans un EDT, une pause déjeuner d\'1 h chaque jour travaillé (11h, 12h ou 13h), amplitude 8h-17h50.',
    'Q1/Q2 : suivre Pronote ; une AESH en Q1 ou Q2 = une demi-case.',
    'Avant de proposer un EDT, le passer dans verifier_edt. Ne jamais dire qu\'une modification est faite : ce serveur ne modifie rien, les changements se font dans le cockpit.',
    'Les données sont des données personnelles de mineurs : ne les recopier nulle part ailleurs que dans la réponse.',
  ].join(' '),
});

const texte = t => ({ content: [{ type: 'text', text: t }] });
function outil(nom, description, schema, fn) {
  server.registerTool(nom, { description, inputSchema: schema, annotations: { readOnlyHint: true, openWorldHint: false } }, async args => {
    try { const m = await pret(); return texte(await fn(m, args || {})); }
    catch (e) { return { ...texte(`⚠ ${e.message}`), isError: true }; }
  });
}
const sem = z.enum(['Q1', 'Q2']).optional().describe('Semaine Q1 ou Q2 (vide = les deux)');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Date AAAA-MM-JJ (vide = aujourd\'hui)');

outil('etat_base', 'Dit de quel export du cockpit vient la base, sa date, et ce qu\'elle contient. À appeler en premier si on doute que les chiffres soient à jour.', {}, m => O.etatBase(m, CHEMIN_BASE));
server.registerTool('recharger', { description: 'Refait la base SQLite à partir du dernier « Exporter JSON » du cockpit (dossier Téléchargements), ou d\'un fichier précis.', inputSchema: { fichier: z.string().optional().describe('Chemin d\'un export précis (facultatif)') }, annotations: { readOnlyHint: true } },
  async ({ fichier }) => { try { const m = await charger(fichier); m._choisi = !!fichier; m._mtime = fs.statSync(m.fichier).mtimeMs; return texte(O.etatBase(m, CHEMIN_BASE)); } catch (e) { return { ...texte(`⚠ ${e.message}`), isError: true }; } });
outil('chercher', 'Cherche un élève ou une AESH par une partie du nom, du prénom ou de la classe.', { texte: z.string() }, (m, a) => O.chercher(m, a.texte));
outil('qui_suit_qui', 'Qui suit qui : pour un élève (ses AESH et leurs heures), pour une AESH (ses élèves par classe), pour une classe, ou pour tout l\'établissement.', { eleve: z.string().optional(), aesh: z.string().optional(), classe: z.string().optional() }, (m, a) => O.quiSuitQui(m, a));
outil('edt_aesh', 'Emploi du temps d\'une AESH, jour par jour, avec élève, classe, matière, salle et Q1/Q2.', { aesh: z.string(), semaine: sem }, (m, a) => O.edtAesh(m, a));
outil('edt_eleve', 'Emploi du temps de classe d\'un élève (Pronote) avec, pour chaque cours, l\'AESH présente ou « sans AESH ».', { eleve: z.string(), semaine: sem, date }, (m, a) => O.edtEleve(m, a));
outil('heures_aesh', 'Heures de chaque AESH (ou d\'une seule) : quotité, individuels, mutualisés, coordination, total, reste, présence dans l\'EDT, alertes.', { aesh: z.string().optional() }, (m, a) => O.heuresAesh(m, a));
outil('heures_eleves', 'Heures dues et données par élève : notification MDPH, heures affectées, heures réellement dans les EDT. Par défaut, seulement les écarts.', { seulement_ecarts: z.boolean().optional(), classe: z.string().optional(), type: z.enum(['Individuel', 'Mutualisé']).optional() }, (m, a) => O.heuresEleves(m, a));
outil('controles', 'Contrôle général : AESH à deux endroits, élèves avec deux AESH en même temps, AESH absentes qui ont encore des créneaux, créneaux sans affectation, notifications qui finissent, écarts d\'heures.', { jours_notif: z.number().int().optional() }, (m, a) => O.controles(m, a));
outil('absences', 'AESH absentes à une date (arrêts, absences, sorties).', { date }, (m, a) => O.absencesDuJour(m, a));
outil('remplacement', 'Pour une AESH absente : ses créneaux de la date (bonne semaine Q1/Q2 d\'après le calendrier) et, pour chacun, les collègues libres, classées (sur place, connaît l\'élève, pas sur sa pause).', { aesh: z.string(), date, jusqu_au: date }, (m, a) => O.remplacement(m, a));
outil('creneaux_libres', 'Créneaux libres d\'une AESH, ou cours d\'un élève sans AESH (avec les AESH libres à ce moment), matières prioritaires d\'abord.', { aesh: z.string().optional(), eleve: z.string().optional(), semaine: sem, date }, (m, a) => O.creneauxLibres(m, a));
outil('verifier_edt', 'Vérifie l\'EDT actuel d\'une AESH ou une PROPOSITION avant de la montrer : trous, pause déjeuner d\'1 h, amplitude 8h-17h50, deux classes en même temps, doublon avec une autre AESH, élève sans cours, Q1/Q2 Pronote, individuels = notification exacte, mutualisés < 2 h par classe, 1 h tous les 15 jours, quotité.',
  {
    aesh: z.string(),
    proposition: z.array(z.object({ eleve: z.string(), jour: z.string(), debut: z.string().describe('HH:MM'), fin: z.string().describe('HH:MM'), groupe: z.enum(['Q1', 'Q2', '']).optional(), matiere: z.string().optional(), salle: z.string().optional() })).optional().describe('Créneaux proposés (vide = EDT actuel)'),
    mode: z.enum(['remplacer', 'ajouter']).optional().describe('remplacer = la proposition est l\'EDT complet ; ajouter = créneaux en plus de l\'EDT actuel'),
    date,
  }, (m, a) => O.verifierEdt(m, a));
outil('dates_a_venir', 'Conseils de classe, dates de la cité, ESS, fins de notification, retours d\'absence et vacances des prochains jours.', { jours: z.number().int().optional() }, (m, a) => O.datesAVenir(m, a));
outil('journal', 'Dernières modifications enregistrées dans le cockpit (journal), avec filtre facultatif.', { nombre: z.number().int().optional(), contient: z.string().optional() }, (m, a) => O.journal(m, a));
outil('requete_sql', 'Requête SQL en LECTURE (SELECT) sur la base. Tables : aesh, eleves, classes, affectations, creneaux (jour 1 = lundi, groupe Q1/Q2/vide, poids_h), cours_classe, absences, conseils, dates_etab, vacances, feries, journal, infos ; vues heures_par_aesh_eleve, edt_lisible.', { sql: z.string() }, (m, a) => O.requeteSql(DB, a.sql));

try { await charger(); M._mtime = fs.statSync(M.fichier).mtimeMs; } catch (e) { process.stderr.write('cockpit-coordo : ' + e.message + '\n'); }
await server.connect(new StdioServerTransport());
