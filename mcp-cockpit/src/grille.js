// Grille PDF d'un EDT d'AESH au format du règlement (E1) : une couleur pastel par classe, cases complètes,
// Q1 à gauche / Q2 à droite en demi-case, titre « Prénom NOM · quotité », version, fins de journée, légende AESH-I / AESH-M.
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { t2m, hFr, heuresFr, dureeUnique, jourNom, semestreDe, aujourdhui, m2t } from './temps.js';
import { nomEleve, sansAccent } from './charger.js';
import { groupBy, coordoAesh } from './outils.js';
const COULEUR_COORDO = '#E0A526'; // même jaune que le cockpit (donut, fiche AESH)

// mêmes couleurs que le cockpit (js/app.js : PALETTE, CLASSE_COLOR_OVERRIDES)
const PALETTE = ['#2F4A8A', '#1C8C7A', '#6D4BB5', '#C8443C', '#D98F17', '#2E8B57', '#B5405F', '#3C7FB1', '#7A6C2F', '#8A2F6E', '#1F7A8C', '#A0522D', '#4B6A2F', '#5A5AA0', '#C06030', '#2F8A8A'];
const OVERRIDES = { '4e 3': '#E0A526', '2nde 1': '#D98F17', '3e 5': '#83C34B', '4e 2': '#4CA658' };
const couleurClasse = nom => { if (OVERRIDES[nom]) return OVERRIDES[nom]; let h = 0; for (let i = 0; i < nom.length; i++) h = (h * 31 + nom.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length]; };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const pastel = h => { const [r, g, b] = hex(h); return rgb(r + (1 - r) * 0.72, g + (1 - g) * 0.72, b + (1 - b) * 0.72); };
const fonce = h => { const [r, g, b] = hex(h); return rgb(r, g, b); };
const GRIS = rgb(0.2, 0.22, 0.26), GRIS_CLAIR = rgb(0.55, 0.57, 0.62), TRAIT = rgb(0.86, 0.87, 0.9);

// pdf-lib (polices standard) : seulement les caractères WinAnsi
const propre = s => String(s ?? '').replace(/[  ]/g, ' ').replace(/[’]/g, "'").replace(/[→]/g, '>').replace(/[^\x20-\x7E -ÿŒœ–—…€«»·]/g, '');

function couper(txt, font, taille, largeur, maxLignes) {
  const mots = propre(txt).split(' '); const L = []; let cur = '';
  mots.forEach(m => { const t = cur ? cur + ' ' + m : m; if (font.widthOfTextAtSize(t, taille) <= largeur) cur = t; else { if (cur) L.push(cur); cur = m; } });
  if (cur) L.push(cur);
  const out = L.slice(0, maxLignes).map(l => { let x = l; while (x.length > 1 && font.widthOfTextAtSize(x, taille) > largeur) x = x.slice(0, -1); return x; });
  if (L.length > maxLignes && out.length) { let x = out[out.length - 1]; while (x.length > 1 && font.widthOfTextAtSize(x + '…', taille) > largeur) x = x.slice(0, -1); out[out.length - 1] = x + '…'; }
  return out;
}

// prof et salle : pris dans l'EDT de classe Pronote de l'élève, comme dans le cockpit
function coursDe(e, c, sem) {
  return (e.cours || []).find(k => k.jour === c.jour && (!k.groupe || !c.groupe || k.groupe === c.groupe) && (!k.per || k.per === sem) && t2m(k.debut) < t2m(c.fin) && t2m(c.debut) < t2m(k.fin)) || null;
}

export async function fabriquerGrille(M, a, { version = '', dossier, date } = {}) {
  const sem = semestreDe(date || aujourdhui());
  const cr = M.creneaux.filter(c => c.aeshId === a.id);
  const doc = await PDFDocument.create();
  const page = doc.addPage([841.89, 595.28]); // A4 paysage
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 841.89, H = 595.28, marge = 22;
  const texte = (t, x, y, taille, font = F, couleur = GRIS) => page.drawText(propre(t), { x, y, size: taille, font, color: couleur });

  // ---- en-tête
  const coordo = a.heuresCoordo ? ` (${heuresFr(a.quotite - a.heuresCoordo)} élèves + ${heuresFr(a.heuresCoordo)} de coordination)` : '';
  const [prenom, ...nom] = a.nom.split(' ');
  texte(`${prenom} ${nom.join(' ').toUpperCase()} · ${heuresFr(a.quotite)}${coordo}`, marge, H - marge - 12, 14, FB);
  const fins = [1, 2, 3, 4, 5].map(j => { const L = cr.concat(coordoAesh(M, a.id)).filter(c => c.jour === j); return L.length ? `${jourNom(j).slice(0, 3)} ${hFr(m2t(Math.max(...L.map(c => t2m(c.fin)))))}` : `${jourNom(j).slice(0, 3)} —`; });
  texte(`${version || 'EDT actuel du cockpit'} · fins de journée : ${fins.join(' · ')}`, marge, H - marge - 27, 9, F, GRIS_CLAIR);
  texte(`Présence élèves ${heuresFr(dureeUnique(cr))} · fait le ${new Date().toLocaleDateString('fr-FR')}`, W - marge - 200, H - marge - 12, 8, F, GRIS_CLAIR);

  // ---- légende (calculée avant pour réserver la place)
  const parEleve = groupBy(cr, c => c.eleveId);
  const ind = [], mut = {};
  Object.entries(parEleve).forEach(([eid, L]) => {
    const e = M.parId.eleve.get(eid); const h = dureeUnique(L);
    if (e.type === 'Individuel') {
      const autres = M.affectations.filter(x => x.eleveId === eid && x.aeshId !== a.id && x.heures > 0).map(x => `${M.parId.aesh.get(x.aeshId)?.nom} ${heuresFr(x.heures)}`);
      ind.push({ e, t: `${nomEleve(e)} (${e.classe}) · AESH-I · quotité totale ${heuresFr(e.heures)} · ${heuresFr(h)} avec ${a.nom}${autres.length ? ` (binôme ${autres.join(', ')})` : ''}` });
    } else (mut[e.classe] ||= []).push(e);
  });
  const lignesLegende = [...ind.sort((x, y) => x.e.classe.localeCompare(y.e.classe, 'fr', { numeric: true })).map(o => ({ cl: o.e.classe, t: o.t })),
    ...Object.entries(mut).sort().map(([cl, L]) => ({ cl, t: `${L.map(nomEleve).join(', ')} (${cl}) · AESH-M · ${heuresFr(dureeUnique(cr.filter(c => L.some(e => e.id === c.eleveId))))}` }))];
  const cols = lignesLegende.length <= 6 ? 1 : 2;
  const hLeg = 12 + Math.ceil(lignesLegende.length / cols) * 10;

  // ---- grille
  const haut = H - marge - 40, bas = marge + hLeg + 6, gauche = marge + 30, droite = W - marge;
  const tMin = Math.min(t2m('08:00'), ...cr.map(c => t2m(c.debut))), tMax = Math.max(t2m('17:00'), ...cr.map(c => t2m(c.fin)));
  const y = t => haut - 14 - (t - tMin) * (haut - 14 - bas) / (tMax - tMin);
  const lc = (droite - gauche) / 5;
  [1, 2, 3, 4, 5].forEach(j => { const x0 = gauche + (j - 1) * lc; page.drawRectangle({ x: x0, y: haut - 14, width: lc, height: 14, color: rgb(0.93, 0.94, 0.97) }); texte(jourNom(j).replace(/^./, s => s.toUpperCase()), x0 + 4, haut - 10, 9, FB); });
  for (let t = Math.ceil(tMin / 60) * 60; t <= tMax; t += 60) { page.drawLine({ start: { x: gauche, y: y(t) }, end: { x: droite, y: y(t) }, thickness: 0.4, color: TRAIT }); texte(`${t / 60}h`, marge, y(t) - 3, 7, F, GRIS_CLAIR); }
  for (let j = 0; j <= 5; j++) page.drawLine({ start: { x: gauche + j * lc, y: haut }, end: { x: gauche + j * lc, y: bas }, thickness: 0.5, color: TRAIT });

  // cases : un même créneau (jour, heure, Q) avec plusieurs élèves = une seule case
  const cases = groupBy(cr, c => [c.jour, c.debut, c.fin, c.groupe || ''].join('|'));
  Object.values(cases).forEach(L => {
    const c = L[0]; const eleves = L.map(k => M.parId.eleve.get(k.eleveId));
    const classe = eleves[0].classe; const col = couleurClasse(classe);
    const demi = c.groupe === 'Q1' ? 0 : c.groupe === 'Q2' ? 1 : null;
    const x0 = gauche + (c.jour - 1) * lc + 1.5 + (demi === 1 ? lc / 2 : 0), w = (demi === null ? lc : lc / 2) - 3;
    const y1 = y(t2m(c.debut)) - 1, y0 = y(t2m(c.fin)) + 1, h = y1 - y0;
    page.drawRectangle({ x: x0, y: y0, width: w, height: h, color: pastel(col) });
    page.drawRectangle({ x: x0, y: y0, width: 2.5, height: h, color: fonce(col) });
    const k = coursDe(eleves[0], c, sem);
    const matiere = c.matiere || (k && k.matiere) || '';
    const dedans = (petit, grand) => sansAccent(grand).includes(sansAccent(petit).split(' ')[0]);
    const prof = k && k.prof && !dedans(k.prof, matiere) ? k.prof : '';
    const salle = c.salle && !dedans(c.salle, matiere) ? c.salle : (k && k.salle && !dedans(k.salle, matiere) ? k.salle : '');
    const taille = demi === null ? 6.6 : 5.8, lw = w - 6;
    const lignes = [
      ...couper(eleves.map(nomEleve).join(', '), FB, taille, lw, 2).map(t => [t, FB]),
      ...couper(`${classe} · ${matiere}`, F, taille, lw, 2).map(t => [t, F]),
      ...couper([prof, salle].filter(Boolean).join(' · '), F, taille, lw, 1).map(t => [t, F]),
      [`${hFr(c.debut)}${c.groupe ? ' · ' + c.groupe : ''}`, F],
    ].filter(l => l[0]);
    const max = Math.max(1, Math.floor((h - 3) / (taille + 1.2)));
    lignes.slice(0, max).forEach(([t, f], i) => texte(t, x0 + 4.5, y1 - 2 - (i + 1) * (taille + 1.2) + 1.5, taille, f));
  });

  // cases de coordination (temps de travail sans élève, fiche AESH du cockpit) : jaune, comme dans le cockpit
  coordoAesh(M, a.id).forEach(c => {
    const demi = c.groupe === 'Q1' ? 0 : c.groupe === 'Q2' ? 1 : null;
    const x0 = gauche + (c.jour - 1) * lc + 1.5 + (demi === 1 ? lc / 2 : 0), w = (demi === null ? lc : lc / 2) - 3;
    const y1 = y(t2m(c.debut)) - 1, y0 = y(t2m(c.fin)) + 1, h = y1 - y0;
    page.drawRectangle({ x: x0, y: y0, width: w, height: h, color: pastel(COULEUR_COORDO) });
    page.drawRectangle({ x: x0, y: y0, width: 2.5, height: h, color: fonce(COULEUR_COORDO) });
    const taille = demi === null ? 6.6 : 5.8;
    [['Coordination', FB], [`${hFr(c.debut)}${c.groupe ? ' · ' + c.groupe : ''}`, F]].slice(0, Math.max(1, Math.floor((h - 3) / (taille + 1.2)))).forEach(([t, f], i) => texte(t, x0 + 4.5, y1 - 2 - (i + 1) * (taille + 1.2) + 1.5, taille, f));
  });

  // ---- légende
  texte('Légende', marge, marge + hLeg - 8, 8, FB);
  lignesLegende.forEach((l, i) => {
    const col = i % cols, row = Math.floor(i / cols); const x0 = marge + col * (W - 2 * marge) / cols, y0 = marge + hLeg - 20 - row * 10;
    page.drawRectangle({ x: x0, y: y0 - 1, width: 8, height: 7, color: pastel(couleurClasse(l.cl)), borderColor: fonce(couleurClasse(l.cl)), borderWidth: 0.6 });
    couper(l.t, F, 6.8, (W - 2 * marge) / cols - 16, 1).forEach(t => texte(t, x0 + 12, y0, 6.8));
  });

  fs.mkdirSync(dossier, { recursive: true });
  const sansA = t => propre(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const nomFichier = `EDT-${sansA(a.nom).replace(/[^A-Za-z0-9]+/g, '-')}${version ? '_' + sansA(version).replace(/[^A-Za-z0-9]+/g, '-') : ''}_${aujourdhui()}.pdf`;
  const chemin = path.join(dossier, nomFichier);
  fs.writeFileSync(chemin, await doc.save());
  return chemin;
}
