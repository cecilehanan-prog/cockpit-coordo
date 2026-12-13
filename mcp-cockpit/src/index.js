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
import { lireExceptions, ecrireExceptions, rattacher, TYPES, fichierExceptions, enVigueur } from './exceptions.js';
import { fabriquerGrille } from './grille.js';
import { fabriquerImport } from './import.js';
import { appliquer } from './changements.js';

const VERSION = '1.1.0';
const deplier = p => (p || '').replace(/^~(?=$|\/)/, os.homedir()).replace(/\$\{HOME\}/g, os.homedir());
const DOSSIER_EXPORTS = deplier(process.env.COCKPIT_EXPORTS || path.join(os.homedir(), 'Downloads'));
const DOSSIER_BASE = deplier(process.env.COCKPIT_BASE || path.join(os.homedir(), 'Cockpit-base'));

let SQL = null, M = null, DB = null, CHEMIN_BASE = null;

async function charger(fichier) {
  SQL ||= await initSqlJs();
  const f = fichier ? deplier(fichier) : dernierExport(DOSSIER_EXPORTS);
  if (!f) throw new Error(`Aucun export du cockpit trouvé dans ${DOSSIER_EXPORTS}. Dans le cockpit : « Données & exports › Exporter JSON », puis redemande.`);
  const m = lireExport(f);
  m.exceptions = rattacher(m, lireExceptions(DOSSIER_BASE));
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
  const fx = fichierExceptions(DOSSIER_BASE), tx = fs.existsSync(fx) ? fs.statSync(fx).mtimeMs : 0;
  if (!M || (!M._choisi && f && (f !== M.fichier || fs.statSync(f).mtimeMs > (M._mtime || 0))) || tx !== (M._tx || 0)) {
    const choisi = M && M._choisi ? M.fichier : null; await charger(choisi || undefined); M._choisi = !!choisi; M._mtime = fs.statSync(M.fichier).mtimeMs; M._tx = tx;
  }
  return M;
}

const server = new McpServer({ name: 'cockpit-coordo', version: VERSION }, {
  instructions: [
    'Serveur en LECTURE SEULE sur les données du cockpit de coordination AESH (élèves, AESH, EDT, heures, absences, dates).',
    'Règles de la coordinatrice : toujours écrire NOM Prénom de chaque élève avec sa classe (jamais « la 6e 2 » seule), regrouper les élèves par classe.',
    'Individuels : heures MDPH exactes, ni plus ni moins. Pas de trou dans un EDT, une pause déjeuner d\'1 h chaque jour travaillé (11h, 12h ou 13h), amplitude 8h-17h50.',
    'Q1/Q2 : suivre Pronote ; une AESH en Q1 ou Q2 = une demi-case.',
    'Règle C7 : jamais de refonte, un changement part de l\'EDT actuel (mode modifier : ajouter / retirer). Avant de montrer un EDT, le passer dans verifier_edt ; le montrer avec grille_edt ; quand la coordinatrice valide, fabriquer UN fichier avec fichier_import. Ce serveur ne modifie jamais le cockpit : c\'est la coordinatrice qui importe le fichier.',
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
const creneauZ = z.object({ eleve: z.string().describe('NOM Prénom'), jour: z.string(), debut: z.string().describe('HH:MM'), fin: z.string().describe('HH:MM'), groupe: z.enum(['Q1', 'Q2', '']).optional(), matiere: z.string().optional(), salle: z.string().optional() });
const retraitZ = z.object({ eleve: z.string(), jour: z.string(), debut: z.string(), groupe: z.enum(['Q1', 'Q2', '']).optional() });
const changementZ = z.object({
  aesh: z.string(),
  mode: z.enum(['modifier', 'remplacer']).optional().describe('modifier (par défaut, règle C7 : on part de l\'EDT actuel) ; remplacer = « proposition » est l\'EDT complet'),
  ajouter: z.array(creneauZ).optional(), retirer: z.array(retraitZ).optional(), proposition: z.array(creneauZ).optional(),
});
const changementsZ = z.array(changementZ).describe('Un changement peut toucher plusieurs AESH (échange d\'élève)');
outil('verifier_edt', 'Vérifie TOUT le règlement sur l\'EDT actuel d\'une AESH, ou sur un CHANGEMENT (une ou plusieurs AESH) avant de le montrer : C1 trous, pause d\'1 h à 11h/12h/13h, amplitude 8h-17h50 ; C2 36 h ; C3 demi-journées libres ; C5 Q1/Q2 Pronote en demi-case ; C6 doublon avec une autre AESH ; élève sans cours ; B1 heures MDPH exactes toutes AESH confondues ; B3 2 h par AESH et par classe de mutualisés, pas de mutualisé 1 h tous les 15 jours ; quotité ; exceptions nominatives en vigueur.',
  { aesh: z.string().optional(), changements: changementsZ.optional(), ajouter: z.array(creneauZ).optional(), retirer: z.array(retraitZ).optional(), proposition: z.array(creneauZ).optional(), mode: z.enum(['modifier', 'remplacer', 'ajouter']).optional(), date },
  (m, a) => O.verifierEdt(m, a).texte);
server.registerTool('grille_edt', { description: 'Fabrique la grille PDF d\'un EDT au format du règlement (E1, pastel, Q1/Q2 en demi-case, légende AESH-I/AESH-M) : EDT actuel d\'une AESH, ou après un changement. Le PDF est rangé dans Cockpit-base/grilles sur l\'ordinateur.',
  inputSchema: { aesh: z.string(), version: z.string().optional().describe('ex. « proposition V18 »'), changements: changementsZ.optional(), date }, annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false } },
  async args => { try { const m = await pret(); let M2 = m, txt = '';
    if (args.changements && args.changements.length) { const r = appliquer(m, args.changements); if (r.erreurs.length) return texte('⚠ ' + r.erreurs.join('\n')); M2 = r.M2; const v = O.verifierEdt(m, { changements: args.changements, date: args.date }); txt = `\n\n${v.nbAlertes ? '⚠ ' + v.nbAlertes + ' point(s) à corriger (voir verifier_edt)' : 'Vérification : conforme.'}`; }
    const a = O.exigerAesh(M2, args.aesh); const chemin = await fabriquerGrille(M2, a, { version: args.version, dossier: path.join(DOSSIER_BASE, 'grilles'), date: args.date });
    return texte(`Grille PDF prête : ${chemin}${txt}`); } catch (e) { return { ...texte(`⚠ ${e.message}`), isError: true }; } });
server.registerTool('fichier_import', { description: 'Fabrique UN seul fichier « Importer une mise à jour » pour UN changement (une ou plusieurs AESH), après vérification complète. Refuse s\'il reste des points à corriger, sauf forcer = oui (accord de la coordinatrice). Le fichier est rangé dans Cockpit-base/imports ; la coordinatrice l\'importe elle-même dans le cockpit.',
  inputSchema: { changements: changementsZ, source: z.string().optional().describe('ce que fait ce changement, en une phrase'), forcer: z.boolean().optional() }, annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false } },
  async args => { try { const m = await pret(); const r = fabriquerImport(m, { ...args, dossier: path.join(DOSSIER_BASE, 'imports') }); return { ...texte(r.texte), isError: !r.ok }; } catch (e) { return { ...texte(`⚠ ${e.message}`), isError: true }; } });

outil('exceptions', 'Liste les exceptions nominatives (règlement) : par élève et par AESH, avec leurs dates, et dit lesquelles ne correspondent à personne dans le cockpit.', { tout: z.boolean().optional().describe('aussi celles qui ne sont plus en vigueur') }, (m, a) => {
  const auj = new Date().toISOString().slice(0, 10);
  const L = (m.exceptions || []).filter(x => a.tout || enVigueur(x, auj));
  return `Fichier : ${fichierExceptions(DOSSIER_BASE)}\n` + (L.map(x => `- [${x.id}] ${x.cible === 'eleve' ? 'Élève' : 'AESH'} ${x.libelle}${x.refId ? '' : ' ⚠ introuvable dans le cockpit'} · ${x.type}${x.valeur != null && x.valeur !== '' ? ' = ' + x.valeur : ''}${x.debut || x.fin ? ` (du ${x.debut || '…'} au ${x.fin || '…'})` : ''}${x.note ? ' · ' + x.note : ''}`).join('\n') || '- aucune exception') + `\n\nTypes possibles : élève : ${Object.keys(TYPES.eleve).join(', ')} ; AESH : ${Object.keys(TYPES.aesh).join(', ')}.`; });
server.registerTool('exception_ajouter', { description: 'Ajoute une exception nominative dans le fichier local exceptions.json (seulement quand la coordinatrice la donne). Types élève : ' + Object.entries(TYPES.eleve).map(([k, v]) => `${k} (${v})`).join(' ; ') + '. Types AESH : ' + Object.entries(TYPES.aesh).map(([k, v]) => `${k} (${v})`).join(' ; ') + '.',
  inputSchema: { cible: z.enum(['eleve', 'aesh']), nom: z.string(), type: z.string(), valeur: z.string().optional(), debut: date, fin: date, note: z.string().optional() }, annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false } },
  async x => { try { if (!TYPES[x.cible][x.type]) return texte(`⚠ Type inconnu « ${x.type} ». Types ${x.cible} : ${Object.keys(TYPES[x.cible]).join(', ')}`);
    const L = lireExceptions(DOSSIER_BASE); const id = 'x' + (Math.max(0, ...L.map(y => parseInt(String(y.id).slice(1), 10) || 0)) + 1);
    L.push({ id, ...x, donneeLe: new Date().toISOString().slice(0, 10) }); ecrireExceptions(DOSSIER_BASE, L); await pret();
    const r = (M.exceptions || []).find(y => y.id === id); return texte(`Exception ${id} ajoutée : ${r.libelle}${r.refId ? '' : ' ⚠ (nom introuvable dans le cockpit)'} · ${x.type}${x.valeur ? ' = ' + x.valeur : ''}`); } catch (e) { return { ...texte(`⚠ ${e.message}`), isError: true }; } });
server.registerTool('exception_retirer', { description: 'Retire une exception (par son numéro, voir « exceptions ») du fichier local, quand la coordinatrice dit qu\'elle ne vaut plus. Une copie de la version précédente est gardée (exceptions.avant.json).',
  inputSchema: { id: z.string() }, annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false } },
  async ({ id }) => { try { const L = lireExceptions(DOSSIER_BASE); const x = L.find(y => y.id === id); if (!x) return texte(`⚠ Pas d'exception ${id}.`); ecrireExceptions(DOSSIER_BASE, L.filter(y => y.id !== id)); await pret(); return texte(`Exception ${id} retirée (${x.nom} · ${x.type}).`); } catch (e) { return { ...texte(`⚠ ${e.message}`), isError: true }; } });
outil('dates_a_venir', 'Conseils de classe, dates de la cité, ESS, fins de notification, retours d\'absence et vacances des prochains jours.', { jours: z.number().int().optional() }, (m, a) => O.datesAVenir(m, a));
outil('journal', 'Dernières modifications enregistrées dans le cockpit (journal), avec filtre facultatif.', { nombre: z.number().int().optional(), contient: z.string().optional() }, (m, a) => O.journal(m, a));
outil('requete_sql', 'Requête SQL en LECTURE (SELECT) sur la base. Tables : aesh, eleves, classes, affectations, creneaux (jour 1 = lundi, groupe Q1/Q2/vide, poids_h), cours_classe, absences, conseils, dates_etab, vacances, feries, journal, exceptions, infos ; vues heures_par_aesh_eleve, edt_lisible.', { sql: z.string() }, (m, a) => O.requeteSql(DB, a.sql));

try { await charger(); M._mtime = fs.statSync(M.fichier).mtimeMs; } catch (e) { process.stderr.write('cockpit-coordo : ' + e.message + '\n'); }
await server.connect(new StdioServerTransport());
