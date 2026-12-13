// UN fichier « Importer une mise à jour » (type edt-aesh, lu par importEdtAesh du cockpit) pour UN changement.
// Le fichier est écrit sur l'ordinateur ; c'est la coordinatrice qui l'importe dans le cockpit et valide.
import fs from 'node:fs';
import path from 'node:path';
import { dureeUnique, aujourdhui } from './temps.js';
import { nomEleve } from './charger.js';
import { verifierEdt } from './outils.js';
import { elevesTouches } from './changements.js';

export function fabriquerImport(M, { changements, source = '', forcer = false, dossier }) {
  const v = verifierEdt(M, { changements });
  if (v.erreurs.length) return { ok: false, texte: v.texte + '\n\nAucun fichier fabriqué : des lignes ne sont pas comprises.' };
  if (v.nbAlertes && !forcer) return { ok: false, texte: v.texte + '\n\nAucun fichier fabriqué : il reste des points à corriger. (Si la coordinatrice accepte ces écarts, refaire avec forcer = oui.)' };
  const { M2, faits } = v;
  let decocher = false; const notes = [];
  const edt = faits.map(f => {
    const a = f.aesh; const touches = elevesTouches(f);
    const nouveaux = new Set(f.apres.map(c => c.eleveId));
    const heures = {};
    [...nouveaux].forEach(eid => {
      const e = M.parId.eleve.get(eid); const af = M.affectations.find(x => x.aeshId === a.id && x.eleveId === eid);
      heures[nomEleve(e)] = touches.has(eid) || !af ? dureeUnique(f.apres.filter(c => c.eleveId === eid)) : af.heures;
    });
    // élèves suivis sans créneau avant : la case « Retirer… » les enlèverait par erreur
    const sansCreneau = M.affectations.filter(x => x.aeshId === a.id && x.heures > 0 && !nouveaux.has(x.eleveId) && M.parId.eleve.get(x.eleveId)?.actif && !f.avant.some(c => c.eleveId === x.eleveId));
    if (sansCreneau.length) { decocher = true; notes.push(`${a.nom} suit aussi ${sansCreneau.map(x => nomEleve(M.parId.eleve.get(x.eleveId))).join(', ')} sans créneau : DÉCOCHER « Retirer l'AESH des élèves… »`); }
    const retires = [...new Set(f.avant.map(c => c.eleveId))].filter(eid => !nouveaux.has(eid));
    return { a, retires, bloc: {
      aesh: a.nom, contrat: a.quotite, heures,
      note: `Changement préparé le ${new Date().toLocaleDateString('fr-FR')}${source ? ' : ' + source : ''}`,
      creneaux: f.apres.slice().sort((x, y) => x.jour - y.jour || x.debut.localeCompare(y.debut)).map(c => {
        const e = M2.parId.eleve.get(c.eleveId);
        return { eleve: nomEleve(e), classe: e.classe, jour: c.jour, debut: c.debut, fin: c.fin, ...(c.matiere ? { matiere: c.matiere } : {}), ...(c.salle ? { salle: c.salle } : {}), ...(c.groupe ? { groupe: c.groupe } : {}) };
      }),
    } };
  });
  // si la case doit être décochée, les élèves que le changement retire vraiment passent à 0 h
  const affectations = decocher ? edt.flatMap(x => x.retires.map(eid => { const e = M.parId.eleve.get(eid); return { eleve: nomEleve(e), classe: e.classe, aesh: x.a.nom, heures: 0 }; })) : [];
  const fichier = {
    type: 'edt-aesh',
    source: `${source || 'Changement préparé par Claude'} (${aujourdhui()}). Case « Retirer l'AESH des élèves… » à ${decocher ? 'DÉCOCHER' : 'laisser COCHÉE'}.`,
    edt: edt.map(x => x.bloc), affectations,
  };
  fs.mkdirSync(dossier, { recursive: true });
  const nom = `MAJ_${aujourdhui()}_${faits.map(f => f.aesh.nom.split(' ')[0]).join('-').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z-]/g, '')}_${decocher ? 'DECOCHER-Retirer' : 'LAISSER-COCHE'}.json`;
  const chemin = path.join(dossier, nom);
  fs.writeFileSync(chemin, JSON.stringify(fichier, null, 1));
  return { ok: true, chemin, texte: [
    `Fichier prêt : ${chemin}`,
    `Dans le cockpit : Données & exports › Importer une mise à jour › choisir ce fichier. Case « Retirer l'AESH des élèves… » : ${decocher ? 'DÉCOCHER' : 'laisser COCHÉE'}.`,
    ...notes,
    `Contenu : ${edt.map(x => `${x.a.nom} ${x.bloc.creneaux.length} créneaux (${Object.entries(x.bloc.heures).map(([n, h]) => `${n} ${String(h).replace('.', ',')} h`).join(', ')})`).join(' ; ')}`,
    v.nbAlertes ? `⚠ Fait avec forcer = oui malgré ${v.nbAlertes} point(s) :\n${v.texte}` : 'Vérification : conforme au règlement et aux exceptions.',
  ].join('\n') };
}
