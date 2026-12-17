/* Cockpit Coordo — application locale de suivi AESH. Vanilla JS, aucune dépendance obligatoire. */
(() => {
'use strict';

/* ====================== STORE ====================== */
const KEY = 'cockpit-pas-v1';
const SITES = ['Collège', 'SEGPA', 'ULIS', 'Lycée GT', 'Lycée Pro']; // SEGPA et ULIS = rubriques du collège
const NIVEAUX = ['6e', '5e', '4e', '3e', '2nde', '1ère', 'Tle', 'BTS'];
const STATUTS = ['Notifié', 'Dossier 1ère demande déposé AESHi', 'Dossier 1ère demande déposé AESHm', 'Dossier renouvellement déposé AESHi', 'Dossier renouvellement déposé AESHm', 'Dossier à monter', 'Vigilance (sans dossier)', 'Sorti / fin de notification'];
const MOTIFS_ABSENCE = ['Arrêt maladie', 'Congés', 'Grève', 'Congé enfant malade', 'RDV médical', 'Formation'];
const STATUTS_AESH = ['Actif', ...MOTIFS_ABSENCE]; // statut d'une AESH = Actif, ou le motif de son absence
const motifNormalise = m => m === 'Arrêt de travail' ? 'Arrêt maladie' : m === 'En congés' ? 'Congés' : m; // anciens libellés
// Rattachement automatique : les élèves d'un dispositif sont toujours rattachés aux AESH de ce dispositif. Si une AESH est remplacée par une autre
// (dispositif retiré / AESH supprimée, et dispositif donné à une nouvelle AESH), ses élèves passent à la nouvelle avec les mêmes heures, à confirmer.
function synchroDispositifs() {
  let n = 0;
  DISPOSITIFS.forEach(D => {
    const ids = equipe().filter(a => a.dispositif === D).map(a => a.id); if (!ids.length) return;
    S.eleves.filter(e => isActive(e) && dispositifDe(e) === D).forEach(e => {
      const hors = S.affectations.filter(x => x.eleveId === e.id && !ids.includes(x.aeshId));
      const manque = ids.filter(id => !S.affectations.some(x => x.eleveId === e.id && x.aeshId === id));
      manque.forEach((id, i) => { S.affectations.push({ eleveId: e.id, aeshId: id, heures: hors[i] ? hors[i].heures : 0, aConfirmer: true }); n++; });
      const pris = hors.slice(0, manque.length); // seules les AESH remplacées sont retirées ; les autres restent (et sont signalées en alerte)
      if (pris.length) S.affectations = S.affectations.filter(x => !pris.includes(x));
    });
  });
  return n;
}
// Dispositifs : un élève SEGPA n'est suivi que par les AESH SEGPA, un élève ULIS du collège que par les AESH ULIS. Le dispositif d'une AESH se règle dans sa fiche (champ « Dispositif », modifiable chaque année).
const dispositifDe = e => e.dispositif !== undefined && e.dispositif !== null ? (e.dispositif || null) : (e.site === 'SEGPA' ? 'SEGPA' : e.site === 'ULIS' ? 'ULIS' : (e.site === 'Collège' && /ULIS/i.test(e.classe || '') ? 'ULIS' : null)); // dispositif choisi dans la fiche, sinon déduit du site / de la classe
// SEGPA / ULIS : toujours précisé quand un élève est cité (l'équipe ne connaît pas tous les élèves)
const libDisp = e => { const d = dispositifDe(e) || (/ULIS/i.test(e.classe || '') ? 'ULIS' : null); return d && !new RegExp(d, 'i').test(e.classe || '') ? d : ''; }; // vide si la classe l'indique déjà (ex. « TCAP ULIS »)
const classeDisp = e => e.classe + (libDisp(e) ? ', élève ' + libDisp(e) : '');
const classeHtml = e => esc(e.classe) + (libDisp(e) ? ` <span class="pill warn">${libDisp(e)}</span>` : '');
const horsDispositif = (a, e) => { const d = dispositifDe(e); return d && a.dispositif !== d ? d : null; };
const absente = a => !!a.statut && a.statut !== 'Actif';
const aujourdhui = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/* 26/11 : sortie d'une AESH de l'équipe (démission, mutation, fin de contrat) : champ dateSortie (AAAA-MM-JJ) dans sa fiche.
   À partir de cette date, elle disparaît des effectifs (compteur du menu, Synthèse, listes, EDT, remplacements, mails, appli en ligne),
   mais sa fiche, son journal, ses absences et ses archives sont gardés : equipe() pour l'équipe actuelle, S.aesh pour tout l'historique. */
const sortieAesh = a => !!(a && a.dateSortie) && aujourdhui() >= a.dateSortie;
const equipe = () => (S.aesh || []).filter(a => !sortieAesh(a));
const pillSortie = a => !a || !a.dateSortie ? '' : ` <span class="pill ${sortieAesh(a) ? 'neutral' : 'warn'}">${sortieAesh(a) ? 'Sortie de l\u2019équipe le' : 'Quitte l\u2019équipe le'} ${a.dateSortie.slice(8, 10)}/${a.dateSortie.slice(5, 7)}/${a.dateSortie.slice(0, 4)}</span>`;
const KANBAN = ['Vigilance (sans dossier)', 'Dossier à monter', 'Dossier 1ère demande déposé AESHi', 'Dossier 1ère demande déposé AESHm', 'Dossier renouvellement déposé AESHi', 'Dossier renouvellement déposé AESHm'];
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];
const H0 = 8, H1 = 18; // planning 8h → 18h
const PERIODES = ['08:10', '09:05', '10:15', '11:10', '13:00', '13:55', '14:50', '16:00', '16:55']; // vraies bornes de créneaux de l'établissement
const PALETTE = ['#2F4A8A', '#1C8C7A', '#6D4BB5', '#C8443C', '#D98F17', '#2E8B57', '#B5405F', '#3C7FB1', '#7A6C2F', '#8A2F6E', '#1F7A8C', '#A0522D', '#4B6A2F', '#5A5AA0', '#C06030', '#2F8A8A'];

let S; // état global
const DISPOSITIFS = ['ULIS', 'SEGPA'];
/* ---- Fiches élèves remplies depuis les documents (PPS, MOPPS, GEVASCO, notifications MDPH, PAI, PAP…) : scripts/extraire_dossiers.py ---- */
const CHAMPS_DOSSIER = ['essDate', 'essHeure', 'essSalle', 'essNote', 'depotDate', 'numDossier', 'responsables', 'tel', 'email', 'adresse', 'enseignantReferent', 'gevascoDate', 'notifDebut', 'notifFin'];
const cleEleve = e => e.nom + '|' + e.prenom;
const frDate = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR') : '';
function appliquerDossiers() {
  const D = (window.DOSSIERS_DONNEES && window.DOSSIERS_DONNEES.eleves) || {}; let n = 0;
  S.eleves.forEach(e => {
    const d = D[cleEleve(e)]; if (!d) return;
    e.auto = e.auto || {}; e.manuel = e.manuel || {};
    CHAMPS_DOSSIER.forEach(c => { const x = d.champs[c]; if (!x || e.manuel[c]) return; if (!e[c] || e.auto[c]) { if (e[c] !== x.valeur) { e[c] = x.valeur; n++; } e.auto[c] = x.source; } });
    const pr = e.profil = e.profil || { troubles: [], aides: [], masques: { troubles: [], aides: [] } }; pr.masques = pr.masques || { troubles: [], aides: [] };
    const fus = (liste, auto, masques) => { const man = (liste || []).filter(i => i.manuel); const noms = new Set(man.map(i => i.nom.toLowerCase())); return [...auto.filter(a => !masques.includes(a.nom) && !noms.has(a.nom.toLowerCase())).map(a => ({ nom: a.nom, sources: a.sources })), ...man]; };
    const t2 = fus(pr.troubles, d.troubles || [], pr.masques.troubles), a2 = fus(pr.aides, d.aides || [], pr.masques.aides);
    if (JSON.stringify(t2) !== JSON.stringify(pr.troubles) || JSON.stringify(a2) !== JSON.stringify(pr.aides)) n++;
    pr.troubles = t2; pr.aides = a2; pr.maj = window.DOSSIERS_DONNEES.genere;
  });
  return n;
}
/* ====================== ESS (dates relevées dans les tableaux des ESS collège et lycée) ====================== */
// dates et heures lues automatiquement (js/ess-donnees.js, produit par scripts/extraire_ess.py) ; la salle se saisit dans la fiche élève ; une saisie manuelle n'est jamais écrasée
function appliquerEss() {
  const D = window.ESS_DONNEES; if (!D || !D.ess) return 0; let n = 0;
  const idx = {}; D.ess.forEach(x => { idx[x.eleve] = x; }); const src = (D.fichiers || []).join(', ');
  S.eleves.forEach(e => { const x = idx[e.nom + ' ' + e.prenom]; e.auto = e.auto || {}; e.manuel = e.manuel || {};
    [['essDate', (x && x.date) || ''], ['essHeure', (x && x.heure) || ''], ['essNote', (x && !x.date && x.statut) || '']].forEach(([c, v]) => {
      if (e.manuel[c]) return; if (!v && !e.auto[c]) return;
      if ((e[c] || '') !== v) { e[c] = v; n++; } if (v) e.auto[c] = src; else delete e.auto[c]; }); });
  return n;
}
const essMoment = e => e.essDate ? new Date(e.essDate + 'T' + (e.essHeure || '23:59') + ':00') : null;
const jourDe = iso => ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][(new Date(iso + 'T12:00:00').getDay() + 6) % 7] || ''; // 28/11 : samedi / dimanche aussi (une date de la cité peut commencer un dimanche)
const heureTxt = h => h ? h.replace(':', 'h').replace(/h00$/, 'h00') : '';
const essDeLaSemaine = lundi => { const fin = new Date(lundi + 'T12:00:00'); fin.setDate(fin.getDate() + 6); const f = isoLocal(fin); return S.eleves.filter(e => !e.archive && e.essDate && e.essDate >= lundi && e.essDate <= f).sort((a, b) => (a.essDate + (a.essHeure || '')).localeCompare(b.essDate + (b.essHeure || '')) || a.nom.localeCompare(b.nom)); };
const aeshEss = e => affOf(e).filter(a => (a.heures ?? 0) > 0 || a.aConfirmer).map(a => aesh(a.aeshId)).filter(Boolean);
const lundiSuivant = (lundi, n) => { const d = new Date(lundi + 'T12:00:00'); d.setDate(d.getDate() + 7 * n); return isoLocal(d); };
const frCourt = iso => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
// semaine visée par le rappel : à partir du jeudi 10h00, la semaine suivante ; avant, la semaine en cours (rappel du jeudi précédent éventuellement en retard)
function essCible(now = new Date()) {
  const lundi = lundiDe(isoLocal(now)), jeudi = new Date(lundi); jeudi.setDate(jeudi.getDate() + 3); jeudi.setHours(10, 0, 0, 0);
  const apres = now >= jeudi; return { lundi: lundiSuivant(isoLocal(lundi), apres ? 1 : 0), declenche: apres, jeudi };
}
function essMessages(lundi) {
  const par = {};
  essDeLaSemaine(lundi).forEach(e => aeshEss(e).forEach(a => { (par[a.id] ||= { a, liste: [] }).liste.push(e); }));
  return Object.values(par).map(({ a, liste }) => {
    const sig = liste.map(e => [e.id, e.essDate, e.essHeure, e.essSalle].join('/')).join(';'), sent = (S.essRappels[lundi] || {})[a.id];
    const lignes = liste.map(e => `- ${e.prenom} ${e.nom} (${classeDisp(e)}) : ${jourDe(e.essDate)} ${frDate(e.essDate)} à ${e.essHeure ? heureTxt(e.essHeure) : "[heure à confirmer]"}, salle ${e.essSalle || '[à confirmer]'}`);
    const fin = new Date(lundi + 'T12:00:00'); fin.setDate(fin.getDate() + 4);
    const sujet = liste.length > 1 ? `Rappel : ${liste.length} ESS la semaine du ${frCourt(lundi)}` : `Rappel : ESS de ${liste[0].prenom} ${liste[0].nom}, ${jourDe(liste[0].essDate)} ${frDate(liste[0].essDate)}`;
    const corps = `Bonjour ${a.nom.split(' ')[0]},\n\nRappel : ${liste.length > 1 ? 'vous participez à ' + liste.length + ' ESS' : "vous participez à l'ESS suivante"} la semaine du ${frCourt(lundi)} au ${frCourt(isoLocal(fin))} :\n\n${lignes.join('\n')}\n\nMerci de me confirmer votre présence.\n\nCécile BODIN`;
    return { a, liste, sig, sujet, corps, sent, etat: !sent ? 'a-envoyer' : sent.sig === sig ? 'envoye' : 'modifie', manque: liste.some(e => !e.essSalle || !e.essHeure) };
  }).sort((x, y) => x.a.nom.localeCompare(y.a.nom, 'fr'));
}
const essDus = () => { const c = essCible(); if (!c.declenche && !essDeLaSemaine(c.lundi).some(e => essMoment(e) >= new Date())) return { c, n: 0, msgs: [] }; const msgs = essMessages(c.lundi).filter(m => m.etat !== 'envoye' && !absente(m.a) || false); return { c, n: msgs.length, msgs }; };
window.essCopier = (lundi, aid) => { const m = essMessages(lundi).find(x => x.a.id === aid); if (!m) return; copier(m.corps, 'Message copié : à coller dans Pronote'); };
window.essMarquer = (lundi, aid, oui) => { const m = essMessages(lundi).find(x => x.a.id === aid); if (!m) return; S.essRappels[lundi] = S.essRappels[lundi] || {}; if (oui) S.essRappels[lundi][aid] = { le: new Date().toISOString(), sig: m.sig }; else delete S.essRappels[lundi][aid]; commit('ess', `Rappel d'ESS ${oui ? 'envoyé à' : 'remis à envoyer pour'} ${m.a.nom} (semaine du ${frDate(lundi)})`); };
// ouvre un brouillon par AESH dans la messagerie du Mac (adresse académique du destinataire déjà remplie) ; un clic sur « Envoyer » dans la messagerie
window.essMailTous = async lundi => {
  const L = essMessages(lundi).filter(m => m.etat !== 'envoye' && !absente(m.a) && m.a.email);
  if (!L.length) return toast('Aucun message à envoyer');
  if (!(await demander(`Ouvrir ${L.length} brouillon${L.length > 1 ? 's' : ''} d'e-mail (un par AESH) dans ta messagerie ? Vérifie que ton compte académique est le compte d'envoi.`))) return;
  for (const m of L) { const a = document.createElement('a'); a.href = `mailto:${m.a.email}?subject=${encodeURIComponent(m.sujet)}&body=${encodeURIComponent(m.corps)}`; document.body.appendChild(a); a.click(); a.remove(); await new Promise(r => setTimeout(r, 1500)); }
  if (await demander('Une fois les e-mails envoyés depuis ta messagerie, les marquer comme « envoyés » ici ?', { ok: 'Marquer envoyés', annuler: 'Pas encore' })) { L.forEach(m => { S.essRappels[lundi] = S.essRappels[lundi] || {}; S.essRappels[lundi][m.a.id] = { le: new Date().toISOString(), sig: m.sig }; }); commit('ess', `Rappels d'ESS envoyés par e-mail à ${L.length} AESH (semaine du ${frDate(lundi)})`); }
};
window.essMail = (lundi, aid) => { const m = essMessages(lundi).find(x => x.a.id === aid); if (!m) return; location.href = `mailto:${m.a.email || ''}?subject=${encodeURIComponent(m.sujet)}&body=${encodeURIComponent(m.corps)}`; };
let essVue = null;
window.essSemaine = n => { essVue = lundiSuivant(essVue || essCible().lundi, n); render(); };
window.essAujourdhui = () => { essVue = null; render(); };
window.essNotifPerm = () => { try { Notification.requestPermission().then(() => render()); } catch (x) { } };
// rappel du jeudi 10h00 : bandeau dans l'appli + notification du Mac si l'appli est ouverte
function essVerifierRappel() {
  try { const J = essProches().filter(e => e.essDate === aujourdhui() && !S.essNotif['j0:' + cleJ2(e)]); if (J.length) { J.forEach(e => { S.essNotif['j0:' + cleJ2(e)] = new Date().toISOString(); }); save(); toast(`ESS AUJOURD'HUI : ${J.map(e => e.nom + ' ' + e.prenom + (e.essHeure ? ' à ' + heureTxt(e.essHeure) : '')).join(', ')}`); if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — ESS aujourd\'hui', { body: J.map(e => `${e.nom} ${e.prenom}${e.essHeure ? ' · ' + heureTxt(e.essHeure) : ''}${e.essSalle ? ' · salle ' + e.essSalle : ''}`).join('\n') }); majCompteurAlertes(); render(); } } catch (x) { }
  try { const L = essProches().filter(e => !S.essNotif['j2:' + cleJ2(e)]); if (L.length) { L.forEach(e => { S.essNotif['j2:' + cleJ2(e)] = new Date().toISOString(); }); save(); toast(`ESS à venir : ${L.map(e => e.nom + ' ' + e.prenom).join(', ')}`); if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — ESS à venir', { body: L.map(e => `${e.nom} ${e.prenom} · ${frDate(e.essDate)}${e.essHeure ? ' à ' + heureTxt(e.essHeure) : ''}`).join('\n') }); majCompteurAlertes(); render(); } } catch (x) { }
  try {
    const d = essDus(); if (!d.c.declenche || !d.n) return; if (S.essNotif[d.c.lundi]) return;
    S.essNotif[d.c.lundi] = new Date().toISOString(); save();
    toast(`Rappel du jeudi : ${d.n} message${d.n > 1 ? 's' : ''} d'ESS à envoyer`);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — ESS de la semaine prochaine', { body: `${d.n} AESH à prévenir (messages prêts pour Pronote).` });
    majCompteurAlertes(); render();
  } catch (x) { }
}
// Rappel 2 jours avant chaque ESS (2 jours ouvrés : une ESS du lundi est rappelée dès le jeudi) ; reste affiché jusqu'à l'ESS ou jusqu'à « Vu »
const joursOuvresAvant = (iso, n) => { const d = new Date(iso + 'T12:00:00'); let k = 0; while (k < n) { d.setDate(d.getDate() - 1); if (d.getDay() !== 0 && d.getDay() !== 6) k++; } return isoLocal(d); };
const cleJ2 = e => e.id + '@' + e.essDate;
function essProches() {
  const auj = aujourdhui(), now = maintenantLocal();
  return S.eleves.filter(e => !e.archive && e.essDate && e.essDate >= auj && auj >= joursOuvresAvant(e.essDate, 2) && `${e.essDate}T${e.essHeure || '23:59'}` > now && !S.essVus[cleJ2(e)])
    .sort((a, b) => (a.essDate + (a.essHeure || '')).localeCompare(b.essDate + (b.essHeure || '')));
}
window.essVu = k => { S.essVus[k] = new Date().toISOString(); commit('ess', 'Rappel d\'ESS marqué comme vu'); };
function bandeauEssProches() {
  const L = essProches(); const p = $('#page'); if (!L.length || !p || p.querySelector('.bandeau-ess-j2')) return;
  const auj = aujourdhui(), dans = iso => { const n = Math.round((new Date(iso + 'T12:00:00') - new Date(auj + 'T12:00:00')) / 864e5); return n === 0 ? '<b style="color:#d92d20">AUJOURD\'HUI</b>' : n === 1 ? 'demain' : 'dans ' + n + ' jours'; };
  p.insertAdjacentHTML('afterbegin', `<div class="bandeau-ess-j2 no-print" style="background:#EAF4FF;border:1px solid #7FB2E5;border-radius:10px;padding:10px 14px;margin-bottom:12px"><b>ESS à venir</b><ul style="list-style:none;padding:0;margin:6px 0 0">${L.map(e => `<li style="display:flex;justify-content:space-between;gap:10px;align-items:center;padding:3px 0"><span><a href="#/eleves/${e.id}" style="color:inherit"><b>${esc(e.nom)} ${esc(e.prenom)}</b></a> ${libDisp(e) ? '<span class="pill warn">' + libDisp(e) + '</span> ' : ''}<span class="muted">${esc(e.classe)}</span> · ${dans(e.essDate)} (${jourDe(e.essDate)} ${frDate(e.essDate)}${e.essHeure ? ' à ' + heureTxt(e.essHeure) : ''}) · salle ${e.essSalle ? esc(e.essSalle) : '<span class="pill warn">à saisir</span>'}${aeshEss(e).length ? ' · ' + aeshEss(e).map(a => esc(a.nom.split(' ')[0])).join(', ') : ''}</span><button class="btn sm" onclick="essVu('${cleJ2(e)}')">Vu</button></li>`).join('')}</ul></div>`);
}
/* ====================== BANNIÈRE « CE QUI SE PASSE » (remplacements et demandes de DS) ======================
   Chaque pastille rouge d'Absences AESH et de DS demande d'accompagnement est expliquée en clair tout en haut de la page,
   dès l'ouverture de l'appli. Un clic sur une ligne mène à l'élément concerné ; « Vu » retire la ligne (et la pastille). */
function alerteAbs(id, type, d) {
  S.alertesAbs = S.alertesAbs || [];
  if (S.alertesAbs.some(x => x.id === id)) return; // même événement vu depuis un autre appareil : une seule ligne
  S.alertesAbs.unshift({ id, type, le: new Date().toISOString(), vu: false, ...JSON.parse(JSON.stringify(d || {})) });
  if (S.alertesAbs.length > 60) S.alertesAbs.length = 60;
}
// 07/12 : un créneau de RENFORT (l'AESH reste en classe, une collègue vient l'aider) a un identifiant qui commence par « RF »
// 07/12 : demande d'aide URGENTE envoyée par la direction (page urgence.html) : type qui commence par « Urgence »
const URG_SIGNALEES = new Set(); // une seule notification par demande urgente tant que le cockpit reste ouvert
const estUrgence = d => /^urgence/i.test(String((d && d.type) || ''));
const estRenfort = p => /^RF/.test(String((p && (p.occId || p.id)) || ''));
const prenomA = id => { const a = aesh(id); return a ? a.nom.split(' ')[0] : '?'; };
function eleveDuCreneau(creneauId) { const cr = S.creneaux.find(c => c.id === creneauId), e = cr && eleve(cr.eleveId); return e ? ` auprès de <b>${esc(e.prenom)} ${esc(e.nom)}</b> <span class="muted">(${esc(e.classe)})</span>` : ''; }
const deNom = n => (/^[aeiouyhâàéèêëîïôûAEIOUYHÂÀÉÈÊËÎÏÔÛ]/.test(n) ? 'd’' : 'de ') + esc(n);
const hCourt = h => hh(h || '').replace(/^0/, '');
const quandPrise = p => `du <b>${jourDe(p.date)} ${p.date.slice(8, 10)}/${p.date.slice(5, 7)} à ${hCourt(p.debut)}</b>`;
function alertesRemplacements() {
  const L = [], vues = new Set(S.prisesVues || []);
  (S.prisesOcc || []).filter(p => !estRenfort(p) && !p.parCoordination && !vues.has(p.occId)).sort((a, b) => (a.date + a.debut).localeCompare(b.date + b.debut)).forEach(p => L.push({
    cle: 'p:' + p.occId, ico: '✋', k: 'ok', lien: '#/absences/a/' + p.absentId, cible: 'cr-' + p.creneauId,
    html: `<b>${esc(prenomA(p.remplacantId))}</b> s'est positionnée sur le créneau de remplacement ${quandPrise(p)}${eleveDuCreneau(p.creneauId)}, à la place ${deNom(prenomA(p.absentId))}.` }));
  (S.alertesAbs || []).filter(x => !x.vu && !estRenfort(x)).forEach(x => {
    if (x.type === 'retour') L.push({ cle: 'a:' + x.id, ico: '↩', k: 'neutral', lien: '#/aesh/' + x.aeshId, cible: '',
      html: `<b>${esc(prenomA(x.aeshId))}</b> est réintégrée automatiquement : son absence (${esc(x.motif || 'absence')}) est finie depuis le ${x.fin.slice(8, 10)}/${x.fin.slice(5, 7)}.${x.n ? ` ${x.n} créneau${x.n > 1 ? 'x' : ''} de remplacement archivé${x.n > 1 ? 's' : ''}.` : ''}` });
    else if (x.type === 'annulation') L.push({ cle: 'a:' + x.id, ico: '✗', k: 'bad', lien: x.absentId ? '#/absences/a/' + x.absentId : '#/absences/acouvrir', cible: 'cr-' + x.creneauId,
      html: `<b>${esc(prenomA(x.remplacantId))}</b> a annulé sa prise du créneau ${quandPrise(x)}${eleveDuCreneau(x.creneauId)} : ce créneau est de nouveau à couvrir.` });
  });
  return L;
}
function alertesDemandesDS() {
  const auj = aujourdhui(), L = [];
  (S.evals.demandes || []).slice().sort((a, b) => (a.date + a.debut).localeCompare(b.date + b.debut)).forEach(d => {
    const quand = `du <b>${jourDe(d.date)} ${d.date.slice(8, 10)}/${d.date.slice(5, 7)} à ${hCourt(d.debut)}</b> en ${esc(d.classe)}`, base = { lien: estUrgence(d) ? '#/urgences' : '#/evals', cible: 'ev-' + d.id };
    if (d.statut === 'nouvelle' && estUrgence(d)) L.unshift({ ...base, ico: '🚨', k: 'bad', html: `<b>AIDE URGENTE demandée par la direction</b> (${esc(d.profNom || '?')}) : ${esc(String(d.type).replace(/^urgence\s*:\s*/i, ''))} en ${esc(d.classe)}, à partir du <b>${jourDe(d.date)} ${d.date.slice(8, 10)}/${d.date.slice(5, 7)}</b> : à proposer vite aux AESH.` });
    else if (d.statut === 'nouvelle') L.push({ ...base, ico: '✉', k: 'bad', html: `Nouvelle demande d'accompagnement pour le DS ${quand}, de ${esc(d.profNom || d.prof || 'un.e enseignant.e')} : à proposer aux AESH.` });
    else if (d.statut === 'proposee') { const pos = (d.candidats || []).filter(c => c.positionne); if (pos.length) L.push({ ...base, ico: '✋', k: 'warn', html: `<b>${pos.map(c => esc((c.nom || '').split(' ')[0])).join(', ')}</b> ${pos.length > 1 ? 'se sont positionnées' : "s'est positionnée"} sur la demande de DS ${quand} : à valider.` }); }
    else if (d.statut === 'acceptee' && d.desiste && d.date >= auj) L.push({ ...base, ico: '⚠', k: 'bad', html: `<b>${esc((d.aesh || prenomA(d.aeshId) || '').split(' ')[0])}</b> s'est désistée du DS ${quand} : propose-le à une autre AESH.` });
  });
  return L;
}
window.allerA = (lien, cible, cle) => { if (cle) marquerVu(cle, true); window.__cible = cible || ''; if (location.hash === lien) render(); else location.hash = lien; };
function marquerVu(cle, sansRendu) {
  if (cle.startsWith('p:')) { const id = cle.slice(2); S.prisesVues = S.prisesVues || []; if (!S.prisesVues.includes(id)) S.prisesVues.push(id); }
  else if (cle.startsWith('a:')) { const x = (S.alertesAbs || []).find(y => y.id === cle.slice(2)); if (x) x.vu = true; }
  save(); majCompteurAbsences(); majCompteurRenforts(); if (!sansRendu) render();
}
window.alerteVu = cle => marquerVu(cle);
window.alertesToutVu = () => { alertesRemplacements().concat(alertesRenforts()).forEach(x => marquerVu(x.cle, true)); render(); };
function allerCible() {
  const c = window.__cible; if (!c) return; window.__cible = '';
  setTimeout(() => { const el = document.getElementById(c); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('flash-cible'); void el.offsetWidth; el.classList.add('flash-cible'); }, 60);
}
function rafraichirBandeauRempl() { const b = document.querySelector('#page .bandeau-rempl'); if (b) b.remove(); try { bandeauRemplacements(); } catch (x) { } }
function bandeauRemplacements() {
  const p = $('#page'); if (!p || p.querySelector('.bandeau-rempl')) return;
  const R = alertesRemplacements(), D0 = alertesDemandesDS(), RF = alertesRenforts(), U = D0.filter(x => x.lien === '#/urgences'), D = D0.filter(x => x.lien !== '#/urgences'); if (!R.length && !D0.length && !RF.length) return; // 08/12 : les urgences de la direction ont leur propre bloc
  const ligne = x => `<li class="br-l"><a class="br-txt" href="${x.lien}" onclick="event.preventDefault();allerA('${x.lien}','${x.cible}','${x.cle || ''}')"><span class="pill ${x.k} br-ico">${x.ico}</span><span>${x.html}</span></a>${x.cle ? `<button class="btn sm" onclick="alerteVu('${esc(x.cle)}')" title="Retirer ce message et la pastille">Vu</button>` : `<span class="small muted br-af">à traiter</span>`}</li>`;
  p.insertAdjacentHTML('afterbegin', `<div class="bandeau-rempl no-print" role="status">
    ${U.length ? `<div class="br-tete" style="color:#9E1510"><b>🚨 Urgences direction · ${U.length} à traiter</b></div><ul>${U.map(ligne).join('')}</ul>` : ''}
    ${R.length ? `<div class="br-tete"><b>Absences AESH · ${R.length} nouveauté${R.length > 1 ? 's' : ''}</b>${R.length > 1 ? '<button class="btn sm ghost" onclick="alertesToutVu()">Tout marquer comme vu</button>' : ''}</div><ul>${R.map(ligne).join('')}</ul>` : ''}
    ${RF.length ? `<div class="br-tete"${R.length ? ' style="margin-top:8px"' : ''}><b>Renfort · ${RF.length} nouveauté${RF.length > 1 ? 's' : ''}</b>${RF.length > 1 && !R.length ? '<button class="btn sm ghost" onclick="alertesToutVu()">Tout marquer comme vu</button>' : ''}</div><ul>${RF.map(ligne).join('')}</ul>` : ''}
    ${D.length ? `<div class="br-tete"${R.length || RF.length || U.length ? ' style="margin-top:8px"' : ''}><b>DS demande d'accompagnement · ${D.length} à traiter</b></div><ul>${D.map(ligne).join('')}</ul>` : ''}
    <div class="small muted br-aide">Clique sur une ligne pour aller à l'endroit concerné.${R.length || RF.length ? ' « Vu » retire le message et la pastille.' : ''}${D.length ? ' Les demandes de DS disparaissent d\'ici quand elles sont traitées.' : ''}</div></div>`);
}
function bandeauEss() {
  try { bandeauConseils(); } catch (x) { }
  try { bandeauRemplacements(); } catch (x) { console.warn(x); }
  bandeauEssProches();
  const d = essDus(); if (!d.n || /^#\/ess/.test(location.hash)) return;
  const p = $('#page'); if (!p || p.querySelector('.bandeau-ess')) return;
  p.insertAdjacentHTML('afterbegin', `<div class="bandeau-ess no-print" style="background:#FFF4E0;border:1px solid #E8B35A;border-radius:10px;padding:10px 14px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span><b>Rappel des ESS</b> — ${essDeLaSemaine(d.c.lundi).length} ESS la semaine du ${frCourt(d.c.lundi)} : ${d.n} message${d.n > 1 ? 's' : ''} à envoyer aux AESH.</span><a class="btn sm primary" href="#/ess">Préparer les messages</a></div>`);
}
// tableau des ESS groupé par mois (titre du mois), ESS passées en grisé, semaine en cours surlignée, élèves sans date en orangé à la fin
// modifier l'ESS d'un élève depuis l'onglet ESS (date, heure, salle, situation) : Enregistrer / Annuler ; la saisie n'est plus jamais écrasée par une mise à jour automatique
window.editEss = id => { const e = eleve(id); if (!e) return;
  modal(`<h2>ESS de ${esc(e.prenom)} ${esc(e.nom)} <span class="small muted">${esc(e.classe)}</span></h2>
    <div class="grid g3" style="gap:10px"><label class="f">Date<input type="date" name="essDate" value="${esc(e.essDate || '')}"></label>
    <label class="f">Heure<input type="time" name="essHeure" step="300" value="${esc(e.essHeure || '')}"></label>
    <label class="f">Salle<input type="text" name="essSalle" value="${esc(e.essSalle || '')}" placeholder="ex. B312"></label></div>
    <label class="f" style="margin-top:8px">Situation si pas de date<select name="essNote">${['date à fixer', 'à fixer', 'en attente', 'démission'].map(o => `<option ${(e.essNote || 'date à fixer') === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
    <p class="small muted" style="margin:8px 0 0">Laisse la date vide si elle n'est pas encore connue : la ligne reste en orangé dans « Date à fixer ». « Démission » retire l'élève du tableau.</p>
    <p class="small" style="margin:8px 0 0;padding:6px 10px;border-radius:8px;background:#FBEAF1;color:#7A1F4B">📅 Le changement arrive tout seul dans « Mon agenda » de l'AESH (ou des AESH) de cet élève, et seulement chez elles (2 minutes environ, cockpit ouvert).</p>
    ${e.essDate ? `<button type="button" class="btn sm ghost" style="margin-top:8px" onclick="document.querySelector('#mform [name=essDate]').value='';document.querySelector('#mform [name=essHeure]').value=''">Effacer la date et l'heure</button>` : ''}`,
    f => { const v = { essDate: f.essDate || '', essHeure: f.essHeure || '', essSalle: (f.essSalle || '').trim(), essNote: f.essDate ? '' : f.essNote };
      if (v.essHeure && !v.essDate) { alert("Indique la date de l'ESS avec l'heure (ou efface l'heure)."); return false; }
      const ch = []; Object.entries(v).forEach(([k, x]) => { const old = e[k] || ''; if (String(old) === String(x)) return; e[k] = x; (e.manuel = e.manuel || {})[k] = true; if (e.auto) delete e.auto[k]; ch.push(`${{ essDate: 'date', essHeure: 'heure', essSalle: 'salle', essNote: 'situation' }[k]} ${k === 'essDate' ? (frDate(old) || '—') + ' → ' + (frDate(x) || '—') : (old || '—') + ' → ' + (x || '—')}`); });
      if (!ch.length) return;
      commit('ess', `ESS de ${e.nom} ${e.prenom} : ${ch.join(', ')}`); toast('ESS enregistrée'); }); };
function essParMois(toutes, auj, lundi) {
  const finSem = (() => { const d = new Date(lundi + 'T12:00:00'); d.setDate(d.getDate() + 6); return isoLocal(d); })();
  const ligne = e => { const passee = e.essDate && e.essDate < auj, semaine = e.essDate && e.essDate >= lundi && e.essDate <= finSem && !passee, jour = e.essDate === auj;
    const d = e.essDate ? new Date(e.essDate + 'T12:00:00') : null; const A = aeshEss(e);
    return `<tr class="ess-row ${!e.essDate ? 'afixer' : passee ? 'passee' : semaine ? 'semaine' : ''}" onclick="editEss('${e.id}')" title="Cliquer pour modifier la date, l'heure ou la salle">
      <td class="ess-date">${d ? `<span class="ess-cal"><b>${d.getDate()}</b><small>${jourDe(e.essDate).slice(0, 3)}</small></span>` : `<span class="pill warn">${esc(e.essNote || 'date à fixer')}</span>`}</td>
      <td class="small">${e.essHeure ? '<b>' + heureTxt(e.essHeure) + '</b>' : (e.essDate ? '<span class="muted">heure ?</span>' : '')}</td>
      <td><a href="#/eleves/${e.id}" onclick="event.stopPropagation()" style="color:inherit" title="Ouvrir la fiche"><b>${esc(e.nom)}</b> ${esc(e.prenom)}</a>${jour ? ' <span class="pill bad">aujourd\'hui</span>' : semaine ? ' <span class="pill ok">cette semaine</span>' : passee ? ' <span class="pill neutral">passée</span>' : ''}</td>
      <td class="small">${classeHtml(e)}</td>
      <td class="small">${e.essSalle ? esc(e.essSalle) : (e.essDate && !passee ? '<span class="muted">salle ?</span>' : '')}</td>
      <td class="small">${A.map(a => `<span style="white-space:nowrap"><span class="dot" style="background:${couleurAesh(a)}"></span>${esc(a.nom)}</span>`).join('<br>') || '<span class="muted">—</span>'}</td>
      <td class="no-print" style="text-align:right"><button type="button" class="btn sm" onclick="event.stopPropagation();editEss('${e.id}')">${e.essDate ? 'Modifier' : 'Fixer la date'}</button></td></tr>`; };
  const mois = {}; toutes.filter(e => e.essDate).forEach(e => { (mois[e.essDate.slice(0, 7)] ||= []).push(e); });
  const tete = '<thead><tr><th style="width:70px">Date</th><th>Heure</th><th>Élève</th><th>Classe</th><th>Salle</th><th>AESH</th><th class="no-print"></th></tr></thead>';
  const blocs = Object.keys(mois).sort().map(m => { const L = mois[m], titre = new Date(m + '-15T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), fini = L.every(e => e.essDate < auj), enCours = m === auj.slice(0, 7);
    return `<div class="ess-mois ${fini ? 'fini' : ''}"><h3 class="ess-titre-mois${enCours ? ' en-cours' : ''}">${titre.charAt(0).toUpperCase() + titre.slice(1)} <span class="pill ${fini ? 'neutral' : 'ess'}">${L.length} ESS</span>${fini ? ' <span class="small muted">terminé</span>' : ''}</h3><table class="t compact ess-t">${tete}<tbody>${L.map(ligne).join('')}</tbody></table></div>`; }).join('');
  const sans = toutes.filter(e => !e.essDate);
  return blocs + (sans.length ? `<div class="ess-mois"><h3 class="ess-titre-mois afixer">Date à fixer <span class="pill warn">${sans.length} élève${sans.length > 1 ? 's' : ''}</span></h3><table class="t compact ess-t">${tete}<tbody>${sans.sort((a, b) => a.classe.localeCompare(b.classe, 'fr', { numeric: true }) || a.nom.localeCompare(b.nom)).map(ligne).join('')}</tbody></table></div>` : '');
}
function pageEss() {
  const cible = essCible(); const lundi = essVue || cible.lundi; const aujLundi = essCible().lundi;
  setTitle('ESS');
  const D = window.ESS_DONNEES || {}, auj = aujourdhui();
  const toutes = S.eleves.filter(e => !e.archive && (e.essDate || (e.essNote && e.essNote !== 'démission'))).sort((a, b) => (a.essDate || '9999').localeCompare(b.essDate || '9999') || a.nom.localeCompare(b.nom));
  const avenir = toutes.filter(e => e.essDate && e.essDate >= auj), sem = essDeLaSemaine(lundi), msgs = essMessages(lundi), afixer = toutes.filter(e => !e.essDate);
  const fin = new Date(lundi + 'T12:00:00'); fin.setDate(fin.getDate() + 6);
  const kpi = (v, l, k = '') => `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const rows = sem.map(e => { const A = aeshEss(e); return `<tr><td><a href="#/eleves/${e.id}" style="color:inherit"><b>${esc(e.nom)}</b> ${esc(e.prenom)}</a></td><td class="small">${classeHtml(e)}</td><td class="small"><b>${jourDe(e.essDate)}</b> ${frDate(e.essDate)}</td><td class="small">${e.essHeure ? heureTxt(e.essHeure) : '<span class="pill warn">heure ?</span>'}</td><td class="small">${e.essSalle ? esc(e.essSalle) : `<a href="#/eleves/${e.id}"><span class="pill warn">salle à saisir</span></a>`}</td><td class="small">${A.map(a => `<span class="dot" style="background:${couleurAesh(a)}"></span>${esc(a.nom)}${absente(a) ? ' <span class="pill warn">en absence</span>' : ''}`).join('<br>') || '<span class="muted">aucune AESH</span>'}</td></tr>`; }).join('');
  const blocs = msgs.map(m => `<div class="card" style="margin:8px 0;padding:10px 12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><span class="dot" style="background:${couleurAesh(m.a)}"></span><b>${esc(m.a.nom)}</b> <span class="small muted">${m.liste.length} ESS</span> ${m.etat === 'envoye' ? `<span class="pill ok">envoyé le ${frDate(m.sent.le.slice(0, 10))}</span>` : m.etat === 'modifie' ? '<span class="pill warn">ESS modifiée depuis l\'envoi</span>' : '<span class="pill bad">à envoyer</span>'}${m.manque ? ' <span class="pill warn">salle ou heure manquante</span>' : ''}${absente(m.a) ? ' <span class="pill warn">AESH en absence</span>' : ''}</div>
    <span class="no-print"><button class="btn sm primary" onclick="essCopier('${lundi}','${m.a.id}')">Copier pour Pronote</button> <button class="btn sm" onclick="essMail('${lundi}','${m.a.id}')">Écrire par e-mail</button> ${m.etat === 'envoye' ? `<button class="btn sm ghost" onclick="essMarquer('${lundi}','${m.a.id}',false)">Remettre à envoyer</button>` : `<button class="btn sm" onclick="essMarquer('${lundi}','${m.a.id}',true)">Marquer envoyé</button>`}</span></div>
    <details style="margin-top:6px"><summary class="small muted">Voir le message</summary><div class="small" style="white-space:pre-wrap;background:var(--bg-soft,#F5F7FA);padding:8px;border-radius:6px;margin-top:6px"><b>Objet :</b> ${esc(m.sujet)}\n\n${esc(m.corps.replace(/\\n/g, '\n'))}</div></details></div>`).join('');
  const reste = toutes.filter(e => e.essDate && e.essDate >= auj);
  const notifOk = 'Notification' in window ? Notification.permission : 'indispo';
  $('#page').innerHTML = `<div class="kpis" style="margin-bottom:14px">${kpi(avenir.length, 'ESS à venir')}${kpi(essDeLaSemaine(aujLundi).length, 'cette semaine' + (cible.declenche ? '' : ' (rappel dû)'))}${kpi(essDeLaSemaine(lundiSuivant(aujLundi, cible.declenche ? 0 : 1)).length, 'semaine suivante')}${kpi(afixer.length, 'à fixer / en attente', afixer.length ? 'warn' : 'ok')}</div>
  <div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><h2 style="margin:0">Rappel — semaine du ${frCourt(lundi)} au ${frCourt(isoLocal(fin))}${lundi === aujLundi ? ' <span class="pill ok">semaine visée</span>' : ''}</h2><span class="no-print"><button class="btn sm primary" onclick="essMailTous('${lundi}')">E-mailer toutes les AESH</button> <button class="btn sm" onclick="essSemaine(-1)">← précédente</button> <button class="btn sm" onclick="essAujourdhui()">semaine visée</button> <button class="btn sm" onclick="essSemaine(1)">suivante →</button></span></div>
    <p class="small muted" style="margin:6px 0 10px">Chaque jeudi à 10h00, l'appli te rappelle les ESS de la semaine suivante (bandeau en haut de chaque page et notification du Mac si l'appli est ouverte). Les messages sont prêts : <b>Copier pour Pronote</b>, puis colle-les dans la messagerie Pronote (l'appli ne peut pas écrire elle-même dans Pronote). Ou bien <b>Écrire par e-mail</b> : un brouillon est ouvert dans ta messagerie, adressé à l'adresse académique de l'AESH ; il ne reste qu'à cliquer sur Envoyer. « Marquer envoyé » les retire du rappel.</p>
    ${sem.length ? `<table class="t compact"><thead><tr><th>Élève</th><th>Classe</th><th>Date</th><th>Heure</th><th>Salle</th><th>AESH concerné.e.s</th></tr></thead><tbody>${rows}</tbody></table>${blocs}` : '<div class="empty">Aucune ESS cette semaine-là.</div>'}</div>
  <div class="card" style="margin-top:14px"><h2>Toutes les ESS <span class="small muted">${toutes.filter(e => e.essDate).length} datées · ${afixer.length} sans date</span></h2>
    <div class="ess-legende small no-print"><span><i class="ess-l semaine"></i>cette semaine</span><span><i class="ess-l passee"></i>passée</span><span><i class="ess-l afixer"></i>date à fixer</span></div>
    ${essParMois(toutes, auj, aujLundi)}
    <p class="small muted" style="margin:8px 0 0">La date, l'heure et la salle se saisissent dans la fiche de l'élève : dès qu'une date est saisie, la ligne orangée rejoint son mois.</p>
    ${notifOk === 'default' ? '<button class="btn sm no-print" onclick="essNotifPerm()">Activer les notifications du Mac pour le rappel du jeudi</button>' : notifOk === 'denied' ? '<span class="small muted">Notifications du Mac refusées : le rappel s\'affiche seulement dans l\'appli.</span>' : ''}</div>`;
}

/* ====================== CONSEILS DE CLASSE (planning du lycée, importé via « Importer une mise à jour ») ====================== */
// S.conseils : [{ id, date, heure, classe, precision, salle, preside, periode, manuel }] ; rappel en début de semaine (bandeau + notification du Mac), rappel le jour même
const ccTri = (a, b) => (a.date + (a.heure || '')).localeCompare(b.date + (b.heure || '')) || (a.salle || '').localeCompare(b.salle || '') || a.classe.localeCompare(b.classe, 'fr', { numeric: true });
const ccLib = c => c.classe + (c.precision ? ' – ' + c.precision : '');
const ccMoment = c => new Date(c.date + 'T' + (c.heure || '23:59') + ':00');
const ccDeLaSemaine = lundi => { const fin = new Date(lundi + 'T12:00:00'); fin.setDate(fin.getDate() + 6); const f = isoLocal(fin); return (S.conseils || []).filter(c => c.date >= lundi && c.date <= f).sort(ccTri); };
const ccSemaineEnCours = () => { const now = new Date(); return ccDeLaSemaine(isoLocal(lundiDe(aujourdhui()))).filter(c => ccMoment(c) >= now); };
// semaine montrée par le rappel : la semaine en cours ; le samedi et le dimanche, la semaine qui vient
const ccLundiRappel = () => { const d = new Date(); const l = isoLocal(lundiDe(aujourdhui())); return (d.getDay() === 6 || d.getDay() === 0) ? lundiSuivant(l, 1) : l; };
const ccRappel = () => { const lundi = ccLundiRappel(), now = new Date(); const L = ccDeLaSemaine(lundi).filter(c => ccMoment(c) >= now), D = deDeLaSemaine(lundi).filter(d => deFinMoment(d) >= now); return { lundi, L, D, vu: !!(S.conseilsVus || {})['sem:' + lundi] }; };
/* ---- Dates de la cité scolaire (Actu cité : sorties, CA, formations, remise des bulletins…) ----
   S.datesEtab : [{ id, date, fin, heure, heureFin, titre, detail, source, manuel }] ; montrées dans « Conseils et dates », le bandeau de la semaine et les alertes */
const deFin = d => d.fin && d.fin > d.date ? d.fin : d.date;
const deTri = (a, b) => (a.date + (a.heure || '')).localeCompare(b.date + (b.heure || '')) || (a.titre || '').localeCompare(b.titre || '', 'fr');
const deFinMoment = d => new Date(deFin(d) + 'T' + (d.heureFin || d.heure || '23:59') + ':00');
const deDeLaSemaine = lundi => { const fin = new Date(lundi + 'T12:00:00'); fin.setDate(fin.getDate() + 6); const f = isoLocal(fin); return (S.datesEtab || []).filter(d => d.date && d.date <= f && deFin(d) >= lundi).sort(deTri); };
const deHeures = d => d.heure ? (d.heureFin ? heureTxt(d.heure) + ' à ' + heureTxt(d.heureFin) : heureTxt(d.heure)) : '';
const deQuand = (d, court) => (deFin(d) !== d.date ? `du ${court ? frDate(d.date).slice(0, 5) : frCourt(d.date)} au ${court ? frDate(deFin(d)).slice(0, 5) : frCourt(deFin(d))}` : `${court ? jourDe(d.date).slice(0, 3) + '. ' + frDate(d.date).slice(0, 5) : jourDe(d.date) + ' ' + frCourt(d.date)}`) + (deHeures(d) ? ' · ' + deHeures(d) : '');
/* 22/11 : Actu cité n° 8 (page 3) — salles et heures des conseils du 1er trimestre (F. Martin salle C223, P. Magnien salle A102) et dates de la cité.
   Appliqué une seule fois (drapeau actuCite8) ; identifiants fixes : deux appareils qui l'appliquent obtiennent les mêmes lignes. Ce que Hanan modifie ou supprime ensuite n'est pas recréé. */
const ACTU_CITE_8 = {
  source: 'Actu cité n° 8', periode: '1er trimestre 2026-2027',
  conseils: [
    ['cc-t1-2026-11-26-1700-A102', '2026-11-26', '17:00', 'TG', 'Mme Deroire', 'A102', 'P. MAGNIEN'],
    ['cc-t1-2026-11-26-1800-A102', '2026-11-26', '18:00', 'TG', 'M. Favre', 'A102', 'P. MAGNIEN'],
    ['cc-t1-2026-11-26-1900-A102', '2026-11-26', '19:00', 'TG', 'M. Tric', 'A102', 'P. MAGNIEN'],
    ['cc-t1-2026-11-27-1700-A101', '2026-11-27', '17:00', '3 PMET', '', 'C223', 'F. MARTIN'],
    ['cc-t1-2026-11-30-1700-A101', '2026-11-30', '17:00', '2 BIND', '', 'C223', 'F. MARTIN'],
    ['cc-t1-2026-11-30-1700-A102', '2026-11-30', '17:00', 'TG', 'Mme Caballero', 'A102', 'P. MAGNIEN'],
    ['cc-t1-2026-11-30-1800-A102', '2026-11-30', '18:00', 'TSTI2D', '', 'A102', 'P. MAGNIEN'],
    ['cc-t1-2026-12-01-1700-A101', '2026-12-01', '17:00', 'T BIND', '', 'C223', 'F. MARTIN'],
    ['cc-t1-2026-12-01-1700-A102', '2026-12-01', '17:00', 'TSTMG2', '', 'A102', 'P. MAGNIEN'],
    ['cc-t1-2026-12-01-1830-A102', '2026-12-01', '18:30', 'TSTMG1', '', 'A102', 'P. MAGNIEN']
  ],
  dates: [
    { id: 'de-2026-11-26-cinema', date: '2026-11-26', heure: '14:00', heureFin: '17:00', titre: 'Sortie cinéma 3e + 3 PMET', detail: 'Théorème de Marguerite' },
    { id: 'de-2026-11-26-ca-college', date: '2026-11-26', heure: '18:00', titre: 'CA Collège', detail: 'Pyramide (budget)' },
    { id: 'de-2026-11-30-phare', date: '2026-11-30', titre: 'Formation PHARE', detail: 'Tous les personnels du collège (cf. Pronote)' },
    { id: 'de-2026-11-30-specialites', date: '2026-11-30', fin: '2026-12-11', titre: 'Découverte des spécialités (élèves de 2nde)', detail: 'Chaque élève de 2nde découvre 2 spécialités de 1re générale ou de la voie technologique. Pas de devoirs programmés en 2nde pendant ces deux semaines, ni sur les cours de spécialités de 1re.' },
    { id: 'de-2026-12-04-telethon', date: '2026-12-04', titre: 'Téléthon', detail: '' },
    { id: 'de-2026-12-10-bulletins', date: '2026-12-10', titre: 'Soirée de remise des bulletins', detail: 'Classes en trimestre' },
    { id: 'de-2027-02-05-cop', date: '2027-02-05', titre: 'COP interne', detail: '' }
  ]
};
function appliquerActuCite8(s) {
  const A = ACTU_CITE_8, prec = x => String(x || '').toLowerCase().replace(/^(mme|me|mr|m)\.?\s+/, '').replace(/[^a-zà-ÿ]/g, '');
  A.conseils.forEach(([id, date, heure, classe, precision, salle, preside]) => {
    const e = s.conseils.find(x => x.id === id) || s.conseils.find(x => x.date === date && ccNorm(x.classe) === ccNorm(classe) && prec(x.precision) === prec(precision));
    if (e) Object.assign(e, { date, heure, salle, preside });
    else s.conseils.push({ id, date, heure, classe, precision, salle, preside, periode: A.periode, source: A.source });
  });
  A.dates.forEach(d => { if (!s.datesEtab.some(x => x.id === d.id)) s.datesEtab.push({ fin: '', heure: '', heureFin: '', ...d, source: A.source }); });
}
/* 27/11 : calendrier des examens 2027 (Pronote), dates de virement de la paye 2026-2027 et DELF scolaire 2027 (mail CASNAV).
   Appliqué une seule fois (drapeau datesExamsPaye2711) ; identifiants fixes, ce que Hanan modifie ou supprime ensuite n'est pas recréé. */
const DATES_EXAMS_PAYE_2027 = [
  ...[['2026-12-22', 'décembre 2026'], ['2027-01-27', 'janvier 2027'], ['2027-02-24', 'février 2027'], ['2027-03-25', 'mars 2027'], ['2027-04-28', 'avril 2027'], ['2027-05-27', 'mai 2027'], ['2027-06-28', 'juin 2027'], ['2027-07-28', 'juillet 2027'], ['2027-08-27', 'août 2027'], ['2027-09-28', 'septembre 2027'], ['2027-10-27', 'octobre 2027'], ['2027-11-26', 'novembre 2027'], ['2027-12-22', 'décembre 2027']]
    .map(([date, mois]) => ({ id: 'de-' + date + '-paye', date, titre: 'Virement de la paye (' + mois + ')', detail: 'Date prévue (calendrier des virements 2026-2027)', source: 'Dates de paye 2026-2027' })),
  { id: 'de-2027-05-11-bts', date: '2027-05-11', fin: '2027-05-21', titre: 'BTS : épreuves écrites', detail: 'Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-05-31-cap', date: '2027-05-31', fin: '2027-06-02', titre: 'CAP : épreuves écrites générales', detail: 'Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-02-delf-prepa', date: '2027-06-02', titre: 'DELF scolaire : journée de préparation de la session', detail: 'Examinateurs / correcteurs (CASNAV, Mme Peju). Convocations individuelles envoyées plus tard.', source: 'Mail CASNAV DELF 2027' },
  { id: 'de-2027-06-03-delf', date: '2027-06-03', titre: 'DELF scolaire : journée des épreuves', detail: 'Examinateurs / correcteurs (CASNAV, Mme Peju). Convocations individuelles envoyées plus tard.', source: 'Mail CASNAV DELF 2027' },
  { id: 'de-2027-06-03-bacpro', date: '2027-06-03', fin: '2027-06-25', titre: 'Bac pro : épreuves écrites (le matin)', detail: 'Oral de projet dès le 21 juin. Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-14-philo', date: '2027-06-14', heure: '08:00', heureFin: '12:00', titre: 'Bac : philosophie', detail: 'Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-15-francais', date: '2027-06-15', heure: '08:00', heureFin: '12:00', titre: 'Bac : français écrit (anticipé, 1re)', detail: 'Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-16-specialites', date: '2027-06-16', fin: '2027-06-18', titre: 'Bac : épreuves de spécialité (le matin)', detail: 'Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-21-maths', date: '2027-06-21', heure: '08:00', heureFin: '10:00', titre: 'Bac : mathématiques (1re)', detail: 'Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-21-grand-oral', date: '2027-06-21', fin: '2027-07-02', titre: 'Bac : grand oral', detail: 'Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-24-dnb', date: '2027-06-24', titre: 'DNB : épreuves écrites (1er jour)', detail: 'Session normale : jeudi 24, vendredi 25 et lundi 28 juin. Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-25-dnb', date: '2027-06-25', titre: 'DNB : épreuves écrites (2e jour)', detail: 'Session normale : jeudi 24, vendredi 25 et lundi 28 juin. Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-06-28-dnb', date: '2027-06-28', titre: 'DNB : épreuves écrites (3e jour)', detail: 'Session normale : jeudi 24, vendredi 25 et lundi 28 juin. Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-07-06-resultats-bac', date: '2027-07-06', titre: 'Bac : résultats', detail: 'À partir du mardi 6 juillet. Rattrapages jusqu\'au vendredi 9 juillet.', source: 'Calendrier des examens 2027' },
  { id: 'de-2027-07-06-rattrapages', date: '2027-07-06', fin: '2027-07-09', titre: 'Bac : rattrapages', detail: 'Jusqu\'au vendredi 9 juillet', source: 'Calendrier des examens 2027' }
];
/* 28/11 : « Dates à retenir 2026-2027 » de la cité scolaire (mise à jour du 13/11) et CFG (calendrier des examens 2027), envoyés par Hanan.
   Appliqué une seule fois (drapeau datesCite1311) ; identifiants fixes, ce que Hanan modifie ou supprime ensuite n'est pas recréé.
   Une date déjà présente le même jour avec un titre proche (CA collège, PHARE, Téléthon, COP, découverte des spécialités) n'est pas ajoutée en double. */
const SRC_CITE_1311 = 'Dates à retenir 2026-2027 (cité scolaire, maj du 13/11/2026)';
const DATES_CITE_1311 = [
  ['2026-11-17', '', 'CVL : préparation du budget', ''],
  ['2026-11-17', '', 'Prix de l\'excellence économique', ''],
  ['2026-11-19', '', 'CA lycée (budget)', ''],
  ['2026-11-26', '', 'CA collège (budget)', '', 'ca college'],
  ['2026-11-26', '', 'Début des conseils de classe du 1er trimestre', ''],
  ['2026-11-30', '', 'Formation PHARE collège', '', 'phare'],
  ['2026-11-30', '2026-12-11', 'Stages de découverte des 2ndes (spécialités)', '', 'specialites'],
  ['2026-12-04', '', 'Téléthon', '', 'telethon'],
  ['2026-12-07', '2026-12-10', 'Élections professionnelles', 'Les AESH votent aussi : le rappeler à l\'équipe'],
  ['2027-01-12', '2027-01-13', 'Bac blanc de français écrit', 'Penser aux aménagements (AESH des élèves de 1re)'],
  ['2027-01-13', '', 'Devoir commun de management', ''],
  ['2027-01-13', '', 'Devoir commun de SPC', ''],
  ['2027-01-20', '', 'Devoir commun d\'éco-droit', ''],
  ['2027-01-22', '', 'Bac blanc de philosophie (voie générale)', 'Penser aux aménagements (AESH)'],
  ['2027-01-27', '2027-01-28', 'Journées de l\'enseignement supérieur', ''],
  ['2027-01-29', '2027-02-05', 'Voyage en Italie (lycée)', ''],
  ['2027-02-02', '', 'CA collège (préparation de la rentrée)', 'Sous réserve du calendrier académique'],
  ['2027-02-04', '', 'CA lycée (préparation de la rentrée)', 'Sous réserve du calendrier académique'],
  ['2027-02-04', '', 'Bac blanc de philosophie (voie technologique)', 'Penser aux aménagements (AESH)'],
  ['2027-02-05', '', 'COP interne', '', 'cop'],
  ['2027-02-09', '2027-02-11', 'Brevet blanc', 'Penser aux aménagements des élèves de 3e (AESH)'],
  ['2027-03-01', '2027-03-05', 'Oraux du bac de français (1res GT)', ''],
  ['2027-03-03', '2027-03-05', 'Bac blanc pro', 'Penser aux aménagements (AESH du lycée pro)'],
  ['2027-03-08', '2027-03-12', 'Sortie ski des 2ndes', ''],
  ['2027-03-08', '2027-03-09', 'Épreuves écrites du bac blanc (1res GT)', 'Penser aux aménagements (AESH)'],
  ['2027-03-11', '2027-03-12', 'Bac blanc des Terminales GT', 'Penser aux aménagements (AESH)'],
  ['2027-03-15', '2027-03-19', 'Voyage en Allemagne (lycée)', ''],
  ['2027-03-26', '', 'Journée portes ouvertes du lycée pro', ''],
  ['2027-04-02', '2027-04-09', 'Accueil des élèves italiens (lycée)', ''],
  ['2027-04-04', '2027-04-09', 'Voyage en Espagne (lycée)', ''],
  ['2027-04-05', '', 'CA collège (compte financier)', ''],
  ['2027-04-08', '', 'CA lycée (compte financier)', ''],
  ['2027-04-30', '', 'Journée portes ouvertes du collège (CM1 + CM2)', ''],
  ['2027-06-28', '2027-07-02', 'Stages d\'observation des 4es', '']
].map(([date, fin, titre, detail, deja]) => ({ id: 'de-' + date + '-' + titre.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase().replace(/^-|-$/g, '').slice(0, 40), date, fin, titre, detail, deja, source: SRC_CITE_1311 }))
  .concat([['2027-06-15', 'CFG : épreuves écrites (1er jour)'], ['2027-06-17', 'CFG : épreuves écrites (2e jour)'], ['2027-06-18', 'CFG : épreuves écrites (3e jour)']]
    .map(([date, titre]) => ({ id: 'de-' + date + '-cfg', date, fin: '', titre, detail: 'Certificat de formation générale : mardi 15, jeudi 17 et vendredi 18 juin. Penser aux aménagements d\'examen (AESH)', source: 'Calendrier des examens 2027' })));
function appliquerDatesCite1311(s) {
  const proche = (d, mot) => s.datesEtab.some(x => x.date === d.date && String(x.titre || '').normalize('NFD').replace(/[^A-Za-z ]/g, '').toLowerCase().includes(mot));
  DATES_CITE_1311.forEach(({ deja, ...d }) => { if (s.datesEtab.some(x => x.id === d.id)) return; if (deja && proche(d, deja)) return; s.datesEtab.push({ heure: '', heureFin: '', ...d }); });
}
function appliquerDatesExamsPaye(s) { DATES_EXAMS_PAYE_2027.forEach(d => { if (!s.datesEtab.some(x => x.id === d.id)) s.datesEtab.push({ fin: '', heure: '', heureFin: '', ...d }); }); }
/* 11/12 : « Dates à retenir 2026-2027 » de la cité scolaire, mise à jour du 09/12/2026 (envoyée par Hanan le 10/12).
   Appliqué une seule fois (drapeau datesCite0912) ; identifiants fixes, ce que Hanan modifie ou supprime ensuite n'est pas recréé.
   Deux dates déplacées par la cité : COP interne (05/02 → jeudi 11/02 à partir de 10h) et JPO du collège (30/04 → vendredi 02/04) ;
   la ligne existante est déplacée seulement si elle est encore à l'ancienne date (une ligne modifiée par Hanan n'est pas touchée). */
const SRC_CITE_0912 = 'Dates à retenir 2026-2027 (cité scolaire, maj du 09/12/2026)';
const DATES_CITE_0912 = [
  ['2027-01-07', '', '12:00', 'CHSCT de la cité scolaire', ''],
  ['2027-01-07', '2027-01-08', '', 'Sortie des délégués du collège à Ranchal', ''],
  ['2027-01-19', '', '12:00', 'Conseil pédagogique du collège', ''],
  ['2027-01-19', '', '17:00', 'Conseil écoles-collège', ''],
  ['2027-01-21', '', '', 'Début des conseils de classe (classes en semestre)', 'Penser aux AESH concernées (bilans des élèves suivis)'],
  ['2027-02-15', '', '', 'Début des mini-stages', 'Date donnée par la cité : « mi-février » (jour exact non précisé)'],
  ['2027-02-12', '', '', 'Forum des anciens élèves (après-midi)', ''],
  ['2027-05-03', '', '', 'Sortie à la ferme 6e 4 et 6e 6', 'Prévoir les AESH des élèves suivis'],
  ['2027-05-04', '', '', 'Sortie à la ferme 6e 8', 'Prévoir les AESH des élèves suivis'],
  ['2027-05-10', '', '', 'Sortie à la ferme 6e 3 et 6e 7', 'Prévoir les AESH des élèves suivis'],
  ['2027-05-11', '', '', 'Sortie à la ferme 6e 2 et 6e 5', 'Prévoir les AESH des élèves suivis'],
  ['2027-05-24', '2027-05-28', '', 'Voyage en Italie (collège)', ''],
  ['2027-05-30', '2027-06-04', '', 'Voyage en Espagne (collège)', '']
].map(([date, fin, heure, titre, detail]) => ({ id: 'de-' + date + '-' + titre.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase().replace(/^-|-$/g, '').slice(0, 40), date, fin, heure, heureFin: '', titre, detail, source: SRC_CITE_0912 }));
function appliquerDatesCite0912(s) {
  const mot = (x, m) => String(x.titre || '').normalize('NFD').replace(/[^A-Za-z ]/g, '').toLowerCase().includes(m);
  DATES_CITE_0912.forEach(d => { if (!s.datesEtab.some(x => x.id === d.id)) s.datesEtab.push({ ...d }); });
  s.datesEtab.forEach(x => {
    if (x.date === '2027-02-05' && mot(x, 'cop')) Object.assign(x, { date: '2027-02-11', heure: '10:00', detail: 'À partir de 10h (date déplacée par la cité, maj du 09/12)' });
    if (x.date === '2027-04-30' && mot(x, 'portes ouvertes') && mot(x, 'college')) Object.assign(x, { date: '2027-04-02', detail: 'CM1 + CM2 (date déplacée par la cité, maj du 09/12)' });
  });
}
/* 11/12 : Anthony PLAQUET en arrêt de durée indéterminée (demande de Hanan) : case « Arrêt de longue durée » cochée une seule fois
   (drapeau arretPlaquet1112), ses 39 h ne comptent plus dans les heures disponibles. Hanan peut la décocher dans sa fiche AESH. */
/* 12/12 : les élections professionnelles se terminaient le jeudi 10 décembre 2026 (pas le 19). Correction appliquée une seule fois
   (drapeau electionsPro1212) sur la ligne des dates de la cité si sa fin est encore au 19/12. */
function corrigerElectionsPro(s) { (s.datesEtab || []).forEach(x => { if (x.fin === '2026-12-19' && /lections professionnelles/i.test(String(x.titre || ''))) x.fin = '2026-12-10'; }); }
function arretLongPlaquet(s) { (s.aesh || []).filter(a => /\bplaquet\b/i.test(a.nom || '') && /\banthony\b/i.test(a.nom || '')).forEach(a => { a.longueDuree = true; }); }
// élèves suivis dans la classe du conseil (même nom de classe, sans tenir compte des espaces ni de « ULIS ») ; pour « TG + professeur », toutes les TG (groupe à vérifier)
const ccNorm = s => normClasse(String(s || '').replace(/\bULIS\b/i, ''));
function ccEleves(c) {
  const k = ccNorm(c.classe), groupe = /^tg$/.test(k);
  return S.eleves.filter(e => !e.archive && isActive(e) && (groupe ? /^tg\d*$/.test(ccNorm(e.classe)) : ccNorm(e.classe) === k)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}
const ccElevesHtml = (c, court) => { const E = ccEleves(c); if (!E.length) return '<span class="muted">—</span>'; const groupe = /^tg$/.test(ccNorm(c.classe));
  return E.map(e => { const A = aeshEss(e); return `<span style="white-space:nowrap"><a href="#/eleves/${e.id}" onclick="event.stopPropagation()" style="color:inherit"><b>${esc(e.nom)}</b> ${esc(e.prenom)}</a>${groupe ? ` <span class="muted">(${esc(e.classe)})</span>` : ''}${!court && A.length ? ' · ' + A.map(a => `<span class="dot" style="background:${couleurAesh(a)}"></span>${esc(a.nom.split(' ')[0])}`).join(', ') : ''}</span>`; }).join('<br>') + (groupe ? '<div class="muted" style="font-size:11px">groupe à vérifier</div>' : ''); };
window.ccVuSemaine = lundi => { S.conseilsVus['sem:' + lundi] = new Date().toISOString(); commit('ess', `Rappel des conseils de classe de la semaine du ${frDate(lundi)} marqué comme vu`); };
window.ccRevoirSemaine = lundi => { delete S.conseilsVus['sem:' + lundi]; oublierVu('cc', 'sem:' + lundi); commit('ess', `Rappel des conseils de classe de la semaine du ${frDate(lundi)} remis`); };
function ccVerifierRappel() {
  try { const r = ccRappel(); if ((r.L.length || r.D.length) && !S.conseilsNotif['sem:' + r.lundi]) { S.conseilsNotif['sem:' + r.lundi] = new Date().toISOString(); save();
    toast([r.L.length ? `${r.L.length} conseil${r.L.length > 1 ? 's' : ''} de classe` : '', r.D.length ? `${r.D.length} date${r.D.length > 1 ? 's' : ''} de la cité` : ''].filter(Boolean).join(' et ') + ` la semaine du ${frCourt(r.lundi)}`);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — conseils de classe et dates de la semaine', { body: r.L.map(c => `${jourDe(c.date)} ${frDate(c.date).slice(0, 5)} ${heureTxt(c.heure)} · ${ccLib(c)}${c.salle ? ' · salle ' + c.salle : ''}`).concat(r.D.map(d => `${deQuand(d, true)} · ${d.titre}`)).join('\n') });
    majCompteurAlertes(); render(); } } catch (x) { }
  try { const auj = aujourdhui(), now = new Date(); const J = (S.conseils || []).filter(c => c.date === auj && ccMoment(c) >= now && !S.conseilsNotif['j0:' + c.id]).sort(ccTri); if (J.length) { J.forEach(c => { S.conseilsNotif['j0:' + c.id] = new Date().toISOString(); }); save();
    toast(`CONSEILS DE CLASSE AUJOURD'HUI : ${J.map(c => ccLib(c) + ' à ' + heureTxt(c.heure)).join(', ')}`);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — conseils de classe aujourd\'hui', { body: J.map(c => `${heureTxt(c.heure)} · ${ccLib(c)}${c.salle ? ' · salle ' + c.salle : ''}`).join('\n') });
    majCompteurAlertes(); render(); } } catch (x) { }
}
function bandeauConseils() {
  const r = ccRappel(); const p = $('#page'); if ((!r.L.length && !r.D.length) || r.vu || !p || p.querySelector('.bandeau-cc') || /^#\/conseils/.test(location.hash)) return;
  const auj = aujourdhui(); assurerStyleRV(); // 08/12 (Hanan) : dates en petite feuille de calendrier, comme dans Renfort / Absences
  const cal = (iso, avant = '', rouge = false) => `<span class="cc-cal">${avant ? `<small>${avant}</small>` : ''}${rvCal(iso)}${rouge ? '<small style="color:var(--bad);font-weight:700">aujourd\'hui</small>' : ''}</span>`;
  p.insertAdjacentHTML('afterbegin', `<div class="bandeau-cc no-print"><style>.bandeau-cc li{display:flex;align-items:center;gap:12px}.bandeau-cc li>span:last-child{flex:1}.cc-cal{display:flex;flex-direction:column;align-items:center;gap:1px;flex:none;min-width:52px}.cc-cal small{font-size:10.5px;color:var(--muted)}</style><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><b>${r.L.length ? 'Conseils de classe' + (r.D.length ? ' et dates' : '') : 'Dates de la cité'} de la semaine du ${frCourt(r.lundi)}</b><span><a class="btn sm" href="#/conseils">Voir le planning</a> <button class="btn sm" onclick="ccVuSemaine('${r.lundi}')">Vu</button></span></div><ul>${r.L.map(c => `<li>${cal(c.date, '', c.date === auj)}<span><span class="pill cc">Conseil</span> <b>${heureTxt(c.heure)}</b> · <b>${esc(ccLib(c))}</b>${c.salle ? ' · salle ' + esc(c.salle) : ''}${c.preside ? ' <span class="muted">(' + esc(c.preside) + ')</span>' : ''}</span></li>`).join('')}${r.D.map(d => `<li>${deFin(d) !== d.date ? cal(deFin(d), 'jusqu\'au') : cal(d.date, '', d.date === auj)}<span>${deHeures(d) ? '<b>' + deHeures(d) + '</b> · ' : ''}<b>${esc(d.titre)}</b>${d.detail ? ' <span class="muted">' + esc(d.detail.length > 90 ? d.detail.slice(0, 88) + '…' : d.detail) + '</span>' : ''}</span></li>`).join('')}</ul></div>`);
}
window.editConseil = id => { const c0 = (S.conseils || []).find(x => x.id === id); const c = c0 || { date: '', heure: '17:00', classe: '', precision: '', salle: '', preside: '', periode: '' };
  modal(`<h2>${c0 ? 'Conseil de classe ' + esc(ccLib(c0)) : 'Ajouter un conseil de classe'}</h2>
    <div class="grid g3" style="gap:10px"><label class="f">Date<input type="date" name="date" value="${esc(c.date)}" required></label>
    <label class="f">Heure<input type="time" name="heure" step="300" value="${esc(c.heure || '')}"></label>
    <label class="f">Salle<input type="text" name="salle" value="${esc(c.salle || '')}" placeholder="ex. A101"></label>
    <label class="f">Classe<input type="text" name="classe" value="${esc(c.classe)}" placeholder="ex. TSTMG2" required></label>
    <label class="f">Précision<input type="text" name="precision" value="${esc(c.precision || '')}" placeholder="ex. Mme Deroire"></label>
    <label class="f">Présidé par<input type="text" name="preside" value="${esc(c.preside || '')}" placeholder="ex. F. MARTIN"></label></div>
    <label class="f" style="margin-top:8px">Période<input type="text" name="periode" value="${esc(c.periode || '')}" placeholder="ex. 1er trimestre 2026-2027"></label>
    <p class="small" style="margin:8px 0 0;padding:6px 10px;border-radius:8px;background:#FBEAF1;color:#7A1F4B">📅 Le changement arrive tout seul dans « Mon agenda » des AESH qui suivent un élève de cette classe (2 minutes environ, cockpit ouvert).</p>`,
    f => { if (!f.date || !(f.classe || '').trim()) { alert('Indique au moins la date et la classe.'); return false; }
      const v = { date: f.date, heure: f.heure || '', classe: f.classe.trim(), precision: (f.precision || '').trim(), salle: (f.salle || '').trim(), preside: (f.preside || '').trim(), periode: (f.periode || '').trim() };
      if (c0) { Object.assign(c0, v, { manuel: true }); commit('ess', `Conseil de classe ${ccLib(c0)} modifié (${frDate(v.date)} ${heureTxt(v.heure)}, salle ${v.salle || '—'})`); }
      else { const n = { id: uid('cc'), ...v, manuel: true }; S.conseils.push(n); commit('ess', `Conseil de classe ${ccLib(n)} ajouté (${frDate(v.date)})`); }
      toast('Conseil de classe enregistré'); },
    c0 ? () => { S.conseils = S.conseils.filter(x => x.id !== id); commit('ess', `Conseil de classe ${ccLib(c0)} du ${frDate(c0.date)} supprimé`); } : null); };
window.editDateEtab = id => { const d0 = (S.datesEtab || []).find(x => x.id === id); const d = d0 || { date: '', fin: '', heure: '', heureFin: '', titre: '', detail: '' };
  modal(`<h2>${d0 ? esc(d0.titre) : 'Ajouter une date de la cité'}</h2>
    <div class="grid g3" style="gap:10px"><label class="f">Date<input type="date" name="date" value="${esc(d.date)}" required></label>
    <label class="f">Jusqu'au<input type="date" name="fin" value="${esc(d.fin || '')}"></label>
    <label class="f">Titre<input type="text" name="titre" value="${esc(d.titre)}" placeholder="ex. Téléthon" required></label>
    <label class="f">Heure de début<input type="time" name="heure" step="300" value="${esc(d.heure || '')}"></label>
    <label class="f">Heure de fin<input type="time" name="heureFin" step="300" value="${esc(d.heureFin || '')}"></label></div>
    <label class="f" style="margin-top:8px">Précisions<textarea name="detail" rows="3" placeholder="lieu, public, à savoir…">${esc(d.detail || '')}</textarea></label>
    <p class="small" style="margin:8px 0 0;padding:6px 10px;border-radius:8px;background:#FBEAF1;color:#7A1F4B">📅 Cette date arrive toute seule dans « Mon agenda » de toutes les AESH (2 minutes environ, cockpit ouvert).</p>`,
    f => { if (!f.date || !(f.titre || '').trim()) { alert('Indique au moins la date et le titre.'); return false; }
      if (f.fin && f.fin < f.date) { alert('La date de fin est avant la date de début.'); return false; }
      const v = { date: f.date, fin: f.fin && f.fin > f.date ? f.fin : '', heure: f.heure || '', heureFin: f.heureFin || '', titre: f.titre.trim(), detail: (f.detail || '').trim() };
      if (d0) { Object.assign(d0, v, { manuel: true }); commit('ess', `Date de la cité « ${v.titre} » modifiée (${frDate(v.date)})`); }
      else { const n = { id: uid('de'), ...v, manuel: true }; S.datesEtab.push(n); commit('ess', `Date de la cité « ${n.titre} » ajoutée (${frDate(v.date)})`); }
      toast('Date enregistrée'); },
    d0 ? () => { S.datesEtab = S.datesEtab.filter(x => x.id !== id); commit('ess', `Date de la cité « ${d0.titre} » du ${frDate(d0.date)} supprimée`); } : null); };
function deListe(toutes, auj, lundi) {
  const finSem = (() => { const d = new Date(lundi + 'T12:00:00'); d.setDate(d.getDate() + 6); return isoLocal(d); })();
  const mois = {}; toutes.forEach(d => { (mois[d.date.slice(0, 7)] ||= []).push(d); });
  return Object.keys(mois).sort().map(m => { const L = mois[m], titre = new Date(m + '-15T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), fini = L.every(d => deFin(d) < auj);
    const corps = L.map(d => { const passee = deFin(d) < auj, enCours = d.date <= auj && deFin(d) >= auj, semaine = !passee && d.date <= finSem && deFin(d) >= lundi, j = new Date(d.date + 'T12:00:00');
      return `<tbody class="cc-jour ${passee ? 'passee' : semaine ? 'semaine' : ''}"><tr class="ess-row" onclick="editDateEtab('${d.id}')" title="Cliquer pour modifier">
        <td class="ess-date"><span class="ess-cal"><b>${j.getDate()}</b><small>${jourDe(d.date).slice(0, 3)}</small></span>${enCours ? '<div><span class="pill bad">' + (deFin(d) === d.date ? 'aujourd\'hui' : 'en cours') + '</span></div>' : semaine ? '<div><span class="pill ok">cette semaine</span></div>' : ''}</td>
        <td class="small">${deFin(d) !== d.date ? `<b>du ${frCourt(d.date)} au ${frCourt(deFin(d))}</b>` : ''}${deHeures(d) ? `<b>${deHeures(d)}</b>` : deFin(d) !== d.date ? '' : '<span class="muted">journée</span>'}</td>
        <td><b>${esc(d.titre)}</b>${d.detail ? `<div class="small muted">${esc(d.detail)}</div>` : ''}</td>
        <td class="no-print" style="text-align:right"><button type="button" class="btn sm" onclick="event.stopPropagation();editDateEtab('${d.id}')">Modifier</button></td></tr></tbody>`; }).join('');
    return `<div class="ess-mois ${fini ? 'fini' : ''}"><h3 class="ess-titre-mois cc">${titre.charAt(0).toUpperCase() + titre.slice(1)} <span class="pill ${fini ? 'neutral' : 'cc'}">${L.length} date${L.length > 1 ? 's' : ''}</span>${fini ? ' <span class="small muted">terminé</span>' : ''}</h3><table class="t compact ess-t cc-t"><thead><tr><th style="width:70px">Date</th><th>Heure</th><th>Événement</th><th class="no-print"></th></tr></thead>${corps}</table></div>`; }).join('');
}
let ccVue = null;
window.ccSemaine = n => { ccVue = lundiSuivant(ccVue || ccLundiRappel(), n); render(); };
window.ccAujourdhui = () => { ccVue = null; render(); };
function ccParMois(toutes, auj, lundi) {
  const finSem = (() => { const d = new Date(lundi + 'T12:00:00'); d.setDate(d.getDate() + 6); return isoLocal(d); })();
  const tete = '<thead><tr><th style="width:70px">Date</th><th>Heure</th><th>Classe</th><th>Salle</th><th>Présidé par</th><th>Élèves suivis · AESH</th><th class="no-print"></th></tr></thead>';
  const mois = {}; toutes.forEach(c => { (mois[c.date.slice(0, 7)] ||= []).push(c); });
  return Object.keys(mois).sort().map(m => { const L = mois[m], titre = new Date(m + '-15T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), fini = L.every(c => c.date < auj), enCours = m === auj.slice(0, 7);
    const jours = {}; L.forEach(c => { (jours[c.date] ||= []).push(c); });
    const corps = Object.keys(jours).sort().map(j => { const J = jours[j], d = new Date(j + 'T12:00:00'), passee = j < auj, semaine = j >= lundi && j <= finSem && !passee, jour = j === auj;
      return `<tbody class="cc-jour ${passee ? 'passee' : semaine ? 'semaine' : ''}">${J.map((c, i) => `<tr class="ess-row" onclick="editConseil('${c.id}')" title="Cliquer pour modifier">
        ${i === 0 ? `<td class="ess-date" rowspan="${J.length}"><span class="ess-cal"><b>${d.getDate()}</b><small>${jourDe(j).slice(0, 3)}</small></span>${jour ? '<div><span class="pill bad">aujourd\'hui</span></div>' : semaine ? '<div><span class="pill ok">cette semaine</span></div>' : ''}</td>` : ''}
        <td class="small"><b>${heureTxt(c.heure) || '<span class="muted">heure ?</span>'}</b></td>
        <td><b>${esc(c.classe)}</b>${c.precision ? ` <span class="muted">${esc(c.precision)}</span>` : ''}</td>
        <td class="small">${c.salle ? `<span class="pill neutral">${esc(c.salle)}</span>` : '<span class="muted">salle ?</span>'}</td>
        <td class="small">${esc(c.preside || '') || '<span class="muted">—</span>'}</td>
        <td class="small">${ccElevesHtml(c)}</td>
        <td class="no-print" style="text-align:right"><button type="button" class="btn sm" onclick="event.stopPropagation();editConseil('${c.id}')">Modifier</button></td></tr>`).join('')}</tbody>`; }).join('');
    return `<div class="ess-mois ${fini ? 'fini' : ''}"><h3 class="ess-titre-mois cc${enCours ? ' en-cours' : ''}">${titre.charAt(0).toUpperCase() + titre.slice(1)} <span class="pill ${fini ? 'neutral' : 'cc'}">${L.length} conseil${L.length > 1 ? 's' : ''}</span>${fini ? ' <span class="small muted">terminé</span>' : ''}</h3><table class="t compact ess-t cc-t">${tete}${corps}</table></div>`; }).join('');
}
function pageConseils() {
  setTitle('Conseils de classe et dates', '<button class="btn" onclick="editConseil()">+ Ajouter un conseil</button> <button class="btn" onclick="editDateEtab()">+ Ajouter une date</button>');
  const auj = aujourdhui(), lundiR = ccLundiRappel(), lundi = ccVue || lundiR, now = new Date();
  const toutes = (S.conseils || []).slice().sort(ccTri), avenir = toutes.filter(c => ccMoment(c) >= now), sem = ccDeLaSemaine(lundi), r = ccRappel();
  const fin = new Date(lundi + 'T12:00:00'); fin.setDate(fin.getDate() + 6);
  const kpi = (v, l, k = '') => `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const periodes = [...new Set(toutes.map(c => c.periode).filter(Boolean))];
  const jours = {}; sem.forEach(c => { (jours[c.date] ||= []).push(c); });
  const cartesSem = Object.keys(jours).sort().map(j => { const d = new Date(j + 'T12:00:00'), passe = j < auj;
    return `<div class="cc-carte ${j === auj ? 'auj' : passe ? 'passee' : ''}"><div class="cc-carte-h"><span class="ess-cal"><b>${d.getDate()}</b><small>${jourDe(j).slice(0, 3)}</small></span><b>${jourDe(j)} ${frCourt(j)}</b>${j === auj ? ' <span class="pill bad">aujourd\'hui</span>' : ''}</div>
      ${jours[j].map(c => `<div class="cc-ligne" onclick="editConseil('${c.id}')"><span class="cc-h">${heureTxt(c.heure)}</span><span class="grow"><b>${esc(c.classe)}</b>${c.precision ? ' <span class="muted">' + esc(c.precision) + '</span>' : ''}<div class="small muted">${c.salle ? 'salle <b style="color:var(--ink,inherit)">' + esc(c.salle) + '</b>' : 'salle ?'}${c.preside ? ' · ' + esc(c.preside) : ''}</div>${ccEleves(c).length ? `<div class="small" style="margin-top:2px">${ccElevesHtml(c)}</div>` : ''}</span></div>`).join('')}</div>`; }).join('');
  const notifOk = 'Notification' in window ? Notification.permission : 'indispo';
  const dates = (S.datesEtab || []).filter(d => d.date).slice().sort(deTri), datesAvenir = dates.filter(d => deFinMoment(d) >= now), semD = deDeLaSemaine(lundi);
  const datesSem = semD.length ? `<div class="cc-dates-sem" style="margin-bottom:10px"><div class="small muted" style="margin-bottom:4px">Dates de la cité cette semaine-là</div><ul style="margin:0;padding-left:18px">${semD.map(d => `<li style="cursor:pointer" onclick="editDateEtab('${d.id}')"><b>${esc(d.titre)}</b> · ${esc(deQuand(d))}${d.detail ? ' <span class="small muted">' + esc(d.detail) + '</span>' : ''}</li>`).join('')}</ul></div>` : '';
  $('#page').innerHTML = `<div class="kpis" style="margin-bottom:14px">${kpi(avenir.length, 'conseils à venir')}${kpi(datesAvenir.length, 'dates de la cité à venir')}${kpi(ccSemaineEnCours().length, 'cette semaine')}${kpi(ccDeLaSemaine(lundiSuivant(isoLocal(lundiDe(auj)), 1)).length, 'semaine suivante')}${kpi(toutes.length, 'au planning' + (periodes.length ? ' (' + esc(periodes.join(', ')) + ')' : ''))}</div>
  <div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><h2 style="margin:0">Semaine du ${frCourt(lundi)} au ${frCourt(isoLocal(fin))}${lundi === lundiR ? ' <span class="pill ok">semaine du rappel</span>' : ''}</h2><span class="no-print"><button class="btn sm" onclick="ccSemaine(-1)">← précédente</button> <button class="btn sm" onclick="ccAujourdhui()">cette semaine</button> <button class="btn sm" onclick="ccSemaine(1)">suivante →</button></span></div>
    <p class="small muted" style="margin:6px 0 10px">Chaque lundi, l'appli te rappelle les conseils de classe et les dates de la cité de la semaine (bandeau en haut de chaque page et notification du Mac si l'appli est ouverte ; le week-end, ceux de la semaine qui vient). Le jour même, un second rappel s'affiche. « Vu » retire le bandeau pour la semaine.${lundi === lundiR && r.L.length ? (r.vu ? ` <button class="btn sm ghost no-print" onclick="ccRevoirSemaine('${lundi}')">Remettre le bandeau</button>` : ` <button class="btn sm no-print" onclick="ccVuSemaine('${lundi}')">Vu</button>`) : ''}</p>
    ${datesSem}${sem.length ? `<div class="cc-cartes">${cartesSem}</div>` : '<div class="empty">Aucun conseil de classe cette semaine-là.</div>'}</div>
  <div class="card" style="margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><h2 style="margin:0">Dates de la cité scolaire <span class="small muted">${dates.length} date${dates.length > 1 ? 's' : ''}${dates.some(d => d.source) ? ' · ' + esc([...new Set(dates.map(d => d.source).filter(Boolean))].join(', ')) : ''}</span></h2><button class="btn sm no-print" onclick="editDateEtab()">+ Ajouter une date</button></div>
    ${dates.length ? '<div style="margin-top:8px">' + deListe(dates, auj, isoLocal(lundiDe(auj))) + '</div>' : '<div class="empty">Aucune date enregistrée. Clique sur « + Ajouter une date » (sortie, CA, formation, remise des bulletins…).</div>'}
    <p class="small muted" style="margin:8px 0 0">Ces dates s'affichent aussi dans le bandeau de la semaine et dans les Alertes. Un clic sur une ligne permet de la modifier ou de la supprimer.</p></div>
  <div class="card" style="margin-top:14px"><h2>Tous les conseils de classe <span class="small muted">${toutes.length} conseil${toutes.length > 1 ? 's' : ''}${toutes[0] && toutes[0].source ? ' · ' + esc(toutes[0].source) : ''}</span></h2>
    <div class="ess-legende small no-print"><span><i class="ess-l semaine"></i>cette semaine</span><span><i class="ess-l passee"></i>passé</span></div>
    ${toutes.length ? ccParMois(toutes, auj, isoLocal(lundiDe(auj))) : '<div class="empty">Aucun conseil de classe enregistré. Importe le planning dans « Données &amp; exports › Importer une mise à jour », ou clique sur « + Ajouter un conseil ».</div>'}
    <p class="small muted" style="margin:8px 0 0">Un clic sur une ligne permet de modifier la date, l'heure, la salle ou de supprimer le conseil. La colonne « Élèves suivis » montre les élèves du cockpit inscrits dans cette classe et leurs AESH.</p>
    ${notifOk === 'default' ? '<button class="btn sm no-print" onclick="essNotifPerm()">Activer les notifications du Mac pour les rappels</button>' : ''}</div>`;
}

// Statut du dossier MDPH d'après la date de validité de la notification (documents, à défaut le tableau PIAL), sauf statut saisi à la main
const STATUTS_A_LA_MAIN = ['Dossier à monter', 'Vigilance (sans dossier)', 'Sorti / fin de notification'];
function anneeScolaireRef() { const m = ((S.calendrier && S.calendrier.annee) || '').match(/(\d{4})/); const y = m ? +m[1] : new Date().getFullYear(); return { debut: y + '-09-01', fin: (y + 1) + '-08-31', libelle: y + '-' + (y + 1) }; }
function statutCalcule(e) {
  const A = anneeScolaireRef(), P = ((window.PIAL_DONNEES && window.PIAL_DONNEES.eleves) || {})[cleEleve(e)], suf = e.type === 'Individuel' ? 'AESHi' : 'AESHm';
  const fin = e.notifFin || (P && P.fin) || '';
  if (fin && fin >= A.debut) return { statut: 'Notifié', raison: `notification valable jusqu'au ${frDate(fin)}` };
  if (fin) return { statut: 'Dossier renouvellement déposé ' + suf, raison: `notification échue le ${frDate(fin)} : renouvellement pour ${A.libelle}` };
  if (P) {
    if (P.statut === 'En attente de renouvellement') return { statut: 'Dossier renouvellement déposé ' + suf, raison: `PIAL : en attente de renouvellement (${A.libelle})` };
    if (/^En attente de 1e/.test(P.statut)) return { statut: 'Dossier 1ère demande déposé ' + suf, raison: 'PIAL : en attente de 1ʳᵉ notification' };
    if (P.statut === 'Accompagné') return { statut: 'Notifié', raison: 'PIAL : accompagné' };
  }
  return null;
}
function appliquerStatuts() {
  let n = 0; const P = (window.PIAL_DONNEES && window.PIAL_DONNEES.eleves) || {};
  S.eleves.forEach(e => {
    if (e.archive || STATUTS_A_LA_MAIN.includes(e.statut) || e.statutManuel) return;
    if (!e.notifFin && P[cleEleve(e)] && P[cleEleve(e)].fin) { e.auto = e.auto || {}; e.notifFin = P[cleEleve(e)].fin; e.auto.notifFin = 'tableau PIAL'; }
    const r = statutCalcule(e); if (!r) return;
    e.statutAuto = r.raison;
    if (e.statut !== r.statut) { log('dossier', `${e.nom} ${e.prenom} : statut ${e.statut} → ${r.statut} (${r.raison})`); e.statut = r.statut; n++; }
  });
  return n;
}
window.statutAuto = id => { const e = eleve(id); e.statutManuel = false; appliquerStatuts(); commit('dossier', `${e.nom} ${e.prenom} : statut recalculé d'après la date de validité`); };

/* ---- dossiers « Aménagements / Notifications » et « EDT AESH » (rapprochement automatique des fichiers) ---- */
// js/documents.js absent ou ancien (ex. sur le Mac) : l'appli continue de marcher, simplement sans rapprochement des documents
const DOCS_LIB = () => window.DOCUMENTS || { rapprocher: () => ({ parEleve: {}, aClasser: [] }), rapprocherEdt: () => ({ parAesh: {}, aClasser: [] }), ORDRE_TYPES: ['MOPPS', 'PPS', 'MDPH / notification', 'PAI', 'PAP', 'GEVASCO', 'Contrat d’aménagement', 'Autre document'] };
let DOSS = { source: '', maj: '', docs: { parEleve: {}, aClasser: [] }, edt: { parAesh: {}, aClasser: [] }, tous: [], nbDocs: 0, nbEdt: 0 };
async function chargerDossiers() {
  let docs = [], edt = [], source = 'index', maj = '';
  try {
    if (window.cockpitFS) { docs = await window.cockpitFS.listDocuments(); edt = await window.cockpitFS.listEdt(); source = 'dossier'; maj = new Date().toISOString(); }
    else if (window.DOSSIERS_INDEX) { docs = window.DOSSIERS_INDEX.docs || []; edt = window.DOSSIERS_INDEX.edt || []; maj = window.DOSSIERS_INDEX.genere || ''; }
  } catch (e) { console.warn('Dossiers illisibles', e); }
  const rapDocs = DOCS_LIB().rapprocher(docs, S.eleves), rapEdt = DOCS_LIB().rapprocherEdt(edt, equipe());
  const tous = []; Object.values(rapDocs.parEleve).forEach(l => l.forEach(f => { f.i = tous.length; tous.push(f); })); rapDocs.aClasser.forEach(a => { a.fichier.i = tous.length; tous.push(a.fichier); });
  DOSS = { source, maj, docs: rapDocs, edt: rapEdt, tous, nbDocs: docs.length, nbEdt: edt.length };
  if (/^#\/(eleves\/|aesh\/|parametres)/.test(location.hash)) render();
}
window.ouvrirDoc = i => { const f = DOSS.tous[i]; if (!f) return; if (window.cockpitFS && window.cockpitFS.openDocument && f.rel) window.cockpitFS.openDocument(f.rel); else window.open(f.url, '_blank'); };
// MOPPS / GEVASCO de l'élève : le fichier (PDF ou image) du dossier « Aménagements / Notifications », le plus récent s'il y en a plusieurs
const docsDeType = (e, type) => ((DOSS.docs.parEleve || {})[e.id] || []).filter(f => f.type === type).sort((x, y) => String(y.annee).localeCompare(String(x.annee)) || (y.mtime || 0) - (x.mtime || 0));
function lienDoc(e, type, libelle) {
  const L = docsDeType(e, type);
  if (!L.length) return `<span class="muted" title="Aucun ${libelle} dans le dossier de cet élève">—</span>`;
  return `<a href="javascript:ouvrirDoc(${L[0].i})" title="Ouvrir : ${esc(L[0].name)}${L.length > 1 ? ' (' + (L.length - 1) + ' autre' + (L.length > 2 ? 's' : '') + ' dans la fiche)' : ''}">${libelle}</a>${L.length > 1 ? ` <span class="muted">(${L.length})</span>` : ''}`;
}
const edtAesh = a => { const f = DOSS.edt.parAesh[a.id]; if (f) return { url: f.url, name: f.name }; return a.edt ? { url: 'edt-aesh/' + encodeURIComponent(a.edt), name: a.edt } : null; };
// statut du dossier + date de dépôt quand le dossier est déposé (« Dossier renouvellement déposé AESHm — déposé le … »)
// Pastille de validité de la notification (même présentation que le tableau « Décisions MDPH / PPS ») : en cours / échue / échue avec renouvellement déposé
function pastilleValidite(e, court = false) {
  if (!e.notifFin) return '';
  if (e.notifFin >= aujourdhui()) return `<span class="pill ok" title="Notification valable jusqu'au ${frDate(e.notifFin)}">en cours</span>`;
  if (/déposé/.test(e.statut || '')) return ''; // déjà dit par le statut (« Échue - renouvellement déposé … ») : pas de doublon
  return `<span class="pill bad" title="Notification échue le ${frDate(e.notifFin)} : pas de renouvellement déposé">échue</span>`;
}
// libellé du statut : « Échue - renouvellement déposé AESHi / AESHm » quand la notification est échue et le renouvellement déposé
const statutTxt = e => { let t = e.statut || ''; if (/^Dossier renouvellement déposé/.test(t) && e.notifFin && e.notifFin < aujourdhui()) t = t.replace(/^Dossier renouvellement déposé/, 'Échue - renouvellement déposé'); return t + (/déposé/.test(e.statut || '') && e.depotDate ? ` — déposé le ${frDate(e.depotDate)}` : ''); };
function statutNote(e) {
  if (e.statutManuel) return `<dt></dt><dd class="small muted">Statut saisi à la main · <a href="javascript:statutAuto('${e.id}')">recalculer d'après la date de validité</a></dd>`;
  if (e.statutAuto) return `<dt></dt><dd class="small muted" title="Le statut se met à jour automatiquement d'après la date de validité de la notification MDPH">Statut calculé : ${esc(e.statutAuto)}</dd>`;
  return '';
}
function carteDecisions(e) {
  const D = ((window.DOSSIERS_DONNEES && window.DOSSIERS_DONNEES.eleves) || {})[cleEleve(e)], dec = (D && D.decisions) || [], auj = aujourdhui();
  if (!dec.length) return '';
  const etat = x => x.debut > auj ? ['à venir', 'neutral'] : x.fin < auj ? ['échue', 'bad'] : ['en cours', 'ok'];
  return `<div class="card" style="margin-top:14px"><h2>Décisions MDPH / PPS — validité <span class="small muted">relevées dans les PPS, MOPPS et notifications</span></h2>
    <table class="t compact"><thead><tr><th>Décision</th><th>Période de validité</th><th>État</th><th>Décidée le</th><th>Document</th></tr></thead><tbody>${dec.map(x => { const [l, k] = etat(x); return `<tr><td><b>${esc(x.objet)}</b></td><td>du ${frDate(x.debut)} au ${frDate(x.fin)}</td><td><span class="pill ${k}">${l}</span></td><td class="small">${x.dateDecision ? frDate(x.dateDecision) : '—'}</td><td class="small muted">${esc(x.source || '')}</td></tr>`; }).join('')}</tbody></table>
    <p class="small muted" style="margin:8px 0 0">Le statut du dossier (Notifié, renouvellement déposé…) suit la validité de l'aide humaine (AESH). Un PPS est valable jusqu'à la fin du cycle en cours et peut être révisé à la demande de la famille.</p></div>`;
}
function carteProfil(e) {
  const pr = e.profil || { troubles: [], aides: [] }, src = it => it.manuel ? 'saisi dans la fiche' : 'relevé dans : ' + (it.sources || []).join(', ');
  const tr = (pr.troubles || []).map(t => `<span class="chip ${t.manuel ? 'mutu' : 'indiv'}" style="cursor:default" title="${esc(src(t))}">${esc(t.nom)}</span>`).join(' ');
  const ad = (pr.aides || []).map(a => `<li title="${esc(src(a))}">${esc(a.nom)}${a.manuel ? ' <span class="small muted">(saisi)</span>' : ''}</li>`).join('');
  const nbDocs = ((window.DOSSIERS_DONNEES && window.DOSSIERS_DONNEES.eleves[cleEleve(e)]) || { sources: [] }).sources.length;
  return `<div class="card" style="margin-top:14px"><h2>Troubles et aides à mettre en place <button class="btn sm no-print" style="float:right" onclick="editProfil('${e.id}')">Modifier</button></h2>
    <div class="grid g2" style="gap:14px"><div><b class="small">Troubles mentionnés</b><div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">${tr || '<span class="muted small">Aucun trouble relevé dans les documents.</span>'}</div></div>
    <div><b class="small">Aides et aménagements</b>${ad ? `<ul style="margin:6px 0 0;padding-left:18px">${ad}</ul>` : '<div class="muted small" style="margin-top:6px">Aucune aide relevée.</div>'}</div></div>
    <p class="small muted" style="margin:10px 0 0">Mentions relevées automatiquement dans les documents de l'élève (GEVASCO, PPS, MOPPS, notifications MDPH, PAI, PAP…) — ${nbDocs} document${nbDocs > 1 ? 's' : ''} lu${nbDocs > 1 ? 's' : ''}${pr.maj ? ', mise à jour du ' + new Date(pr.maj).toLocaleDateString('fr-FR') : ''}. Ce ne sont pas des diagnostics : survole une mention pour voir le document source. Les mentions saisies à la main sont conservées.</p></div>`;
}
/* ---- Suivis médicaux et paramédicaux (orthophonie, ergothérapie, psychologue, CMP, SESSAD…) ----
   e.suivis = [{ nom, detail, source, manuel }] : relevés dans les PPS / GEVASCO / MOPPS (fichier « Importer une mise à jour »)
   ou saisis à la main. Un import ajoute ou complète, il ne supprime jamais un suivi. */
function carteSuivis(e) {
  const L = e.suivis || [];
  const li = L.map(s => `<li><b>${esc(s.nom)}</b>${s.detail ? ' — ' + esc(s.detail) : ''}${s.source ? ` <span class="small muted">(${esc(s.source)})</span>` : s.manuel ? ' <span class="small muted">(saisi)</span>' : ''}</li>`).join('');
  return `<div class="card" style="margin-top:14px"><h2>Suivis médicaux et paramédicaux <button class="btn sm no-print" style="float:right" onclick="editSuivis('${e.id}')">Modifier</button></h2>
    ${li ? `<ul style="margin:6px 0 0;padding-left:18px">${li}</ul>` : '<div class="muted small">Aucun suivi noté.</div>'}
    <p class="small muted" style="margin:10px 0 0">Suivis écrits dans les PPS, GEVASCO et MOPPS (document entre parenthèses), ou saisis à la main.</p></div>`;
}
window.editSuivis = id => {
  const e = eleve(id), L = e.suivis || [];
  modal(`<h2>Suivis médicaux et paramédicaux — ${esc(e.prenom)} ${esc(e.nom)}</h2><div class="form-grid">
    <label class="f wide">Un suivi par ligne, sous la forme « Orthophonie — en libéral, 1 fois par semaine »<textarea name="suivis" rows="8">${esc(L.map(s => s.nom + (s.detail ? ' — ' + s.detail : '')).join('\n'))}</textarea></label></div>
    <p class="small muted">Le document source d'un suivi relevé est gardé tant que tu ne changes pas sa ligne.</p>`, d => {
    const lignes = [...new Set(String(d.suivis || '').split('\n').map(x => x.trim()).filter(Boolean))];
    e.suivis = lignes.map(l => { const m = l.split(/\s+[—–-]\s+/); const nom = m.shift().trim(), detail = m.join(' — ').trim(); const a = L.find(s => s.nom === nom && (s.detail || '') === detail); return a ? a : { nom, detail, manuel: true }; });
    commit('eleve', `${e.nom} ${e.prenom} : suivis médicaux modifiés`);
  });
};
/* ---- 09/12 (Hanan) : « À savoir » complété par la coordinatrice ----
   Ce qu'on sait d'un élève et qui n'est pas écrit dans le GEVASCO (ex. profil connu TSA), pour que les collègues qui le prennent
   en charge soient informées. SEULE la coordinatrice écrit (dans Cockpit) ; les collègues le lisent dans la fiche élève en ligne
   (fiches.html, chiffrée avec le code d'équipe), sans pouvoir le modifier. Jamais dans GitHub, jamais en clair dans Firebase.
   e.aSavoir = { profils: [id des Fiches outils], autre, texte, aide, eviter, maj }
   e.outilsDocs = [{ id, source }] : profils écrits noir sur blanc dans le GEVASCO, le PPS ou un bilan (fichier « Importer une mise à jour »,
   champ outilsDocs) : rattachés directement aux Fiches outils. Les profils seulement pressentis sont d'abord soumis à Hanan. */
const PROFILS_CONNUS = [['tsa', 'Autisme (TSA)'], ['tdah', 'TDAH'], ['dyslexie', 'Dyslexie / dysorthographie'], ['dyscalculie', 'Dyscalculie'], ['dyspraxie', 'Dyspraxie (TDC) / dysgraphie'], ['tdl', 'Dysphasie (TDL)'],
  ['caa', 'Non-verbal ou peu verbal'], ['anxiete', 'Anxiété / phobie scolaire'], ['tdi', 'Trouble du développement intellectuel'], ['hpi', 'Haut potentiel (HPI)'], ['sourd', 'Sourd ou malentendant'], ['malvoyant', 'Aveugle ou malvoyant'],
  ['chronique', 'Épilepsie / maladie chronique'], ['tics', 'Tics / Gilles de la Tourette']];
const profilTitre = id => (PROFILS_CONNUS.find(p => p[0] === id) || [id, id])[1];
const aSavoirVide = a => !a || !((a.profils || []).length || a.autre || a.texte || a.aide || a.eviter);
// Fiches outils à ouvrir depuis la fiche de l'élève : profils écrits dans les documents + profils ajoutés par la coordinatrice
const outilsEleve = e => [...new Set([...(e.outilsDocs || []).map(x => x.id), ...((e.aSavoir || {}).profils || [])])].filter(id => PROFILS_CONNUS.some(p => p[0] === id));
function carteASavoir(e) {
  const a = e.aSavoir || {}, vide = aSavoirVide(e.aSavoir), docs = (e.outilsDocs || []).filter(x => PROFILS_CONNUS.some(p => p[0] === x.id));
  const bloc = (t, v, ic) => v ? `<div style="margin-top:8px"><b class="small">${ic} ${t}</b><div style="white-space:pre-line;margin-top:2px">${esc(v)}</div></div>` : '';
  return `<div class="card" style="margin-top:14px;border-left:5px solid #8FB8DE"><h2>À savoir <span class="small muted">complété par toi, lu par les collègues</span> <button class="btn sm no-print" style="float:right" onclick="editASavoir('${e.id}')">${vide ? 'Compléter' : 'Modifier'}</button></h2>
    ${vide ? '<div class="muted small">Rien de noté. Ex. : un profil connu qui n\'est pas écrit dans le GEVASCO, ce qui l\'aide, ce qu\'il faut éviter.</div>' : `
    ${(a.profils || []).length || a.autre ? `<div style="display:flex;flex-wrap:wrap;gap:6px">${(a.profils || []).map(p => `<span class="chip" style="cursor:default;background:#E3EEF8;color:#24507A">${esc(profilTitre(p))}</span>`).join('')}${a.autre ? `<span class="chip" style="cursor:default;background:#E3EEF8;color:#24507A">${esc(a.autre)}</span>` : ''}</div>` : ''}
    ${bloc('À savoir', a.texte, '💡')}${bloc('Ce qui l\'aide', a.aide, '✓')}${bloc('À éviter', a.eviter, '⛔')}`}
    ${docs.length ? `<div style="margin-top:10px"><b class="small">📄 Écrit dans les documents (rattaché aux Fiches outils)</b><div style="margin-top:4px">${docs.map(x => `<span class="chip" style="cursor:default;background:#E3EEF8;color:#24507A" title="${esc(x.source || '')}">${esc(profilTitre(x.id))}</span> <span class="small muted">${esc(x.source || '')}</span>`).join('<br>')}</div></div>` : ''}
    <p class="small muted" style="margin:10px 0 0">Apparaît dans la fiche élève en ligne des collègues (chiffrée avec le code d'équipe), dans un cadre « À savoir, transmis par la coordinatrice »${a.maj ? ', mis à jour le ' + new Date(a.maj).toLocaleDateString('fr-FR') : ''}. Les collègues ne peuvent pas le modifier.</p></div>`;
}
window.editASavoir = id => {
  const e = eleve(id), a = e.aSavoir || {}, P0 = new Set(a.profils || []);
  modal(`<h2>À savoir — ${esc(e.prenom)} ${esc(e.nom)} (${esc(e.classe || '')})</h2>
    <p class="small muted" style="margin:0 0 10px">Ce que tu sais de l'élève et qui n'est pas écrit dans le GEVASCO. Les collègues le liront dans la fiche élève ; elles ne peuvent pas le modifier.</p>
    ${(e.outilsDocs || []).length ? `<div class="small" style="font-weight:600;margin-bottom:4px">Écrit dans les documents</div><div style="margin-bottom:10px">${e.outilsDocs.map((x, i) => `<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="d_${i}" checked> ${esc(profilTitre(x.id))} <span class="muted">${esc(x.source || '')}</span></label>`).join('')}<div class="small muted">Décoche pour retirer un rattachement.</div></div>` : ''}
    <div class="small" style="font-weight:600;margin-bottom:4px">Profil connu (ajouté par toi)</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:4px 12px;margin-bottom:8px">${PROFILS_CONNUS.map(([k, t]) => `<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="p_${k}"${P0.has(k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>
    <div class="form-grid">
    <label class="f wide">Autre profil connu (facultatif)<input name="autre" value="${esc(a.autre || '')}" placeholder="ex. : trouble de l'attachement"></label>
    <label class="f wide">💡 À savoir<textarea name="texte" rows="3" placeholder="ex. : TSA connu de la famille, pas écrit dans le GEVASCO. Prévenir avant tout changement.">${esc(a.texte || '')}</textarea></label>
    <label class="f wide">✓ Ce qui l'aide<textarea name="aide" rows="3">${esc(a.aide || '')}</textarea></label>
    <label class="f wide">⛔ À éviter<textarea name="eviter" rows="3">${esc(a.eviter || '')}</textarea></label></div>`, d => {
    const n = { profils: PROFILS_CONNUS.map(p => p[0]).filter(k => d['p_' + k]), autre: String(d.autre || '').trim(), texte: String(d.texte || '').trim(), aide: String(d.aide || '').trim(), eviter: String(d.eviter || '').trim() };
    if (aSavoirVide(n)) delete e.aSavoir; else e.aSavoir = { ...n, maj: new Date().toISOString() };
    if (e.outilsDocs) { e.outilsDocs = e.outilsDocs.filter((x, i) => d['d_' + i]); if (!e.outilsDocs.length) delete e.outilsDocs; }
    commit('eleve', `${e.nom} ${e.prenom} : « À savoir » modifié`);
  });
};
// Fusion d'un import : ajoute les suivis absents, complète le détail / la source d'un suivi de même nom ; ne supprime rien.
const nomSuivi = n => nrmNom(n);
function fusionSuivis(e, L) { e.suivis = e.suivis || []; const ch = [];
  (L || []).forEach(s => { if (!s || !s.nom) return; const ex = e.suivis.find(x => nomSuivi(x.nom) === nomSuivi(s.nom));
    if (!ex) { e.suivis.push({ nom: s.nom, detail: s.detail || '', source: s.source || '' }); ch.push('+ ' + s.nom); return; }
    if (s.detail && !ex.detail) { ex.detail = s.detail; ch.push(s.nom + ' complété'); }
    if (s.source && !ex.source) { ex.source = s.source; if (!ch.includes(s.nom + ' complété')) ch.push(s.nom + ' : source ajoutée'); } });
  return ch; }
window.editProfil = id => {
  const e = eleve(id), pr = e.profil = e.profil || { troubles: [], aides: [], masques: { troubles: [], aides: [] } }, D = ((window.DOSSIERS_DONNEES && window.DOSSIERS_DONNEES.eleves) || {})[cleEleve(e)] || { troubles: [], aides: [] };
  modal(`<h2>Troubles et aides — ${esc(e.prenom)} ${esc(e.nom)}</h2><div class="form-grid">
    <label class="f wide">Troubles (un par ligne)<textarea name="troubles" rows="6">${esc((pr.troubles || []).map(t => t.nom).join('\n'))}</textarea></label>
    <label class="f wide">Aides et aménagements à mettre en place (un par ligne)<textarea name="aides" rows="10">${esc((pr.aides || []).map(a => a.nom).join('\n'))}</textarea></label></div>
    <p class="small muted">Les mentions relevées dans les documents reviennent à chaque mise à jour, sauf si tu les supprimes ici. Celles que tu ajoutes sont conservées.</p>`, d => {
    pr.masques = pr.masques || { troubles: [], aides: [] };
    const trait = (txt, auto, cle) => { const lignes = [...new Set(String(txt || '').split('\n').map(x => x.trim()).filter(Boolean))]; const autoNoms = auto.map(a => a.nom); const items = lignes.map(nom => { const a = auto.find(x => x.nom.toLowerCase() === nom.toLowerCase()); return a ? { nom: a.nom, sources: a.sources } : { nom, manuel: true }; }); pr.masques[cle] = autoNoms.filter(n => !items.some(i => !i.manuel && i.nom === n)); return items; };
    pr.troubles = trait(d.troubles, D.troubles || [], 'troubles'); pr.aides = trait(d.aides, D.aides || [], 'aides');
    commit('eleve', `${e.nom} ${e.prenom} : troubles et aides modifiés`);
  });
};
function carteDocuments(e) {
  const l = DOSS.docs.parEleve[e.id] || [];
  const groupes = (DOCS_LIB().ORDRE_TYPES || []).map(t => [t, l.filter(f => f.type === t)]).filter(([, x]) => x.length);
  const corps = groupes.length ? groupes.map(([t, x]) => `<div style="margin:6px 0"><b class="small">${esc(t)}</b><ul style="margin:3px 0 0;padding-left:18px">${x.map(f => `<li><a href="javascript:ouvrirDoc(${f.i})">${esc(f.name)}</a>${f.annee ? ` <span class="small muted">${esc(f.annee)}</span>` : ''}</li>`).join('')}</ul></div>`).join('')
    : `<p class="small muted" style="margin:4px 0 0">Aucun document trouvé. Dépose le fichier (PDF, photo…) dans le dossier « Aménagements / Notifications » avec <b>NOM Prénom</b> dans son nom : il apparaîtra ici automatiquement.</p>`;
  return `<div class="card" style="margin-top:14px"><h2>Documents <span class="small muted">MOPPS · PPS · MDPH · PAI · PAP · GEVASCO — ${l.length} fichier${l.length > 1 ? 's' : ''}</span></h2>${corps}</div>`;
}
function load() {
  const seed = window.PAS_SEED;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (seed && seed._seedVersion && saved._seedVersion !== seed._seedVersion && !saved._savedAt) { // 20/11 : jamais sur des données déjà enregistrées dans l'appli (sinon les élèves créés et les imports disparaissaient au démarrage)
        // Les données de référence (élèves, AESH, affectations, créneaux) ont été mises à jour depuis l'extérieur :
        // on les recharge automatiquement, en conservant l'historique (journal, archives) et les préférences déjà enregistrés.
        const fresh = JSON.parse(JSON.stringify(seed));
        fresh.journal = saved.journal || fresh.journal;
        fresh.archives = saved.archives || fresh.archives;
        fresh.segmentsRempl = saved.segmentsRempl || fresh.segmentsRempl;
        fresh.renforts = saved.renforts || fresh.renforts; if (saved.outils) fresh.outils = saved.outils; fresh.prisesOcc = saved.prisesOcc || fresh.prisesOcc; fresh.prisesRetirees = saved.prisesRetirees || {};
        fresh.pubApercu = saved.pubApercu || false; fresh.serveur = saved.serveur || fresh.serveur; fresh.evals = saved.evals || fresh.evals; fresh.evalsVues = saved.evalsVues || fresh.evalsVues; if (saved.questions) { fresh.questions = saved.questions; fresh.questionsAjoutees = saved.questionsAjoutees; }
        fresh.affConfirmees = saved.affConfirmees || fresh.affConfirmees; fresh.essVus = saved.essVus || fresh.essVus; fresh.prisesVues = saved.prisesVues || fresh.prisesVues; fresh.alertesAbs = saved.alertesAbs || fresh.alertesAbs; fresh.essRappels = saved.essRappels || fresh.essRappels; fresh.essNotif = saved.essNotif || fresh.essNotif; fresh.conseils = saved.conseils || fresh.conseils; fresh.datesEtab = saved.datesEtab || fresh.datesEtab; fresh.conseilsVus = saved.conseilsVus || fresh.conseilsVus; fresh.conseilsNotif = saved.conseilsNotif || fresh.conseilsNotif; // rappels d'ESS déjà envoyés
        fresh.absences = saved.absences || fresh.absences; // historique des absences : saisie de l'appli, conservée
        // saisies faites dans l'appli (calendrier, règles de l'équipe, souhaits, dispositif et compteur d'heures supplémentaires des AESH) : conservées
        if (saved.calendrier) fresh.calendrier = saved.calendrier;
        if (saved.regles) fresh.regles = saved.regles;
        (saved.aesh || []).forEach(sa => { const fa = fresh.aesh.find(x => x.id === sa.id); if (fa) ['statut', 'absenceDebut', 'absenceFin'].forEach(k => { if (sa[k] !== undefined) fa[k] = sa[k]; }); /* l'état d'absence appartient à l'appli (saisi par Cécile) : jamais réimposé par les données de référence */ if (fa && sa.souhaits) fa.souhaits = sa.souhaits; if (fa && sa.dispositif !== undefined) fa.dispositif = sa.dispositif; if (fa && sa.hs) fa.hs = (fa.hs && (fa.hs.rev || 0) > (sa.hs.rev || 0)) ? { ...sa.hs, autorise: fa.hs.autorise, depuis: fa.hs.depuis, rev: fa.hs.rev } : sa.hs; /* réglage du dépassement renouvelé dans les données (rev plus récente) : on le reprend, mais on garde les mouvements saisis */ });
        (saved.eleves || []).forEach(se => { const fe = fresh.eleves.find(x => x.id === se.id); if (!fe) return;
          ['manuel', 'auto', 'profil', 'statutManuel', 'suivis', 'aSavoir', 'outilsDocs'].forEach(k => { if (se[k] !== undefined) fe[k] = se[k]; });
          Object.keys(se.manuel || {}).forEach(c => { fe[c] = se[c]; }); if (se.statutManuel) fe.statut = se.statut; });
        S = migrate(fresh);
        window.__dataJustRefreshed = true;
        return;
      }
      S = migrate(saved);
      return;
    }
  } catch (e) { console.warn(e); }
  S = migrate(JSON.parse(JSON.stringify(seed)));
}
const QUESTIONS_INITIALES = []; // version en ligne : questions nominatives retirées
/* 28/11 : filet de sécurité des « Questions à poser ». Chaque question vue sur cet appareil est aussi gardée à part (cockpit-questions-secours).
   Une question ne disparaît plus que si elle est supprimée avec ✕ (son id est alors noté dans questionsSupprimees, qui suit la synchro).
   Si une synchro ou un enregistrement raté la fait disparaître, elle est remise automatiquement (et repart vers les autres appareils). */
const Q_SECOURS = 'cockpit-questions-secours';
let QUESTIONS_REMISES = 0, VUS_REMIS = false;
/* 28/11 : même filet pour les « Vu » (rappels d'ESS, conseils de classe de la semaine, remplacements, retours et annulations) :
   un rappel marqué « Vu » ne revient plus, même si une synchro ramène une version plus ancienne. « Revoir » le remet vraiment. */
const VUS_SECOURS = 'cockpit-vus-secours';
function lireSecoursVus() { try { const o = JSON.parse(localStorage.getItem(VUS_SECOURS) || '{}') || {}; return { ess: o.ess || {}, cc: o.cc || {}, prises: o.prises || [], abs: o.abs || [] }; } catch (e) { return { ess: {}, cc: {}, prises: [], abs: [] }; } }
function garderSecoursVus(s) {
  if (!s) return; const v = lireSecoursVus(), avant = JSON.stringify(v);
  Object.entries(s.essVus || {}).forEach(([k, d]) => { if (d) v.ess[k] = d; }); Object.entries(s.conseilsVus || {}).forEach(([k, d]) => { if (d) v.cc[k] = d; });
  (s.prisesVues || []).forEach(id => { if (!v.prises.includes(id)) v.prises.push(id); }); (s.alertesAbs || []).forEach(x => { if (x && x.vu && !v.abs.includes(x.id)) v.abs.push(x.id); });
  v.prises = v.prises.slice(-400); v.abs = v.abs.slice(-200);
  if (JSON.stringify(v) !== avant) try { localStorage.setItem(VUS_SECOURS, JSON.stringify(v)); } catch (e) { }
}
function restaurerVus(s) {
  const v = lireSecoursVus(); let n = 0; s.essVus = s.essVus || {}; s.conseilsVus = s.conseilsVus || {};
  Object.entries(v.ess).forEach(([k, d]) => { if (!s.essVus[k]) { s.essVus[k] = d; n++; } }); Object.entries(v.cc).forEach(([k, d]) => { if (!s.conseilsVus[k]) { s.conseilsVus[k] = d; n++; } });
  if (Array.isArray(s.prisesVues)) { const occ = new Set((s.prisesOcc || []).map(p => p.occId)); v.prises.forEach(id => { if (occ.has(id) && !s.prisesVues.includes(id)) { s.prisesVues.push(id); n++; } }); }
  (s.alertesAbs || []).forEach(x => { if (x && !x.vu && v.abs.includes(x.id)) { x.vu = true; n++; } });
  if (n) s._savedAt = new Date().toISOString();
  return n;
}
function oublierVu(type, k) { const v = lireSecoursVus(); if (type === 'cc') delete v.cc[k]; else if (type === 'ess') delete v.ess[k]; try { localStorage.setItem(VUS_SECOURS, JSON.stringify(v)); } catch (e) { } }
function lireSecoursQ() { try { return JSON.parse(localStorage.getItem(Q_SECOURS) || '{}') || {}; } catch (e) { return {}; } }
function garderSecoursQ(s) {
  if (!s || !Array.isArray(s.questions)) return; const sec = lireSecoursQ(), sup = new Set(s.questionsSupprimees || []); let ch = false;
  s.questions.forEach(q => { if (q && q.id && JSON.stringify(sec[q.id]) !== JSON.stringify(q)) { sec[q.id] = { ...q }; ch = true; } });
  Object.keys(sec).forEach(id => { if (sup.has(id)) { delete sec[id]; ch = true; } });
  if (ch) try { localStorage.setItem(Q_SECOURS, JSON.stringify(sec)); } catch (e) { }
}
function restaurerQuestions(s) {
  const sec = lireSecoursQ(), sup = new Set(s.questionsSupprimees || []), ids = new Set(s.questions.map(q => q.id)); let n = 0;
  Object.values(sec).forEach(q => { if (q && q.id && !ids.has(q.id) && !sup.has(q.id)) { s.questions.push({ ...q }); ids.add(q.id); n++; } });
  if (n) { s.questions.sort((a, b) => String(b.creeLe || '').localeCompare(String(a.creeLe || ''))); s.journal = s.journal || []; s.journal.unshift({ date: new Date().toISOString(), type: 'question', texte: `Questions à poser remises automatiquement : ${n}` }); s._savedAt = new Date().toISOString(); }
  return n;
}
// répartitions « à confirmer » confirmées par un clic : retenues (élève + AESH + heures) même quand les données de référence sont rechargées ; si les heures changent, la confirmation est à refaire
function cleAff(x) { return x.eleveId + '|' + x.aeshId + '|' + (x.heures ?? 0); }
/* ---- Doublons d'élèves (20/11) : même NOM + prénom = une seule fiche. Arrivaient quand le même fichier était importé sur deux
   appareils avant la synchro (chacun créait sa fiche). Fusion automatique, sans perte : la fiche la plus remplie est gardée,
   les champs vides sont complétés par l'autre, AESH, créneaux et code de fiche sont rattachés à la fiche gardée. ---- */
let DOUBLONS_FUSIONNES = [];
const cleNom = e => String((e.nom || '') + '|' + (e.prenom || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z|]+/g, ' ').replace(/ ?\| ?/, '|').trim();
const vide = v => v == null || v === '' || (Array.isArray(v) && !v.length);
function fusionnerDoublons(s) {
  const fus = [], groupes = {};
  (s.eleves || []).forEach(e => { if (e.nom) (groupes[cleNom(e)] ||= []).push(e); });
  Object.values(groupes).filter(g => g.length > 1).forEach(g => {
    const actifs = g.filter(e => !e.archive), L = (actifs.length ? actifs : g).slice().sort((a, b) => String(a.id).localeCompare(String(b.id))); // choix identique sur tous les appareils (sinon deux appareils garderaient chacun une fiche différente)
    const garde = L[0], autres = g.filter(e => e !== garde), ids = new Set(autres.map(e => e.id));
    autres.forEach(o => { Object.keys(o).forEach(k => { if (k === 'id' || k === 'archive') return;
      if (vide(garde[k]) && !vide(o[k])) garde[k] = o[k];
      else if (garde[k] && o[k] && typeof garde[k] === 'object' && !Array.isArray(garde[k]) && typeof o[k] === 'object') Object.keys(o[k]).forEach(k2 => { if (vide(garde[k][k2])) garde[k][k2] = o[k][k2]; }); }); });
    (s.affectations || []).forEach(a => { if (ids.has(a.eleveId)) a.eleveId = garde.id; });
    (s.creneaux || []).forEach(c => { if (ids.has(c.eleveId)) c.eleveId = garde.id; });
    (s.prisesOcc || []).forEach(p => { if (ids.has(p.eleveId)) p.eleveId = garde.id; });
    const codes = s.fiches && s.fiches.codes; if (codes) autres.forEach(o => { if (codes[o.id] && !codes[garde.id]) codes[garde.id] = codes[o.id]; delete codes[o.id]; });
    s.eleves = s.eleves.filter(e => !ids.has(e.id));
    fus.push(`${garde.nom} ${garde.prenom} (${g.length} fiches → 1)`);
  });
  if (fus.length) {
    const vu = {}; s.affectations = s.affectations.filter(a => { const k = a.eleveId + '|' + a.aeshId; if (vu[k]) { vu[k].heures = Math.max(+vu[k].heures || 0, +a.heures || 0); if (!a.aConfirmer) vu[k].aConfirmer = false; return false; } vu[k] = a; return true; });
    const vc = new Set(); s.creneaux = s.creneaux.filter(c => { const k = [c.aeshId, c.eleveId, c.jour, c.debut, c.fin, c.groupe || ''].join('|'); if (vc.has(k)) return false; vc.add(k); return true; });
  }
  const vcl = new Set(); s.classes = (s.classes || []).filter(c => { const k = String(c.nom || '').trim().toLowerCase(); if (k && vcl.has(k)) return false; vcl.add(k); return true; });
  return fus;
}
// 22/11 : changement de nom de Nadia (AESH SEGPA), appliqué une seule fois (drapeau nomHeritier2211) : fiche AESH et tous les textes
// où le nom apparaît (élèves, remarques, questions, conseils, journal...). L'adresse mail et le nom de la photo d'EDT ne sont pas touchés.
function renommerHeritier(s) {
  const re = /\bBEN[\s-]*KAA?[\s-]*KAA?\b|\bBENKAKA\b/gi, garder = new Set(['email', 'edt', 'id']);
  const parcourir = (o, k0) => { if (typeof o === 'string') return garder.has(k0) ? o : o.replace(re, 'HÉRITIER'); if (Array.isArray(o)) { o.forEach((v, i) => { o[i] = parcourir(v, k0); }); return o; }
    if (o && typeof o === 'object') Object.keys(o).forEach(k => { o[k] = parcourir(o[k], k); }); return o; };
  for (const k of ['aesh', 'eleves', 'classes', 'questions', 'conseils', 'datesEtab', 'journal', 'absences', 'archives', 'evals']) if (s[k]) parcourir(s[k], k);
}
// 26/11 : la classe MAV du lycée pro devient MAC partout (classes, élèves, EDT, conseils, ESS, textes). Noms et prénoms des personnes et journal non touchés.
function renommerMavEnMac(s) {
  const re = /MAV(?![A-Za-zÀ-ÿ])/g, conv = t => typeof t === 'string' ? t.replace(re, 'MAC') : t;
  const PERSONNES = new Set(['eleves', 'aesh']), SAUTER = new Set(['journal']);
  const marcher = (o, racine, dansPersonne) => {
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { if (o[i] && typeof o[i] === 'object') marcher(o[i], false, dansPersonne); else o[i] = conv(o[i]); } return; }
    for (const k of Object.keys(o)) {
      if (racine && SAUTER.has(k)) continue;
      const v = o[k], perso = racine ? PERSONNES.has(k) : dansPersonne;
      if (v && typeof v === 'object') marcher(v, false, perso);
      else if (!(dansPersonne && (k === 'nom' || k === 'prenom'))) o[k] = conv(v);
      const k2 = conv(k); if (k2 !== k && !(k2 in o)) { o[k2] = o[k]; delete o[k]; }
    }
  };
  marcher(s, true, false);
  // une classe MAC existait déjà : une seule fiche classe (la première), les autres sont retirées
  const vues = new Set(); s.classes = (s.classes || []).filter(c => { const n = String(c.nom || '').trim(); if (!/MAC/.test(n)) return true; if (vues.has(n)) return false; vues.add(n); return true; });
}
/* 11/12 (Hanan, Khalida TAYARA) : une AESH sortie de l'équipe « ne compte plus nulle part ». Ses liens élèves (affectations) et ses créneaux
   sont retirés des listes, PDF, EDT et de l'appli en ligne et rangés dans sa fiche (archiveAffectations / archiveCreneaux), ce qui permet de les remettre
   si la date de sortie est effacée. Règle permanente (pas de drapeau) : un ancien appareil qui renverrait ces liens par la synchro est nettoyé aussi. */
function archiverSorties(s) {
  const auj = aujourdhui(); let n = 0;
  (s.aesh || []).forEach(a => {
    if (!(a && a.dateSortie && auj >= a.dateSortie)) return;
    const af = (s.affectations || []).filter(x => x.aeshId === a.id), cr = (s.creneaux || []).filter(x => x.aeshId === a.id);
    if (af.length) { a.archiveAffectations = (a.archiveAffectations || []).concat(af.filter(x => !(a.archiveAffectations || []).some(y => y.eleveId === x.eleveId))); s.affectations = s.affectations.filter(x => x.aeshId !== a.id); n++; }
    if (cr.length) { a.archiveCreneaux = (a.archiveCreneaux || []).concat(cr.filter(x => !(a.archiveCreneaux || []).some(y => y.id === x.id))); s.creneaux = s.creneaux.filter(x => x.aeshId !== a.id); n++; }
    (s.creneaux || []).forEach(c => { if (c.remplacantId === a.id) { delete c.remplacantId; n++; } });
  });
  return n;
}
/* Réintégration (date de sortie effacée) : on remet ce qui avait été archivé, sans doublon. */
function restaurerSortie(a) {
  let n = 0;
  (a.archiveAffectations || []).forEach(x => { if (!S.affectations.some(y => y.aeshId === a.id && y.eleveId === x.eleveId)) { S.affectations.push(x); n++; } });
  (a.archiveCreneaux || []).forEach(x => { if (!S.creneaux.some(y => y.id === x.id)) { S.creneaux.push(x); n++; } });
  delete a.archiveAffectations; delete a.archiveCreneaux; return n;
}
function migrate(s) {
  s.affConfirmees = s.affConfirmees || []; s.affectations.forEach(x => { if (x.aConfirmer && s.affConfirmees.includes(cleAff(x))) x.aConfirmer = false; });
  s.schemaVersion = s.schemaVersion || 1;
  for (const k of ['aesh', 'eleves', 'classes', 'affectations', 'creneaux', 'journal', 'archives']) s[k] = s[k] || [];
  s.aesh.forEach(a => { a.statut = a.statut || 'Actif'; a.heuresAutres = a.heuresAutres ?? null; a.email = a.email || ''; a.hs = a.hs || { autorise: 0, depuis: '', mouvements: [] }; if (a.dispositif === undefined) a.dispositif = /SEGPA/i.test(a.remarques || '') ? 'SEGPA' : /ULIS/i.test(a.remarques || '') ? 'ULIS' : ''; });
  s.absences = s.absences || [];
  if (!s.coordoInit) { s.coordoInit = true; const co = s.aesh.filter(a => a.id === 'a9' && /^C[ée]cile\b/i.test(a.nom || '')); if (co.length === 1 && co[0].heuresCoordo == null) co[0].heuresCoordo = 1; } // 20/11 : 1 h de coordination (fiche AESH de la coordinatrice)
  if (!s.mailsCorr2111) { s.mailsCorr2111 = true; // 21/11 : adresses mail corrigées par Hanan (les anciennes revenaient en erreur)
    for (const [re, mail] of [[/\bLACROIX\b/i, 'Clacroix13@ac-lyon.fr'], [/\bBEN[\s-]*SAADI\b/i, 'Farida.Ben-Saadi@ac-lyon.fr']]) { const L = s.aesh.filter(a => re.test(a.nom || '')); if (L.length === 1) L[0].email = mail; }
  }
  if (!s.nomHeritier2211) { s.nomHeritier2211 = true; renommerHeritier(s); } // 22/11 : Nadia BEN KAA KAA (AESH SEGPA) s'appelle maintenant Nadia HÉRITIER
  // 24/11 : nouvelle AESH demandée par Hanan, Narya ALI, 26 h, arrive le 03/12/2026, sans élève pour l'instant. Ajoutée une seule fois (drapeau aeshAli2411),
  // identifiant et couleur fixes : deux appareils qui l'ajoutent obtiennent la même fiche (pas de doublon à la synchro). Rien n'est ajouté si une fiche Narya ALI existe déjà.
  if (!s.aeshAli2411) { s.aeshAli2411 = true;
    if (!s.aesh.some(a => /\bnarya\b/i.test(a.nom || '') && /\bali\b/i.test(a.nom || ''))) s.aesh.push({ id: 'a-ali-narya', nom: 'Narya ALI', site: 'Collège', quotite: 26, statut: 'Actif', absenceDebut: null, absenceFin: null, heuresAutres: null, heuresCoordo: null, longueDuree: false, dispositif: '', email: '', couleur: '#C2477D', remarques: "Arrivée dans l'équipe le 03/12/2026.", hs: { autorise: 0, depuis: '', mouvements: [] } });
  }
  // 25/11 : Narya ALI est en voie ordinaire, sa fiche doit être rose comme le reste de l'équipe en ordinaire (elle avait été créée en bleu). Une seule fois (drapeau couleurAli2511).
  // 26/11 : demande de Hanan, Khalida TAYARA (en arrêt longue durée) quitte l'équipe le 02/12/2026 : elle n'est plus comptée à partir de cette date.
  // Une seule fois (drapeau sortieTayara2611) ; une date déjà saisie dans sa fiche n'est pas écrasée. Sa fiche et son historique sont gardés.
  if (!s.classeMac2611) { s.classeMac2611 = true; renommerMavEnMac(s); }
  // 28/11 (demande de Hanan) : la classe SEGPA « 5e (à préciser) » est la 5e 1 (d'après l'EDT Pronote reçu le 28/11). Une seule fois, ne touche qu'à cette classe-là.
  if (!s.classe5e1Segpa2811) { s.classe5e1Segpa2811 = true; const AV = '5e (à préciser)'; let n = 0;
    (s.eleves || []).forEach(e => { if (e.classe === AV && e.site === 'SEGPA') { e.classe = '5e 1'; n++; } });
    (s.classes || []).forEach(c => { if (c.nom === AV && c.site === 'SEGPA') { if ((s.classes || []).some(x => x.nom === '5e 1' && x.site === 'SEGPA')) c.supprimer = true; else c.nom = '5e 1'; } });
    s.classes = (s.classes || []).filter(c => !c.supprimer);
    if (n) (s.journal = s.journal || []).unshift({ date: new Date().toISOString(), type: 'eleve', texte: 'Classe SEGPA « 5e (à préciser) » corrigée en « 5e 1 » (EDT Pronote du 28/11)' }); } // 26/11 : au lycée pro, la classe MAV s'appelle maintenant MAC (ex. 1MAV → 1MAC), partout
  // 28/11 (demande de Hanan) : l'élève mutualisée de 6e 6 (fiche e80) passe en 6e SEGPA (rattachée à la 6e 7 comme les autres 6e SEGPA).
  // Son AESH de la voie ordinaire (a8) et ses créneaux avec elle sont retirés ; l'AESH SEGPA se choisit ensuite dans sa fiche. Une seule fois.
  if (!s.passageSegpa2811) { s.passageSegpa2811 = true; const e = (s.eleves || []).find(x => x.id === 'e80' && x.classe === '6e 6' && x.site === 'Collège');
    if (e) { Object.assign(e, { classe: '6e 7', site: 'SEGPA', dispositif: 'SEGPA', niveau: '6e' });
      const nA = (s.affectations || []).length, nC = (s.creneaux || []).length;
      s.affectations = (s.affectations || []).filter(x => !(x.eleveId === 'e80' && x.aeshId === 'a8'));
      s.creneaux = (s.creneaux || []).filter(x => !(x.eleveId === 'e80' && x.aeshId === 'a8'));
      (s.journal = s.journal || []).unshift({ date: new Date().toISOString(), type: 'eleve', texte: `${e.nom} ${e.prenom} : passe de la 6e 6 en 6e SEGPA (6e 7) ; AESH de la voie ordinaire retirée (${nA - s.affectations.length} affectation, ${nC - s.creneaux.length} créneaux)` }); } }
  // 28/11, suite (décision de Hanan) : la classe est la 6e 1 SEGPA (supposée) ; ses AESH sont les AESH SEGPA (a20, a19) ; les 1,75 h et les 2 créneaux
  // de l'AESH a8 (mardi 8h10-9h05, jeudi 13h00-13h55, 6e 6) passent à l'autre élève mutualisé de la 6e 6 (fiche e30), sans changer l'EDT de l'AESH. Une seule fois.
  if (!s.passageSegpa2811b) { s.passageSegpa2811b = true; const e = (s.eleves || []).find(x => x.id === 'e80'), b = (s.eleves || []).find(x => x.id === 'e30' && x.classe === '6e 6');
    if (e && e.site === 'SEGPA' && (e.classe === '6e 7' || e.classe === '6e 6')) e.classe = '6e 1';
    if (e && e.site === 'SEGPA') ['a20', 'a19'].forEach(id => { if ((s.aesh || []).some(a => a.id === id) && !s.affectations.some(x => x.eleveId === 'e80' && x.aeshId === id)) s.affectations.push({ eleveId: 'e80', aeshId: id, heures: 0, aConfirmer: true }); });
    if (b && (s.aesh || []).some(a => a.id === 'a8')) { let n = 0;
      [[2, '08:10', '09:05', 'Maths Madi D134 (6e 6)'], [4, '13:00', '13:55', 'Français Bonnetain D133 (6e 6)']].forEach(([jour, debut, fin, matiere]) => {
        if (s.creneaux.some(x => x.aeshId === 'a8' && +x.jour === jour && x.debut === debut && x.eleveId !== 'e80')) return; // déjà pris : on ne crée pas de doublon
        s.creneaux.push({ id: 'k-segpa2811-' + jour, eleveId: 'e30', aeshId: 'a8', jour, debut, fin, matiere }); n++; });
      const af = s.affectations.find(x => x.eleveId === 'e30' && x.aeshId === 'a8'); if (af) af.heures = Math.round(((+af.heures || 0) + 1.75) * 4) / 4; else s.affectations.push({ eleveId: 'e30', aeshId: 'a8', heures: 1.75, aConfirmer: false });
      (s.journal = s.journal || []).unshift({ date: new Date().toISOString(), type: 'planning', texte: `${b.nom} ${b.prenom} : + 1,75 h et ${n} créneau${n > 1 ? 'x' : ''} repris de l'élève passée en SEGPA (même AESH, même emploi du temps)` }); } }
  if (!s.sortieTayara2611) { s.sortieTayara2611 = true; const L = s.aesh.filter(a => /\bTAYARA\b/i.test(a.nom || '')); if (L.length === 1 && !L[0].dateSortie) L[0].dateSortie = '2026-12-02'; }
  archiverSorties(s); // 11/12 : une AESH sortie de l'équipe est archivée (élèves et créneaux rangés dans sa fiche), à chaque chargement et après chaque synchro
  if (!s.couleurAli2511) { s.couleurAli2511 = true; s.aesh.forEach(a => { if (/\bnarya\b/i.test(a.nom || '') && /\bali\b/i.test(a.nom || '') && String(a.couleur || '').toUpperCase() === '#1F7A8C') a.couleur = '#C2477D'; }); }
  s.renforts = s.renforts || []; // 07/12 : rubrique Renfort
  s.prisesOcc = s.prisesOcc || []; s.prisesRetirees = s.prisesRetirees || {}; s.serveur = s.serveur || { url: '', cle: '' }; s.evals = s.evals || { maj: '', demandes: [] }; s.evalsVues = s.evalsVues || [];
  s.questions = s.questions || [];
  // questions ajoutées par Claude : chaque question n'est ajoutée qu'une fois (suivi dans questionsAjoutees), ce que Cécile supprime ou coche n'est pas recréé
  s.questionsAjoutees = s.questionsAjoutees || ['q1'];
  QUESTIONS_INITIALES.forEach(q => { if (!s.questionsAjoutees.includes(q.id) && !s.questions.some(x => x.id === q.id)) { s.questions.push({ ...q }); } if (!s.questionsAjoutees.includes(q.id)) s.questionsAjoutees.push(q.id); });
  s.questionsSupprimees = s.questionsSupprimees || []; QUESTIONS_REMISES += restaurerQuestions(s); garderSecoursQ(s); // 28/11 : filet de sécurité des questions
  s.essVus = s.essVus || {}; s.prisesVues = s.prisesVues || null; s.alertesAbs = s.alertesAbs || []; if (!s.alertesInit) { s.alertesInit = true; const lim = new Date(Date.now() - 7 * 864e5).toISOString(); (s.journal || []).filter(j => j.date >= lim && / réintégrée automatiquement \(fin de /.test(j.texte || '')).forEach(j => { const a = (s.aesh || []).find(x => j.texte.startsWith(x.nom + ' réintégrée')); const m = j.texte.match(/fin de (.+?) le (\d\d)\/(\d\d)\/(\d{4})/), n = (j.texte.match(/archivés : (\d+)/) || [])[1]; if (a && m && !s.alertesAbs.some(x => x.id === 'retour-' + a.id + '-' + m[4] + '-' + m[3] + '-' + m[2])) s.alertesAbs.push({ id: 'retour-' + a.id + '-' + m[4] + '-' + m[3] + '-' + m[2], type: 'retour', le: j.date, vu: false, aeshId: a.id, fin: m[4] + '-' + m[3] + '-' + m[2], motif: m[1], n: n ? +n : 0 }); }); } s.essRappels = s.essRappels || {}; s.essNotif = s.essNotif || {};
  s.conseils = s.conseils || []; s.conseilsVus = s.conseilsVus || {}; s.conseilsNotif = s.conseilsNotif || {}; s.datesEtab = s.datesEtab || [];
  if (restaurerVus(s)) VUS_REMIS = true; garderSecoursVus(s); // 28/11 : un « Vu » ne se perd plus
  if (!s.actuCite8) { s.actuCite8 = true; appliquerActuCite8(s); } // 22/11 : conseils du 1er trimestre (heures, salles) et dates de la cité, d'après l'Actu cité n° 8
  if (!s.datesExamsPaye2711) { s.datesExamsPaye2711 = true; appliquerDatesExamsPaye(s); } 
  if (!s.datesCite1311) { s.datesCite1311 = true; appliquerDatesCite1311(s); } if (!s.datesCite0912) { s.datesCite0912 = true; appliquerDatesCite0912(s); } if (!s.arretPlaquet1112) { s.arretPlaquet1112 = true; arretLongPlaquet(s); } if (!s.electionsPro1212) { s.electionsPro1212 = true; corrigerElectionsPro(s); } // 12/12 : élections pro jusqu'au 10/12 // 11/12 : dates à retenir (maj 09/12) ; Anthony PLAQUET en arrêt longue durée // 28/11 : dates à retenir de la cité (maj 13/11) et CFG 2027 // 27/11 : examens 2027, dates de paye 2026-2027, DELF scolaire 2027
  s.segmentsRempl = s.segmentsRempl || [];
  // historique des absences : une seule fiche par absence (aucun doublon quand les données de référence sont rechargées)
  s.aesh.forEach(a => { a.statut = motifNormalise(a.statut); }); s.absences.forEach(x => { x.motif = motifNormalise(x.motif); });
  s.aesh.forEach(a => { if (absente(a) && !s.absences.some(x => x.aeshId === a.id && (x.ouvert || (x.debut === (a.absenceDebut || '') && (x.fin || '') === (a.absenceFin || ''))))) s.absences.push({ id: 'abs' + a.id, aeshId: a.id, debut: a.absenceDebut || '', fin: a.absenceFin || '', motif: a.statut, ouvert: true }); });
  { const vus = new Set(); s.absences = s.absences.filter(x => { const k = [x.aeshId, x.debut || '', x.fin || '', x.ouvert ? 'o' : 'f'].join('|'); if (vus.has(k)) return false; vus.add(k); return true; }); }
  s.calendrier = s.calendrier || { annee: s.annee || '', refLundi: '', refQ: 'Q1', vacances: [], feries: [] };
  s.regles = Object.assign({ jours: true, horaires: true, niveaux: true }, s.regles || {}); delete s.regles.trou; delete s.regles.midi; // le comptage des trous a été supprimé
  DOUBLONS_FUSIONNES = fusionnerDoublons(s);
  NUMEROS_DONNES = numeroterFiches(s);
  return s;
}
/* 20/11 : chaque élève suivi reçoit tout seul son numéro de fiche à 4 chiffres (et donc son QR code), dès qu'il est créé
   (« Nouvel élève », import, synchro). Un numéro déjà donné ne change jamais (puces et QR déjà imprimés). Le numéro d'un
   nouvel élève est tiré de son identifiant : deux appareils qui le numérotent en même temps lui donnent le même. */
let NUMEROS_DONNES = 0;
// élève qui a une fiche : suivi (non archivé, pas sorti) ET notifié, ou déjà accompagné (AESH ou créneau)
const ficheConcernee = (s, e) => !e.archive && e.statut !== 'Sorti / fin de notification' && (e.statut === 'Notifié' || (s.affectations || []).some(a => a.eleveId === e.id && a.heures > 0) || (s.creneaux || []).some(c => c.eleveId === e.id));
function numeroterFiches(s) {
  if (!s.fiches) return 0; const codes = s.fiches.codes = s.fiches.codes || {};
  const pris = new Set(Object.values(codes).map(String)); let n = 0;
  (s.eleves || []).filter(e => ficheConcernee(s, e) && !codes[e.id]).sort((a, b) => String(a.id).localeCompare(String(b.id))).forEach(e => {
    let h = 2166136261; for (const ch of String(e.id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    let c = 1000 + h % 9000; while (pris.has(String(c))) c = c >= 9999 ? 1000 : c + 1;
    codes[e.id] = String(c); pris.add(String(c)); n++;
  });
  return n;
}
function save() { reunirSyncEnAttente(); numeroterFiches(S); garderSecoursQ(S); garderSecoursVus(S); S._savedAt = new Date().toISOString(); const txt = JSON.stringify(S);
  try { localStorage.setItem(KEY, txt); }
  catch (err) { // mémoire du navigateur pleine : on allège le journal puis on réessaie ; sinon on le dit clairement
    if (S.journal && S.journal.length > 200) { S.journal.length = 200; try { localStorage.setItem(KEY, JSON.stringify(S)); toast('Journal raccourci pour libérer de la place'); } catch (e2) { return erreurEnregistrement(e2); } }
    else return erreurEnregistrement(err); }
  const f = document.getElementById('savestate'); if (f) f.textContent = 'Enregistré ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
function log(type, texte) { S.journal.unshift({ date: new Date().toISOString(), type, texte }); if (S.journal.length > 2000) S.journal.length = 2000; }
function erreurEnregistrement(err) { console.error(err); const f = document.getElementById('savestate'); if (f) f.textContent = '⚠ Non enregistré';
  // 28/11 : message dans l'appli (alert() est bloqué sur certains appareils : l'avertissement passait inaperçu)
  demander("Attention : la modification est affichée mais n'a pas pu être enregistrée sur cet appareil (" + (err && (err.name || err.message) || err) + ").\nFais « Données & exports › Exporter JSON » pour ne rien perdre, puis préviens Claude.", { ok: 'Compris', annuler: null }); }
function commit(type, texte) { if (texte) log(type, texte); save(); if (enChangement) renduBientot(); else render(); }
// 20/11 : quand une modification vient d'un champ (heures, menu…), la page est redessinée juste après (le temps que le curseur
// arrive dans le champ suivant) : rien ne bouge sous le curseur, et le champ suivant garde la main.
let enChangement = false, renduPrevu = 0;
document.addEventListener('change', () => { enChangement = true; setTimeout(() => { enChangement = false; }, 0); }, true);
function renduBientot() { if (renduPrevu) return; renduPrevu = setTimeout(() => { renduPrevu = 0; render(); }, 0); }
window.printEdt = id => {
  const a = aesh(id); if (!a) return;
  const affs = affOfAesh(a).map(x => ({ ...x, e: eleve(x.eleveId) })).sort((p, q) => q.heures - p.heures);
  const bl = S.creneaux.filter(x => x.aeshId === id).map(cr => { const blk = crBlock(cr, 'aesh'); if (!blk) return null; blk.sub = cr.matiere || ''; return blk; }).filter(Boolean).concat(coordoBlocks(a));
  const conflits = chevauchements().filter(x => x.type === 'aesh' && x.id === id);
  const conflictIds = new Set(conflits.flatMap(x => [x.a.id, x.b.id]));
  const rows = affs.map(x => { const autres = affOf(x.e).filter(z => z.aeshId !== id && z.heures > 0).map(z => `${aesh(z.aeshId).nom} (${hf(z.heures)})`);
    return `<tr><td><b>${esc(x.e.nom)}</b> ${esc(x.e.prenom)}</td><td>${esc(x.e.classe)}</td><td>${x.e.type}</td><td class="num">${hf(x.heures)}</td><td>${autres.join(', ') || '—'}</td></tr>`; }).join('');
  const head = `<div class="print-title" style="display:block">Emploi du temps — ${esc(a.nom)}</div>
    <table class="print-summary"><thead><tr><th>Élève</th><th>Classe</th><th>Type</th><th class="num">Heures</th><th>Autres AESH</th></tr></thead><tbody>${rows}</tbody></table>`;
  const holder = document.getElementById('edt-print-render');
  const PAGE_BUDGET = 700; // hauteur utile d'une page A4 paysage (marges 10mm déduites), en px CSS
  // 1) rendu de mesure : on pose une hauteur de grille arbitraire pour connaître la place réellement prise par le titre + le tableau + l'en-tête de grille
  holder.style.cssText = 'display:block;position:fixed;left:-9999px;top:0;width:277mm';
  holder.innerHTML = head + weekGrid(bl, true, 'editCreneau', conflictIds, 400);
  const wk = holder.querySelector('.wk'), col = holder.querySelector('.col');
  const nonColH = holder.scrollHeight - col.getBoundingClientRect().height;
  const H = Math.max(380, Math.round(PAGE_BUDGET - nonColH));
  // 2) rendu final avec la hauteur de grille recalculée pour tenir sur une seule page
  holder.innerHTML = head + weekGrid(bl, true, 'editCreneau', conflictIds, H);
  holder.removeAttribute('style');
  document.body.classList.add('print-edt-only');
  window.print();
};
window.addEventListener('afterprint', () => { document.body.classList.remove('print-edt-only'); document.getElementById('edt-print-render').innerHTML = ''; });
const uid = p => p + Math.random().toString(36).slice(2, 8);

/* ====================== HELPERS ====================== */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hf = n => (n == null || n === '') ? '—' : n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' h';
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const num = v => { // accepte 2.25, 2,25, 2h15, 2:15 ; texte illisible → NaN
  if (v === '' || v == null) return null; if (typeof v === 'number') return v;
  const s = String(v).trim().replace(/\s+/g, ''); if (!s) return null;
  const m = s.match(/^(\d+)[hH:](\d{0,2})$/); if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
  return Number(s.replace(',', '.'));
};
/* Champs d'heures : saisie libre (virgule ou point), boutons − / + et flèches du clavier par pas de 0,25 h (15 min) */
const PAS_H = 0.25;
const hTxt = v => v == null || v === '' ? '' : String(v).replace('.', ',');
const champH = (attrs, v) => `<span class="h-champ"><input type="text" inputmode="decimal" autocomplete="off" class="h-input" ${attrs} value="${hTxt(v)}"><button type="button" class="h-pas h-moins" tabindex="-1" onmousedown="event.preventDefault()" onclick="pasH(this,-1)" title="Diminuer de 15 min" aria-label="Diminuer de 15 min">−</button><button type="button" class="h-pas" tabindex="-1" onmousedown="event.preventDefault()" onclick="pasH(this,1)" title="Augmenter de 15 min" aria-label="Augmenter de 15 min">+</button></span>`;
window.pasH = (el, sens, clavier) => { const i = el.parentNode.querySelector('input'); const v = num(i.value); const n = Math.max(i.dataset.neg ? -999 : 0, Math.round(((Number.isFinite(v) ? v : 0) + sens * PAS_H) / PAS_H) * PAS_H); i.value = hTxt(n);
  if (clavier) i.dataset.modif = '1'; else i.dispatchEvent(new Event('change', { bubbles: true })); };
document.addEventListener('keydown', ev => { const i = ev.target; if (!i.classList || !i.classList.contains('h-input') || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return; ev.preventDefault(); pasH(i, ev.key === 'ArrowUp' ? 1 : -1, true); });
document.addEventListener('focusout', ev => { const i = ev.target; if (i.dataset && i.dataset.modif) { delete i.dataset.modif; i.dispatchEvent(new Event('change', { bubbles: true })); } });
const H_ILLISIBLE = "Nombre d'heures non reconnu. Écris par exemple 2,25 (ou 2h15) pour 2 h 15 min.";
const byId = (arr, id) => arr.find(x => x.id === id);
const eleve = id => byId(S.eleves, id);
const aesh = id => byId(S.aesh, id);
const ini = a => a.nom.split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 3);
const couleurAesh = a => absente(a) ? '#B0B4BA' : a.couleur;
const CLASSE_COLOR_OVERRIDES = { '4e 3': '#E0A526', '2nde 1': '#D98F17', '3e 5': '#83C34B', '4e 2': '#4CA658' };
const classeColor = nom => { if (CLASSE_COLOR_OVERRIDES[nom]) return CLASSE_COLOR_OVERRIDES[nom]; let h = 0; for (let i = 0; i < nom.length; i++) h = (h * 31 + nom.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length]; };
const semainesDe = c => (c && (c.groupe === 'Q1' || c.groupe === 'Q2')) ? [c.groupe] : ['Q1', 'Q2'];
const semainesSeRecoupent = (a, b) => semainesDe(a).some(w => semainesDe(b).includes(w));
// 1 créneau = 1 h ; un créneau d'une semaine sur deux (Q1 ou Q2 seul) compte 0,5 h (moyenne (Q1+Q2)/2). Les horaires réels (55 min) ne s'affichent que dans la grille EDT.
const dureeUnique = bl => { const slots = {}; bl.forEach(b => { const k = b.jour + '|' + b.debut + '|' + b.fin; const st = (slots[k] ||= new Set()); semainesDe(b).forEach(w => st.add(w)); st.poids = Math.max(0.5, Math.round((t2m(b.fin) - t2m(b.debut)) / 30) * 0.5); }); return Object.values(slots).reduce((t, st) => t + st.size / 2 * st.poids, 0); }; // 1 créneau (55 min) = 1 h ; un créneau plus court ou plus long compte sa durée à la demi-heure près (07h40-08h10 = 0,5 h ; 11h10-12h40 = 1,5 h)
const dateFr = d => d ? new Date(d).toLocaleDateString('fr-FR') : '—';
const sortEleves = list => list.slice().sort((a, b) => SITES.indexOf(a.site) - SITES.indexOf(b.site) || NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau) || a.classe.localeCompare(b.classe) || a.nom.localeCompare(b.nom));
const aeshSites = a => new Set([a.site, ...affOfAesh(a).map(x => eleve(x.eleveId).site)]);
const aeshGroup = a => absente(a) ? 3 : /ULIS/i.test(a.remarques || '') ? 1 : /SEGPA/i.test(a.remarques || '') ? 2 : 0;
const nomFamille = a => a.nom.split(' ').slice(1).join(' ') || a.nom;
const sortAesh = list => list.slice().sort((a, b) => aeshGroup(a) - aeshGroup(b) || nomFamille(a).localeCompare(nomFamille(b), 'fr'));
const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); };
/* 20/11 : fenêtres de confirmation et de saisie DANS l'appli. Les fenêtres du navigateur (confirm, prompt, alert) sont bloquées
   sur certains appareils (appli installée, Safari) : le bouton semblait alors « ne rien faire ». Plus aucun bouton n'en dépend. */
function boite({ texte, ok = 'OK', annuler = 'Annuler', danger = false, champ = null }) {
  return new Promise(fin => {
    const w = document.createElement('div'); w.className = 'modal-bg no-print boite-ui'; w.style.zIndex = 95;
    w.innerHTML = `<div class="modal" role="alertdialog" style="width:min(480px,94vw)"><div style="white-space:pre-line;line-height:1.45">${esc(texte)}</div>${champ ? `<input type="text" class="boite-champ" autocomplete="off" style="width:100%;margin-top:10px">` : ''}<div class="acts">${annuler ? `<button type="button" class="btn" data-r="0">${esc(annuler)}</button>` : ''}<button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div></div>`;
    const i = w.querySelector('.boite-champ'); if (i) i.value = champ.defaut == null ? '' : String(champ.defaut);
    let fait = false;
    const rep = oui => { if (fait) return; fait = true; w.remove(); document.removeEventListener('keydown', touche, true); fin(champ ? (oui ? i.value : null) : oui); setTimeout(appliquerSyncEnAttente, 0); };
    function touche(ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); rep(false); } else if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); rep(!(ev.target && ev.target.dataset && ev.target.dataset.r === '0')); } }
    w.querySelectorAll('[data-r]').forEach(b => b.onclick = () => rep(b.dataset.r === '1'));
    document.addEventListener('keydown', touche, true);
    document.body.appendChild(w); const f = i || w.querySelector('[data-r="1"]'); f.focus(); if (i) i.select();
  });
}
const demander = (texte, o = {}) => boite({ texte, ...o });
const saisir = (texte, defaut = '', o = {}) => boite({ texte, champ: { defaut }, ...o });
window.demander = demander; window.saisir = saisir; window.toast = toast;
// 26/11 : copie qui marche partout. Si le presse-papiers est refusé (Safari, appli installée), le texte s'affiche sélectionné à copier à la main (avant : le bouton « Copier » ne faisait rien).
const copier = (t, ok = 'Copié') => { t = String(t ?? ''); const secours = () => { let fait = false; try { const z = document.createElement('textarea'); z.value = t; z.setAttribute('readonly', ''); z.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(z); z.select(); fait = document.execCommand('copy'); z.remove(); } catch (e) { } if (fait) toast(ok); else saisir('Copie ce texte (déjà sélectionné) :', t, { ok: 'Fermer', annuler: null }); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(() => toast(ok), secours); } catch (e) { } secours(); return Promise.resolve(); };
window.copier = copier;
window.alert = m => { boite({ texte: String(m ?? ''), annuler: null }); };
const dl = (name, content, type = 'application/json') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500); };
const isPending = e => /^Dossier|^Renouvellement|^Vigilance/.test(e.statut);
const isActive = e => !e.archive && e.statut !== 'Sorti / fin de notification';
const t2m = t => { const [h, m] = (t || '00:00').split(':').map(Number); return h * 60 + m; };
const m2t = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

/* ====================== CALENDRIER SCOLAIRE (semaines Q1 / Q2, vacances) ====================== */
const isoLocal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const lundiDe = iso => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const semaineEnVacances = lundi => { const mer = new Date(lundi); mer.setDate(mer.getDate() + 2); const m = isoLocal(mer); return (S.calendrier.vacances || []).some(v => v.debut && v.fin && m >= v.debut && m <= v.fin); };
// Q1/Q2 alternent sur les seules semaines de cours (les semaines de vacances sont sautées).
function quinzaineDe(iso) {
  const cal = S.calendrier; if (!cal || !cal.refLundi) return null;
  const cible = lundiDe(iso); if (semaineEnVacances(cible)) return null;
  const ref = lundiDe(cal.refLundi), pas = cible >= ref ? 7 : -7; const cur = new Date(ref); let n = 0;
  for (let i = 0; i < 700 && isoLocal(cur) !== isoLocal(cible); i++) { cur.setDate(cur.getDate() + pas); if (!semaineEnVacances(cur)) n++; }
  return (n % 2 === 0) === (cal.refQ === 'Q1') ? 'Q1' : 'Q2';
}
const prochainesVacances = iso => (S.calendrier.vacances || []).filter(v => v.debut && v.fin >= iso).sort((a, b) => a.debut.localeCompare(b.debut))[0] || null;
function majSemSel() {
  const el = document.getElementById('semsel'); if (!el) return;
  const auj = aujourdhui(), q = quinzaineDe(auj), pv = prochainesVacances(auj); const fr = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const enV = (S.calendrier.vacances || []).find(v => v.debut <= auj && auj <= v.fin);
  el.innerHTML = `<div class="small" style="opacity:.8;margin-bottom:4px">Cette semaine</div><div style="font-weight:700;margin-bottom:2px">${q ? 'Semaine ' + q : (enV ? 'Vacances : ' + esc(enV.nom) : (S.calendrier.refLundi ? 'Hors calendrier' : 'Calendrier à renseigner'))}</div>${pv && !enV ? `<div class="small" style="opacity:.75;margin-bottom:8px">${esc(pv.nom)} dès le ${fr(pv.debut)}</div>` : '<div style="margin-bottom:8px"></div>'}
    <div class="small" style="opacity:.8;margin-bottom:4px">Semaines affichées</div><div class="seg seg-side">${[['', 'Les deux'], ['Q1', 'Q1'], ['Q2', 'Q2']].map(([v, l]) => `<button class="${view.semaine === v ? 'on' : ''}" onclick="setView('semaine','${v}')">${l}</button>`).join('')}</div>`;
}

/* ====================== CALCULS ====================== */
const affOf = e => S.affectations.filter(a => a.eleveId === e.id);
const affOfAesh = a => S.affectations.filter(x => x.aeshId === a.id && eleve(x.eleveId) && isActive(eleve(x.eleveId)));
const couvertes = e => affOf(e).reduce((s, a) => s + (a.heures || 0), 0); // heures réellement attribuées (les élèves SEGPA / ULIS ne sont plus supposés couverts d'office)
function couverture(e) {
  const c = couvertes(e);
  if (!(c > 0)) return { k: 'bad', l: 'Non couvert' }; // aucune AESH en face de l'élève : jamais « couvert », même si ses heures notifiées sont à 0 ou non renseignées
  if (e.heures == null) return c > 0 ? { k: 'ok', l: 'Suivi (sans cible)' } : { k: 'warn', l: 'À définir' };
  if (c > e.heures) return { k: 'bad', l: 'Sur-couvert' };
  if (c === e.heures) return { k: 'ok', l: 'Couvert' };
  if (c === 0) return { k: 'bad', l: 'Non couvert' };
  return { k: 'warn', l: 'Partiel' };
}
function charge(a) {
  const list = affOfAesh(a).filter(x => !dispositifDe(eleve(x.eleveId))); // les heures ULIS / SEGPA sont déjà dans heuresAutres
  const ind = list.filter(x => eleve(x.eleveId).type === 'Individuel').reduce((s, x) => s + (x.heures || 0), 0);
  const mut = list.filter(x => eleve(x.eleveId).type === 'Mutualisé').reduce((s, x) => s + (x.heures || 0), 0);
  const autres = a.heuresAutres || 0, coordo = a.heuresCoordo || 0; // heures de coordination : travaillées, donc pas « disponibles »
  const tot = ind + mut + autres + coordo, q = a.quotite;
  let k = 'neutral', l = 'Quotité manquante';
  const aut = (a.hs && a.hs.autorise) || 0; // dépassement de quotité autorisé (heures par semaine)
  if (q != null) { if (tot > q + aut) { k = 'bad'; l = 'Dépassement'; } else if (tot > q) { k = 'warn'; l = 'Heures sup. autorisées'; } else if (q - tot > 0) { k = 'warn'; l = 'Quotité non atteinte'; } else { k = 'ok'; l = '✓'; } }
  return { hsAut: q != null && tot > q && tot <= q + aut, ind, mut, autres, coordo, tot, reste: q == null ? null : q - tot, taux: q ? tot / q : null, n: list.filter(x => x.heures > 0).length, k, l };
}
const elevesDe = c => S.eleves.filter(e => isActive(e) && e.classe === c.nom);
function stats(list) {
  const act = list.filter(isActive);
  const cible = act.reduce((s, e) => s + (e.heures || 0), 0);
  const couv = act.reduce((s, e) => s + couvertes(e), 0);
  return { n: act.length, ind: act.filter(e => e.type === 'Individuel').length, mut: act.filter(e => e.type === 'Mutualisé').length, pending: act.filter(isPending).length,
    cible, couv, reste: cible - couv, prev: act.reduce((s, e) => s + (e.heuresPrev || 0), 0),
    nonCouv: act.filter(e => couverture(e).l === 'Non couvert').length, partiel: act.filter(e => couverture(e).l === 'Partiel').length, adef: act.filter(e => couverture(e).l === 'À définir').length };
}
// Volume annuel : toutes les AESH sauf celles en arrêt de longue durée (case cochée dans leur fiche) ; une absence ponctuelle (grève, arrêt court) ne change pas la synthèse
function ressource(site) {
  const list = equipe().filter(a => (!site || a.site === site) && !a.longueDuree);
  const vol = list.reduce((s, a) => s + (a.quotite || 0), 0);
  const aff = list.reduce((s, a) => s + charge(a).tot, 0);
  return { n: list.length, vol, aff, reste: vol - aff, manq: list.filter(a => a.quotite == null).length, dep: list.filter(a => charge(a).l === 'Dépassement').length };
}
// Heures à couvrir sur l'année : élèves suivis (individuels + mutualisés, SEGPA compris) hors élèves ULIS,
// plus les heures collectives ULIS (heures collectives des AESH du dispositif ULIS), comptées couvertes par ces AESH
// SEGPA et ULIS sont sortis de la synthèse (onglet « SEGPA / ULIS ») : seuls les élèves en voie ordinaire sont comptés
function couvertureAnnuelle() {
  const st = stats(S.eleves.filter(e => !dispositifDe(e)));
  return { cible: st.cible, couv: st.couv, reste: st.cible - st.couv, n: st.n };
}
// Effectif des élèves suivis (règle de Hanan du 22/11) : tous les élèves suivis en voie ordinaire (notifiés + dossiers en cours,
// ULIS du lycée pro comprise) + les élèves VRAIMENT NOTIFIÉS MDPH des dispositifs SEGPA et ULIS du collège.
// On les compte comme élèves, mais leurs heures restent hors du quota horaire (heures SEGPA, heures collectives ULIS) :
// couvertureAnnuelle() et ressourceOrdinaire() ne changent pas.
function effectifSuivis() {
  const act = S.eleves.filter(isActive), ord = act.filter(e => !dispositifDe(e));
  const segpa = act.filter(e => dispositifDe(e) === 'SEGPA' && e.statut === 'Notifié'), ulis = act.filter(e => dispositifDe(e) === 'ULIS' && e.statut === 'Notifié');
  const L = [...ord, ...segpa, ...ulis], typ = (l, t) => l.filter(e => e.type === t).length, st = re => ord.filter(e => re.test(e.statut || '')).length;
  return { n: L.length, ind: typ(L, 'Individuel'), mut: typ(L, 'Mutualisé'), notifies: L.filter(e => e.statut === 'Notifié').length,
    segpa: segpa.length, ulis: ulis.length, segpaI: typ(segpa, 'Individuel'), segpaM: typ(segpa, 'Mutualisé'), ulisI: typ(ulis, 'Individuel'), ulisM: typ(ulis, 'Mutualisé'),
    renouv: st(/^Dossier renouvellement/), premiere: st(/^Dossier 1/), autres: ord.filter(e => e.statut !== 'Notifié' && !/^Dossier (renouvellement|1)/.test(e.statut || '')).length };
}
const dontDisp = (s, u) => [s ? s + ' SEGPA' : '', u ? u + ' ULIS collège' : ''].filter(Boolean).join(', ');
// Heures qu'une AESH de dispositif donne à la voie ordinaire : ULIS = quotité − heures collectives ULIS (ex. 26 − 16 = 10 h) ;
// SEGPA = seulement les heures déjà attribuées à des élèves en voie ordinaire (aucune pour l'instant)
const COULEUR_COORDO = '#E0A526';
const versOrdinaire = a => affOfAesh(a).filter(x => !dispositifDe(eleve(x.eleveId))).reduce((t, x) => t + (x.heures || 0), 0);
const capaciteOrdinaire = a => a.dispositif === 'ULIS' ? Math.max(versOrdinaire(a), (a.quotite || 0) - (a.heuresAutres || 0)) : versOrdinaire(a);
// Volume annuel pour la voie ordinaire : quotité des AESH hors dispositif (sauf longue durée) + part ordinaire des AESH ULIS / SEGPA
function ressourceOrdinaire() {
  const ord = equipe().filter(a => !a.longueDuree && !a.dispositif), disp = equipe().filter(a => !a.longueDuree && a.dispositif);
  const vol = ord.reduce((t, a) => t + (a.quotite || 0), 0) + disp.reduce((t, a) => t + capaciteOrdinaire(a), 0);
  const aff = ord.reduce((t, a) => t + charge(a).tot, 0) + disp.reduce((t, a) => t + versOrdinaire(a), 0);
  return { n: ord.length, vol, aff, reste: vol - aff, manq: ord.filter(a => a.quotite == null).length };
}
/* ====================== MOTEUR PLANNING : conflits, doublons ====================== */
const SLOTS = ['08:10', '09:05', '10:15', '11:10', '12:05', '13:00', '13:55', '14:50', '16:00', '16:55']; // créneaux Pronote ; 12:05 et 13:00 = repas
const LUNCH = [4, 5];
const JOURS_LONGS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
const hh = h => h.replace(':', 'h');
const slotsDe = cr => { const out = []; SLOTS.forEach((p, i) => { const d = t2m(p); if (d >= t2m(cr.debut) && d < t2m(cr.fin)) out.push(i); }); return out; };
function busySlots(aid, jour, sem, extra) {
  const s = new Set();
  S.creneaux.forEach(c => { if (c.aeshId === aid && c.jour === jour && semainesDe(c).includes(sem)) slotsDe(c).forEach(i => s.add(i)); });
  const a = aesh(aid); const so = a ? souhaitsDe(a) : SOUHAITS_VIDES;
  PERIODES.forEach((p, i) => { if (so.dispo[jour + '-' + i] === 'occupee') s.add(SLOTS.indexOf(p)); });
  (extra || []).forEach(i => s.add(i));
  return [...s].sort((x, y) => x - y);
}
// deux AESH (ou plus) auprès du même élève à la même heure, la même semaine : une seule heure est comptée
function doublonsEleve(eid) {
  const m = {};
  S.creneaux.filter(c => c.eleveId === eid).forEach(c => slotsDe(c).forEach(i => semainesDe(c).forEach(w => { (m[c.jour + '|' + i + '|' + w] ||= new Set()).add(c.aeshId); })));
  const out = {};
  Object.entries(m).forEach(([k, set]) => { if (set.size > 1) { const [j, i, w] = k.split('|'); const o = (out[j + '|' + i] ||= { jour: +j, slot: +i, aesh: new Set(), sem: new Set() }); set.forEach(x => o.aesh.add(x)); o.sem.add(w); } });
  return Object.values(out).sort((a, b) => a.jour - b.jour || a.slot - b.slot);
}
const suffixeSem = set => set.size === 1 ? ` (semaine ${[...set][0]})` : '';
function alertes() {
  const out = []; const add = (k, cat, t, h) => out.push({ k, cat, t, h });
  equipe().forEach(a => { const c = charge(a); if (c.l === 'Dépassement') add('bad', 'AESH', `${a.nom} dépasse sa quotité (${hf(c.tot)} / ${hf(a.quotite)})`, '#/aesh/' + a.id); });
  S.eleves.filter(isActive).forEach(e => {
    const c = couverture(e);
    if (c.l === 'Non couvert' && (e.heures || 0) > 0) add('bad', 'Élèves', `${e.nom} ${e.prenom} (${e.classe}) : aucun AESH affecté`, '#/eleves/' + e.id);
    if (c.l === 'Sur-couvert') add('bad', 'Élèves', `${e.nom} ${e.prenom} : heures affectées > notification`, '#/eleves/' + e.id);
    if (e.gevasco) { const d = (new Date(e.gevasco) - Date.now()) / 864e5; if (d < 90) add(d < 0 ? 'bad' : 'warn', 'Dossiers', `${e.nom} ${e.prenom} : GEVASCO ${d < 0 ? 'expiré' : 'à renouveler'} (${new Date(e.gevasco).toLocaleDateString('fr-FR')})`, '#/eleves/' + e.id); }
    if (e.notifFin && !/déposé/.test(e.statut || '')) { const d = (new Date(e.notifFin) - Date.now()) / 864e5; if (d < 270) add('bad', 'Dossiers', `${e.nom} ${e.prenom} : notification MDPH à renouveler (fin ${new Date(e.notifFin).toLocaleDateString('fr-FR')})`, '#/eleves/' + e.id); }
    const dbl = doublonsEleve(e.id);
    if (dbl.length) add('warn', 'Élèves', `${e.nom} ${e.prenom} : 2 AESH sur la même heure (${dbl.slice(0, 3).map(x => JOURS[x.jour - 1].toLowerCase() + ' ' + hh(SLOTS[x.slot]) + ' : ' + [...x.aesh].map(id => (aesh(id)?.nom || '?').split(' ')[0]).join(' + ') + suffixeSem(x.sem)).join(' ; ')}${dbl.length > 3 ? ' …' : ''}) — une seule heure comptée`, '#/eleves/' + e.id);
  });
  S.affectations.filter(a => a.aConfirmer).forEach(a => { const e = eleve(a.eleveId), x = aesh(a.aeshId); if (e && x && isActive(e)) add('warn', 'Affectation', `Répartition à confirmer : ${e.nom} ${e.prenom} ↔ ${x.nom} (${hf(a.heures)})`, '#/affectation'); });
  S.affectations.forEach(a => { const e = eleve(a.eleveId), x = aesh(a.aeshId); const dp = e && x && isActive(e) ? horsDispositif(x, e) : null; if (dp) add('bad', 'Affectation', `${e.nom} ${e.prenom} est en ${dp} : seules les AESH ${dp} interviennent (${x.nom} n'en fait pas partie)`, '#/eleves/' + e.id); });
  try { const d = essDus(); if (d.n) add('warn', 'AESH', `ESS de la semaine du ${frCourt(d.c.lundi)} : ${d.n} AESH à prévenir (${d.msgs.map(m => m.a.nom.split(' ')[0]).join(', ')}) — messages prêts dans l'onglet ESS`, '#/ess'); const sem = essSemaineEnCours(); if (sem.length) add('warn', 'Élèves', `${sem.length} ESS cette semaine : ${sem.map(e => `${e.nom} ${e.prenom} (${jourDe(e.essDate).slice(0, 3)}. ${frDate(e.essDate).slice(0, 5)}${e.essHeure ? ' ' + heureTxt(e.essHeure) : ''})`).join(', ')}`, '#/ess'); } catch (x) { }
  try { const r = ccRappel(); if (r.D.length) add('warn', 'Élèves', `${r.D.length} date${r.D.length > 1 ? 's' : ''} de la cité la semaine du ${frCourt(r.lundi)} : ${r.D.map(d => `${d.titre} (${deQuand(d, true)})`).join(', ')}`, '#/conseils'); if (r.L.length) add('warn', 'Élèves', `${r.L.length} conseil${r.L.length > 1 ? 's' : ''} de classe la semaine du ${frCourt(r.lundi)} : ${r.L.map(c => `${ccLib(c)} (${jourDe(c.date).slice(0, 3)}. ${frDate(c.date).slice(0, 5)} ${heureTxt(c.heure)}${c.salle ? ', salle ' + c.salle : ''})`).join(', ')}`, '#/conseils'); } catch (x) { }
  S.aesh.filter(sortieAesh).forEach(a => { const na = S.affectations.filter(x => x.aeshId === a.id && x.heures > 0).length, nc = S.creneaux.filter(x => x.aeshId === a.id).length; if (na || nc) add('bad', 'AESH', `${a.nom} a quitté l'équipe le ${frDate(a.dateSortie)} mais a encore ${[na ? na + ' élève' + (na > 1 ? 's' : '') : '', nc ? nc + ' créneau' + (nc > 1 ? 'x' : '') : ''].filter(Boolean).join(' et ')} : à réattribuer`, '#/aesh/' + a.id); });
  const manq = equipe().filter(a => a.quotite == null).length; if (manq) out.unshift({ k: 'warn', cat: 'AESH', t: `${manq} AESH sans quotité renseignée — le volume d'heures restant disponible n'est pas calculable`, h: '#/aesh' });
  chevauchements().forEach(x => { if (x.type !== 'aesh') return; const a = aesh(x.id); if (a) add('bad', 'AESH', `${a.nom} est à deux endroits le ${JOURS_LONGS[x.a.jour - 1]} (${x.a.debut}-${x.a.fin} / ${x.b.debut}-${x.b.fin})`, '#/aesh/' + a.id); });
  // signalements liés aux souhaits et aux règles de l'équipe (ils ne bloquent jamais)
  const R = S.regles;
  equipe().filter(a => !absente(a)).forEach(a => {
    const so = souhaitsDe(a), mine = S.creneaux.filter(c => c.aeshId === a.id); const lien = '#/aesh/' + a.id;
    if (R.jours) so.joursOff.forEach(j => { if (mine.some(c => c.jour === j)) add('warn', 'AESH', `${a.nom} travaille le ${JOURS_LONGS[j - 1]}, jour non souhaité`, lien); });
    const dv = {}; mine.forEach(c => slotsDe(c).forEach(i => { const pi = PERIODES.indexOf(SLOTS[i]); const et = pi >= 0 ? so.dispo[c.jour + '-' + pi] : null; if (et) (dv[c.jour + '|' + i] = { j: c.jour, i, et }); }));
    Object.values(dv).forEach(v => add(v.et === 'evite' ? 'warn' : 'bad', 'AESH', `${a.nom} : ${JOURS_LONGS[v.j - 1]} ${hh(SLOTS[v.i])}, créneau ${v.et === 'evite' ? 'à éviter' : v.et === 'indispo' ? 'marqué indisponible' : 'marqué occupé (ULIS/SEGPA…)'}`, lien));
    if (R.horaires && (so.debut || so.fin)) { const h = {}; mine.forEach(c => slotsDe(c).forEach(i => { const d = t2m(SLOTS[i]); if ((so.debut && d < t2m(so.debut)) || (so.fin && d + 55 > t2m(so.fin))) h[c.jour + '|' + i] = { j: c.jour, i }; })); Object.values(h).forEach(v => add('warn', 'AESH', `${a.nom} : ${JOURS_LONGS[v.j - 1]} ${hh(SLOTS[v.i])}, hors des horaires souhaités`, lien)); }
    if (R.niveaux && so.niveaux.length) { const hors = [...new Set(mine.map(c => eleve(c.eleveId)).filter(e => e && !so.niveaux.includes(e.site)).map(e => e.site))]; if (hors.length) add('warn', 'AESH', `${a.nom} suit des élèves hors de ses sites souhaités (${hors.join(', ')})`, lien); }
  });
  return out;
}
function chevauchements() {
  const out = [];
  for (let i = 0; i < S.creneaux.length; i++) for (let j = i + 1; j < S.creneaux.length; j++) {
    const c1 = S.creneaux[i], c2 = S.creneaux[j];
    if (c1.jour !== c2.jour || t2m(c1.debut) >= t2m(c2.fin) || t2m(c2.debut) >= t2m(c1.fin)) continue;
    if (!semainesSeRecoupent(c1, c2)) continue;
    if (c1.aeshId === c2.aeshId) { const e1 = eleve(c1.eleveId), e2 = eleve(c2.eleveId); if (e1 && e2 && e1.classe === e2.classe && e1.type === 'Mutualisé' && e2.type === 'Mutualisé') continue; out.push({ type: 'aesh', id: c1.aeshId, a: c1, b: c2 }); }
    else if (c1.eleveId === c2.eleveId) out.push({ type: 'eleve', id: c1.eleveId, a: c1, b: c2 });
  }
  return out;
}

/* ====================== CHARTS (SVG) ====================== */
const DONUT_TAILLE = 150; // 18/12 (Hanan) : tous les donuts ont le même diamètre, partout
function donut(parts, size = 150, centre) {
  const tot = parts.reduce((s, p) => s + p.v, 0) || 1; let acc = 0; const r = 60, cx = 75, cy = 75;
  let d = '';
  parts.forEach(p => {
    const a0 = acc / tot * Math.PI * 2 - Math.PI / 2; acc += p.v; const a1 = acc / tot * Math.PI * 2 - Math.PI / 2;
    if (!p.v) return; const big = (a1 - a0) > Math.PI ? 1 : 0;
    if (p.v === tot) { d += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.c}" stroke-width="22"/>`; return; }
    d += `<path d="M${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A${r} ${r} 0 ${big} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}" fill="none" stroke="${p.c}" stroke-width="22"><title>${esc(p.l)} : ${p.v}</title></path>`;
  });
  return `<div style="display:flex;gap:14px;align-items:center"><svg viewBox="0 0 150 150" width="${DONUT_TAILLE}" height="${DONUT_TAILLE}" style="flex:none;width:${DONUT_TAILLE}px;height:${DONUT_TAILLE}px">${d}<text x="75" y="80" text-anchor="middle" font-size="20" font-weight="700" fill="#1B2430">${centre != null ? centre : Math.round(tot * 100) / 100}</text></svg>
  <div class="small">${parts.map(p => p.href ? `<a href="${p.href}" style="display:block;color:inherit;text-decoration:none;cursor:pointer" onmouseover="this.style.textDecoration='underline'" onmouseout="this.style.textDecoration='none'"><span class="dot" style="background:${p.c}"></span>${esc(p.l)} <b>${p.txt != null ? p.txt : p.v}</b></a>` : `<div><span class="dot" style="background:${p.c}"></span>${esc(p.l)} <b>${p.txt != null ? p.txt : p.v}</b></div>`).join('')}</div></div>`;
}
function hbars(rows, opts = {}) { // rows: {l, segs:[{v,c,t}], max, right}
  const max = Math.max(1, ...rows.map(r => Math.max(r.max || 0, r.segs.reduce((s, x) => s + x.v, 0))));
  return `<div class="chart">${rows.map(r => {
    let x = 0; const segs = r.segs.map(s => { const w = 100 * s.v / max; const h = `<div title="${esc(s.t || '')}" style="position:absolute;left:${x}%;width:${w}%;top:0;bottom:0;background:${s.c};border-radius:3px"></div>`; x += w; return h; }).join('');
    const mark = r.max ? `<div style="position:absolute;left:${100 * r.max / max}%;top:-3px;bottom:-3px;width:2px;background:#1B2430;opacity:.6" title="Quotité ${r.max} h"></div>` : '';
    return `<div style="display:grid;grid-template-columns:${opts.lw || 120}px 1fr 70px;gap:10px;align-items:center;margin:5px 0;font-size:12px">
      <a href="${r.h || '#'}" style="text-decoration:none;color:inherit;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.l)}</a>
      <div style="position:relative;height:14px;background:#EDF0F4;border-radius:3px">${segs}${mark}</div>
      <div class="num muted" style="text-align:right;font-variant-numeric:tabular-nums">${esc(r.right || '')}</div></div>`; }).join('')}</div>`;
}

/* ====================== PROPOSITIONS D'AESH ====================== */
const ORD_ST = { ok: 0, warn: 1, bad: 2 };
function evalAesh(aid, eid, jour, debut, fin, groupe, ignoreId) {
  const a = aesh(aid), e = eleve(eid); const R = []; let st = 'ok', sc = 50;
  const mal = (k, t, p) => { R.push([k, t]); sc -= p; if (ORD_ST[k] > ORD_ST[st]) st = k; };
  if (!a || !e) return { aid, st: 'bad', sc: 0, R: [['bad', 'données manquantes']] };
  if (absente(a)) mal('bad', 'absente : ' + String(a.statut).toLowerCase(), 60);
  const dp = horsDispositif(a, e); if (dp) mal('bad', `élève ${dp} : réservé aux AESH ${dp}`, 60);
  const so = souhaitsDe(a); const cren = { jour, debut, fin, groupe: groupe || null }; const sl = slotsDe(cren);
  const sems = semainesDe(cren);
  // déjà ailleurs à ce moment (même semaine) ?
  const autres = S.creneaux.filter(c => c.id !== ignoreId && c.aeshId === aid && c.jour === jour && t2m(c.debut) < t2m(fin) && t2m(c.fin) > t2m(debut) && semainesSeRecoupent(c, cren));
  const memeSalle = autres.filter(c => { const o = eleve(c.eleveId); return o && o.classe === e.classe && o.type === 'Mutualisé' && e.type === 'Mutualisé'; });
  autres.filter(c => !memeSalle.includes(c)).slice(0, 1).forEach(c => { const o = eleve(c.eleveId); mal('bad', `déjà avec ${o ? o.nom : '?'} (${o ? o.classe : ''}) à ce moment`, 60); });
  if (memeSalle.length) { R.push(['ok', 'déjà dans la salle avec la même classe']); sc += 14; }
  sl.forEach(i => { const pi = PERIODES.indexOf(SLOTS[i]); const et = pi >= 0 ? so.dispo[jour + '-' + pi] : null; if (et === 'indispo') mal('bad', 'indisponible à cette heure', 40); else if (et === 'occupee') mal('bad', 'occupée à cette heure (ULIS/SEGPA…)', 40); else if (et === 'evite') mal('warn', 'préfère éviter ce créneau', 12); });
  if (S.regles.jours && so.joursOff.includes(jour)) mal('warn', `ne souhaite pas le ${JOURS_LONGS[jour - 1]}`, 20);
  if (S.regles.horaires && sl.length && ((so.debut && t2m(SLOTS[sl[0]]) < t2m(so.debut)) || (so.fin && t2m(SLOTS[sl[sl.length - 1]]) + 55 > t2m(so.fin)))) mal('warn', 'hors de ses horaires souhaités', 10);
  if (S.regles.niveaux && so.niveaux.length && !so.niveaux.includes(e.site)) mal('warn', `préfère ${so.niveaux.join(' / ')}`, 12);
  // le créneau s'ajoute-t-il à la suite de ses heures ? la journée devient-elle trop longue ?
  if (!autres.length && sl.length) sems.forEach(w => {
    const avant = busySlots(aid, jour, w), apres = busySlots(aid, jour, w, sl);
    if (avant.some(i => sl.some(x => Math.abs(x - i) === 1))) { R.push(['ok', 'à la suite de ses heures']); sc += 6; }
    if (apres.length >= 7) mal('warn', `journée de ${apres.length} h`, 5);
  });
  const c = charge(a), dur = sl.length * sems.length / 2;
  const aff = S.affectations.find(x => x.eleveId === eid && x.aeshId === aid && x.heures > 0);
  if (!autres.length) {
    if (aff) { const prevu = dureeUnique(S.creneaux.filter(x => x.id !== ignoreId && x.eleveId === eid && x.aeshId === aid).map(x => ({ jour: x.jour, debut: x.debut, fin: x.fin, groupe: x.groupe }))); if (prevu + dur > aff.heures + 0.01) mal('warn', `dépasserait les ${hf(aff.heures)} affectées à ${e.prenom} (${hf(prevu)} déjà planifiées)`, 12); }
    else if (c.reste != null && c.reste < dur) mal('warn', `pas affectée à ${e.prenom} et à sa quotité (${hf(c.tot)} / ${hf(a.quotite)})`, 15);
  }
  if (aff) { R.push(['ok', `déjà affectée à ${e.prenom} (${hf(aff.heures)})`]); sc += 16; }
  if (so.eleves.includes(eid)) { R.push(['ok', `souhaite suivre ${e.prenom}`]); sc += 8; }
  const nbAesh = new Set(S.creneaux.filter(x => x.eleveId === eid).map(x => x.aeshId)); if (!nbAesh.has(aid) && nbAesh.size >= 4) mal('warn', `serait la ${nbAesh.size + 1}ᵉ AESH de ${e.prenom}`, 10);
  return { aid, st, sc: Math.max(0, Math.min(100, sc)), R };
}
function proposerAesh(eid, jour, debut, fin, groupe, ignoreId) {
  return equipe().map(a => evalAesh(a.id, eid, jour, debut, fin, groupe, ignoreId)).sort((x, y) => ORD_ST[x.st] - ORD_ST[y.st] || y.sc - x.sc);
}
window.majPropositions = () => {
  const f = document.getElementById('mform'); const box = document.getElementById('propositions'); if (!f || !box) return;
  const g = n => f.elements[n] ? f.elements[n].value : '';
  if (!g('eleveId') || !g('debut') || !g('fin') || t2m(g('fin')) <= t2m(g('debut'))) { box.innerHTML = '<div class="muted small">Choisis un élève, un jour et des horaires.</div>'; return; }
  const idCur = f.dataset.cid || null; const L = proposerAesh(g('eleveId'), +g('jour'), g('debut'), g('fin'), g('groupe'), idCur);
  const cls = { ok: 'ok', warn: 'warn', bad: 'bad' }, lib = { ok: 'convient', warn: 'avec réserve', bad: 'indisponible' };
  box.innerHTML = L.slice(0, 8).map(r => { const a = aesh(r.aid); return `<div class="prop ${r.aid === g('aeshId') ? 'sel' : ''}" onclick="choisirAesh('${r.aid}')"><span class="pill ${cls[r.st]}">${lib[r.st]}</span> <b>${esc(a.nom)}</b><span class="small muted"> — ${r.R.map(x => esc(x[1])).join(' · ') || 'aucune particularité'}</span></div>`; }).join('');
};
window.choisirAesh = aid => { const f = document.getElementById('mform'); if (f && f.elements.aeshId) { f.elements.aeshId.value = aid; majPropositions(); } };

/* ====================== ALERTES ====================== */
function pageAlertes() {
  setTitle('Alertes');
  const all = alertes(); const cats = ['Élèves', 'AESH', 'Dossiers', 'Affectation'];
  const list = all.filter(a => !view.alerteCat || a.cat === view.alerteCat);
  // chaque bloc est séparé en deux parties par un filet de la couleur de l'alerte (rouge = à régler, orange = à décider) : ce qui concerne les AESH / ce qui concerne les élèves (dossiers et affectations comprises)
  const ligne = a => `<li style="padding:5px 0;border-bottom:1px solid var(--line)"><span class="pill neutral" style="margin-right:8px">${esc(a.cat)}</span><a href="${a.h}" style="text-decoration:none;color:inherit">${esc(a.t)}</a></li>`;
  const groupe = (titre, l, premier, couleur) => `<div style="${premier ? '' : `border-top:1.5px solid var(${couleur});margin-top:14px;padding-top:10px`}"><div style="font-weight:650;margin-bottom:4px">${titre} <span class="small muted">(${l.length})</span></div><ul class="alerts" style="list-style:none;padding:0;margin:0">${l.map(ligne).join('') || '<li class="muted small">Rien à signaler.</li>'}</ul></div>`;
  const bloc = (k, titre, couleur, aide) => { const l = list.filter(a => a.k === k), pa = l.filter(a => a.cat === 'AESH'), pe = l.filter(a => a.cat !== 'AESH'); return `<div class="card" style="margin-bottom:14px;border-left:4px solid var(${couleur})"><h2>${titre} <span class="pill ${k}">${l.length}</span></h2><p class="small muted" style="margin:0 0 8px">${aide}</p>${groupe('Concernant les AESH', pa, true, couleur)}${groupe('Concernant les élèves', pe, false, couleur)}</div>`; };
  $('#page').innerHTML = `<div class="print-title">Alertes</div>
  <div class="toolbar"><div class="seg"><button class="${!view.alerteCat ? 'on' : ''}" onclick="setView('alerteCat','')">Toutes (${all.length})</button>${cats.map(c => `<button class="${view.alerteCat === c ? 'on' : ''}" onclick="setView('alerteCat','${c}')">${c} (${all.filter(a => a.cat === c).length})</button>`).join('')}</div></div>
  <p class="small muted" style="margin:-4px 0 12px"><b>Comment lire :</b> rouge = à régler (anomalie : conflit, élève sans AESH, quotité dépassée…) ; orange = à décider (souhait non respecté, doublon : l'équipe tranche, rien n'est bloqué). Les règles se règlent dans « Données &amp; exports ». Un clic ouvre la fiche concernée.</p>
  ${bloc('bad', 'À régler', '--bad', 'Anomalies à corriger.')}${bloc('warn', 'À décider', '--warn', 'Signalements : à toi de décider.')}`;
}
function majCompteurQuestions() { const el = document.getElementById('nav-questions'); if (!el) return; const n = (S.questions || []).filter(q => !q.fait).length; el.textContent = n || ''; el.style.display = n ? '' : 'none'; }
function majCompteurConseils() { const el = document.getElementById('nav-conseils'); if (!el) return; const sem = ccSemaineEnCours(), jj = sem.some(c => c.date === aujourdhui()); el.className = 'pill ' + (jj ? 'bad' : 'cc'); el.textContent = sem.length || ''; el.title = sem.length ? `${sem.length} conseil${sem.length > 1 ? 's' : ''} de classe cette semaine` : ''; el.style.display = sem.length ? '' : 'none'; }
function majCompteurEss() { majCompteurQuestions(); try { majCompteurConseils(); } catch (x) { } majCompteurEvals(); majCompteurAbsences(); const el = document.getElementById('nav-ess'); if (!el) return; const sem = essSemaineEnCours(), dus = essDus().n, jj = sem.some(e => e.essDate === aujourdhui()); const n = sem.length || dus; el.className = 'pill ' + (jj ? 'bad' : sem.length ? 'ess' : 'warn'); el.textContent = n || ''; el.title = sem.length ? `${sem.length} ESS cette semaine${dus ? ' · ' + dus + ' rappel' + (dus > 1 ? 's' : '') + ' à envoyer aux AESH' : ''}` : dus ? `${dus} rappel${dus > 1 ? 's' : ''} d'ESS à envoyer aux AESH` : ''; el.style.display = n ? '' : 'none'; }
const essSemaineEnCours = () => { const now = new Date(); return essDeLaSemaine(isoLocal(lundiDe(aujourdhui()))).filter(e => essMoment(e) >= now); };
// Pastilles chiffrées du menu (demande de Hanan du 26/11) : combien d'élèves, d'AESH, d'élèves SEGPA / ULIS et de classes, recalculé à chaque affichage.
// Élèves = même effectif que la tuile « élèves suivis » de la Synthèse (effectifSuivis, règle du 22/11).
// Classe en voie ordinaire où tous les élèves suivis (hors ULIS collège / SEGPA) sont en individuel, aucun mutualisé (demande de Hanan du 26/11)
const seulementIndiv = c => { const E = elevesDe(c).filter(e => !dispositifDe(e)); return E.length > 0 && E.every(e => e.type === 'Individuel'); };
window.gotoClassesIndiv = () => { view.classeSite = ''; view.classeFiltre = 'indiv'; location.hash = '#/classes'; render(); };
const avecMutu = c => elevesDe(c).some(e => !dispositifDe(e) && e.type === 'Mutualisé');
window.gotoClassesMutu = () => { view.classeSite = ''; view.classeFiltre = 'mutu'; location.hash = '#/classes'; render(); };
window.gotoClassesToutes = () => { view.classeSite = ''; view.classeFiltre = ''; location.hash = '#/classes'; render(); };
const nbClassesSuivies = () => (S.classes || []).filter(c => elevesDe(c).some(e => !dispositifDe(e))).length; // classes en voie ordinaire avec au moins un élève suivi (pastille du menu et Synthèse) : ULIS collège et SEGPA non comptées (choix de Hanan du 26/11)
// Heures que les AESH d'un dispositif (ULIS / SEGPA) gardent pour leur dispositif : quotité − part en voie ordinaire (hors arrêts longue durée)
const heuresDispositif = D => equipe().filter(a => !a.longueDuree && a.dispositif === D).reduce((t, a) => t + Math.max(0, (a.quotite || 0) - capaciteOrdinaire(a)), 0);
// Tableau « Par site » de la Synthèse (page et Word), dans l'ordre Ordinaire, ULIS, SEGPA (demande de Hanan du 26/11)
// Sous le graphique « Heures par type » : heures notifiées des élèves (individuel / mutualisé) et heures collectives, Ordinaire / ULIS / SEGPA
function tableTypes() {
  const act = S.eleves.filter(isActive), grp = [null, 'ULIS', 'SEGPA'], h = (D, t) => act.filter(e => dispositifDe(e) === D && e.type === t).reduce((s, e) => s + (e.heures || 0), 0);
  const coll = D => D ? equipe().filter(a => !a.longueDuree && a.dispositif === D).reduce((t, a) => t + (a.heuresAutres || 0), 0) : 0;
  const ligne = (l, c, f) => `<tr><td><span class="dot" style="background:${c}"></span>${l}</td>${grp.map(D => `<td class="num">${f(D) ? hf(f(D)) : '—'}</td>`).join('')}<td class="num"><b>${hf(grp.reduce((t, D) => t + f(D), 0))}</b></td></tr>`;
  return `<table class="t compact tt-types" style="margin-top:10px"><thead><tr><th></th><th class="num"><span class="dot" style="background:#C2477D"></span>Ord.</th><th class="num"><span class="dot" style="background:#3BA7D9"></span>ULIS</th><th class="num"><span class="dot" style="background:#8B5A2B"></span>SEGPA</th><th class="num">Total</th></tr></thead><tbody>
    ${ligne('Indiv.', 'var(--indiv)', D => h(D, 'Individuel'))}${ligne('Mutu.', 'var(--mutu)', D => h(D, 'Mutualisé'))}${ligne('Collectif', '#8A93A6', coll)}</tbody></table>
  <p class="small muted" style="margin:4px 0 0">Heures notifiées des élèves ; collectif = heures collectives des AESH du dispositif.</p>`;
}
function lignesParSite() {
  const act = S.eleves.filter(isActive), r = ressourceOrdinaire(), hU = heuresDispositif('ULIS'), hS = heuresDispositif('SEGPA');
  const aeshD = D => equipe().filter(a => !a.longueDuree && (a.dispositif || '') === D);
  const L = ['Collège', 'Lycée GT', 'Lycée Pro'].map(site => { const A = aeshD('').filter(a => a.site === site), vol = A.reduce((t, a) => t + (a.quotite || 0), 0), aff = A.reduce((t, a) => t + charge(a).tot, 0);
    return { l: site, k: 'o', st: stats(act.filter(e => !dispositifDe(e) && e.site === site)), n: A.length, vol, dispo: vol - aff }; });
  L.push({ l: 'Total voie ordinaire', k: 'o', sous: true, st: stats(act.filter(e => !dispositifDe(e))), n: aeshD('').length + aeshD('ULIS').length, vol: r.vol, dispo: r.reste, note: 'avec la part ordinaire des AESH ULIS' });
  L.push({ l: 'ULIS collège', k: 'u', st: stats(act.filter(e => dispositifDe(e) === 'ULIS')), n: aeshD('ULIS').length, vol: hU, dispo: null });
  L.push({ l: 'SEGPA', k: 's', st: stats(act.filter(e => dispositifDe(e) === 'SEGPA')), n: aeshD('SEGPA').length, vol: hS, dispo: null });
  L.push({ l: 'Total', k: '', total: true, st: stats(act), n: equipe().filter(a => !a.longueDuree).length, vol: r.vol + hU + hS, dispo: r.reste });
  return L;
}
function majCompteursMenu() {
  const plur = (n, s) => n + ' ' + s + (n > 1 ? 's' : '');
  const pose = (route, n, titre) => {
    const a = document.querySelector('#nav a[href="#/' + route + '"]'); if (!a) return;
    let b = a.querySelector('.nav-nb'); if (!b) { b = document.createElement('span'); b.className = 'nav-nb'; a.appendChild(b); }
    b.textContent = n; b.title = titre; a.title = titre;
  };
  try {
    const f = effectifSuivis(), ord = f.n - f.segpa - f.ulis;
    pose('eleves', f.n, plur(f.n, 'élève') + ' suivi' + (f.n > 1 ? 's' : '') + ' (comme dans la Synthèse) : ' + ord + ' en voie ordinaire' + (f.segpa || f.ulis ? ' + ' + dontDisp(f.segpa, f.ulis) + ' notifiés' : '') + ' · ' + f.ind + ' individuel' + (f.ind > 1 ? 's' : '') + ', ' + f.mut + ' mutualisé' + (f.mut > 1 ? 's' : ''));
    const A = equipe(), nd = d => A.filter(a => (a.dispositif || '') === d).length, ld = A.filter(a => a.longueDuree).length;
    pose('aesh', A.length, A.length + ' AESH' + ' dans l\u2019équipe : ' + nd('') + ' en voie ordinaire, ' + nd('ULIS') + ' ULIS, ' + nd('SEGPA') + ' SEGPA' + (ld ? ' (dont ' + ld + ' en arrêt longue durée)' : ''));
    const act = S.eleves.filter(isActive), sg = act.filter(e => dispositifDe(e) === 'SEGPA'), ul = act.filter(e => dispositifDe(e) === 'ULIS'), n = x => x.filter(e => e.statut === 'Notifié').length;
    pose('dispositifs', sg.length + ul.length, plur(sg.length + ul.length, 'élève') + ' en SEGPA / ULIS collège : ' + sg.length + ' SEGPA (' + n(sg) + ' notifié' + (n(sg) > 1 ? 's' : '') + '), ' + ul.length + ' ULIS (' + n(ul) + ' notifié' + (n(ul) > 1 ? 's' : '') + ')');
    const C = S.classes || [], avec = nbClassesSuivies();
    pose('classes', avec, plur(avec, 'classe') + ' en voie ordinaire avec au moins un élève suivi (ULIS collège et SEGPA non comptées)');
  } catch (x) { console.warn('compteurs du menu', x); }
}
function majCompteurAlertes() { majCompteurEss(); const el = document.getElementById('nav-alertes'); if (!el) return; const n = alertes().length; const bb = document.getElementById('bb-alertes'); if (bb) { bb.textContent = n; bb.hidden = !n; } el.textContent = n || ''; el.style.display = n ? '' : 'none'; }

/* ====================== SYNTHÈSE PAR AESH (impression) ====================== */
function pageSyntheseAesh() {
  setTitle('Synthèse par AESH');
  const list = sortAesh(equipe());
  const cards = list.map(a => {
    const c = charge(a);
    const affs = affOfAesh(a).map(x => ({ ...x, e: eleve(x.eleveId) })); // tous les élèves suivis, quel que soit le statut du dossier ou le nombre d'heures
    affs.sort((p, q) => (p.e.type === q.e.type ? 0 : p.e.type === 'Individuel' ? -1 : 1) || p.e.classe.localeCompare(q.e.classe, 'fr') || p.e.nom.localeCompare(q.e.nom, 'fr'));
    const resteLabel = c.reste == null ? '—' : c.reste < 0 ? `${c.hsAut ? 'Heures sup. autorisées' : 'Dépassement'} ${hf(-c.reste)}` : `Reste ${hf(c.reste)}`;
    const donutParts = [
      { l: 'Individuel', v: c.ind, c: 'var(--indiv)' },
      { l: 'Mutualisé', v: c.mut, c: 'var(--mutu)' },
      ...(c.autres ? [{ l: 'Collectif', v: c.autres, c: '#8A93A6' }] : []),
      ...(c.coordo ? [{ l: 'Coordo', v: c.coordo, c: COULEUR_COORDO }] : []),
      ...(c.reste != null && c.reste > 0 ? [{ l: 'Disponible', v: c.reste, c: '#E3E7ED' }] : [])
    ];
    return `<div class="card aesh-synth-page" style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
        <h2 style="margin:0">${esc(a.nom)} ${sortieAesh(a) ? '' : `<span class="pill ${c.k}">${c.l}</span>`}${pillSortie(a)}${a.statut && a.statut !== 'Actif' && !sortieAesh(a) ? ` <span class="pill warn">${esc(a.statut)}</span>` : ''}${compteurHS(a).solde ? ` <span class="pill neutral" title="Heures supplémentaires à récupérer">+${hf(compteurHS(a).solde)} à récupérer</span>` : ''}</h2>
        <span class="small muted">${a.site}</span>
      </div>
      <div style="display:flex;gap:22px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
        ${donut(donutParts, 108)}
        <div class="kpis" style="grid-template-columns:repeat(3,1fr);gap:8px;flex:1;min-width:280px">
          <div class="kpi"><div class="v">${a.quotite == null ? '—' : a.quotite + ' h'}</div><div class="l">quotité hebdo</div></div>
          <div class="kpi indiv"><div class="v">${hf(c.ind)}</div><div class="l">individuel</div></div>
          <div class="kpi mutu"><div class="v">${hf(c.mut)}</div><div class="l">mutualisé</div></div>
          <div class="kpi"><div class="v">${hf(c.tot)}</div><div class="l">heures effectuées</div></div>
          <div class="kpi ${c.reste == null ? '' : c.k}"><div class="v">${c.reste == null ? '?' : hf(Math.abs(c.reste))}</div><div class="l">${c.reste != null && c.reste < 0 ? (c.hsAut ? 'heures sup. autorisées' : 'dépassement') : 'reste disponible'}</div></div>
          <div class="kpi"><div class="v">${c.taux == null ? '—' : Math.round(c.taux * 100) + ' %'}</div><div class="l">taux d'occupation</div></div>
        </div>
      </div>
      <table class="t compact"><thead><tr><th>Élève</th><th>Classe</th><th>Type</th><th class="num">Heures couvertes</th><th>Binôme (autre AESH)</th><th style="text-align:center">Couverture</th></tr></thead><tbody>
      ${affs.map(x => {
        const partners = affOf(x.e).filter(o => o.aeshId !== a.id && o.heures > 0).map(o => `${esc(aesh(o.aeshId)?.nom)} (${hf(o.heures)})`).join(', ');
        const total = couvertes(x.e);
        const complet = x.e.heures != null && Math.round(total * 100) / 100 === Math.round(x.e.heures * 100) / 100;
        const okmark = x.e.heures == null ? '<span class="muted" title="Pas de cible d\'heures">—</span>' : complet ? `<span title="Complet : ${hf(total)} / ${hf(x.e.heures)} h" style="color:var(--ok);font-size:16px;font-weight:700">✓</span>` : `<span title="Incomplet : ${hf(total)} / ${hf(x.e.heures)} h couvertes" style="color:var(--bad);font-size:16px;font-weight:700">✗</span>`;
        const dp = dispositifDe(x.e); const dossier = x.e.statut !== 'Notifié' ? ` <span class="pill warn" title="${esc(x.e.statut)}">dossier en cours</span>` : '';
        return `<tr><td><b>${esc(x.e.nom)}</b> ${esc(x.e.prenom)}${dossier}</td><td>${esc(x.e.classe)}</td><td><span class="pill ${x.e.type === 'Individuel' ? 'indiv' : 'mutu'}">${x.e.type}</span>${dp ? ` <span class="pill neutral">${dp}</span>` : ''}</td><td class="num" ${dp ? 'title="Heures déjà comprises dans les heures collectives de l\'AESH"' : ''}>${dp ? '<span class="muted">' + hf(x.heures) + '</span>' : hf(x.heures)}</td><td class="small">${partners || '<span class="muted">—</span>'}</td><td style="text-align:center">${okmark}</td></tr>`;
      }).join('') || '<tr><td colspan="6" class="muted">Aucun élève suivi.</td></tr>'}
      </tbody><tfoot><tr style="font-weight:600"><td colspan="3">Total (${affs.length} élève${affs.length > 1 ? 's' : ''})</td><td class="num">${hf(c.ind + c.mut)}</td><td colspan="2" class="small muted">${c.autres || c.coordo ? (c.autres ? '+ ' + hf(c.autres) + ' collectives (ULIS / SEGPA) ' : '') + (c.coordo ? '+ ' + hf(c.coordo) + ' de coordination ' : '') + '= ' + hf(c.tot) + ' effectuées' : '= heures effectuées'}</td></tr></tfoot></table>
    </div>`;
  }).join('');
  $('#page').innerHTML = `<div class="print-title">Synthèse par AESH</div>${cards}`;
}

/* ====================== ABSENCES, REMPLACEMENTS ET COMPTEURS ====================== */
const poidsCreneau = (d, f) => Math.max(0.5, Math.round((t2m(f) - t2m(d)) / 30) * 0.5);
const absenceOuverte = aid => (S.absences || []).find(x => x.aeshId === aid && x.ouvert);
function syncAbsence(a) {
  S.absences = S.absences || []; const o = absenceOuverte(a.id);
  if (absente(a)) { if (!o) S.absences.push({ id: uid('abs'), aeshId: a.id, debut: a.absenceDebut || aujourdhui(), fin: a.absenceFin || '', motif: a.statut, ouvert: true }); else { o.debut = a.absenceDebut || o.debut; o.fin = a.absenceFin || ''; o.motif = a.statut; } }
  else if (o) { o.ouvert = false; o.fin = o.fin && o.fin < aujourdhui() ? o.fin : aujourdhui(); }
}
// Heures effectuées pour un créneau hebdomadaire. VERROU DU PASSÉ : la personne qui remplace n'est créditée que des occurrences
// qui commencent APRÈS le moment où elle a pris le créneau (depuis) et qui sont terminées ; on ne peut pas s'inscrire après coup.
const maintenantLocal = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${isoLocal(d)}T${p(d.getHours())}:${p(d.getMinutes())}`; };
function heuresPeriode(cr, debut, fin, depuis, jusqua) {
  const now = maintenantLocal(), parSem = {}; let h = 0;
  if (!debut) return { h: 0, parSem };
  for (const d = lundiDe(debut), g = 0; isoLocal(d) <= now.slice(0, 10) && g < 80; d.setDate(d.getDate() + 7)) {
    const j = new Date(d); j.setDate(j.getDate() + cr.jour - 1); const iso = isoLocal(j);
    if (iso < debut || (fin && iso > fin) || (S.calendrier.feries || []).some(f => f.date === iso)) continue;
    const q = quinzaineDe(iso); if (!q || (cr.groupe && cr.groupe !== q)) continue;
    const dt0 = `${iso}T${cr.debut}`, dt1 = `${iso}T${cr.fin}`;
    if (dt1 > now || (depuis && dt0 < depuis) || (jusqua && dt0 >= jusqua)) continue;
    const w = poidsCreneau(cr.debut, cr.fin); parSem[isoLocal(d)] = (parSem[isoLocal(d)] || 0) + w; h += w;
  }
  return { h, parSem };
}
function remplacementsEntrees() {
  const L = [];
  (S.archives || []).forEach(ar => (ar.remplacements || []).forEach(r => { if (r.remplacantId) L.push({ remplacantId: r.remplacantId, absentId: ar.aeshId, debut: ar.absenceDebut || '', fin: ar.absenceFin || (ar.date || '').slice(0, 10), cr: r, depuis: r.depuis || '', jusqua: r.jusqua || '' }); }));
  (S.segmentsRempl || []).forEach(g => L.push({ remplacantId: g.remplacantId, absentId: g.absentId, debut: g.absDebut || '', fin: g.absFin || '', cr: g.cr, depuis: g.depuis || '', jusqua: g.jusqua || '' }));
  S.creneaux.filter(c => c.remplacantId).forEach(c => { const ab = absenceOuverte(c.aeshId), a = aesh(c.aeshId); L.push({ remplacantId: c.remplacantId, absentId: c.aeshId, debut: (ab && ab.debut) || (a && a.absenceDebut) || aujourdhui(), fin: (ab && ab.fin) || (a && a.absenceFin) || '', cr: c, depuis: c.remplacantDepuis || '', jusqua: '' }); });
  return L;
}
function statsAbsences() {
  const T = {}, g = id => (T[id] ||= { nbAbs: 0, jours: 0, remplCr: 0, remplH: 0, extra: 0, semaines: {} });
  (S.absences || []).forEach(ab => { const s2 = g(ab.aeshId); s2.nbAbs++; const fin = ab.ouvert ? (ab.fin && ab.fin < aujourdhui() ? ab.fin : aujourdhui()) : (ab.fin || aujourdhui()); s2.jours += Math.max(1, Math.round((new Date(fin) - new Date(ab.debut || fin)) / 864e5) + 1); });
  remplacementsEntrees().forEach(en => { const s2 = g(en.remplacantId), { h, parSem } = heuresPeriode(en.cr, en.debut, en.fin, en.depuis, en.jusqua); if (h > 0 || !en.jusqua) s2.remplCr++; s2.remplH += h; Object.entries(parSem).forEach(([k, v]) => { s2.semaines[k] = (s2.semaines[k] || 0) + v; }); });
  (S.prisesOcc || []).filter(p => !estRenfort(p)).forEach(p => { const s2 = g(p.remplacantId); s2.remplCr++; /* les renforts sont comptés à part (rubrique Renfort) */ if (`${p.date}T${p.fin}` <= maintenantLocal()) { const w = poidsCreneau(p.debut, p.fin), k = isoLocal(lundiDe(p.date)); s2.remplH += w; s2.semaines[k] = (s2.semaines[k] || 0) + w; } });
  Object.entries(T).forEach(([id, s2]) => { const a = aesh(id); if (!a || a.quotite == null) return; const base = charge(a).tot; Object.values(s2.semaines).forEach(w => { s2.extra += Math.max(0, Math.min(w, base + w - a.quotite)); }); });
  return T;
}
const libCreneau = cr => `${JOURS_LONGS[cr.jour - 1]} ${hh(cr.debut)}–${hh(cr.fin)}${cr.groupe ? ' (semaine ' + cr.groupe + ')' : ''}`;
function candidatsRemplacement(cr) {
  const ST = { ok: '✓', warn: '⚠', bad: '✗' };
  return equipe().filter(a => a.id !== cr.aeshId && !absente(a)).map(a => evalAesh(a.id, cr.eleveId, cr.jour, cr.debut, cr.fin, cr.groupe, cr.id)).sort((x, y) => ORD_ST[x.st] - ORD_ST[y.st] || y.sc - x.sc)
    .map(r => ({ id: r.aid, label: `${ST[r.st]} ${aesh(r.aid).nom}${r.R.length ? ' — ' + r.R.slice(0, 2).map(x => x[1]).join(', ') : ''}` }));
}
window.declarerAbsence = (aid = '') => {
  verifierRetours(); // une absence terminée (date de fin passée) est close avant de proposer la liste
  // Toutes les AESH sont proposées : une AESH déjà absente peut recevoir une nouvelle absence (ex. grève après un arrêt) ; l'ancienne est alors close.
  const dispo = sortAesh(equipe().filter(a => !absente(a))).concat(sortAesh(equipe().filter(absente)));
  modal(`<h2>Déclarer une absence</h2><div class="form-grid">
    <label class="f wide">AESH en absence<select name="aid">${dispo.map(a => `<option value="${a.id}" ${a.id === aid ? 'selected' : ''}>${esc(a.nom)}${absente(a) ? ` — déjà absente (${esc(String(a.statut).toLowerCase())}${a.absenceFin ? ' jusqu\'au ' + frDate(a.absenceFin) : ''})` : ''}</option>`).join('')}</select></label>
    <label class="f">Motif<select name="motif">${MOTIFS_ABSENCE.map(m => `<option>${m}</option>`).join('')}</select></label>
    <label class="f">À partir du<input type="date" name="debut" value="${aujourdhui()}" required></label>
    <label class="f">Jusqu'au (si connu)<input type="date" name="fin"></label></div>
    <p class="small muted">L'AESH repasse automatiquement « Actif » le lendemain de la date de fin.</p>`, d => {
    const a = aesh(d.aid); if (!a) return false; let avant = '';
    if (absente(a)) { // nouvelle absence pour une AESH déjà notée absente : on clôt l'ancienne la veille du nouveau début
      const deb = d.debut || aujourdhui(), v = new Date(deb + 'T12:00:00'); v.setDate(v.getDate() - 1); const veille = isoLocal(v);
      const n = archiverRemplacements(a.id), ab = absenceOuverte(a.id); if (ab) { ab.ouvert = false; ab.fin = ab.debut && veille < ab.debut ? ab.debut : veille; }
      avant = ` (absence précédente « ${String(a.statut).toLowerCase()} » close${n ? ', remplacements archivés : ' + n : ''})`; a.statut = 'Actif'; }
    a.statut = d.motif; a.absenceDebut = d.debut || aujourdhui(); a.absenceFin = d.fin || null; syncAbsence(a);
    commit('aesh', `${a.nom} : absence déclarée (${d.motif}) à partir du ${frDate(a.absenceDebut)}${a.absenceFin ? ' jusqu\'au ' + frDate(a.absenceFin) : ''}${avant}`); location.hash = '#/absences/a/' + a.id; setTimeout(() => publierAuto(), 100);
  });
};
window.finAbsence = async aid => {
  if (!(await demander(`Mettre fin à l'absence de ${(aesh(aid) || {}).nom || '?'} ? Retour au statut « Actif » et les remplacements en cours sont archivés.`, { ok: "Mettre fin à l'absence" }))) return;
  const a = aesh(aid); if (!a) return;
  const n = archiverRemplacements(aid); const ab = absenceOuverte(aid); if (ab) { ab.ouvert = false; ab.fin = aujourdhui(); }
  a.statut = 'Actif'; a.absenceDebut = null; a.absenceFin = null; commit('aesh', `${a.nom} : fin d'absence${n ? ' ; remplacements archivés : ' + n : ''}`); setTimeout(() => publierAuto(), 100);
};
// Dates réellement touchées par une absence, pour un créneau hebdomadaire : seulement la période d'absence (à partir d'aujourd'hui), vacances / fériés / semaines Q1-Q2 respectés.
// Sans date de fin, on regarde les 14 prochains jours (republié à chaque ouverture de Cockpit).
function datesImpactees(cr, ab) {
  const auj = aujourdhui(), debut = ab && ab.debut && ab.debut > auj ? ab.debut : auj;
  const fin = ab && ab.fin ? ab.fin : isoLocal(new Date(Date.now() + 14 * 864e5)), out = [];
  for (let d = new Date(debut + 'T12:00:00'); isoLocal(d) <= fin; d.setDate(d.getDate() + 1)) {
    const iso = isoLocal(d); if ((d.getDay() + 6) % 7 + 1 !== cr.jour || (S.calendrier.feries || []).some(f => f.date === iso)) continue;
    const q = quinzaineDe(iso); if (!q || (cr.groupe && cr.groupe !== q)) continue; // la journée en cours reste affichée même si le cours est passé (information) ; seuls les cours à venir sont publiés / envoyés
    out.push(iso);
  }
  return out;
}
// créneaux de l'AESH touchés par son absence en cours (chacun avec ses dates : _dates)
// prises faites par l'équipe dans l'appli en ligne pour ce créneau (une par date)
const prisesEnLigne = cr => (S.prisesOcc || []).filter(p => !estRenfort(p) && p.creneauId === cr.id && (!cr._dates || cr._dates.includes(p.date))).sort((x, y) => x.date.localeCompare(y.date));
function creneauxACouvrir(aid) {
  const ab = absenceOuverte(aid); if (!ab) return [];
  return S.creneaux.filter(c => c.aeshId === aid && eleve(c.eleveId)).map(c => ({ ...c, _dates: datesImpactees(c, ab) })).filter(c => c._dates.length)
    .sort((p, q) => p._dates[0].localeCompare(q._dates[0]) || p.debut.localeCompare(q.debut) || (p.groupe || '').localeCompare(q.groupe || ''));
}
const datesAVenir = c => c._dates.filter(dt => `${dt}T${c.debut}` > maintenantLocal()); // cours pas encore commencés : seuls ceux-là peuvent être remplacés
const dateCourte = iso => `${jourDe(iso).slice(0, 3)}. ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
// texte diffusable : sans parenthèses ni aucun mot qui soit un prénom ou un nom d'élève (certains créneaux ont pour « matière » le prénom de l'élève)
let _nomsEleves = null;
const _noms = () => {
  if (!_nomsEleves || _nomsEleves.n !== S.eleves.length) { const nrm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, ''); _nomsEleves = { n: S.eleves.length, nrm, set: new Set(S.eleves.flatMap(e => [e.prenom, e.nom, ...String(e.prenom || '').split(/[\s-]+/), ...String(e.nom || '').split(/[\s-]+/)]).map(nrm).filter(x => x.length >= 3)) }; }
  return _nomsEleves;
};
const contientNomEleve = t => { const N = _noms(); return String(t || '').split(/[^A-Za-zÀ-ÿ'’-]+/).some(w => w && N.set.has(N.nrm(w))); };
const sansNomEleve = t => {
  const _nomsEleves = _noms();
  return String(t || '').replace(/\s*\([^)]*\)/g, '').split(/(\s+|\/)/).filter(w => !w.trim() || w === '/' || !_nomsEleves.set.has(_nomsEleves.nrm(w))).join('').replace(/\s*\/\s*(?=\/|$)/g, '').replace(/^\s*\/\s*/, '').replace(/\s+/g, ' ').trim();
};
function messageEquipe(aid) {
  const a = aesh(aid), ab = absenceOuverte(aid) || {}, L = creneauxACouvrir(aid).filter(c => !c.remplacantId);
  const periode = ab.debut ? `du ${frDate(ab.debut)}${ab.fin ? ' au ' + frDate(ab.fin) : ' (fin à préciser)'}` : '';
  const lignes = L.flatMap(c => { const e = eleve(c.eleveId); return datesAVenir(c).map(dt => ({ dt, c, e })); }).sort((x, y) => x.dt.localeCompare(y.dt) || x.c.debut.localeCompare(y.c.debut)).slice(0, 60)
    .map(({ dt, c, e }) => `- ${jourDe(dt)} ${dt.slice(8, 10)}/${dt.slice(5, 7)} ${hh(c.debut)}–${hh(c.fin)} — ${e.site === 'Collège' ? '' : e.site + ' · '}classe ${e.classe}${libDisp(e) ? ' (élève ' + libDisp(e) + ')' : ''}${sansNomEleve(c.matiere) ? ' — ' + sansNomEleve(c.matiere) : ''}`);
  const sujet = `Remplacement à prévoir — absence de ${a.nom} ${periode}`.trim();
  const corps = `Bonjour à toutes et à tous,\n\n${a.nom} est en absence ${periode}.\nVoici les créneaux à couvrir (aucun nom d'élève dans ce message) :\n\n${lignes.join('\n') || '- (aucun créneau restant à couvrir)'}\n\nMerci de me dire par retour si vous pouvez en prendre un.\n\nCécile`;
  const bcc = equipe().filter(x => !absente(x) && x.email && (a.dispositif || !x.dispositif)).map(x => x.email).join(','); // AESH ULIS / SEGPA exclues, sauf si l'absente est elle-même ULIS / SEGPA (alors toute l'équipe est prévenue)
  return { sujet, corps, bcc, n: L.length };
}
window.prevenirEquipe = aid => {
  const m = messageEquipe(aid), href = `mailto:?bcc=${encodeURIComponent(m.bcc)}&subject=${encodeURIComponent(m.sujet)}&body=${encodeURIComponent(m.corps)}`;
  modal(`<h2>Prévenir l'équipe</h2><p class="small muted" style="margin-top:0">Message prêt à envoyer à toute l'équipe en copie cachée (${m.bcc.split(',').filter(Boolean).length} adresses académiques). Il ne contient aucun nom d'élève.</p>
    <label class="f wide">Objet<input type="text" value="${esc(m.sujet)}" readonly></label><label class="f wide">Message<textarea rows="12" readonly>${esc(m.corps)}</textarea></label>
    <div class="toolbar" style="margin-top:10px"><a class="btn primary" href="${href}">Ouvrir dans ma messagerie</a><button type="button" class="btn" onclick="copier(document.querySelector('#modal textarea').value, 'Message copié')">Copier le message</button></div>`, () => { });
};
// occurrences datées à venir d'un créneau hebdomadaire (jamais le passé : rien ne peut être pris après coup)
function occurrencesAVenir(cr, fin, nbSem = 8) {
  const now = maintenantLocal(), out = [];
  for (let d = lundiDe(aujourdhui()), g = 0; g < nbSem; d.setDate(d.getDate() + 7), g++) {
    const j = new Date(d); j.setDate(j.getDate() + cr.jour - 1); const iso = isoLocal(j);
    if (fin && iso > fin) break; if ((S.calendrier.feries || []).some(f => f.date === iso)) continue;
    const q = quinzaineDe(iso); if (!q || (cr.groupe && cr.groupe !== q)) continue;
    if (`${iso}T${cr.debut}` <= now) continue;
    out.push({ id: cr.id + '@' + iso, date: iso, debut: cr.debut, fin: cr.fin, semaine: q });
  }
  return out;
}
// Consignes pratiques seulement (jamais de santé, de diagnostic ni de prénom) : liste blanche + formulations des MOPPS sans nom d'élève
const AIDES_PRATIQUES = ['Accompagnement dans les activités d’apprentissage', 'Lecteur / lecture des consignes', 'Dictée aménagée / à l’adulte', 'Ordinateur / matériel informatique', 'Matériel pédagogique adapté', 'Tiers-temps / temps majoré', 'Pauses / temps de repos', 'Police et mise en page adaptées', 'Calculatrice / aide au calcul', 'Réduire la quantité d’exercices', 'Placement adapté en classe', 'Secrétaire / scripteur', 'Évaluations aménagées', 'Accompagnement dans les activités sociales et relationnelles', 'Accompagnement dans les activités de la vie quotidienne'];
function apercuEleve(e) {
  const aides = [];
  ((e.profil && e.profil.aides) || []).forEach(a => { const n = String(a.nom || '').trim();
    if (AIDES_PRATIQUES.includes(n)) aides.push(n);
    else if (/^[«"]/.test(n) && !contientNomEleve(n)) { const c = n.replace(/[«»"]/g, '').trim(); if (c.length > 4) aides.push(c.charAt(0).toUpperCase() + c.slice(1)); } });
  return { accompagnement: e.type === 'Individuel' ? 'Accompagnement individuel' : 'Accompagnement mutualisé (plusieurs élèves de la classe)', aides: [...new Set(aides)].slice(0, 6) };
}
// 09/12 : prof et salle du cours (EDT Pronote de l'élève) pour l'appli des collègues
function coursDeLEleve(e, dt, d, f) { const j = (new Date(dt + 'T12:00:00').getDay() + 6) % 7 + 1, q = quinzaineDe(dt), sem = semestreDe(dt);
  const c = (e.cours || []).find(x => +x.j === j && (!x.q || x.q === q) && (!x.per || x.per === sem) && t2m(x.d) < t2m(f) && t2m(x.f) > t2m(d)) || {}; return { prof: c.p || '', salle: c.s || '' }; }
function construirePublication() {
  const ouv = (S.absences || []).filter(x => x.ouvert && !sortieAesh(aesh(x.aeshId))), occ = [];
  ouv.forEach(ab => creneauxACouvrir(ab.aeshId).filter(c => !c.remplacantId).forEach(c => { const e = eleve(c.eleveId);
    datesAVenir(c).map(dt => ({ id: c.id + '@' + dt, date: dt, debut: c.debut, fin: c.fin, semaine: quinzaineDe(dt) })).filter(o => !(S.prisesOcc || []).some(p => p.occId === o.id && p.parCoordination)).forEach(o => occ.push({ ...o, creneauId: c.id, absenceId: ab.id, absentId: ab.aeshId, classe: e.classe, ...coursDeLEleve(e, o.date, c.debut, c.fin), dispositif: libDisp(e) || (dispositifDe(e) || ''), site: e.site, matiere: sansNomEleve(c.matiere), ...(S.pubApercu ? { prenom: e.prenom, apercu: apercuEleve(e) } : {}) })); }));
  occ.push(...occurrencesRenfort());
  const quinzaines = {}; for (let i = 0, d = lundiDe(aujourdhui()); i < 12; i++, d.setDate(d.getDate() + 7)) quinzaines[isoLocal(d)] = quinzaineDe(isoLocal(d)) || null;
  const aeshL = equipe().filter(a => !absente(a) && a.email).map(a => ({ id: a.id, nom: a.nom, email: a.email, dispositif: a.dispositif || null, classes: [...new Set(affOfAesh(a).filter(x => x.heures > 0).map(x => (eleve(x.eleveId) || {}).classe).filter(Boolean))],
    occupations: S.creneaux.filter(c => c.aeshId === a.id || c.remplacantId === a.id).map(c => ({ jour: c.jour, debut: c.debut, fin: c.fin, groupe: c.groupe || null })) }));
  const absences = ouv.map(ab => { const a = aesh(ab.aeshId); return { id: ab.id, aeshId: ab.aeshId, nom: a ? a.nom : '', dispositif: a && a.dispositif ? a.dispositif : null, debut: ab.debut || '', fin: ab.fin || '' }; });
  const lim = isoLocal(new Date(Date.now() + 14 * 864e5)), ess = S.eleves.filter(e => !e.archive && e.essDate && e.essDate >= aujourdhui() && e.essDate <= lim).map(e => ({ id: e.id, date: e.essDate, debut: e.essHeure || '', salle: e.essSalle || '', classe: e.classe, dispositif: libDisp(e) || '', aeshIds: aeshEss(e).map(a => a.id), ...(S.pubApercu ? { prenom: e.prenom } : {}) })).filter(x => x.aeshIds.length);
  return { genere: maintenantLocal(), avecApercu: !!S.pubApercu, absences, occurrences: occ, aesh: aeshL, quinzaines, ess };
}
window.pubApercu = oui => { S.pubApercu = !!oui; save(); toast(oui ? 'Prénom et consignes seront inclus dans la publication' : 'Aucune donnée d’élève dans la publication'); };
// Envoi automatique à l'appli en ligne : le serveur envoie lui-même le mail aux collègues qui peuvent prendre un créneau (une seule fois par absence)
const normaliserUrl = u => { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'http://' + u; try { return new URL(u).origin; } catch (x) { return u.replace(/\/+$/, ''); } };
const erreurServeur = x => { const m = String((x && x.message) || x); if (/Clé invalide/.test(m)) return 'Clé refusée. Avec le test, la clé change à chaque lancement : copie la clé affichée dans la fenêtre du lanceur ACTUELLE, saisis-la ici (Absences AESH → Envoi automatique aux collègues) puis clique sur Enregistrer.'; if (/:8750/.test((S.serveur || {}).url || '')) return 'Cette adresse (…:8750) est celle de la COPIE de Cockpit, pas celle de l\'appli en ligne. Il faut l\'adresse qui se termine par :8745 (ligne « Adresse » de la fenêtre du lanceur).'; if (/Failed to fetch|NetworkError|Load failed|fetch|network/i.test(m)) return 'Appli en ligne injoignable (' + ((S.serveur || {}).url || '?') + '). Vérifie que l\'adresse est identique à celle de la fenêtre du lanceur (elle se termine par :8745), que cette fenêtre est ouverte et que Tailscale est actif.'; return m; };
let evalsEtat = { ok: null, msg: '', le: '' };
window.serveurEnregistrer = async () => {
  S.serveur = { url: normaliserUrl($('#srv-url').value), cle: ($('#srv-cle').value || '').trim() }; save();
  const el = document.getElementById('srv-etat'); if (el) { el.className = 'small muted'; el.textContent = 'Vérification…'; }
  const ok = await evalsActualiser(false);
  const e2 = document.getElementById('srv-etat'); if (e2) { e2.className = 'small'; e2.style.color = ok ? 'var(--ok)' : 'var(--bad)'; e2.textContent = ok ? `✓ Relié à l'appli en ligne (${(S.evals.demandes || []).length} demande${(S.evals.demandes || []).length > 1 ? 's' : ''} reçue${(S.evals.demandes || []).length > 1 ? 's' : ''}).` : '✗ ' + evalsEtat.msg; }
  return ok;
};
window.publierAuto = async (verbose = false) => {
  S.pubJour = aujourdhui();
  const sv = S.serveur || {}; if (!sv.url || !sv.cle) { if (verbose) toast('Renseigne d’abord l’adresse et la clé du serveur'); return false; }
  try {
    const r = await fetch(sv.url + '/api/admin/publier', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sv.cle }, body: JSON.stringify(construirePublication()) });
    const j = await r.json().catch(() => ({})); if (verbose || !r.ok || /prévenues/.test(j.message || '')) toast(r.ok ? 'Appli en ligne : ' + j.message : 'Appli en ligne refusée : ' + (j.erreur || r.status)); return r.ok;
  } catch (x) { toast('Appli en ligne injoignable : les collègues ne sont pas prévenues automatiquement (utilise « Prévenir l’équipe »)'); return false; }
};
window.exporterACouvrir = () => {
  const pub = construirePublication();
  const b = new Blob([JSON.stringify(pub, null, 1)], { type: 'application/json' }), u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = 'publication-remplacements.json'; l.click(); URL.revokeObjectURL(u);
  toast(`${pub.occurrences.length} créneaux à venir exportés`);
};
// Prises faites dans l'appli en ligne (fichier « prises-remplacements.json » téléchargé dans la rubrique Coordination)
function integrerPrises(prises, complet) {
  let ajout = 0, retrait = 0, rejet = 0; const RT = S.prisesRetirees = S.prisesRetirees || {};
  if (complet) { // liste complète lue dans l'appli en ligne : un créneau à venir qui n'y est plus (effacé en ligne) sort aussi du cockpit
    const ids = new Set((prises || []).map(p => p.occId)), auj = aujourdhui();
    S.prisesOcc = S.prisesOcc.filter(x => { if (x.parCoordination || x.date < auj || ids.has(x.occId)) return true; retrait++; return false; });
    Object.keys(RT).forEach(id => { if (RT[id] && !RT[id].aLiberer && (RT[id].date || id.split('@')[1] || '') < auj) delete RT[id]; }); // date passée : plus besoin de s'en souvenir
  }
  (prises || []).forEach(p => {
    const t = RT[p.occId]; if (t && !p.annulee && (!p.priseLe || !t.priseLe || p.priseLe <= t.priseLe)) return; // retiré par la coordination : ne revient pas (sauf nouvelle prise faite après)
    if (t && !p.annulee) delete RT[p.occId];
    const i = S.prisesOcc.findIndex(x => x.occId === p.occId);
    if (i >= 0 && S.prisesOcc[i].parCoordination) return; // la décision de la coordination prime sur l'appli en ligne
    if (p.annulee) { if (i >= 0) { alerteAbs('annul-' + p.occId + '-' + Date.now(), 'annulation', S.prisesOcc[i]); S.prisesOcc.splice(i, 1); retrait++; } return; }
    // verrou du passé : une prise de l'équipe enregistrée après le début du cours n'est pas retenue ; une décision de la coordination l'est toujours
    if (!p.priseLe || (!p.parCoordination && p.priseLe >= `${p.date}T${p.debut}`)) { rejet++; return; }
    const cr = S.creneaux.find(c => c.id === p.creneauId), rfP = estRenfort(p) ? renfortDePrise(p) : null, rec = { occId: p.occId, creneauId: p.creneauId, absentId: rfP ? (rfP.aeshId || null) : cr ? cr.aeshId : null, date: p.date, debut: p.debut, fin: p.fin, remplacantId: p.aeshId, priseLe: p.priseLe, parCoordination: !!p.parCoordination };
    if (i >= 0) { if (S.prisesOcc[i].remplacantId !== rec.remplacantId) ajout++; S.prisesOcc[i] = rec; } else { S.prisesOcc.push(rec); ajout++; }
  });
  return { ajout, retrait, rejet };
}
window.importerPrises = async ev => {
  const f = ev.target.files[0]; if (!f) return; let d; try { d = JSON.parse(await f.text()); } catch (x) { return alert('Fichier illisible.'); }
  const { ajout, retrait, rejet } = integrerPrises(d.prises);
  commit('aesh', `Prises de l'appli en ligne importées : ${ajout} nouvelle(s), ${retrait} annulée(s)${rejet ? ', ' + rejet + ' rejetée(s) (enregistrées après le début du cours)' : ''}`);
};
// récupération automatique des prises faites dans l'appli en ligne (même clé que l'envoi automatique) ; pastille « Absences AESH » pour chaque nouvelle prise
window.prisesActualiser = async (silencieux = false) => {
  if (!serveurOK()) return false;
  try {
    await relancerLiberations();
    const j = await apiServeur('/api/admin/prises'), avant = new Set(S.prisesOcc.map(p => p.occId)), r = integrerPrises(j.prises, true); window.prisesEtat = { ok: true, le: new Date().toTimeString().slice(0, 5), n: (j.prises || []).filter(p => !p.annulee).length };
    if (S.prisesVues === null) S.prisesVues = [...avant]; // première synchro : on ne notifie pas l'existant
    const neuves = S.prisesOcc.filter(p => !avant.has(p.occId));
    if (r.ajout || r.retrait) { save(); majCompteurAbsences(); majCompteurRenforts(); if (/^#\/(absences|renforts|aesh\/)/.test(location.hash)) render(); else rafraichirBandeauRempl(); }
    if (neuves.length && silencieux) { const t = neuves.map(p => `${(aesh(p.remplacantId) || {}).nom || '?'} ${estRenfort(p) ? 'vient en renfort de' : 'remplace'} ${(aesh(p.absentId) || {}).nom || '?'} le ${p.date.slice(8, 10)}/${p.date.slice(5, 7)}`).join(' ; '); toast((neuves.every(estRenfort) ? 'Renfort pris : ' : 'Remplacement pris : ') + t); try { if ('Notification' in window && Notification.permission === 'granted') new Notification(neuves.every(estRenfort) ? 'Cockpit Coordo — renfort pris' : 'Cockpit Coordo — remplacement pris', { body: t }); } catch (x) { } }
    return true;
  } catch (x) { window.prisesEtat = { ok: false, le: new Date().toTimeString().slice(0, 5), msg: String(x && x.message || x) }; if (!silencieux) toast('Appli en ligne : ' + window.prisesEtat.msg.slice(0, 90)); return false; }
};
function majCompteurAbsences() { const el = document.getElementById('nav-absences'); if (!el) return; const n = alertesRemplacements().length; el.textContent = n || ''; el.style.display = n ? '' : 'none'; majTitreEtBadge(); }
// pastille sur l'icône de l'appli quand c'est possible (navigateur / PWA) et dans le titre de l'onglet
function majTitreEtBadge() {
  const tot = ['nav-evals', 'nav-urgences', 'nav-absences', 'nav-ess', 'nav-renforts'].reduce((t, id) => { const e = document.getElementById(id); return t + (e && e.style.display !== 'none' ? parseInt(e.textContent) || 0 : 0); }, 0);
  document.title = (tot ? `(${tot}) ` : '') + 'Cockpit Coordo — suivi AESH'; const bm = document.getElementById('bb-menu'); if (bm) { bm.textContent = tot; bm.hidden = !tot; } try { if (navigator.setAppBadge) tot ? navigator.setAppBadge(tot) : navigator.clearAppBadge(); } catch (x) { }
}
/* ====================== QUESTIONS À POSER (réunions) ====================== */
window.questionAjouter = () => { const t = ($('#q-texte').value || '').trim(); if (!t) { toast('Écris d\'abord la question'); $('#q-texte').focus(); return; } S.questions.unshift({ id: uid('q'), texte: t, pour: ($('#q-pour').value || '').trim(), lien: '', creeLe: aujourdhui(), fait: false, reponse: '' }); commit('question', 'Question ajoutée : ' + t.slice(0, 60)); };
window.questionBascule = (id, v) => { const q = S.questions.find(x => x.id === id); if (!q) return; q.fait = !!v; commit('question', (v ? 'Question posée : ' : 'Question remise à poser : ') + q.texte.slice(0, 50)); };
window.questionReponse = (id, v) => { const q = S.questions.find(x => x.id === id); if (!q) return; q.reponse = v.trim(); commit('question', 'Réponse notée : ' + q.texte.slice(0, 50)); };
window.questionSupprimer = async id => { if (!(await demander('Supprimer cette question ?', { ok: 'Supprimer', danger: true }))) return; const q = S.questions.find(x => x.id === id); if (!q) return; S.questions = S.questions.filter(x => x.id !== id); S.questionsSupprimees = [...new Set([...(S.questionsSupprimees || []), id])]; commit('question', 'Question supprimée : ' + q.texte.slice(0, 50)); };
/* 28/11 : « Retrouver des questions perdues » : cherche sur CET appareil, dans toutes les copies gardées (avant synchro, avant import,
   avant mise à jour d'EDT, réinitialisation, dernière version commune de la synchro) et dans l'historique (« Question ajoutée : … »),
   les questions qui ne sont plus dans la liste et n'ont pas été supprimées avec ✕. Rien n'est remis sans un clic. */
let QPERDUES = null;
function lireBaseSync() { return new Promise(ok => { try { const minu = setTimeout(() => ok(null), 3000); const r = indexedDB.open('cockpit-sync', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => { clearTimeout(minu); ok(null); };
  r.onsuccess = () => { const db = r.result; try { const g = db.transaction('kv', 'readonly').objectStore('kv').get('base'); g.onsuccess = () => { clearTimeout(minu); db.close(); ok(g.result || null); }; g.onerror = () => { clearTimeout(minu); db.close(); ok(null); }; } catch (e) { clearTimeout(minu); db.close(); ok(null); } }; } catch (e) { ok(null); } }); }
const SOURCES_Q = { 'cockpit-pas-v1-copie-avant-synchro': 'copie gardée avant une synchro', 'cockpit-pas-v1-copie-avant-v2': 'copie gardée au passage à la nouvelle synchro', 'cockpit-pas-v1-avant-import': 'copie avant un import', 'cockpit-pas-v1-avant-reinit': 'copie avant une réinitialisation', 'cockpit-pas-v1-avant-edt': 'copie avant une mise à jour d’EDT', 'cockpit-sync-base2': 'dernière version commune de la synchro', 'cockpit-questions-secours': 'filet de sécurité des questions', [KEY]: 'données actuelles' };
window.chercherQuestionsPerdues = async () => {
  const etats = [];
  const ajouter = (txt, src) => { if (!txt || txt.length < 2) return; let o; try { o = JSON.parse(txt); } catch (e) { return; } if (!o || typeof o !== 'object') return;
    if (o.etat && typeof o.etat === 'object') o = o.etat; if (src === Q_SECOURS) o = { questions: Object.values(o) }; if (Array.isArray(o.questions) || Array.isArray(o.journal)) etats.push({ o, src }); };
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k === KEY) continue; const v = localStorage.getItem(k); if (v && v.length > 20 && /questions|journal/.test(v.slice(0, 2000000))) ajouter(v, k); } } catch (e) { }
  ajouter(await lireBaseSync(), 'cockpit-sync-base2'); etats.push({ o: S, src: KEY });
  const ids = new Set(S.questions.map(q => q.id)), sup = new Set(S.questionsSupprimees || []), norm = t => String(t || '').trim().toLowerCase();
  const textes = new Set(S.questions.map(q => norm(q.texte))), suppr = [];
  etats.forEach(({ o }) => (o.journal || []).forEach(j => { const m = /^Question supprimée : ([\s\S]*)$/.exec(j.texte || ''); if (m) suppr.push(norm(m[1])); }));
  const pleines = new Map(), partielles = new Map();
  etats.forEach(({ o, src }) => (o.questions || []).forEach(q => { if (!q || !q.id || !q.texte || ids.has(q.id) || sup.has(q.id) || textes.has(norm(q.texte))) return; if (suppr.some(x => x && norm(q.texte).startsWith(x))) return;
    const p = pleines.get(q.id); if (!p || (q.reponse || '').length > (p.q.reponse || '').length || (q.fait && !p.q.fait)) pleines.set(q.id, { q: { ...q }, src: SOURCES_Q[src] || src }); }));
  const debutsPleins = [...S.questions.map(q => norm(q.texte)), ...[...pleines.values()].map(x => norm(x.q.texte))];
  etats.forEach(({ o, src }) => (o.journal || []).forEach(j => { const m = /^Question ajoutée : ([\s\S]*)$/.exec(j.texte || ''); if (!m) return; const t = m[1].trim(), n = norm(t); if (!t) return;
    if (debutsPleins.some(x => x.startsWith(n)) || suppr.some(x => x && n.startsWith(x)) || partielles.has(n)) return; partielles.set(n, { texte: t, le: (j.date || '').slice(0, 10), src: 'historique (' + (SOURCES_Q[src] || src) + ')', coupe: t.length >= 60 }); }));
  QPERDUES = { pleines: [...pleines.values()], partielles: [...partielles.values()] };
  if (!QPERDUES.pleines.length && !QPERDUES.partielles.length) { QPERDUES = null; await demander('Aucune question perdue n’a été trouvée sur cet appareil.\n\nFais la même recherche sur tes autres appareils (Mac, iPhone, iPad) : chacun garde ses propres copies.', { ok: 'Compris', annuler: null }); return; }
  render();
};
window.questionRemettre = (i, partielle) => { if (!QPERDUES) return; const L = partielle ? QPERDUES.partielles : QPERDUES.pleines, x = L[i]; if (!x) return; L.splice(i, 1);
  const q = partielle ? { id: uid('q'), texte: x.texte, pour: '', lien: '', creeLe: x.le || aujourdhui(), fait: false, reponse: '' } : x.q;
  S.questions.unshift(q); if (!QPERDUES.pleines.length && !QPERDUES.partielles.length) QPERDUES = null; commit('question', 'Question retrouvée et remise : ' + q.texte.slice(0, 50)); };
window.questionsToutRemettre = () => { if (!QPERDUES) return; const n = QPERDUES.pleines.length + QPERDUES.partielles.length;
  QPERDUES.partielles.forEach(x => S.questions.unshift({ id: uid('q'), texte: x.texte, pour: '', lien: '', creeLe: x.le || aujourdhui(), fait: false, reponse: '' })); QPERDUES.pleines.forEach(x => S.questions.unshift(x.q));
  QPERDUES = null; commit('question', `Questions retrouvées et remises : ${n}`); toast(`${n} question${n > 1 ? 's' : ''} remise${n > 1 ? 's' : ''}`); };
window.questionsPerduesFermer = () => { QPERDUES = null; render(); };
function carteQuestionsPerdues() {
  if (!QPERDUES) return ''; const { pleines, partielles } = QPERDUES;
  const ligne = (txt, info, i, p) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--line,#e3e6ea)"><div style="flex:1"><div>${esc(txt)}</div><div class="small muted">${info}</div></div><button class="btn sm" onclick="questionRemettre(${i},${p})">Remettre</button></div>`;
  return `<div class="card no-print" style="margin-bottom:14px;border:2px solid #E0A526"><h2>Questions retrouvées sur cet appareil <span class="pill warn">${pleines.length + partielles.length}</span></h2>
    <p class="small muted" style="margin:0 0 6px">Elles ne sont plus dans ta liste et n’ont pas été supprimées avec ✕. Choisis celles à remettre.</p>
    ${pleines.map((x, i) => ligne(x.q.texte, `${x.q.pour ? esc(x.q.pour) + ' · ' : ''}notée le ${frDate(x.q.creeLe)}${x.q.reponse ? ' · réponse : ' + esc(x.q.reponse) : ''} · trouvée dans : ${esc(x.src)}`, i, false)).join('')}
    ${partielles.map((x, i) => ligne(x.texte + (x.coupe ? '…' : ''), `ajoutée le ${frDate(x.le)} · trouvée dans l’${esc(x.src)}${x.coupe ? ' · texte coupé après 60 caractères : complète-la après l’avoir remise (supprime-la et note-la en entier)' : ''}`, i, true)).join('')}
    <div class="toolbar" style="margin-top:10px"><button class="btn primary" onclick="questionsToutRemettre()">Tout remettre</button><button class="btn ghost" onclick="questionsPerduesFermer()">Fermer</button></div></div>`;
}
function pageQuestions() {
  setTitle('Questions à poser');
  // une question cochée (ou décochée) reste à sa place pendant la visite de la page ; elle change de partie quand on rouvre la page
  const kSec = (location.hash || '') + '|questions-parties', prec = ORDRES[kSec] || {}, partie = {};
  S.questions.forEach(q => { partie[q.id] = prec[q.id] || (q.fait ? 'f' : 'a'); }); ORDRES[kSec] = partie;
  const a = S.questions.filter(q => partie[q.id] === 'a'), f = S.questions.filter(q => partie[q.id] === 'f');
  const carte = q => `<div class="card" style="margin-bottom:10px;${q.fait ? 'opacity:.75' : ''}"><div style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" ${q.fait ? 'checked' : ''} onchange="questionBascule('${q.id}',this.checked)" title="Cochée = question posée" style="margin-top:4px"><div style="flex:1"><div>${esc(q.texte)}</div>
    <div class="small muted" style="margin-top:4px">${q.pour ? esc(q.pour) + ' · ' : ''}notée le ${frDate(q.creeLe)}${q.lien ? ` · <a href="${q.lien}">voir la fiche</a>` : ''}</div>
    <textarea placeholder="Réponse obtenue…" style="width:100%;margin-top:6px;min-height:42px" onchange="questionReponse('${q.id}',this.value)">${esc(q.reponse || '')}</textarea></div><button class="btn sm ghost no-print" onclick="questionSupprimer('${q.id}')" title="Supprimer">✕</button></div></div>`;
  $('#page').innerHTML = `<div class="card" style="margin-bottom:14px"><h2>Noter une question</h2><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="q-texte" type="text" placeholder="Ma question…" style="flex:3;min-width:240px"><input id="q-pour" type="text" placeholder="Pour qui / quelle réunion" style="flex:1;min-width:160px"><button class="btn primary" onclick="questionAjouter()">Ajouter</button></div><div class="no-print" style="margin-top:8px"><button class="btn sm ghost" onclick="chercherQuestionsPerdues()">🔎 Retrouver des questions perdues sur cet appareil</button></div></div>
    ${carteQuestionsPerdues()}<h2>À poser <span class="pill ${a.length ? 'warn' : 'ok'}">${a.length}</span></h2>${a.map(carte).join('') || '<div class="empty">Aucune question en attente.</div>'}
    ${f.length ? `<h2 style="margin-top:18px">Déjà posées <span class="pill neutral">${f.length}</span></h2>${f.map(carte).join('')}` : ''}`;
}
/* ====================== ÉVALUATIONS (demandes d'AESH des enseignants, reçues par l'appli en ligne) ====================== */
window.importerEvals = async ev => {
  const f = ev.target.files[0]; if (!f) return; let d; try { d = JSON.parse(await f.text()); } catch (x) { return alert('Fichier illisible.'); }
  S.evals = { maj: d.genere || '', demandes: d.demandes || [] }; commit('aesh', `Demandes d'AESH pour évaluations importées : ${S.evals.demandes.length}`);
};
const STATUTS_EVAL = { nouvelle: ['À traiter', 'bad'], proposee: ['Proposée aux AESH', 'warn'], acceptee: ['Validée', 'ok'], refusee: ['Refusée', 'neutral'], annulee: ['Annulée', 'neutral'] };
const serveurOK = () => !!(S.serveur && S.serveur.url && S.serveur.cle);
async function apiServeur(chemin, corps) {
  const opt = { headers: { Authorization: 'Bearer ' + S.serveur.cle } };
  if (corps !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(corps); }
  const r = await fetch(S.serveur.url + chemin, opt), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erreur || 'Erreur ' + r.status); return j;
}
function majCompteurEvals() { assurerMenuUrgences(); const aTraiter = (S.evals.demandes || []).filter(d => d.statut === 'nouvelle' || (d.statut === 'proposee' && (d.candidats || []).some(c => c.positionne)) || (d.statut === 'acceptee' && d.desiste && d.date >= aujourdhui()));
  [['nav-evals', aTraiter.filter(d => !estUrgence(d)).length], ['nav-urgences', aTraiter.filter(estUrgence).length]].forEach(([id, n]) => { const el = document.getElementById(id); if (el) { el.textContent = n || ''; el.style.display = n ? '' : 'none'; } }); majTitreEtBadge(); }
// 08/12 (Hanan) : rubrique « Urgences direction » à part, juste sous « DS demande d'accompagnement » (ajoutée par le code : rien à changer dans l'index.html du Mac)
const PICTO_URGENCE = '<svg class="pic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18v-6a6 6 0 0 1 12 0v6"/><path d="M4 18h16v3H4z"/><path d="M12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4"/><path d="M10 12a2 2 0 0 1 2-2"/></svg>';
function assurerMenuUrgences() {
  if (document.querySelector('#nav a[href="#/urgences"]')) return; const ds = document.querySelector('#nav a[href="#/evals"]'); if (!ds) return;
  ds.insertAdjacentHTML('afterend', `<a href="#/urgences"><span class="ico" style="color:#FF8A80">${PICTO_URGENCE}</span><span class="lib">Urgences direction <span class="pill bad" id="nav-urgences" style="display:none"></span></span></a>`);
}
// les demandes des enseignant.e.s arrivent directement de l'appli en ligne (même clé que l'envoi automatique) ; contrôle toutes les 2 minutes
window.evalsActualiser = async (silencieux = false) => {
  if (!serveurOK()) { if (!silencieux) toast('Renseigne l’adresse et la clé de l’appli en ligne (Absences AESH → Envoi automatique)'); return false; }
  try {
    const anciennes = (S.evals.demandes || []).slice(), avantTxt = JSON.stringify(anciennes); const j = await apiServeur('/api/admin/demandes'); S.evals = { maj: j.genere || '', demandes: j.demandes || [] }; const change = JSON.stringify(S.evals.demandes) !== avantTxt; evalsEtat = { ok: true, msg: '', le: new Date().toTimeString().slice(0, 5) };
    const neuves = S.evals.demandes.filter(d => d.statut === 'nouvelle' && !S.evalsVues.includes(d.id));
    const posAvant = {}; (anciennes || []).forEach(d => { posAvant[d.id] = (d.candidats || []).filter(c => c.positionne).length; }); const positionnees = S.evals.demandes.filter(d => d.statut === 'proposee' && (d.candidats || []).filter(c => c.positionne).length > (posAvant[d.id] ?? 0) && anciennes && anciennes.length);
    const avantD = {}; anciennes.forEach(d => { avantD[d.id] = d; });
    const desistees = anciennes.length ? S.evals.demandes.filter(d => d.statut === 'acceptee' && d.desiste && d.date >= aujourdhui() && !(avantD[d.id] && avantD[d.id].statut === 'acceptee' && avantD[d.id].desiste)) : [];
    const retraits = anciennes.length ? S.evals.demandes.filter(d => d.statut === 'proposee' && avantD[d.id] && avantD[d.id].statut === 'proposee' && (avantD[d.id].candidats || []).some(c => c.positionne && !(d.candidats || []).some(x => x.id === c.id && x.positionne))) : [];
    if (change) save(); majCompteurEvals(); // n'enregistre (et ne synchronise) que s'il y a du nouveau
    if (positionnees.length && silencieux) { const t = `${positionnees.length > 1 ? positionnees.length + ' demandes ont' : 'Une demande a'} reçu une nouvelle candidature : à valider`; toast(t); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — une collègue s\'est positionnée', { body: t }); } catch (x) { } }
    if (desistees.length) { const t = desistees.map(d => `${(aesh(d.aeshId) || {}).nom || 'L\'AESH validée'} s'est désistée pour le ${frDate(d.date)} ${hh(d.debut)} (${d.classe}) : propose la demande à une autre AESH`).join(' · '); toast(t); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — une AESH s\'est désistée', { body: t }); } catch (x) { } }
    if (retraits.length) { const t = `${retraits.length > 1 ? retraits.length + ' demandes :' : 'Une demande :'} une AESH a retiré sa proposition`; toast(t); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — proposition retirée', { body: t }); } catch (x) { } }
    const urg = neuves.filter(estUrgence), urgNeuves = urg.filter(d => !URG_SIGNALEES.has(d.id)); urg.forEach(d => URG_SIGNALEES.add(d.id)); if (urgNeuves.length) { const t = urgNeuves.map(d => `${String(d.type).replace(/^urgence\s*:\s*/i, '')} en ${d.classe} (${d.profNom || 'direction'})`).join(' · '); toast('🚨 Aide urgente demandée : ' + t); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — AIDE URGENTE demandée', { body: t, requireInteraction: true }); } catch (x) { } }
    if (neuves.length > urg.length && silencieux) { toast(`Nouvelle demande d'accompagnement : ${neuves.length - urg.length}`); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Cockpit Coordo — DS demande d\'accompagnement', { body: `${neuves.length} nouvelle${neuves.length > 1 ? 's' : ''} demande${neuves.length > 1 ? 's' : ''} d'un.e enseignant.e` }); } catch (x) { } }
    if (change && /^#\/(evals|urgences)/.test(location.hash)) render(); return true;
  } catch (x) { evalsEtat = { ok: false, msg: erreurServeur(x), le: new Date().toTimeString().slice(0, 5) }; if (!silencieux) toast('Appli en ligne : ' + evalsEtat.msg.slice(0, 90) + '…'); if (/^#\/(evals|urgences)/.test(location.hash)) render(); return false; }
};
// « 4e8 », « 4e 8 », « 4ème 8 » désignent la même classe
const normClasse = c => String(c || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d)\s*(?:eme|ere|e|°)(?![a-z])/g, '$1e').replace(/[\s.\-_]+/g, '');
const elevesClasse = c => S.eleves.filter(e => !e.archive && normClasse(e.classe) === normClasse(c));
// AESH qui suivent (heures affectées) au moins un élève de la classe : elles sont prioritaires pour accompagner une évaluation
const suiveusesClasse = c => { const m = {}; elevesClasse(c).forEach(e => affOf(e).filter(x => x.heures > 0).forEach(x => { const a = aesh(x.aeshId); if (a) (m[a.id] ||= { a, eleves: [] }).eleves.push(e); })); return m; };
const demandeEval = id => (S.evals.demandes || []).find(d => d.id === id);
const libDemande = d => `${jourDe(d.date)} ${frDate(d.date)} · ${hh(d.debut)}–${hh(d.fin)} · classe ${d.classe} · salle ${d.salle}`;
async function actionEval(chemin, corps, msgOk) { try { const j = await apiServeur(chemin, corps); toast(j.message || msgOk || 'Fait'); } catch (x) { toast(x.message); } await evalsActualiser(true); render(); }
window.evalProposer = id => {
  const d = demandeEval(id); if (!d) return; const suit = suiveusesClasse(d.classe), L = sortAesh(equipe().filter(a => !absente(a) && a.email));
  modal(`<h2>Proposer aux AESH</h2><p class="small muted" style="margin-top:0">${esc(libDemande(d))} (${esc(d.type)})${d.notifie ? ' · <b>élève notifié</b>' : ''}</p>
    <label style="display:block;margin:6px 0"><input type="radio" name="mode" value="choix" ${Object.keys(suit).length ? 'checked' : ''}> Seulement les AESH cochées (celles qui suivent la classe sont pré-cochées)</label>
    <div style="max-height:200px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin:4px 0 8px">${L.map(a => `<label style="display:flex;gap:8px;align-items:center;padding:2px 0"><input type="checkbox" name="a_${a.id}" ${suit[a.id] ? 'checked' : ''}> ${esc(a.nom)} ${suit[a.id] ? '<span class="pill ok">suit la classe</span>' : ''}</label>`).join('')}</div>
    <label style="display:block;margin:6px 0"><input type="radio" name="mode" value="tous" ${Object.keys(suit).length ? '' : 'checked'}> Toute l'équipe</label>
    <label style="display:block;margin:10px 0 0"><input type="checkbox" name="mail" checked> Les prévenir par mail — tu reçois une copie</label>`, f => {
    const ids = f.mode === 'choix' ? L.filter(a => f['a_' + a.id]).map(a => a.id) : [];
    if (f.mode === 'choix' && !ids.length) { alert('Coche au moins une AESH, ou choisis « Toute l\'équipe ».'); return false; }
    actionEval('/api/admin/demandes/decider', { id, decision: 'proposer', aeshIds: ids, prevenir: !!f.mail });
  });
};
window.evalElargir = async id => { if (!(await demander('Élargir cette demande à toute l\'équipe ?', { ok: 'Élargir' }))) return; const prevenir = await demander('Prévenir par mail les autres AESH ?', { ok: 'Oui, prévenir', annuler: 'Non' }); actionEval('/api/admin/demandes/decider', { id, decision: 'elargir', prevenir }); };
window.evalValider = async (id, aid) => { const a = aesh(aid); if (await demander(`Valider ${a ? a.nom : 'cette AESH'} ? Elle et l'enseignant.e recevront un mail de validation (tu reçois une copie).`, { ok: 'Valider' })) actionEval('/api/admin/demandes/decider', { id, decision: 'accepter', aeshId: aid }); };
window.evalRefuser = async id => { const m = await saisir('Motif du refus (envoyé à l\'enseignant.e) :', '', { ok: 'Refuser la demande' }); if (m !== null) actionEval('/api/admin/demandes/decider', { id, decision: 'refuser', message: m }); };
window.evalAnnuler = async id => { if (await demander('Annuler cette demande ?', { ok: 'Annuler la demande', annuler: 'Garder', danger: true })) actionEval('/api/admin/demandes/annuler', { id }); };
// Modifier ou supprimer une demande (aussi celles reçues en ligne) — demandé par Hanan le 13/11
const TYPES_EVAL = ['Devoir surveillé', 'Évaluation', 'Examen blanc', 'Sortie', 'Autre'];
const evalQui = d => d.statut === 'acceptee' && d.aeshId && !d.desiste ? 'l\'AESH validée et l\'enseignant.e' : 'l\'enseignant.e';
window.evalModifier = id => {
  const d = demandeEval(id); if (!d) return; const types = TYPES_EVAL.includes(d.type) ? TYPES_EVAL : TYPES_EVAL.concat(d.type ? [d.type] : []);
  modal(`<h2>Modifier la demande</h2><p class="small muted" style="margin-top:0">Corrige ce qui est faux, puis Enregistrer. ${d.statut === 'proposee' || d.statut === 'acceptee' ? 'Les AESH voient tout de suite la demande corrigée dans leur lien.' : ''}</p>
    <div class="form-grid">
      <label class="f">Pour quoi ?<select name="type">${types.map(t => `<option ${t === d.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <label class="f">Date<input type="date" name="date" value="${esc(d.date)}" required></label>
      <label class="f">Début<input type="time" name="debut" value="${esc(d.debut)}" step="300" required></label>
      <label class="f">Fin<input type="time" name="fin" value="${esc(d.fin)}" step="300" required></label>
      <label class="f">Classe<input name="classe" value="${esc(d.classe)}" maxlength="40"></label>
      <label class="f">Salle<input name="salle" value="${esc(d.salle)}" maxlength="40"></label>
      <label class="f">Enseignant.e<input name="profNom" value="${esc(d.profNom || d.prof || '')}" maxlength="80"></label>
      <label class="f">Son e-mail<input type="email" name="profEmail" value="${esc(d.profEmail || '')}" maxlength="120"></label>
    </div>
    <label style="display:block;margin:8px 0"><input type="checkbox" name="notifie" ${d.notifie ? 'checked' : ''}> Pour un élève notifié (qui a une AESH)</label>
    <label class="f wide">Commentaire<textarea name="commentaire" rows="2" maxlength="500" style="width:100%">${esc(d.commentaire || '')}</textarea></label>
    ${d.statut === 'nouvelle' ? '' : `<label style="display:block;margin:10px 0 0"><input type="checkbox" name="mail"> Prévenir ${evalQui(d)} par mail du changement</label>`}`, f => {
    if (!f.date || !f.debut || !f.fin) { alert('La date, le début et la fin sont obligatoires.'); return false; }
    if (f.fin <= f.debut) { alert('L\'heure de fin doit être après l\'heure de début.'); return false; }
    const champs = { type: f.type, date: f.date, debut: f.debut, fin: f.fin, classe: f.classe || '', salle: f.salle || '', profNom: f.profNom || '', profEmail: f.profEmail || '', notifie: !!f.notifie, commentaire: f.commentaire || '' };
    if (serveurOK()) actionEval('/api/admin/demandes/modifier', { id, champs, prevenir: !!f.mail, aeshAussi: d.statut === 'acceptee' && !d.desiste });
    else { Object.assign(d, champs); commit('aesh', 'Demande d\'accompagnement modifiée'); }
  }, () => setTimeout(() => evalSupprimer(id), 0));
};
window.evalSupprimer = async id => {
  const d = demandeEval(id); if (!d) return;
  if (!(await demander(`Supprimer définitivement cette demande ?\n\n${libDemande(d)}${d.profNom ? ' · ' + d.profNom : ''}\n\nElle disparaît du cockpit et des liens des AESH. On ne peut pas revenir en arrière.`, { ok: 'Supprimer', danger: true }))) return;
  const prevenir = (d.statut === 'proposee' || d.statut === 'acceptee') && d.date >= aujourdhui() && await demander(`Prévenir ${evalQui(d)} par mail que l'accompagnement est annulé ?`, { ok: 'Oui, ouvrir un mail prêt à envoyer', annuler: 'Non, supprimer sans mail' });
  S.evalsVues = (S.evalsVues || []).filter(x => x !== id);
  if (serveurOK()) actionEval('/api/admin/demandes/supprimer', { id, prevenir, aeshAussi: d.statut === 'acceptee' && !d.desiste });
  else { S.evals.demandes = (S.evals.demandes || []).filter(x => x.id !== id); commit('aesh', 'Demande d\'accompagnement supprimée'); }
};
window.evalInfos = id => {
  const d = demandeEval(id); if (!d) return;
  // Élève notifié : nom, prénom et récapitulatif d'accompagnement repris de la fiche élève (élèves de la classe qui ont une AESH affectée) ; modifiable avant envoi
  const typeAcc = e => { const A = affOf(e).filter(x => x.heures > 0); return (e.type === 'Individuel' ? 'accompagnement individuel' : 'accompagnement mutualisé') + (e.heures ? ' · ' + hf(e.heures) + ' notifiées' : '') + (A.length ? ' · AESH habituelle' + (A.length > 1 ? 's' : '') + ' : ' + A.map(x => (aesh(x.aeshId) || {}).nom || '?').join(', ') : ''); };
  const aidesExamen = e => { const base = apercuEleve(e).aides, ex = ((e.profil && e.profil.aides) || []).map(a => String(a.nom || '').trim()).filter(n => n === 'Aménagements aux examens' || n === 'Évaluations aménagées'); return [...new Set([...base, ...ex])]; };
  // synthèse tirée de la fiche, du MOPPS enregistré (aide humaine, activités) et des aménagements PPS retenus pour le niveau de l'élève
  const syntheseMopps = e => { const m = e.mopps, out = []; if (!m) return out;
    if (m.aeshType) out.push(`aide humaine ${m.aeshType}${m.aeshHeures ? ' · ' + m.aeshHeures + ' h' : ''}`);
    const labels = []; (window.MOPPS_AESH_ACTIVITES || []).forEach(g => g.items.forEach(([i, l]) => { if ((m.aeshActivites || []).includes(i)) labels.push(l); })); if (labels.length) out.push('l\'AESH aide à : ' + labels.slice(0, 6).join(' ; '));
    const pps = ppsSummary(e, e.niveau).flatMap(x => x.items).slice(0, 8); if (pps.length) out.push('aménagements retenus : ' + pps.join(' ; '));
    return out; };
  // élèves notifiés de la classe ; s'il y en a plusieurs, on retient d'abord ceux que l'AESH validée suit déjà (le plus probable), sinon tous (à toi de garder le bon)
  const tous = elevesClasse(d.classe).filter(e => affOf(e).some(x => x.heures > 0)), suivis = tous.filter(e => affOf(e).some(x => x.aeshId === d.aeshId && x.heures > 0)), notifies = suivis.length ? suivis : tous;
  const prefill = notifies.map(e => `Élève : ${e.prenom} ${e.nom}${libDisp(e) ? ' (' + libDisp(e) + ')' : ''} — classe ${e.classe}\nAccompagnement : ${typeAcc(e)}\nAides à mettre en place : ${aidesExamen(e).length ? aidesExamen(e).join(' ; ') : 'aucune consigne particulière enregistrée dans la fiche'}${syntheseMopps(e).length ? '\nSelon le MOPPS : ' + syntheseMopps(e).join(' — ') : ''}`).join('\n\n');
  const aide = notifies.length ? `Texte prérempli d'après la fiche${notifies.length > 1 ? ' des ' + notifies.length + ' élèves notifiés de la classe ' + esc(d.classe) + ' : supprime ceux qui ne sont pas concernés' : ' de l\'élève notifié de la classe ' + esc(d.classe)}. Relis, corrige si besoin, puis clique sur Enregistrer : l'AESH est prévenue.` : `Aucun élève notifié trouvé dans la classe « ${esc(d.classe)} » : saisis le texte.`;
  modal(`<h2>Communiquer l'élève et les aides</h2><p class="small muted" style="margin-top:0">${esc(libDemande(d))}. Ce texte n'est visible que par l'AESH validée (dans l'appli) ; elle est prévenue par mail. Effacé le lendemain.</p><p class="small" style="margin:0 0 6px"><b>${aide}</b></p><label class="f wide">Élève(s) et aides à mettre en place<textarea name="note" rows="9" style="width:100%">${esc(prefill)}</textarea></label>`, f => { actionEval('/api/admin/demandes/liberer', { id, note: f.note || '', oui: true }); });
};
const pageUrgences = () => pageEvals('urg');
function assurerStyleUrg() {
  assurerStyleRV(); if (document.getElementById('style-urg')) return; const st = document.createElement('style'); st.id = 'style-urg';
  st.textContent = `.urg-zone{display:flex;align-items:center;gap:24px;flex-wrap:wrap;background:#FFF5F4;border:1px solid #F3C9C4;border-radius:16px;padding:18px 22px;margin-bottom:16px}
.urg-btn{flex:none;width:150px;height:150px;border-radius:50%;border:0;padding:12px;cursor:pointer;background:repeating-linear-gradient(45deg,#1F2937 0 10px,#F5C518 10px 20px);box-shadow:0 6px 16px rgba(120,20,10,.25)}
.urg-dome{display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;border-radius:50%;color:#fff;background:radial-gradient(circle at 35% 30%,#FF6B5B,#D7261E 55%,#9E1510);box-shadow:inset 0 -8px 0 rgba(0,0,0,.25),0 4px 0 #6E0E0A;transition:transform .08s,box-shadow .08s}
.urg-dome span{font-size:26px;line-height:1}.urg-dome b{font-size:19px;letter-spacing:.06em;margin-top:2px}.urg-dome small{font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:.1em}
.urg-btn:active .urg-dome{transform:translateY(4px);box-shadow:inset 0 -4px 0 rgba(0,0,0,.25),0 0 0 #6E0E0A}.urg-btn:hover .urg-dome{filter:brightness(1.06)}
.urg-txt{flex:1;min-width:220px;display:flex;flex-direction:column;gap:8px;font-size:13.5px;color:#5A2620}.urg-txt b{font-size:17px;color:#9E1510}`;
  document.head.appendChild(st);
}
function pageEvals(mode) {
  const URG = mode === 'urg'; // 08/12 : les urgences de la direction ont leur propre rubrique ; la page DS ne les montre plus
  setTitle(URG ? 'Urgences direction' : 'DS demande d’accompagnement', `<button class="btn primary" onclick="evalsActualiser()">Actualiser</button>`);
  if (serveurOK() && !S.evalsRafraichi) { S.evalsRafraichi = true; evalsActualiser(true); }
  (S.evals.demandes || []).filter(d => d.statut === 'nouvelle' && (URG ? estUrgence(d) : !estUrgence(d))).forEach(d => { if (!S.evalsVues.includes(d.id)) S.evalsVues.push(d.id); }); save();
  const L = (S.evals.demandes || []).filter(d => URG ? estUrgence(d) : !estUrgence(d)).sort((a, b) => (a.date + a.debut).localeCompare(b.date + b.debut)), auj = aujourdhui();
  const actives = L.filter(d => ['nouvelle', 'proposee', 'acceptee'].includes(d.statut) && d.date >= auj).sort((a, b) => (estUrgence(b) && b.statut !== 'acceptee') - (estUrgence(a) && a.statut !== 'acceptee')), autres = L.filter(d => !actives.includes(d)); // les urgences pas encore pourvues en premier
  const kpi = (v, l, k = '') => `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const n = st => actives.filter(d => d.statut === st).length;
  const carte = d => { const [lib, k] = STATUTS_EVAL[d.statut] || [d.statut, 'neutral'], suit = suiveusesClasse(d.classe), cands = d.candidats || [], pos = cands.filter(c => c.positionne);
    const eleves = elevesClasse(d.classe).filter(e => affOf(e).some(x => x.heures > 0));
    const acts = d.statut === 'nouvelle' ? `<button class="btn primary sm" onclick="evalProposer('${d.id}')">Proposer aux AESH…</button> <button class="btn sm" onclick="evalRefuser('${d.id}')">Refuser</button>`
      : d.statut === 'proposee' ? `${pos.map(c => `<button class="btn primary sm" onclick="evalValider('${d.id}','${c.id}')">Valider ${esc(c.nom)}</button>`).join(' ') || '<span class="small muted">Aucune AESH positionnée pour l\'instant.</span>'} <button class="btn sm" onclick="evalElargir('${d.id}')" ${d.visibleA ? '' : 'disabled'}>Élargir à toute l'équipe</button> <button class="btn sm" onclick="evalRefuser('${d.id}')">Refuser</button> <button class="btn sm ghost" onclick="evalAnnuler('${d.id}')">Annuler</button>`
      : d.statut === 'acceptee' && d.desiste ? `<button class="btn primary sm" onclick="evalProposer('${d.id}')">Proposer à une autre AESH…</button> <button class="btn sm ghost" onclick="evalAnnuler('${d.id}')">Annuler</button>`
      : d.statut === 'acceptee' ? `<button class="btn sm" onclick="evalInfos('${d.id}')">${d.liberee ? 'Modifier l’élève et les aides' : 'Communiquer l’élève et les aides'}</button> <button class="btn sm ghost" onclick="evalAnnuler('${d.id}')">Annuler</button>` : '';
    return `<div class="card" id="ev-${d.id}" style="margin-bottom:12px;border-left:${estUrgence(d) ? '7px solid #C0392B' : '4px solid var(--' + (d.statut === 'nouvelle' || d.desiste ? 'bad' : d.statut === 'acceptee' ? 'ok' : 'warn') + ')'}"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline"><h2 style="margin:0">${estUrgence(d) ? `<span class="pill bad">🚨 URGENT · direction</span> à partir du ${jourDe(d.date)} ${frDate(d.date)}` : `${jourDe(d.date)} ${frDate(d.date)} · ${hh(d.debut)}–${hh(d.fin)}`}</h2><span><span class="pill ${k}">${lib}</span>${d.liberee ? ' <span class="pill ok">infos élève communiquées</span>' : ''}</span></div>
      <div style="margin:4px 0"><b>${esc(d.type)}</b> · classe <b>${esc(d.classe)}</b>${d.salle ? ` · salle <b>${esc(d.salle)}</b>` : ''} · demandé par ${esc(d.profNom || d.prof)}${d.notifie ? ' · <span class="pill ok">élève notifié</span>' : ''}${d.commentaire ? ` <span class="muted">— « ${esc(d.commentaire)} »</span>` : ''}</div>
      <div class="small muted" style="margin:4px 0">${eleves.length ? 'Élèves suivis dans cette classe (visible de toi seule) : ' + eleves.map(e => `${esc(e.nom)} ${esc(e.prenom)}${libDisp(e) ? ' (' + libDisp(e) + ')' : ''} → ${affOf(e).filter(x => x.heures > 0).map(x => esc((aesh(x.aeshId) || {}).nom || '?')).join(', ')}`).join(' · ') : 'Aucun élève suivi par une AESH dans cette classe.'}</div>
      ${d.statut === 'proposee' ? `<div class="small" style="margin:4px 0">${d.visibleA ? `Proposée à ${d.visibleA.length} AESH (${d.visibleA.map(id => esc((aesh(id) || {}).nom || id)).join(', ')})` : 'Proposée à toute l\'équipe'} · ${pos.length} positionnée${pos.length > 1 ? 's' : ''}${pos.length ? ' : ' + pos.map(c => esc(c.nom) + (c.libre ? '' : ' (a cours : laisserait son élève)') + (c.suitClasse ? ' ★' : '')).join(', ') : ''}</div>` : ''}
      ${d.statut === 'acceptee' ? `<div class="small" style="margin:4px 0">AESH validée : <b>${esc((cands.find(c => c.id === d.aeshId) || aesh(d.aeshId) || {}).nom || d.aesh || '')}</b>${d.desiste ? ' <span class="pill bad">⚠ s\'est désistée</span> : propose la demande à une autre AESH (l\'enseignant.e recevra un nouveau mail de validation).' : ''}</div>` : ''}
      ${d.reponse ? `<div class="small muted">Réponse : ${esc(d.reponse)}</div>` : ''}<div class="no-print" style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">${acts} <span style="margin-left:auto;display:flex;gap:6px"><button class="btn sm" onclick="evalModifier('${d.id}')">Modifier</button> <button class="btn sm danger" onclick="evalSupprimer('${d.id}')">Supprimer</button></span></div></div>`; };
  if (URG) assurerStyleUrg();
  $('#page').innerHTML = `${URG ? `<div class="urg-zone no-print"><button class="urg-btn" onclick="window.enligneOuvrirUrgence ? enligneOuvrirUrgence() : toast('Active d\'abord l\'appli en ligne')" title="Saisir une aide urgente (par exemple reçue par téléphone)"><span class="urg-dome"><span>🚨</span><b>URGENCE</b><small>appuyer</small></span></button>
      <div class="urg-txt"><b>Aide urgente demandée par la direction</b><span>Élève blessé, difficulté passagère… La demande arrive ici avec une alerte. Le gros bouton ouvre la même page que la direction, si tu reçois la demande par téléphone.</span><span><button class="rv-b" onclick="window.enligneLienUrgence && enligneLienUrgence()">🔗 Lien pour la direction</button></span></div></div>` : ''}<div class="kpis" style="margin-bottom:14px">${kpi(n('nouvelle'), 'à traiter', n('nouvelle') ? 'bad' : 'ok')}${kpi(n('proposee'), 'proposées aux AESH', n('proposee') ? 'warn' : '')}${kpi(n('acceptee'), 'validées à venir', 'ok')}${kpi(L.length, 'demandes reçues')}</div>
    ${serveurOK() && evalsEtat.ok === false ? `<div class="card" style="margin-bottom:14px;border-left:4px solid var(--bad)"><b>L'appli en ligne ne répond pas</b> <span class="small">(${evalsEtat.le})</span><div class="small" style="margin:4px 0 8px">${esc(evalsEtat.msg)}</div><button class="btn sm" onclick="evalsActualiser()">Réessayer</button> <a class="btn sm" href="#/absences">Vérifier l'adresse et la clé</a></div>` : serveurOK() && evalsEtat.ok ? `<div class="small muted" style="margin-bottom:8px">✓ Appli en ligne reliée · actualisé à ${evalsEtat.le}</div>` : ''}
    ${serveurOK() ? '' : `<div class="card" style="margin-bottom:14px;border-left:4px solid var(--warn)"><b>Appli en ligne non reliée.</b> <span class="small muted">Les demandes des enseignant.e.s arriveront ici dès que l'adresse et la clé de l'appli en ligne sont saisies (Absences AESH → « Envoi automatique aux collègues »). En attendant tu peux charger un fichier téléchargé depuis l'appli en ligne : <label class="btn sm" style="cursor:pointer">Charger le fichier<input type="file" accept=".json" style="display:none" onchange="importerEvals(event)"></label></span></div>`}
    ${URG ? '' : `<p class="small muted" style="margin:0 0 10px">Fonctionnement : l'enseignant.e saisit sa demande dans l'appli en ligne (accusé de réception par mail, tu reçois la demande ici et par mail). Tu la <b>proposes</b> à toute l'équipe ou à certaines AESH (celles qui suivent la classe sont pré-cochées) ; elles se positionnent ; tu <b>valides</b> : mail à l'AESH et à l'enseignant.e, copie pour toi ; puis tu <b>communiques l'élève et les aides</b>. Les boutons <b>Modifier</b> et <b>Supprimer</b> corrigent ou effacent une demande (aussi dans l'appli en ligne). Mise à jour automatique toutes les 2 minutes.</p>`}
    ${actives.map(carte).join('') || `<div class="empty">${URG ? 'Aucune urgence en cours.' : 'Aucune demande en cours.'}</div>`}
    ${autres.length ? `<div class="card" style="margin-top:14px"><h2>Terminées, refusées ou passées <span class="pill neutral">${autres.length}</span></h2><table class="t compact"><tbody>${autres.slice(-15).reverse().map(d => `<tr><td class="small">${frDate(d.date)} ${hh(d.debut)}</td><td class="small">${esc(d.classe)} · ${esc(d.salle)}</td><td class="small">${esc(d.profNom || d.prof)}</td><td class="small">${esc((STATUTS_EVAL[d.statut] || [d.statut])[0])}${d.aesh ? ' · ' + esc(d.aesh) : ''}</td><td class="small no-print" style="white-space:nowrap;text-align:right"><button class="btn sm" onclick="evalModifier('${d.id}')">Modifier</button> <button class="btn sm danger" onclick="evalSupprimer('${d.id}')">Supprimer</button></td></tr>`).join('')}</tbody></table></div>` : ''}`;
}
// 08/12 (Hanan) : plus de longue page qui défile. Des tuiles chiffrées ; chacune ouvre sa page (flèche ← pour revenir).
// #/absences → tuiles · /liste → les AESH absentes · /a/<id> → ses créneaux · /acouvrir → tous les créneaux à couvrir · /compteurs · /reglages ; les personnes qui remplacent : #/relais (page commune avec le Renfort)
const rvTuile = (v, l, k, href) => `<a class="kpi rv-t ${k}" href="${href}"><div class="v">${v}</div><div class="l">${l}</div><span class="rv-fl">›</span></a>`;
function pageAbsences() {
  if (S.prisesVues === null) { S.prisesVues = (S.prisesOcc || []).map(p => p.occId); save(); } majCompteurAbsences(); // les nouveautés restent signalées dans la bannière du haut jusqu'au clic sur « Vu »
  const [, , sous = '', arg = ''] = (location.hash || '').split('/');
  setTitle('Absences AESH', `<button class="btn primary" onclick="declarerAbsence()">+ Déclarer une absence</button>`);
  const ouvertes = (S.absences || []).filter(x => x.ouvert && !sortieAesh(aesh(x.aeshId))), st = statsAbsences();
  const toutes = ouvertes.flatMap(ab => creneauxACouvrir(ab.aeshId)), pris = toutes.filter(c => c.remplacantId || prisesEnLigne(c).length).length;
  const heuresACouvrir = toutes.filter(c => !c.remplacantId).reduce((t, c) => t + poidsCreneau(c.debut, c.fin) * c._dates.length, 0);
  assurerStyleRV();
  const ligneAbs = (cr, a, ab, avecQui) => { const e = eleve(cr.eleveId), cand = candidatsRemplacement(cr), PL = prisesEnLigne(cr), mat = sansNomEleve(cr.matiere);
      const enLigne = PL.map(p => `<div class="rv-ligne"><span class="rv-p ok" title="${p.parCoordination ? 'Attribué par la coordination' : 'Pris dans l\'appli en ligne'} le ${frDate(p.priseLe.slice(0, 10))} à ${p.priseLe.slice(11)}">✓ ${esc(((aesh(p.remplacantId) || {}).nom || '?').split(' ')[0])} · ${dateCourte(p.date)}</span><span class="rv-bt no-print"><button class="rv-b" title="Mettre quelqu'un d'autre" onclick="changerPriseOcc('${esc(p.occId)}')">Changer</button><button class="rv-b x" title="La collègue ne vient pas : libérer le créneau" onclick="retirerPriseOcc('${esc(p.occId)}')">Retirer</button></span></div>`).join('');
      const toutPris = datesAVenir(cr).every(dt => PL.some(p => p.date === dt)) && PL.length;
      const etat = cr.remplacantId ? `<div class="rv-ligne"><span class="rv-p ok" title="${cr.remplacantDepuis ? 'depuis le ' + frDate(cr.remplacantDepuis.slice(0, 10)) + ' à ' + cr.remplacantDepuis.slice(11) : ''}">✓ remplacé</span></div>` : (toutPris ? '' : `<div class="rv-ligne"><span class="rv-p ${PL.length ? 'warn' : 'bad'}">${PL.length ? 'autres dates à couvrir' : 'à couvrir'}</span></div>`);
      return `<div class="rv-row" id="cr-${cr.id}">${rvQuand(cr._dates.length ? cr._dates : [aujourdhui()], cr.debut, cr.fin)}${avecQui ? `<a class="rv-cours" href="#/absences/a/${a.id}" style="color:inherit;text-decoration:none"><b>${esc(a.nom.split(' ')[0])}</b><span>${esc(ab.motif || 'absente')}</span></a>` : ''}<div class="rv-cours"><b>${classeHtml(e)}</b>${mat ? `<span>${esc(mat)}</span>` : ''}</div><div class="rv-cours"><a href="#/eleves/${e.id}" style="color:inherit;text-decoration:none"><b>${esc(e.nom)}</b><span>${esc(e.prenom)}</span></a></div>
        <div class="rv-sel-c no-print"><select class="rv-sel${cr.remplacantId || toutPris ? '' : ' vide'}" onchange="assignerRemplacant('${cr.id}',this.value)"><option value="">Choisir…</option>${cand.map(c => `<option value="${c.id}" ${cr.remplacantId === c.id ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></div><div class="rv-etat">${enLigne}${etat}</div></div>`; };
  const carteAbs = ab => { const a = aesh(ab.aeshId); if (!a) return ''; const L = creneauxACouvrir(ab.aeshId), per = `${ab.debut ? 'du ' + frDate(ab.debut) : ''}${ab.fin ? ' au ' + frDate(ab.fin) : ' · fin à préciser'}`;
    const rows = L.map(cr => ligneAbs(cr, a, ab)).join('');
    const nbPris = L.filter(c => c.remplacantId || prisesEnLigne(c).length).length, pc = L.length ? Math.round(100 * nbPris / L.length) : 0;
    return `<div class="rv-card abs" id="abs-${a.id}" style="--rv-cols:165px minmax(90px,.8fr) minmax(90px,.8fr) minmax(170px,1fr) minmax(250px,1.5fr)"><div class="rv-head"><div class="rv-ico" style="background:${couleurAesh(a)}">${rvInitiales(a.nom)}</div><div class="rv-titre"><h2><a href="#/aesh/${a.id}" title="Voir son emploi du temps">${esc(a.nom)}</a></h2><div class="rv-chips"><span class="rv-chip fort">${esc(ab.motif || a.statut)}</span><span class="rv-chip">📅 ${per}</span><span class="rv-chip">${nbPris}/${L.length} pris</span></div></div>
      <div class="rv-acts no-print"><button class="rv-b go" onclick="prevenirEquipe('${a.id}')">✉ Prévenir</button><button class="rv-b" onclick="finAbsence('${a.id}')">Fin d'absence</button></div></div>
      <div class="rv-barre"><i style="width:${pc}%"></i></div>
      ${L.length ? `<div class="rv-cols"><span>Quand</span><span>Classe</span><span>Élève</span><span class="no-print">Remplaçante</span><span>État</span></div>${rows}` : '<div class="rv-vide">Aucun créneau touché sur la période (vacances, pas de cours ou EDT non saisi).</div>'}</div>`; };
  const lignes = equipe().map(a => ({ a, s: st[a.id] || { nbAbs: 0, jours: 0, remplCr: 0, remplH: 0, extra: 0 } }));
  const maxRem = Math.max(0, ...lignes.map(x => x.s.remplH)), maxAbs = Math.max(0, ...lignes.map(x => x.s.jours));
  const compteurs = sortAesh(equipe()).map(a => { const s2 = st[a.id] || { nbAbs: 0, jours: 0, remplCr: 0, remplH: 0, extra: 0 }, hs = compteurHS(a);
    return `<tr><td><a href="#/aesh/${a.id}" style="color:inherit;text-decoration:none"><span class="dot" style="background:${couleurAesh(a)}"></span> ${esc(a.nom)}</a></td><td class="num">${s2.nbAbs}</td><td class="num">${s2.jours ? s2.jours + ' j' : '—'}${maxAbs && s2.jours === maxAbs ? ' <span class="pill bad" title="Le plus d’absences">+ absences</span>' : ''}</td><td class="num">${s2.remplCr || '—'}</td><td class="num">${s2.remplH ? hf(s2.remplH) : '—'}${maxRem && s2.remplH === maxRem ? ' <span class="pill ok" title="Remplace le plus">+ remplace</span>' : ''}</td><td class="num">${s2.extra ? hf(s2.extra) : '—'}</td><td class="num"><b>${hs.solde ? hf(hs.solde) : '—'}</b></td></tr>`; }).join('');
  const histo = (S.absences || []).filter(x => !x.ouvert).slice().sort((p, q) => (q.debut || '').localeCompare(p.debut || '')).map(ab => { const a = aesh(ab.aeshId); return `<tr><td>${esc(a ? a.nom : '?')}</td><td>${esc(ab.motif || '')}</td><td>${ab.debut ? frDate(ab.debut) : '—'} → ${ab.fin ? frDate(ab.fin) : '—'}</td><td class="no-print" style="text-align:right"><button class="btn sm" onclick="modifierAbsence('${ab.id}')">Modifier</button></td></tr>`; }).join('');
  const auj = aujourdhui(), nbQui = new Set([...(S.prisesOcc || []).filter(p => !estRenfort(p) && p.date >= auj).map(p => p.remplacantId), ...toutes.filter(c => c.remplacantId).map(c => c.remplacantId)]).size;
  if (sous === 'a') { const ab = ouvertes.find(x => x.aeshId === arg), a = aesh(arg); setTitle('Absence · ' + (a ? a.nom : '?'), `<button class="btn primary" onclick="declarerAbsence()">+ Déclarer une absence</button>`); $('#page').innerHTML = ab ? carteAbs(ab) : '<div class="empty">Cette absence est terminée. <a href="#/absences">Retour aux absences</a></div>'; return; }
  if (sous === 'liste') { setTitle('Absences en cours', `<button class="btn primary" onclick="declarerAbsence()">+ Déclarer une absence</button>`);
    $('#page').innerHTML = ouvertes.map(ab => { const a = aesh(ab.aeshId); if (!a) return ''; const Lc = creneauxACouvrir(ab.aeshId), n = Lc.filter(c => c.remplacantId || prisesEnLigne(c).length).length, pc = Lc.length ? Math.round(100 * n / Lc.length) : 0;
      return `<a class="rv-card abs rv-lien" href="#/absences/a/${a.id}"><div class="rv-head"><div class="rv-ico" style="background:${couleurAesh(a)}">${rvInitiales(a.nom)}</div><div class="rv-titre"><h2>${esc(a.nom)}</h2><div class="rv-chips"><span class="rv-chip fort">${esc(ab.motif || a.statut)}</span><span class="rv-chip">📅 ${ab.debut ? 'du ' + frDate(ab.debut) : ''}${ab.fin ? ' au ' + frDate(ab.fin) : ''}</span><span class="rv-chip ${n < Lc.length ? 'rouge' : ''}">${n}/${Lc.length} pris</span></div></div><span class="rv-fl">›</span></div><div class="rv-barre"><i style="width:${pc}%"></i></div></a>`; }).join('') || '<div class="empty">Aucune absence en cours.</div>'; return; }
  if (sous === 'acouvrir') { setTitle('Créneaux à couvrir');
    const R = ouvertes.flatMap(ab => { const a = aesh(ab.aeshId); return a ? creneauxACouvrir(ab.aeshId).filter(cr => !cr.remplacantId && !(datesAVenir(cr).every(dt => prisesEnLigne(cr).some(p => p.date === dt)) && prisesEnLigne(cr).length) && datesAVenir(cr).length).map(cr => ({ cr, a, ab })) : []; }).sort((x, y) => (datesAVenir(x.cr)[0] + x.cr.debut).localeCompare(datesAVenir(y.cr)[0] + y.cr.debut));
    $('#page').innerHTML = R.length ? `<div class="rv-card abs" style="--rv-cols:165px minmax(80px,.6fr) minmax(90px,.8fr) minmax(90px,.8fr) minmax(170px,1fr) minmax(220px,1.3fr)"><div class="rv-cols"><span>Quand</span><span>Absente</span><span>Classe</span><span>Élève</span><span class="no-print">Remplaçante</span><span>État</span></div>${R.map(o => ligneAbs(o.cr, o.a, o.ab, true)).join('')}</div>` : '<div class="empty">Tout est couvert 🎉</div>'; return; }
  if (sous === 'compteurs') { setTitle('Compteurs de l\'équipe'); $('#page').innerHTML = `
    <div class="card" style="margin-top:14px"><h2>Compteurs de l'équipe <span class="small muted">absences, remplacements et heures supplémentaires</span></h2>
      <table class="t compact"><thead><tr><th>AESH</th><th class="num">Absences</th><th class="num">Jours d'absence</th><th class="num">Créneaux remplacés</th><th class="num">Heures de remplacement</th><th class="num">Dont en plus de la quotité</th><th class="num">Heures sup. à récupérer</th></tr></thead><tbody>${compteurs}</tbody></table>
      <div style="margin-top:8px">${rvAide('Comment lire', ['Les heures de remplacement comptent chaque semaine scolaire écoulée depuis la prise du créneau (vacances, jours fériés, Q1 / Q2 respectés).', "Les heures au-delà de la quotité vont dans le compteur d'heures sup. de la fiche AESH, à récupérer plus tard."])}</div></div>
    ${histo ? `<div class="card" style="margin-top:14px"><h2>Absences terminées</h2><table class="t compact"><thead><tr><th>AESH</th><th>Motif</th><th>Période</th><th class="no-print"></th></tr></thead><tbody>${histo}</tbody></table></div>` : ''}
    ${(S.prisesOcc || []).filter(p => !estRenfort(p)).length ? `<div class="card" style="margin-top:14px"><h2>Créneaux pris dans l'appli en ligne</h2><table class="t compact"><thead><tr><th>Date</th><th>Horaire</th><th>Absence de</th><th>Pris par</th><th>Pris le</th><th class="no-print"></th></tr></thead><tbody>${S.prisesOcc.filter(p => !estRenfort(p)).sort((x, y) => (y.date + y.debut).localeCompare(x.date + x.debut)).map(p => { const ab = aesh(p.absentId), r = aesh(p.remplacantId); return `<tr><td>${frDate(p.date)}</td><td>${hh(p.debut)}–${hh(p.fin)}</td><td>${esc(ab ? ab.nom : '?')}</td><td>${esc(r ? r.nom : '?')}${p.parCoordination ? ' <span class="pill warn">coordination</span>' : ''}</td><td class="small muted">${frDate(p.priseLe.slice(0, 10))} ${p.priseLe.slice(11)}</td><td class="no-print" style="text-align:right"><button class="btn sm" onclick="changerPriseOcc('${esc(p.occId)}')">Changer</button> <button class="btn sm" onclick="retirerPriseOcc('${esc(p.occId)}')">Retirer</button></td></tr>`; }).join('')}</tbody></table></div>` : ''}`; return; }
  if (sous === 'reglages') { setTitle('Appli en ligne et envoi aux collègues'); $('#page').innerHTML = `
    ${S.serveur && S.serveur.url === 'https://enligne.coordo' ? `<div class="card no-print" style="margin-top:14px"><h2>Prévenir les collègues d'une absence <span class="pill ok">relié à l'appli en ligne</span></h2><details class="rv-aide"><summary>ⓘ Comment ça marche</summary><p class="small muted" style="margin:0 0 8px"><b>Rien à régler ici.</b> Quand tu déclares une absence, Cockpit met aussitôt les créneaux à prendre dans l'appli en ligne : chaque collègue les voit dans son lien personnel. La première fois pour chaque absence, Cockpit ouvre aussi un mail déjà rédigé (collègues en copie cachée) : il ne part que quand tu cliques sur <b>Envoyer</b> dans ta messagerie. Les créneaux pris par les collègues reviennent ici tout seuls, toutes les 2 minutes. Le bouton « Prévenir l'équipe » d'une absence ouvre le même genre de mail, avec la liste détaillée des créneaux.</p></details><button class="btn sm" onclick="publierAuto(true)">Renvoyer les créneaux à l'appli maintenant</button></div>` : `
    <div class="card no-print" style="margin-top:14px"><h2>Envoi automatique aux collègues <span class="pill ${S.serveur && S.serveur.url && S.serveur.cle ? 'ok' : 'neutral'}">${S.serveur && S.serveur.url && S.serveur.cle ? 'activé' : 'non configuré'}</span></h2><p class="small muted" style="margin:0 0 8px">Quand tu déclares une absence ici, Cockpit envoie les créneaux à l'appli en ligne, qui prévient <b>automatiquement par mail</b> les collègues pouvant en prendre un (une seule fois par absence) ; elles se positionnent ensuite dans l'appli. Il faut l'adresse de l'appli en ligne et la clé qui t'a été donnée à son installation (elle reste sur ce Mac).</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input id="srv-url" type="text" placeholder="Adresse de l'appli en ligne (https://…)" value="${esc((S.serveur || {}).url || '')}" style="flex:2;min-width:240px"><input id="srv-cle" type="password" placeholder="Clé" value="${esc((S.serveur || {}).cle || '')}" style="flex:1;min-width:140px"><button class="btn" onclick="serveurEnregistrer()">Enregistrer et vérifier</button><button class="btn" onclick="serveurEnregistrer().then(ok => ok && publierAuto(true))">Tester l'envoi</button></div><div id="srv-etat" class="small muted" style="margin-top:6px">${S.serveur && S.serveur.url ? 'Adresse enregistrée : ' + esc(S.serveur.url) : ''}</div></div>
    <div class="card no-print" style="margin-top:14px"><h2>Appli en ligne pour l'équipe</h2><p class="small muted" style="margin:0 0 8px">Les AESH se positionnent sur leur téléphone (appli en ligne, dossier « remplacements-en-ligne »). <b>1.</b> Publier : par défaut le fichier ne contient que <b>la classe, l'horaire et la matière</b> (aucune donnée d'élève ne quitte ton poste ; tu transmets les consignes toi-même). Si tu coches la case ci-dessous, le prénom et les consignes pratiques sont aussi envoyés au serveur, jamais montrés dans la liste, et le prénom n'est communiqué que si tu le décides (effacés le lendemain du cours). <b>2.</b> Récupérer les prises : fichier téléchargé dans la rubrique « Coordination » de l'appli en ligne. Pour l'équipe, un créneau dont l'heure de début est passée ne peut plus être pris ni annulé ; toi seule peux encore le modifier dans l'onglet Coordination (inscrit au journal). En attendant, « Prévenir l'équipe » reste possible.</p><label class="small" style="display:block;margin:0 0 8px"><input type="checkbox" ${S.pubApercu ? 'checked' : ''} onchange="pubApercu(this.checked)"> Inclure aussi le prénom et les consignes pratiques (sinon aucune donnée d'élève n'est publiée)</label><button class="btn" onclick="exporterACouvrir()">Publier vers l'appli en ligne (fichier)</button> <label class="btn" style="cursor:pointer">Récupérer les prises<input type="file" accept=".json" style="display:none" onchange="importerPrises(event)"></label></div>`}`; return; }
  $('#page').innerHTML = `<div class="rv-tuiles">${rvTuile(ouvertes.length, 'absence' + (ouvertes.length > 1 ? 's' : '') + ' en cours', ouvertes.length ? 'warn' : 'ok', '#/absences/liste')}${rvTuile(toutes.length - pris, 'créneaux à couvrir', toutes.length - pris ? 'bad' : 'ok', '#/absences/acouvrir')}${rvTuile(nbQui, 'collègue' + (nbQui > 1 ? 's' : '') + ' qui remplace' + (nbQui > 1 ? 'nt' : ''), 'ok', '#/relais')}${rvTuile(hf(heuresACouvrir), 'heures à couvrir', 'info', '#/absences/acouvrir')}</div>
    <div class="rv-tuiles petites">${rvTuile('📊', 'Compteurs de l\'équipe', '', '#/absences/compteurs')}${rvTuile('⚙', 'Appli en ligne', '', '#/absences/reglages')}</div>`;
}
function carteAbsencesAesh(a) {
  const s2 = statsAbsences()[a.id] || { nbAbs: 0, jours: 0, remplCr: 0, remplH: 0, extra: 0 }, hist = (S.absences || []).filter(x => x.aeshId === a.id).slice().sort((p, q) => (q.debut || '').localeCompare(p.debut || ''));
  const kp = (v, l, k = '') => `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  return `<div class="card" style="margin-top:14px"><h2>Absences et remplacements <a class="small" href="#/relais/${a.id}" style="font-weight:400">ses remplacements et renforts →</a></h2>
    <div class="kpis" style="grid-template-columns:repeat(4,1fr)">${kp(s2.nbAbs, 'absence' + (s2.nbAbs > 1 ? 's' : ''))}${kp(s2.jours ? s2.jours + ' j' : '0 j', "jours d'absence")}${kp(hf(s2.remplH), 'heures de remplacement faites', s2.remplH ? 'ok' : '')}${kp(hf(s2.extra), 'dont en plus de la quotité', s2.extra ? 'warn' : '')}</div>
    ${hist.length ? `<table class="t compact" style="margin-top:8px"><thead><tr><th>Motif</th><th>Période</th><th>État</th></tr></thead><tbody>${hist.map(ab => `<tr><td>${esc(ab.motif || '')}</td><td>${ab.debut ? frDate(ab.debut) : '—'} → ${ab.fin ? frDate(ab.fin) : '—'}</td><td>${ab.ouvert ? '<span class="pill warn">en cours</span>' : '<span class="pill neutral">terminée</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="small muted" style="margin-top:6px">Aucune absence enregistrée.</div>'}</div>`;
}

/* ====================== Présentation Absences / Renfort (08/12, demande de Hanan : sobre, coloré, boutons alignés) ====================== */
const RV_JOURS = ['#8E9AAF', '#2F6FB3', '#7B4FC0', '#1E9A8A', '#D9822B', '#C2477D', '#8E9AAF']; // dim, lun, mar, mer, jeu, ven, sam
function assurerStyleRV() {
  if (document.getElementById('style-rv')) return;
  const st = document.createElement('style'); st.id = 'style-rv';
  st.textContent = `
.rv-k .kpi{border-left-width:0;border-top:4px solid var(--primary)}.rv-k .kpi.ok{border-top-color:var(--ok);background:var(--ok-soft)}.rv-k .kpi.warn{border-top-color:var(--warn);background:var(--warn-soft)}.rv-k .kpi.bad{border-top-color:var(--bad);background:var(--bad-soft)}
.rv-k .kpi.ok .v{color:var(--ok)}.rv-k .kpi.warn .v{color:#9A6208}.rv-k .kpi.bad .v{color:var(--bad)}.rv-k .kpi.info{border-top-color:#2F6FB3;background:#E7F0FA}.rv-k .kpi.info .v{color:#2F6FB3}
.rv-card{background:#fff;border:1px solid var(--line);border-radius:14px;margin-bottom:16px;overflow:hidden;box-shadow:0 1px 3px rgba(20,40,60,.05)}
.rv-card.abs{--rv:#2E8B57;--rv-soft:#E3F3E9}.rv-card.rf{--rv:#EE7A1E;--rv-soft:#FDEBDC}
.rv-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 16px;background:var(--rv-soft)}
.rv-ico{width:40px;height:40px;border-radius:50%;background:var(--rv);color:#fff;display:grid;place-items:center;font-weight:700;font-size:15px;flex:none}.rv-ico svg{width:22px;height:22px}
.rv-titre{flex:1;min-width:220px}.rv-titre h2{margin:0;font-size:18px;line-height:1.2}.rv-titre h2 a{color:inherit;text-decoration:none}
.rv-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:5px}
.rv-chip{font-size:12px;padding:2px 9px;border-radius:999px;background:#fff;border:1px solid rgba(0,0,0,.08);color:#3A4656;white-space:nowrap}.rv-chip.fort{background:var(--rv);color:#fff;border-color:transparent;font-weight:600}.rv-chip.rouge{background:var(--bad);color:#fff;border-color:transparent}
.rv-acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.rv-barre{height:5px;background:#E9EDF2}.rv-barre i{display:block;height:100%;background:var(--ok);border-radius:0 3px 3px 0}
.rv-note{padding:8px 16px;font-size:13px;color:#3A4656;border-bottom:1px solid #EEF1F4}
.rv-cols,.rv-row{display:grid;grid-template-columns:var(--rv-cols);gap:14px;align-items:center;padding:9px 16px}
.rv-cols{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600;padding-top:10px;padding-bottom:6px}
.rv-row{border-top:1px solid #EEF1F4}.rv-row:hover{background:#FAFBFD}.rv-row.passe{opacity:.5}
.rv-quand{display:flex;flex-direction:column;gap:3px;align-items:flex-start}
.rv-j{display:inline-block;padding:2px 9px;border-radius:7px;font-weight:700;font-size:12.5px;color:#fff;background:var(--c)}
.rv-q2{display:flex;align-items:center;gap:10px}.rv-q2 .rv-hs{display:flex;flex-direction:column;gap:1px}
.rv-cal{display:inline-flex;flex-direction:column;align-items:center;width:44px;flex:none;border:1px solid #DCE2E9;border-radius:7px;overflow:hidden;background:#fff;cursor:default;user-select:none}
.rv-cal .cj{width:100%;text-align:center;background:var(--c);color:#fff;font-size:9.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:1px 0}
.rv-cal .cd{font-size:18px;font-weight:700;line-height:1.15;color:#1F2937}.rv-cal .cm{font-size:9px;color:var(--muted);text-transform:uppercase;padding-bottom:2px}
.rv-x{border:0;background:none;color:#A0AAB6;font-size:17px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:6px}.rv-x:hover{background:var(--bad-soft);color:var(--bad)}
.rv-row.retire{opacity:.45}.rv-row.retire .rv-cours b{text-decoration:line-through}
.rv-mat{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}.rv-mat button{border:1px dashed #B8C2CE;background:#fff;border-radius:999px;padding:3px 10px;font-size:12.5px;cursor:pointer;font-family:inherit;color:#334155}.rv-mat button.off{border-style:solid;background:var(--bad-soft);color:var(--bad);border-color:transparent;text-decoration:line-through}
.rv-h{font-size:13px;color:#4A5568;font-variant-numeric:tabular-nums;white-space:nowrap}.rv-plus{font-size:11.5px;color:var(--muted)}
.rv-cours b{display:block;font-size:14px;font-weight:600}.rv-cours span{font-size:12px;color:var(--muted)}
.rv-who{display:flex;gap:4px;flex-wrap:wrap}
.rv-p{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;padding:3px 10px;border-radius:999px;font-weight:600;white-space:nowrap}
.rv-p.ok{background:var(--ok-soft);color:var(--ok)}.rv-p.warn{background:var(--warn-soft);color:#9A6208}.rv-p.bad{background:var(--bad-soft);color:var(--bad)}.rv-p.neutre{background:#EEF1F5;color:#4A5568;font-weight:500}.rv-p.vide{background:none;color:var(--muted);font-weight:400;padding-left:0}
.rv-etat{display:flex;flex-direction:column;gap:5px}
.rv-ligne{display:flex;align-items:center;gap:8px}
.rv-bt{display:flex;gap:4px;margin-left:auto}
.rv-b{border:1px solid var(--line);background:#fff;border-radius:8px;padding:3px 10px;font-size:12px;cursor:pointer;color:#334155;white-space:nowrap;font-family:inherit}
.rv-b:hover{background:#F2F5F8}.rv-b.go{background:var(--rv);border-color:var(--rv);color:#fff;font-weight:600}.rv-b.go:hover{filter:brightness(.95)}.rv-b.x{color:var(--bad)}
.rv-sel{width:100%;font-size:13px;padding:5px 8px;border-radius:8px;border:1px solid var(--line);background:#fff}.rv-sel.vide{border-color:var(--bad);color:var(--bad)}
.rv-aide{margin:0 0 14px}.rv-aide summary{cursor:pointer;color:var(--muted);font-size:13px;list-style:none;display:inline-flex;gap:6px;align-items:center}.rv-aide summary::-webkit-details-marker{display:none}
.rv-aide[open] summary{margin-bottom:6px}.rv-aide ul{margin:0;padding:10px 14px 10px 30px;background:#F6F8FB;border-radius:10px;font-size:13px;color:#3A4656}.rv-aide li{margin:3px 0}
.rv-vide{padding:14px 16px;color:var(--muted);font-size:13px}
.rv-tuiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px;margin-bottom:14px}.rv-tuiles.petites{grid-template-columns:repeat(auto-fill,minmax(190px,240px))}
.rv-t{display:block;position:relative;text-decoration:none;color:inherit;cursor:pointer;border-left-width:0;border-top:4px solid var(--primary);transition:transform .12s,box-shadow .12s;padding:16px 18px}.rv-t:hover{transform:translateY(-2px);box-shadow:0 6px 16px rgba(20,40,60,.1)}
.rv-t .v{font-size:34px}.rv-t.ok{border-top-color:var(--ok);background:var(--ok-soft)}.rv-t.warn{border-top-color:var(--warn);background:var(--warn-soft)}.rv-t.bad{border-top-color:var(--bad);background:var(--bad-soft)}.rv-t.info{border-top-color:#2F6FB3;background:#E7F0FA}
.rv-t.ok .v{color:var(--ok)}.rv-t.warn .v{color:#9A6208}.rv-t.bad .v{color:var(--bad)}.rv-t.info .v{color:#2F6FB3}.rv-tuiles.petites .rv-t{border-top-color:#AEB8C4;padding:12px 16px}.rv-tuiles.petites .rv-t .v{font-size:22px}
.rv-fl{position:absolute;right:14px;top:50%;transform:translateY(-50%);font-size:26px;color:rgba(0,0,0,.25)}.rv-head .rv-fl{position:static;transform:none;margin-left:auto}
a.rv-lien{display:block;text-decoration:none;color:inherit}a.rv-lien:hover{box-shadow:0 6px 16px rgba(20,40,60,.1)}a.rv-lien:hover .rv-fl{color:var(--rv)}
@media (max-width:820px){.rv-tuiles{grid-template-columns:1fr 1fr}.rv-t .v{font-size:28px}}
@media (max-width:820px){.rv-cols{display:none}.rv-who:has(.vide){display:none}.rv-row{position:relative}.rv-row>div:has(>.rv-x){position:absolute;top:8px;right:8px}.rv-row{grid-template-columns:1fr 1fr!important}.rv-row>.rv-etat,.rv-row>.rv-sel-c{grid-column:1/-1}}
@media print{.rv-bt,.rv-acts .rv-b,.rv-aide{display:none}}`;
  document.head.appendChild(st);
}
// 08/12 (Hanan : « les dates ressemblent à des boutons ») : petite feuille de calendrier, jour en couleur
const MOIS_C = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const rvCal = iso => { const d = new Date(iso + 'T12:00'); return `<span class="rv-cal" style="--c:${RV_JOURS[d.getDay()]}" title="${jourDe(iso)} ${frDate(iso)}"><span class="cj">${jourDe(iso).slice(0, 3)}</span><span class="cd">${d.getDate()}</span><span class="cm">${MOIS_C[d.getMonth()]}</span></span>`; };
const rvQuand = (dates, debut, fin) => { const d = [].concat(dates);
  return `<div class="rv-q2">${rvCal(d[0])}<div class="rv-hs"><span class="rv-h">${hh(debut)} – ${hh(fin)}</span>${d.length > 1 ? `<span class="rv-plus" title="${d.slice(1).map(dateCourte).join(', ')}">+ ${d.length - 1} autre${d.length > 2 ? 's' : ''} date${d.length > 2 ? 's' : ''}</span>` : ''}</div></div>`; };
const rvAide = (titre, points) => `<details class="rv-aide no-print"><summary>ⓘ ${titre}</summary><ul>${points.map(x => `<li>${x}</li>`).join('')}</ul></details>`;
const rvKpi = (v, l, k = '') => `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
const rvInitiales = nom => String(nom || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();

/* ====================== RENFORT (07/12, demande de Hanan ; PAR CLASSE depuis le 08/12) ======================
   Une AESH (ou la coordination) a besoin d'une collègue en plus dans une CLASSE, ponctuellement : évaluation, classe chargée…
   Elle reste PRÉSENTE : elle n'est jamais notée absente. On choisit la classe et le jour ou la semaine, puis on coche les
   créneaux de l'emploi du temps de la classe (Pronote, champ « cours » des fiches élèves). La collègue peut venir pendant
   les créneaux où une AESH est déjà dans la classe, ou à un autre moment : chaque créneau indique qui est déjà là.
   Les créneaux vont dans le lien personnel des collègues (« Renforts demandés »), plusieurs places possibles par créneau.
   Les prises sont rangées avec celles des remplacements (S.prisesOcc), identifiant « RF… » : aucune règle Firebase à changer.
   Elles ne comptent pas dans les compteurs d'absences et de remplacements : la rubrique a son propre compteur.
   Renforts créés le 07/12 (créneaux de l'AESH : {creneauId, date}) : toujours lus et affichés. */
const MOTIFS_RENFORT = ['Évaluation', 'Renfort élèves (classe chargée)', 'Autre'];
const renfortsActifs = () => (S.renforts || []).filter(rf => !rf.clos && (rf.fin || rf.debut || '') >= aujourdhui() && !(rf.aeshId && sortieAesh(aesh(rf.aeshId))));
const idOccRenfort = (rf, k, crId, date) => `RF${rf.id}~${k}~${crId}@${date}`;
const renfortDeOcc = occId => { const m = /^RF(.+?)~(\d+)~(.+)@(\d{4}-\d\d-\d\d)$/.exec(String(occId || '')); return m ? { rfId: m[1], k: +m[2], crId: m[3], date: m[4] } : null; };
const prisesRenfort = rf => (S.prisesOcc || []).filter(p => { const x = renfortDeOcc(p.occId); return x && x.rfId === rf.id; });
const prisesRenfortCreneau = (rf, crId, date) => prisesRenfort(rf).filter(p => { const x = renfortDeOcc(p.occId); return x.crId === crId && x.date === date; });
const periodeRenfort = rf => !rf.fin || rf.fin === rf.debut ? 'le ' + jourDe(rf.debut) + ' ' + frDate(rf.debut) : 'du ' + frDate(rf.debut) + ' au ' + frDate(rf.fin);
const ancreRenfort = (rfId, crId, date) => `rfl-${rfId}-${crId}-${date}`;
const codeHeure = (d, f) => 'h' + String(d).replace(':', '') + String(f).replace(':', '');
const semestreDe = iso => iso < '2027-02-01' ? 'S1' : 'S2'; // même règle que la carte « Emploi du temps de la classe »
const elevesDeClasse = c => S.eleves.filter(e => isActive(e) && normClasse(e.classe) === normClasse(c));
// classes qui ont un emploi du temps Pronote dans le cockpit
function classesAvecEdt() { const m = new Map(); S.eleves.filter(e => isActive(e) && Array.isArray(e.cours) && e.cours.length).forEach(e => { const k = normClasse(e.classe); if (!m.has(k)) m.set(k, e.classe); }); return [...m.values()].sort(triFr); }
// cours de la classe un jour donné (réunion des EDT des élèves de la classe ; groupes / options réunis sur un même horaire)
function coursClasseLe(classe, date) {
  const j = (new Date(date + 'T12:00:00').getDay() + 6) % 7 + 1, q = quinzaineDe(date), sem = semestreDe(date), m = new Map();
  if (!q || j > 5 || (S.calendrier.feries || []).some(f => f.date === date)) return [];
  elevesDeClasse(classe).forEach(e => (e.cours || []).forEach(c => { if (+c.j !== j || (c.q && c.q !== q) || (c.per && c.per !== sem)) return;
    const k = c.d + '-' + c.f, x = m.get(k) || { debut: c.d, fin: c.f, matieres: new Set(), salles: new Set(), profs: new Set() };
    if (c.m) x.matieres.add(nomMatiere(c.m)); if (c.s) x.salles.add(c.s); if (c.p) x.profs.add(c.p); m.set(k, x); }));
  return [...m.values()].map(x => ({ date, debut: x.debut, fin: x.fin, matiere: [...x.matieres].join(' / '), salle: [...x.salles].join(' / '), prof: [...x.profs].join(' / ') })).sort((a, b) => a.debut.localeCompare(b.debut));
}
// AESH déjà dans la classe à ce moment (créneaux du cockpit avec un élève de la classe), avec un remplacement éventuel
function aeshDansClasse(classe, date, debut, fin) {
  const j = (new Date(date + 'T12:00:00').getDay() + 6) % 7 + 1, q = quinzaineDe(date), ids = new Set(elevesDeClasse(classe).map(e => e.id)), L = [];
  S.creneaux.filter(c => ids.has(c.eleveId) && +c.jour === j && (!c.groupe || !q || c.groupe === q) && t2m(c.debut) < t2m(fin) && t2m(c.fin) > t2m(debut)).forEach(c => {
    const pr = (S.prisesOcc || []).find(p => !estRenfort(p) && p.creneauId === c.id && p.date === date), a = aesh(pr ? pr.remplacantId : c.aeshId);
    if (a && !L.some(x => x.id === a.id) && !(absente(a) && !pr)) L.push(a); });
  return L;
}
// créneaux d'un renfort, nouveaux (par classe) ou anciens (créneaux de l'AESH, 07/12) : même forme pour tout le reste
function creneauxDuRenfort(rf) {
  return (rf.creneaux || []).map(x => {
    if (x.creneauId) { const c = S.creneaux.find(y => y.id === x.creneauId), e = c && eleve(c.eleveId); if (!e) return null; return { crId: c.id, date: x.date, debut: c.debut, fin: c.fin, classe: e.classe, matiere: sansNomEleve(c.matiere), salle: '', prof: '', site: e.site }; }
    return { crId: codeHeure(x.debut, x.fin), date: x.date, debut: x.debut, fin: x.fin, classe: rf.classe, matiere: x.matiere || '', salle: x.salle || '', prof: x.prof || '', site: (elevesDeClasse(rf.classe)[0] || {}).site || '' };
  }).filter(Boolean).sort((p, q) => (p.date + p.debut).localeCompare(q.date + q.debut));
}
const classeDuRenfort = rf => rf.classe || ((creneauxDuRenfort(rf)[0] || {}).classe) || '';
const renfortDePrise = p => { const o = renfortDeOcc(p && p.occId); return o ? (S.renforts || []).find(r => r.id === o.rfId) : null; };
const libRenfortPrise = p => { const rf = renfortDePrise(p), cl = rf ? classeDuRenfort(rf) : ''; return cl ? ` en <b>${esc(cl)}</b>` : ''; };
// créneaux publiés dans l'appli de l'équipe (une ligne par place ; les places attribuées par la coordination n'y sont plus)
function occurrencesRenfort() {
  const now = maintenantLocal(), out = [];
  renfortsActifs().forEach(rf => creneauxDuRenfort(rf).forEach(x => { if (`${x.date}T${x.debut}` <= now) return;
    const la = aeshDansClasse(x.classe, x.date, x.debut, x.fin);
    for (let k = 1; k <= (rf.places || 1); k++) { const id = idOccRenfort(rf, k, x.crId, x.date); if ((S.prisesOcc || []).some(p => p.occId === id && p.parCoordination)) continue;
      out.push({ id, date: x.date, debut: x.debut, fin: x.fin, semaine: quinzaineDe(x.date), creneauId: 'rf-' + rf.id + '-' + x.crId, renfortId: rf.id, absentId: rf.aeshId || '', renfort: rf.motif || 'Renfort', place: k, places: rf.places || 1, note: rf.note || '',
        classe: x.classe, site: x.site || '', salle: x.salle || '', prof: x.prof || '', matiere: x.matiere || '', presentsIds: la.map(a => a.id), presents: la.map(a => a.nom) }); } }));
  return out;
}
function alertesRenforts() {
  const L = [], vues = new Set(S.prisesVues || []);
  (S.prisesOcc || []).filter(p => estRenfort(p) && !p.parCoordination && !vues.has(p.occId)).sort((a, b) => (a.date + a.debut).localeCompare(b.date + b.debut)).forEach(p => { const o = renfortDeOcc(p.occId);
    L.push({ cle: 'p:' + p.occId, ico: '✋', k: 'ok', lien: o ? '#/renforts/c/' + o.rfId : '#/renforts', cible: o ? ancreRenfort(o.rfId, o.crId, o.date) : '', html: `<b>${esc(prenomA(p.remplacantId))}</b> vient en renfort${libRenfortPrise(p)} ${quandPrise(p)}${p.absentId ? ', demandé par ' + esc(prenomA(p.absentId)) : ''}.` }); });
  (S.alertesAbs || []).filter(x => !x.vu && x.type === 'annulation' && estRenfort(x)).forEach(x => { const o = renfortDeOcc(x.occId);
    L.push({ cle: 'a:' + x.id, ico: '✗', k: 'bad', lien: o ? '#/renforts/c/' + o.rfId : '#/renforts', cible: o ? ancreRenfort(o.rfId, o.crId, o.date) : '', html: `<b>${esc(prenomA(x.remplacantId))}</b> ne peut plus venir en renfort${libRenfortPrise(x)} ${quandPrise(x)} : la place est de nouveau libre.` }); });
  return L;
}
function majCompteurRenforts() { const el = document.getElementById('nav-renforts'); if (!el) return; const n = alertesRenforts().length; el.textContent = n || ''; el.style.display = n ? '' : 'none'; majTitreEtBadge(); }
// entrée « Renfort » du menu, juste sous « Absences AESH » (ajoutée par le code : l'index.html de l'appli Mac n'a pas à changer)
const PICTO_RENFORT = '<svg class="pic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="7" r="3"/><path d="M2.5 20v-1.2c0-3 2.5-5 5.5-5s5.5 2 5.5 5V20"/><circle cx="16" cy="8.5" r="2.3"/><path d="M15.5 13.9c2.8.2 5 2 5 4.6V20"/><path d="M19 2.5v5M16.5 5h5"/></svg>';
function assurerMenuRenfort() {
  assurerMenuOutils();
  if (document.querySelector('#nav a[href="#/renforts"]')) return; const abs = document.querySelector('#nav a[href="#/absences"]'); if (!abs) return;
  abs.insertAdjacentHTML('afterend', `<a href="#/renforts"><span class="ico">${PICTO_RENFORT}</span><span class="lib">Renfort <span class="pill bad" id="nav-renforts" style="display:none"></span></span></a>`);
}
/* ====================== FICHES OUTILS (09/12, Hanan) ======================
   Fiches pour accompagner nos élèves (TSA, TDAH, dys…), lues par les collègues dans leur appli (equipe.html, lecture seule).
   Version de base : js/outils-donnees.js (contenu général, aucune donnée d'élève). Dès que Hanan modifie une fiche ici, une copie
   complète est gardée dans S.outils (synchro chiffrée) et publiée dans Firebase (membres/outils) : elle remplace la version de base chez les collègues. */
const PICTO_OUTILS = '<svg class="pic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4"/><path d="M8.5 12.5l2 2 4-4.5"/><path d="M8.5 18h7"/></svg>';
// 09/12 soir (Hanan) : un seul groupe, dans cet ordre : Absences AESH, Renfort, DS, Fiches élèves AESH, Fiches outils, Examens, Urgences direction
const ORDRE_MENU = ['absences', 'renforts', 'evals', 'fiches', 'outils', 'examens', 'urgences'];
function ordonnerMenu() {
  const nav = document.getElementById('nav'); if (!nav) return;
  const L = ORDRE_MENU.map(r => nav.querySelector(`a[href="#/${r}"]`)).filter(Boolean); let prev = L[0];
  L.slice(1).forEach(a => { if (prev.nextElementSibling !== a) prev.insertAdjacentElement('afterend', a); prev = a; });
}
window.ordonnerMenu = ordonnerMenu;
function assurerMenuOutils() {
  if (document.querySelector('#nav a[href="#/outils"]')) return; const ref = document.querySelector('#nav a[href="#/ess"]') || document.querySelector('#nav a[href="#/absences"]'); if (!ref) return;
  ref.insertAdjacentHTML('afterend', `<a href="#/outils"><span class="ico" style="color:#C9A8EE">${PICTO_OUTILS}</span><span class="lib">Fiches outils</span></a>`);
}
function chargerOutilsDefaut(fin) {
  if (window.OUTILS_DEFAUT) return fin();
  const essai = (src, sinon) => { const sc = document.createElement('script'); sc.src = src + '?v=' + Date.now(); sc.onload = fin; sc.onerror = sinon; document.body.appendChild(sc); };
  essai('js/outils-donnees.js', () => essai('https://cecilehanan-prog.github.io/cockpit-coordo/js/outils-donnees.js', () => { $('#page').innerHTML = '<div class="card"><p>Les fiches de base n\'ont pas pu se charger (pas d\'internet ?). Réessaie dans un instant.</p></div>'; }));
}
const outilsCourants = () => S.outils && Array.isArray(S.outils.fiches) ? S.outils : JSON.parse(JSON.stringify(window.OUTILS_DEFAUT || { fiches: [], pdf: {} }));
const outilsModifies = () => !!(S.outils && Array.isArray(S.outils.fiches));
function assurerStyleOutils() { if (document.getElementById('style-outils')) return; document.head.insertAdjacentHTML('beforeend', `<style id="style-outils">
.ot-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.ot-t{display:flex;flex-direction:column;gap:4px;padding:14px;border-radius:14px;background:var(--card,#fff);border:1px solid var(--line,#ddd);border-top:6px solid #9468C9;text-decoration:none;color:inherit;min-height:110px}
.ot-t .ic{width:40px;height:40px;border-radius:10px;background:#9468C9;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:19px}.ot-t b{font-size:16px}.ot-t small{color:var(--muted,#666)}
.ot-sec{border:1px solid var(--line,#ddd);border-left:6px solid #9468C9;border-radius:12px;padding:12px;margin-bottom:12px;background:var(--card,#fff)}.ot-sec.non{border-left-color:#2B2B2B}.ot-sec textarea{width:100%;min-height:150px;font:inherit;font-size:14.5px;line-height:1.45}
.ot-sec input[type=text]{font-weight:700;font-size:15px;width:100%}@media (max-width:700px){.ot-grille{grid-template-columns:1fr 1fr}}</style>`); }
function pageOutilsCockpit(id) {
  if (!window.OUTILS_DEFAUT) { $('#page').innerHTML = '<div class="card muted">Chargement des fiches…</div>'; return chargerOutilsDefaut(() => pageOutilsCockpit(id)); }
  assurerStyleOutils(); const O = outilsCourants();
  if (id) return outilsEditer(id);
  setTitle('Fiches outils', '<button class="btn" onclick="outilsNouvelle()">+ Nouvelle fiche</button>');
  $('#page').innerHTML = `<div class="card" style="margin-bottom:14px;border-left:6px solid #9468C9"><b>Les collègues lisent ces fiches dans leur appli</b> (touche « Fiches outils »), sans pouvoir les modifier. Toi seule les modifies ici ; tes changements partent tout seuls (2 minutes environ, cockpit ouvert).
    <div class="small muted" style="margin-top:6px">${outilsModifies() ? `Ta version est en ligne${S.outils.maj ? ' (modifiée le ' + new Date(S.outils.maj).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) + ')' : ''}. <button class="btn sm ghost" onclick="outilsToutRemettre()">Tout remettre à la version de base</button>` : 'Version de base (rédigée le 09/12/2026 à partir des connaissances récentes). Touche une fiche pour la modifier.'}</div></div>
    ${[['Par profil', O.fiches.filter(f => f.type !== 'situation')], ['Par besoin (ce qui gêne l\'élève)', O.fiches.filter(f => f.type === 'situation')]].map(([t, L]) => `<h3 style="margin:16px 0 8px">${t} <span class="small muted">${L.length} fiches</span></h3><div class="ot-grille">${L.map(f => `<a class="ot-t" href="#/outils/${encodeURIComponent(f.id)}"><span class="ic">${esc(f.ic || '•')}</span><b>${esc(f.titre)}</b><small>${esc(f.court || '')}</small><small>${(f.s || []).length} rubriques · ${(f.s || []).reduce((t, x) => t + (x[1] || []).length, 0)} points</small></a>`).join('')}</div>`).join('')}
    <div class="card" style="margin-top:14px"><b>À imprimer</b> <span class="small muted">(PDF communs, dans l'appli des collègues)</span><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${Object.values(O.pdf || {}).map(x => `<a class="btn sm" target="_blank" rel="noopener" href="https://cecilehanan-prog.github.io/cockpit-coordo/${esc(x.fichier)}">⎙ ${esc(x.titre)}</a>`).join('')}</div></div>`;
}
function outilsEditer(id) {
  const O = outilsCourants(), f = O.fiches.find(x => x.id === decodeURIComponent(id)); if (!f) { location.hash = '#/outils'; return; }
  const base = ((window.OUTILS_DEFAUT || {}).fiches || []).find(x => x.id === f.id), PDF = O.pdf || {};
  setTitle('Fiche : ' + f.titre, '<a class="btn" href="#/outils">‹ Toutes les fiches</a>');
  const sec = ([t, pts], i) => `<div class="ot-sec ${/ne surtout pas|à éviter/i.test(t) ? 'non' : ''}" data-i="${i}"><div style="display:flex;gap:8px;align-items:center"><input type="text" class="ot-st" value="${esc(t)}" aria-label="Titre de la rubrique"><button type="button" class="btn sm ghost" onclick="this.closest('.ot-sec').remove()">Retirer</button></div>
    <textarea class="ot-sp" aria-label="Points, un par ligne">${esc((pts || []).join('\n'))}</textarea><div class="small muted">Un point par ligne.${/voir aussi/i.test(t) ? ' Écris le titre exact d\'une fiche (et « › rubrique ») ou d\'un PDF : chez les collègues, ça devient un lien.' : ''}</div></div>`;
  $('#page').innerHTML = `<div class="card" style="margin-bottom:12px"><div class="form-grid"><label class="f">Titre<input type="text" id="ot-titre" value="${esc(f.titre)}"></label><label class="f">Sous-titre<input type="text" id="ot-court" value="${esc(f.court || '')}"></label><label class="f">Pictogramme (1 ou 2 signes)<input type="text" id="ot-ic" maxlength="3" value="${esc(f.ic || '')}"></label></div></div>
    <div id="ot-secs">${(f.s || []).map(sec).join('')}</div>
    <button type="button" class="btn" onclick="document.getElementById('ot-secs').insertAdjacentHTML('beforeend', window.outilsSecVide())">+ Ajouter une rubrique</button>
    <div class="card" style="margin-top:12px"><b>PDF à imprimer proposés avec cette fiche</b><div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:6px">${Object.entries(PDF).map(([k, x]) => `<label style="white-space:nowrap"><input type="checkbox" class="ot-pdf" value="${esc(k)}" ${(f.pdf || []).includes(k) ? 'checked' : ''}> ${esc(x.titre)}</label>`).join('')}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn primary" onclick="outilsEnregistrer('${esc(f.id)}')">Enregistrer et envoyer aux collègues</button>${base ? `<button class="btn ghost" onclick="outilsRemettre('${esc(f.id)}')">Revenir à la version de base</button>` : ''}<button class="btn danger" style="margin-left:auto" onclick="outilsSupprimer('${esc(f.id)}')">Supprimer la fiche</button></div>`;
  window.outilsSecVide = () => sec(['Nouvelle rubrique', []], Date.now());
}
const garderOutils = (O, texte) => { O.maj = new Date().toISOString(); S.outils = O; commit('outils', texte); };
window.outilsEnregistrer = id => {
  const O = outilsCourants(), f = O.fiches.find(x => x.id === id); if (!f) return;
  const titre = ($('#ot-titre').value || '').trim(); if (!titre) { alert('Donne un titre à la fiche.'); return; }
  f.titre = titre; f.court = ($('#ot-court').value || '').trim(); f.ic = ($('#ot-ic').value || '').trim();
  f.s = [...document.querySelectorAll('#ot-secs .ot-sec')].map(d => [(d.querySelector('.ot-st').value || '').trim() || 'Rubrique', d.querySelector('.ot-sp').value.split('\n').map(x => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean)]);
  f.pdf = [...document.querySelectorAll('.ot-pdf:checked')].map(x => x.value);
  garderOutils(O, `Fiche outils « ${f.titre} » modifiée`); toast('Fiche enregistrée : elle part chez les collègues');
};
window.outilsNouvelle = () => modal(`<h2>Nouvelle fiche outils</h2><div class="form-grid"><label class="f wide">Titre<input type="text" name="titre" required placeholder="ex. Trouble de l'attention sans hyperactivité"></label><label class="f wide">Sous-titre<input type="text" name="court" placeholder="ex. en quelques mots"></label><label class="f wide">Rangée dans<select name="type"><option value="">Par profil</option><option value="situation">Par besoin (ce qui gêne l'élève)</option></select></label></div>`,
  v => { const t = (v.titre || '').trim(); if (!t) { alert('Donne un titre.'); return false; } const O = outilsCourants(), id = 'f' + Date.now().toString(36);
    const sit = v.type === 'situation'; O.fiches.push({ id, ...(sit ? { type: 'situation' } : {}), ic: '•', titre: t, court: (v.court || '').trim(), s: (sit ? ['Tout de suite', 'Ensuite et pour prévenir', 'À ne surtout pas faire', 'Voir aussi'] : ['Comprendre', 'En classe', 'Entre deux cours et hors classe', 'Stress, crise : que faire', 'Matériel utile', 'À ne surtout pas faire']).map(x => [x, []]), pdf: [] });
    garderOutils(O, `Fiche outils « ${t} » ajoutée`); setTimeout(() => { location.hash = '#/outils/' + id; }, 0); });
window.outilsRemettre = id => modal(`<h2>Revenir à la version de base ?</h2><p>Tes changements sur cette fiche seront perdus.</p>`, () => { const O = outilsCourants(), b = (window.OUTILS_DEFAUT.fiches || []).find(x => x.id === id), i = O.fiches.findIndex(x => x.id === id); if (!b || i < 0) return; O.fiches[i] = JSON.parse(JSON.stringify(b)); garderOutils(O, `Fiche outils « ${b.titre} » remise à la version de base`); });
window.outilsSupprimer = id => modal(`<h2>Supprimer cette fiche ?</h2><p>Elle disparaîtra aussi de l'appli des collègues.</p>`, () => { const O = outilsCourants(), f = O.fiches.find(x => x.id === id); O.fiches = O.fiches.filter(x => x.id !== id); garderOutils(O, `Fiche outils « ${f ? f.titre : id} » supprimée`); setTimeout(() => { location.hash = '#/outils'; }, 0); });
window.outilsToutRemettre = () => modal(`<h2>Tout remettre à la version de base ?</h2><p>Toutes tes modifications des fiches outils seront perdues.</p>`, () => { delete S.outils; commit('outils', 'Fiches outils remises à la version de base'); });
const finDeSemaine = iso => { const d = lundiDe(iso); d.setDate(d.getDate() + 4); return isoLocal(d); };
window.demanderRenfort = (aid = '', rfId = '') => {
  const ex = rfId ? (S.renforts || []).find(x => x.id === rfId) : null, C = classesAvecEdt();
  if (!C.length) { infoModal('Aucun emploi du temps de classe', "Le renfort se fait à partir de l'emploi du temps des classes (Pronote), et aucune fiche élève n'en a encore. Importe d'abord le fichier des emplois du temps des classes (« Importer une mise à jour »)."); return; }
  const L = sortAesh(equipe().filter(a => !a.longueDuree && (!absente(a) || (ex && a.id === ex.aeshId))));
  const v = ex ? { ...ex, classe: classeDuRenfort(ex) } : { aeshId: aid, classe: '', motif: MOTIFS_RENFORT[0], places: 1, debut: aujourdhui(), fin: finDeSemaine(aujourdhui()), note: '' };
  const clA = aid ? [...new Set(affOfAesh(aesh(aid) || {}).filter(x => x.heures > 0).map(x => (eleve(x.eleveId) || {}).classe).filter(Boolean))] : [];
  modal(`<h2>${ex ? 'Modifier le renfort' : 'Demander un renfort'}</h2><p class="small muted" style="margin-top:0">Une collègue vient aider dans une <b>classe</b>. Personne n'est noté absent. Tu choisis ensuite les créneaux de l'emploi du temps de la classe : on voit ceux où une AESH est déjà là, la collègue peut venir avec elle ou à un autre moment.</p><div class="form-grid">
    <label class="f wide">Classe à renforcer<select name="classe" required><option value="">— choisir —</option>${C.map(c => `<option ${normClasse(c) === normClasse(v.classe || clA[0] || '') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="f wide">Demandé par (facultatif)<select name="aid"><option value="">— la coordination —</option>${L.map(a => `<option value="${a.id}" ${a.id === v.aeshId ? 'selected' : ''}>${esc(a.nom)}</option>`).join('')}</select></label>
    <label class="f">Motif<select name="motif">${MOTIFS_RENFORT.concat(MOTIFS_RENFORT.includes(v.motif) ? [] : [v.motif]).map(m => `<option ${m === v.motif ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    <label class="f">Collègues par créneau<select name="places">${[1, 2, 3].map(n => `<option ${n === (v.places || 1) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="f">Du<input type="date" name="debut" value="${esc(v.debut)}" required></label>
    <label class="f">Au (le même jour pour une seule journée)<input type="date" name="fin" value="${esc(v.fin || v.debut)}"></label>
    <label class="f wide">Message pour les collègues (facultatif, sans nom d'élève)<input name="note" maxlength="200" value="${esc(v.note || '')}" placeholder="ex. évaluation de maths, 4 élèves à aider"></label></div>
    <p class="small muted">Étape suivante : tu coches les créneaux de la classe.</p>`, d => {
    if (!d.classe) { toast('Choisis la classe à renforcer.'); return false; }
    const debut = d.debut || aujourdhui(), fin = d.fin || debut; if (fin < debut) { toast('La date de fin est avant la date de début.'); return false; }
    if ((new Date(fin) - new Date(debut)) / 864e5 > 31) { toast('Un renfort dure au plus un mois : raccourcis la période.'); return false; }
    const note = String(d.note || '').trim(), mot = note.split(/[^A-Za-zÀ-ÿ'’-]+/).find(w => w && contientNomEleve(w));
    if (mot) { toast(`« ${mot} » ressemble à un nom d'élève : retire-le du message.`); return false; }
    setTimeout(() => renfortChoisirCreneaux({ classe: d.classe, aeshId: d.aid || '', motif: d.motif, places: +d.places || 1, debut, fin, note }, ex), 0);
  });
  $('#m-ok').textContent = 'Suivant';
};
function renfortChoisirCreneaux(rf, ex) {
  const now = maintenantLocal(), L = [];
  for (let d = new Date(rf.debut + 'T12:00:00'); isoLocal(d) <= rf.fin; d.setDate(d.getDate() + 1)) coursClasseLe(rf.classe, isoLocal(d)).forEach(c => L.push(c));
  if (!L.length) { infoModal('Aucun cours trouvé', `Pas de cours pour la ${rf.classe} ${periodeRenfort(rf)} (week-end, vacances, jour férié, ou emploi du temps de la classe pas encore importé).`); return; }
  const deja = ex ? new Set(creneauxDuRenfort(ex).map(x => x.date + '|' + x.debut)) : null, dem = rf.aeshId ? aesh(rf.aeshId) : null;
  const jours = [...new Set(L.map(c => c.date))], mats = [...new Set(L.map(c => c.matiere || 'cours'))].sort(triFr);
  // 08/12 (Hanan) : plus de cases à cocher une à une. Tous les cours sont proposés ; ✕ retire un créneau, une pastille retire une matière entière (EPS, arts plastiques…)
  window.rvBasc = (i, on) => { const r = document.getElementById('rvc-' + i); if (!r) return; const v = on === undefined ? r.classList.contains('retire') : on; r.classList.toggle('retire', !v); r.querySelector('input').value = v ? '1' : ''; r.querySelector('.rv-x').textContent = v ? '✕' : '↺'; r.querySelector('.rv-x').title = v ? 'Retirer ce créneau' : 'Remettre ce créneau'; rvCompte(); };
  window.rvMat = (btn, m) => { const off = !btn.classList.contains('off'); btn.classList.toggle('off', off); document.querySelectorAll(`#mform .rv-row[data-m="${CSS.escape(m)}"]:not(.passe)`).forEach(r => rvBasc(r.id.slice(4), !off)); };
  window.rvJour = j => { const R = [...document.querySelectorAll(`#mform .rv-row[data-j="${j}"]:not(.passe)`)], on = R.some(r => r.classList.contains('retire')); R.forEach(r => rvBasc(r.id.slice(4), on)); };
  window.rvCompte = () => { const n = document.querySelectorAll('#mform .rv-row:not(.retire):not(.passe)').length, el = document.getElementById('rv-n'); if (el) el.textContent = n + ' créneau' + (n > 1 ? 'x' : '') + ' gardé' + (n > 1 ? 's' : ''); };
  modal(`<h2>Renfort en ${esc(rf.classe)}</h2><p class="small muted" style="margin-top:0">${esc(rf.motif)} · ${periodeRenfort(rf)} · ${rf.places} collègue${rf.places > 1 ? 's' : ''} par créneau${dem ? ' · demandé par ' + esc(dem.nom) : ''}</p>
    <div class="small" style="margin:0 0 6px"><b>Pas besoin de renfort en…</b> <span class="muted">(clique pour retirer la matière)</span></div>
    <div class="rv-mat">${mats.map(m => `<button type="button" onclick="rvMat(this, '${esc(m).replace(/'/g, '&#39;')}')">${esc(m)}</button>`).join('')}</div>
    <div class="rv-card rf" style="--rv-cols:120px 1fr 1fr 30px;max-height:400px;overflow:auto;margin:0">${jours.map(j => `<div class="rv-cols" style="background:#F6F8FB;text-transform:none;letter-spacing:0;font-size:13px;color:#1F2937;display:flex;justify-content:space-between;align-items:center"><span>${rvCal(j)} <b style="margin-left:6px">${jourDe(j)} ${frDate(j)}</b></span><button type="button" class="rv-b" onclick="rvJour('${j}')">Retirer / remettre la journée</button></div>` + L.map((c, i) => ({ c, i })).filter(o => o.c.date === j).map(({ c, i }) => {
      const passe = `${c.date}T${c.debut}` <= now, la = aeshDansClasse(rf.classe, c.date, c.debut, c.fin), garde = !passe && (deja ? deja.has(c.date + '|' + c.debut) : true);
      return `<div class="rv-row${passe ? ' passe' : garde ? '' : ' retire'}" id="rvc-${i}" data-j="${j}" data-m="${esc(c.matiere || 'cours')}"><input type="hidden" name="c_${i}" value="${garde ? '1' : ''}"><span class="rv-h"><b>${hh(c.debut)} – ${hh(c.fin)}</b></span><div class="rv-cours"><b>${esc(c.matiere || 'cours')}</b>${c.salle ? `<span>salle ${esc(c.salle)}</span>` : ''}</div><div class="rv-who">${passe ? '<span class="rv-p vide">déjà commencé</span>' : la.map(a => `<span class="rv-p neutre" title="Prévue selon l'EDT">${esc(a.nom.split(' ')[0])}</span>`).join('')}</div><div>${passe ? '' : `<button type="button" class="rv-x" title="${garde ? 'Retirer ce créneau' : 'Remettre ce créneau'}" onclick="rvBasc(${i})">${garde ? '✕' : '↺'}</button>`}</div></div>`; }).join('')).join('')}</div>
    <p class="small muted" style="margin:8px 0 0"><b id="rv-n"></b> · prénoms = AESH prévues selon l'EDT · jamais de nom d'élève pour les collègues.</p>`, d => {
    const sel = L.filter((x, i) => d['c_' + i]).map(c => ({ date: c.date, debut: c.debut, fin: c.fin, matiere: c.matiere, salle: c.salle, prof: c.prof }));
    if (!sel.length) { toast('Garde au moins un créneau.'); return false; }
    if (ex) { // créneaux décochés (ou places en moins) : les collègues déjà positionnées dessus sont retirées
      const garde = new Set(sel.map(x => codeHeure(x.debut, x.fin) + '@' + x.date)), aRetirer = prisesRenfort(ex).filter(p => { const o = renfortDeOcc(p.occId); return !garde.has(o.crId + '@' + o.date) || o.k > rf.places; });
      aRetirer.forEach(p => { if (!p.parCoordination) marquerRetire(p, serveurOK()); }); S.prisesOcc = (S.prisesOcc || []).filter(p => !aRetirer.includes(p));
      Object.assign(ex, { classe: rf.classe, aeshId: rf.aeshId, motif: rf.motif, places: rf.places, debut: rf.debut, fin: rf.fin, note: rf.note, creneaux: sel });
      commit('aesh', `Renfort modifié en ${rf.classe} (${rf.motif}) ${periodeRenfort(rf)}, ${sel.length} créneau${sel.length > 1 ? 'x' : ''}${aRetirer.length ? ` ; ${aRetirer.length} collègue${aRetirer.length > 1 ? 's' : ''} retirée${aRetirer.length > 1 ? 's' : ''} (créneau décoché)` : ''}`);
      if (serveurOK()) (async () => { for (const p of aRetirer) if (!p.parCoordination) await libererEnLigne(p); publierAuto(); })();
      return;
    }
    const rec = { id: uid('rf'), classe: rf.classe, aeshId: rf.aeshId, motif: rf.motif, places: rf.places, debut: rf.debut, fin: rf.fin, note: rf.note, creneaux: sel, creeLe: maintenantLocal(), clos: false };
    (S.renforts = S.renforts || []).push(rec);
    commit('aesh', `Renfort demandé en ${rf.classe} (${rf.motif}) ${periodeRenfort(rf)}, ${sel.length} créneau${sel.length > 1 ? 'x' : ''}${dem ? ', pour ' + dem.nom : ''}`);
    location.hash = '#/renforts/c/' + rec.id;
    setTimeout(() => { publierAuto(); prevenirRenfort(rec.id, true); }, 150);
  });
  $('#m-ok').textContent = ex ? 'Enregistrer' : 'Proposer aux collègues'; rvCompte();
}
// 08/12 (Hanan) : retirer un créneau d'un renfort déjà proposé (✕ sur la ligne)
window.renfortRetirerCreneau = async (rfId, crId, date) => {
  const rf = (S.renforts || []).find(x => x.id === rfId), x = rf && creneauxDuRenfort(rf).find(y => y.crId === crId && y.date === date); if (!x) return;
  const P = prisesRenfortCreneau(rf, crId, date), lib = `${jourDe(date)} ${frDate(date)} ${hh(x.debut)}–${hh(x.fin)}${x.matiere ? ' (' + x.matiere + ')' : ''}`;
  if (P.length && !(await demander(`Retirer le créneau du ${lib} ?\n\n${P.map(p => prenomA(p.remplacantId)).join(', ')} ${P.length > 1 ? 'étaient positionnées' : 'était positionnée'} dessus : ${P.length > 1 ? 'elles verront' : 'elle verra'} que le créneau a disparu de son lien.`, { ok: 'Retirer', annuler: 'Garder', danger: true }))) return;
  if ((rf.creneaux || []).length <= 1 && !(await demander('C\'est le dernier créneau : le renfort sera arrêté. Continuer ?', { ok: 'Arrêter le renfort', annuler: 'Garder' }))) return;
  rf.creneaux = (rf.creneaux || []).filter(c => !(c.date === date && (c.creneauId ? c.creneauId === crId : codeHeure(c.debut, c.fin) === crId)));
  if (!rf.creneaux.length) rf.clos = true;
  P.forEach(p => { if (!p.parCoordination) marquerRetire(p, serveurOK()); }); S.prisesOcc = (S.prisesOcc || []).filter(p => !P.includes(p));
  commit('aesh', `Renfort en ${classeDuRenfort(rf)} : créneau du ${lib} retiré${P.length ? ' (' + P.map(p => prenomA(p.remplacantId)).join(', ') + ' retirée' + (P.length > 1 ? 's' : '') + ')' : ''}`);
  if (serveurOK()) (async () => { for (const p of P) if (!p.parCoordination) await libererEnLigne(p); publierAuto(); })();
};
// mail prêt à envoyer (brouillon) : rien ne part sans un clic sur Envoyer dans la messagerie
function messageRenfort(rf) {
  const a = rf.aeshId ? aesh(rf.aeshId) : null, now = maintenantLocal(), cl = classeDuRenfort(rf);
  const lignes = creneauxDuRenfort(rf).filter(x => `${x.date}T${x.debut}` > now).map(x => { const reste = (rf.places || 1) - prisesRenfortCreneau(rf, x.crId, x.date).length, la = aeshDansClasse(x.classe, x.date, x.debut, x.fin);
    return `- ${jourDe(x.date)} ${x.date.slice(8, 10)}/${x.date.slice(5, 7)} ${hh(x.debut)}–${hh(x.fin)}${x.matiere ? ' — ' + x.matiere : ''}${x.salle ? ' — salle ' + x.salle : ''}${la.length ? ' (avec ' + la.map(y => y.nom.split(' ')[0]).join(', ') + ')' : ''}${(rf.places || 1) > 1 ? ` — ${Math.max(0, reste)} place${reste > 1 ? 's' : ''} sur ${rf.places}` : ''}`; });
  const sujet = `Renfort AESH demandé en ${cl} : ${rf.motif.toLowerCase()}`;
  const corps = `Bonjour à toutes et à tous,\n\nUn renfort est demandé en ${cl} ${periodeRenfort(rf)} (${rf.motif.toLowerCase()})${a ? ', pour ' + a.nom + ', qui sera bien en classe' : ''}.${rf.note ? '\n\n' + rf.note : ''}\n\nCréneaux (entre parenthèses : l'AESH déjà dans la classe ; tu peux venir avec elle ou à un autre moment) :\n${lignes.join('\n') || '- (aucun créneau à venir)'}\n\nSi tu as un moment libre (par exemple un élève absent), positionne-toi dans ton lien personnel de l'équipe, rubrique « Renforts demandés ».\n\nMerci !\n\nCécile BODIN\nCoordination AESH`;
  const bcc = equipe().filter(x => x.id !== rf.aeshId && !absente(x) && x.email && ((a && a.dispositif) || !x.dispositif)).map(x => x.email).join(',');
  return { sujet, corps, bcc };
}
window.prevenirRenfort = (id, apresCreation) => {
  const rf = (S.renforts || []).find(x => x.id === id); if (!rf) return; const m = messageRenfort(rf), href = `mailto:?bcc=${encodeURIComponent(m.bcc)}&subject=${encodeURIComponent(m.sujet)}&body=${encodeURIComponent(m.corps)}`;
  modal(`<h2>${apresCreation ? 'Renfort proposé aux collègues' : "Prévenir l'équipe"}</h2><p class="small muted" style="margin-top:0">${apresCreation && serveurOK() ? "Les créneaux sont dans le lien personnel de chaque collègue. " : ''}Mail prêt à envoyer à l'équipe en copie cachée (${m.bcc.split(',').filter(Boolean).length} adresses). Il ne part que quand tu cliques sur Envoyer dans ta messagerie. Aucun nom d'élève.</p>
    <label class="f wide">Objet<input type="text" value="${esc(m.sujet)}" readonly></label><label class="f wide">Message<textarea rows="11" readonly>${esc(m.corps)}</textarea></label>
    <div class="toolbar" style="margin-top:10px"><a class="btn primary" href="${href}">Ouvrir dans ma messagerie</a><button type="button" class="btn" onclick="copier(document.querySelector('#modal textarea').value, 'Message copié')">Copier le message</button></div>`, () => { });
  $('#m-ok').textContent = 'Fermer'; const an = $('#mform .acts .btn:not(.primary)'); if (an) an.remove();
};
// la coordinatrice choisit elle-même une collègue pour une place (elle n'est plus proposée en ligne)
window.renfortAttribuer = (rfId, crId, date) => {
  const rf = (S.renforts || []).find(x => x.id === rfId), x = rf && creneauxDuRenfort(rf).find(y => y.crId === crId && y.date === date); if (!x) return;
  const pris = prisesRenfortCreneau(rf, crId, date), dejaIds = new Set(pris.map(p => p.remplacantId)), libres = []; for (let k = 1; k <= (rf.places || 1); k++) { const id = idOccRenfort(rf, k, crId, date); if (!pris.some(p => p.occId === id)) libres.push(id); }
  if (!libres.length) { toast('Toutes les places de ce créneau sont prises.'); return; }
  const la = aeshDansClasse(x.classe, date, x.debut, x.fin), laIds = new Set(la.map(a => a.id)), e0 = elevesDeClasse(x.classe)[0], j = (new Date(date + 'T12:00:00').getDay() + 6) % 7 + 1;
  const cands = (e0 ? candidatsRemplacement({ id: '', aeshId: rf.aeshId || '', eleveId: e0.id, jour: j, debut: x.debut, fin: x.fin, groupe: quinzaineDe(date) || undefined }) : sortAesh(equipe().filter(a => !absente(a))).map(a => ({ id: a.id, label: a.nom }))).filter(c => !dejaIds.has(c.id) && c.id !== rf.aeshId).map(c => laIds.has(c.id) ? { ...c, label: c.label + ' (prévue dans la classe selon l\'EDT)' } : c);
  modal(`<h2>Choisir une collègue en renfort</h2><p class="small muted" style="margin-top:0">${jourDe(date)} ${frDate(date)} · ${hh(x.debut)}–${hh(x.fin)} · ${esc(x.classe)}${x.matiere ? ' · ' + esc(x.matiere) : ''}${la.length ? " · prévue(s) selon l'EDT : " + esc(la.map(a => a.nom).join(', ')) : ''}. La place sort de l'appli de l'équipe.</p><div class="form-grid">
    <label class="f wide">Collègue<select name="aid" required><option value="">— choisir —</option>${cands.map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}</select></label>
    <label class="f wide" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="mail" checked style="width:auto"> Ouvrir un mail pour la prévenir</label></div>`, d => {
    if (!d.aid) { toast('Choisis la collègue.'); return false; }
    const n = aesh(d.aid), rec = { occId: libres[0], creneauId: 'rf-' + rf.id + '-' + crId, absentId: rf.aeshId || null, date, debut: x.debut, fin: x.fin, remplacantId: d.aid, priseLe: maintenantLocal(), parCoordination: true };
    S.prisesOcc = (S.prisesOcc || []).concat(rec); commit('aesh', `Renfort attribué par la coordination : ${libPrise(rec)}, ${n ? n.nom : '?'} en ${x.classe}`);
    if (serveurOK()) publierAuto();
    if (d.mail && n && n.email) location.href = `mailto:${n.email}?subject=${encodeURIComponent('Renfort en ' + x.classe + ' le ' + frDate(date) + ' à ' + hh(x.debut))}&body=${encodeURIComponent(`Bonjour ${n.nom.split(' ')[0]},\n\nPeux-tu venir en renfort en ${x.classe} le ${libPrise(rec)}${x.matiere ? ' (' + x.matiere + (x.salle ? ', salle ' + x.salle : '') + ')' : ''} ? Motif : ${rf.motif.toLowerCase()}.${la.length ? '\nDéjà dans la classe : ' + la.map(a => a.nom.split(' ')[0]).join(', ') + '.' : ''}\n\nMerci !\n\nCécile`)}`;
  });
};
window.terminerRenfort = async id => {
  const rf = (S.renforts || []).find(x => x.id === id); if (!rf) return; const cl = classeDuRenfort(rf), now = maintenantLocal();
  const futures = prisesRenfort(rf).filter(p => `${p.date}T${p.debut}` > now);
  if (!(await demander(`Arrêter ce renfort en ${cl} ?\n\nLes créneaux à venir disparaissent de l'appli de l'équipe.${futures.length ? `\n${futures.length} collègue${futures.length > 1 ? 's' : ''} déjà positionnée${futures.length > 1 ? 's' : ''} sur un créneau à venir : tu pourras ${futures.length > 1 ? 'les' : 'la'} prévenir par mail.` : ''}`, { ok: 'Arrêter le renfort', annuler: 'Garder' }))) return;
  futures.forEach(p => { if (!p.parCoordination) marquerRetire(p, serveurOK()); }); S.prisesOcc = (S.prisesOcc || []).filter(p => !futures.includes(p));
  rf.clos = true; rf.closLe = maintenantLocal();
  commit('aesh', `Renfort arrêté en ${cl} (${rf.motif}, ${periodeRenfort(rf)})`);
  if (serveurOK()) (async () => { for (const p of futures) if (!p.parCoordination) await libererEnLigne(p); publierAuto(); })();
  const mails = [...new Set(futures.map(p => (aesh(p.remplacantId) || {}).email).filter(Boolean))];
  if (mails.length && await demander('Ouvrir un mail pour prévenir les collègues qui devaient venir ?', { ok: 'Oui, ouvrir le mail', annuler: 'Non' }))
    location.href = `mailto:?bcc=${encodeURIComponent(mails.join(','))}&subject=${encodeURIComponent('Renfort annulé en ' + cl)}&body=${encodeURIComponent(`Bonjour,\n\nLe renfort prévu en ${cl} (${periodeRenfort(rf)}) n'est plus nécessaire. Merci d'avoir proposé ton aide !\n\nCécile`)}`;
};
window.supprimerRenfort = async id => {
  const rf = (S.renforts || []).find(x => x.id === id); if (!rf) return;
  if (!(await demander("Effacer ce renfort de l'historique ? Les compteurs de renfort ne le comptent plus.", { ok: 'Effacer', danger: true }))) return;
  const P = prisesRenfort(rf); S.prisesOcc = (S.prisesOcc || []).filter(p => !P.includes(p)); S.renforts = S.renforts.filter(x => x !== rf); commit('aesh', 'Renfort effacé de l\'historique');
};
function statsRenforts() {
  const T = {}, g = id => (T[id] ||= { donnes: 0, hDonnees: 0, recus: 0 }), now = maintenantLocal();
  (S.prisesOcc || []).filter(estRenfort).forEach(p => { if (`${p.date}T${p.fin}` > now) return; const w = poidsCreneau(p.debut, p.fin); g(p.remplacantId).donnes++; g(p.remplacantId).hDonnees += w; if (p.absentId) g(p.absentId).recus++; });
  return T;
}
// 08/12 (Hanan) : tuiles chiffrées qui ouvrent chacune une page (flèche ← pour revenir), plus de longue page qui défile.
// #/renforts → tuiles · /classes → les classes renforcées · /c/<id> → les créneaux d'une classe · /libres → toutes les places libres · /historique ; les collègues : #/relais (page commune avec les absences)
function pageRenforts() {
  majCompteurRenforts();
  const [, , sous = '', arg = ''] = (location.hash || '').split('/');
  setTitle('Renfort', `<button class="btn primary" onclick="demanderRenfort()">+ Demander un renfort</button>`);
  const now = maintenantLocal(), act = renfortsActifs().slice().sort((x, y) => (x.debut || '').localeCompare(y.debut || ''));
  let aPourvoir = 0, prises = 0; assurerStyleRV(); const LIBRES = [], RESUME = {};
  const cartes = act.map(rf => { const a = rf.aeshId ? aesh(rf.aeshId) : null, cl = classeDuRenfort(rf), CR = creneauxDuRenfort(rf);
    let tot = 0, ok = 0;
    const rows = CR.map(x => {
      const passe = `${x.date}T${x.fin}` <= now, commence = `${x.date}T${x.debut}` <= now, pr = prisesRenfortCreneau(rf, x.crId, x.date), reste = Math.max(0, (rf.places || 1) - pr.length), la = aeshDansClasse(x.classe, x.date, x.debut, x.fin);
      if (!passe) { aPourvoir += reste; prises += pr.length; tot += rf.places || 1; ok += Math.min(pr.length, rf.places || 1); }
      const venues = pr.map(p => `<div class="rv-ligne"><span class="rv-p ok" title="${p.parCoordination ? 'Choisie par la coordination' : "Positionnée dans l'appli en ligne"} le ${frDate(String(p.priseLe || '').slice(0, 10))}">✓ ${esc(((aesh(p.remplacantId) || {}).nom || '?'))}</span>${commence ? '' : `<span class="rv-bt no-print"><button class="rv-b" onclick="changerPriseOcc('${esc(p.occId)}')">Changer</button><button class="rv-b x" title="Elle ne vient plus : la place redevient libre" onclick="retirerPriseOcc('${esc(p.occId)}')">Retirer</button></span>`}</div>`).join('');
      const libre = reste && !commence ? `<div class="rv-ligne"><span class="rv-p ${pr.length ? 'warn' : 'bad'}">${reste} place${reste > 1 ? 's' : ''} libre${reste > 1 ? 's' : ''}</span><span class="rv-bt no-print"><button class="rv-b go" onclick="renfortAttribuer('${rf.id}','${esc(x.crId)}','${x.date}')">Choisir</button></span></div>` : (!pr.length && commence ? '<span class="rv-p vide">personne</span>' : '');
      const ligne = avecClasse => `<div class="rv-row${passe ? ' passe' : ''}" id="${avecClasse ? '' : ancreRenfort(rf.id, x.crId, x.date)}">${rvQuand(x.date, x.debut, x.fin)}${avecClasse ? `<a class="rv-cours" href="#/renforts/c/${rf.id}" style="color:inherit;text-decoration:none"><b>${esc(cl)}</b><span>${esc(x.matiere || '')}${x.salle ? ' · salle ' + esc(x.salle) : ''}</span></a>` : `<div class="rv-cours"><b>${esc(x.matiere || '—')}</b>${x.salle ? `<span>salle ${esc(x.salle)}</span>` : ''}</div>`}<div class="rv-who">${la.length ? la.map(y => `<span class="rv-p neutre">${esc(y.nom)}</span>`).join('') : '<span class="rv-p vide">—</span>'}</div><div class="rv-etat">${venues}${libre}</div><div class="no-print">${commence ? '' : `<button class="rv-x" title="Retirer ce créneau du renfort" onclick="renfortRetirerCreneau('${rf.id}','${esc(x.crId)}','${x.date}')">✕</button>`}</div></div>`;
      if (reste && !commence) LIBRES.push({ k: x.date + x.debut, html: ligne(true) });
      return ligne(false); }).join('');
    const pc = tot ? Math.round(100 * ok / tot) : 0;
    return `<div class="rv-card rf" id="rf-${rf.id}" style="--rv-cols:165px minmax(120px,1fr) minmax(120px,1fr) minmax(250px,1.5fr) 30px"><div class="rv-head"><div class="rv-ico">${PICTO_RENFORT}</div><div class="rv-titre"><h2>${esc(cl)}</h2><div class="rv-chips"><span class="rv-chip fort">${esc(rf.motif)}</span><span class="rv-chip">📅 ${periodeRenfort(rf)}</span><span class="rv-chip">👥 ${rf.places || 1} par créneau</span>${a ? `<span class="rv-chip">par ${esc(a.nom)}</span>${absente(a) ? '<span class="rv-chip rouge">absente</span>' : ''}` : ''}${tot ? `<span class="rv-chip">${ok}/${tot} pourvu${ok > 1 ? 's' : ''}</span>` : ''}</div></div>
      <div class="rv-acts no-print"><button class="rv-b go" onclick="prevenirRenfort('${rf.id}')">✉ Prévenir</button><button class="rv-b" onclick="demanderRenfort('','${rf.id}')">Modifier</button><button class="rv-b x" onclick="terminerRenfort('${rf.id}')">Arrêter</button></div></div>
      <div class="rv-barre"><i style="width:${pc}%"></i></div>
      ${rf.note ? `<div class="rv-note">💬 ${esc(rf.note)}</div>` : ''}
      ${rows ? `<div class="rv-cols"><span>Quand</span><span>Cours</span><span title="D'après l'emploi du temps : l'élève peut être absent">Prévue(s) selon l'EDT</span><span>Renfort</span><span></span></div>${rows}` : '<div class="rv-vide">Aucun créneau : clique sur Modifier.</div>'}</div>`; });
  act.forEach((rf, i) => { RESUME[rf.id] = cartes[i]; });
  const anciens = (S.renforts || []).filter(rf => !act.includes(rf)).sort((x, y) => (y.debut || '').localeCompare(x.debut || '')).slice(0, 40);
  const histo = anciens.map(rf => { const a = rf.aeshId ? aesh(rf.aeshId) : null, P = prisesRenfort(rf).filter(p => `${p.date}T${p.fin}` <= now), noms = [...new Set(P.map(p => prenomA(p.remplacantId)))];
    return `<tr><td>${esc(classeDuRenfort(rf))}${a ? ' <span class="small muted">(' + esc(a.nom) + ')</span>' : ''}</td><td>${esc(rf.motif)}</td><td>${periodeRenfort(rf)}${rf.clos ? ' <span class="pill neutral">arrêté</span>' : ''}</td><td>${noms.length ? esc(noms.join(', ')) + ` <span class="small muted">(${P.length} créneau${P.length > 1 ? 'x' : ''})</span>` : '<span class="muted">personne</span>'}</td><td class="no-print" style="text-align:right"><button class="btn sm ghost" onclick="supprimerRenfort('${rf.id}')" title="Effacer de l'historique">✕</button></td></tr>`; }).join('');
  const st = statsRenforts(), lignesSt = sortAesh(equipe()).filter(a => st[a.id]).map(a => { const s2 = st[a.id]; return `<tr><td><span class="dot" style="background:${couleurAesh(a)}"></span> ${esc(a.nom)}</td><td class="num">${s2.donnes || '—'}</td><td class="num">${s2.hDonnees ? hf(s2.hDonnees) : '—'}</td><td class="num">${s2.recus || '—'}</td></tr>`; }).join('');
  const nbQui = new Set((S.prisesOcc || []).filter(p => estRenfort(p) && `${p.date}T${p.fin}` > now).map(p => p.remplacantId)).size;
  if (sous === 'c') { const rf = (S.renforts || []).find(x => x.id === arg); setTitle('Renfort · ' + (rf ? classeDuRenfort(rf) : '?'), `<button class="btn primary" onclick="demanderRenfort()">+ Demander un renfort</button>`);
    $('#page').innerHTML = rf && RESUME[rf.id] ? RESUME[rf.id] : '<div class="empty">Ce renfort est terminé. <a href="#/renforts/historique">Voir les renforts terminés</a></div>'; return; }
  if (sous === 'classes') { setTitle('Renforts en cours', `<button class="btn primary" onclick="demanderRenfort()">+ Demander un renfort</button>`);
    $('#page').innerHTML = act.map(rf => { const CR = creneauxDuRenfort(rf).filter(x => `${x.date}T${x.fin}` > now), tot = CR.length * (rf.places || 1), ok = CR.reduce((t, x) => t + Math.min(prisesRenfortCreneau(rf, x.crId, x.date).length, rf.places || 1), 0), pc = tot ? Math.round(100 * ok / tot) : 0, a = rf.aeshId ? aesh(rf.aeshId) : null;
      return `<a class="rv-card rf rv-lien" href="#/renforts/c/${rf.id}"><div class="rv-head"><div class="rv-ico">${PICTO_RENFORT}</div><div class="rv-titre"><h2>${esc(classeDuRenfort(rf))}</h2><div class="rv-chips"><span class="rv-chip fort">${esc(rf.motif)}</span><span class="rv-chip">📅 ${periodeRenfort(rf)}</span>${a ? `<span class="rv-chip">par ${esc(a.nom)}</span>` : ''}<span class="rv-chip ${ok < tot ? 'rouge' : ''}">${ok}/${tot} pourvu${ok > 1 ? 's' : ''}</span></div></div><span class="rv-fl">›</span></div><div class="rv-barre"><i style="width:${pc}%"></i></div></a>`; }).join('') || '<div class="empty">Aucun renfort en cours.</div>'; return; }
  if (sous === 'libres') { setTitle('Places libres en renfort');
    $('#page').innerHTML = LIBRES.length ? `<div class="rv-card rf" style="--rv-cols:165px minmax(120px,1fr) minmax(120px,1fr) minmax(250px,1.5fr) 30px"><div class="rv-cols"><span>Quand</span><span>Classe</span><span>Prévue(s) selon l'EDT</span><span>Renfort</span><span></span></div>${LIBRES.sort((x, y) => x.k.localeCompare(y.k)).map(o => o.html).join('')}</div>` : '<div class="empty">Aucune place libre 🎉</div>'; return; }
  if (sous === 'historique') { setTitle('Renforts terminés et compteur'); $('#page').innerHTML = `    ${lignesSt ? `<div class="card" style="margin-top:14px"><h2>Compteur des renforts <span class="small muted">déjà faits</span></h2><table class="t compact"><thead><tr><th>AESH</th><th class="num">Renforts donnés</th><th class="num">Heures données</th><th class="num">Renforts demandés</th></tr></thead><tbody>${lignesSt}</tbody></table></div>` : ''}
    ${histo ? `<div class="card" style="margin-top:14px"><h2>Renforts terminés</h2><table class="t compact"><thead><tr><th>Classe</th><th>Motif</th><th>Période</th><th>Venues en renfort</th><th class="no-print"></th></tr></thead><tbody>${histo}</tbody></table></div>` : ''}` || '<div class="empty">Rien pour l\'instant.</div>'; return; }
  const anc = (S.renforts || []).length - act.length;
  $('#page').innerHTML = `<div class="rv-tuiles">${rvTuile(act.length, 'renfort' + (act.length > 1 ? 's' : '') + ' en cours', 'info', '#/renforts/classes')}${rvTuile(aPourvoir, 'place' + (aPourvoir > 1 ? 's' : '') + ' libre' + (aPourvoir > 1 ? 's' : ''), aPourvoir ? 'bad' : 'ok', '#/renforts/libres')}${rvTuile(nbQui, 'collègue' + (nbQui > 1 ? 's' : '') + ' en renfort', 'ok', '#/relais')}</div>
    <div class="rv-tuiles petites">${rvTuile('🗂', 'Terminés' + (anc ? ' (' + anc + ')' : '') + ' et compteur', '', '#/renforts/historique')}</div>`;
}
// 08/12 (Hanan) : UNE page par collègue qui centralise ses remplacements ET ses renforts à venir (même page depuis Absences et Renfort).
// #/relais → les collègues qui remplacent ou viennent en renfort · #/relais/<id> → sa page
function relaisDe(aid) {
  const now = maintenantLocal(), out = [];
  (S.prisesOcc || []).filter(p => p.remplacantId === aid && `${p.date}T${p.fin}` > now).forEach(p => {
    if (estRenfort(p)) { const rf = renfortDePrise(p), o = renfortDeOcc(p.occId), x = rf && creneauxDuRenfort(rf).find(y => y.crId === o.crId && y.date === o.date);
      out.push({ type: 'rf', date: p.date, debut: p.debut, fin: p.fin, quoi: rf ? classeDuRenfort(rf) : '?', detail: `${x && x.matiere ? x.matiere : ''}${x && x.salle ? ' · salle ' + x.salle : ''}`, lien: rf ? '#/renforts/c/' + rf.id : '#/renforts', p }); }
    else { const c = S.creneaux.find(y => y.id === p.creneauId), e = c && eleve(c.eleveId);
      out.push({ type: 'ab', date: p.date, debut: p.debut, fin: p.fin, quoi: e ? `${e.nom} ${e.prenom}` : '?', detail: `${e ? e.classe : ''}${c && sansNomEleve(c.matiere) ? ' · ' + sansNomEleve(c.matiere) : ''} · pour ${prenomA(p.absentId)}`, lien: '#/absences/a/' + p.absentId, p }); } });
  (S.absences || []).filter(ab => ab.ouvert).forEach(ab => creneauxACouvrir(ab.aeshId).filter(cr => cr.remplacantId === aid).forEach(cr => { const e = eleve(cr.eleveId);
    datesAVenir(cr).forEach(dt => { if (out.some(o => o.type === 'ab' && o.date === dt && o.debut === cr.debut)) return;
      out.push({ type: 'ab', date: dt, debut: cr.debut, fin: cr.fin, quoi: e ? `${e.nom} ${e.prenom}` : '?', detail: `${e ? e.classe : ''}${sansNomEleve(cr.matiere) ? ' · ' + sansNomEleve(cr.matiere) : ''} · pour ${prenomA(ab.aeshId)}`, lien: '#/absences/a/' + ab.aeshId }); }); }));
  return out.sort((x, y) => (x.date + x.debut).localeCompare(y.date + y.debut));
}
function pageRelais() {
  assurerStyleRV(); const [, , arg = ''] = (location.hash || '').split('/');
  if (arg) { const a = aesh(arg); setTitle(a ? a.nom : 'Collègue'); if (!a) { $('#page').innerHTML = '<div class="empty">Collègue introuvable.</div>'; return; }
    const R = relaisDe(a.id), nR = R.filter(o => o.type === 'rf').length, nA = R.length - nR, now = maintenantLocal();
    $('#page').innerHTML = `<div class="rv-card" style="--rv:${couleurAesh(a)};--rv-soft:#F4F6F9;--rv-cols:165px 130px minmax(140px,1fr) minmax(140px,1fr) auto"><div class="rv-head"><div class="rv-ico" style="background:${couleurAesh(a)}">${rvInitiales(a.nom)}</div><div class="rv-titre"><h2><a href="#/aesh/${a.id}">${esc(a.nom)}</a></h2><div class="rv-chips"><span class="rv-chip" style="background:#FDF3E1">🔁 ${nA} remplacement${nA > 1 ? 's' : ''}</span><span class="rv-chip" style="background:#E2F4F1">➕ ${nR} renfort${nR > 1 ? 's' : ''}</span><span class="rv-chip">à venir</span></div></div></div>
      ${R.length ? `<div class="rv-cols"><span>Quand</span><span>Type</span><span>Où</span><span>Détail</span><span></span></div>` + R.map(o => `<div class="rv-row">${rvQuand(o.date, o.debut, o.fin)}<div><span class="rv-p ${o.type === 'rf' ? 'ok' : 'warn'}" style="${o.type === 'rf' ? 'background:#E2F4F1;color:#137366' : ''}">${o.type === 'rf' ? '➕ Renfort' : '🔁 Remplacement'}</span></div><a class="rv-cours" href="${o.lien}" style="color:inherit;text-decoration:none"><b>${esc(o.quoi)}</b></a><div class="rv-cours"><span>${esc(o.detail)}</span></div><div class="rv-bt no-print">${o.p && `${o.date}T${o.debut}` > now ? `<button class="rv-b" onclick="changerPriseOcc('${esc(o.p.occId)}')">Changer</button><button class="rv-b x" onclick="retirerPriseOcc('${esc(o.p.occId)}')">Retirer</button>` : ''}</div></div>`).join('') : '<div class="rv-vide">Rien de prévu pour l\'instant.</div>'}</div>`; return; }
  setTitle('Qui remplace, qui renforce');
  const L = sortAesh(equipe()).map(a => ({ a, R: relaisDe(a.id) })).filter(o => o.R.length);
  $('#page').innerHTML = L.map(({ a, R }) => { const nR = R.filter(o => o.type === 'rf').length, nA = R.length - nR, pro = R[0];
    return `<a class="rv-card rv-lien" href="#/relais/${a.id}" style="--rv:${couleurAesh(a)};--rv-soft:#fff"><div class="rv-head"><div class="rv-ico" style="background:${couleurAesh(a)}">${rvInitiales(a.nom)}</div><div class="rv-titre"><h2>${esc(a.nom)}</h2><div class="rv-chips">${nA ? `<span class="rv-chip" style="background:#FDF3E1">🔁 ${nA} remplacement${nA > 1 ? 's' : ''}</span>` : ''}${nR ? `<span class="rv-chip" style="background:#E2F4F1">➕ ${nR} renfort${nR > 1 ? 's' : ''}</span>` : ''}<span class="rv-chip">prochain : ${dateCourte(pro.date)} ${hh(pro.debut)}</span></div></div><span class="rv-fl">›</span></div></a>`; }).join('') || '<div class="empty">Personne ne remplace ni ne renforce pour l\'instant.</div>';
}

/* ====================== SEGPA / ULIS ====================== */
function pageDispositifs() {
  setTitle('SEGPA / ULIS');
  const notif = e => e.statut === 'Notifié';
  const bloc = D => {
    const A = sortAesh(equipe().filter(a => a.dispositif === D)), E = sortEleves(S.eleves.filter(e => isActive(e) && dispositifDe(e) === D));
    const versE = (a, pred) => affOfAesh(a).filter(x => pred(eleve(x.eleveId))).reduce((t, x) => t + (x.heures || 0), 0);
    const q = A.filter(a => !a.longueDuree).reduce((t, a) => t + (a.quotite || 0), 0);
    const coll = A.filter(a => !a.longueDuree).reduce((t, a) => t + (a.heuresAutres || 0), 0);
    const auxEl = A.filter(a => !a.longueDuree).reduce((t, a) => t + versE(a, e => dispositifDe(e) === D), 0);
    const ord = A.filter(a => !a.longueDuree).reduce((t, a) => t + capaciteOrdinaire(a), 0);
    const En = E.filter(notif), hn = En.reduce((t, e) => t + (e.heures || 0), 0);
    const sansNotif = q - ord - hn, ulis = D === 'ULIS';
    const kpi = (v, l, k = '') => `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
    return `<div class="card" style="margin-bottom:14px"><h2>${D}</h2>
      <div class="kpis" style="margin-bottom:12px">${kpi(hf(q), 'quotité des AESH ' + D + ' / semaine', 'indiv')}${kpi(En.length + ' <span class="small">(' + En.filter(e => e.type === 'Individuel').length + ' indiv. · ' + En.filter(e => e.type === 'Mutualisé').length + ' mutu.)</span>', 'élèves notifiés')}${kpi(hf(hn), 'heures notifiées de ces élèves')}${ulis ? kpi(hf(coll), 'heures collectives ULIS') : ''}${ord ? kpi(hf(ord), 'heures pour la voie ordinaire (comptées dans la Synthèse)', 'ok') : ''}${ulis ? '' : kpi(hf(Math.max(0, sansNotif)), 'heures AESH sans élève notifié en face', sansNotif > 0 ? 'warn' : 'ok')}</div>
      <h3 style="margin:0 0 6px">AESH</h3><div class="table-wrap"><table class="t compact"><thead><tr><th>AESH</th><th class="num">Quotité</th><th class="num">Heures collectives</th><th class="num">Heures aux élèves ${D}</th><th class="num">Heures pour la voie ordinaire</th><th>Statut</th></tr></thead><tbody>
      ${A.map(a => `<tr class="row" onclick="location.hash='#/aesh/${a.id}'"><td><b>${esc(a.nom)}</b></td><td class="num">${hf(a.quotite)}</td><td class="num">${hf(a.heuresAutres)}</td><td class="num">${hf(versE(a, e => dispositifDe(e) === D))}</td><td class="num">${hf(capaciteOrdinaire(a))}</td><td>${a.longueDuree ? '<span class="pill neutral">arrêt longue durée (non compté)</span>' : absente(a) ? '<span class="pill warn">' + esc(a.statut) + '</span>' : '<span class="pill ok">Actif</span>'}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">Aucune AESH rattachée au dispositif ${D} (champ « Dispositif » de la fiche AESH).</td></tr>`}</tbody></table></div>
      <h3 style="margin:14px 0 6px">Élèves</h3><div class="table-wrap"><table class="t compact"><thead><tr><th>Élève</th><th>Classe</th><th>Type</th><th>Statut du dossier MDPH</th><th class="num">Heures notifiées</th><th class="num">Heures attribuées</th><th>AESH</th></tr></thead><tbody>
      ${E.map(e => `<tr class="row" onclick="location.hash='#/eleves/${e.id}'"><td><b>${esc(e.nom)}</b> ${esc(e.prenom)}</td><td>${esc(e.classe)}</td><td><span class="pill ${e.type === 'Individuel' ? 'indiv' : 'mutu'}">${e.type}</span></td><td><span class="pill ${notif(e) ? 'ok' : isPending(e) ? 'warn' : 'neutral'}">${esc(statutTxt(e))}</span></td><td class="num">${hf(e.heures)}</td><td class="num">${hf(couvertes(e))}</td><td>${affOf(e).filter(x => x.heures > 0).map(x => esc(aesh(x.aeshId)?.nom || '') + ' (' + hf(x.heures) + ')').join(', ') || '<span class="muted">—</span>'}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Aucun élève.</td></tr>'}</tbody></table></div>
      ${D === 'SEGPA' ? '<p class="small muted" style="margin:10px 0 0">Rappel : en SEGPA, l\'accompagnement collectif n\'est autorisé qu\'en 6e et en 3e.</p>' : ''}</div>`;
  };
  $('#page').innerHTML = `<p class="small muted" style="margin:0 0 12px">Ces élèves et ces AESH ne sont pas comptés dans la Synthèse (sauf les heures que les AESH du dispositif donnent à des élèves en voie ordinaire). Les AESH ULIS comptent dans la Synthèse pour leur part en voie ordinaire (quotité − heures collectives ULIS, ex. 26 − 16 = 10 h), avec leurs élèves ordinaires. « Heures sans élève notifié en face » (SEGPA) = quotité − heures notifiées des élèves SEGPA − heures pour la voie ordinaire.</p>${DISPOSITIFS.slice().reverse().map(bloc).join('')}`;
}

/* ====================== ROUTER ====================== */
const routes = {
  questions: pageQuestions, evals: pageEvals, urgences: pageUrgences, ess: pageEss, conseils: pageConseils, absences: pageAbsences, renforts: pageRenforts, outils: () => pageOutilsCockpit(), relais: pageRelais, synthese: pageSynthese, planning: pagePlanning, classes: pageClasses, eleves: pageEleves, aesh: pageAesh,
  affectation: pageAffectation, dossiers: pageDossiers, archives: pageArchives, bibliotheque: pageBibliotheque, parametres: pageParametres, reperes: pageReperes, pps: pagePPS, 'synthese-aesh': pageSyntheseAesh, detail: pageDetail, alertes: pageAlertes, dispositifs: pageDispositifs
};
const view = { planning: 'classe', planningSite: '', elevesFilter: {}, sort: 'classe', aeshSite: '', classeSite: '', aeshFicheType: '', semaine: '', alerteCat: '' };
window.toggleMenu = v => document.body.classList.toggle('menu-open', typeof v === 'boolean' ? v : !document.body.classList.contains('menu-open'));
window.addEventListener('hashchange', () => { try { localStorage.setItem('cockpit-derniere-page', JSON.stringify({ h: location.hash, t: Date.now() })); } catch (e) { } });
let premierRendu = true;
// Ordre des lignes figé tant qu'on reste sur la même page (une ligne ne change plus de place quand on modifie ses heures).
// L'ordre normal revient quand on rouvre la page.
let ORDRES = {}, dernierHash = null;
function ordreFige(cle, items, idDe) {
  const k = (location.hash || '#/synthese') + '|' + cle, prec = ORDRES[k], ids = items.map(idDe);
  if (prec) { const rang = new Map(prec.map((id, i) => [id, i])); const res = items.map((x, i) => [x, rang.has(ids[i]) ? rang.get(ids[i]) : 1e6 + i]).sort((a, b) => a[1] - b[1]).map(a => a[0]); ORDRES[k] = res.map(idDe); return res; }
  ORDRES[k] = ids; return items;
}
const signatureChamp = x => [x.tagName, 'name', 'id', 'onchange', 'oninput', 'onblur', 'placeholder', 'data-af', 'type'].map(k => k === x.tagName ? k : (x.getAttribute(k) || '')).join('§');
function noterPage() {
  const page = $('#page'), main = document.querySelector('.main'), a = document.activeElement;
  const st = { y: window.scrollY, x: window.scrollX, p: page ? page.scrollTop : 0, m: main ? main.scrollTop : 0, tw: [...document.querySelectorAll('#page .table-wrap')].map(t => [t.scrollTop, t.scrollLeft]) };
  if (a && page && page.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
    const sig = signatureChamp(a), L = [...page.querySelectorAll(a.tagName)].filter(x => signatureChamp(x) === sig);
    let sel = null; try { sel = [a.selectionStart, a.selectionEnd]; } catch (e) { }
    st.f = { sig, i: L.indexOf(a), tag: a.tagName, val: a.value, modifie: a.tagName !== 'SELECT' && a.type !== 'checkbox' && a.value !== a.defaultValue, sel, modif: a.dataset.modif };
  }
  return st;
}
function remettrePage(st) {
  const page = $('#page'), main = document.querySelector('.main');
  if (page) page.scrollTop = st.p; if (main) main.scrollTop = st.m; window.scrollTo(st.x, st.y);
  document.querySelectorAll('#page .table-wrap').forEach((t, i) => { if (st.tw[i]) { t.scrollTop = st.tw[i][0]; t.scrollLeft = st.tw[i][1]; } });
  if (!st.f || !page) return;
  const L = [...page.querySelectorAll(st.f.tag)].filter(x => signatureChamp(x) === st.f.sig), el = L[st.f.i] || (L.length === 1 ? L[0] : null);
  if (!el) return;
  if (st.f.modifie) el.value = st.f.val; if (st.f.modif) el.dataset.modif = st.f.modif;
  try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  if (st.f.sel && st.f.sel[0] != null) { try { el.setSelectionRange(st.f.sel[0], st.f.sel[1]); } catch (e) { } }
}
function render() {
  const memeHash = dernierHash === (location.hash || '#/synthese') && !premierRendu;
  const st = memeHash ? noterPage() : null;
  if (!memeHash) ORDRES = {};
  try { rendre(); } finally { dernierHash = location.hash || '#/synthese'; if (st) remettrePage(st); }
}
// 09/12 (Hanan) : un code couleur par thème, partout (cockpit + appli des collègues) : remplacements/absences vert, renforts orangé foncé,
// 09/12 : renforts orangé, demandes des profs jaune, fiches outils mauve, fiches élèves bleu ; le rouge est réservé aux urgences.
const THEMES = { absences: 'abs', renforts: 'rf', evals: 'ds', fiches: 'fi', urgences: 'urg', outils: 'ot' };
function assurerStyleTheme() {
  if (document.getElementById('style-theme')) return;
  const st = document.createElement('style'); st.id = 'style-theme';
  st.textContent = `
body[data-theme=abs]{--th:#2E8B57;--th-soft:#E3F3E9;--th-f:#1F6B42}body[data-theme=rf]{--th:#EE7A1E;--th-soft:#FDEBDC;--th-f:#B5530A}
body[data-theme=ds]{--th:#E8B820;--th-soft:#FDF5D6;--th-f:#7A5E00}body[data-theme=ot]{--th:#A57BD1;--th-soft:#F1EAF9;--th-f:#6B4A9A}body[data-theme=fi]{--th:#2F6FB3;--th-soft:#E7F0FA;--th-f:#235489}body[data-theme=urg]{--th:#C8443C;--th-soft:#F9E3E1;--th-f:#9E2F28}
body[data-theme] #title{border-left:6px solid var(--th);padding-left:10px;color:var(--th-f)}
body[data-theme] .rv-tuiles .rv-t,body[data-theme] .rv-tuiles .rv-t.ok,body[data-theme] .rv-tuiles .rv-t.bad,body[data-theme] .rv-tuiles .rv-t.warn,body[data-theme] .rv-tuiles .rv-t.info{border-top-color:var(--th);background:var(--th-soft)}
body[data-theme] .rv-tuiles .rv-t .v{color:var(--th-f)!important}body[data-theme] .rv-tuiles.petites .rv-t{background:#fff}
body[data-theme=abs] .rv-p.bad,body[data-theme=rf] .rv-p.bad{background:var(--th);color:#fff}
body[data-theme=ds] #page .kpi,body[data-theme=urg] #page .kpi{border-left-color:var(--th)}body[data-theme=ds] #page .card,body[data-theme=urg] #page .card{border-top:4px solid var(--th)}
body[data-theme] #topactions .btn.primary,body[data-theme] #page .rv-head .btn.primary,body[data-theme=ds] #page .btn.primary{background:var(--th);border-color:var(--th)}
body[data-theme=ds] #topactions .btn.primary,body[data-theme=ds] #page .btn.primary{color:#3A2E00}
#nav a[href="#/absences"] .ico{color:#7FD6A2}#nav a[href="#/renforts"] .ico{color:#FFA25A}#nav a[href="#/evals"] .ico{color:#F5D46A}#nav a[href="#/fiches"] .ico{color:#8CC4F2}`;
  document.head.appendChild(st);
}
function rendre() {
  if (premierRendu) { premierRendu = false; if (!location.hash) { try { const d = JSON.parse(localStorage.getItem('cockpit-derniere-page') || 'null'); if (d && d.h && /^#\/[a-z]/.test(d.h) && Date.now() - d.t < 12 * 3600 * 1000) history.replaceState(null, '', d.h); } catch (e) { } } }
  const hash = location.hash || '#/synthese';
  const [, name, id] = hash.split('/');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#/' + name));
  document.querySelectorAll('#bottombar a').forEach(a => a.classList.toggle('on', a.dataset.r === name)); toggleMenu(false);
  assurerMenuRenfort(); assurerMenuUrgences(); ordonnerMenu(); assurerStyleTheme(); if (THEMES[name]) document.body.dataset.theme = THEMES[name]; else delete document.body.dataset.theme; $('#topactions').innerHTML = ''; majSemSel(); majCompteurAlertes(); majCompteursMenu(); majCompteurRenforts();
  const ss = document.getElementById('savestate'); if (ss && !ss.textContent) ss.textContent = 'Données chargées';
  $('#brand-sub').textContent = (S.etablissement || 'Suivi AESH') + ' · ' + S.annee;
  const bb = document.getElementById('btn-back'); if (bb) bb.style.display = name === 'synthese' || !routes[name] && !(name === 'eleves' || name === 'aesh' || name === 'pps') ? 'none' : ''; // Synthèse = page de départ : pas de bouton retour (08/12)
  const page = $('#page'); page.className = 'page';
  if (name === 'eleves' && id) { ficheEleve(id); bandeauEss(); return allerCible(); }
  if (name === 'aesh' && id) { ficheAesh(id); bandeauEss(); return allerCible(); }
  if (name === 'pps' && id) return pagePPSForm(id);
  if (name === 'outils') { pageOutilsCockpit(id); return; }
  (routes[name] || pageSynthese)();
  bandeauEss(); page.scrollTop = 0; allerCible();
}
// 26/11 : changer de page (bouton Retour, menu) ferme la fenêtre ouverte, qui sinon restait affichée par-dessus la nouvelle page
window.addEventListener('hashchange', () => { const m = document.getElementById('modal'); if (m && m.innerHTML) closeModal(); const r = document.getElementById('recherche-eleve'); if (r) r.remove(); });
window.addEventListener('hashchange', render);
function setTitle(t, actions = '') { $('#title').textContent = t; $('#topactions').innerHTML = actions; }

/* ====================== SYNTHÈSE ====================== */
function pageSynthese() {
  setTitle('Synthèse');
  const g = stats(S.eleves.filter(e => !dispositifDe(e))), r = ressourceOrdinaire();
  const hs = couvertureAnnuelle();
  const al = alertes();
  const kpi = (v, l, k = '', href = '') => href ? `<a href="${href}" class="kpi ${k}" style="text-decoration:none;color:inherit;cursor:pointer"><div class="v">${v}</div><div class="l">${l}</div></a>` : `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  // Détail Ordinaire / ULIS / SEGPA sous le total (demande de Hanan du 26/11), toujours dans cet ordre
  // 08/12 : chaque petite case ouvre sa page de détail (#/detail/<base><voie>)
  const rep = (o, u, sg, f = x => x, base = '') => `<div class="rep"><span class="rep-o clic" onclick="${lienDetail(base + 'ord')}"><b>${f(o)}</b>Ordinaire</span><span class="rep-u clic" onclick="${lienDetail(base + 'ulis')}"><b>${f(u)}</b>ULIS</span><span class="rep-s clic" onclick="${lienDetail(base + 'segpa')}"><b>${f(sg)}</b>SEGPA</span></div>`;
  const hU = heuresDispositif('ULIS'), hS = heuresDispositif('SEGPA');
  const classes = S.classes.slice().sort(cmpClasse).map(c => { const s = stats(elevesDe(c)); return { l: c.nom, h: '#/classes', segs: [{ v: s.couv, c: 'var(--ok)', t: 'couvert' }, { v: Math.max(0, s.reste), c: 'var(--bad)', t: 'reste' }, { v: s.prev, c: 'var(--warn)', t: 'prévisionnel' }], right: `${s.n} élève${s.n > 1 ? 's' : ''}` }; }).filter(x => x.right !== '0 élèves');
  const aeshRows = sortAesh(equipe()).map(a => { const c = charge(a); return { l: a.nom, h: '#/aesh/' + a.id, max: a.quotite || 0, segs: [{ v: c.ind, c: 'var(--indiv)', t: 'individuel' }, { v: c.mut, c: 'var(--mutu)', t: 'mutualisé' }, ...(c.autres ? [{ v: c.autres, c: '#8A93A6', t: 'collectif' }] : []), ...(c.coordo ? [{ v: c.coordo, c: COULEUR_COORDO, t: 'coordo' }] : [])], right: a.quotite == null ? '? h' : `${hf(c.tot)} / ${a.quotite}` }; });
  const aeshResteRows = sortAesh(equipe()).filter(a => a.quotite != null && !absente(a) && charge(a).reste > 0).sort((p, q) => charge(q).reste - charge(p).reste).map(a => { const c = charge(a); return { l: a.nom, h: '#/aesh/' + a.id, max: a.quotite, segs: [{ v: c.reste, c: 'var(--ok)', t: 'reste à combler' }], right: `${hf(c.reste)} à combler` }; });
  const bySite = lignesParSite().map(x => { const st = x.st, b = x.total || x.sous ? 'font-weight:700;' : ''; return `<tr class="ps-${x.k || 't'}" style="${b}${x.total ? 'border-top:2px solid var(--line2)' : ''}"><td>${x.k ? `<span class="dot" style="background:${x.k === 'o' ? '#C2477D' : x.k === 'u' ? '#3BA7D9' : '#8B5A2B'}"></span>` : ''}${x.sous || x.total ? x.l : esc(x.l)}${x.note ? ` <span class="small muted" style="font-weight:400">(${x.note})</span>` : ''}</td><td class="num">${st.n}</td><td class="num">${st.ind}</td><td class="num">${st.mut}</td><td class="num">${st.pending}</td><td class="num">${hf(st.cible)}</td><td class="num">${hf(st.couv)}</td><td class="num ${st.reste > 0 ? 'bad' : ''}">${hf(st.reste)}</td><td class="num">${x.n}</td><td class="num">${hf(x.vol)}</td><td class="num" style="color:${x.dispo == null ? 'var(--muted)' : x.dispo < 0 ? 'var(--bad)' : 'var(--ok)'}">${x.dispo == null ? '—' : hf(x.dispo)}</td></tr>`; }).join('');
  $('#page').innerHTML = `<div class="print-title">Synthèse PAS — ${esc(S.annee)}</div>
  <div class="kpis">
    ${(() => { const f = effectifSuivis(), d = dontDisp(f.segpa, f.ulis), dI = dontDisp(f.segpaI, f.ulisI), dM = dontDisp(f.segpaM, f.ulisM);
      const dl = (cle, html) => `<span class="dt-lien" onclick="${lienDetail('eleves:' + cle + ':tous')}">${html}</span>`;
      const det = [dl('notif', `<b>${f.notifies}</b> notifié${f.notifies > 1 ? 's' : ''} MDPH`), f.renouv ? dl('renouv', `<b>${f.renouv}</b> renouvellement${f.renouv > 1 ? 's' : ''} déposé${f.renouv > 1 ? 's' : ''}`) : '', f.premiere ? dl('premiere', `<b>${f.premiere}</b> 1<sup>re</sup> demande${f.premiere > 1 ? 's' : ''} déposée${f.premiere > 1 ? 's' : ''}`) : '', f.autres ? dl('autres', `<b>${f.autres}</b> dossier${f.autres > 1 ? 's' : ''} à monter / vigilance`) : ''].filter(Boolean).join('');
      return `<a href="#/detail/eleves:tous:tous" class="kpi" style="text-decoration:none;color:inherit;cursor:pointer"><div class="v">${f.n}</div><div class="l">élèves suivis</div>${rep(f.n - f.ulis - f.segpa, f.ulis, f.segpa, x => x, 'eleves:tous:')}<div class="small kpi-det">${det}</div><div class="small muted kpi-note" style="margin-top:4px">Heures SEGPA et heures collectives ULIS hors quota horaire.</div></a>` + kpi(f.ind, 'individuels' + rep(f.ind - f.ulisI - f.segpaI, f.ulisI, f.segpaI, x => x, 'eleves:Individuel:'), 'indiv', '#/detail/eleves:Individuel:tous') + kpi(f.mut, 'mutualisés' + rep(f.mut - f.ulisM - f.segpaM, f.ulisM, f.segpaM, x => x, 'eleves:Mutualisé:'), 'mutu', '#/detail/eleves:Mutualisé:tous'); })()}
    ${kpi(hf(r.vol + hU + hS), 'volume horaire disponible AESH / semaine (hors arrêts longue durée)' + rep(r.vol, hU, hS, hf, 'vol:') + '<div class="small muted kpi-note" style="margin-top:4px">Ordinaire : avec la part ordinaire des AESH ULIS. ULIS / SEGPA : heures des AESH du dispositif pour le dispositif.</div>', 'indiv', '#/detail/vol:tous')}${(() => { const ordAct = S.eleves.filter(e => isActive(e) && !dispositifDe(e)); const hInd = ordAct.filter(e => e.type === 'Individuel').reduce((t, e) => t + (e.heures || 0), 0); const mutE = ordAct.filter(e => e.type === 'Mutualisé'); const nCl = new Set(mutE.map(e => e.classe)).size;
      return `<a href="#/detail/cible:tous" class="kpi" style="text-decoration:none;color:inherit;cursor:pointer"><div class="v">${hf(hs.cible + hU + hS)}</div><div class="l">volume horaire total à couvrir / semaine</div>${rep(hs.cible, hU, hS, hf, 'cible:')}<div class="small kpi-det"><span class="kpi-long">Ordinaire :</span>${'<span class="dt-lien" onclick="' + lienDetail('cible:ind') + '"><span class="kpi-long">dont </span><b>' + hf(hInd) + '</b> <span class="kpi-long">pour les élèves </span>en individuel<span class="kpi-long"> (quotités notifiées)</span></span>'}${'<span class="dt-lien" onclick="' + lienDetail('cible:mut') + '"><span class="kpi-long">dont </span><b>' + hf(hs.cible - hInd) + '</b> <span class="kpi-long">pour les </span>mutualisés<span class="kpi-long">, partagées par classe</span></span>'}${nCl ? `<span class="dt-lien" onclick="${lienDetail('classes:mutu')}"><b>${nCl}</b> classe${nCl > 1 ? 's' : ''}<span class="kpi-long"> avec des mutualisés</span>, <b>${mutE.length}</b> élève${mutE.length > 1 ? 's' : ''} mutualisé${mutE.length > 1 ? 's' : ''}</span>` : ''}<span class="muted kpi-note">ULIS / SEGPA : couvertes par les AESH du dispositif.</span></div></a>`; })()}${kpi(hf(hs.couv), 'volume d\'heures déjà attribuées aux AESH sur ces heures à couvrir', hs.reste > 0 ? 'warn' : 'ok', '#/detail/attrib')}
    ${kpi(r.manq ? '?' : hf(r.reste), r.manq ? 'volume d\'heures restant disponible (quotités manquantes)' : 'volume d\'heures restant disponible', r.manq ? 'warn' : (r.reste < 0 ? 'bad' : 'ok'), '#/detail/reste')}
    ${(() => { const n = nbClassesSuivies(), nI = (S.classes || []).filter(seulementIndiv).length, nM = n - nI; return `<div class="kpi" style="cursor:pointer" onclick="allerDetail('classes:tous')"><div class="v">${n}</div><div class="l">classe${n > 1 ? 's' : ''} en voie ordinaire avec au moins un élève suivi</div><div class="rep rep2"><span class="rep-i" onclick="${lienDetail('classes:indiv')}" title="Voir ces classes et leurs élèves"><b>${nI}</b>seulement des individuels</span><span class="rep-m" onclick="${lienDetail('classes:mutu')}" title="Voir ces classes et leurs élèves"><b>${nM}</b>avec des mutualisés</span></div></div>`; })()}
  </div>
  <div class="grid g4 g5" style="margin-bottom:14px">
    ${(() => { const L = equipe().filter(a => !absente(a) && a.quotite != null), C = L.map(a => charge(a)), som = f => C.reduce((t, c) => t + f(c), 0), vol = L.reduce((t, a) => t + a.quotite, 0);
      return `<div class="card"><h2>Volume horaire disponible AESH <span class="small muted">quotités de ${L.length} AESH${equipe().some(absente) ? ' (absentes exclues)' : ''}</span></h2>${donut([{ l: 'Individuel', v: som(c => c.ind), c: 'var(--indiv)' }, { l: 'Mutualisé', v: som(c => c.mut), c: 'var(--mutu)' }, ...(som(c => c.autres) ? [{ l: 'Collectif (ULIS / SEGPA)', v: som(c => c.autres), c: '#8A93A6' }] : []), ...(som(c => c.coordo) ? [{ l: 'Coordo', v: som(c => c.coordo), c: COULEUR_COORDO }] : []), { l: 'Encore disponible', v: som(c => Math.max(0, c.reste || 0)), c: '#E3E7ED' }], 150, hf(vol))}<p class="small muted" style="margin:6px 0 0">Au centre : total des quotités (${hf(vol)}). Heures utilisées : ${hf(som(c => c.tot))}.</p></div>`; })()}
    <div class="card"><h2>Heures par type d'accompagnement <span class="small muted">graphique : voie ordinaire · clic sur un segment pour voir les élèves</span></h2>${donut([{ l: 'Individuel', v: S.eleves.filter(e => isActive(e) && e.type === 'Individuel' && !['SEGPA', 'ULIS'].includes(dispositifDe(e))).reduce((s, e) => s + (e.heures || 0), 0), c: 'var(--indiv)', href: "javascript:gotoElevesType('Individuel')" }, { l: 'Mutualisé', v: S.eleves.filter(e => isActive(e) && e.type === 'Mutualisé' && !['SEGPA', 'ULIS'].includes(dispositifDe(e))).reduce((s, e) => s + (e.heures || 0), 0), c: 'var(--mutu)', href: "javascript:gotoElevesType('Mutualisé')" }, { l: 'Prévisionnel (dossiers)', v: g.prev, c: 'var(--warn)', href: "javascript:gotoElevesStatut(['Dossier renouvellement déposé AESHi','Dossier renouvellement déposé AESHm'])" }])}${tableTypes()}</div>
    <div class="card"><h2>Couverture des élèves <span class="small muted">clic sur un segment pour voir les élèves</span></h2>${donut([{ l: 'Couverts', v: g.n - g.nonCouv - g.partiel - g.adef, c: 'var(--ok)', href: "javascript:gotoElevesCouv(['Couvert','Sur-couvert','Suivi (sans cible)'])" }, { l: 'Partiels', v: g.partiel, c: 'var(--warn)', href: "javascript:gotoElevesCouv('Partiel')" }, { l: 'Non couverts', v: g.nonCouv, c: 'var(--bad)', href: "javascript:gotoElevesCouv('Non couvert')" }, { l: 'Sans cible définie', v: g.adef, c: '#B8C2CE', href: "javascript:gotoElevesCouv('À définir')" }])}</div>
    ${(() => { /* 17/12 : heures données par site (collège avec SEGPA et ULIS, lycée GT, lycée pro), toutes les AESH, arrêts compris */
      const grp = e => ['Collège', 'SEGPA', 'ULIS'].includes(e.site) ? 'Collège' : e.site, h = { 'Collège': 0, 'Lycée GT': 0, 'Lycée Pro': 0 };
      (S.affectations || []).forEach(x => { const e = eleve(x.eleveId), a = aesh(x.aeshId); if (!e || !a || !isActive(e)) return; const k = grp(e); if (k in h) h[k] += +x.heures || 0; });
      const tot = Object.values(h).reduce((t, v) => t + v, 0), pc = v => tot ? Math.round(v / tot * 100) + '\u00a0%' : '—';
      const coul = { 'Collège': '#4C7BD9', 'Lycée GT': '#2E9E8F', 'Lycée Pro': '#E07A3F' };
      return `<div class="card"><h2>Heures données par site <span class="small muted">toutes les AESH, arrêts compris</span></h2>${donut(Object.keys(h).map(k => ({ l: k, v: h[k], c: coul[k], txt: hf(h[k]).replace(' h', '\u00a0h') + ' · ' + pc(h[k]) })), 150, hf(tot).replace(' h', '\u00a0h'))}<p class="small muted" style="margin:6px 0 0">Toutes les AESH et toutes leurs heures sont comptées, arrêts compris. Collège : avec la SEGPA et l’ULIS. Au centre : total des heures données.</p></div>`; })()}
    <div class="card"><h2>Alertes <span class="pill ${al.length ? 'bad' : 'ok'}">${al.length}</span> <a href="#/alertes" class="small" style="font-weight:400">Voir tout →</a></h2><ul class="alerts" style="list-style:none;padding:0;margin:0;max-height:170px;overflow:auto">${al.length ? al.slice(0, 30).map(a => `<li><span class="dot" style="background:var(--${a.k === 'warn' ? 'warn' : 'bad'})"></span><a href="${a.h}" style="text-decoration:none;color:var(--${a.k === 'warn' ? 'warn' : 'bad'})">${esc(a.t)}</a></li>`).join('') : '<li class="muted">Aucune alerte.</li>'}</ul></div>
  </div>
  ${(() => { /* 18/12 (Hanan) : récap « besoins notifiés MDPH / heures AESH », évolutif selon les arrêts. Seuls les élèves notifiés MDPH comptent.
     Donut 1 : toute l'équipe là. Donut 2 : aujourd'hui, les heures des AESH en arrêt sont retirées mais restent visibles en gris (un gris par personne).
     Puis ULIS, SEGPA et heures données par niveau. */
      const hn = v => hf(Math.round(v * 100) / 100).replace(' h', ' h'), pc = (v, t) => !t ? '—' : (v > 0 && Math.round(v / t * 100) === 0) ? 'moins de 1 %' : Math.round(v / t * 100) + ' %';
      const seg = (l, v, c, t) => ({ l, v: Math.max(0, v), c, txt: hn(v) + ' · ' + pc(v, t) });
      const GRIS = ['#5B6472', '#8A93A6', '#B4BBC7', '#3F4652', '#D3D8E0'];
      const notifie = e => e && isActive(e) && e.statut === 'Notifié';
      const eq = equipe(), ordA = eq.filter(a => !a.dispositif), ulisA = eq.filter(a => a.dispositif === 'ULIS'), segA = eq.filter(a => a.dispositif === 'SEGPA');
      const arretOrd = ordA.filter(absente), arretUlis = ulisA.filter(absente);
      /* besoins : élèves notifiés MDPH de la voie ordinaire (heures à couvrir) + coordination */
      const ordE = S.eleves.filter(e => notifie(e) && !dispositifDe(e));
      const nInd = ordE.filter(e => e.type === 'Individuel').reduce((t, e) => t + (e.heures || 0), 0), nMut = ordE.filter(e => e.type === 'Mutualisé').reduce((t, e) => t + (e.heures || 0), 0);
      const nCo = eq.filter(a => !absente(a)).reduce((t, a) => t + (a.heuresCoordo || 0), 0), N = nInd + nMut + nCo;
      /* heures AESH pour la voie ordinaire : quotités des AESH hors dispositif + part ordinaire des AESH ULIS */
      const capA = a => a.dispositif === 'ULIS' ? capaciteOrdinaire(a) : (a.quotite || 0);
      const F = ordA.concat(ulisA).reduce((t, a) => t + capA(a), 0);
      const absents = arretOrd.concat(arretUlis).map((a, i) => ({ a, h: capA(a), c: GRIS[i % GRIS.length] }));
      const G = absents.reduce((t, x) => t + x.h, 0), R = F - G;
      const besoins = t => [seg('Individuels notifiés', nInd, 'var(--indiv)', t), seg('Mutualisés notifiés', nMut, 'var(--mutu)', t), ...(nCo ? [seg('Coordination', nCo, COULEUR_COORDO, t)] : [])];
      const bilan = (cap, t) => cap >= N ? seg('Encore disponible', cap - N, '#E3E7ED', t) : { l: '⚠ Il manque', v: N - cap, c: 'var(--bad)', txt: hn(N - cap) + ' · ' + pc(N - cap, t) };
      const d1 = donut([...besoins(F), bilan(F, F)], 150, hn(F));
      const d2 = donut([...besoins(F), ...absents.map(x => ({ l: x.a.nom + ' (en arrêt)', v: x.h, c: x.c, txt: '−' + hn(x.h) + ' · ' + pc(x.h, F) })), bilan(R, F)], 150, hn(R));
      const barre = (l, v, c, sous) => `<div style="margin:6px 0"><div class="small" style="display:flex;justify-content:space-between;gap:8px"><span>${l}</span><b>${hn(v)}${sous ? ' · ' + sous : ''}</b></div><div style="height:12px;background:#EEF1F5;border-radius:6px;overflow:hidden"><div style="height:100%;width:${Math.min(100, Math.max(F, N) ? v / Math.max(F, N) * 100 : 0)}%;background:${c};border-radius:6px"></div></div></div>`;
      const tx = (cap) => N ? Math.round(cap / N * 100) + ' % des besoins' : '';
      const elevesSansAesh = arretOrd.map(a => ({ a, L: affOfAesh(a).filter(x => x.heures > 0 && notifie(eleve(x.eleveId)) && !dispositifDe(eleve(x.eleveId))) })).filter(o => o.L.length);
      const binomes = a => [...new Set(affOfAesh(a).flatMap(x => S.affectations.filter(y => y.eleveId === x.eleveId && y.aeshId !== a.id && !absente(aesh(y.aeshId) || {})).map(y => (aesh(y.aeshId) || {}).nom)).filter(Boolean))];
      const cRecap = `<div class="card" style="margin-bottom:14px"><h2>Récap : besoins des élèves notifiés MDPH et heures AESH <span class="small muted">voie ordinaire · ULIS et SEGPA à part, en dessous</span></h2>
        <div class="grid g3" style="align-items:start">
          <div><h3 style="margin:0 0 6px;font-size:14px">1. Si toute l’équipe est là</h3>${d1}<p class="small muted" style="margin:6px 0 0">Au centre : ${hn(F)} = quotités des ${ordA.length} AESH de la voie ordinaire (arrêts compris) + la part ordinaire des AESH ULIS.</p></div>
          <div><h3 style="margin:0 0 6px;font-size:14px">2. Aujourd’hui, avec les arrêts</h3>${d2}<p class="small muted" style="margin:6px 0 0">Au centre : ${hn(R)} vraiment disponibles. En gris : les heures des collègues en arrêt, retirées mais toujours visibles.</p></div>
          <div><h3 style="margin:0 0 6px;font-size:14px">3. Est-ce qu’on couvre les besoins ?</h3>
            ${barre('Besoins des élèves notifiés MDPH', N, 'var(--indiv)')}
            ${barre('Heures AESH, toute l’équipe là', F, 'var(--ok)', tx(F))}
            ${barre('Heures AESH aujourd’hui, avec les arrêts', R, R >= N ? 'var(--ok)' : 'var(--bad)', tx(R))}
            <p class="small" style="margin:8px 0 0;font-weight:600;color:${R >= N ? 'var(--ok)' : 'var(--bad)'}">${R >= N ? `Avec les arrêts, il reste ${hn(R - N)}.` : `Avec les arrêts, il manque ${hn(N - R)} : ce sont les heures que l’équipe absorbe en plus.`}</p>
            ${F >= N ? '' : `<p class="small" style="margin:4px 0 0;font-weight:600;color:var(--bad)">Même toute l’équipe là, il manque ${hn(N - F)}.</p>`}
            ${elevesSansAesh.map(o => `<p class="small muted" style="margin:6px 0 0"><b>${esc(o.a.nom)}</b> (en arrêt) a encore ${o.L.length} élève${o.L.length > 1 ? 's' : ''} notifié${o.L.length > 1 ? 's' : ''} (${hn(o.L.reduce((t, x) => t + (x.heures || 0), 0))}), suivis au coup par coup${binomes(o.a).length ? ' ; binômes : ' + binomes(o.a).map(esc).join(', ') : ''}.</p>`).join('')}
          </div>
        </div></div>`;
      /* ULIS */
      const qU = ulisA.reduce((t, a) => t + (a.quotite || 0), 0), colU = ulisA.reduce((t, a) => t + (a.heuresAutres || 0), 0), ordU = ulisA.reduce((t, a) => t + capaciteOrdinaire(a), 0);
      const idsU = new Set(ulisA.map(a => a.id)), elU = S.eleves.filter(e => notifie(e) && dispositifDe(e) === 'ULIS');
      const hElU = (S.affectations || []).filter(x => idsU.has(x.aeshId) && elU.some(e => e.id === x.eleveId)).reduce((t, x) => t + (+x.heures || 0), 0);
      const cUlis = `<div class="card"><h2>ULIS <span class="small muted">${ulisA.length} AESH : ${ulisA.map(a => esc(a.nom.split(' ')[0]) + ' ' + hn(a.quotite || 0)).join(', ')}</span></h2>${donut([seg('Élèves notifiés de l’ULIS', hElU, 'var(--indiv)', qU), seg('Collectif ULIS', colU - hElU, '#8A93A6', qU), seg('Donné à la voie ordinaire', ordU, 'var(--mutu)', qU)], 150, hn(qU))}<p class="small muted" style="margin:6px 0 0">En ULIS, c’est normal que les collègues donnent des heures au dispositif. Chaque AESH ULIS garde ${ulisA.length ? hn(ordU / ulisA.length) : '—'} pour ses élèves en voie ordinaire : ces ${hn(ordU)} sont comptées avec nous, dans le récap. Le reste (${hn(colU)}) est le temps du dispositif ULIS${elU.length ? `, dont ${hn(hElU)} pour ${elU.map(e => esc(e.nom) + ' ' + esc(e.prenom) + ' (' + esc(e.classe) + ')').join(', ')}` : ''}.</p></div>`;
      /* SEGPA */
      const qS = segA.reduce((t, a) => t + (a.quotite || 0), 0), idsS = new Set(segA.map(a => a.id)), elS = S.eleves.filter(e => notifie(e) && dispositifDe(e) === 'SEGPA');
      const hElS = (S.affectations || []).filter(x => idsS.has(x.aeshId) && elS.some(e => e.id === x.eleveId)).reduce((t, x) => t + (+x.heures || 0), 0);
      const hOrdS = segA.reduce((t, a) => t + versOrdinaire(a), 0), redis = qS - hElS - hOrdS;
      const cSeg = `<div class="card"><h2>SEGPA <span class="small muted">${segA.length} AESH : ${segA.map(a => esc(a.nom.split(' ')[0]) + ' ' + hn(a.quotite || 0)).join(', ')}</span></h2>${donut([seg(`${elS.length} élève${elS.length > 1 ? 's' : ''} notifié${elS.length > 1 ? 's' : ''} MDPH couvert${elS.length > 1 ? 's' : ''}`, hElS, 'var(--ok)', qS), ...(hOrdS ? [seg('Donné à la voie ordinaire', hOrdS, 'var(--mutu)', qS)] : []), seg('Redistribué aux élèves non notifiés (classes SEGPA)', redis, 'var(--bad)', qS)], 150, hn(qS))}<p class="small muted" style="margin:6px 0 0">Les élèves de SEGPA ne sont pas en voie ordinaire avec nous. Élèves de SEGPA notifiés MDPH : ${elS.map(e => esc(e.nom) + ' ' + esc(e.prenom) + ' (' + esc(e.classe) + ')').join(', ') || 'aucun'}.</p>${redis > 0 ? `<p class="small" style="margin:6px 0 0;color:var(--bad);font-weight:600">⚠ ${hn(redis)} (${pc(redis, qS)}) vont à des élèves sans notification MDPH. Normalement 0 h : on ne suit que les élèves notifiés MDPH.</p>` : ''}</div>`;
      /* Par niveau : heures données aux élèves notifiés de la voie ordinaire ; les heures des AESH en arrêt en gris, à part */
      const NIV = ['6e', '5e', '4e', '3e', '2nde', '1re', 'Tle', 'Lycée pro', 'BTS'], CNIV = ['#4C7BD9', '#2E9E8F', '#7A5CC7', '#D9822B', '#3AA0D8', '#C2558A', '#5E9E3A', '#E07A3F', '#9C7A4A'];
      const nivDe = e => e.site === 'Lycée Pro' ? 'Lycée pro' : /BTS/i.test(e.classe || '') || e.niveau === 'BTS' ? 'BTS' : (e.niveau === '1ère' || e.niveau === '1e') ? '1re' : (e.niveau || '?');
      const hNiv = {}, hAbs = {};
      (S.affectations || []).forEach(x => { const e = eleve(x.eleveId), a = aesh(x.aeshId); if (!notifie(e) || dispositifDe(e) || !a || sortieAesh(a)) return; const h = +x.heures || 0; if (!h) return;
        if (absente(a)) hAbs[a.id] = (hAbs[a.id] || 0) + h; else { const k = nivDe(e); hNiv[k] = (hNiv[k] || 0) + h; } });
      const totNiv = Object.values(hNiv).reduce((t, v) => t + v, 0) + Object.values(hAbs).reduce((t, v) => t + v, 0);
      const autresNiv = Object.keys(hNiv).filter(k => !NIV.includes(k));
      const partsNiv = NIV.concat(autresNiv).filter(k => hNiv[k]).map((k, i) => seg(k, hNiv[k], CNIV[NIV.indexOf(k)] || '#999', totNiv)).concat(Object.keys(hAbs).map((id, i) => ({ l: (aesh(id) || {}).nom + ' (en arrêt)', v: hAbs[id], c: GRIS[i % GRIS.length], txt: hn(hAbs[id]) + ' · ' + pc(hAbs[id], totNiv) })));
      const cNiv = `<div class="card"><h2>Heures données par niveau <span class="small muted">élèves notifiés MDPH · collège, lycée, lycée pro</span></h2>${donut(partsNiv, 150, hn(totNiv))}<p class="small muted" style="margin:6px 0 0">Pourcentages sur le total de nos heures données (${hn(totNiv)}). En gris : les heures encore notées chez une collègue en arrêt. ULIS et SEGPA à part.</p></div>`;
      return cRecap + `<div class="grid g3" style="margin-bottom:14px">${cUlis + cSeg + cNiv}</div>`; })()}
  <div class="grid g2" style="margin-bottom:14px">
    <div class="card"><h2>Heures par classe <span class="small muted">vert = couvert · rouge = reste · orange = prévisionnel</span></h2><div style="max-height:360px;overflow:auto">${hbars(classes, { lw: 110 })}</div></div>
    <div class="card"><h2>Charge des AESH <span class="small muted">violet = individuel · vert = mutualisé · trait = quotité</span></h2><div style="max-height:360px;overflow:auto">${hbars(aeshRows, { lw: 110 })}</div></div>
  </div>
  <div class="card" style="margin-bottom:14px"><h2>AESH avec des heures à combler <span class="small muted">clic sur un nom pour ouvrir sa fiche</span></h2>${aeshResteRows.length ? `<div style="max-height:300px;overflow:auto">${hbars(aeshResteRows, { lw: 110 })}</div>` : '<div class="empty">Aucun AESH n\'a de reste disponible.</div>'}</div>
  <div class="card"><h2>Par site <span class="small muted">voie ordinaire, puis ULIS collège et SEGPA · ULIS / SEGPA : volume = heures des AESH du dispositif pour le dispositif</span></h2><table class="t"><thead><tr><th>Site</th><th class="num">Suivis</th><th class="num">Indiv.</th><th class="num">Mutu.</th><th class="num">Dossiers</th><th class="num">Cibles</th><th class="num">Couvertes</th><th class="num">Reste</th><th class="num">AESH</th><th class="num">Volume AESH</th><th class="num">Dispo</th></tr></thead><tbody>${bySite}</tbody></table></div>`;
}
/* ====================== SYNTHÈSE : PAGE DE DÉTAIL DE CHAQUE CHIFFRE (demande de Hanan du 08/12) ======================
   Chaque chiffre de la Synthèse ouvre #/detail/<clé> : liste des élèves (NOM Prénom, classe, regroupés par classe), AESH et heures.
   Toujours dans l'ordre Ordinaire / ULIS / SEGPA, individuels avant mutualisés. */
window.allerDetail = cle => { location.hash = '#/detail/' + cle; };
const lienDetail = cle => `event.preventDefault();event.stopPropagation();allerDetail('${cle}')`;
function ensemblesSuivis() {
  const act = S.eleves.filter(isActive);
  return { ord: act.filter(e => !dispositifDe(e)), ulis: act.filter(e => dispositifDe(e) === 'ULIS' && e.statut === 'Notifié'), segpa: act.filter(e => dispositifDe(e) === 'SEGPA' && e.statut === 'Notifié') };
}
const VOIES = [['ord', 'Voie ordinaire', '#C2477D'], ['ulis', 'ULIS collège', '#3BA7D9'], ['segpa', 'SEGPA', '#8B5A2B']];
const triEleves = (p, q) => { const cp = (S.classes || []).find(c => c.nom === p.classe), cq = (S.classes || []).find(c => c.nom === q.classe);
  return (cp && cq ? cmpClasse(cp, cq) : 0) || String(p.classe || '').localeCompare(String(q.classe || ''), 'fr') || (p.type === q.type ? 0 : p.type === 'Individuel' ? -1 : 1) || String(p.nom).localeCompare(String(q.nom), 'fr') || String(p.prenom).localeCompare(String(q.prenom), 'fr'); };
// Liste d'élèves regroupés par classe ; avecAttrib : montre heures attribuées / notifiées
function listeElevesDetail(L, opt = {}) {
  if (!L.length) return '<div class="empty">Aucun élève.</div>';
  const parCl = []; L.slice().sort(triEleves).forEach(e => { const g = parCl[parCl.length - 1]; if (g && g.cl === e.classe) g.L.push(e); else parCl.push({ cl: e.classe, L: [e] }); });
  return parCl.map(g => `<div class="dt-classe"><div class="dt-cl">${esc(g.cl || 'Sans classe')} <span class="muted">· ${g.L.length} élève${g.L.length > 1 ? 's' : ''}</span></div>${g.L.map(e => {
    const A = affOf(e).filter(x => x.heures > 0 && aesh(x.aeshId)), c = couvertes(e), cv = couverture(e);
    const aeshTxt = A.length ? A.map(x => `${esc(aesh(x.aeshId).nom)} <b>${hf(x.heures)}</b>`).join(' · ') : '<span style="color:var(--bad)">aucune AESH</span>';
    const h = opt.attrib ? `<b>${hf(c)}</b><span class="muted"> / ${hf(e.heures)}</span>` : `<b>${hf(e.heures)}</b>`;
    return `<a class="dt-el" href="#/eleves/${e.id}"><div class="dt-l1"><span class="dt-nom"><b>${esc(String(e.nom || '').toUpperCase())}</b> ${esc(e.prenom)}</span><span class="dt-h">${h}</span></div>
      <div class="dt-l2"><span class="pill ${e.type === 'Individuel' ? 'indiv' : 'mutu'}">${e.type === 'Individuel' ? 'AESH-I' : 'AESH-M'}</span>${e.statut !== 'Notifié' ? ` <span class="pill warn">${esc(e.statut)}</span>` : ''} <span class="pill ${cv.k}">${esc(cv.l)}</span> <span class="dt-aesh">${aeshTxt}</span></div></a>`; }).join('')}</div>`).join('');
}
function totauxEleves(L, attrib) {
  const nI = L.filter(e => e.type === 'Individuel').length, nM = L.length - nI, h = L.reduce((t, e) => t + (e.heures || 0), 0), c = L.reduce((t, e) => t + couvertes(e), 0);
  return `<div class="dt-tot"><span><b>${L.length}</b> élève${L.length > 1 ? 's' : ''}</span><span><b>${nI}</b> individuel${nI > 1 ? 's' : ''}</span><span><b>${nM}</b> mutualisé${nM > 1 ? 's' : ''}</span><span><b>${hf(h)}</b> notifiées</span><span><b>${hf(c)}</b> attribuées</span></div>`;
}
const sectionVoie = (k, titre, coul, corps) => `<div class="card dt-sec" style="border-top:4px solid ${coul}"><h2 style="margin:0 0 8px">${titre}</h2>${corps}</div>`;
function listeAeshDetail(rows, cols) {
  if (!rows.length) return '<div class="empty">Aucune AESH.</div>';
  return `<table class="t compact dt-t"><thead><tr><th>AESH</th>${cols.map(c => `<th class="num">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="row" onclick="location.hash='#/aesh/${r.a.id}'"><td><b>${esc(r.a.nom)}</b> <span class="small muted">${esc(r.a.site || '')}</span></td>${cols.map(c => { const v = c[1](r); return `<td class="num"${c[2] ? ` style="${c[2](r)}"` : ''}>${v == null ? '—' : hf(v)}</td>`; }).join('')}</tr>`).join('')}</tbody>
  <tfoot><tr style="font-weight:700"><td>Total (${rows.length})</td>${cols.map(c => `<td class="num">${hf(rows.reduce((t, r) => t + (c[1](r) || 0), 0))}</td>`).join('')}</tr></tfoot></table>`;
}
function pageDetail() {
  const cle = decodeURIComponent((location.hash.split('/')[2] || ''));
  const [type, a1 = 'tous', a2 = 'tous'] = cle.split(':');
  const E = ensemblesSuivis(), voiesDe = v => VOIES.filter(x => v === 'tous' || x[0] === v);
  let titre = 'Détail', intro = '', corps = '';
  const filtres = {
    tous: [() => true, 'Élèves suivis'], Individuel: [e => e.type === 'Individuel', 'Élèves en individuel'], 'Mutualisé': [e => e.type === 'Mutualisé', 'Élèves mutualisés'],
    notif: [e => e.statut === 'Notifié', 'Élèves notifiés MDPH'], renouv: [e => /^Dossier renouvellement/.test(e.statut || ''), 'Renouvellements déposés'],
    premiere: [e => /^Dossier 1/.test(e.statut || ''), '1res demandes déposées'], autres: [e => e.statut !== 'Notifié' && !/^Dossier (renouvellement|1)/.test(e.statut || ''), 'Dossiers à monter / vigilance']
  };
  if (type === 'eleves') {
    const [f, lib] = filtres[a1] || filtres.tous; titre = lib + (a2 !== 'tous' ? ' — ' + VOIES.find(x => x[0] === a2)[1] : '');
    const secs = voiesDe(a2).map(([k, t, c]) => ({ k, t, c, L: E[k].filter(f) })).filter(s => s.L.length || a2 !== 'tous');
    const tous = secs.flatMap(s => s.L); intro = totauxEleves(tous);
    corps = secs.map(s => sectionVoie(s.k, `${s.t} <span class="pill neutral">${s.L.length}</span>`, s.c, listeElevesDetail(s.L))).join('');
    if (a2 !== 'ord' && (a2 === 'tous' ? secs.some(s => s.k !== 'ord') : true)) corps += '<p class="small muted">ULIS collège et SEGPA : seuls les élèves notifiés MDPH sont comptés.</p>';
  } else if (type === 'vol') {
    titre = 'Volume horaire disponible AESH' + (a1 !== 'tous' ? ' — ' + VOIES.find(x => x[0] === a1)[1] : '');
    const ok = equipe().filter(a => !a.longueDuree), ld = equipe().filter(a => a.longueDuree);
    const sec = { ord: ok.filter(a => !a.dispositif || capaciteOrdinaire(a) > 0).map(a => ({ a, q: a.quotite, v: a.dispositif ? capaciteOrdinaire(a) : (a.quotite || 0) })),
      ulis: ok.filter(a => a.dispositif === 'ULIS').map(a => ({ a, q: a.quotite, v: Math.max(0, (a.quotite || 0) - capaciteOrdinaire(a)) })),
      segpa: ok.filter(a => a.dispositif === 'SEGPA').map(a => ({ a, q: a.quotite, v: Math.max(0, (a.quotite || 0) - capaciteOrdinaire(a)) })) };
    const tot = voiesDe(a1).reduce((t, [k]) => t + sec[k].reduce((s, r) => s + r.v, 0), 0);
    intro = `<div class="dt-tot"><span><b>${hf(tot)}</b> / semaine</span></div>`;
    corps = voiesDe(a1).map(([k, t, c]) => sectionVoie(k, t, c, listeAeshDetail(sortAesh(sec[k].map(r => r.a)).map(a => sec[k].find(r => r.a === a)), [['Quotité', r => r.q], [k === 'ord' ? 'Pour l\'ordinaire' : 'Pour le dispositif', r => r.v]]))).join('')
      + `<p class="small muted">Ordinaire : quotité des AESH de la voie ordinaire + part ordinaire des AESH ULIS / SEGPA.${ld.length ? ' Non comptées (arrêt longue durée) : ' + ld.map(a => esc(a.nom)).join(', ') + '.' : ''}</p>`;
  } else if (type === 'cible') {
    if (a1 === 'ulis' || a1 === 'segpa') {
      const D = a1 === 'ulis' ? 'ULIS' : 'SEGPA', A = sortAesh(equipe().filter(a => !a.longueDuree && a.dispositif === D)), [, t, c] = VOIES.find(x => x[0] === a1);
      titre = 'Heures à couvrir — ' + t; const L = S.eleves.filter(e => isActive(e) && dispositifDe(e) === D);
      intro = `<div class="dt-tot"><span><b>${hf(heuresDispositif(D))}</b> / semaine</span><span>couvertes par les AESH du dispositif</span></div>`;
      corps = sectionVoie(a1, 'AESH du dispositif', c, listeAeshDetail(A.map(a => ({ a })), [['Quotité', r => r.a.quotite], ['Part ordinaire', r => capaciteOrdinaire(r.a)], ['Pour le dispositif', r => Math.max(0, (r.a.quotite || 0) - capaciteOrdinaire(r.a))]]))
        + sectionVoie(a1, `Élèves du dispositif <span class="pill neutral">${L.length}</span>`, c, listeElevesDetail(L));
    } else {
      const f = a1 === 'ind' ? e => e.type === 'Individuel' : a1 === 'mut' ? e => e.type === 'Mutualisé' : () => true, L = E.ord.filter(f);
      titre = 'Heures à couvrir — voie ordinaire' + (a1 === 'ind' ? ', individuels' : a1 === 'mut' ? ', mutualisés' : '');
      intro = totauxEleves(L);
      corps = (a1 === 'tous' ? ['Individuel', 'Mutualisé'] : [a1 === 'ind' ? 'Individuel' : 'Mutualisé']).map(t => { const l = L.filter(e => e.type === t);
        return sectionVoie('ord', `${t === 'Individuel' ? 'Individuels' : 'Mutualisés'} <span class="pill neutral">${l.length}</span> <span class="small muted">${hf(l.reduce((s, e) => s + (e.heures || 0), 0))}</span>`, t === 'Individuel' ? 'var(--indiv)' : 'var(--mutu)', listeElevesDetail(l)); }).join('');
      if (a1 === 'tous') corps += '<p class="small muted">ULIS / SEGPA : heures couvertes par les AESH du dispositif (cases ULIS et SEGPA de la Synthèse).</p>';
    }
  } else if (type === 'attrib') {
    titre = 'Heures déjà attribuées — voie ordinaire'; const L = E.ord;
    intro = totauxEleves(L, true);
    corps = sectionVoie('ord', 'Heures attribuées / heures notifiées', '#C2477D', listeElevesDetail(L, { attrib: true }));
  } else if (type === 'reste') {
    titre = 'Heures restant disponibles — voie ordinaire';
    const rows = equipe().filter(a => !a.longueDuree).map(a => a.dispositif ? { a, q: capaciteOrdinaire(a), u: versOrdinaire(a) } : { a, q: a.quotite, u: charge(a).tot }).filter(r => r.q != null && !(r.a.dispositif && !r.q)).map(r => ({ ...r, r: (r.q || 0) - r.u })).sort((p, q) => q.r - p.r || nomFamille(p.a).localeCompare(nomFamille(q.a), 'fr'));
    const tot = rows.reduce((t, r) => t + r.r, 0); intro = `<div class="dt-tot"><span><b>${hf(tot)}</b> restant</span></div>`;
    corps = sectionVoie('ord', 'Par AESH (de la plus disponible à la moins disponible)', '#C2477D', listeAeshDetail(rows, [['Quotité ordinaire', r => r.q], ['Attribuées', r => r.u], ['Reste', r => r.r, r => `font-weight:700;color:${r.r < 0 ? 'var(--bad)' : r.r > 0 ? 'var(--ok)' : 'inherit'}`]]))
      + '<p class="small muted">AESH ULIS / SEGPA : seulement leur part en voie ordinaire. Arrêts longue durée non comptés.</p>';
  } else if (type === 'classes') {
    const C = (S.classes || []).filter(c => elevesDe(c).some(e => !dispositifDe(e))).filter(c => a1 === 'indiv' ? seulementIndiv(c) : a1 === 'mutu' ? !seulementIndiv(c) : true).sort(cmpClasse);
    titre = a1 === 'indiv' ? 'Classes avec seulement des individuels' : a1 === 'mutu' ? 'Classes avec des mutualisés' : 'Classes en voie ordinaire avec un élève suivi';
    const L = C.flatMap(c => elevesDe(c).filter(e => !dispositifDe(e)));
    intro = `<div class="dt-tot"><span><b>${C.length}</b> classe${C.length > 1 ? 's' : ''}</span></div>` + totauxEleves(L);
    corps = sectionVoie('ord', 'Élèves par classe', a1 === 'indiv' ? 'var(--indiv)' : a1 === 'mutu' ? 'var(--mutu)' : '#C2477D', listeElevesDetail(L));
  }
  setTitle(titre);
  $('#page').innerHTML = `<div class="no-print dt-haut"><button class="btn sm" onclick="location.hash='#/synthese'">← Synthèse</button></div><div class="print-title">${esc(titre)}</div>${intro}${corps}`;
}
function cmpClasse(a, b) { return SITES.indexOf(a.site) - SITES.indexOf(b.site) || NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau) || a.nom.localeCompare(b.nom); }

/* ====================== PLANNING ====================== */
const RECRES = [['10:00', '10:15'], ['15:45', '16:00']];
// 12/12 (Hanan : « c'est trop criard ») : tous les emplois du temps en pastel, mêmes teintes. Fond = couleur mêlée de blanc,
// liseré à gauche = même couleur un peu plus soutenue, texte gris foncé (lisible, jamais de jaune-brun). La couleur d'origine reste dans les données.
const mixHex = (hex, avec, k) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return hex; const n = parseInt(m[1], 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255], w = avec === 'noir' ? 0 : 255; return '#' + c.map(v => Math.round(v + (w - v) * k).toString(16).padStart(2, '0')).join(''); };
const pastelFond = hex => mixHex(hex, 'blanc', .72), pastelBord = hex => mixHex(hex, 'blanc', .35);
function weekGrid(blocks, big = false, onclickFn = 'editCreneau', conflictIds = null, forceH = null) {
  if (view.semaine) blocks = blocks.filter(b => !b.groupe || b.groupe === view.semaine);
  const H = forceH || (big ? 520 : 150); const per = H / (H1 - H0);
  const hours = PERIODES.map(t => `<span style="top:${(t2m(t) - H0 * 60) / 60 * per}px">${t.replace(':', 'h')}</span>`);
  const recreBlocks = RECRES.map(([deb, fin]) => `<div class="recre" style="top:${(t2m(deb) - H0 * 60) / 60 * per}px;height:${(t2m(fin) - t2m(deb)) / 60 * per}px">${big ? 'récré' : ''}</div>`).join('');
  return `<div class="wk ${big ? 'big' : ''}" style="--h:${H}px"><div class="dh corner">Heures</div>${JOURS.map(j => `<div class="dh">${j}</div>`).join('')}<div class="dh corner">Heures</div>
  <div class="hours" style="--h:${H}px">${hours.join('')}</div>${JOURS.map((j, d) => { const dayBlocks = blocks.filter(b => b.jour === d + 1);
    const byTime = {}; dayBlocks.forEach(b => { const k = b.debut + '|' + b.fin; (byTime[k] = byTime[k] || []).push(b); });
    return `<div class="col" style="--h:${H}px">${recreBlocks}${dayBlocks.map(b => {
    const top = (t2m(b.debut) - H0 * 60) / 60 * per, h = (t2m(b.fin) - t2m(b.debut)) / 60 * per;
    const pair = byTime[b.debut + '|' + b.fin]; const isSplit = pair.length === 2 || !!b.cote;
    const isRight = isSplit && (b.groupe === 'Q2' || (b.groupe !== 'Q1' && pair.indexOf(b) === 1));
    const side = b.cote ? (b.cote === 'd' ? 'left:51%;right:2px' : 'left:2px;right:51%') : isSplit ? (isRight ? 'left:51%;right:2px' : 'left:2px;right:51%') : 'left:2px;right:2px'; // b.cote : moitié imposée (cours Q1 à gauche, Q2 à droite)
    const cf = !isSplit && conflictIds && conflictIds.has(b.id);
    return `<div class="blk ${big ? 'big' : ''}${isSplit ? ' split' : ''}" style="${side};top:${top}px;height:${h - 2}px;background:${pastelFond(b.c)};--c:${pastelBord(b.c)};${cf ? 'outline:3px solid var(--bad);outline-offset:-3px' : ''}${b.remplace ? `opacity:.6;border:2px dashed ${pastelBord(b.c)}` : ''}" title="${esc(b.title)}${cf ? ' ⚠ chevauchement' : ''}" onclick="${onclickFn}('${b.id}')">${cf ? '⚠ ' : ''}${esc(b.label)}${big && b.sub ? `<br><span style="opacity:.85">${esc(b.sub)}</span>` : ''}</div>`; }).join('')}</div>`; }).join('')}<div class="hours" style="--h:${H}px">${hours.join('')}</div></div>`;
}
const crBlock = (cr, mode) => { const e = eleve(cr.eleveId), a = aesh(cr.aeshId); if (!e || !a) return null; const g = cr.groupe ? ` (${cr.groupe})` : ''; const r = mode === 'aesh' && cr.remplacantId ? aesh(cr.remplacantId) : null; const rSuffix = r ? ` → remplacé par ${r.nom}` : ''; return { id: cr.id, jour: cr.jour, debut: cr.debut, fin: cr.fin, groupe: cr.groupe, remplace: !!r, c: classeColor(e.classe), title: `${e.nom} ${e.prenom} (${e.classe}${libDisp(e) ? ', ' + libDisp(e) : ''})${g} · ${a.nom} · ${cr.debut}-${cr.fin}${rSuffix}`, sub: [cr.matiere, cr.salle].filter(Boolean).join(' · '), label: (mode === 'aesh' ? `${e.prenom} ${e.classe}` : mode === 'eleve' ? a.nom : `${ini(a)} · ${e.prenom}`) + g + (r ? ` ↪${ini(r)}` : '') }; };
// Créneaux de coordination d'une AESH (a.coordoCreneaux : [{ jour, debut, fin, groupe }]) : temps de travail, déjà compté
// dans la quotité via heuresCoordo ; affichés en jaune « Coordination » dans ses emplois du temps. Changent chaque année.
const coordoBlocks = a => ((a && a.coordoCreneaux) || []).map((x, i) => ({ id: 'coordo:' + a.id + ':' + i, jour: +x.jour, debut: x.debut, fin: x.fin, groupe: x.groupe || '', c: COULEUR_COORDO, title: `Coordination AESH · ${a.nom} · ${JOURS_LONGS[x.jour - 1] || ''} ${x.debut}-${x.fin}${x.groupe ? ' (' + x.groupe + ')' : ''}`, sub: 'temps de coordination', label: 'Coordination' + (x.groupe ? ` (${x.groupe})` : '') }));
const coordoTxt = a => ((a && a.coordoCreneaux) || []).map(x => `${JOURS_LONGS[x.jour - 1]} ${x.debut}-${x.fin}${x.groupe ? ' ' + x.groupe : ''}`).join(' ; ');
function lireCoordo(txt) { // « mardi 13:00-13:55 ; jeudi 8h10-9h05 Q1 » → liste, ou null si illisible
  const L = []; for (const part of String(txt || '').split(/[;,\n]+/).map(t => t.trim()).filter(Boolean)) {
    const m = part.match(/^(lundi|mardi|mercredi|jeudi|vendredi)\s+(\d{1,2})\s*[h:]\s*(\d{2})\s*(?:-|–|à|a)\s*(\d{1,2})\s*[h:]\s*(\d{2})(?:\s*\(?\s*(Q1|Q2)\s*\)?)?$/i); if (!m) return null;
    const p2 = n => String(n).padStart(2, '0'); const debut = p2(m[2]) + ':' + m[3], fin = p2(m[4]) + ':' + m[5]; if (t2m(fin) <= t2m(debut)) return null;
    L.push({ jour: JOURS_LONGS.indexOf(m[1].toLowerCase()) + 1, debut, fin, ...(m[6] ? { groupe: m[6].toUpperCase() } : {}) }); }
  return L; }
const estCoordoId = id => typeof id === 'string' && id.startsWith('coordo:');
function pagePlanning() {
  setTitle('EDT');
  const classesUtiles = [...new Set(S.creneaux.map(x => eleve(x.eleveId)?.classe).filter(Boolean))].sort();
  const legend = `<div class="legend">${classesUtiles.map(nom => `<span style="white-space:nowrap"><span class="dot" style="background:${pastelBord(classeColor(nom))}"></span>${esc(nom)}</span>`).join('') || '<span class="muted small">Couleur = classe de l\'élève</span>'}</div>`;
  const seg = `<div class="toolbar"><div class="seg">${['classe', 'aesh', 'eleve'].map(m => `<button class="${view.planning === m ? 'on' : ''}" onclick="setView('planning','${m}')">Par ${m === 'aesh' ? 'AESH' : m === 'eleve' ? 'élève' : m}</button>`).join('')}</div>
   <select onchange="setView('planningSite',this.value)"><option value="">Tous les sites</option>${SITES.map(s => `<option ${view.planningSite === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
   <span class="muted small">${S.creneaux.length} créneau${S.creneaux.length > 1 ? 'x' : ''} · consultation seule : clic sur un bloc ouvre la fiche (les modifications se font depuis la fiche élève ou la fiche AESH)</span></div>`;
  let body = '';
  if (!S.creneaux.length) body = `<div class="empty">Aucun créneau. Les créneaux se saisissent depuis la fiche élève ou la fiche AESH.</div>`;
  else if (view.planning === 'classe') {
    body = `<div class="pano">${S.classes.filter(c => !view.planningSite || c.site === view.planningSite).sort(cmpClasse).map(c => {
      const ids = elevesDe(c).map(e => e.id); const bl = S.creneaux.filter(x => ids.includes(x.eleveId)).map(x => crBlock(x, 'classe')).filter(Boolean);
      if (!bl.length) return ''; return `<div class="mini"><div class="h"><b>${esc(c.nom)}</b><span class="small muted">${ids.length} suivi${ids.length > 1 ? 's' : ''} · ${hf(dureeUnique(bl))}</span></div>${weekGrid(bl, false, 'voirFicheCreneau')}</div>`; }).join('')}</div>`;
  } else if (view.planning === 'aesh') {
    body = `<div class="pano">${sortAesh(equipe().filter(a => !view.planningSite || aeshSites(a).has(view.planningSite))).map(a => { const bl = S.creneaux.filter(x => x.aeshId === a.id).map(x => crBlock(x, 'aesh')).filter(Boolean).concat(coordoBlocks(a)); const c = charge(a);
      return `<div class="mini"><div class="h"><b style="white-space:nowrap"><span class="dot" style="background:${couleurAesh(a)}"></span>${esc(a.nom)}</b><span class="small muted">${hf(dureeUnique(bl))} planifiées / ${hf(c.tot)} affectées</span></div>${weekGrid(bl, false, 'voirFicheCreneau')}</div>`; }).join('')}</div>`;
  } else {
    body = `<div class="pano">${sortEleves(S.eleves.filter(e => isActive(e) && (!view.planningSite || e.site === view.planningSite))).map(e => { const bl = S.creneaux.filter(x => x.eleveId === e.id).map(x => crBlock(x, 'eleve')).filter(Boolean); if (!bl.length) return '';
      return `<div class="mini"><div class="h"><b><a href="#/eleves/${e.id}" style="text-decoration:none;color:inherit">${esc(e.nom)} ${esc(e.prenom)}</a> <span class="pill ${e.type === 'Individuel' ? 'indiv' : 'mutu'}">${e.classe}</span></b><span class="small muted">${hf(dureeUnique(bl))} / ${hf(e.heures)}</span></div>${weekGrid(bl, false, 'voirFicheCreneau')}</div>`; }).join('')}</div>`;
  }
  $('#page').innerHTML = `<div class="print-title">Planning — vue par ${view.planning}</div>${seg}${legend}${body}`;
}
window.voirFicheCreneau = id => { if (estCoordoId(id)) { location.hash = '#/aesh/' + id.split(':')[1]; return; } const c = S.creneaux.find(x => x.id === id); if (c) location.hash = view.planning === 'aesh' ? '#/aesh/' + c.aeshId : '#/eleves/' + c.eleveId; };
window.setView = (k, v) => { view[k] = v; render(); };
window.triValidite = () => { view.sort = view.sort === 'validite' ? 'validite-inv' : 'validite'; render(); };
function conflit(aeshId, eleveId, jour, d, f, ignoreId, groupe) {
  return S.creneaux.some(c => c.id !== ignoreId && c.jour === jour && (c.aeshId === aeshId || c.eleveId === eleveId) && t2m(c.debut) < f && t2m(c.fin) > d && semainesSeRecoupent(c, { groupe }));
}
window.proposerCreneaux = async () => {
  if (!(await demander('Générer des créneaux pour les affectations qui n\'en ont pas encore ? (les créneaux existants sont conservés)', { ok: 'Générer' }))) return;
  let n = 0;
  const affs = S.affectations.filter(a => a.heures > 0 && eleve(a.eleveId) && isActive(eleve(a.eleveId)) && aesh(a.aeshId));
  affs.sort((a, b) => b.heures - a.heures);
  for (const a of affs) {
    const done = S.creneaux.filter(c => c.eleveId === a.eleveId && c.aeshId === a.aeshId).reduce((s, c) => s + (t2m(c.fin) - t2m(c.debut)) / 60, 0);
    let rest = a.heures - done; if (rest <= 0) continue;
    const slots = []; for (const h of [8, 10, 14, 9, 13, 15, 11, 16]) for (const j of [1, 2, 4, 5, 3]) slots.push([j, h]);
    for (const [j, h] of slots) {
      if (rest <= 0) break;
      const len = Math.min(2, rest, (h < 12 ? 12 : 17) - h); if (len <= 0) continue;
      const d = h * 60, f = d + len * 60;
      if (conflit(a.aeshId, a.eleveId, j, d, f)) continue;
      S.creneaux.push({ id: uid('k'), eleveId: a.eleveId, aeshId: a.aeshId, jour: j, debut: m2t(d), fin: m2t(f) }); rest -= len; n++;
    }
  }
  commit('planning', `${n} créneaux proposés automatiquement`); toast(`${n} créneaux ajoutés`);
};
window.editCreneau = (id, presets = {}) => {
  if (estCoordoId(id)) { editAesh(id.split(':')[1]); return; } // bloc « Coordination » : se règle dans la fiche AESH
  const c = id ? S.creneaux.find(x => x.id === id) : { jour: 1, debut: '08:00', fin: '10:00', ...presets };
  modal(`<h2>${id ? 'Modifier' : 'Nouveau'} créneau</h2><div class="form-grid">
    <label class="f">Élève<select name="eleveId" onchange="majPropositions()">${sortEleves(S.eleves.filter(isActive)).map(e => `<option value="${e.id}" ${c.eleveId === e.id ? 'selected' : ''}>${esc(e.nom)} ${esc(e.prenom)} — ${e.classe}</option>`).join('')}</select></label>
    <label class="f">AESH<select name="aeshId" onchange="majPropositions()">${equipe().concat(S.aesh.filter(a => a.id === c.aeshId && sortieAesh(a))).map(a => `<option value="${a.id}" ${c.aeshId === a.id ? 'selected' : ''}>${esc(a.nom)}</option>`).join('')}</select></label>
    <label class="f">Jour<select name="jour" onchange="majPropositions()">${JOURS.map((j, i) => `<option value="${i + 1}" ${c.jour === i + 1 ? 'selected' : ''}>${j}</option>`).join('')}</select></label>
    <label class="f">Début<input type="time" name="debut" value="${c.debut}" step="900" onchange="majPropositions()"></label>
    <label class="f">Fin<input type="time" name="fin" value="${c.fin}" step="900" onchange="majPropositions()"></label>
    <label class="f">Semaines<select name="groupe" onchange="majPropositions()"><option value="">Les deux (Q1 + Q2)</option><option value="Q1" ${c.groupe === 'Q1' ? 'selected' : ''}>Q1 seulement</option><option value="Q2" ${c.groupe === 'Q2' ? 'selected' : ''}>Q2 seulement</option></select></label></div>
    <h3 style="margin:14px 0 4px">AESH disponibles pour ce créneau</h3><p class="small muted" style="margin:0 0 6px"><b>Comment lire :</b> vert = convient, orange = possible avec une réserve, rouge = indisponible. Un clic sélectionne l'AESH ; rien n'est jamais bloqué.</p><div id="propositions" class="props"></div>`,
    (d) => {
      const jour = +d.jour, deb = t2m(d.debut), fin = t2m(d.fin);
      if (!d.eleveId || !d.aeshId) { alert('Choisis un élève et une AESH.'); return false; }
      if (!d.debut || !d.fin) { alert('Indique l\'heure de début et l\'heure de fin.'); return false; }
      if (fin <= deb) { alert('L\'heure de fin doit être après le début.'); return false; }
      if (conflit(d.aeshId, d.eleveId, jour, deb, fin, id, d.groupe) && !($('#mform') && $('#mform').dataset.forcer)) { demander('Conflit : l\'AESH ou l\'élève a déjà un créneau à ce moment. Enregistrer quand même ?', { ok: 'Enregistrer quand même' }).then(oui => { const fm = $('#mform'); if (oui && fm) { fm.dataset.forcer = '1'; $('#m-ok').click(); } }); return false; }
      if (id) { Object.assign(c, { eleveId: d.eleveId, aeshId: d.aeshId, jour, debut: d.debut, fin: d.fin }); if (d.groupe) c.groupe = d.groupe; else delete c.groupe; } else S.creneaux.push({ id: uid('k'), eleveId: d.eleveId, aeshId: d.aeshId, jour, debut: d.debut, fin: d.fin, ...(d.groupe ? { groupe: d.groupe } : {}) });
      commit('planning', `Créneau ${id ? 'modifié' : 'ajouté'} : ${eleve(d.eleveId).nom} · ${aesh(d.aeshId).nom} · ${JOURS[jour - 1]} ${d.debut}-${d.fin}`);
    }, id ? () => { S.creneaux = S.creneaux.filter(x => x.id !== id); commit('planning', 'Créneau supprimé'); } : null);
  const fm = document.getElementById('mform'); if (fm) { if (id) fm.dataset.cid = id; majPropositions(); }
};

/* ====================== CLASSES ====================== */
function pageClasses() {
  setTitle('Classes');
  const fI = view.classeFiltre === 'indiv', fM = view.classeFiltre === 'mutu';
  const list = S.classes.filter(c => (!view.classeSite || c.site === view.classeSite) && (!fI || seulementIndiv(c)) && (!fM || avecMutu(c))).sort(cmpClasse);
  $('#page').innerHTML = `<div class="print-title">Classes${fI ? ' — seulement des individuels' : fM ? ' — avec des mutualisés' : ''}</div><div class="toolbar"><div class="seg"><button class="${!view.classeSite ? 'on' : ''}" onclick="setView('classeSite','')">Tous</button>${SITES.map(s => `<button class="${view.classeSite === s ? 'on' : ''}" onclick="setView('classeSite','${s}')">${s}</button>`).join('')}</div>
  <div class="seg"><button class="${!fI && !fM ? 'on' : ''}" onclick="setView('classeFiltre','')">Toutes les classes</button><button class="${fI ? 'on' : ''}" onclick="setView('classeFiltre','indiv')">Seulement des individuels</button><button class="${fM ? 'on' : ''}" onclick="setView('classeFiltre','mutu')">Avec des mutualisés</button></div>${fI ? `<span class="small"><b>${list.length}</b> classe${list.length > 1 ? 's' : ''} en voie ordinaire sans aucun mutualisé</span>` : fM ? `<span class="small"><b>${list.length}</b> classe${list.length > 1 ? 's' : ''} en voie ordinaire avec des mutualisés</span>` : ''}
  <span class="small muted">Mauve = individuel · vert = mutualisé · pointillé = dossier en cours · clic sur un élève ouvre sa fiche</span></div>
  <div class="grid g3">${list.map(c => { const el = sortEleves(elevesDe(c)).sort((a, b) => (a.type === 'Mutualisé' ? 1 : 0) - (b.type === 'Mutualisé' ? 1 : 0)); const s = stats(el); const cv = couverture; const aeshIds = [...new Set(S.affectations.filter(a => el.some(e => e.id === a.eleveId) && a.heures > 0).map(a => a.aeshId))];
    return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">${esc(c.nom)} <span class="small muted">${c.site}</span>${seulementIndiv(c) ? ' <span class="pill indiv" style="font-size:11px;vertical-align:2px" title="Que des élèves en individuel, aucun mutualisé">seulement des individuels</span>' : ''}</h2><span class="small muted">${c.effectif ? s.n + ' / ' + c.effectif + ' élèves' : s.n + ' suivi' + (s.n > 1 ? 's' : '')} ${c.effectif ? '(' + pct(s.n, c.effectif) + ' %)' : ''}</span></div>
    <div style="margin:8px 0"><div class="gauge"><i class="${s.reste > 0 ? 'warn' : ''}" style="width:${s.cible ? pct(s.couv, s.cible) : 0}%"></i></div><div class="small muted" style="margin-top:3px">${hf(s.couv)} couvertes / ${hf(s.cible)} à couvrir${s.prev ? ' · +' + hf(s.prev) + ' prévisionnel' : ''}${s.pending ? ' · <span style="color:var(--warn)">' + s.pending + ' dossier' + (s.pending > 1 ? 's' : '') + '</span>' : ''}</div></div>
    <div style="display:flex;flex-wrap:wrap;gap:5px">${el.map(e => `<span class="chip ${e.type === 'Individuel' ? 'indiv' : 'mutu'} ${isPending(e) ? 'pending' : ''}" onclick="location.hash='#/eleves/${e.id}'" title="${esc(e.statut)} · ${cv(e).l}">${esc(e.prenom)} ${esc(e.nom.slice(0, 1))}.${e.heures ? ' <b>' + e.heures + 'h</b>' : ''}</span>`).join('') || '<span class="muted small">Aucun élève suivi</span>'}</div>
    <div class="small muted" style="margin-top:8px">${aeshIds.length ? 'AESH : ' + aeshIds.map(id => `<span style="white-space:nowrap"><span class="dot" style="background:${couleurAesh(aesh(id))}"></span>${esc(aesh(id).nom)}</span>`).join(' ') : ''}</div></div>`; }).join('')}</div>`;
}
window.editClasse = id => {
  const c = id ? byId(S.classes, id) : { site: 'Collège', niveau: '6e', nom: '', effectif: null, pp: '' };
  modal(`<h2>${id ? 'Modifier la classe' : 'Nouvelle classe'}</h2><div class="form-grid">
    <label class="f">Nom<input type="text" name="nom" value="${esc(c.nom)}" required></label>
    <label class="f">Site<select name="site">${SITES.map(s => `<option ${c.site === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="f">Niveau<select name="niveau">${NIVEAUX.map(s => `<option ${c.niveau === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="f">Effectif<input type="number" name="effectif" value="${c.effectif ?? ''}"></label>
    <label class="f wide">Professeur principal<input type="text" name="pp" value="${esc(c.pp)}"></label></div>`,
    d => { if (!d.nom.trim()) { alert('Nom obligatoire'); return false; } const old = c.nom; Object.assign(c, { nom: d.nom.trim(), site: d.site, niveau: d.niveau, effectif: num(d.effectif), pp: d.pp });
      if (!id) S.classes.push({ id: uid('c'), ...c }); else if (old !== c.nom) S.eleves.forEach(e => { if (e.classe === old) e.classe = c.nom; });
      commit('classe', `Classe ${id ? 'modifiée' : 'créée'} : ${c.nom}`); },
    id ? async () => { if (elevesDe(c).length && !(await demander('Des élèves sont rattachés à cette classe. Supprimer quand même ?', { ok: 'Supprimer', danger: true }))) return; S.classes = S.classes.filter(x => x.id !== id); commit('classe', `Classe supprimée : ${c.nom}`); } : null);
};

/* ====================== ÉLÈVES ====================== */
function pageEleves() {
  setTitle('Élèves', `<button class="btn" onclick="exportWordListe()">Word (liste)</button> <button class="btn primary" onclick="editEleve()">+ Élève</button>`);
  const f = view.elevesFilter; const q = (f.q || '').toLowerCase();
  let list = S.eleves.filter(e => (f.archive ? true : !e.archive) && (!f.voie || (f.voie === 'ord' ? isActive(e) && !dispositifDe(e) : dispositifDe(e) === f.voie)) && (!f.site || e.site === f.site) && (!f.type || e.type === f.type) && (!f.statut || (f.statut === 'pending' ? isPending(e) : Array.isArray(f.statut) ? f.statut.includes(e.statut) : e.statut === f.statut)) && (!f.couv || (Array.isArray(f.couv) ? f.couv.includes(couverture(e).l) : couverture(e).l === f.couv)) && (!f.aesh || affOf(e).some(a => a.aeshId === f.aesh && a.heures > 0)) && (!q || `${e.nom} ${e.prenom} ${e.classe}`.toLowerCase().includes(q)));
  if (view.sort === 'niveau') list = list.slice().sort((a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau) || a.nom.localeCompare(b.nom, 'fr'));
  else if (view.sort === 'nom') list = list.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  else if (view.sort === 'type') list = sortEleves(list).sort((a, b) => (a.type === 'Mutualisé' ? 1 : 0) - (b.type === 'Mutualisé' ? 1 : 0));
  else if (view.sort === 'validite' || view.sort === 'validite-inv') { // validité de la notification : en cours (échéance la plus proche d'abord), puis périmées (la plus récente d'abord), puis sans date
    const auj = aujourdhui(), r = e => !e.notifFin ? 2 : e.notifFin >= auj ? 0 : 1, inv = view.sort === 'validite-inv';
    list = sortEleves(list).sort((a, b) => { const ra = r(a), rb = r(b); if (ra !== rb) return ra === 2 ? 1 : rb === 2 ? -1 : inv ? rb - ra : ra - rb; return ra === 0 ? a.notifFin.localeCompare(b.notifFin) : ra === 1 ? b.notifFin.localeCompare(a.notifFin) : 0; }); }
  else if (view.sort === 'statut') list = sortEleves(list).sort((a, b) => (isPending(a) ? 0 : 1) - (isPending(b) ? 0 : 1));
  else if (view.sort === 'couv') { const rang = { 'Non couvert': 0, 'Sur-couvert': 1, 'Partiel': 2, 'À définir': 3, 'Suivi (sans cible)': 4, 'Couvert': 5 }; list = sortEleves(list).sort((a, b) => rang[couverture(a).l] - rang[couverture(b).l]); }
  else if (view.sort === 'aesh') { const first = e => affOf(e).filter(x => x.heures > 0).map(x => aesh(x.aeshId)?.nom).filter(Boolean).sort()[0] || '';
    list = sortEleves(list).sort((a, b) => { const an = first(a), bn = first(b); if (!an && bn) return -1; if (an && !bn) return 1; return an.localeCompare(bn, 'fr'); }); }
  else list = sortEleves(list);
  view.ordre = list.map(e => e.id); // ordre de la liste affichée : sert aux flèches « élève précédent / suivant » des fiches
  const sel = (name, opts, cur, all) => `<select onchange="setFilter('${name}',this.value)"><option value="">${all}</option>${opts.map(o => `<option value="${o[0]}" ${cur === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`;
  $('#page').innerHTML = `<div class="print-title">Élèves suivis</div><div class="toolbar">
    <input type="search" placeholder="Rechercher nom, prénom, classe…" value="${esc(f.q || '')}" oninput="setFilter('q',this.value)">
    ${sel('voie', [['ord', 'Voie ordinaire'], ['ULIS', 'ULIS collège'], ['SEGPA', 'SEGPA']], f.voie, 'Toutes voies')}${sel('site', SITES.map(s => [s, s]), f.site, 'Tous sites')}${sel('type', [['Individuel', 'Individuel'], ['Mutualisé', 'Mutualisé']], f.type, 'Tous types')}
    ${sel('statut', [['pending', '⏳ Dossiers en cours'], ...STATUTS.map(s => [s, s])], f.statut, 'Tous statuts')}
    ${sel('couv', ['Couvert', 'Partiel', 'Non couvert', 'À définir', 'Suivi (sans cible)', 'Sur-couvert'].map(s => [s, s]), f.couv, 'Toute couverture')}
    ${sel('aesh', equipe().map(a => [a.id, a.nom]), f.aesh, 'Tous AESH')}
    <label class="small"><input type="checkbox" ${f.archive ? 'checked' : ''} onchange="setFilter('archive',this.checked)"> archivés</label>
    <span class="muted small">${list.length} élève${list.length > 1 ? 's' : ''}</span></div>
    <div class="small muted" style="margin:-6px 0 10px">Mauve = individuel · vert = mutualisé · clic sur un élève ouvre sa fiche</div>
  <div class="table-wrap"><table class="t compact"><thead><tr><th>#</th><th style="cursor:pointer" title="Trier par ordre alphabétique" onclick="setView('sort','nom')">Élève</th><th style="cursor:pointer" title="Trier par classe" onclick="setView('sort','classe')">Classe</th><th>Site</th><th style="cursor:pointer" title="Trier : individuel puis mutualisé" onclick="setView('sort','type')">Type</th><th style="cursor:pointer" title="Trier : en attente puis notifiés" onclick="setView('sort','statut')">Statut du dossier MDPH</th><th style="cursor:pointer" title="Trier : validité en cours (échéance la plus proche d'abord), puis périmées. Un second clic met les périmées en premier." onclick="triValidite()">Date de validité ${view.sort === 'validite' ? '▲' : view.sort === 'validite-inv' ? '▼' : ''}</th><th class="num">Nombre d'heures à couvrir</th><th style="cursor:pointer" title="Trier par AESH (élèves non couverts d'abord)" onclick="setView('sort','aesh')">AESH</th><th class="num" title="Heures couvertes par chaque AESH, dans le même ordre">Heures couvertes</th><th style="cursor:pointer" title="Trier : non couverts et sur-couverts d'abord" onclick="setView('sort','couv')">Couverture</th><th>GEVASCO</th><th>MOPPS</th><th>EDT</th></tr></thead><tbody>
  ${list.map((e, i) => { const c = couverture(e); const affs = affOf(e).filter(a => a.heures > 0).map(a => ({ a: aesh(a.aeshId), aeshId: a.aeshId, heures: a.heures })).filter(x => x.a); const as = affs.map(x => x.a);
    const joursAvant = e.notifFin ? (new Date(e.notifFin) - Date.now()) / 864e5 : null; const aRenouveler = joursAvant != null && joursAvant < 270;
    return `<tr class="row ${['SEGPA', 'Lycée GT', 'BTS'].includes(e.site) || /BTS/i.test(e.classe || '') ? 'pole-gris' : ''}" onclick="location.hash='#/eleves/${e.id}'"><td class="muted">${i + 1}</td><td><b>${esc(e.nom)}</b> ${esc(e.prenom)}${e.archive ? ' <span class="pill neutral">archivé</span>' : ''}</td><td>${esc(e.classe)}</td><td class="muted">${e.site}</td><td><span class="pill ${e.type === 'Individuel' ? 'indiv' : 'mutu'}">${e.type}</span></td><td><span class="pill ${isPending(e) ? 'warn' : 'neutral'}">${esc(statutTxt(e))}</span></td><td class="small" style="${aRenouveler ? 'background:var(--bad-soft);color:var(--bad);font-weight:600;border-radius:6px' : ''}" title="${aRenouveler ? 'À renouveler : moins de 9 mois avant la fin de notification' : ''}" onclick="event.stopPropagation()"><div style="display:flex;flex-direction:column;gap:2px"><span title="Début notification">${dateFr(e.notifDebut)}</span><span title="Fin notification">${dateFr(e.notifFin)}</span>${pastilleValidite(e, true)}</div></td><td class="num">${e.heures == null ? '—' : hf(e.heures)}</td><td><div style="display:flex;flex-direction:column;gap:3px;align-items:flex-start;line-height:1.4">${affs.map(x => `<div style="display:flex;align-items:center;gap:6px;white-space:nowrap"><span class="dot" style="background:${couleurAesh(x.a)};flex:none"></span>${esc(x.a.nom)}</div>`).join('') || '<span class="muted small">—</span>'}</div></td><td class="num"><div style="display:flex;flex-direction:column;gap:3px;align-items:flex-end;line-height:1.4">${affs.map(x => `<b>${hf(x.heures)}</b>`).join('') || '<span class="muted small">—</span>'}</div></td><td><span class="pill ${c.k}">${c.l}</span></td><td class="small" style="white-space:nowrap" onclick="event.stopPropagation()">${lienDoc(e, 'GEVASCO', 'GEVASCO')}${(e.gevasco || e.gevascoDate) ? ` <span class="muted" title="${e.gevasco ? 'Validité du GEVASCO' : 'Dernière réunion GEVASCO'}">· ${new Date(e.gevasco || e.gevascoDate).toLocaleDateString('fr-FR')}</span>` : ''}</td><td class="small" onclick="event.stopPropagation()">${lienDoc(e, 'MOPPS', 'MOPPS')}</td><td class="small"><a href="#/eleves/${e.id}" onclick="event.stopPropagation()">EDT</a></td></tr>`; }).join('') || '<tr><td colspan="14" class="muted">Aucun élève ne correspond aux filtres.</td></tr>'}
  </tbody></table></div>`;
}
window.setFilter = (k, v) => { view.elevesFilter[k] = v; render(); const s = $('.toolbar input[type=search]'); if (k === 'q' && s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } };
window.gotoElevesCouv = couv => { view.elevesFilter = { couv }; view.sort = 'niveau'; location.hash = '#/eleves'; };
window.gotoElevesOrdType = type => { view.elevesFilter = { type, voie: 'ord' }; view.sort = 'niveau'; location.hash = '#/eleves'; };
window.gotoElevesType = type => { view.elevesFilter = type ? { type } : {}; view.sort = 'niveau'; location.hash = '#/eleves'; };
window.gotoElevesStatut = statut => { view.elevesFilter = { statut }; view.sort = 'niveau'; location.hash = '#/eleves'; };

function eleveForm(e) {
  const opt = (arr, cur) => arr.map(s => `<option ${cur === s ? 'selected' : ''}>${s}</option>`).join('');
  return `<div class="form-grid">
    <label class="f">Nom<input type="text" name="nom" value="${esc(e.nom)}" required></label>
    <label class="f">Prénom<input type="text" name="prenom" value="${esc(e.prenom)}"></label>
    <label class="f">Classe<input type="text" name="classe" list="classes-dl" value="${esc(e.classe)}"><datalist id="classes-dl">${S.classes.map(c => `<option value="${esc(c.nom)}">`).join('')}</datalist></label>
    <label class="f">Site<select name="site">${opt(SITES, e.site)}</select></label>
    <label class="f">Niveau<select name="niveau">${opt(NIVEAUX, e.niveau)}</select></label>
    <label class="f">Type d'accompagnement<select name="type">${opt(['Individuel', 'Mutualisé'], e.type)}</select></label>
    <label class="f">Dispositif <span class="small muted">un élève ULIS ou SEGPA n'est suivi que par les AESH de ce dispositif</span><select name="dispositif"><option value="">Aucun (en ordinaire)</option>${DISPOSITIFS.map(x => `<option ${dispositifDe(e) === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="f">Statut du dossier<select name="statut">${opt(STATUTS, e.statut)}</select></label>
    <label class="f">Nombre d'heures à couvrir${champH('name="heures"', e.heures)}</label>
    <label class="f">Heures prévisionnelles (si dossier accepté)${champH('name="heuresPrev"', e.heuresPrev)}</label>
    <label class="f">N° dossier MDPH<input type="text" name="numDossier" value="${esc(e.numDossier)}"></label>
    <label class="f">Début notification<input type="date" name="notifDebut" value="${e.notifDebut || ''}"></label>
    <label class="f">Fin notification<input type="date" name="notifFin" value="${e.notifFin || ''}"></label>
    <label class="f">Validité GEVASCO<input type="date" name="gevasco" value="${e.gevasco || ''}"></label>
    <label class="f">Professeur principal<input type="text" name="pp" value="${esc(e.pp)}"></label>
    <label class="f wide">Adresse<input type="text" name="adresse" value="${esc(e.adresse)}"></label>
    <label class="f">Responsables légaux<input type="text" name="responsables" value="${esc(e.responsables)}"></label>
    <label class="f">Téléphone<input type="text" name="tel" value="${esc(e.tel)}"></label>
    <label class="f">E-mail<input type="text" name="email" value="${esc(e.email)}"></label>
    <label class="f wide">Remarques<textarea name="remarques">${esc(e.remarques)}</textarea></label></div>`;
}
window.editEleve = (id, presets = {}) => {
  const e = id ? eleve(id) : { nom: '', prenom: '', classe: '', site: 'Collège', niveau: '6e', type: 'Mutualisé', statut: 'Notifié', heures: null, heuresPrev: null, gevasco: '', adresse: '', responsables: '', tel: '', email: '', pp: '', notifDebut: '', notifFin: '', numDossier: '', remarques: '', archive: false, ...presets };
  modal(`<h2>${id ? 'Modifier ' + esc(e.prenom) + ' ' + esc(e.nom) : 'Nouvel élève'}</h2>${eleveForm(e)}`, d => {
    if (!d.nom.trim()) { alert('Nom obligatoire'); return false; }
    if (Number.isNaN(num(d.heures)) || Number.isNaN(num(d.heuresPrev))) { alert(H_ILLISIBLE); return false; }
    const obj = { ...e, ...d, nom: d.nom.trim().toUpperCase(), heures: num(d.heures), heuresPrev: num(d.heuresPrev) };
    if (obj.classe && !S.classes.some(c => c.nom === obj.classe)) S.classes.push({ id: uid('c'), site: obj.site, niveau: obj.niveau, nom: obj.classe, effectif: null, pp: '' });
    if (id) { CHAMPS_DOSSIER.forEach(c => { if (obj[c] !== undefined && String(e[c] ?? '') !== String(obj[c] ?? '')) { (e.manuel = e.manuel || {})[c] = true; if (e.auto) delete e.auto[c]; } }); if (obj.statut !== e.statut) e.statutManuel = true;
      const avant = dispositifDe(e); const chg = ['statut', 'type', 'heures', 'classe', 'dispositif'].filter(k => String(e[k] ?? '') !== String(obj[k] ?? '')).map(k => `${k} : ${e[k] ?? '—'} → ${obj[k] ?? '—'}`); Object.assign(e, obj);
      // l'élève quitte son dispositif : il devient un élève ordinaire et perd les AESH de ce dispositif (il faudra lui en attribuer)
      if (e.dispositif === '' && (e.site === 'SEGPA' || e.site === 'ULIS')) e.site = 'Collège';
      let perdu = '';
      if (avant && dispositifDe(e) !== avant) { const gone = S.affectations.filter(x => x.eleveId === e.id && aesh(x.aeshId)?.dispositif === avant); S.affectations = S.affectations.filter(x => !gone.includes(x)); perdu = gone.length ? ` — quitte ${avant} : ${gone.map(x => aesh(x.aeshId).nom).join(', ')} retirée${gone.length > 1 ? 's' : ''}, AESH à attribuer` : ` — quitte ${avant}`; }
      synchroDispositifs(); commit('eleve', `${e.nom} ${e.prenom} modifié${chg.length ? ' (' + chg.join(', ') + ')' : ''}${perdu}`); }
    else { const meme = S.eleves.filter(x => cleNom(x) === cleNom(obj));
      if (meme.length && window.__doublonOk !== cleNom(obj)) { window.__doublonOk = cleNom(obj); const f = $('#mform'); if (f && !f.querySelector('.alerte-doublon')) f.insertAdjacentHTML('afterbegin', `<div class="alerte-doublon" style="background:#FDECEA;border:1px solid #E5A29A;border-radius:8px;padding:8px 10px;margin-bottom:10px"><b>⚠ Doublon ?</b> ${meme.map(x => `${esc(x.nom)} ${esc(x.prenom)} existe déjà (${esc(x.classe || '?')}, ${esc(x.type || '')}, ${esc(x.statut || '')}${x.notifFin ? ', notification jusqu’au ' + frDate(x.notifFin) : ''}${x.archive ? ', archivé' : ''})`).join(' ; ')}. Ne crée pas une 2ᵉ fiche : ouvre plutôt la fiche existante. Si c'est vraiment un autre élève, clique de nouveau sur Enregistrer.</div>`); f && f.scrollIntoView && f.scrollIntoView(); return false; }
      window.__doublonOk = null; obj.id = uid('e'); S.eleves.push(obj); synchroDispositifs(); commit('eleve', `Élève ajouté : ${obj.nom} ${obj.prenom} (${obj.classe}, ${obj.type}, ${obj.statut})`); location.hash = '#/eleves/' + obj.id; }
  });
};
// navigation entre fiches : suit l'ordre de la liste Élèves telle qu'elle est affichée (tri et filtres), sinon l'ordre par défaut
const ordreEleves = id => (view.ordre && view.ordre.includes(id) ? view.ordre.filter(i => eleve(i)) : sortEleves(S.eleves.filter(e => !e.archive)).map(e => e.id));
window.eleveVoisin = d => { const id = location.hash.split('/')[2], o = ordreEleves(id), i = o.indexOf(id); if (!o.length) return; location.hash = '#/eleves/' + o[(i + d + o.length) % o.length]; };
window.rechercheEleve = () => {
  const ex = document.getElementById('recherche-eleve'); if (ex) { ex.remove(); return; }
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const p = document.createElement('div'); p.id = 'recherche-eleve'; p.className = 'no-print';
  p.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);width:min(440px,92vw);z-index:70;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.28);padding:10px';
  p.innerHTML = '<input type="search" id="re-q" placeholder="Nom, prénom ou classe…" autocomplete="off" style="width:100%"><div id="re-res" style="margin-top:6px;max-height:50vh;overflow:auto"></div>';
  document.body.appendChild(p); const q = p.querySelector('#re-q'), res = p.querySelector('#re-res');
  const fermer = () => { p.remove(); document.removeEventListener('mousedown', dehors, true); };
  const dehors = ev => { if (!p.contains(ev.target) && !ev.target.closest('[aria-label="Chercher un élève"]')) fermer(); };
  const aller = id => { fermer(); location.hash = '#/eleves/' + id; };
  const maj = () => {
    const mots = norm(q.value).split(/\s+/).filter(Boolean);
    const L = S.eleves.filter(e => !e.archive && mots.every(m => norm(e.nom + ' ' + e.prenom + ' ' + e.classe + ' ' + libDisp(e)).includes(m))).sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr')).slice(0, 15);
    res.innerHTML = L.map((e, i) => `<div data-id="${e.id}" class="re-item" style="padding:7px 8px;border-radius:8px;cursor:pointer;${i === 0 && mots.length ? 'background:var(--bg-soft,#EEF2F7)' : ''}"><b>${esc(e.nom)}</b> ${esc(e.prenom)} <span class="small muted">· ${esc(e.classe)}${libDisp(e) ? ' ' + libDisp(e) : ''}</span></div>`).join('') || '<div class="small muted" style="padding:6px">Aucun élève trouvé.</div>';
    res.querySelectorAll('.re-item').forEach(d => d.onclick = () => aller(d.dataset.id));
  };
  q.oninput = maj; q.onkeydown = ev => { if (ev.key === 'Escape') fermer(); if (ev.key === 'Enter') { const d = res.querySelector('.re-item'); if (d) aller(d.dataset.id); } };
  document.addEventListener('mousedown', dehors, true); maj(); q.focus();
};
/* 28/11 : emploi du temps de la classe de l'élève (Pronote), importé par « Importer une mise à jour » (champ cours de la fiche).
   Chaque cours : j (1-5), d / f (début / fin), q (Q1 / Q2, une semaine sur deux), per (S1 / S2 : semestre), m (matière), p (professeur), s (salle).
   Les créneaux AESH du cockpit qui tombent pendant le cours sont indiqués sur le bloc. */
const nomMatiere = m => { const t = String(m || '').toLowerCase().replace(/(^|[\s\-.(&'])([a-zà-ÿ])/g, (x, a, b) => a + b.toUpperCase()); return t.replace(/\bHist\.Geo\.En\.Mor\.Civ\./i, 'Histoire-géo / EMC').replace(/\bEd\.Physique & Sport\./i, 'EPS'); };
function aeshPendantCours(e, c) {
  return S.creneaux.filter(x => x.eleveId === e.id && +x.jour === +c.j && t2m(x.debut) < t2m(c.f) && t2m(x.fin) > t2m(c.d) && (!x.groupe || !c.q || x.groupe === c.q)).map(x => aesh(x.aeshId)).filter(Boolean);
}
function carteCoursClasse(e) {
  const tous = Array.isArray(e.cours) ? e.cours : [];
  if (!tous.length) return '';
  const aSem = tous.some(c => c.per), sem = view.semestreCours || (aujourdhui() < '2027-02-01' ? 'S1' : 'S2'); // fin du 1er semestre au lycée : fin janvier (à ajuster)
  const L = tous.map((c, i) => ({ c, i })).filter(x => !x.c.per || x.c.per === sem);
  const bl = L.map(({ c, i }) => { const ae = [...new Set(aeshPendantCours(e, c).map(a => a.nom))]; const qq = [c.q, c.per].filter(Boolean).join(' · ');
    return { id: e.id + '~' + i, jour: +c.j, debut: c.d, fin: c.f, groupe: c.q || undefined, cote: c.q === 'Q1' ? 'g' : c.q === 'Q2' ? 'd' : undefined, c: ae.length ? classeColor(e.classe) : '#C9CFD6', // 12/12 : gris plus clair (pastel), pour que les cours avec AESH ressortent
      label: nomMatiere(c.m), sub: [c.p, c.s, ae.length ? 'AESH : ' + ae.join(', ') : ''].filter(Boolean).join(' · '),
      title: `${nomMatiere(c.m)} · ${JOURS[c.j - 1]} ${c.d}-${c.f}${qq ? ' (' + qq + ')' : ''}${c.p ? ' · ' + c.p : ''}${c.s ? ' · salle ' + c.s : ''}${ae.length ? ' · AESH : ' + ae.join(', ') : ' · pas d\'AESH prévue'}` }; });
  const nbA = bl.filter(b => b.sub.includes('AESH : ')).length;
  return `<div class="card" style="margin-top:14px" id="edt-classe"><h2>Emploi du temps de la classe <span class="small muted">${esc(e.classe)} · ${L.length} cours${aSem ? ' au ' + (sem === 'S1' ? '1er' : '2e') + ' semestre' : ''} · ${nbA} avec une AESH${e.coursMaj ? ' · Pronote, reçu le ' + frDate(e.coursMaj) : ''}</span></h2>
    <p class="small muted" style="margin:0 0 8px">En couleur : cours où une AESH du cockpit est prévue (son nom est sur le bloc). En gris : sans AESH. Q1 / Q2 : une semaine sur deux. Clique sur un cours pour le détail.${aSem ? ` Certains cours changent au semestre : <a href="javascript:setView('semestreCours','${sem === 'S1' ? 'S2' : 'S1'}')">voir le ${sem === 'S1' ? '2e' : '1er'} semestre</a>.` : ''}</p>
    ${weekGrid(bl, true, 'voirCoursClasse')}</div>`;
}
window.voirCoursClasse = id => { const [eid, i] = String(id).split('~'); const e = eleve(eid); const c = e && (e.cours || [])[+i]; if (!c) return; const ae = [...new Set(aeshPendantCours(e, c).map(a => a.nom))];
  modal(`<h2>${esc(nomMatiere(c.m))}</h2><p>${JOURS[c.j - 1]} ${c.d.replace(':', 'h')} – ${c.f.replace(':', 'h')}${c.q ? ' · semaine ' + c.q : ' · toutes les semaines'}${c.per ? ' · ' + (c.per === 'S1' ? '1er semestre' : '2e semestre') + ' seulement' : ''}</p><dl class="dl"><dt>Professeur</dt><dd>${esc(c.p || '—')}</dd><dt>Salle</dt><dd>${esc(c.s || '—')}</dd><dt>AESH prévue</dt><dd>${ae.length ? esc(ae.join(', ')) : '<span class="muted">aucune dans le cockpit</span>'}</dd><dt>Élève</dt><dd>${esc(e.nom)} ${esc(e.prenom)} (${esc(e.classe)})</dd></dl>`, () => true); };
function ficheEleve(id) {
  const e = eleve(id); if (!e) { location.hash = '#/eleves'; return; }
  setTitle(`${e.nom} ${e.prenom}`, `<a class="btn" href="#/pps/${id}">Document PPS</a> <button class="btn" onclick="exportWordEleve('${id}')">Word</button> <button class="btn" onclick="editEleve('${id}')">Modifier</button> <button class="btn ${e.archive ? '' : 'danger'}" onclick="archiverEleve('${id}')">${e.archive ? 'Restaurer' : 'Archiver'}</button>`);
  const c = couverture(e); const affs = affOf(e); const bl = S.creneaux.filter(x => x.eleveId === id).map(x => crBlock(x, 'eleve')).filter(Boolean);
  const hist = S.journal.filter(j => j.texte.includes(e.nom)).slice(0, 12);
  const row = (k, v) => `<dt>${k}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`;
  const ed = (k, field, kind = 'text', opts = []) => { const v = e[field]; const disp = v == null || v === '' ? '<span class="muted">— cliquer pour saisir</span>' : kind === 'date' ? new Date(v).toLocaleDateString('fr-FR') : kind === 'number' ? hf(v) : esc(v);
    return `<dt>${k}</dt><dd class="ed" data-f="${field}" title="${e.auto && e.auto[field] ? 'Relevé automatiquement dans : ' + esc(e.auto[field]) + ' — cliquer pour modifier' : 'Cliquer pour modifier'}" onclick="inlineEdit('${id}','${field}','${kind}',${JSON.stringify(opts).replace(/"/g, '&quot;')})">${disp}</dd>`; };
  const ordre = ordreEleves(id), pos = ordre.indexOf(id) + 1;
  $('#page').innerHTML = `<div class="no-print" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button class="btn sm btn-back" onclick="location.hash='#/eleves'">← Retour</button><button class="btn sm" onclick="eleveVoisin(-1)" title="Élève précédent" aria-label="Élève précédent">‹</button><span class="small muted" title="Position dans la liste des élèves">${pos || '–'} / ${ordre.length}</span><button class="btn sm" onclick="eleveVoisin(1)" title="Élève suivant" aria-label="Élève suivant">›</button><button class="btn sm" onclick="rechercheEleve()" title="Chercher un élève" aria-label="Chercher un élève">🔍</button></div><div class="print-title">Fiche élève — ${esc(e.nom)} ${esc(e.prenom)}</div>
  <div class="fiche-head"><div class="avatar" style="background:var(--${e.type === 'Individuel' ? 'indiv' : 'mutu'})">${esc(e.prenom[0] || '')}${esc(e.nom[0] || '')}</div>
   <div><div style="font-size:18px;font-weight:650">${esc(e.nom)} ${esc(e.prenom)} <span class="pill ${e.type === 'Individuel' ? 'indiv' : 'mutu'}">${e.type}</span> <span class="pill ${isPending(e) ? 'warn' : 'neutral'}">${esc(statutTxt(e))}</span> ${pastilleValidite(e)} <span class="pill ${c.k}">${c.l}</span>${e.archive ? ' <span class="pill neutral">archivé</span>' : ''}</div>
   <div class="muted">${esc(e.classe)} · ${e.site}${dispositifDe(e) ? ' · <b>dispositif ' + dispositifDe(e) + '</b>' : ''} · ${e.niveau}${e.pp ? ' · PP : ' + esc(e.pp) : ''}</div></div></div>
  <div class="grid g3">
   <div class="card"><h2>Identité <span class="small muted" style="font-weight:400">cliquer sur une valeur pour la modifier</span></h2><dl class="dl">${ed('Adresse', 'adresse')}${ed('Responsables', 'responsables')}${ed('Téléphone', 'tel')}${ed('E-mail', 'email')}${ed('N° dossier MDPH', 'numDossier')}${ed('Enseignant référent', 'enseignantReferent')}${ed('Professeur principal', 'pp')}${ed('Classe', 'classe')}</dl></div>
   <div class="card"><h2>Notification</h2><dl class="dl">${ed('Type', 'type', 'select', ['Individuel', 'Mutualisé'])}${ed('Statut', 'statut', 'select', STATUTS)}${statutNote(e)}${/déposé/.test(e.statut || '') ? ed('Dossier déposé le', 'depotDate', 'date') : ''}${ed("Nombre d'heures à couvrir", 'heures', 'number')}${ed('Prévisionnel', 'heuresPrev', 'number')}${ed('Début notification', 'notifDebut', 'date')}${ed('Fin notification', 'notifFin', 'date')}${pastilleValidite(e) ? '<dt>Validité</dt><dd>' + pastilleValidite(e) + '</dd>' : ''}${ed('GEVASCO (validité)', 'gevasco', 'date')}${ed('Dernière réunion GEVASCO', 'gevascoDate', 'date')}${ed('ESS : date', 'essDate', 'date')}${ed('ESS : heure', 'essHeure', 'time')}${ed('ESS : salle', 'essSalle')}${e.essNote && !e.essDate ? ed('ESS : situation', 'essNote') : ''}</dl>
    <div style="margin-top:10px"><div class="gauge"><i class="${c.k === 'ok' ? '' : c.k}" style="width:${e.heures ? Math.min(100, pct(couvertes(e), e.heures)) : (couvertes(e) ? 100 : 0)}%"></i></div><div class="small muted" style="margin-top:3px">${hf(couvertes(e))} affectées${e.heures ? ' sur ' + hf(e.heures) : ''}</div></div></div>
   <div class="card"><h2>AESH affectés</h2><div class="aff-list" id="afflist">${affs.map(a => { const x = aesh(a.aeshId); return x ? `<div class="aff-item"><span style="white-space:nowrap"><span class="dot" style="background:${couleurAesh(x)}"></span><a href="#/aesh/${x.id}">${esc(x.nom)}</a>${a.aConfirmer ? ` <button type="button" class="pill warn" style="border:0;cursor:pointer;font:inherit;font-weight:600" title="Cliquer pour confirmer cette répartition" onclick="confirmerAff('${e.id}','${x.id}')">à confirmer</button>` : ''}</span>${champH(`onchange="setAff('${e.id}','${x.id}',this.value)"`, a.heures ?? 0)}<button class="btn sm ghost" onclick="setAff('${e.id}','${x.id}','')" title="Retirer">✕</button></div>` : ''; }).join('') || '<span class="muted small">Aucun AESH.</span>'}</div>
    <div class="toolbar no-print" style="margin:10px 0 0"><select id="addaesh" style="width:auto">${equipe().filter(a => !affs.some(x => x.aeshId === a.id)).map(a => `<option value="${a.id}">${esc(a.nom)} (${charge(a).reste == null ? '?' : charge(a).reste + ' h dispo'})</option>`).join('')}</select><button class="btn sm" onclick="setAff('${e.id}',document.getElementById('addaesh').value,0);">+ Ajouter</button></div>
    <h3 style="margin-top:12px">Remarques / notes</h3><dl class="dl" style="grid-template-columns:1fr"><dd class="ed" data-f="remarques" onclick="inlineEdit('${id}','remarques','textarea',[])" title="Cliquer pour modifier">${e.remarques ? esc(e.remarques).replace(/\n/g, '<br>') : '<span class="muted">— cliquer pour ajouter une note</span>'}</dd></dl></div>
  </div>
  ${(() => { const sum = ppsSummary(e, e.niveau); const m = e.mopps; if (!sum.length && !(m && (m.aeshType || m.aeshActivites.length))) return `<div class="card" style="margin-top:14px"><h2>Aménagements PPS retenus <span class="small muted">niveau ${e.niveau}</span></h2><div class="muted small">Aucun aménagement coché pour ce niveau. <a href="#/pps/${id}">Ouvrir le document de mise en œuvre</a>.</div></div>`;
    return `<div class="card" style="margin-top:14px"><h2>Aménagements PPS retenus <span class="small muted">niveau ${e.niveau} · ${sum.reduce((s, x) => s + x.items.length, 0)} items</span> <a class="btn sm no-print" style="float:right" href="#/pps/${id}">Modifier</a></h2>
    ${m && m.aeshType ? `<p class="small" style="margin:0 0 8px"><b>Aide humaine :</b> ${esc(m.aeshType)}${m.aeshHeures ? ' · ' + esc(m.aeshHeures) + ' h' : ''}${m.aeshPct ? ' · ' + esc(m.aeshPct) + ' %' : ''}${m.aeshActivites.length ? ' · ' + m.aeshActivites.length + ' activités prescrites' : ''}</p>` : ''}
    <div class="pps-sum">${sum.map(s => `<div><h3>${esc(s.titre)}</h3><ul>${s.items.map(i => `<li>${esc(i)}</li>`).join('')}${s.autre ? `<li><i>${esc(s.autre)}</i></li>` : ''}</ul></div>`).join('')}</div></div>`; })()}
  ${carteDecisions(e)}${carteASavoir(e)}${carteProfil(e)}${carteSuivis(e)}${carteDocuments(e)}
  <div class="grid g2" style="margin-top:14px">
   <div class="card"><h2>Emploi du temps d'accompagnement <button class="btn sm no-print" style="float:right" onclick="editCreneau(null,{eleveId:'${id}',aeshId:'${affs[0]?.aeshId || ''}'})">+ Créneau</button></h2>${(() => { const cf = chevauchements().filter(x => x.type === 'eleve' && x.id === id); const cfIds = new Set(cf.flatMap(x => [x.a.id, x.b.id]));
    return (cf.length ? `<div class="small" style="color:var(--bad);margin-bottom:6px">⚠ ${cf.length} chevauchement${cf.length > 1 ? 's' : ''} d'horaires (deux AESH prévues en même temps).</div>` : '') + (bl.length ? weekGrid(bl, true, 'editCreneau', cfIds) : '<div class="empty">Aucun créneau planifié.</div>'); })()}
    ${e.edt ? `<h3 style="margin-top:14px" id="edt-papier">Emploi du temps papier</h3><a href="edt-eleves/${encodeURIComponent(e.edt)}" target="_blank"><img src="edt-eleves/${encodeURIComponent(e.edt)}" alt="Emploi du temps de ${esc(e.nom)}" style="max-width:100%;border:1px solid var(--line);border-radius:8px;margin-top:6px"></a>` : ''}</div>
  </div>
  ${carteCoursClasse(e)}
  <div class="grid g2" style="margin-top:14px">
   <div class="card"><h2>Historique</h2><ul class="journal" style="list-style:none;padding:0;margin:0">${hist.map(j => `<li><time>${new Date(j.date).toLocaleDateString('fr-FR')}</time>${esc(j.texte)}</li>`).join('') || '<li class="muted">Rien pour l\'instant.</li>'}</ul></div>
  </div>`;
}

/* ---- édition en place (fiche élève) ---- */
window.inlineEdit = (id, field, kind, opts) => {
  const e = eleve(id); const cur = e[field] ?? '';
  const el = document.querySelector(`[data-f="${field}"]`); if (!el || el.querySelector('input,select,textarea')) return;
  let ctl;
  if (kind === 'select') ctl = `<select>${opts.map(o => `<option ${cur === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  else if (kind === 'textarea') ctl = `<textarea>${esc(cur)}</textarea>`;
  else if (kind === 'number') ctl = champH('', cur);
  else ctl = `<input type="${kind}" value="${esc(cur)}">`;
  el.innerHTML = ctl; const c = el.querySelector('input,select,textarea'); c.focus();
  const done = (cancel) => {
    if (cancel) return render();
    let v = c.value; if (kind === 'number') { v = num(v); if (Number.isNaN(v)) { alert(H_ILLISIBLE); return render(); } } if (kind === 'text' || kind === 'textarea') v = v.trim();
    if (String(e[field] ?? '') !== String(v ?? '')) { const old = e[field]; e[field] = v; if (CHAMPS_DOSSIER.includes(field)) { (e.manuel = e.manuel || {})[field] = true; if (e.auto) delete e.auto[field]; } if (field === 'statut') e.statutManuel = true; commit('eleve', `${e.nom} ${e.prenom} : ${field} ${old ?? '—'} → ${v ?? '—'}`); } else render();
  };
  c.onblur = () => done(false);
  c.onkeydown = ev => { if (ev.key === 'Escape') { c.onblur = null; done(true); } if (ev.key === 'Enter' && kind !== 'textarea') c.blur(); };
  if (kind === 'select') c.onchange = () => c.blur();
};
window.inlineEditAesh = (id, field, kind) => {
  const a = aesh(id); const cur = a[field] ?? '';
  const el = document.querySelector(`[data-af="${field}"]`); if (!el || el.querySelector('input,select,textarea')) return;
  const ctl = kind === 'number' ? champH('', cur) : `<input type="${kind}" value="${esc(cur)}">`;
  el.innerHTML = ctl; const c = el.querySelector('input'); c.focus(); c.select();
  const done = (cancel) => {
    if (cancel) return render();
    let v = c.value; if (kind === 'number') { v = num(v); if (Number.isNaN(v)) { alert(H_ILLISIBLE); return render(); } }
    if (String(a[field] ?? '') !== String(v ?? '')) { const old = a[field]; a[field] = v; commit('aesh', `${a.nom} : ${field} ${old ?? '—'} → ${v ?? '—'}`); } else render();
  };
  c.onblur = () => done(false);
  c.onkeydown = ev => { if (ev.key === 'Escape') { c.onblur = null; done(true); } if (ev.key === 'Enter') c.blur(); };
};
window.changerAesh = async (eid, oldAid, newAid) => {
  if (!newAid || newAid === oldAid) return;
  const e = eleve(eid); const old = S.affectations.find(z => z.eleveId === eid && z.aeshId === oldAid);
  const heures = old ? old.heures : 0;
  const existing = S.affectations.find(z => z.eleveId === eid && z.aeshId === newAid);
  if (existing && existing.heures > 0 && !(await demander(`${aesh(newAid).nom} a déjà ${hf(existing.heures)} pour ${e.nom} ${e.prenom}. Remplacer par ${hf(heures)} ?`, { ok: 'Remplacer' }))) { render(); return; }
  S.affectations = S.affectations.filter(z => !(z.eleveId === eid && z.aeshId === oldAid) && !(z.eleveId === eid && z.aeshId === newAid));
  S.affectations.push({ eleveId: eid, aeshId: newAid, heures, aConfirmer: false });
  commit('affectation', `${e.nom} ${e.prenom} : ${aesh(oldAid).nom} → ${aesh(newAid).nom} (${hf(heures)})`);
};
window.setAff = (eid, aid, v) => {
  if (!aid) return;
  const e = eleve(eid), a = aesh(aid);
  let x = S.affectations.find(z => z.eleveId === eid && z.aeshId === aid);
  if (v === '' || v == null) { S.affectations = S.affectations.filter(z => z !== x); return commit('affectation', `${e.nom} ${e.prenom} : ${a.nom} retirée`); }
  v = num(v); if (!Number.isFinite(v)) { alert(H_ILLISIBLE); return render(); }
  if (x) { const old = x.heures; x.heures = v; x.aConfirmer = false; commit('affectation', old !== v ? `${e.nom} ${e.prenom} ↔ ${a.nom} : ${old} → ${v} h` : null); }
  else { S.affectations.push({ eleveId: eid, aeshId: aid, heures: v, aConfirmer: false }); commit('affectation', `${e.nom} ${e.prenom} ↔ ${a.nom} : ${v} h`); }
};
window.archiverEleve = id => { const e = eleve(id); e.archive = !e.archive; commit('eleve', `${e.nom} ${e.prenom} ${e.archive ? 'archivé' : 'restauré'}`); };
window.setNotifDate = (id, field, v) => { const e = eleve(id); const old = e[field]; e[field] = v || ''; commit('eleve', `${e.nom} ${e.prenom} : ${field} ${old || '—'} → ${v || '—'}`); };
window.setHeuresACouvrir = (id, v) => { const e = eleve(id); const old = e.heures; const val = v === '' ? null : num(v); if (old === val) return; e.heures = val; commit('eleve', `${e.nom} ${e.prenom} : heures à couvrir ${hf(old)} → ${hf(val)}`); };

/* ====================== AESH ====================== */
function pageAesh() {
  setTitle('AESH', `<button class="btn" onclick="mailAllAesh()">Envoyer un mail à tous</button> <button class="btn primary" onclick="editAesh()">+ AESH</button>`);
  const list = sortAesh(equipe().filter(a => !view.aeshSite || aeshSites(a).has(view.aeshSite)));
  const r = ressource(view.aeshSite);
  $('#page').innerHTML = `<div class="print-title">Équipe AESH</div><div class="toolbar"><div class="seg"><button class="${!view.aeshSite ? 'on' : ''}" onclick="setView('aeshSite','')">Tous</button>${SITES.map(s => `<button class="${view.aeshSite === s ? 'on' : ''}" onclick="setView('aeshSite','${s}')">${s}</button>`).join('')}</div>
   <span class="small muted">${r.n} AESH · volume ${hf(r.vol)} · affecté ${hf(r.aff)} · reste ${r.manq ? '? (' + r.manq + ' quotité' + (r.manq > 1 ? 's' : '') + ' manquante' + (r.manq > 1 ? 's' : '') + ')' : hf(r.reste)}</span>
   <div class="small muted" style="margin-top:4px">Mauve = individuel · vert = mutualisé · « ? » après les heures = répartition à confirmer</div></div>
  <div class="grid g3">${list.map((a, i) => { const c = charge(a); const w = a.quotite ? Math.min(100, pct(c.tot, a.quotite)) : 0;
    const grp = aeshGroup(a);
    const grpLabel = grp === 0 ? 'TOUS NIVEAUX' : grp === 1 ? 'ULIS' : grp === 2 ? 'SEGPA' : grp === 3 ? 'EN ABSENCE' : '';
    const brk = (i === 0 || grp > aeshGroup(list[i - 1])) ? `<div style="grid-column:1/-1;margin-top:${i === 0 ? 16 : 36}px">${grpLabel ? `<h3 style="color:${couleurAesh(a)};margin:0 0 3px;font-size:18px">${grpLabel}</h3>` : ''}</div>` : '';
    return brk + `<div class="card" style="border-top:4px solid ${couleurAesh(a)};cursor:pointer;${absente(a) ? 'background:#EEF0F2' : ''}" onclick="location.hash='#/aesh/${a.id}'">
     <div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">${esc(a.nom)}</h2>${sortieAesh(a) ? '' : `<span class="pill ${c.k}">${c.l}</span>`}${pillSortie(a)}${a.statut && a.statut !== 'Actif' && !sortieAesh(a) ? ` <span class="pill warn">${esc(a.statut)}</span>` : ''}</div>
     <div class="muted small">${a.site}${a.remarques ? ' · ' + esc(a.remarques) : ''}</div>
     <div style="display:flex;gap:16px;margin:10px 0 6px"><div><div style="font-size:22px;font-weight:700">${a.quotite == null ? '<span style="color:var(--warn)">?</span>' : a.quotite + ' h'}</div><div class="small muted">quotité</div></div><div><div style="font-size:22px;font-weight:700">${hf(c.tot)}</div><div class="small muted">affectées</div></div><div><div style="font-size:22px;font-weight:700;color:${c.reste == null ? 'inherit' : 'var(--' + c.k + ')'}">${c.reste == null ? '?' : hf(c.reste)}</div><div class="small muted">reste</div></div><div><div style="font-size:22px;font-weight:700">${c.n}</div><div class="small muted">élèves</div></div></div>
     <div class="gauge" style="height:10px"><i class="indiv" style="width:${a.quotite ? Math.min(100, pct(c.ind, a.quotite)) : 0}%;float:left;border-radius:4px 0 0 4px"></i><i style="width:${a.quotite ? Math.min(100 - pct(c.ind, a.quotite), pct(c.mut, a.quotite)) : 0}%;float:left;border-radius:0;background:var(--mutu)"></i>${c.autres ? `<i style="width:${a.quotite ? Math.min(100 - pct(c.ind, a.quotite) - pct(c.mut, a.quotite), pct(c.autres, a.quotite)) : 0}%;float:left;border-radius:0;background:${couleurAesh(a)}"></i>` : ''}${c.coordo ? `<i style="width:${a.quotite ? Math.max(0, Math.min(100 - pct(c.ind, a.quotite) - pct(c.mut, a.quotite) - pct(c.autres, a.quotite), pct(c.coordo, a.quotite))) : 0}%;float:left;border-radius:0;background:${COULEUR_COORDO}"></i>` : ''}</div>
     <div class="small muted" style="margin-top:4px"><span style="white-space:nowrap"><span class="dot" style="background:var(--indiv)"></span>individuel ${hf(c.ind)}</span> <span style="white-space:nowrap"><span class="dot" style="background:var(--mutu);margin-left:8px"></span>mutualisé ${hf(c.mut)}</span>${c.autres ? ` <span style="white-space:nowrap"><span class="dot" style="background:${a.couleur};margin-left:8px"></span>collectif ${hf(c.autres)}</span>` : ''}${c.coordo ? ` <span style="white-space:nowrap"><span class="dot" style="background:${COULEUR_COORDO};margin-left:8px"></span>coordo ${hf(c.coordo)}</span>` : ''}</div>
     ${(() => { const L = affOfAesh(a).map(x => ({ e: eleve(x.eleveId), h: x.heures || 0, conf: x.aConfirmer })).filter(x => x.e).sort((p, q) => (p.e.type === q.e.type ? 0 : p.e.type === 'Individuel' ? -1 : 1) || p.e.classe.localeCompare(q.e.classe, 'fr') || p.e.nom.localeCompare(q.e.nom, 'fr'));
       return L.length ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)"><div class="small muted" style="margin-bottom:4px">${L.length} élève${L.length > 1 ? 's' : ''} suivi${L.length > 1 ? 's' : ''}</div><div style="display:flex;flex-wrap:wrap;gap:4px">${L.map(x => `<a href="#/eleves/${x.e.id}" onclick="event.stopPropagation()" style="text-decoration:none;color:inherit;font-size:12px;line-height:1.25;border:1px solid var(--line);border-left:3px solid var(${x.e.type === 'Individuel' ? '--indiv' : '--mutu'});border-radius:6px;padding:2px 6px;background:var(--surface)" title="${esc(x.e.nom + ' ' + x.e.prenom + ' · ' + x.e.classe + ' · ' + hf(x.h))}"><b>${esc(x.e.nom)}</b> ${esc(x.e.prenom)} <span class="muted">${esc(x.e.classe)}${libDisp(x.e) ? ' ' + libDisp(x.e) : ''} · ${hf(x.h)}${x.conf ? ' ?' : ''}</span></a>`).join('')}</div></div>` : ''; })()}
    </div>`; }).join('')}</div>${(() => { const P = sortAesh(S.aesh.filter(sortieAesh)); return P.length ? `<details class="card no-print" style="margin-top:28px;background:#F6F7F9"><summary class="small muted" style="cursor:pointer">Archives : ${P.length} ancienne${P.length > 1 ? 's' : ''} AESH (plus comptée${P.length > 1 ? 's' : ''} nulle part)</summary><p class="small muted" style="margin:0 0 6px">Plus comptées nulle part : ni équipe, ni Synthèse, ni listes, ni PDF, ni EDT, ni appli en ligne. Fiche, journal et absences gardés, élèves et créneaux rangés dans sa fiche. Pour la réintégrer : « Modifier » et effacer la date de sortie.</p><table class="t compact"><tbody>${P.map(a => `<tr class="row" onclick="location.hash='#/aesh/${a.id}'"><td><b>${esc(a.nom)}</b></td><td class="small muted">sortie de l'équipe le ${frDate(a.dateSortie)}</td></tr>`).join('')}</tbody></table></details>` : ''; })()}`;
}
window.mailAllAesh = () => {
  const emails = equipe().filter(a => a.email).map(a => a.email);
  if (!emails.length) return alert('Aucune adresse e-mail renseignée.');
  location.href = 'mailto:?bcc=' + emails.join(',') + '&subject=' + encodeURIComponent('Équipe AESH');
};
window.attacherEleve = aeshId => {
  const sel = document.getElementById('attach-eleve-select');
  const heuresInput = document.getElementById('attach-eleve-heures');
  const eleveId = sel.value;
  if (!eleveId) return alert('Choisis un élève.');
  const heures = num(heuresInput.value);
  if (!heures || heures <= 0) return alert('Indique un nombre d\'heures supérieur à 0.');
  setAff(eleveId, aeshId, heures);
  editAesh(aeshId);
};
window.editAesh = id => {
  const a = id ? aesh(id) : { nom: '', site: 'Collège', quotite: null, statut: 'Actif', heuresAutres: null, dispositif: '', couleur: PALETTE[S.aesh.length % PALETTE.length], remarques: '', email: '' };
  modal(`<h2>${id ? 'Modifier ' + esc(a.nom) : 'Nouvel AESH'}</h2><div class="form-grid">
    <label class="f">Prénom / Nom<input type="text" name="nom" value="${esc(a.nom)}" required></label>
    <label class="f">Site principal<select name="site">${[...SITES, 'Mixte'].map(s => `<option ${a.site === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="f">Quotité hebdo d'accompagnement (h)${champH('name="quotite"', a.quotite)}</label>
    <label class="f">Statut<select name="statut" onchange="document.getElementById('absence-dates').style.display=this.value!=='Actif'?'':'none'">${STATUTS_AESH.map(s => `<option ${a.statut === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <div id="absence-dates" class="f wide" style="display:${absente(a) ? '' : 'none'};gap:10px;grid-template-columns:1fr 1fr">
      <label class="f">Absence du<input type="date" name="absenceDebut" value="${a.absenceDebut || ''}"></label>
      <label class="f">au<input type="date" name="absenceFin" value="${a.absenceFin || ''}"></label>
      <div class="small muted" style="grid-column:1/-1">Retour automatique : l'AESH repasse « Actif » le lendemain de la date de fin.</div>
    </div>
    <label class="f wide" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="longueDuree" ${a.longueDuree ? 'checked' : ''} style="width:auto"> Arrêt de longue durée : ne pas compter sa quotité dans la synthèse annuelle</label>
    <label class="f">Sortie de l'équipe le <span class="small muted">démission, mutation, fin de contrat : à partir de cette date, elle n'est plus comptée nulle part (l'historique est gardé)</span><input type="date" name="dateSortie" value="${a.dateSortie || ''}"></label>
    <label class="f">Heures collectives (h) <span class="small muted">hors élève individuel — ex. ULIS, SEGPA</span>${champH('name="heuresAutres"', a.heuresAutres)}</label>
    <label class="f">Heures de coordination (h) <span class="small muted">travaillées en coordo : comptées dans ses heures, plus « disponibles »</span>${champH('name="heuresCoordo"', a.heuresCoordo)}</label>
    <label class="f">Créneau de coordination <span class="small muted">jour et heures, ex. « mardi 13:00-13:55 » ; plusieurs : séparer par « ; » ; ajouter Q1 ou Q2 si une semaine sur deux</span><input type="text" name="coordoCreneaux" value="${esc(coordoTxt(a))}" placeholder="mardi 13:00-13:55" autocomplete="off"></label>
    <label class="f">Dispositif <span class="small muted">seules les AESH ULIS suivent les élèves ULIS du collège, seules les AESH SEGPA les élèves SEGPA</span><select name="dispositif"><option value="">Aucun (élèves en ordinaire)</option>${DISPOSITIFS.map(x => `<option ${a.dispositif === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="f">E-mail<input type="email" name="email" value="${esc(a.email)}"></label>
    <label class="f">Couleur<input type="color" name="couleur" value="${a.couleur}" style="height:36px;width:100%"></label>
    <label class="f wide">Remarques<textarea name="remarques">${esc(a.remarques)}</textarea></label></div>
    ${id ? (() => { const dispo = sortEleves(S.eleves.filter(e => isActive(e) && !S.affectations.some(x => x.eleveId === e.id && x.aeshId === id)));
      return `<h3 style="margin:16px 0 8px">Rattacher un élève</h3><div class="toolbar" style="margin:0">
      <select id="attach-eleve-select" style="width:auto">${dispo.length ? dispo.map(e => `<option value="${e.id}">${esc(e.nom)} ${esc(e.prenom)} — ${esc(e.classe)}</option>`).join('') : '<option value="">Aucun élève disponible</option>'}</select>
      <span style="width:170px;display:inline-block">${champH('id="attach-eleve-heures" placeholder="heures / semaine"', null)}</span>
      <button type="button" class="btn sm" onclick="attacherEleve('${id}')">+ Rattacher</button></div>`; })() : ''}`,
    d => { if (!d.nom.trim()) { alert('Nom obligatoire'); return false; } if (Number.isNaN(num(d.quotite)) || Number.isNaN(num(d.heuresAutres)) || Number.isNaN(num(d.heuresCoordo))) { alert(H_ILLISIBLE); return false; } const coordoCr = lireCoordo(d.coordoCreneaux); if (!coordoCr) { alert('Créneau de coordination illisible. Écris par exemple : mardi 13:00-13:55'); return false; } const nomParts = d.nom.trim().split(' '); const nomFmt = nomParts.length > 1 ? nomParts[0] + ' ' + nomParts.slice(1).join(' ').toUpperCase() : nomParts[0];
      const obj = { nom: nomFmt, site: d.site, quotite: num(d.quotite), statut: d.statut, absenceDebut: d.statut !== 'Actif' ? (d.absenceDebut || null) : null, absenceFin: d.statut !== 'Actif' ? (d.absenceFin || null) : null, heuresAutres: num(d.heuresAutres), heuresCoordo: num(d.heuresCoordo), coordoCreneaux: coordoCr, longueDuree: !!d.longueDuree, dispositif: d.dispositif || '', email: d.email.trim(), couleur: d.couleur, remarques: d.remarques, dateSortie: d.dateSortie || null };
      if (id) { const chg = a.quotite !== obj.quotite ? ` (quotité ${a.quotite ?? '—'} → ${obj.quotite ?? '—'})` : ''; const dchg = a.dispositif !== obj.dispositif ? ` (dispositif ${a.dispositif || 'aucun'} → ${obj.dispositif || 'aucun'})` : ''; const avantAbs = !!absenceOuverte(a.id); const schg = (a.dateSortie || null) !== obj.dateSortie ? (obj.dateSortie ? ` (sortie de l'équipe le ${frDate(obj.dateSortie)})` : ' (date de sortie retirée)') : ''; const etaitSortie = sortieAesh(a); Object.assign(a, obj); if (etaitSortie && !sortieAesh(a)) restaurerSortie(a); else if (sortieAesh(a)) archiverSorties(S); syncAbsence(a); if (avantAbs !== !!absenceOuverte(a.id)) setTimeout(() => publierAuto(), 300); const nb = synchroDispositifs(); commit('aesh', `${a.nom} modifié${chg}${dchg}${schg}${nb ? ' — élèves ULIS / SEGPA rattachés automatiquement' : ''}`); }
      else { const n = { id: uid('a'), ...obj }; S.aesh.push(n); const nb = synchroDispositifs(); commit('aesh', `AESH ajouté : ${n.nom}${nb ? ' — élèves ULIS / SEGPA rattachés automatiquement' : ''}`); location.hash = '#/aesh/' + n.id; } },
    id ? async () => { if (!(await demander(`Supprimer ${a.nom} et toutes ses affectations ?`, { ok: 'Supprimer', danger: true }))) return; S.creneaux = S.creneaux.filter(x => x.aeshId !== id); S.aesh = S.aesh.filter(x => x.id !== id); synchroDispositifs(); S.affectations = S.affectations.filter(x => x.aeshId !== id); commit('aesh', `AESH supprimé : ${a.nom}`); location.hash = '#/aesh'; } : null);
};
function remplacementCard(a) {
  const mesCreneaux = creneauxACouvrir(a.id); // seulement les créneaux touchés par l'absence (jours de la période), pas toute la semaine
  const autresAesh = sortAesh(equipe().filter(x => x.id !== a.id && !absente(x)));
  const periode = a.absenceDebut || a.absenceFin ? ` du ${a.absenceDebut ? new Date(a.absenceDebut).toLocaleDateString('fr-FR') : '?'} au ${a.absenceFin ? new Date(a.absenceFin).toLocaleDateString('fr-FR') : '?'}` : '';
  if (!mesCreneaux.length) return `<div class="card" style="border-left:4px solid var(--warn);background:#FFF8EC;margin-bottom:14px"><b>Absence${periode}</b> — aucun créneau de ${esc(a.nom)} n'est touché sur cette période (vacances, jour sans cours ou EDT non saisi), rien à répartir.</div>`;
  const joursPresents = [...new Set(mesCreneaux.map(x => x._dates[0]))];
  const rows = mesCreneaux.map(cr => { const e = eleve(cr.eleveId); if (!e) return '';
    const shade = joursPresents.indexOf(cr._dates[0]) % 2 === 1 ? 'background:#EEF0F2' : '';
    const enLigne = (S.prisesOcc || []).filter(p => !estRenfort(p) && p.creneauId === cr.id).map(p => `${esc((aesh(p.remplacantId) || {}).nom || '?')} le ${p.date.slice(8, 10)}/${p.date.slice(5, 7)}`);
    return `<tr style="${shade}"><td class="small"><b>${cr._dates.slice(0, 3).map(dateCourte).join(', ')}${cr._dates.length > 3 ? ' …' : ''}</b></td><td class="small">${cr.debut}–${cr.fin}</td><td><b>${esc(e.nom)}</b> ${esc(e.prenom)} <span class="small muted">(${esc(e.classe)})</span></td><td><select onchange="assignerRemplacant('${cr.id}',this.value)"><option value="">— non assigné —</option>${autresAesh.map(r => `<option value="${r.id}" ${cr.remplacantId === r.id ? 'selected' : ''}>${esc(r.nom)}</option>`).join('')}</select>${enLigne.length ? `<div class="small muted" style="margin-top:3px">Pris en ligne : ${enLigne.join(' · ')}</div>` : ''}</td></tr>`; }).join('');
  return `<div class="card" style="border-left:4px solid var(--warn);background:#FFF8EC;margin-bottom:14px">
    <div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">Organiser le remplacement<span class="small muted">${periode}</span></h2><button class="btn sm no-print" onclick="terminerRemplacement('${a.id}')">Fin du remplacement</button></div>
    <p class="small muted" style="margin:6px 0 10px">Choisis, pour chaque créneau, quel·le collègue prend le relais pendant l'absence. Le créneau apparaîtra alors sur la fiche du/de la remplaçant.e, dans « Remplacements en cours ».</p>
    <table class="t compact"><thead><tr><th>Date</th><th>Horaire</th><th>Élève</th><th>Remplaçant.e</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
window.assignerRemplacant = (creneauId, remplacantId) => {
  const cr = S.creneaux.find(x => x.id === creneauId); if (!cr) return;
  const e = eleve(cr.eleveId); const a = aesh(cr.aeshId);
  if (cr.remplacantId === (remplacantId || undefined) || (!cr.remplacantId && !remplacantId)) return;
  const maintenant = maintenantLocal(), ab = absenceOuverte(cr.aeshId);
  if (cr.remplacantId) { // l'ancien.ne remplaçant.e garde les occurrences déjà passées pendant la durée où le créneau était tenu
    S.segmentsRempl.push({ id: uid('seg'), absentId: cr.aeshId, remplacantId: cr.remplacantId, depuis: cr.remplacantDepuis || '', jusqua: maintenant, absDebut: (ab && ab.debut) || a.absenceDebut || '', absFin: (ab && ab.fin) || a.absenceFin || '', cr: { jour: cr.jour, debut: cr.debut, fin: cr.fin, groupe: cr.groupe || null } });
  }
  cr.remplacantId = remplacantId || null; cr.remplacantDepuis = remplacantId ? maintenant : null;
  commit('aesh', remplacantId ? `${aesh(remplacantId).nom} remplace ${a.nom} pour ${e.nom} ${e.prenom} (${JOURS[cr.jour - 1]} ${cr.debut}-${cr.fin})` : `Remplacement retiré pour ${e.nom} ${e.prenom} (${a.nom}, ${JOURS[cr.jour - 1]} ${cr.debut}-${cr.fin})`);
};
function archiverRemplacements(aeshId) {
  const a = aesh(aeshId);
  const concernes = S.creneaux.filter(cr => cr.aeshId === aeshId && cr.remplacantId);
  if (concernes.length) {
    S.archives.unshift({
      id: uid('arch'), date: new Date().toISOString(), aeshId, aeshNom: a.nom,
      absenceDebut: a.absenceDebut || null, absenceFin: a.absenceFin || null,
      remplacements: concernes.map(cr => { const e = eleve(cr.eleveId); const r = aesh(cr.remplacantId);
        return { eleveId: cr.eleveId, eleveNom: e ? `${e.nom} ${e.prenom}` : '?', remplacantId: cr.remplacantId, remplacantNom: r ? r.nom : '?', jour: cr.jour, debut: cr.debut, fin: cr.fin, groupe: cr.groupe || null, depuis: cr.remplacantDepuis || '', jusqua: maintenantLocal() }; })
    });
  }
  S.creneaux.forEach(cr => { if (cr.aeshId === aeshId) { delete cr.remplacantId; delete cr.remplacantDepuis; } });
  return concernes.length;
}
window.terminerRemplacement = async aeshId => {
  if (!(await demander('Retirer tous les remplacements en cours pour cet AESH ?', { ok: 'Retirer' }))) return;
  const a = aesh(aeshId);
  const n = archiverRemplacements(aeshId);
  commit('aesh', `Remplacements terminés pour ${a.nom}${n ? ' (archivés : ' + n + ' créneau' + (n > 1 ? 'x' : '') + ')' : ''}`);
};
/* Retour automatique : une AESH en arrêt ou en congés redevient « Actif » le lendemain de sa date de fin d'absence. */
/* 09/12 (Cathy) : à l'ouverture, un appareil resté fermé (iMac) avait encore l'ancienne date de fin : il réintégrait l'AESH AVANT
   de recevoir la prolongation saisie sur l'iPhone, et la synchro gardait « Actif » + la nouvelle date. Désormais :
   1) si la synchro est réglée sur cet appareil, aucune réintégration tant qu'il n'est pas confirmé à jour (window.cockpitSyncAJour, sync.js) ;
   2) une AESH « Actif » qui garde une date de fin à venir, avec son absence close à cette même date, est remise en absence. */
const syncReglee = () => { try { return !!localStorage.getItem('cockpit-sync-cle'); } catch (e) { return false; } };
function reparerProlongations() {
  const auj = aujourdhui(); let n = 0;
  S.aesh.forEach(a => { if (sortieAesh(a) || absente(a) || !a.absenceFin || a.absenceFin < auj) return;
    const ab = (S.absences || []).filter(x => x.aeshId === a.id && x.fin === a.absenceFin && x.motif && x.motif !== 'Actif').pop(); if (!ab) return;
    (S.absences || []).forEach(x => { if (x.aeshId === a.id && x !== ab) x.ouvert = false; });
    ab.ouvert = true; a.statut = ab.motif; a.absenceDebut = ab.debut || a.absenceDebut || null; n++;
    log('aesh', `${a.nom} : absence (${String(ab.motif).toLowerCase()}) remise jusqu'au ${frDate(a.absenceFin)} (réintégration faite trop tôt par un appareil qui n'avait pas encore reçu la prolongation)`); });
  if (n) save();
  return n;
}
window.verifierRetours = () => verifierRetours();
function verifierRetours() {
  // 09/12 : pas de réintégration automatique (ni de sortie notée) tant que cet appareil n'a pas reçu la dernière version en ligne.
  // Sinon un appareil resté en veille (iMac) réintégrait une AESH dont l'absence venait d'être prolongée sur un autre (iPhone),
  // et ce retour automatique l'emportait à la réunion des deux versions (cas de Cathy). Relancé dès que la synchro est à jour.
  if (syncReglee() && !(window.cockpitSyncAJour && window.cockpitSyncAJour())) return 0;
  reparerProlongations();
  const auj = aujourdhui(); const revenues = [];
  const sorties = S.aesh.filter(a => sortieAesh(a) && a.sortieNotee !== a.dateSortie);
  sorties.forEach(a => { a.sortieNotee = a.dateSortie; log('aesh', `${a.nom} ne fait plus partie de l'équipe AESH depuis le ${frDate(a.dateSortie)} (fiche et historique gardés, dans « AESH » › « Archives », en bas)`); });
  if (sorties.length) { save(); render(); }
  S.aesh.forEach(a => { if (sortieAesh(a)) return;
    if (!absente(a) || !a.absenceFin || auj <= a.absenceFin) return;
    const n = archiverRemplacements(a.id); const ab = (S.absences || []).find(x => x.aeshId === a.id && x.ouvert); if (ab) { ab.ouvert = false; ab.fin = a.absenceFin; }
    const motif = String(a.statut).toLowerCase();
    log('aesh', `${a.nom} réintégrée automatiquement (fin de ${motif} le ${new Date(a.absenceFin).toLocaleDateString('fr-FR')})${n ? ' ; remplacements archivés : ' + n + ' créneau' + (n > 1 ? 'x' : '') : ''}`);
    alerteAbs('retour-' + a.id + '-' + a.absenceFin, 'retour', { aeshId: a.id, fin: a.absenceFin, motif, n }); revenues.push(a.nom); a.statut = 'Actif'; a.absenceDebut = null; a.absenceFin = null;
  });
  if (revenues.length) { save(); render(); toast(`${revenues.join(', ')} : de retour, réintégrée${revenues.length > 1 ? 's' : ''} automatiquement`); }
  return revenues.length;
}
function remplacementsEnCoursCard(a) {
  const mine = S.creneaux.filter(x => x.remplacantId === a.id);
  if (!mine.length) return '';
  const byAbsent = {}; mine.forEach(cr => { (byAbsent[cr.aeshId] ||= []).push(cr); });
  return `<div class="card" style="border-left:4px solid var(--ok);background:#EEFBF3;margin-bottom:14px"><h2 style="margin:0 0 8px">Remplacements en cours</h2>
    ${Object.entries(byAbsent).map(([absentId, crs]) => { const absent = aesh(absentId); if (!absent) return '';
      const parPeriode = absent.absenceDebut || absent.absenceFin ? ` jusqu'au ${absent.absenceFin ? new Date(absent.absenceFin).toLocaleDateString('fr-FR') : '?'}` : '';
      const byEleve = {}; crs.forEach(cr => { (byEleve[cr.eleveId] ||= []).push(cr); });
      return `<div style="margin-bottom:10px"><b>À la place de ${esc(absent.nom)}</b><span class="small muted">${parPeriode}</span><ul style="margin:4px 0 0;padding-left:18px">${Object.entries(byEleve).map(([eid, list]) => { const e = eleve(eid); if (!e) return ''; return `<li><a href="#/eleves/${eid}" style="color:inherit">${esc(e.nom)} ${esc(e.prenom)}</a> — ${list.slice().sort((p, q) => p.jour - q.jour || p.debut.localeCompare(q.debut)).map(cr => `${JOURS[cr.jour - 1]} ${cr.debut}-${cr.fin}`).join(', ')}</li>`; }).join('')}</ul></div>`; }).join('')}</div>`;
}
function ficheAesh(id) {
  const a = aesh(id); if (!a) { location.hash = '#/aesh'; return; }
  const c = charge(a); const affs = ordreFige('aesh-eleves', affOfAesh(a).map(x => ({ ...x, e: eleve(x.eleveId) })).sort((p, q) => (q.heures || 0) - (p.heures || 0) || String(p.e.nom).localeCompare(String(q.e.nom), 'fr') || String(p.e.prenom).localeCompare(String(q.e.prenom), 'fr')), x => x.eleveId);
  const bl = S.creneaux.filter(x => x.aeshId === id).map(x => crBlock(x, 'aesh')).filter(Boolean).concat(coordoBlocks(a));
  const planned = dureeUnique(bl);
  const conflits = chevauchements().filter(x => x.type === 'aesh' && x.id === id);
  const conflictIds = new Set(conflits.flatMap(x => [x.a.id, x.b.id]));
  const notifies = affs.filter(x => x.e.statut === 'Notifié').length;
  setTitle(a.nom, `${a.email ? `<a class="btn" href="mailto:${esc(a.email)}">Envoyer un mail</a> ` : ''}<button class="btn" onclick="exportWordAesh('${id}')">Word</button> <button class="btn" onclick="editAesh('${id}')">Modifier</button>`);
  const byClass = {}; affs.forEach(x => { byClass[x.e.classe] = (byClass[x.e.classe] || 0) + x.heures; });
  $('#page').innerHTML = `<div class="print-title">Fiche AESH — ${esc(a.nom)}</div>
  <div class="fiche-head" style="${absente(a) ? 'background:#EEF0F2;border-radius:var(--radius)' : ''}"><div class="avatar" style="background:${couleurAesh(a)}">${ini(a)}</div><div><div style="font-size:18px;font-weight:650">${esc(a.nom)} ${sortieAesh(a) ? '' : `<span class="pill ${c.k}">${c.l}</span>`}${pillSortie(a)}${a.statut && a.statut !== 'Actif' && !sortieAesh(a) ? ` <span class="pill warn">${esc(a.statut)}</span>` : ''}</div><div class="muted">${a.site}${a.dispositif ? ' · <b>dispositif ' + a.dispositif + '</b>' : ''}${a.remarques ? ' · ' + esc(a.remarques) : ''}${a.email ? ' · <a href="mailto:' + esc(a.email) + '" style="color:inherit">' + esc(a.email) + '</a>' : ''}</div></div></div>
  <div class="kpis" style="grid-template-columns:repeat(${5 + (c.autres ? 1 : 0) + (c.coordo ? 1 : 0)},1fr)">
   <div class="kpi ${a.quotite == null ? 'warn' : ''}"><div class="v" data-af="quotite" title="Cliquer pour modifier" style="cursor:pointer" onclick="inlineEditAesh('${id}','quotite','number')">${a.quotite == null ? '<span class="muted">— cliquer pour saisir</span>' : a.quotite + ' h'}</div><div class="l">quotité hebdo</div></div>
   <div class="kpi indiv"><div class="v">${hf(c.ind)}</div><div class="l">individuel</div></div>
   <div class="kpi mutu"><div class="v">${hf(c.mut)}</div><div class="l">mutualisé</div></div>
   ${c.autres ? `<div class="kpi"><div class="v">${hf(c.autres)}</div><div class="l">collectif (ULIS/autre)</div></div>` : ''}
   ${c.coordo ? `<div class="kpi"><div class="v" style="color:${COULEUR_COORDO}">${hf(c.coordo)}</div><div class="l">coordo</div></div>` : ''}
   <div class="kpi ${c.reste == null ? '' : c.k}"><div class="v">${c.reste == null ? '?' : hf(c.reste)}</div><div class="l">reste disponible</div></div>
   <div class="kpi"><div class="v">${c.taux == null ? '—' : Math.round(c.taux * 100) + ' %'}</div><div class="l">taux d'occupation</div></div></div>
  ${conflits.length ? `<div class="card" style="border-left:4px solid var(--bad);background:var(--bad-soft);margin-bottom:14px">⚠ <b>${conflits.length} chevauchement${conflits.length > 1 ? 's' : ''} d'horaires</b> détecté${conflits.length > 1 ? 's' : ''} dans l'emploi du temps de ${esc(a.nom)} : ${conflits.map(x => `le ${JOURS[x.a.jour - 1]} (${x.a.debut}–${x.a.fin} et ${x.b.debut}–${x.b.fin})`).join(', ')}.</div>` : ''}
  ${absente(a) && !sortieAesh(a) ? remplacementCard(a) : ''}
  ${remplacementsEnCoursCard(a)}
  <div class="grid g2">
   <div class="card"><h2>Élèves suivis (${affs.length}) <span class="small muted">dont ${notifies} notifié${notifies > 1 ? 's' : ''}</span></h2>
    <div class="seg" style="margin-bottom:10px"><button class="${!view.aeshFicheType ? 'on' : ''}" onclick="setView('aeshFicheType','')">Tous (${affs.length})</button><button class="${view.aeshFicheType === 'Individuel' ? 'on' : ''}" onclick="setView('aeshFicheType','Individuel')">Individuel (${affs.filter(x => x.e.type === 'Individuel').length})</button><button class="${view.aeshFicheType === 'Mutualisé' ? 'on' : ''}" onclick="setView('aeshFicheType','Mutualisé')">Mutualisé (${affs.filter(x => x.e.type === 'Mutualisé').length})</button></div>
    <table class="t"><thead><tr><th>Élève</th><th>Classe</th><th>Type</th><th>Statut du dossier MDPH</th><th class="num" title="Notification d'heures MDPH de l'élève">Heure à couvrir</th><th class="num" title="Heures données par cet AESH à l'élève (case AESH affectés de la fiche élève)">Heures couvertes</th><th></th></tr></thead><tbody>${(view.aeshFicheType ? affs.filter(x => x.e.type === view.aeshFicheType) : affs).map(x => `<tr class="row" onclick="location.hash='#/eleves/${x.e.id}'"><td><b>${esc(x.e.nom)}</b> ${esc(x.e.prenom)}</td><td>${esc(x.e.classe)}</td><td><span class="pill ${x.e.type === 'Individuel' ? 'indiv' : 'mutu'}">${x.e.type}</span></td><td><span class="pill ${x.e.statut === 'Notifié' ? 'ok' : isPending(x.e) ? 'warn' : 'neutral'}">${esc(x.e.statut)}</span> ${pastilleValidite(x.e, true)}</td><td class="num">${hf(x.e.heures)}</td><td class="num" onclick="event.stopPropagation()" style="cursor:default;min-width:140px" title="Heures données par cette AESH à l'élève : modifiables ici (pas de 15 min)">${champH(`onchange="setAff('${x.e.id}','${a.id}',this.value)"`, x.heures ?? 0)}</td><td>${x.aConfirmer ? `<button type="button" class="pill warn" style="border:0;cursor:pointer;font:inherit;font-weight:600" title="Cliquer pour confirmer cette répartition" onclick="confirmerAff('${x.e.id}','${a.id}')">à confirmer</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Aucun élève.</td></tr>'}</tbody></table>
    <h3 style="margin-top:12px">Répartition par classe</h3>${hbars(Object.entries(byClass).sort((p, q) => q[1] - p[1]).map(([k, v]) => ({ l: k, segs: [{ v, c: couleurAesh(a) }], right: hf(v) })), { lw: 90 })}</div>
   <div class="card" id="edt-print-block"><h2>Emploi du temps <span class="small muted">${hf(planned)} couvertes / ${hf(c.tot)} à couvrir</span> <button class="btn sm no-print" style="float:right" onclick="editCreneau(null,{aeshId:'${id}',eleveId:'${affs[0]?.eleveId || ''}'})">+ Créneau</button> <button class="btn sm no-print" style="float:right;margin-right:8px" onclick="printEdt('${id}')">Imprimer / PDF</button></h2>${bl.length ? weekGrid(bl, true, 'editCreneau', conflictIds) : '<div class="empty">Aucun créneau planifié.</div>'}
    ${(() => { const f = edtAesh(a); if (!f) return ''; const pdf = f.name.toLowerCase().endsWith('.pdf'); const u = f.url;
      return `<h3 style="margin-top:14px">Emploi du temps papier <span class="small muted" style="font-weight:400">${esc(f.name)} · mis à jour automatiquement depuis le dossier « EDT AESH »</span></h3>` + (pdf ? `<a href="${u}" target="_blank" class="small">Ouvrir le PDF ↗</a><embed src="${u}" type="application/pdf" style="width:100%;height:600px;border:1px solid var(--line);border-radius:8px;margin-top:6px">` : `<a href="${u}" target="_blank"><img src="${u}" alt="Emploi du temps de ${esc(a.nom)}" style="max-width:100%;border:1px solid var(--line);border-radius:8px;margin-top:6px"></a>`); })()}</div>
  </div>
  ${carteAbsencesAesh(a)}${carteHeuresSup(a)}${carteSouhaits(a)}`;
}

/* ====================== SOUHAITS PAR AESH (jamais bloquants) ====================== */
const SOUHAITS_VIDES = { joursOff: [], debut: '', fin: '', niveaux: [], eleves: [], dispo: {}, note: '' };
const souhaitsDe = a => a.souhaits || SOUHAITS_VIDES;
const souhaitsEdit = a => (a.souhaits ||= JSON.parse(JSON.stringify(SOUHAITS_VIDES)));
const DISPO_ETATS = ['', 'evite', 'indispo', 'occupee'];
const DISPO_LIB = { '': 'Libre', evite: 'À éviter', indispo: 'Indisponible', occupee: 'Occupée (ULIS/SEGPA…)' };
const labelPeriode = h => h.replace(':', 'h');
/* ---- Compteur d'heures supplémentaires (mises de côté, à récupérer plus tard) ---- */
// Heures sup. = dépassement de quotité autorisé par semaine × semaines scolaires écoulées (vacances exclues) + ajustements − heures récupérées.
function semainesHS(a) {
  const h = a.hs; if (!h || !h.autorise || !h.depuis) return 0;
  let n = 0; const fin = h.jusqua || '9999-12-31';
  for (const d = lundiDe(h.depuis); n < 80; d.setDate(d.getDate() + 7)) { const ven = new Date(d); ven.setDate(ven.getDate() + 4); if (isoLocal(ven) >= aujourdhui() || isoLocal(d) > fin) break; if (!semaineEnVacances(d)) n++; }
  return n;
}
function compteurHS(a) {
  const h = a.hs || { autorise: 0, mouvements: [] }, sem = semainesHS(a), remp = (statsAbsences()[a.id] || { extra: 0 }).extra, auto = sem * (h.autorise || 0) + remp;
  const ajust = (h.mouvements || []).filter(m => m.type === 'ajust').reduce((t, m) => t + m.heures, 0), recup = (h.mouvements || []).filter(m => m.type === 'recup').reduce((t, m) => t + m.heures, 0);
  return { sem, remp, auto, ajust, recup, solde: auto + ajust - recup };
}
function carteHeuresSup(a) {
  const id = a.id, h = a.hs || { autorise: 0, depuis: '', mouvements: [] }, c = compteurHS(a), mv = (h.mouvements || []).slice().sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const kp = (v, l, k = '') => `<div class="kpi ${k}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  return `<div class="card" style="margin-top:14px"><h2>Heures supplémentaires <span class="small muted">compteur : heures mises de côté, à récupérer plus tard</span></h2>
    <div class="form-grid" style="grid-template-columns:1fr 1fr;gap:10px">
      <label class="f">Dépassement de quotité autorisé (h par semaine)${champH(`placeholder="0" onchange="setHsConf('${id}','autorise',this.value)"`, h.autorise || '')}</label>
      <label class="f">Compté à partir du lundi<input type="date" value="${h.depuis || ''}" onchange="setHsConf('${id}','depuis',this.value)"></label></div>
    <div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-top:10px">${kp(hf(c.auto), `cumulées${c.sem ? ' · ' + c.sem + ' sem. × ' + hf(h.autorise) : ''}${c.remp ? ' · dont ' + hf(c.remp) + ' de remplacements' : ''}`)}${kp((c.ajust >= 0 ? '+' : '−') + hf(Math.abs(c.ajust)), 'ajustements')}${kp('−' + hf(c.recup), 'récupérées')}${kp(hf(c.solde), 'à récupérer', c.solde > 0 ? 'warn' : '')}</div>
    <div class="toolbar no-print" style="margin:10px 0 6px"><button class="btn sm" onclick="ajouterHS('${id}','recup')">+ Heures récupérées</button><button class="btn sm" onclick="ajouterHS('${id}','ajust')">+ Ajustement (+/−)</button></div>
    ${mv.length ? `<table class="t compact"><thead><tr><th>Date</th><th>Mouvement</th><th class="num">Heures</th><th>Note</th><th></th></tr></thead><tbody>${mv.map(m => `<tr><td>${m.date ? new Date(m.date).toLocaleDateString('fr-FR') : '—'}</td><td>${m.type === 'recup' ? 'Récupération' : 'Ajustement'}</td><td class="num">${m.type === 'recup' ? '−' : (m.heures >= 0 ? '+' : '−')}${hf(Math.abs(m.heures))}</td><td class="small">${esc(m.note || '')}</td><td class="no-print"><button class="btn sm ghost" onclick="supprimerHS('${id}','${m.id}')" title="Supprimer">✕</button></td></tr>`).join('')}</tbody></table>` : '<div class="small muted">Aucun mouvement enregistré.</div>'}
    <p class="small muted" style="margin:8px 0 0">Chaque semaine scolaire écoulée (vacances exclues) ajoute le dépassement autorisé au compteur. Un ajustement corrige une semaine (par exemple −0,5 h si aucune heure en plus n'a été faite). Le compteur n'a aucun effet sur les quotités ni sur les heures des élèves.</p></div>`;
}
window.setHsConf = (id, champ, v) => { const a = aesh(id); a.hs = a.hs || { autorise: 0, depuis: '', mouvements: [] }; const old = a.hs[champ]; a.hs[champ] = champ === 'autorise' ? (num(v) || 0) : v; commit('aesh', `${a.nom} : heures supplémentaires — ${champ === 'autorise' ? 'dépassement autorisé' : 'début du comptage'} ${old || '—'} → ${a.hs[champ] || '—'}`); };
window.ajouterHS = (id, type) => {
  const a = aesh(id), recup = type === 'recup';
  modal(`<h2>${recup ? 'Heures récupérées' : 'Ajustement du compteur'} — ${esc(a.nom)}</h2><div class="form-grid">
    <label class="f">Date<input type="date" name="date" value="${aujourdhui()}" required></label>
    <label class="f">${recup ? 'Heures récupérées' : 'Heures (+ ou −)'}${champH(`name="heures"${recup ? '' : ' data-neg="1" placeholder="ex. 1,5 ou -1,5"'}`, '')}</label>
    <label class="f wide">Note<input type="text" name="note" placeholder="${recup ? 'ex. matinée du mercredi récupérée' : 'ex. semaine sans heure en plus'}"></label></div>`,
    d => { const hrs = num(d.heures); if (hrs == null || Number.isNaN(hrs) || hrs === 0 || (recup && hrs < 0)) { alert('Indique un nombre d\'heures' + (recup ? ' positif' : ' (positif ou négatif)') + ', par exemple 1,5.'); return false; } a.hs = a.hs || { autorise: 0, depuis: '', mouvements: [] }; a.hs.mouvements.push({ id: uid('hs'), date: d.date, type, heures: hrs, note: (d.note || '').trim() }); commit('aesh', `${a.nom} : heures supplémentaires — ${recup ? 'récupération de ' : 'ajustement de '}${hrs} h`); });
};
window.supprimerHS = async (id, mid) => { if (!(await demander('Supprimer ce mouvement du compteur ?', { ok: 'Supprimer', danger: true }))) return; const a = aesh(id); if (!a) return; a.hs.mouvements = a.hs.mouvements.filter(m => m.id !== mid); commit('aesh', `${a.nom} : mouvement d'heures supplémentaires supprimé`); };
function carteSouhaits(a) {
  const so = souhaitsDe(a); const id = a.id;
  const aCren = new Set(S.creneaux.filter(x => x.aeshId === id).map(x => x.jour + '-' + PERIODES.findIndex(p => t2m(p) <= t2m(x.debut) && t2m(x.debut) < t2m(p) + 55)));
  const eleves = sortEleves(S.eleves.filter(isActive)); const dispo = eleves.filter(e => !so.eleves.includes(e.id));
  const grille = `<table class="t compact dispo-grid"><thead><tr><th></th>${JOURS.map(j => `<th style="text-align:center">${j}</th>`).join('')}</tr></thead><tbody>${PERIODES.map((p, i) => `<tr><th class="small">${labelPeriode(p)}</th>${JOURS.map((j, jj) => { const k = (jj + 1) + '-' + i; const et = so.dispo[k] || ''; return `<td><button class="dispo-cell ${et}" onclick="cycleDispo('${id}','${k}')" title="${DISPO_LIB[et]} — clic pour changer">${aCren.has(k) ? '●' : ''}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  return `<div class="card" id="souhaits" style="margin-top:14px"><h2>Fiche de souhaits <span class="small muted">jamais bloquante : elle sert à signaler et à proposer</span></h2>
    <div class="grid g2"><div>
      <div class="f" style="margin-bottom:10px"><b class="small">Jours non souhaités</b><div>${JOURS.map((j, i) => `<label style="margin-right:10px"><input type="checkbox" ${so.joursOff.includes(i + 1) ? 'checked' : ''} onchange="setSouhaitJour('${id}',${i + 1},this.checked)"> ${j}</label>`).join('')}</div></div>
      <div class="form-grid">        <label class="f">Ne pas commencer avant<input type="time" value="${so.debut}" onchange="setSouhait('${id}','debut',this.value)"></label>
        <label class="f">Finir au plus tard<input type="time" value="${so.fin}" onchange="setSouhait('${id}','fin',this.value)"></label></div>
      <div class="f" style="margin:10px 0"><b class="small">Sites / niveaux souhaités</b><div>${[...SITES.filter(si => si !== 'ULIS' && si !== 'SEGPA'), 'ULIS', 'SEGPA'].map(si => `<label style="margin-right:10px"><input type="checkbox" ${so.niveaux.includes(si) ? 'checked' : ''} onchange="setSouhaitListe('${id}','niveaux','${si}',this.checked)"> ${si}</label>`).join('')}</div></div>
      <div class="f" style="margin-bottom:10px"><b class="small">Élèves souhaités</b><div style="margin:4px 0">${so.eleves.map(eid => { const e = eleve(eid); return e ? `<span class="chip">${esc(e.nom)} ${esc(e.prenom)} <button class="btn sm ghost" style="padding:0 4px" onclick="setSouhaitListe('${id}','eleves','${eid}',false)" title="Retirer">✕</button></span>` : ''; }).join(' ') || '<span class="muted small">Aucun</span>'}</div>
        <select onchange="if(this.value){setSouhaitListe('${id}','eleves',this.value,true)}"><option value="">+ Ajouter un élève…</option>${dispo.map(e => `<option value="${e.id}">${esc(e.nom)} ${esc(e.prenom)} — ${esc(e.classe)}</option>`).join('')}</select></div>
      <label class="f">Remarques<textarea onchange="setSouhait('${id}','note',this.value)">${esc(so.note)}</textarea></label></div>
    <div><b class="small">Disponibilités</b>${grille}
      <div class="legend small" style="margin-top:6px">${DISPO_ETATS.map(et => `<span style="white-space:nowrap"><span class="dispo-cell ${et}" style="display:inline-block;width:14px;height:14px;vertical-align:middle"></span> ${DISPO_LIB[et]}</span>`).join('')}<span>● = a déjà un créneau</span></div>
      <p class="small muted" style="margin:6px 0 0"><b>Comment lire :</b> chaque case est un créneau de la semaine ; un clic la fait passer de libre à « à éviter », « indisponible », « occupée » puis libre. L'appli signale un créneau placé sur une case « à éviter » ou « indisponible » et l'évite dans ses propositions, sans jamais l'interdire.</p></div></div></div>`;
}
window.setSouhait = (id, k, v) => { const a = aesh(id); souhaitsEdit(a)[k] = v; commit('aesh', `${a.nom} : souhait « ${k} » modifié`); };
window.setSouhaitJour = (id, j, on) => { const a = aesh(id), so = souhaitsEdit(a); so.joursOff = on ? [...new Set([...so.joursOff, j])].sort() : so.joursOff.filter(x => x !== j); commit('aesh', `${a.nom} : jours non souhaités modifiés`); };
window.setSouhaitListe = (id, k, v, on) => { const a = aesh(id), so = souhaitsEdit(a); so[k] = on ? [...new Set([...so[k], v])] : so[k].filter(x => x !== v); commit('aesh', `${a.nom} : souhaits (${k}) modifiés`); };
window.cycleDispo = (id, k) => { const a = aesh(id), so = souhaitsEdit(a); const cur = so.dispo[k] || ''; const nxt = DISPO_ETATS[(DISPO_ETATS.indexOf(cur) + 1) % DISPO_ETATS.length]; if (nxt) so.dispo[k] = nxt; else delete so.dispo[k]; commit('aesh', null); };
/* ---- Règles de l'équipe (réglées dans Données & exports) : elles signalent, elles ne bloquent jamais ---- */
const REGLES_LIB = { jours: 'Signaler un créneau un jour non souhaité', horaires: 'Signaler un créneau hors des horaires souhaités', niveaux: 'Signaler un élève hors des sites/niveaux souhaités' };
function carteRegles() {
  return `<div class="card" style="margin-top:14px"><h2>Règles de l'équipe <span class="small muted">elles signalent, elles ne bloquent jamais</span></h2>
    ${Object.keys(REGLES_LIB).map(k => `<label style="display:block;margin:6px 0"><input type="checkbox" ${S.regles[k] ? 'checked' : ''} onchange="setRegle('${k}',this.checked)"> ${REGLES_LIB[k]}</label>`).join('')}
    <p class="small muted" style="margin:8px 0 0">Ces règles ne changent jamais les heures dues aux élèves : elles servent seulement à repérer ce qu'il faut régler ou décider.</p></div>`;
}
window.setRegle = (k, v) => { S.regles[k] = v; commit('param', `Règle d'équipe « ${k} » ${v ? 'activée' : 'désactivée'}`); };

/* ====================== AFFECTATION ====================== */
function pageAffectation() {
  setTitle('Tableau des affectations');
  const els = sortEleves(S.eleves.filter(isActive));
  const aeshList = sortAesh(equipe());
  const head = `<tr><th class="name">Élève</th><th style="text-align:right">À couvrir</th>${aeshList.map(a => `<th class="col" style="--c:${couleurAesh(a)}" title="${esc(a.nom)} · quotité ${a.quotite ?? '?'} h">${esc(a.nom)}</th>`).join('')}<th>Total</th><th>Écart</th></tr>`;
  const rows = els.map(e => { const tot = couvertes(e); const ec = e.heures == null ? null : e.heures - tot; const k = ec == null ? '' : ec < 0 ? 'bad' : ec > 0 ? 'warn' : 'ok';
    return `<tr><td class="name"><a href="#/eleves/${e.id}" style="text-decoration:none;color:inherit"><span class="dot" style="background:var(--${e.type === 'Individuel' ? 'indiv' : 'mutu'})"></span><b>${esc(e.nom)}</b> ${esc(e.prenom)}</a> <span class="muted">${esc(e.classe)}</span></td><td class="tot">${hf(e.heures)}</td>
    ${aeshList.map(a => { const x = S.affectations.find(z => z.eleveId === e.id && z.aeshId === a.id); return `<td class="cell ${x && x.heures > 0 ? 'has' : ''} ${x && x.aConfirmer ? 'conf' : ''}">${x && x.heures ? hf(x.heures) : ''}</td>`; }).join('')}
    <td class="tot">${hf(tot)}</td><td class="tot ${k}">${ec == null ? '' : (ec > 0 ? '−' : ec < 0 ? '+' : '') + hf(Math.abs(ec))}</td></tr>`; }).join('');
  const foot = (label, fn) => `<tr class="foot"><td class="name">${label}</td><td></td>${aeshList.map(a => { const [v, k] = fn(a); return `<td class="${k}">${v}</td>`; }).join('')}<td></td><td></td></tr>`;
  $('#page').innerHTML = `<div class="print-title">Grille d'affectation</div><div class="small muted" style="margin-bottom:8px">Saumon = à confirmer · consultation seule : les affectations se modifient depuis la fiche élève ou la fiche AESH</div><div class="table-wrap" style="max-height:calc(100vh - 150px)"><table class="aff"><thead>${head}</thead><tbody>${rows}</tbody><tfoot>
   ${foot('Total affecté', a => [hf(charge(a).tot), ''])}${foot('Quotité', a => [a.quotite == null ? '?' : a.quotite + ' h', ''])}${foot('Reste', a => { const c = charge(a); return [c.reste == null ? '?' : hf(c.reste), c.reste == null ? '' : 'tot ' + c.k]; })}</tfoot></table></div>`;
}
window.confirmerAff = (eid, aid) => { const x = S.affectations.find(z => z.eleveId === eid && z.aeshId === aid), e = eleve(eid), a = aesh(aid); if (!x) return; x.aConfirmer = false; if (!S.affConfirmees.includes(cleAff(x))) S.affConfirmees.push(cleAff(x)); commit('affectation', `Répartition confirmée : ${e ? e.nom + ' ' + e.prenom : eid} ↔ ${a ? a.nom : aid} (${hf(x.heures)})`); };
window.confirmerTout = () => { S.affectations.forEach(a => { if (a.aConfirmer && !S.affConfirmees.includes(cleAff(a))) S.affConfirmees.push(cleAff(a)); a.aConfirmer = false; }); commit('affectation', 'Toutes les répartitions marquées confirmées'); };

/* ====================== DOSSIERS ====================== */
function pageDossiers() {
  setTitle('GEVASCO / MOPPS / PPS');
  const g = stats(S.eleves);
  // ordre voulu par Cécile : en cours de validité, renouvellements (AESHi puis AESHm), premières demandes (AESHi puis AESHm), puis dossiers à monter et vigilance
  const SECTIONS = [
    { st: 'Notifié', titre: 'GEVASCO / MOPPS / PPS en cours de validité', coul: 'var(--ok)', valide: true },
    { st: 'Dossier renouvellement déposé AESHi', titre: 'Dossiers de renouvellement déposés · AESHi', coul: 'var(--indiv)' },
    { st: 'Dossier renouvellement déposé AESHm', titre: 'Dossiers de renouvellement déposés · AESHm', coul: 'var(--mutu)' },
    { st: 'Dossier 1ère demande déposé AESHi', titre: 'Dossiers de première demande déposés · AESHi', coul: 'var(--indiv)' },
    { st: 'Dossier 1ère demande déposé AESHm', titre: 'Dossiers de première demande déposés · AESHm', coul: 'var(--mutu)' },
    { st: 'Dossier à monter', titre: 'Dossiers à monter', coul: 'var(--warn)', fin: true },
    { st: 'Vigilance (sans dossier)', titre: 'Vigilance (sans dossier)', coul: 'var(--muted)', fin: true }];
  const moinsNeuf = iso => { const d = new Date(iso + 'T12:00:00'); d.setMonth(d.getMonth() - 9); return d; };
  const urgent = e => e.notifFin && (new Date(e.notifFin + 'T12:00:00') - Date.now()) / 864e5 < 270;
  const docsCell = e => { const L = [['MOPPS', 'MOPPS'], ['PPS', 'PPS'], ['GEVASCO', 'GEVASCO']].filter(([t]) => docsDeType(e, t).length).map(([t, l]) => lienDoc(e, t, l)); return `<td class="small" style="white-space:nowrap">${L.join(' · ') || '<span class="muted">—</span>'}</td>`; };
  const typePill = e => `<span class="pill ${e.type === 'Individuel' ? 'indiv' : 'mutu'}">${e.type}</span>`;
  const nomCell = e => `<td><a href="#/eleves/${e.id}" style="color:inherit"><b>${esc(e.nom)}</b> ${esc(e.prenom)}</a></td><td class="small">${classeHtml(e)}</td>`;
  const renouvCell = (e, depose) => e.notifFin ? `<td class="small" style="${urgent(e) ? 'color:var(--bad);font-weight:600' : ''}">${moinsNeuf(e.notifFin).toLocaleDateString('fr-FR')}${urgent(e) && !depose ? '<div>à renouveler</div>' : ''}</td>` : '<td class="small muted">—</td>';
  const bloc = s => { let L = S.eleves.filter(e => isActive(e) && e.statut === s.st);
    L = s.valide ? L.sort((a, b) => (a.notifFin || '9999').localeCompare(b.notifFin || '9999') || a.nom.localeCompare(b.nom, 'fr')) : sortEleves(L);
    const tete = s.valide ? '<tr><th>Élève</th><th>Classe</th><th>Type</th><th class="num">Heures notifiées</th><th>Validité de la notification</th><th>À renouveler avant le</th><th>Documents</th></tr>'
      : '<tr><th>Élève</th><th>Classe</th><th>Type</th><th class="num">Heures prévues</th><th>Déposé le</th><th>Notification actuelle jusqu\'au</th><th>À renouveler avant le</th><th>Documents</th><th>Remarques</th></tr>';
    const lignes = L.map(e => s.valide
      ? `<tr class="${urgent(e) ? 'doss-urgent' : ''}">${nomCell(e)}<td>${typePill(e)}</td><td class="num">${e.heures == null ? '—' : hf(e.heures)}</td><td class="small">${e.notifDebut ? frDate(e.notifDebut) + ' → ' : ''}${e.notifFin ? '<b>' + frDate(e.notifFin) + '</b>' : '<span class="muted">date de fin ?</span>'} ${pastilleValidite(e, true)}</td>${renouvCell(e)}${docsCell(e)}</tr>`
      : `<tr>${nomCell(e)}<td>${typePill(e)}</td><td class="num">${e.heuresPrev ? hf(e.heuresPrev) : '<span class="muted">—</span>'}</td><td class="small">${e.depotDate ? frDate(e.depotDate) : '<span class="muted">—</span>'}</td><td class="small">${e.notifFin ? frDate(e.notifFin) + ' ' + pastilleValidite(e, true) : '<span class="muted">—</span>'}</td>${renouvCell(e, true)}${docsCell(e)}<td class="small">${esc(e.remarques || '')}</td></tr>`).join('');
    return `<div class="card doss-bloc" id="doss-${KANBAN.indexOf(s.st) + 1}" style="border-left:4px solid ${s.coul}"><h2 style="margin:0 0 6px">${esc(s.titre)} <span class="pill ${L.length ? 'neutral' : 'ok'}">${L.length}</span></h2>${L.length ? `<div class="tscroll"><table class="t compact">${'<thead>' + tete + '</thead>'}<tbody>${lignes}</tbody></table></div>` : '<div class="small muted">Aucun élève.</div>'}</div>`; };
  const resume = SECTIONS.map(s => { const n = S.eleves.filter(e => isActive(e) && e.statut === s.st).length; return `<a class="doss-chip" href="javascript:void(0)" onclick="document.getElementById('doss-${KANBAN.indexOf(s.st) + 1}').scrollIntoView({behavior:'smooth'})" style="border-left-color:${s.coul}"><b>${n}</b> ${esc(s.titre)}</a>`; }).join('');
  $('#page').innerHTML = `<div class="print-title">GEVASCO / MOPPS / PPS</div><div class="toolbar"><span class="muted small">${g.pending} dossier${g.pending > 1 ? 's' : ''} en cours · ${hf(g.prev)} prévisionnelles. Consultation seule : le statut d'un dossier se modifie depuis la fiche de l'élève. En rouge : notification qui se termine dans moins de 9 mois (dossier à renouveler).</span></div>
  <div class="doss-chips no-print">${resume}</div>${SECTIONS.map(bloc).join('')}`;
}
window.setStatut = (id, st) => { const e = eleve(id); const old = e.statut; e.statut = st; commit('dossier', `${e.nom} ${e.prenom} : ${old} → ${st}`); };
window.notifier = async id => { let e = eleve(id); const t = e.statut.includes('AESHi') ? 'Individuel' : e.statut.includes('AESHm') ? 'Mutualisé' : e.type;
  const h = await saisir(`${e.nom} ${e.prenom} — heures notifiées (${t}) :`, e.heuresPrev ?? e.heures ?? '', { ok: 'Enregistrer' }); if (h === null) return;
  if (Number.isNaN(num(h))) { alert(H_ILLISIBLE); return; } e = eleve(id); if (!e) return;
  const old = e.statut; e.statut = 'Notifié'; e.type = t; e.heures = num(h); e.heuresPrev = null; commit('dossier', `${e.nom} ${e.prenom} notifié ${t} ${hf(e.heures)} (était : ${old})`); location.hash = '#/eleves/' + id; };

/* ====================== ARCHIVES (remplacements) ====================== */
function pageArchives() {
  setTitle('Archives');
  const list = S.archives || [];
  $('#page').innerHTML = `<div class="print-title">Archives des remplacements</div>
  <div class="small muted" style="margin-bottom:10px">Historique des r\u00E9partitions de cr\u00E9neaux enregistr\u00E9es \u00E0 chaque clic sur \u00AB Fin du remplacement \u00BB depuis une fiche AESH.</div>
  ${list.length ? list.map(ar => { const periode = ar.absenceDebut || ar.absenceFin ? ` \u00B7 absence du ${ar.absenceDebut ? new Date(ar.absenceDebut).toLocaleDateString('fr-FR') : '?'} au ${ar.absenceFin ? new Date(ar.absenceFin).toLocaleDateString('fr-FR') : '?'}` : '';
    const byRemp = {}; ar.remplacements.forEach(r => { (byRemp[r.remplacantNom] ||= []).push(r); });
    return `<div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0">${esc(ar.aeshNom)}</h2><span class="small muted">archiv\u00E9 le ${new Date(ar.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}${periode}</span></div>
      ${Object.entries(byRemp).map(([nom, rs]) => `<div style="margin-top:8px"><b>${esc(nom)}</b> a couvert :<ul style="margin:4px 0 0;padding-left:18px">${rs.map(r => `<li>${esc(r.eleveNom)} \u2014 ${JOURS[r.jour - 1]} ${r.debut}-${r.fin}${r.groupe ? ' (' + r.groupe + ')' : ''}</li>`).join('')}</ul></div>`).join('')}
      </div>`; }).join('') : '<div class="empty">Aucune archive pour l\'instant.</div>'}`;
}

/* ====================== PARAMÈTRES / EXPORTS ====================== */
function carteDossiers() {
  const d = DOSS, nbRat = Object.values(d.docs.parEleve).reduce((t, l) => t + l.length, 0);
  const dateFr2 = m => m ? new Date(m).toLocaleDateString('fr-FR') : '—';
  const src = d.source === 'dossier' ? 'Les dossiers sont lus en direct à chaque ouverture de l\'application et au retour sur la fenêtre.' : `Version navigateur / téléphone : liste générée le ${d.maj ? new Date(d.maj).toLocaleString('fr-FR') : '—'} (l'application Mac lit les dossiers en direct).`;
  const edtRows = sortAesh(equipe()).map(a => { const f = d.edt.parAesh[a.id]; return `<tr><td>${esc(a.nom)}</td><td class="small">${f ? esc(f.name) : (a.edt ? '<span class="muted">' + esc(a.edt) + ' (copie enregistrée)</span>' : '<span class="muted">aucun fichier</span>')}</td><td class="small">${f ? dateFr2(f.mtime) : '—'}</td></tr>`; }).join('');
  const classer = d.docs.aClasser.map(a => `<li><a href="javascript:ouvrirDoc(${a.fichier.i})">${esc(a.fichier.name)}</a> <span class="small muted">— ${a.candidats.length ? 'élève douteux : ' + a.candidats.map(e => esc(e.nom + ' ' + e.prenom)).join(' / ') : 'aucun élève reconnu'}</span></li>`).join('');
  return `<div class="card" style="margin-top:14px"><h2>Documents et EDT papier <span class="small muted">mise à jour automatique</span></h2>
    <p class="small muted" style="margin:0 0 8px">${src} Dossiers : « Aménagements / Notifications » (${d.nbDocs} fichier${d.nbDocs > 1 ? 's' : ''}, ${nbRat} rattaché${nbRat > 1 ? 's' : ''} à un élève) et « EDT AESH » (${d.nbEdt} fichier${d.nbEdt > 1 ? 's' : ''}). Rien à saisir : dépose les fichiers dans les dossiers, chaque année, avec <b>NOM Prénom</b> dans le nom du fichier ; l'EDT papier le plus récent de chaque AESH remplace l'ancien.</p>
    <h3 style="margin:10px 0 4px">Documents à classer <span class="pill ${d.docs.aClasser.length ? 'warn' : 'ok'}">${d.docs.aClasser.length}</span></h3>
    ${d.docs.aClasser.length ? `<p class="small muted" style="margin:0 0 4px">Ces fichiers ne portent pas de nom d'élève reconnu (ou l'élève n'a pas de fiche) : renomme-les dans le dossier avec NOM Prénom, ils se rangeront seuls.</p><ul style="margin:0;padding-left:18px">${classer}</ul>` : '<p class="small muted" style="margin:0">Tous les fichiers sont rattachés à un élève.</p>'}
    <h3 style="margin:12px 0 4px">EDT papier des AESH</h3>
    <table class="t compact"><thead><tr><th>AESH</th><th>Fichier affiché</th><th>Modifié le</th></tr></thead><tbody>${edtRows}</tbody></table>
    ${d.edt.aClasser.length ? `<p class="small" style="color:var(--warn);margin:6px 0 0">Fichiers « EDT AESH » non reconnus : ${d.edt.aClasser.map(f => esc(f.name)).join(', ')}</p>` : ''}
  </div>`;
}
function pageParametres() {
  setTitle('Données & exports'); setTimeout(() => { if (location.hash === '#/parametres') $('#page').insertAdjacentHTML('beforeend', carteDossiers()); }, 0);
  $('#page').innerHTML = `<div class="grid g2">
   <div class="card"><h2>Établissement</h2><div class="form-grid"><label class="f">Nom<input type="text" id="p-etab" value="${esc(S.etablissement)}"></label><label class="f">Année scolaire<input type="text" id="p-annee" value="${esc(S.annee)}"></label></div><div class="toolbar" style="margin:10px 0 0"><button class="btn primary" onclick="enregistrerEtab()">Enregistrer</button></div>
    <h2 style="margin-top:18px">Sauvegarde JSON</h2><p class="small muted">Le JSON contient tout (élèves, AESH, affectations, créneaux, journal). C'est ta sauvegarde de référence : exporte-le après chaque séance de travail et garde-le dans un dossier sûr. « Exporter les fiches élèves » donne un seul fichier avec chaque élève, son numéro de fiche (QR code) et tous les champs de sa fiche : document confidentiel, pas une sauvegarde.</p>
    <div class="toolbar"><button class="btn primary" onclick="exportJSON()">Exporter JSON</button><button class="btn" onclick="exportFichesJSON()">Exporter les fiches élèves (JSON)</button><label class="btn">Importer JSON<input type="file" accept=".json" class="sr" onchange="importJSON(this.files[0]);this.value=''"></label></div>
    <h2 style="margin-top:18px">Mise à jour préparée</h2><p class="small muted">Fichier préparé par Claude (emplois du temps AESH lus sur les EDT papier, dates de notification…) : tu vérifies les correspondances et les changements avant qu'ils soient enregistrés.</p>
    <div class="toolbar"><label class="btn">Importer une mise à jour (EDT, fiches élèves, conseils de classe)<input type="file" accept=".json" class="sr" onchange="importEdtAesh(this.files[0]);this.value=''"></label><button class="btn" onclick="annulerEdtAesh()">Annuler la dernière mise à jour</button></div>
    <h2 style="margin-top:18px">Excel / CSV</h2><p class="small muted">Excel = 4 onglets (Élèves, AESH, Affectation, Créneaux). Nécessite une connexion la première fois (librairie chargée à la volée) ; sinon le CSV fonctionne hors ligne.</p>
    <div class="toolbar"><button class="btn" onclick="exportExcel()">Exporter Excel</button><button class="btn" onclick="exportCSV()">Exporter CSV (élèves)</button></div>
    <h2 style="margin-top:18px">Word</h2><p class="small muted">Documents .doc ouvrables dans Word / LibreOffice : liste des élèves, fiche élève (depuis sa page), fiche AESH (depuis sa page), synthèse.</p>
    <div class="toolbar"><button class="btn" onclick="exportWordListe()">Liste élèves</button><button class="btn" onclick="exportWordSynthese()">Synthèse</button></div>
    <h2 style="margin-top:18px">PDF</h2><p class="small muted">Chaque page a une mise en page d'impression : ouvre la page voulue puis « Imprimer / PDF » (choisir « Enregistrer au format PDF »). Les fiches élève et AESH tiennent sur une page A4.</p></div>
   <div class="card"><h2>Zone de danger</h2><p class="small muted">Réinitialiser remet les données de départ (import des tableaux Individuels / Mutualisés). Tes saisies dans ce navigateur sont perdues — exporte un JSON avant.</p>
    <div class="toolbar"><button class="btn danger" onclick="reinitialiser()">Réinitialiser</button>
    <button class="btn danger" onclick="viderPlanning()">Vider le planning</button></div>
    <h2 style="margin-top:18px">Listes de valeurs</h2><p class="small">Statuts de dossier : ${STATUTS.map(s => `<span class="pill neutral">${s}</span>`).join(' ')}</p><p class="small">Sites : ${SITES.join(', ')} · Niveaux : ${NIVEAUX.join(', ')}</p>
    <h2 style="margin-top:18px">Chiffres</h2><p class="small muted">${S.eleves.length} élèves (${S.eleves.filter(e => e.archive).length} archivés) · ${equipe().length} AESH${S.aesh.length > equipe().length ? ' (+ ' + (S.aesh.length - equipe().length) + ' sortie' + (S.aesh.length - equipe().length > 1 ? 's' : '') + ' de l\u2019équipe)' : ''} · ${S.classes.length} classes · ${S.affectations.length} affectations · ${S.creneaux.length} créneaux · ${S.journal.length} entrées de journal · ${(JSON.stringify(S).length / 1024).toFixed(0)} Ko</p></div></div>
  ${carteRegles()}
  ${carteCalendrier()}`;
}
/* ---- Calendrier scolaire (à mettre à jour chaque année) ---- */
function carteCalendrier() {
  const cal = S.calendrier; const fr = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const semaines = []; if (cal.refLundi) { const d = lundiDe(aujourdhui()); for (let i = 0; i < 10; i++) { const iso = isoLocal(d); const q = quinzaineDe(iso); semaines.push(`<span class="pill ${q === 'Q1' ? 'indiv' : q === 'Q2' ? 'mutu' : 'neutral'}" title="Semaine du ${fr(iso)}">${fr(iso)} : ${q || 'vacances'}</span>`); d.setDate(d.getDate() + 7); } }
  const inp = (t, v, js, w = '') => `<input type="${t}" value="${esc(v || '')}" onchange="${js}" ${w ? `style="width:${w}"` : ''}>`;
  return `<div class="card" style="margin-top:14px"><h2>Calendrier scolaire <span class="small muted">à mettre à jour chaque année</span></h2>
    <p class="small muted" style="margin:0 0 10px"><b>Comment lire :</b> Q1 et Q2 sont les deux semaines qui alternent ; elles alternent uniquement sur les semaines de cours (les vacances sont sautées). Un créneau « Q1 seulement » ou « Q2 seulement » compte 0,5 h en moyenne ; un créneau des deux semaines compte 1 h. Légende : mauve = Q1, vert = Q2, gris = vacances.</p>
    <div class="form-grid"><label class="f">Année scolaire<input type="text" value="${esc(cal.annee || S.annee)}" onchange="setCal('annee',this.value)"></label>
      <label class="f">Lundi d'une semaine de référence<input type="date" value="${cal.refLundi || ''}" onchange="setCal('refLundi',this.value)"></label>
      <label class="f">Cette semaine de référence est en<select onchange="setCal('refQ',this.value)"><option ${cal.refQ === 'Q1' ? 'selected' : ''}>Q1</option><option ${cal.refQ === 'Q2' ? 'selected' : ''}>Q2</option></select></label></div>
    <div style="margin:10px 0">${semaines.join(' ') || '<span class="muted small">Renseigne une semaine de référence pour voir l\'alternance.</span>'}</div>
    <div class="grid g2"><div><h3 style="margin:8px 0">Vacances</h3>
      <table class="t compact"><thead><tr><th>Nom</th><th>Du</th><th>Au</th><th></th></tr></thead><tbody>${(cal.vacances || []).map((v, i) => `<tr><td>${inp('text', v.nom, `setCalLigne('vacances',${i},'nom',this.value)`, '110px')}</td><td>${inp('date', v.debut, `setCalLigne('vacances',${i},'debut',this.value)`)}</td><td>${inp('date', v.fin, `setCalLigne('vacances',${i},'fin',this.value)`)}</td><td><button class="btn sm ghost" onclick="delCalLigne('vacances',${i})" title="Retirer">✕</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucune période.</td></tr>'}</tbody></table>
      <button class="btn sm" style="margin-top:6px" onclick="addCalLigne('vacances')">+ Période de vacances</button></div>
    <div><h3 style="margin:8px 0">Jours fériés</h3>
      <table class="t compact"><thead><tr><th>Nom</th><th>Date</th><th></th></tr></thead><tbody>${(cal.feries || []).map((v, i) => `<tr><td>${inp('text', v.nom, `setCalLigne('feries',${i},'nom',this.value)`, '150px')}</td><td>${inp('date', v.date, `setCalLigne('feries',${i},'date',this.value)`)}</td><td><button class="btn sm ghost" onclick="delCalLigne('feries',${i})" title="Retirer">✕</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Aucun jour férié.</td></tr>'}</tbody></table>
      <button class="btn sm" style="margin-top:6px" onclick="addCalLigne('feries')">+ Jour férié</button></div></div>
    <div class="toolbar" style="margin:12px 0 0"><button class="btn danger" onclick="nouvelleAnneeCalendrier()">Préparer une nouvelle année</button><span class="small muted">vide les vacances et jours fériés, pour les ressaisir</span></div></div>`;
}
window.setCal = (k, v) => { S.calendrier[k] = v; commit('param', `Calendrier : ${k} modifié`); };
window.setCalLigne = (liste, i, k, v) => { S.calendrier[liste][i][k] = v; commit('param', `Calendrier : ${liste} modifié`); };
window.addCalLigne = liste => { S.calendrier[liste].push(liste === 'vacances' ? { nom: '', debut: '', fin: '' } : { nom: '', date: '' }); commit('param', `Calendrier : ligne ajoutée (${liste})`); };
window.delCalLigne = (liste, i) => { S.calendrier[liste].splice(i, 1); commit('param', `Calendrier : ligne retirée (${liste})`); };
window.enregistrerEtab = () => { S.etablissement = document.getElementById('p-etab').value; S.annee = document.getElementById('p-annee').value; commit('param', 'Paramètres modifiés'); toast('Enregistré'); };
window.viderPlanning = async () => { if (await demander('Supprimer tous les créneaux du planning ?', { ok: 'Vider le planning', danger: true })) { S.creneaux = []; commit('planning', 'Planning vidé'); } };
// Réinitialiser : sur un appareil synchronisé, on reprend les données en ligne (jamais un envoi de données vides à tous les appareils)
window.reinitialiser = async () => { if (!(await demander('Remettre les données de cet appareil à zéro ?\n\nSi la synchro est connectée, cet appareil reprend ensuite les données en ligne de tes autres appareils.', { ok: 'Réinitialiser cet appareil', danger: true }))) return;
  try { localStorage.setItem(KEY + '-avant-reinit', localStorage.getItem(KEY) || ''); } catch (e) { } ['cockpit-sync-vu2', 'cockpit-sync-base2'].forEach(k => { try { localStorage.removeItem(k); } catch (e) { } }); try { indexedDB.deleteDatabase('cockpit-sync'); } catch (e) { }
  localStorage.removeItem(KEY); location.reload(); };
window.nouvelleAnneeCalendrier = async () => { if (!(await demander('Vider les vacances et les jours fériés pour préparer la nouvelle année scolaire ? (les créneaux ne sont pas touchés)', { ok: 'Continuer' }))) return; const an = await saisir('Nouvelle année scolaire (ex. 2027-2028) :', '', { ok: 'Enregistrer' }); if (an === null) return; S.calendrier = { annee: an || '', refLundi: '', refQ: 'Q1', vacances: [], feries: [] }; commit('param', 'Calendrier : nouvelle année préparée'); };
// Synchro : un remplacement retiré sur cet appareil ne revient pas avec les données (plus anciennes) d'un autre appareil
function garderRetraits(d) { const loc = (S && S.prisesRetirees) || {}, RT = d.prisesRetirees = d.prisesRetirees || {};
  Object.keys(loc).forEach(id => { if (!RT[id] || (loc[id].le || '') > (RT[id].le || '')) RT[id] = loc[id]; });
  d.prisesOcc = (d.prisesOcc || []).filter(x => { const t = RT[x.occId]; return !t || (x.priseLe || '') > (t.priseLe || ''); }); return d; }
/* 20/11 : données reçues d'un autre appareil PENDANT une saisie (fenêtre ouverte, champ en cours) : on ne remplace pas la page sous
   les doigts. Elles sont enregistrées tout de suite (la synchro reste juste), affichées dès la fin de la saisie, et si la saisie
   est validée entre-temps, les deux sont réunies (rien n'est perdu, ni ici ni sur l'autre appareil). */
let syncEnAttente = null; // { base : état affiché avant la saisie, recu : état reçu }
function editionEnCours() {
  if (document.querySelector('.boite-ui')) return true;
  const m = document.getElementById('modal'); if (m && m.firstElementChild) return true;
  const a = document.activeElement, page = document.getElementById('page');
  return !!(a && page && page.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(checkbox|radio|button|file)$/i.test(a.type || ''));
}
function reunirSyncEnAttente() {
  if (!syncEnAttente) return; const { base, recu } = syncEnAttente; syncEnAttente = null;
  const R2 = window.cockpitSyncTest && window.cockpitSyncTest.reunirEtats;
  S = migrate(R2 ? R2(base, JSON.parse(JSON.stringify(S)), recu) : recu);
}
function appliquerSyncEnAttente() {
  if (!syncEnAttente || editionEnCours()) return;
  S = migrate(syncEnAttente.recu); syncEnAttente = null; verifierRetours(); render();
}
document.addEventListener('focusout', () => setTimeout(appliquerSyncEnAttente, 50));
window.cockpitSync = { cle: KEY, apresSynchro: () => { if (!editionEnCours()) verifierRetours(); }, appliquer: d => {
  const recu = migrate(garderRetraits(d)); const fus = DOUBLONS_FUSIONNES.slice();
  if (fus.length) { recu.journal.unshift({ date: new Date().toISOString(), type: 'eleve', texte: 'Doublons fusionnés : ' + fus.join(', ') }); recu._savedAt = new Date().toISOString(); }
  if (editionEnCours()) { // la page reste telle quelle pendant la saisie
    if (!syncEnAttente) syncEnAttente = { base: JSON.parse(JSON.stringify(S)) };
    syncEnAttente.recu = recu; localStorage.setItem(KEY, JSON.stringify(recu)); return;
  }
  syncEnAttente = null; S = recu; localStorage.setItem(KEY, JSON.stringify(S)); verifierRetours(); render(); } }; // retours d'absence aussi vérifiés après réception // synchro chiffrée (js/sync.js)
window.exportJSON = () => dl(`cockpit-pas_${S.annee}_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(S, null, 1));
/* 22/11 : export de toutes les fiches élèves dans un seul fichier JSON, téléchargé sur l'appareil (rien n'est envoyé en ligne).
   Pour chaque élève : son numéro de fiche (celui du QR code / de la puce NFC), tous les champs de sa fiche, ses AESH (heures),
   ses créneaux et le contenu de sa fiche AESH (ce que voit la personne qui scanne). Fichier de lecture : ce n'est pas une sauvegarde. */
window.exportFichesJSON = () => {
  const codes = (S.fiches && S.fiches.codes) || {}, site = String((S.fiches && S.fiches.site) || '').replace(/\/?$/, '/');
  const copie = o => JSON.parse(JSON.stringify(o ?? null));
  const nomA = id => (aesh(id) || {}).nom || '';
  const L = S.eleves.map(e => {
    const num = codes[e.id] ? String(codes[e.id]) : '', ap = apercuEleve(e);
    const affs = S.affectations.filter(a => a.eleveId === e.id).map(a => ({ aesh: nomA(a.aeshId), heures: a.heures ?? 0, ...(a.aConfirmer ? { aConfirmer: true } : {}) }));
    const crs = S.creneaux.filter(c => c.eleveId === e.id).slice().sort((a, b) => (a.jour - b.jour) || String(a.debut).localeCompare(String(b.debut))).map(c => {
      const x = copie(c); ['id', 'eleveId', 'aeshId', 'remplacantId', 'jour', 'debut', 'fin'].forEach(k => delete x[k]);
      return { jour: JOURS_LONGS[c.jour - 1] || c.jour, debut: c.debut, fin: c.fin, aesh: nomA(c.aeshId), ...(c.remplacantId ? { remplacant: nomA(c.remplacantId) } : {}), ...x };
    });
    return { numero: num, lienQR: num && site ? site + '#' + num : '', nom: e.nom, prenom: e.prenom, classe: e.classe, ...copie(e),
      aesh: affs, creneaux: crs, ficheAesh: { classe: e.classe || '', site: e.site || '', dispositif: libDisp(e) || '', accompagnement: ap.accompagnement, aides: ap.aides || [] } };
  }).sort((a, b) => (a.numero ? 0 : 1) - (b.numero ? 0 : 1) || Number(a.numero || 0) - Number(b.numero || 0) || String(a.nom).localeCompare(String(b.nom), 'fr') || String(a.prenom).localeCompare(String(b.prenom), 'fr'));
  const out = { type: 'fiches-eleves', note: 'Export des fiches élèves (lecture). Document confidentiel. Ce n\'est pas une sauvegarde : il ne se réimporte pas.', etablissement: S.etablissement || '', annee: S.annee || '', exporteLe: new Date().toISOString(),
    nombre: L.length, avecNumero: L.filter(x => x.numero).length, eleves: L };
  dl(`fiches-eleves_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(out, null, 1));
  toast(`${L.length} fiches élèves exportées (${out.avecNumero} avec numéro) : fichier dans Téléchargements`);
};
// Importer JSON = remettre une sauvegarde complète : cela REMPLACE toutes les données (et celles des autres appareils synchronisés).
// 20/11 : confirmation dans l'appli avec la date et le nombre d'élèves du fichier, copie des données actuelles gardée ;
// un fichier « mise à jour » déposé ici par erreur part dans « Importer une mise à jour » (rien n'est remplacé).
window.importJSON = file => { if (!file) return; const r = new FileReader(); r.onload = async () => {
  let d; try { d = JSON.parse(r.result); } catch { return alert('Fichier JSON illisible.'); }
  if (d && d.type === 'edt-aesh') { toast('Fichier de mise à jour : ouverture de « Importer une mise à jour »'); return window.importEdtAesh(file); }
  if (d && d.type === 'fiches-eleves') return toast("Ce fichier est l'export des fiches élèves (lecture seule) : il ne remplace pas les données. Choisis un fichier cockpit-pas_….json.");
  if (!d || !Array.isArray(d.eleves) || !Array.isArray(d.aesh)) return alert("Ce fichier n'est pas une sauvegarde complète du cockpit.");
  const nF = d.eleves.filter(e => !e.archive).length, nI = S.eleves.filter(e => !e.archive).length, quand = d._savedAt ? new Date(d._savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'date inconnue';
  const plusVieux = d._savedAt && S._savedAt && d._savedAt < S._savedAt;
  if (!(await demander(`Remplacer TOUTES les données par cette sauvegarde ?\n\nFichier : ${file.name}\nEnregistré le ${quand} · ${nF} élèves (actuellement ${nI}).${plusVieux ? '\n\n⚠ Cette sauvegarde est plus ancienne que tes données actuelles : ce que tu as saisi depuis sera remplacé, aussi sur tes autres appareils.' : ''}\n\nUne copie des données actuelles est gardée sur cet appareil.`, { ok: 'Remplacer par cette sauvegarde', danger: true }))) return;
  try { localStorage.setItem(KEY + '-avant-import', localStorage.getItem(KEY) || ''); } catch (e) { }
  S = migrate(d); log('import', `JSON importé : ${file.name} (${quand})`); save(); render(); toast('Import réussi'); }; r.readAsText(file); };
/* ---- Mise à jour d'emplois du temps AESH depuis un fichier préparé (type « edt-aesh ») ----
   Le fichier nomme l'AESH et les élèves (NOM Prénom) ; rien n'est remplacé avant ta validation.
   Pour chaque AESH : ses créneaux sont remplacés par ceux du fichier (un créneau identique garde son id,
   donc ses remplacements en cours), les heures d'affectation sont mises à jour. */
const nrmNom = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]+/g, ' ').trim();
const motsDe = x => nrmNom(x).split(' ').filter(Boolean);
const trouverAesh = nom => { const m = motsDe(nom); if (!m.length) return []; return equipe().filter(a => { const t = motsDe(a.nom); return m.every(w => t.includes(w)); }); };
const trouverEleve = (nom, classe) => { const m = motsDe(nom); if (!m.length) return []; let L = S.eleves.filter(e => { const t = motsDe(e.nom + ' ' + e.prenom); return m.every(w => t.includes(w)); }); if (L.length > 1 && classe) { const f = L.filter(e => normClasse(e.classe) === normClasse(classe)); if (f.length) L = f; } if (L.length > 1) { const act = L.filter(isActive); if (act.length) L = act; } return L; };
const heuresCreneaux = L => L.reduce((t, c) => t + (c.groupe ? 0.5 : 1) * Math.max(0.5, Math.round((t2m(c.fin) - t2m(c.debut)) / 30) * 0.5), 0);
let EDT_IMPORT = null;
window.importEdtAesh = file => { if (!file) return; const r = new FileReader(); r.onload = () => {
  let d; try { d = JSON.parse(r.result); if (d.type !== 'edt-aesh' || (!Array.isArray(d.edt) && !Array.isArray(d.eleves) && !Array.isArray(d.conseils) && !Array.isArray(d.affectations))) throw 0; d.edt = d.edt || []; d.eleves = d.eleves || []; d.affectations = d.affectations || []; } catch { alert("Ce fichier n'est pas un fichier d'emplois du temps AESH."); return; }
  EDT_IMPORT = d;
  const optA = (sel) => `<option value="">— choisir —</option>` + sortAesh(equipe()).map(a => `<option value="${a.id}" ${sel === a.id ? 'selected' : ''}>${esc(a.nom)}</option>`).join('');
  const optE = (sel) => `<option value="">— choisir —</option>` + sortEleves(S.eleves).map(e => `<option value="${e.id}" ${sel === e.id ? 'selected' : ''}>${esc(e.nom)} ${esc(e.prenom)} — ${esc(e.classe)}${e.archive ? ' (archivé)' : ''}</option>`).join('');
  const blocs = d.edt.map((x, i) => { const ca = trouverAesh(x.aesh); const aId = ca.length === 1 ? ca[0].id : '';
    const noms = [...new Set(x.creneaux.map(c => c.eleve))];
    const lignes = noms.map((n, j) => { const c0 = x.creneaux.find(c => c.eleve === n); const ce = trouverEleve(n, c0.classe); const hC = heuresCreneaux(x.creneaux.filter(c => c.eleve === n)); const hF = x.heures && x.heures[n];
      return `<tr><td><b>${esc(n)}</b> <span class="muted small">${esc(c0.classe || '')}</span></td><td><select name="e${i}_${j}">${optE(ce.length === 1 ? ce[0].id : '')}</select>${ce.length === 1 ? '' : `<div class="small" style="color:var(--warn)">${ce.length ? 'plusieurs élèves possibles' : 'élève non trouvé'} : choisis-le</div>`}</td><td class="num">${hf(hF ?? hC)}${hF != null && Math.abs(hF - hC) > 0.01 ? `<div class="small" style="color:var(--warn)">créneaux : ${hf(hC)}</div>` : ''}</td></tr>`; }).join('');
    return `<div class="card" style="margin:10px 0"><h3 style="margin:0 0 6px">${esc(x.aesh)}${x.contrat ? ` <span class="small muted">contrat ${hf(x.contrat)}</span>` : ''}</h3>
      <label class="f">AESH dans le cockpit<select name="a${i}">${optA(aId)}</select></label>${aId ? '' : `<div class="small" style="color:var(--warn)">${ca.length ? 'plusieurs AESH possibles' : 'AESH non trouvée'} : choisis-la</div>`}
      <table class="t compact" style="margin-top:8px"><thead><tr><th>Dans le fichier</th><th>Élève dans le cockpit</th><th class="num">Heures</th></tr></thead><tbody>${lignes}</tbody></table>
      <div class="small muted">${x.creneaux.length} créneaux${x.note ? ' · ' + esc(x.note) : ''}</div></div>`; }).join('');
  const LIB_CHAMPS = { cours: 'Emploi du temps de la classe', coursMaj: 'EDT de classe reçu le', notifDebut: 'Début notification', notifFin: 'Fin notification', gevasco: 'GEVASCO (validité)', gevascoDate: 'Dernière réunion GEVASCO', heures: "Heures à couvrir", statut: 'Statut du dossier', outilsDocs: 'Fiches outils (profil écrit dans les documents)', aSavoir: 'À savoir (profil connu de la coordinatrice)' };
  const valTxt = (k, v) => k === 'aSavoir' && v && typeof v === 'object' ? esc(((v.profils || []).map(profilTitre).concat(v.texte ? [v.texte] : [])).join(' · ') || '—') : k === 'outilsDocs' && Array.isArray(v) ? (v.length ? v.map(x => esc(profilTitre(x.id))).join(', ') : '—') : Array.isArray(v) ? (v.length ? v.length + ' cours' : '—') : v == null || v === '' ? '—' : /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? frDate(v) : k === 'heures' ? hf(v) : esc(v);
  const blocsE = d.eleves.length ? `<div class="card" style="margin:10px 0"><h3 style="margin:0 0 6px">Fiches élèves</h3><table class="t compact"><thead><tr><th>Dans le fichier</th><th>Élève dans le cockpit</th><th>Changements</th></tr></thead><tbody>${d.eleves.map((x, i) => { const ce = trouverEleve(x.eleve, x.classe); const e0 = ce.length === 1 ? ce[0] : null;
      const nv = x.nouveau && !ce.length;
      return `<tr><td><b>${esc(x.eleve)}</b>${x.note ? `<div class="small muted">${esc(x.note)}</div>` : ''}</td><td><select name="fe${i}">${x.nouveau ? `<option value="__nouveau" ${nv ? 'selected' : ''}>➕ Créer la fiche (${esc(x.nouveau.classe || '')})</option>` : ''}${optE(e0 && !nv ? e0.id : '').replace(nv ? ' selected' : '\u0000', '')}</select>${e0 || nv ? '' : `<div class="small" style="color:var(--warn)">${ce.length ? 'plusieurs élèves possibles' : 'élève non trouvé'} : choisis-le</div>`}${nv ? '<div class="small muted">nouvel élève : la fiche sera créée</div>' : ''}</td><td class="small">${Object.entries(x.champs || {}).map(([k, v]) => `<label style="display:block"><input type="checkbox" name="fc${i}_${k}" checked> ${esc(LIB_CHAMPS[k] || k)} : ${e0 ? valTxt(k, e0[k]) + ' → ' : ''}<b>${valTxt(k, v)}</b></label>`).join('')}${Array.isArray(x.suivis) && x.suivis.length ? `<label style="display:block"><input type="checkbox" name="fs${i}" checked> Suivis médicaux : ${x.suivis.map(su => { const deja = e0 && (e0.suivis || []).some(y => nrmNom(y.nom) === nrmNom(su.nom)); return `<b>${esc(su.nom)}</b>${su.detail ? ' (' + esc(su.detail) + ')' : ''}${deja ? ' <span class="muted">déjà noté</span>' : ''}`; }).join(', ')}</label>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '';
  const blocsC = Array.isArray(d.conseils) && d.conseils.length ? (() => { const exist = (S.conseils || []).filter(c => c.periode === d.periode); return `<div class="card" style="margin:10px 0"><h3 style="margin:0 0 6px">Conseils de classe${d.periode ? ' · ' + esc(d.periode) : ''} <span class="small muted">${d.conseils.length} conseil${d.conseils.length > 1 ? 's' : ''}</span></h3>${exist.length ? `<p class="small" style="margin:0 0 6px;color:var(--warn)">Les ${exist.length} conseils déjà enregistrés pour cette période sont remplacés par ceux du fichier.</p>` : ''}<table class="t compact"><thead><tr><th>Date</th><th>Heure</th><th>Classe</th><th>Salle</th><th>Présidé par</th></tr></thead><tbody>${d.conseils.slice().sort(ccTri).map(c => `<tr><td>${jourDe(c.date)} ${frDate(c.date)}</td><td>${heureTxt(c.heure)}</td><td><b>${esc(c.classe)}</b> ${esc(c.precision || '')}</td><td>${esc(c.salle || '')}</td><td>${esc(c.preside || '')}</td></tr>`).join('')}</tbody></table></div>`; })() : '';
  const blocsAf = d.affectations.length ? `<div class="card" style="margin:10px 0"><h3 style="margin:0 0 6px">AESH à ajouter</h3><p class="small muted" style="margin:0 0 6px">L'AESH est ajoutée à l'élève avec ces heures ; ses créneaux d'EDT ne changent pas.</p><table class="t compact"><thead><tr><th>Élève</th><th>AESH dans le cockpit</th><th class="num">Heures</th></tr></thead><tbody>${d.affectations.map((x, i) => { const ca = trouverAesh(x.aesh); const dansFichier = d.eleves.findIndex(y => y.eleve === x.eleve); const ce = dansFichier >= 0 ? [] : trouverEleve(x.eleve, x.classe);
      return `<tr><td><b>${esc(x.eleve)}</b> <span class="muted small">${esc(x.classe || '')}</span>${dansFichier >= 0 ? '<div class="small muted">élève de la liste ci-dessus</div>' : `<div><select name="ae${i}">${optE(ce.length === 1 ? ce[0].id : '')}</select></div>`}</td><td><select name="aa${i}">${optA(ca.length === 1 ? ca[0].id : '')}</select>${ca.length === 1 ? '' : '<div class="small" style="color:var(--warn)">choisis l\'AESH</div>'}</td><td class="num">${hf(+x.heures || 0)}</td></tr>`; }).join('')}</tbody></table></div>` : '';
  modal(`<h2>Importer une mise à jour préparée</h2><p class="small muted" style="margin:0 0 6px">Fichier : ${esc(file.name)}${d.source ? ' · ' + esc(d.source) : ''}. Vérifie les correspondances puis Enregistrer : les créneaux de chaque AESH ci-dessous sont remplacés par ceux du fichier (un créneau inchangé garde ses remplacements en cours) et ses heures par élève sont mises à jour. Les fiches élèves listées reçoivent les nouvelles valeurs cochées (le statut du dossier est recalculé d'après la date de fin de notification). Une copie de sauvegarde est gardée : bouton « Annuler la dernière mise à jour » dans Données & exports.</p>${blocsC}${blocsE}${blocsAf}${blocs}
    ${d.edt.length ? '' : '<span hidden>'}<label class="small" style="display:block;margin-top:6px"><input type="checkbox" name="retirer" checked> Retirer l'AESH des élèves qu'elle suivait et qui ne sont plus dans son nouvel EDT</label>${d.edt.length ? '' : '</span>'}`, f => appliquerEdtAesh(f));
}; r.readAsText(file); };
function appliquerEdtAesh(f) {
  const d = EDT_IMPORT; if (!d) return;
  const plans = d.edt.map((x, i) => { const noms = [...new Set(x.creneaux.map(c => c.eleve))]; const ids = {}; noms.forEach((n, j) => ids[n] = f['e' + i + '_' + j]); return { x, aId: f['a' + i], noms, ids }; });
  const manque = plans.filter(p => !p.aId || p.noms.some(n => !p.ids[n]));
  if (manque.length || d.eleves.some((x, i) => !f['fe' + i]) || d.affectations.some((x, i) => !f['aa' + i] || (d.eleves.findIndex(y => y.eleve === x.eleve) < 0 && !f['ae' + i]))) { alert('Choisis l\'AESH et chaque élève avant d\'enregistrer.'); return false; }
  if (new Set(plans.map(p => p.aId)).size < plans.length) { alert('La même AESH est choisie pour deux emplois du temps.'); return false; }
  try { localStorage.setItem(KEY + '-avant-edt', JSON.stringify({ le: new Date().toISOString(), etat: S })); } catch (e) { const fm = $('#mform'); if (!(fm && fm.dataset.sansCopie)) { demander('Impossible de garder une copie de sauvegarde (mémoire pleine). Continuer quand même ?', { ok: 'Continuer sans copie' }).then(oui => { const f2 = $('#mform'); if (oui && f2) { f2.dataset.sansCopie = '1'; $('#m-ok').click(); } }); return false; } }
  const resume = [];
  plans.forEach(({ x, aId, noms, ids }) => { const a = aesh(aId);
    const anciens = S.creneaux.filter(c => c.aeshId === aId); const cle = c => [c.eleveId, c.jour, c.debut, c.fin, c.groupe || ''].join('|');
    const parCle = {}; anciens.forEach(c => { (parCle[cle(c)] ||= []).push(c); });
    const nouveaux = x.creneaux.map(c => { const n = { eleveId: ids[c.eleve], aeshId: aId, jour: +c.jour, debut: c.debut, fin: c.fin, ...(c.groupe ? { groupe: c.groupe } : {}) }; const ex = (parCle[cle(n)] || []).shift();
      const extra = { ...(c.matiere ? { matiere: c.matiere } : {}), ...(c.salle ? { salle: c.salle } : {}) };
      if (ex) { delete ex.matiere; delete ex.salle; return Object.assign(ex, extra); } return { id: uid('k'), ...n, ...extra }; });
    const gardes = nouveaux.filter(c => anciens.includes(c)).length;
    S.creneaux = S.creneaux.filter(c => c.aeshId !== aId).concat(nouveaux);
    const suivis = new Set(Object.values(ids));
    noms.forEach(n => { const eid = ids[n]; const h = (x.heures && x.heures[n] != null) ? +x.heures[n] : heuresCreneaux(x.creneaux.filter(c => c.eleve === n));
      const af = S.affectations.find(y => y.aeshId === aId && y.eleveId === eid);
      if (af) { af.heures = h; af.aConfirmer = false; } else S.affectations.push({ eleveId: eid, aeshId: aId, heures: h, aConfirmer: false }); });
    let retires = 0; if (f.retirer) { const avant = S.affectations.length; S.affectations = S.affectations.filter(y => y.aeshId !== aId || suivis.has(y.eleveId)); retires = avant - S.affectations.length; }
    resume.push(`${a.nom} : ${nouveaux.length} créneaux (${gardes} inchangés), ${noms.map(n => { const e = eleve(ids[n]); return `${e.nom} ${e.prenom} ${hf(S.affectations.find(y => y.aeshId === aId && y.eleveId === ids[n]).heures)}`; }).join(', ')}${retires ? `, ${retires} élève${retires > 1 ? 's' : ''} retiré${retires > 1 ? 's' : ''}` : ''}`); });
  d.eleves.forEach((x, i) => { if (f['fe' + i] !== '__nouveau' || !x.nouveau) return; const n = x.nouveau;
    const obj = { nom: '', prenom: '', classe: '', site: 'Collège', niveau: '', type: 'Mutualisé', statut: 'Notifié', heures: null, heuresPrev: null, gevasco: '', adresse: '', responsables: '', tel: '', email: '', pp: '', notifDebut: '', notifFin: '', numDossier: '', remarques: '', archive: false, ...n, nom: String(n.nom || '').trim().toUpperCase(), id: uid('e') };
    if (obj.statut !== 'Notifié') obj.statutManuel = true;
    if (obj.classe && !S.classes.some(c => c.nom === obj.classe)) S.classes.push({ id: uid('c'), site: obj.site, niveau: obj.niveau, nom: obj.classe, effectif: null, pp: '' });
    S.eleves.push(obj); f['fe' + i] = obj.id; log('eleve', `Élève ajouté : ${obj.nom} ${obj.prenom} (${obj.classe}, ${obj.type}, ${obj.statut}) (mise à jour préparée)`); resume.push(`${obj.nom} ${obj.prenom} : fiche créée (${obj.classe}, ${obj.type}${obj.heures != null ? ', ' + hf(obj.heures) : ''})`); });
  if (d.eleves.some(x => x.nouveau) && typeof synchroDispositifs === 'function') synchroDispositifs();
  d.affectations.forEach((x, i) => { const j = d.eleves.findIndex(y => y.eleve === x.eleve); const eid = j >= 0 ? f['fe' + j] : f['ae' + i]; const aId = f['aa' + i]; const e = eleve(eid), a = aesh(aId); if (!e || !a) return; const h = +x.heures || 0;
    const af = S.affectations.find(y => y.aeshId === aId && y.eleveId === eid); if (af) { af.heures = h; af.aConfirmer = false; } else S.affectations.push({ eleveId: eid, aeshId: aId, heures: h, aConfirmer: false });
    resume.push(`${a.nom} ajoutée à ${e.nom} ${e.prenom} (${hf(h)})`); });
  d.eleves.forEach((x, i) => { const e = eleve(f['fe' + i]); if (!e) return; const ch = [];
    Object.entries(x.champs || {}).forEach(([k, v]) => { if (!f['fc' + i + '_' + k]) return;
      // 09/12 : profils écrits dans les documents → ajoutés aux rattachements existants (rien n'est retiré, réimport = aucun changement)
      if (k === 'outilsDocs') { const av = e.outilsDocs || [], aj = (Array.isArray(v) ? v : []).filter(y => y && y.id && !av.some(z => z.id === y.id)); if (aj.length) { e.outilsDocs = av.concat(aj.map(y => ({ id: y.id, source: y.source || '' }))); ch.push('Fiches outils : ' + aj.map(y => profilTitre(y.id)).join(', ')); } return; }
      // « À savoir » : profils ajoutés aux siens, textes seulement s'ils sont vides (on n'écrase jamais ce que Hanan a écrit)
      if (k === 'aSavoir') { if (!v || typeof v !== 'object') return; const a = e.aSavoir || { profils: [] }, aj = (v.profils || []).filter(y => !(a.profils || []).includes(y)); let m = aj.length > 0; a.profils = (a.profils || []).concat(aj);
        ['autre', 'texte', 'aide', 'eviter'].forEach(c => { if (v[c] && !a[c]) { a[c] = v[c]; m = true; } }); if (m) { a.maj = new Date().toISOString(); e.aSavoir = a; ch.push('À savoir : ' + (aj.map(profilTitre).join(', ') || 'texte ajouté')); } return; }
      const old = e[k]; const txt = y => y != null && typeof y === 'object' ? JSON.stringify(y) : String(y ?? ''); if (txt(old) === txt(v)) return; e[k] = v; if (Array.isArray(v)) { ch.push(`${k === "cours" ? "emploi du temps de la classe" : k} : ${v.length} cours`); return; } if (CHAMPS_DOSSIER.includes(k)) { (e.manuel = e.manuel || {})[k] = true; if (e.auto) delete e.auto[k]; } if (k === 'statut') e.statutManuel = true; ch.push(`${k} ${old ?? '—'} → ${v ?? '—'}`); });
    if (ch.length && x.champs && x.champs.notifFin && !x.champs.statut && e.statutManuel && isPending(e)) e.statutManuel = false;
    const chS = Array.isArray(x.suivis) && f['fs' + i] ? fusionSuivis(e, x.suivis) : [];
    if (ch.length || chS.length) { log('eleve', `${e.nom} ${e.prenom} : ${ch.concat(chS.map(t => 'suivi ' + t)).join(', ')} (mise à jour préparée)`); resume.push(`${e.nom} ${e.prenom} : ${[ch.length ? `${ch.length} champ${ch.length > 1 ? 's' : ''} mis à jour` : '', chS.length ? `${chS.length} suivi${chS.length > 1 ? 's' : ''} médica${chS.length > 1 ? 'ux' : 'l'} ajouté${chS.length > 1 ? 's' : ''} ou complété${chS.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ')}`); } });
  if (d.eleves.length) appliquerStatuts();
  if (Array.isArray(d.conseils) && d.conseils.length) { S.conseils = (S.conseils || []).filter(c => c.periode !== d.periode).concat(d.conseils.map(c => ({ id: c.id || uid('cc'), date: c.date, heure: c.heure || '', classe: c.classe || '', precision: c.precision || '', salle: c.salle || '', preside: c.preside || '', periode: d.periode || c.periode || '', source: d.source || '' }))); resume.push(`${d.conseils.length} conseil${d.conseils.length > 1 ? 's' : ''} de classe enregistré${d.conseils.length > 1 ? 's' : ''}${d.periode ? ' (' + d.periode + ')' : ''}`); }
  EDT_IMPORT = null;
  commit('planning', `Mise à jour importée (${d.source || 'fichier'}) — ` + resume.join(' ; '));
  alert('Mise à jour enregistrée :\n\n' + (resume.join('\n') || 'aucun changement'));
}
window.annulerEdtAesh = async () => { let s; try { s = JSON.parse(localStorage.getItem(KEY + '-avant-edt') || 'null'); } catch { s = null; } if (!s) { alert('Aucune mise à jour d\'EDT à annuler.'); return; }
  if (!(await demander(`Revenir à l'état d'avant la mise à jour d'EDT du ${new Date(s.le).toLocaleString('fr-FR')} ? Ce que tu as modifié depuis serait perdu.`, { ok: 'Revenir en arrière', danger: true }))) return;
  S = migrate(s.etat); try { localStorage.removeItem(KEY + '-avant-edt'); } catch (e) { } commit('planning', 'Mise à jour d\'EDT annulée'); toast('Mise à jour annulée'); };
const csvLine = arr => arr.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(';');
function elevesRows() { return S.eleves.map(e => { const c = couverture(e); return { Nom: e.nom, Prénom: e.prenom, Site: e.site, Niveau: e.niveau, Classe: e.classe, Type: e.type, Statut: e.statut, "Nombre d'heures à couvrir": e.heures ?? '', 'Heures prévisionnelles': e.heuresPrev ?? '', 'Heures couvertes': couvertes(e), Couverture: c.l, AESH: affOf(e).filter(a => a.heures > 0).map(a => `${aesh(a.aeshId)?.nom} (${a.heures} h)`).join(', '), GEVASCO: e.gevasco, 'Fin notification': e.notifFin, 'N° dossier': e.numDossier, Adresse: e.adresse, Responsables: e.responsables, Téléphone: e.tel, Remarques: e.remarques, Archivé: e.archive ? 'oui' : '', 'Aménagements PPS': ppsCount(e) }; }); }
window.exportCSV = () => { const rows = elevesRows(); dl('eleves.csv', '\uFEFF' + csvLine(Object.keys(rows[0])) + '\n' + rows.map(r => csvLine(Object.values(r))).join('\n'), 'text/csv'); };
window.exportExcel = async () => {
  if (!window.XLSX) { toast('Chargement de la librairie…'); await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }).catch(() => alert('Impossible de charger la librairie Excel (pas de connexion). Utilise l\'export CSV.')); if (!window.XLSX) return; }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(elevesRows()), 'Élèves');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(equipe().map(a => { const c = charge(a); return { AESH: a.nom, Site: a.site, Quotité: a.quotite ?? '', Individuel: c.ind, Mutualisé: c.mut, Total: c.tot, Reste: c.reste ?? '', 'Nb élèves': c.n, Statut: c.l }; })), 'AESH');
  const grid = sortEleves(S.eleves.filter(isActive)).map(e => { const o = { Élève: `${e.nom} ${e.prenom}`, Classe: e.classe, Cible: e.heures ?? '' }; equipe().forEach(a => { const x = S.affectations.find(z => z.eleveId === e.id && z.aeshId === a.id); o[a.nom] = x && x.heures ? x.heures : ''; }); o.Total = couvertes(e); return o; });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(grid), 'Affectation');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(S.creneaux.map(c => ({ Élève: eleve(c.eleveId) ? eleve(c.eleveId).nom + ' ' + eleve(c.eleveId).prenom : '', Classe: eleve(c.eleveId)?.classe, AESH: aesh(c.aeshId)?.nom, Jour: JOURS[c.jour - 1], Début: c.debut, Fin: c.fin }))), 'Créneaux');
  XLSX.writeFile(wb, `cockpit-pas_${S.annee}.xlsx`);
};
function wordDoc(title, body) {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial;font-size:11pt}h1{font-size:16pt}h2{font-size:13pt;color:#2F4A8A;margin-top:14pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px 6px;font-size:10pt}th{background:#E4EAF6}</style></head><body><h1>${esc(title)}</h1><p style="color:#666">${esc(S.etablissement || '')} · ${esc(S.annee)} · édité le ${new Date().toLocaleDateString('fr-FR')}</p>${body}</body></html>`;
  dl(title.replace(/[^\w\dàâäéèêëîïôöùûüç -]/gi, '').replace(/\s+/g, '_') + '.doc', html, 'application/msword');
}
window.exportWordListe = () => { const rows = sortEleves(S.eleves.filter(isActive)); wordDoc('Liste des élèves suivis', `<table><tr><th>Nom</th><th>Prénom</th><th>Classe</th><th>Type</th><th>Statut</th><th>Heures</th><th>Couverture</th><th>AESH</th></tr>${rows.map(e => `<tr><td>${esc(e.nom)}</td><td>${esc(e.prenom)}</td><td>${esc(e.classe)}</td><td>${e.type}</td><td>${esc(statutTxt(e))}</td><td>${hf(e.heures)}</td><td>${couverture(e).l}</td><td>${affOf(e).filter(a => a.heures > 0).map(a => esc(aesh(a.aeshId)?.nom) + ' (' + a.heures + ' h)').join(', ')}</td></tr>`).join('')}</table>`); };
window.exportWordEleve = id => { const e = eleve(id); const c = couverture(e); const r = (k, v) => `<tr><th style="width:35%;text-align:left">${k}</th><td>${v || '—'}</td></tr>`;
  wordDoc(`Fiche élève ${e.nom} ${e.prenom}`, `<h2>Identité</h2><table>${r('Nom', esc(e.nom))}${r('Prénom', esc(e.prenom))}${r('Classe', esc(e.classe) + ' (' + e.site + ')')}${r('Professeur principal', esc(e.pp))}${r('Adresse', esc(e.adresse))}${r('Responsables légaux', esc(e.responsables))}${r('Téléphone', esc(e.tel))}${r('E-mail', esc(e.email))}</table>
  <h2>Notification MDPH</h2><table>${r('Type d\'accompagnement', e.type)}${r('Statut du dossier', esc(statutTxt(e)))}${r('N° dossier', esc(e.numDossier))}${r("Nombre d'heures à couvrir", hf(e.heures))}${r('Heures prévisionnelles', e.heuresPrev ? hf(e.heuresPrev) : '')}${r('Période', (e.notifDebut || '?') + ' → ' + (e.notifFin || '?'))}${r('Validité GEVASCO', e.gevasco)}${r('Couverture', c.l + ' (' + hf(couvertes(e)) + ')')}</table>
  <h2>AESH affectés</h2><table><tr><th>AESH</th><th>Heures / semaine</th></tr>${affOf(e).map(a => `<tr><td>${esc(aesh(a.aeshId)?.nom)}</td><td>${hf(a.heures)}</td></tr>`).join('') || '<tr><td colspan="2">Aucun</td></tr>'}</table>
  <h2>Créneaux</h2><table><tr><th>Jour</th><th>Horaire</th><th>AESH</th></tr>${S.creneaux.filter(x => x.eleveId === id).sort((p, q) => p.jour - q.jour || t2m(p.debut) - t2m(q.debut)).map(x => `<tr><td>${JOURS[x.jour - 1]}</td><td>${x.debut}–${x.fin}</td><td>${esc(aesh(x.aeshId)?.nom)}</td></tr>`).join('') || '<tr><td colspan="3">Aucun</td></tr>'}</table>
  <h2>Remarques</h2><p>${esc(e.remarques) || '—'}</p>`); };
window.exportWordAesh = id => { const a = aesh(id); const c = charge(a);
  wordDoc(`Fiche AESH ${a.nom}`, `<table><tr><th>Site</th><td>${a.site}</td></tr><tr><th>Quotité hebdo</th><td>${a.quotite ?? '?'} h</td></tr><tr><th>Individuel / Mutualisé</th><td>${hf(c.ind)} / ${hf(c.mut)}</td></tr>${c.autres ? `<tr><th>Collectif</th><td>${hf(c.autres)}</td></tr>` : ''}${c.coordo ? `<tr><th>Coordination</th><td>${hf(c.coordo)}</td></tr>` : ''}<tr><th>Total affecté</th><td>${hf(c.tot)}</td></tr><tr><th>Reste disponible</th><td>${c.reste == null ? '?' : hf(c.reste)}</td></tr></table>
  <h2>Élèves suivis</h2><table><tr><th>Élève</th><th>Classe</th><th>Type</th><th>Heures</th></tr>${affOfAesh(a).map(x => { const e = eleve(x.eleveId); return `<tr><td>${esc(e.nom)} ${esc(e.prenom)}</td><td>${esc(e.classe)}</td><td>${e.type}</td><td>${hf(x.heures)}</td></tr>`; }).join('')}</table>
  <h2>Emploi du temps</h2><table><tr><th>Jour</th><th>Horaire</th><th>Élève</th></tr>${S.creneaux.filter(x => x.aeshId === id).sort((p, q) => p.jour - q.jour || t2m(p.debut) - t2m(q.debut)).map(x => `<tr><td>${JOURS[x.jour - 1]}</td><td>${x.debut}–${x.fin}</td><td>${esc(eleve(x.eleveId)?.nom)} ${esc(eleve(x.eleveId)?.prenom)} (${esc(eleve(x.eleveId)?.classe)})</td></tr>`).join('') || '<tr><td colspan="3">Aucun</td></tr>'}</table>`); };
window.exportWordSynthese = () => { const rows = lignesParSite().map(x => { const st = x.st, b = x.total || x.sous; const td = v => `<td>${b ? '<b>' + v + '</b>' : v}</td>`; return `<tr>${td(esc(x.l) + (x.note ? ' (' + x.note + ')' : ''))}${td(st.n)}${td(st.ind)}${td(st.mut)}${td(st.pending)}${td(hf(st.cible))}${td(hf(st.couv))}${td(hf(st.reste))}${td(x.n)}${td(hf(x.vol))}${td(x.dispo == null ? '—' : hf(x.dispo))}</tr>`; }).join('');
  const g = stats(S.eleves.filter(e => !dispositifDe(e))), f = effectifSuivis(), r = ressourceOrdinaire(), hs = couvertureAnnuelle(), hU = heuresDispositif('ULIS'), hS = heuresDispositif('SEGPA');
  const L3 = (tot, o, u, sg) => `<td><b>${tot}</b></td><td>${o}</td><td>${u}</td><td>${sg}</td>`, nC = nbClassesSuivies();
  wordDoc('Synthèse PAS', `<table><tr><th></th><th>Total</th><th>Ordinaire</th><th>ULIS</th><th>SEGPA</th></tr>
  <tr><th>Élèves suivis</th>${L3(f.n, f.n - f.ulis - f.segpa, f.ulis, f.segpa)}</tr>
  <tr><th>Individuels</th>${L3(f.ind, f.ind - f.ulisI - f.segpaI, f.ulisI, f.segpaI)}</tr>
  <tr><th>Mutualisés</th>${L3(f.mut, f.mut - f.ulisM - f.segpaM, f.ulisM, f.segpaM)}</tr>
  <tr><th>Volume horaire AESH / semaine</th>${L3(hf(r.vol + hU + hS), hf(r.vol), hf(hU), hf(hS))}</tr>
  <tr><th>Volume horaire à couvrir / semaine</th>${L3(hf(hs.cible + hU + hS), hf(hs.cible), hf(hU), hf(hS))}</tr></table>
  <table><tr><th>Heures déjà attribuées (ordinaire)</th><td>${hf(hs.couv)}</td></tr><tr><th>Volume d'heures restant disponible</th><td>${r.manq ? '?' : hf(r.reste)}</td></tr><tr><th>Classes en voie ordinaire avec au moins un élève suivi</th><td>${nC}</td></tr><tr><th>Dossiers en cours (ordinaire)</th><td>${g.pending}</td></tr></table>
  <p>ULIS / SEGPA : heures des AESH du dispositif gardées pour le dispositif (quotité − part en voie ordinaire), couvertes par ces AESH. ${f.notifies} élèves notifiés MDPH.</p>
  <h2>Par site</h2><table><tr><th>Site</th><th>Suivis</th><th>Indiv.</th><th>Mutu.</th><th>Dossiers</th><th>Cibles</th><th>Couvertes</th><th>Reste</th><th>AESH</th><th>Volume</th><th>Dispo</th></tr>${rows}</table>
  <h2>Alertes</h2><ul>${alertes().map(a => `<li>${esc(a.t)}</li>`).join('') || '<li>Aucune</li>'}</ul>`); };


/* ====================== REPÈRES ====================== */
const REPERES = [
 { id: 'plans', t: 'PPRE, PAP, PAI, PPS : quel plan pour qui ?', body: `
  <p>Quatre plans encadrent la scolarité des élèves à besoins particuliers. Trois se décident <b>dans l'établissement</b> ; seul le PPS passe par la <b>MDPH</b>.</p>
  <div class="rep-grid">
   <div class="rep-box" style="--c:#3C7FB1"><b>PPRE</b><span>Programme personnalisé de réussite éducative</span><p>Élève en difficulté sur des compétences du socle. Plan d'actions <b>court</b>, pédagogique, décidé par l'équipe. Pas d'avis médical.</p></div>
   <div class="rep-box" style="--c:#D98F17"><b>PAP</b><span>Plan d'accompagnement personnalisé</span><p>Difficultés <b>durables</b> liées à un trouble des apprentissages (dys, TDAH…), <b>sans</b> reconnaissance de handicap. Avis du médecin scolaire, aménagements pédagogiques (examens compris). Remplace un PPRE qui ne suffit plus.</p></div>
   <div class="rep-box" style="--c:#2E8B57"><b>PAI</b><span>Projet d'accueil individualisé</span><p>Maladie chronique, allergie, intolérance. Traitement, protocole d'urgence, aménagements de la scolarité. Établi avec le médecin scolaire. Un peu à part des trois autres.</p></div>
   <div class="rep-box" style="--c:#6D4BB5"><b>PPS</b><span>Projet personnalisé de scolarisation</span><p><b>Handicap reconnu par la MDPH.</b> Feuille de route de la scolarité : aménagements, matériel adapté, orientation (ULIS…), <b>aide humaine (AESH)</b>. Décidé par la CDAPH, suivi par l'enseignant référent et l'ESS. Il absorbe le PAP ou le PPRE en cours.</p></div>
  </div>
  <svg viewBox="0 0 720 110" class="rep-svg"><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill="#66717F"/></marker></defs>
   <text x="10" y="18" font-size="12" fill="#66717F">Progressivité (hors PAI)</text>
   <g font-size="13" font-weight="600" fill="#fff"><rect x="10" y="40" width="150" height="44" rx="8" fill="#3C7FB1"/><text x="85" y="59" text-anchor="middle">PPRE</text><text x="85" y="76" text-anchor="middle" font-weight="400" font-size="11">difficulté ponctuelle</text>
   <rect x="230" y="40" width="150" height="44" rx="8" fill="#D98F17"/><text x="305" y="59" text-anchor="middle">PAP</text><text x="305" y="76" text-anchor="middle" font-weight="400" font-size="11">trouble durable</text>
   <rect x="450" y="40" width="260" height="44" rx="8" fill="#6D4BB5"/><text x="580" y="59" text-anchor="middle">PPS</text><text x="580" y="76" text-anchor="middle" font-weight="400" font-size="11">handicap reconnu → MDPH / CDAPH</text></g>
   <line x1="165" y1="62" x2="225" y2="62" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/><line x1="385" y1="62" x2="445" y2="62" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/>
   <text x="10" y="104" font-size="11" fill="#66717F">Décidés dans l'établissement (chef d'établissement / équipe / médecin scolaire)</text><text x="450" y="104" font-size="11" fill="#66717F">Décidé hors établissement</text></svg>
  <p class="rep-src">Sources : <a href="https://www.monparcourshandicap.gouv.fr/scolarite/ppre-pai-pap-pps-en-quoi-consistent-les-differentes-possibilites-dappui-la-scolarisation" target="_blank">monparcourshandicap.gouv.fr</a> · <a href="https://eduscol.education.fr/document/21427/download" target="_blank">Éduscol – Quel plan pour qui ?</a> · <a href="https://aefe.gouv.fr/fr/articles/amenagements-pedagogiques-pai-ppre-pap-pps" target="_blank">AEFE</a></p>` },
 { id: 'mdph', t: 'MDPH et CDAPH : le circuit d\'une demande', body: `
  <p>La <b>MDPH</b> (Maison départementale des personnes handicapées) instruit les demandes ; la <b>CDAPH</b> (Commission des droits et de l'autonomie) est l'instance qui <b>décide</b> et notifie. L'école ne demande jamais un AESH directement : elle documente les besoins, la <b>famille</b> dépose la demande.</p>
  <svg viewBox="0 0 820 260" class="rep-svg">
   <g font-size="12" fill="#1B2430">
    <rect x="10" y="20" width="148" height="66" rx="8" fill="#E4EAF6" stroke="#2F4A8A"/><text x="84" y="42" text-anchor="middle" font-weight="600">1 · Équipe éduc.</text><text x="84" y="60" text-anchor="middle" font-size="10.5">repère les besoins,</text><text x="84" y="74" text-anchor="middle" font-size="10.5">remplit le GEVA-Sco</text>
    <rect x="170" y="20" width="148" height="66" rx="8" fill="#FBF0DA" stroke="#D98F17"/><text x="244" y="42" text-anchor="middle" font-weight="600">2 · Famille</text><text x="244" y="60" text-anchor="middle" font-size="10.5">dépose le dossier : Cerfa,</text><text x="244" y="74" text-anchor="middle" font-size="10.5">certif. médical, GEVA-Sco</text>
    <rect x="330" y="20" width="148" height="66" rx="8" fill="#E1F3F0" stroke="#1C8C7A"/><text x="404" y="42" text-anchor="middle" font-weight="600">3 · MDPH</text><text x="404" y="60" text-anchor="middle" font-size="10.5">équipe pluridisciplinaire</text><text x="404" y="74" text-anchor="middle" font-size="10.5">évalue, propose un plan</text>
    <rect x="490" y="20" width="148" height="66" rx="8" fill="#EEE8F9" stroke="#6D4BB5"/><text x="564" y="42" text-anchor="middle" font-weight="600">4 · CDAPH</text><text x="564" y="60" text-anchor="middle" font-size="10.5">décide : PPS, AESH</text><text x="564" y="74" text-anchor="middle" font-size="10.5">indiv. / mutu., ULIS…</text>
    <rect x="650" y="20" width="148" height="66" rx="8" fill="#E3F3E9" stroke="#2E8B57"/><text x="724" y="42" text-anchor="middle" font-weight="600">5 · Notification</text><text x="724" y="60" text-anchor="middle" font-size="10.5">envoyée à la famille</text><text x="724" y="74" text-anchor="middle" font-size="10.5">et à l'établissement</text>
    <line x1="158" y1="53" x2="168" y2="53" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/><line x1="318" y1="53" x2="328" y2="53" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/><line x1="478" y1="53" x2="488" y2="53" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/><line x1="638" y1="53" x2="648" y2="53" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/>
    <rect x="170" y="138" width="468" height="78" rx="8" fill="#F3F5F8" stroke="#CBD3DC"/><text x="404" y="160" text-anchor="middle" font-weight="600">6 · Mise en œuvre et suivi dans l'établissement</text><text x="404" y="178" text-anchor="middle" font-size="10.5">Enseignant référent (ERSEH) · ESS au moins une fois par an</text><text x="404" y="192" text-anchor="middle" font-size="10.5">GEVA-Sco de réexamen pour renouveler la notification</text><text x="404" y="206" text-anchor="middle" font-size="10.5">Le coordonnateur PAS affecte les AESH selon les notifications</text>
    <path d="M724 86 L724 116 L500 116 L500 136" fill="none" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/>
    <path d="M300 138 L300 116 L84 116 L84 90" fill="none" stroke="#66717F" stroke-width="2" stroke-dasharray="4 3" marker-end="url(#ar)"/><text x="150" y="110" font-size="10" fill="#66717F">renouvellement</text>
    <text x="10" y="232" font-size="10.5" fill="#66717F">Instruction : souvent plusieurs mois → déposer bien avant la rentrée visée.</text><text x="10" y="248" font-size="10.5" fill="#66717F">Si la famille ne donne pas suite sous 4 mois à une proposition de PPS, la MDPH est informée.</text>
   </g></svg>
  <p><b>Aide humaine notifiée :</b> <span class="pill indiv">individuelle</span> = attention soutenue et continue, quotité horaire fixée, l'AESH ne peut pas s'occuper d'un autre élève en même temps · <span class="pill mutu">mutualisée</span> = l'AESH accompagne plusieurs élèves, pas de quotité imposée par la CDAPH, c'est l'établissement (PAS) qui répartit.</p>
  <p class="rep-src">Sources : <a href="https://www.monparcourshandicap.gouv.fr/scolarite/quest-ce-que-le-geva-sco" target="_blank">monparcourshandicap.gouv.fr – GEVA-Sco</a> · <a href="https://www.monparcourshandicap.gouv.fr/scolarite/quels-sont-les-accompagnements-notifies-par-la-mdph" target="_blank">accompagnements notifiés</a> · <a href="https://www.mdph31.fr/qui-fait-quoi-dans-le-parcours-de-scolarisation/" target="_blank">MDPH 31 – qui fait quoi</a> · <a href="https://eduscol.education.fr/document/21181/download" target="_blank">Éduscol – livret d'accueil AESH</a></p>` },
 { id: 'ulis', t: 'ULIS : comment fonctionne le dispositif', body: `
  <p>L'<b>ULIS</b> (Unité localisée pour l'inclusion scolaire) est un <b>dispositif</b>, pas une classe : l'élève garde sa classe de référence et alterne entre inclusion en classe ordinaire et temps de regroupement avec l'enseignant spécialisé.</p>
  <svg viewBox="0 0 720 210" class="rep-svg">
   <g font-size="12" fill="#1B2430">
    <rect x="10" y="20" width="160" height="50" rx="8" fill="#EEE8F9" stroke="#6D4BB5"/><text x="90" y="41" text-anchor="middle" font-weight="600">Orientation CDAPH</text><text x="90" y="58" text-anchor="middle" font-size="11">inscrite dans le PPS</text>
    <line x1="170" y1="45" x2="215" y2="45" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/>
    <rect x="220" y="10" width="280" height="190" rx="12" fill="#F3F5F8" stroke="#CBD3DC"/><text x="360" y="32" text-anchor="middle" font-weight="600">Établissement</text>
    <rect x="235" y="45" width="115" height="70" rx="8" fill="#E1F3F0" stroke="#1C8C7A"/><text x="292" y="66" text-anchor="middle" font-weight="600">Regroupement</text><text x="292" y="82" text-anchor="middle" font-size="11">ULIS</text><text x="292" y="98" text-anchor="middle" font-size="11">coordonnateur + AESH-co</text>
    <rect x="370" y="45" width="115" height="70" rx="8" fill="#E4EAF6" stroke="#2F4A8A"/><text x="427" y="66" text-anchor="middle" font-weight="600">Classe de</text><text x="427" y="82" text-anchor="middle" font-size="11">référence</text><text x="427" y="98" text-anchor="middle" font-size="11">inclusion (+ AESH-co)</text>
    <path d="M352 70 L368 70" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/><path d="M368 92 L352 92" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/>
    <text x="360" y="140" text-anchor="middle" font-size="11">Emploi du temps individuel fixé par le coordonnateur</text><text x="360" y="156" text-anchor="middle" font-size="11">selon le PPS de chaque élève</text>
    <text x="360" y="185" text-anchor="middle" font-size="11" fill="#66717F">Le coordonnateur planifie aussi les interventions de l'AESH-co</text>
    <rect x="530" y="20" width="180" height="90" rx="8" fill="#FBF0DA" stroke="#D98F17"/><text x="620" y="41" text-anchor="middle" font-weight="600">AESH-co (collectif)</text><text x="620" y="60" text-anchor="middle" font-size="11">rattaché au dispositif,</text><text x="620" y="75" text-anchor="middle" font-size="11">pas notifié par la CDAPH,</text><text x="620" y="90" text-anchor="middle" font-size="11">sous l'autorité pédagogique</text><text x="620" y="104" text-anchor="middle" font-size="11">du coordonnateur</text>
    <line x1="500" y1="65" x2="528" y2="65" stroke="#66717F" stroke-width="2" marker-end="url(#ar)"/>
   </g></svg>
  <ul class="rep-list">
   <li><b>Qui décide ?</b> L'orientation en ULIS est une décision de la CDAPH ; l'affectation dans tel établissement relève de l'Éducation nationale.</li>
   <li><b>Le coordonnateur</b> est un enseignant spécialisé : il enseigne lors des regroupements, coordonne le dispositif et conseille les collègues (personne ressource).</li>
   <li><b>AESH-co</b> : un accompagnant collectif fait partie du fonctionnement de l'ULIS. Sauf besoin particulier (soins physiologiques, certains TSA), un AESH individuel ou mutualisé n'est donc pas attribué en plus.</li>
   <li><b>Pour le PAS :</b> les élèves ULIS de ton tableau (« Lycée ULIS ») ne consomment normalement pas les heures des AESH mutualisés, sauf notification spécifique.</li>
  </ul>
  <p class="rep-src">Sources : <a href="https://www.education.gouv.fr/bo/15/Hebdo31/MENE1504950C.htm" target="_blank">Circulaire n° 2015-129 (BO)</a> · <a href="https://www.ih2ef.gouv.fr/unite-localisee-pour-linclusion-scolaire-ulis" target="_blank">IH2EF – ULIS</a> · <a href="https://www.education.gouv.fr/etre-accompagnant-des-eleves-en-situation-de-handicap-aesh-12188" target="_blank">education.gouv.fr – AESH</a></p>` },
 { id: 'acteurs', t: 'Qui fait quoi autour d\'un élève notifié', body: `
  <div class="rep-grid">
   <div class="rep-box" style="--c:#2F4A8A"><b>Famille</b><span>demande, décide</span><p>Seule à pouvoir saisir la MDPH. Membre de droit de l'ESS.</p></div>
   <div class="rep-box" style="--c:#1C8C7A"><b>Enseignant référent (ERSEH)</b><span>suit le parcours</span><p>Réunit l'ESS au moins une fois par an, rédige le GEVA-Sco de réexamen, interlocuteur des parents.</p></div>
   <div class="rep-box" style="--c:#D98F17"><b>ESS</b><span>Équipe de suivi de scolarisation</span><p>Vérifie que le PPS est appliqué, propose des ajustements (aménagements, aide humaine, tiers-temps…).</p></div>
   <div class="rep-box" style="--c:#6D4BB5"><b>Coordonnateur PAS / AESH</b><span>met en œuvre</span><p>Affecte les AESH selon les notifications, organise les emplois du temps, arbitre la mutualisation.</p></div>
   <div class="rep-box" style="--c:#C8443C"><b>Chef d'établissement</b><span>responsable</span><p>Informe la famille quand un PPS semble nécessaire, valide PPRE / PAP / PAI, garant de la mise en œuvre.</p></div>
   <div class="rep-box" style="--c:#2E8B57"><b>Médecin scolaire</b><span>avis médical</span><p>Indispensable pour le PAP et le PAI.</p></div>
  </div>
  <p class="rep-src">Sources : <a href="https://www.savoie.fr/web/sw_57803/MDPH/Ecoleparcoursetaidesalascolarisation" target="_blank">MDPH Savoie</a> · <a href="https://www.mdph31.fr/qui-fait-quoi-dans-le-parcours-de-scolarisation/" target="_blank">MDPH 31</a></p>` }
];
const BIBLIO = [
 { cat: 'Cadre légal général', items: [
   { t: 'Loi n° 2005-102 du 11 février 2005', s: "Pour l'égalité des droits et des chances, la participation et la citoyenneté des personnes handicapées. Pose le principe de la scolarisation en milieu ordinaire et crée les MDPH.", url: 'https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000809647/' },
   { t: 'Loi n° 2019-791 du 26 juillet 2019', s: "Pour une école de la confiance. Sécurise le statut des AESH (CDI possible après 3 ans de CDD, contrats de 3 ans) et crée les PIAL.", url: 'https://www.legifrance.gouv.fr/loda/id/JORFTEXT000038829065/' },
 ]},
 { cat: 'Statut et missions des AESH', items: [
   { t: 'Décret n° 2014-724 du 27 juin 2014', s: "Conditions de recrutement et d'emploi des AESH. Crée le statut de contractuel AESH (auparavant AVS/EVS).", url: 'https://www.legifrance.gouv.fr/loda/id/JORFTEXT000029154865/' },
   { t: 'Circulaire n° 2017-084 du 3 mai 2017', s: "Missions et activités des personnels chargés de l'accompagnement des élèves en situation de handicap. Texte de référence : détaille les 3 grands types d'aide (actes de la vie quotidienne, accès aux apprentissages, vie sociale et relationnelle) et la distinction individuel / mutualisé.", url: 'https://www.education.gouv.fr/bo/17/Hebdo17/MENE1710105C.htm' },
   { t: 'Vadémécum « L\'accompagnant des élèves en situation de handicap »', s: "Guide pratique du ministère : rôle au quotidien, posture professionnelle, relation avec l'enseignant et la famille. Régulièrement mis à jour.", url: 'https://eduscol.education.fr/1057/accompagnement-des-eleves-en-situation-de-handicap' },
 ]},
 { cat: 'Organisation (PIAL) et scolarisation', items: [
   { t: 'Circulaire n° 2019-090 du 5 juin 2019', s: "Déploiement des pôles inclusifs d'accompagnement localisés (PIAL) : mutualisation et pilotage territorial des moyens humains d'accompagnement.", url: 'https://www.education.gouv.fr/bo/19/Hebdo23/MENE1915610C.htm' },
   { t: 'Circulaire n° 2016-117 du 8 août 2016', s: "Parcours de formation des élèves en situation de handicap dans les écoles et établissements scolaires. Cadre le PPS et son document de mise en œuvre.", url: 'https://www.education.gouv.fr/bo/16/Hebdo31/MENE1620951C.htm' },
   { t: 'Arrêté du 6 février 2015', s: "Modèle du document de mise en œuvre du PPS utilisé dans le module « PPS · Mise en œuvre » de cette appli.", url: 'https://www.legifrance.gouv.fr/loda/id/JORFTEXT000030245741/' },
 ]},
 { cat: 'Académie de Lyon — ressources AESH', items: [
   { t: 'Vademecum académique AESH (septembre 2025)', s: "Document de référence du rectorat de Lyon : prise de poste, missions, hiérarchie, temps de travail, contrat, congés et absences, droits. Vérifié le 15/09/2026 sur le site officiel de l'académie — c'est la version la plus récente, elle remplace celle d'avril 2023.", url: 'https://www.ac-lyon.fr/media/47550/download' },
   { t: 'Livret d\'accueil AESH', s: "Document d'accueil remis à la prise de poste : repères pratiques pour bien démarrer.", url: 'https://www.ac-lyon.fr/media/15635/download' },
   { t: 'Fiche de poste AESH', s: "Fiche de poste officielle du rectorat, référence pour les entretiens et le suivi RH.", url: 'https://www.ac-lyon.fr/media/15637/download' },
   { t: 'Annuaire académique AESH', s: "Coordonnées des interlocuteurs académiques (DSDEN Ain/Rhône/Loire, PIAL/PAS, gestion RH).", url: 'https://www.ac-lyon.fr/media/60026/download' },
   { t: 'Page « AESH : ressources utiles » — Académie de Lyon', s: "Page officielle centralisant tous les documents pratiques : remboursement de frais, absences, messagerie académique, ENSAP, PIAL/PAS. Mise à jour juin 2026, c'est la page à consulter en cas de doute ou pour une info manquante ici.", url: 'https://www.ac-lyon.fr/accompagnants-des-eleves-en-situation-de-handicap-aesh-ressources-utiles-121914' },
 ]},
];
function pageBibliotheque() {
  setTitle('Bibliothèque');
  $('#page').innerHTML = `<div class="print-title">Bibliothèque — réglementation de l'accompagnement des élèves</div>
  <p class="muted" style="margin:0 0 14px">Textes de référence sur les AESH et l'école inclusive, avec un résumé et un lien vers le texte officiel. Les circulaires peuvent être mises à jour ou remplacées : en cas de doute, vérifie la version en vigueur sur <a href="https://www.legifrance.gouv.fr" target="_blank">Légifrance</a>.</p>
  ${BIBLIO.map(g => `<h3 style="margin:18px 0 8px">${esc(g.cat)}</h3><div class="grid g2">${g.items.map(it => `<div class="card"><h2 style="margin:0 0 6px;font-size:15px">${esc(it.t)}</h2><p class="small" style="margin:0 0 8px">${esc(it.s)}</p><a class="small" href="${it.url}" target="_blank">Lire le texte officiel ↗</a></div>`).join('')}</div>`).join('')}`;
}
function pageReperes() {
  setTitle('Repères');
  const open = (location.hash.split('/')[2]) || 'plans';
  $('#page').innerHTML = `<div class="print-title">Repères — dispositifs de l'école inclusive</div><p class="muted" style="margin:0 0 14px">Les grandes lignes, sans le détail réglementaire. Clique sur un titre pour l'ouvrir. Les liens en bas de chaque fiche mènent aux textes officiels.</p>
  ${REPERES.map(r => `<div class="card rep ${open === r.id ? 'open' : ''}" id="rep-${r.id}"><h2 class="rep-h" onclick="location.hash='#/reperes/${r.id}'"><span class="rep-arrow">▸</span>${esc(r.t)}</h2><div class="rep-body">${r.body}</div></div>`).join('')}`;
}


/* ====================== PPS — DOCUMENT DE MISE EN ŒUVRE ====================== */
const PPS_COLS = e => e.site === 'Collège' ? ['6e', '5e', '4e', '3e'] : ['3e', '2nde', '1ère', 'Tle'];
const PPS_JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
const PPS_MOMENTS = [['matin', 'Matin'], ['dej', 'Déjeuner'], ['apm', 'Après-midi'], ['peri', 'Périscolaire']];
function mopps(e) {
  if (!e.mopps) e.mopps = { etabMedico: '', annee: '', objectifs: '', articulation: '', priorites: '', miseEnOeuvre1: '', amenagementsPreco: '', miseEnOeuvre2: '', aeshType: '', aeshHeures: '', aeshPct: '', aeshActivites: [], materiel: '', edt: {}, checks: {}, autres: {}, visas: {} };
  return e.mopps;
}
const itemLabel = id => { for (const s of window.MOPPS_ITEMS) for (const [i, l] of s.items) if (i === id) return l; return id; };
function ppsSummary(e, niveau) {
  const m = e.mopps; if (!m) return [];
  const out = [];
  for (const s of window.MOPPS_ITEMS) {
    const its = s.items.filter(([i]) => (m.checks[i] || []).includes(niveau)).map(([, l]) => l);
    const autre = (m.autres[s.id] || '').trim();
    if (its.length || autre) out.push({ titre: s.titre, items: its, autre });
  }
  return out;
}
const ppsCount = e => e.mopps ? Object.values(e.mopps.checks).reduce((s, arr) => s + (arr.length ? 1 : 0), 0) : 0;
function pagePPS() {
  setTitle('PPS · Documents de mise en œuvre');
  const list = S.classes.filter(c => !view.classeSite || c.site === view.classeSite).sort(cmpClasse);
  $('#page').innerHTML = `<div class="print-title">Documents de mise en œuvre du PPS</div><div class="toolbar"><div class="seg"><button class="${!view.classeSite ? 'on' : ''}" onclick="setView('classeSite','')">Tous</button>${SITES.map(s => `<button class="${view.classeSite === s ? 'on' : ''}" onclick="setView('classeSite','${s}')">${s}</button>`).join('')}</div>
   <span class="small muted">Un document par élève, prérempli avec sa fiche. Le nombre indique les aménagements déjà cochés. Clic sur un élève pour ouvrir son document.</span></div>
  <div class="grid g3">${list.map(c => { const el = sortEleves(elevesDe(c)); if (!el.length) return '';
    return `<div class="card"><h2 style="margin-bottom:8px">${esc(c.nom)} <span class="small muted">${c.site} · ${el.length} élève${el.length > 1 ? 's' : ''}</span></h2>
    <div style="display:flex;flex-direction:column;gap:5px">${el.map(e => { const n = ppsCount(e); return `<a href="#/pps/${e.id}" class="pps-row"><span class="dot" style="background:var(--${e.type === 'Individuel' ? 'indiv' : 'mutu'})"></span><b>${esc(e.nom)}</b>&nbsp;${esc(e.prenom)}<span class="grow"></span>${e.mopps?.aeshType ? `<span class="pill neutral">${esc(e.mopps.aeshType)}</span>` : ''}<span class="pill ${n ? 'ok' : 'neutral'}">${n} aménagement${n > 1 ? 's' : ''}</span></a>`; }).join('')}</div></div>`; }).join('')}</div>`;
}
function pagePPSForm(id) {
  const e = eleve(id); if (!e) { location.hash = '#/pps'; return; }
  const m = mopps(e); const cols = PPS_COLS(e);
  setTitle(`PPS · ${e.nom} ${e.prenom}`, `<a class="btn" href="#/eleves/${id}">Fiche élève</a> <button class="btn" onclick="exportWordPPS('${id}')">Word</button> <span class="small muted" style="margin-left:8px">Enregistrement automatique</span>`);
  const T = (k, label, rows = 2) => `<label class="f"><span>${label}</span><textarea rows="${rows}" oninput="ppsSet('${id}','${k}',this.value)">${esc(m[k])}</textarea></label>`;
  const I = (k, label, type = 'text') => `<label class="f"><span>${label}</span><input type="${type}" value="${esc(m[k])}" onchange="ppsSet('${id}','${k}',this.value)"></label>`;
  const ro = (label, v) => `<label class="f"><span>${label}</span><input type="text" value="${esc(v)}" readonly style="background:#F3F5F8" title="Modifiable depuis la fiche élève"></label>`;
  // emploi du temps : créneaux AESH auto + texte libre
  const cr = S.creneaux.filter(x => x.eleveId === id);
  const edt = PPS_JOURS.map((j, d) => `<tr><th>${j}</th>${PPS_MOMENTS.map(([k, l]) => { const auto = cr.filter(x => x.jour === d + 1 && (k === 'matin' ? t2m(x.debut) < 12 * 60 : k === 'apm' ? t2m(x.debut) >= 13 * 60 : false)).map(x => `${x.debut}–${x.fin} ${aesh(x.aeshId)?.nom || ''}`).join('\n'); const v = m.edt[d + '.' + k] ?? '';
    return `<td><textarea rows="2" placeholder="${esc(auto)}" oninput="ppsSet('${id}','edt.${d}.${k}',this.value)">${esc(v)}</textarea></td>`; }).join('')}</tr>`).join('');
  const activ = window.MOPPS_AESH_ACTIVITES.map(g => `<div class="pps-group"><h3>${esc(g.g)}</h3>${g.items.map(([i, l]) => `<label class="pps-check"><input type="checkbox" ${m.aeshActivites.includes(i) ? 'checked' : ''} onchange="ppsToggleAct('${id}','${i}',this.checked)"><span>${esc(l)}</span></label>`).join('')}</div>`).join('');
  let lastPart = '';
  const sections = window.MOPPS_ITEMS.map(s => { const head = s.part !== lastPart ? `<h2 class="pps-part">${esc(s.part)}</h2>` : ''; lastPart = s.part;
    return `${head}<div class="card pps-sec"><table class="pps-t"><thead><tr><th>${esc(s.titre)}</th>${cols.map(c => `<th class="c ${c === e.niveau ? 'cur' : ''}">${c}</th>`).join('')}</tr></thead><tbody>
    ${s.items.map(([i, l]) => `<tr class="${(m.checks[i] || []).length ? 'on' : ''}"><td>${esc(l)}</td>${cols.map(c => `<td class="c"><input type="checkbox" ${(m.checks[i] || []).includes(c) ? 'checked' : ''} onchange="ppsToggle('${id}','${i}','${c}',this.checked)"></td>`).join('')}</tr>`).join('')}
    <tr><td colspan="${cols.length + 1}"><input type="text" placeholder="Autre(s) :" value="${esc(m.autres[s.id] || '')}" onchange="ppsSet('${id}','autres.${s.id}',this.value)"></td></tr></tbody></table></div>`; }).join('');
  const visas = `<table class="pps-t"><thead><tr><th></th>${cols.map(c => `<th class="c">${c}</th>`).join('')}</tr></thead><tbody>${[['date', 'Date'], ['parents', 'Visa des parents'], ['eleve', 'Visa de l\'élève'], ['chef', 'Visa du chef d\'établissement']].map(([k, l]) => `<tr><td>${l}</td>${cols.map(c => `<td class="c"><input type="text" value="${esc(m.visas[c + '.' + k] || '')}" onchange="ppsSet('${id}','visas.${c}.${k}',this.value)"></td></tr>`).join('')}</tr>`).join('')}</tbody></table>`;
  $('#page').innerHTML = `<div class="pps-doc">
   <div class="pps-head"><div><div class="small muted">Projet personnalisé de scolarisation</div><h2 style="font-size:20px;margin:0">Document de mise en œuvre – Second degré</h2><div class="small muted">En application de l'arrêté du 6 février 2015 relatif au PPS · circulaire du 08/08/2016 · ${esc(S.etablissement || '')}</div></div><div class="avatar" style="background:var(--${e.type === 'Individuel' ? 'indiv' : 'mutu'})">${esc(e.prenom[0] || '')}${esc(e.nom[0] || '')}</div></div>
   <div class="card"><h2>Renseignements administratifs</h2><div class="form-grid">${ro('Nom', e.nom)}${ro('Prénom', e.prenom)}${ro('Classe', e.classe + ' · ' + e.site)}${ro('Adresse', e.adresse)}${ro('Téléphone', e.tel)}${ro('Courriel', e.email)}</div>
    <div class="form-grid" style="margin-top:12px">${ro('Établissement scolaire', S.etablissement || '')}${I('etabMedico', 'Établissement ou service médico-social')}${I('annee', 'Année scolaire')}${ro('Niveau actuel', e.niveau)}</div></div>
   <div class="card"><h2>Emploi du temps de l'élève</h2><p class="small muted">Articulation entre temps d'enseignement, périscolaire et interventions (psychologiques, éducatives, médicales…), répartition entre les lieux, horaires de présence de l'AESH. Les créneaux AESH du planning apparaissent en grisé : tape par-dessus pour les compléter.</p>
    <table class="pps-t edt"><thead><tr><th>Semaine</th>${PPS_MOMENTS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${edt}</tbody></table></div>
   <div class="card"><h2>Préconisations de la MDPH : priorités, objectifs et préconisations</h2><div class="form-grid">${T('objectifs', '1. Objectifs pédagogiques (PPS point 2)', 3)}${T('articulation', 'Articulation enseignement / périscolaire / interventions', 3)}${T('priorites', 'Priorités complémentaires', 2)}<div class="wide">${T('miseEnOeuvre1', 'Mise en œuvre des priorités et objectifs', 3)}</div>${T('amenagementsPreco', '2. Aménagements préconisés (PPS point 4)', 3)}${T('miseEnOeuvre2', 'Mise en œuvre des aménagements préconisés', 3)}</div></div>
   <div class="card"><h2>Notifications de la CDAPH — 1. Aide humaine (PPS point 3)</h2>
    <div class="form-grid"><label class="f"><span>AESH (en cohérence avec la notification)</span><select onchange="ppsSet('${id}','aeshType',this.value)"><option value="">—</option>${['AESH-I (individuelle)', 'AESH-M (mutualisée)', 'AESH-Co (collective / ULIS)'].map(o => `<option ${m.aeshType === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>${I('aeshHeures', 'Nombre d\'heures (AESH-I)', 'text')}${I('aeshPct', 'ou % du temps de scolarisation', 'text')}${ro('Dans l\'application', e.type + (e.heures ? ' · ' + hf(e.heures) : '') + ' · ' + affOf(e).filter(a => a.heures > 0).map(a => aesh(a.aeshId)?.nom).join(', '))}</div>
    <p class="small muted" style="margin-top:10px">Déclinaison des activités principales prescrites par la CDAPH :</p><div class="pps-acts">${activ}</div></div>
   <div class="card"><h2>Notifications de la CDAPH — 2. Matériel pédagogique adapté (PPS point 3)</h2>${T('materiel', 'Utilisation du matériel pédagogique par discipline', 3)}</div>
   <div class="pps-legend small muted">Aménagements et adaptations : coche les colonnes de niveau concernées. La colonne surlignée est le niveau actuel de l'élève ; ce qui y est coché remonte automatiquement dans sa fiche.</div>
   ${sections}
   <div class="card"><h2>Visas</h2>${visas}</div></div>`;
}
window.ppsSet = (id, path, v) => { const e = eleve(id); const m = mopps(e); const p = path.split('.'); if (p.length === 1) m[p[0]] = v; else if (p[0] === 'edt') m.edt[p[1] + '.' + p[2]] = v; else if (p[0] === 'autres') m.autres[p[1]] = v; else if (p[0] === 'visas') m.visas[p[1] + '.' + p[2]] = v; save(); };
window.ppsToggle = (id, item, niv, on) => { const e = eleve(id); const m = mopps(e); const arr = m.checks[item] || []; m.checks[item] = on ? [...new Set([...arr, niv])] : arr.filter(x => x !== niv); if (!m.checks[item].length) delete m.checks[item];
  log('pps', `${e.nom} ${e.prenom} · PPS ${niv} : ${on ? '☑' : '☐'} ${itemLabel(item).slice(0, 60)}`); save(); const row = document.activeElement?.closest('tr'); if (row) row.classList.toggle('on', !!(m.checks[item] || []).length); };
window.ppsToggleAct = (id, item, on) => { const e = eleve(id); const m = mopps(e); m.aeshActivites = on ? [...new Set([...m.aeshActivites, item])] : m.aeshActivites.filter(x => x !== item); save(); };
window.exportWordPPS = id => { const e = eleve(id); const m = mopps(e); const cols = PPS_COLS(e); const r = (k, v) => `<tr><th style="width:35%;text-align:left">${k}</th><td>${v || ''}</td></tr>`;
  const secs = window.MOPPS_ITEMS.map(s => `<h2>${esc(s.part)} — ${esc(s.titre)}</h2><table><tr><th>Aménagements et adaptations</th>${cols.map(c => `<th>${c}</th>`).join('')}</tr>${s.items.map(([i, l]) => `<tr><td>${esc(l)}</td>${cols.map(c => `<td style="text-align:center">${(m.checks[i] || []).includes(c) ? '☑' : '☐'}</td>`).join('')}</tr>`).join('')}<tr><td colspan="${cols.length + 1}">Autre(s) : ${esc(m.autres[s.id] || '')}</td></tr></table>`).join('');
  const edt = `<table><tr><th>Semaine</th>${PPS_MOMENTS.map(([, l]) => `<th>${l}</th>`).join('')}</tr>${PPS_JOURS.map((j, d) => `<tr><th>${j}</th>${PPS_MOMENTS.map(([k]) => `<td>${esc(m.edt[d + '.' + k] || '').replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('')}</table>`;
  const acts = window.MOPPS_AESH_ACTIVITES.map(g => `<p><b>${esc(g.g)}</b></p><ul>${g.items.map(([i, l]) => `<li>${m.aeshActivites.includes(i) ? '☑' : '☐'} ${esc(l)}</li>`).join('')}</ul>`).join('');
  wordDoc(`PPS mise en oeuvre ${e.nom} ${e.prenom}`, `<p><i>Projet personnalisé de scolarisation — Document de mise en œuvre, second degré. En application de l'arrêté du 6 février 2015, circulaire du 08/08/2016.</i></p>
  <h2>Renseignements administratifs</h2><table>${r('Nom', esc(e.nom))}${r('Prénom', esc(e.prenom))}${r('Adresse', esc(e.adresse))}${r('Téléphone', esc(e.tel))}${r('Courriel', esc(e.email))}${r('Établissement scolaire', esc(S.etablissement))}${r('Établissement ou service médico-social', esc(m.etabMedico))}${r('Année scolaire', esc(m.annee))}${r('Classe', esc(e.classe))}</table>
  <h2>Emploi du temps</h2>${edt}
  <h2>Préconisations de la MDPH</h2><table>${r('Objectifs pédagogiques', esc(m.objectifs))}${r('Articulation', esc(m.articulation))}${r('Priorités complémentaires', esc(m.priorites))}${r('Mise en œuvre', esc(m.miseEnOeuvre1))}${r('Aménagements préconisés', esc(m.amenagementsPreco))}${r('Mise en œuvre', esc(m.miseEnOeuvre2))}</table>
  <h2>Notifications de la CDAPH — aide humaine</h2><table>${r('AESH', esc(m.aeshType))}${r('Nombre d\'heures', esc(m.aeshHeures))}${r('% du temps', esc(m.aeshPct))}</table>${acts}
  <h2>Matériel pédagogique adapté</h2><p>${esc(m.materiel)}</p>${secs}
  <h2>Visas</h2><table><tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}</tr>${[['date', 'Date'], ['parents', 'Visa des parents'], ['eleve', 'Visa de l\'élève'], ['chef', 'Chef d\'établissement']].map(([k, l]) => `<tr><td>${l}</td>${cols.map(c => `<td>${esc(m.visas[c + '.' + k] || '')}</td>`).join('')}</tr>`).join('')}</table>`); };

/* ====================== MODAL ====================== */
// Absence terminée : éléments qui lui sont rattachés (remplacements archivés, remplacements partiels, prises faites en ligne)
function liensAbsence(ab) {
  const d = ab.debut || '';
  return { arch: (S.archives || []).filter(r => r.aeshId === ab.aeshId && (r.absenceDebut || '') === d), segs: (S.segmentsRempl || []).filter(g => g.absentId === ab.aeshId && (g.absDebut || '') === d),
    prises: (S.prisesOcc || []).filter(p => !estRenfort(p) && p.absentId === ab.aeshId && p.date >= (ab.fin && ab.fin < d ? ab.fin : d) && p.date <= (ab.fin && ab.fin > d ? ab.fin : (ab.fin ? d : '9999-12-31'))) };
}
window.supprimerPriseOcc = occId => window.retirerPriseOcc(occId);
// la coordination garde la main : retirer un remplacement pris en ligne (la collègue ne vient pas) ou mettre quelqu'un d'autre
const libPrise = p => `${frDate(p.date)} ${hh(p.debut)}–${hh(p.fin)}`;
const numEleveCr = cr => { const e = cr && eleve(cr.eleveId), f = S.fiches || {}; return e && f.codes && f.codes[e.id] ? 'élève n° ' + f.codes[e.id] + (e.prenom ? ' (' + String(e.prenom).trim() + ')' : '') : ''; }; // 26/11 : prénom ajouté (mail entre collègues)
// fenêtre d'information dans la page (les fenêtres alert/confirm du navigateur peuvent être bloquées, par ex. dans Safari : le bouton semblait alors ne rien faire)
function infoModal(titre, texte) { modal(`<h2>${esc(titre)}</h2><p style="white-space:pre-line">${esc(texte)}</p>`, () => { }); $('#m-ok').textContent = 'OK'; const an = $('#mform .acts .btn:not(.primary)'); if (an) an.remove(); }
// Le cockpit change tout de suite (la coordination décide) ; le créneau est libéré dans l'appli de l'équipe, avec nouvel essai automatique si ça échoue.
function marquerRetire(p, aLiberer) { (S.prisesRetirees = S.prisesRetirees || {})[p.occId] = { priseLe: p.priseLe || '', date: p.date || '', le: maintenantLocal(), aLiberer: !!aLiberer }; }
async function libererEnLigne(p) {
  if (!serveurOK()) return true;
  try { await apiServeur('/api/admin/prises/retirer', { occId: p.occId }); const t = (S.prisesRetirees || {})[p.occId]; if (t) t.aLiberer = false; save(); return true; }
  catch (x) { console.warn(x); return false; }
}
async function relancerLiberations() {
  const RT = S.prisesRetirees || {}, ids = Object.keys(RT).filter(id => RT[id] && RT[id].aLiberer); let ok = true;
  for (const id of ids) { try { await apiServeur('/api/admin/prises/retirer', { occId: id }); RT[id].aLiberer = false; } catch (x) { ok = false; } }
  if (ids.length) save(); return ok;
}
window.retirerPriseOcc = occId => {
  const p = (S.prisesOcc || []).find(x => x.occId === occId); if (!p) { toast('Ce remplacement a déjà été retiré.'); render(); return; }
  const r = aesh(p.remplacantId), ab = aesh(p.absentId), prenom = r ? r.nom.split(' ')[0] : 'la collègue', rf = estRenfort(p), mot = rf ? 'renfort' : 'remplacement';
  modal(`<h2>Retirer ce ${mot} ?</h2><p style="margin-top:0"><b>${esc(libPrise(p))}</b> : ${esc(r ? r.nom : '?')} ${rf ? 'ne vient plus en renfort de' : 'ne remplace plus'} ${esc(ab ? ab.nom : '?')}.</p>
    <p class="small muted">Le créneau redevient libre dans l'appli de l'équipe (s'il n'a pas encore commencé) et sort des compteurs de ${esc(prenom)}. Les autres dates de ce créneau ne changent pas.</p>
    ${r && r.email ? `<label class="f wide" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="mail" style="width:auto"> Ouvrir un mail pour prévenir ${esc(prenom)}</label>` : ''}`, d => {
    // 1. dans le cockpit, tout de suite (et il ne revient pas, même si l'appli en ligne ou un autre appareil l'a encore)
    S.prisesOcc = (S.prisesOcc || []).filter(x => x.occId !== occId); S.prisesVues = (S.prisesVues || []).filter(x => x !== occId); marquerRetire(p, serveurOK());
    commit('aesh', `${rf ? 'Renfort' : 'Remplacement'} retiré par la coordination : ${libPrise(p)}, ${r ? r.nom : '?'} ${rf ? 'ne vient plus en renfort de' : 'ne remplace plus'} ${ab ? ab.nom : '?'}`);
    toast(rf ? 'Renfort retiré' : 'Remplacement retiré');
    // 2. dans l'appli de l'équipe
    if (serveurOK()) (async () => { const ok = await libererEnLigne(p); publierAuto(); if (!ok) toast("Appli de l'équipe pas encore à jour : nouvel essai automatique dans 2 minutes"); })();
    if (d.mail && r && r.email) location.href = `mailto:${r.email}?subject=${encodeURIComponent((rf ? 'Renfort du ' : 'Remplacement du ') + frDate(p.date) + ' annulé')}&body=${encodeURIComponent(`Bonjour ${prenom},\n\nTu n'as plus à assurer le ${mot} du ${libPrise(p)}. Merci !\n\nCécile`)}`;
  });
  $('#m-ok').textContent = 'Retirer';
};
window.changerPriseOcc = occId => {
  const p = (S.prisesOcc || []).find(x => x.occId === occId); if (!p) { toast('Ce remplacement a déjà été retiré.'); render(); return; }
  const r = aesh(p.remplacantId), ab = aesh(p.absentId), cr = S.creneaux.find(c => c.id === p.creneauId);
  const cands = (cr ? candidatsRemplacement(cr) : sortAesh(equipe().filter(a => !absente(a))).map(a => ({ id: a.id, label: a.nom }))).filter(c => c.id !== p.remplacantId);
  modal(`<h2>Mettre quelqu'un d'autre</h2><p class="small muted" style="margin-top:0">${libPrise(p)} · ${estRenfort(p) ? 'renfort auprès' : 'absence'} de ${esc(ab ? ab.nom : '?')}. Aujourd'hui : <b>${esc(r ? r.nom : '?')}</b>.</p><div class="form-grid">
    <label class="f wide">${estRenfort(p) ? 'Collègue en renfort' : 'Nouvelle remplaçante'}<select name="aid" required><option value="">— choisir —</option>${cands.map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}</select></label>
    <label class="f wide" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="mail" checked style="width:auto"> Ouvrir un mail pour prévenir les deux collègues</label></div>
    <p class="small muted">Le créneau sort de l'appli de l'équipe : plus personne ne peut le prendre en ligne.</p>`, d => {
    if (!d.aid) { toast('Choisis la nouvelle remplaçante.'); return false; }
    {
      const n = aesh(d.aid), i = S.prisesOcc.findIndex(x => x.occId === occId); if (!p.parCoordination) marquerRetire(p, serveurOK());
      const rec = { occId, creneauId: p.creneauId, absentId: p.absentId, date: p.date, debut: p.debut, fin: p.fin, remplacantId: d.aid, priseLe: maintenantLocal(), parCoordination: true };
      if (i >= 0) S.prisesOcc[i] = rec; else S.prisesOcc.push(rec);
      const rf = estRenfort(p); toast(rf ? 'Renfort modifié' : 'Remplacement modifié'); commit('aesh', `${rf ? 'Renfort' : 'Remplacement'} modifié par la coordination : ${libPrise(p)}, ${n ? n.nom : '?'} à la place de ${r ? r.nom : '?'} (${rf ? 'renfort auprès' : 'absence'} de ${ab ? ab.nom : '?'})`);
      if (serveurOK()) (async () => { if (!p.parCoordination) await libererEnLigne(p); publierAuto(); })();
      if (d.mail && n) { const to = [n.email, r && r.email].filter(Boolean).join(','), num = numEleveCr(cr), mat = cr ? sansNomEleve(cr.matiere) : '';
        location.href = `mailto:${to}?subject=${encodeURIComponent((rf ? 'Changement de renfort le ' : 'Changement de remplacement le ') + frDate(p.date))}&body=${encodeURIComponent(`Bonjour,\n\nChangement pour le ${rf ? 'renfort' : 'remplacement'} du ${libPrise(p)}${mat ? ' (' + mat + ')' : ''}${num ? ', ' + num : ''} :\n- ${n.nom.split(' ')[0]} assure ce créneau,\n- ${r ? r.nom.split(' ')[0] : ''} n'y va plus.\n\nMerci à vous deux !\n\nCécile`)}`; }
    }
  });
};
window.modifierAbsence = id => {
  const ab = (S.absences || []).find(x => x.id === id); if (!ab || ab.ouvert) return;
  const motifs = MOTIFS_ABSENCE.includes(ab.motif) ? MOTIFS_ABSENCE : [ab.motif, ...MOTIFS_ABSENCE].filter(Boolean);
  const L = liensAbsence(ab), nbLiens = L.arch.length + L.segs.length + L.prises.length;
  modal(`<h2>Modifier une absence terminée</h2><div class="form-grid">
    <label class="f wide">AESH<select name="aid">${sortAesh(equipe().concat(S.aesh.filter(a => a.id === ab.aeshId && sortieAesh(a)))).map(a => `<option value="${a.id}" ${a.id === ab.aeshId ? 'selected' : ''}>${esc(a.nom)}</option>`).join('')}</select></label>
    <label class="f">Motif<select name="motif">${motifs.map(m => `<option ${m === ab.motif ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    <label class="f">Du<input type="date" name="debut" value="${esc(ab.debut || '')}" required></label>
    <label class="f">Au<input type="date" name="fin" value="${esc(ab.fin || '')}" required></label></div>
    <p class="small muted">Les remplacements rattachés à cette absence (${nbLiens ? nbLiens + ' élément' + (nbLiens > 1 ? 's' : '') : 'aucun'}) suivent la modification. « Supprimer » efface l'absence${nbLiens ? ' et ces éléments' : ''} : l'AESH n'est pas modifiée.</p>`, d => {
    if (!d.debut || !d.fin) { toast('Les deux dates sont obligatoires.'); return false; }
    if (d.fin < d.debut) { toast('La date de fin est avant la date de début.'); return false; }
    const a = aesh(d.aid); if (!a) return false;
    if ((S.absences || []).some(x => x !== ab && x.aeshId === d.aid && x.debut === d.debut && (x.fin || '') === d.fin && !x.ouvert)) { toast('Cette absence existe déjà pour cette AESH.'); return false; }
    L.arch.forEach(r => { r.aeshId = d.aid; r.aeshNom = a.nom; r.absenceDebut = d.debut; r.absenceFin = d.fin; });
    L.segs.forEach(g => { g.absentId = d.aid; g.absDebut = d.debut; g.absFin = d.fin; });
    L.prises.forEach(p => { p.absentId = d.aid; });
    const avant = `${(aesh(ab.aeshId) || {}).nom || '?'}, ${ab.motif}, ${frDate(ab.debut)} → ${frDate(ab.fin)}`;
    ab.aeshId = d.aid; ab.motif = d.motif; ab.debut = d.debut; ab.fin = d.fin;
    commit('aesh', `Absence terminée modifiée (${avant}) → ${a.nom}, ${d.motif}, ${frDate(d.debut)} → ${frDate(d.fin)}`); setTimeout(() => publierAuto(), 100);
  }, async () => {
    if (!(await demander(`Supprimer l'absence de ${(aesh(ab.aeshId) || {}).nom || '?'} (${ab.motif}, ${ab.debut ? frDate(ab.debut) : '—'} → ${ab.fin ? frDate(ab.fin) : '—'}) ?${nbLiens ? `\n\nSont aussi supprimés : ${L.arch.length} remplacement(s) archivé(s), ${L.segs.length} remplacement(s) partiel(s), ${L.prises.length} prise(s) faite(s) en ligne.` : ''}`, { ok: 'Supprimer', danger: true }))) return;
    S.absences = S.absences.filter(x => x !== ab); S.archives = (S.archives || []).filter(r => !L.arch.includes(r)); S.segmentsRempl = (S.segmentsRempl || []).filter(g => !L.segs.includes(g)); S.prisesOcc = (S.prisesOcc || []).filter(p => !L.prises.includes(p));
    commit('aesh', `Absence supprimée : ${(aesh(ab.aeshId) || {}).nom || '?'}, ${ab.motif}, ${ab.debut ? frDate(ab.debut) : '—'} → ${ab.fin ? frDate(ab.fin) : '—'}`);
  });
};
function modal(html, onSave, onDelete) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-bg" onclick="if(event.target===this)closeModal()"><div class="modal" role="dialog"><form id="mform" onsubmit="return false">${html}<div class="acts">${onDelete ? '<button type="button" class="btn danger" id="m-del" style="margin-right:auto">Supprimer</button>' : ''}<button type="button" class="btn" onclick="closeModal()">Annuler</button><button type="submit" class="btn primary" id="m-ok">Enregistrer</button></div></form></div></div>`;
  const form = $('#mform');
  $('#m-ok').onclick = ev => { ev.preventDefault(); const d = {}; new FormData(form).forEach((v, k) => d[k] = v); let r;
    try { r = onSave(d); } catch (err) { console.error(err); closeModal(); try { render(); } catch (e2) { } alert("Un problème est survenu pendant l'enregistrement : " + (err && err.message || err) + "\nVérifie la fiche ; si la modification n'apparaît pas, envoie ce message à Claude."); return; }
    if (r !== false) closeModal(); };
  form.onsubmit = e => { e.preventDefault(); $('#m-ok').click(); };
  if (onDelete) $('#m-del').onclick = () => { onDelete(); closeModal(); };
  const first = form.querySelector('input,select'); if (first) first.focus();
  document.onkeydown = e => { if (e.key === 'Escape') closeModal(); };
}
window.closeModal = () => { $('#modal').innerHTML = ''; document.onkeydown = null; setTimeout(appliquerSyncEnAttente, 0); };

/* ====================== QUI SUIT QUI (PDF à imprimer ou à envoyer aux profs) — 28/11 ======================
   Demande de Hanan : bouton en accès direct (barre du haut, sur toutes les pages, aussi sur téléphone) pour imprimer ou enregistrer en PDF :
   1) par AESH (AESH / élèves / classes) ; 2) par classe (classe / élèves / AESH) ; 3) une fiche par classe, à remettre ou envoyer au prof,
   avec l'AESH et son e-mail (champ E-mail de la fiche AESH) en face de chaque élève.
   Même règle que le PDF du 20/11 : voie ordinaire seulement (hors SEGPA et ULIS du collège ; ULIS du lycée pro gardée), sans heures ni type.
   AESH comptées : équipe actuelle (pas les sorties), hors arrêt longue durée ; affectations avec des heures (ou à confirmer),
   sinon toutes celles de l'élève. Les élèves sans AESH n'apparaissent pas. */
const nomPrenomAesh = a => { const p = String(a.nom || '').trim().split(/\s+/); return p.length > 1 ? p.slice(1).join(' ') + ' ' + p[0] : (a.nom || ''); };
const nomPrenomEleve = e => `${e.nom || ''} ${e.prenom || ''}`.trim();
const triFr = (x, y) => String(x).localeCompare(String(y), 'fr', { numeric: true, sensitivity: 'base' });
function qsqLiens() {
  const L = [];
  S.eleves.filter(e => isActive(e) && !dispositifDe(e)).forEach(e => {
    const affs = affOf(e).filter(x => { const a = aesh(x.aeshId); return a && !sortieAesh(a) && !a.longueDuree; });
    const vrais = affs.filter(x => (x.heures || 0) > 0 || x.aConfirmer);
    const vus = new Set();
    (vrais.length ? vrais : affs).forEach(x => { if (vus.has(x.aeshId)) return; vus.add(x.aeshId); L.push({ e, a: aesh(x.aeshId) }); });
  });
  return L;
}
const qsqCleClasse = e => { const c = (S.classes || []).find(k => k.nom === e.classe) || e; const s = SITES.indexOf(c.site || e.site), n = NIVEAUX.indexOf(c.niveau || e.niveau); return [s < 0 ? 99 : s, n < 0 ? 99 : n]; };
const qsqTriClasses = (p, q) => { const a = qsqCleClasse(p), b = qsqCleClasse(q); return a[0] - b[0] || a[1] - b[1] || triFr(p.classe, q.classe); };
function qsqParClasse(L = qsqLiens()) {
  const par = new Map();
  L.forEach(({ e, a }) => { const c = e.classe || '(sans classe)'; if (!par.has(c)) par.set(c, { classe: c, ex: e, el: new Map() }); const C = par.get(c); if (!C.el.has(e.id)) C.el.set(e.id, { e, aesh: [] }); C.el.get(e.id).aesh.push(a); });
  return [...par.values()].sort((x, y) => qsqTriClasses(x.ex, y.ex)).map(C => ({ classe: C.classe, eleves: [...C.el.values()].sort((x, y) => triFr(nomPrenomEleve(x.e), nomPrenomEleve(y.e))).map(x => ({ e: x.e, aesh: x.aesh.sort((p, q) => triFr(nomPrenomAesh(p), nomPrenomAesh(q))) })) }));
}
function qsqParAesh(L = qsqLiens()) {
  const par = new Map();
  L.forEach(({ e, a }) => { if (!par.has(a.id)) par.set(a.id, { a, el: [] }); par.get(a.id).el.push(e); });
  return [...par.values()].sort((x, y) => triFr(nomPrenomAesh(x.a), nomPrenomAesh(y.a))).map(G => ({ a: G.a, eleves: G.el.sort((p, q) => triFr(nomPrenomEleve(p), nomPrenomEleve(q))) }));
}
const qsqCoordo = () => equipe().find(a => /\bc[ée]cile\b/i.test(a.nom || '') && /\bbodin\b/i.test(a.nom || ''));
const qsqAnnee = () => { const m = String((S.calendrier && S.calendrier.annee) || S.annee || '').match(/(\d{4})\D+(\d{4})/); return m ? m[1] + '-' + m[2] : ''; };
const qsqSousTitre = () => ['Cité scolaire', qsqAnnee() ? 'année ' + qsqAnnee() : '', 'état au ' + new Date().toLocaleDateString('fr-FR'), 'élèves suivis en voie ordinaire (hors SEGPA et ULIS du collège)'].filter(Boolean).join(' · ');
const qsqMail = a => a.email ? `<a href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : '<span class="qsq-manque">e-mail à compléter</span>';
const QSQ_CSS = `
#qsq-print{display:none}
.topbar>.btn.qsq-btn{display:inline-flex}
@media print{
  body.print-qsq #app,body.print-qsq #bottombar,body.print-qsq #modal,body.print-qsq #edt-print-render,body.print-qsq .boite-ui,body.print-qsq .toast{display:none!important}
  body.print-qsq #qsq-print{display:block!important}
}
#qsq-print{font:12px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#111;background:#fff}
#qsq-print h1{font-size:19px;margin:0 0 3px}
#qsq-print .qsq-st{font-size:10.5px;color:#555;margin:0 0 12px}
#qsq-print table{width:100%;border-collapse:collapse}
#qsq-print th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.03em;color:#37667F;border-bottom:2px solid #37667F;padding:5px 6px}
#qsq-print td{padding:4px 6px;border-bottom:1px solid #DDE3EA;vertical-align:top}
#qsq-print tbody{break-inside:avoid;page-break-inside:avoid}
#qsq-print tbody tr:first-child td{border-top:1px solid #9AA8B6}
#qsq-print .qsq-g{font-weight:700}
#qsq-print .qsq-g small{display:block;font-weight:400;color:#666;font-size:10px}
#qsq-print .qsq-pied{margin-top:14px;font-size:10.5px;color:#555}
#qsq-print .qsq-manque{color:#B5403A;font-style:italic}
#qsq-print a{color:inherit;text-decoration:none}
#qsq-print .qsq-fiche{break-after:page;page-break-after:always}
#qsq-print .qsq-fiche:last-child{break-after:auto;page-break-after:auto}
#qsq-print .qsq-fiche h1{font-size:24px;color:#37667F}
#qsq-print .qsq-fiche table{font-size:14px}
#qsq-print .qsq-fiche td{padding:7px 8px}
#qsq-print .qsq-fiche .qsq-ligne+.qsq-ligne{margin-top:5px}
#qsq-print .qsq-intro{font-size:13px;margin:0 0 12px}
.qsq-classes{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:4px 10px;max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px;margin-top:6px}
.qsq-classes label{display:flex;gap:6px;align-items:center;font-size:13px;white-space:nowrap}
.qsq-vues label.qsq-vue{display:flex;gap:10px;align-items:flex-start;padding:9px 10px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;cursor:pointer}
.qsq-vues label.qsq-vue:has(input:checked){border-color:var(--primary);background:#F2F5FB}
.qsq-vues label.qsq-vue span small{display:block;color:var(--muted);font-weight:400}
`;
function qsqStyle() { if (document.getElementById('qsq-style')) return; const s = document.createElement('style'); s.id = 'qsq-style'; s.textContent = QSQ_CSS; document.head.appendChild(s); }
function qsqHtmlAesh() {
  const G = qsqParAesh();
  const corps = G.map(g => g.eleves.map((e, i) => `<tr>${i ? '<td></td>' : `<td class="qsq-g">${esc(nomPrenomAesh(g.a))}${g.a.dispositif ? `<small>AESH ${esc(g.a.dispositif)} (heures en voie ordinaire)</small>` : ''}</td>`}<td>${esc(nomPrenomEleve(e))}</td><td>${esc(e.classe)}</td></tr>`).join('')).map(r => `<tbody>${r}</tbody>`).join('');
  return { n: G.length, titre: 'AESH-par-AESH', html: `<h1>AESH et élèves suivis</h1><p class="qsq-st">${esc(qsqSousTitre())} · document interne</p>
    <table><thead><tr><th style="width:34%">AESH</th><th style="width:44%">Élève suivi</th><th>Classe</th></tr></thead>${corps || '<tbody><tr><td colspan="3">Aucun élève suivi.</td></tr></tbody>'}</table>` };
}
function qsqHtmlClasses() {
  const C = qsqParClasse();
  const corps = C.map(c => c.eleves.map((x, i) => `<tr>${i ? '<td></td>' : `<td class="qsq-g">${esc(c.classe)}</td>`}<td>${esc(nomPrenomEleve(x.e))}</td><td>${x.aesh.map(a => esc(nomPrenomAesh(a))).join('<br>')}</td></tr>`).join('')).map(r => `<tbody>${r}</tbody>`).join('');
  return { n: C.length, titre: 'AESH-par-classe', html: `<h1>Élèves suivis et AESH, par classe</h1><p class="qsq-st">${esc(qsqSousTitre())} · document interne</p>
    <table><thead><tr><th style="width:18%">Classe</th><th style="width:42%">Élève suivi</th><th>AESH</th></tr></thead>${corps || '<tbody><tr><td colspan="3">Aucun élève suivi.</td></tr></tbody>'}</table>` };
}
function qsqPied() { const c = qsqCoordo(); return `<p class="qsq-pied">Coordination AESH : Cécile BODIN${c && c.email ? ' · ' + esc(c.email) : ''}. Document à usage interne, à ne pas afficher.</p>`; }
function qsqHtmlFiches(classes) {
  const C = qsqParClasse().filter(c => !classes || classes.includes(c.classe));
  const fiches = C.map(c => `<section class="qsq-fiche"><h1>Classe de ${esc(c.classe)}</h1><p class="qsq-st">AESH qui accompagnent des élèves de la classe · ${qsqAnnee() ? 'année ' + qsqAnnee() + ' · ' : ''}état au ${new Date().toLocaleDateString('fr-FR')}</p>
    <p class="qsq-intro">Pour toute question sur l'accompagnement d'un élève, vous pouvez écrire directement à son AESH.</p>
    <table><thead><tr><th style="width:36%">Élève</th><th style="width:28%">AESH</th><th>E-mail de l'AESH</th></tr></thead>
    ${c.eleves.map(x => `<tbody><tr><td class="qsq-g">${esc(nomPrenomEleve(x.e))}</td><td>${x.aesh.map(a => `<div class="qsq-ligne">${esc(a.nom)}</div>`).join('')}</td><td>${x.aesh.map(a => `<div class="qsq-ligne">${qsqMail(a)}</div>`).join('')}</td></tr></tbody>`).join('')}</table>${qsqPied()}</section>`).join('');
  return { n: C.length, titre: classes && classes.length === 1 ? 'AESH-classe-' + classes[0].replace(/\s+/g, '') : 'AESH-fiches-par-classe', html: fiches || '<p>Aucune classe choisie.</p>' };
}
function qsqImprimer(doc) {
  qsqStyle();
  let h = document.getElementById('qsq-print'); if (!h) { h = document.createElement('div'); h.id = 'qsq-print'; document.body.appendChild(h); }
  h.innerHTML = doc.html;
  const titreAvant = document.title; document.title = doc.titre + '_' + aujourdhui();
  const pg = document.createElement('style'); pg.textContent = '@media print{@page{size:A4 portrait;margin:12mm}}'; document.head.appendChild(pg); // le reste de l'appli imprime en paysage (EDT)
  const fini = () => { document.body.classList.remove('print-qsq'); h.innerHTML = ''; document.title = titreAvant; pg.remove(); window.removeEventListener('afterprint', fini); };
  document.body.classList.add('print-qsq'); window.addEventListener('afterprint', fini);
  setTimeout(() => { try { window.print(); } catch (e) { fini(); alert("L'impression n'a pas pu s'ouvrir sur cet appareil."); } }, 60);
}
function qsqTexteMail(c) {
  const lignes = c.eleves.map(x => `- ${nomPrenomEleve(x.e)} : ${x.aesh.map(a => a.nom + (a.email ? ' (' + a.email + ')' : '')).join(' et ')}`);
  return `Bonjour,\n\nVoici les AESH qui accompagnent des élèves de la classe de ${c.classe} (état au ${new Date().toLocaleDateString('fr-FR')}) :\n\n${lignes.join('\n')}\n\nPour toute question sur l'accompagnement d'un élève, vous pouvez écrire directement à son AESH.\n\nCordialement,\nCécile BODIN\nCoordination AESH`;
}
window.qsqOuvrir = () => {
  qsqStyle();
  const C = qsqParClasse(), G = qsqParAesh();
  const sansMail = G.filter(g => !g.a.email).map(g => g.a.nom);
  const choisies = (() => { try { return JSON.parse(localStorage.getItem('cockpit-qsq-classes') || 'null'); } catch (e) { return null; } })();
  $('#modal').innerHTML = `<div class="modal-bg no-print" onclick="if(event.target===this)closeModal()"><div class="modal qsq-vues" role="dialog" style="width:min(620px,94vw)">
    <h2>Qui suit qui : PDF à imprimer</h2>
    <p class="small muted" style="margin:-6px 0 12px">Voie ordinaire seulement (hors SEGPA et ULIS du collège), sans heures ni type. ${G.length} AESH, ${C.length} classes, ${C.reduce((t, c) => t + c.eleves.length, 0)} élèves.</p>
    <label class="qsq-vue"><input type="radio" name="qsq-vue" value="aesh"><span><b>Par AESH</b><small>AESH, élèves suivis, classes</small></span></label>
    <label class="qsq-vue"><input type="radio" name="qsq-vue" value="classes"><span><b>Par classe</b><small>Classe, élèves suivis, AESH : une seule liste pour toutes les classes</small></span></label>
    <label class="qsq-vue"><input type="radio" name="qsq-vue" value="fiches" checked><span><b>Une fiche par classe, pour le prof</b><small>Une page par classe : chaque élève avec son AESH et l'e-mail de l'AESH</small></span></label>
    <div id="qsq-choix-classes">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b class="small">Classes</b><button type="button" class="btn" style="padding:3px 9px" onclick="qsqCocher(true)">Toutes</button><button type="button" class="btn" style="padding:3px 9px" onclick="qsqCocher(false)">Aucune</button><span class="small muted" id="qsq-nb"></span></div>
      <div class="qsq-classes">${C.map(c => `<label><input type="checkbox" value="${esc(c.classe)}" ${!choisies || choisies.includes(c.classe) ? 'checked' : ''} onchange="qsqMaj()">${esc(c.classe)} <span class="small muted">(${c.eleves.length})</span></label>`).join('')}</div>
      <p class="small muted" style="margin:6px 0 0">Une seule classe cochée : le bouton « Mail au prof » prépare aussi le message (le PDF est à joindre).</p>
    </div>
    ${sansMail.length ? `<p class="small" style="margin:10px 0 0;color:var(--bad,#B5403A)">E-mail manquant dans la fiche AESH de : ${sansMail.map(esc).join(', ')}. À compléter dans AESH › fiche › E-mail.</p>` : ''}
    <p class="small muted" style="margin:10px 0 0">Dans la fenêtre d'impression, choisis « Enregistrer en PDF » pour l'envoyer par e-mail.</p>
    <div class="acts"><button type="button" class="btn" onclick="closeModal()">Fermer</button><button type="button" class="btn" id="qsq-mail" onclick="qsqMailProf()" style="display:none">Mail au prof</button><button type="button" class="btn primary" onclick="qsqGo()">Imprimer / PDF</button></div>
  </div></div>`;
  document.querySelectorAll('input[name="qsq-vue"]').forEach(r => r.onchange = qsqMaj);
  document.onkeydown = e => { if (e.key === 'Escape') closeModal(); };
  qsqMaj();
};
const qsqVue = () => (document.querySelector('input[name="qsq-vue"]:checked') || {}).value || 'fiches';
const qsqCochees = () => [...document.querySelectorAll('.qsq-classes input:checked')].map(i => i.value);
window.qsqCocher = oui => { document.querySelectorAll('.qsq-classes input').forEach(i => { i.checked = oui; }); qsqMaj(); };
window.qsqMaj = () => {
  const f = qsqVue() === 'fiches', n = qsqCochees().length, z = document.getElementById('qsq-choix-classes'), m = document.getElementById('qsq-mail'), nb = document.getElementById('qsq-nb');
  if (z) z.style.display = f ? '' : 'none'; if (m) m.style.display = f && n === 1 ? '' : 'none';
  if (nb) nb.textContent = n + ' classe' + (n > 1 ? 's' : '') + ' cochée' + (n > 1 ? 's' : '') + ' = ' + n + ' page' + (n > 1 ? 's' : '');
};
window.qsqGo = () => {
  const v = qsqVue();
  if (v === 'fiches') { const L = qsqCochees(); if (!L.length) return toast('Coche au moins une classe');
    try { localStorage.setItem('cockpit-qsq-classes', JSON.stringify(L)); } catch (e) { }
    closeModal(); return qsqImprimer(qsqHtmlFiches(L)); }
  closeModal(); qsqImprimer(v === 'aesh' ? qsqHtmlAesh() : qsqHtmlClasses());
};
window.qsqMailProf = () => {
  const L = qsqCochees(); if (L.length !== 1) return; const c = qsqParClasse().find(k => k.classe === L[0]); if (!c) return;
  const a = document.createElement('a'); a.href = `mailto:?subject=${encodeURIComponent('AESH de la classe de ' + c.classe)}&body=${encodeURIComponent(qsqTexteMail(c))}`; document.body.appendChild(a); a.click(); a.remove();
};
// bouton dans la barre du haut (toutes les pages, aussi sur téléphone) ; ajouté ici pour que l'appli Mac (index.html local) l'ait aussi
(function qsqBouton() {
  qsqStyle();
  const bar = document.querySelector('.topbar'); if (!bar || bar.querySelector('.qsq-btn')) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn qsq-btn'; b.title = 'PDF : quelles AESH suivent quels élèves (par AESH, par classe, fiche par classe pour les profs)';
  b.innerHTML = '<span aria-hidden="true">👥</span> Qui suit qui'; b.onclick = () => window.qsqOuvrir();
  const imp = [...bar.querySelectorAll('button')].find(x => /window\.print/.test(x.getAttribute('onclick') || ''));
  bar.insertBefore(b, imp || null);
})();

/* 08/12 : flèche ← (barre du haut, téléphone) : l'appli garde elle-même la liste des pages visitées.
   Sur iPhone (appli de l'écran d'accueil), après une mise à jour automatique ou un « Synthèse » (rechargement de la page),
   le retour du navigateur ramenait toujours à la page ouverte au moment du rechargement (ex. Renfort). */
(function retourMaison() {
  const K = 'cockpit-pile-pages', lire = () => { try { return JSON.parse(sessionStorage.getItem(K) || '[]'); } catch (e) { return []; } }, ecrire = L => { try { sessionStorage.setItem(K, JSON.stringify(L.slice(-50))); } catch (e) { } };
  let enRetour = false;
  const noter = () => { const h = location.hash || '#/synthese'; if (enRetour) { enRetour = false; return; } const L = lire(); if (L[L.length - 1] !== h) { L.push(h); ecrire(L); } };
  noter(); window.addEventListener('hashchange', noter);
  window.retourPage = () => { const L = lire(), ici = location.hash || '#/synthese'; while (L.length && L[L.length - 1] === ici) L.pop(); const prec = L[L.length - 1] || '#/synthese'; ecrire(L); if (prec === ici) { render(); return; } enRetour = true; location.hash = prec; };
  const b = document.getElementById('btn-back'); if (b) { b.removeAttribute('onclick'); b.onclick = ev => { ev.preventDefault(); window.retourPage(); }; }
})();

/* ====================== INIT ====================== */
load(); if (QUESTIONS_REMISES || VUS_REMIS) { save(); } if (QUESTIONS_REMISES) { setTimeout(() => toast(`${QUESTIONS_REMISES} question${QUESTIONS_REMISES > 1 ? 's' : ''} à poser remise${QUESTIONS_REMISES > 1 ? 's' : ''} automatiquement`), 900); } QUESTIONS_REMISES = 0; if (NUMEROS_DONNES) { log('eleve', `Numéros de fiche donnés automatiquement : ${NUMEROS_DONNES} élève${NUMEROS_DONNES > 1 ? 's' : ''}`); save(); } if (DOUBLONS_FUSIONNES.length) { log('eleve', 'Doublons fusionnés : ' + DOUBLONS_FUSIONNES.join(', ')); save(); setTimeout(() => toast('Doublons fusionnés : ' + DOUBLONS_FUSIONNES.join(', ')), 800); } { const nd = appliquerDossiers() + appliquerEss() + appliquerStatuts(); if (nd) { log('eleve', 'Fiches élèves mises à jour d\'après les documents (PPS, MOPPS, notifications, GEVASCO…)'); save(); } } chargerDossiers(); if (synchroDispositifs()) { log('affectation', 'Élèves ULIS / SEGPA rattachés automatiquement aux AESH de leur dispositif'); save(); } render(); verifierRetours(); essVerifierRappel(); setInterval(essVerifierRappel, 60000); ccVerifierRappel(); setInterval(ccVerifierRappel, 60000);
setInterval(verifierRetours, 3600 * 1000); evalsActualiser(true); prisesActualiser(true); setInterval(() => { evalsActualiser(true); prisesActualiser(true); }, 120000); setTimeout(() => { if (serveurOK()) publierAuto(); }, 4000); setInterval(() => { if (serveurOK() && S.pubJour !== aujourdhui()) publierAuto(); }, 600000); document.addEventListener('visibilitychange', () => { if (!document.hidden) { verifierRetours(); chargerDossiers(); } });
// Un clic sur « Synthèse » actualise toute l'application : relecture des fichiers de données (nouvelle version éventuelle) puis recalcul de toutes les pages. Les saisies sont déjà enregistrées, rien n'est perdu.
const lienSynthese = document.querySelector('#nav a[href="#/synthese"]');
if (lienSynthese) lienSynthese.addEventListener('click', ev => { ev.preventDefault(); try { sessionStorage.setItem('cockpit-actualise', '1'); } catch (e) { } location.hash = '#/synthese'; location.reload(); });
try { if (sessionStorage.getItem('cockpit-actualise')) { sessionStorage.removeItem('cockpit-actualise'); setTimeout(() => toast('Application actualisée'), 300); } } catch (e) { }
if (window.__dataJustRefreshed) { save(); setTimeout(() => toast('Données mises à jour automatiquement'), 300); }
// 26/11 : mise à jour automatique sur github.io. Le navigateur (Safari, appli sur l'écran d'accueil) peut garder l'ancienne page
// jusqu'à 10 min, ou simplement « réveiller » l'appli sans la recharger : on relit index.html sans cache à l'ouverture et au retour sur l'appli ;
// si le code a changé, on recharge une seule fois avec une adresse neuve (les données restent dans le navigateur).
(function majAuto() {
  if (window.COCKPIT_CODE_SOURCE || !/^https?:$/.test(location.protocol)) return; // appli Mac : le code est déjà pris sans cache
  const moi = [...document.scripts].map(x => x.getAttribute('src') || '').find(x => /(^|\/)js\/app\.js\?v=/.test(x));
  const vMoi = moi && (moi.match(/app\.js\?v=([\w.-]+)/) || [])[1]; if (!vMoi) return;
  let enCours = false;
  const verifier = () => { if (enCours || document.hidden) return; enCours = true;
    fetch('index.html?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => {
      const v = (t.match(/js\/app\.js\?v=([\w.-]+)/) || [])[1]; if (!v || v === vMoi) return;
      let deja = ''; try { deja = sessionStorage.getItem('cockpit-maj-auto') || ''; } catch (e) { }
      if (deja === v) return; // déjà essayé pour cette version : pas de boucle
      try { sessionStorage.setItem('cockpit-maj-auto', v); sessionStorage.setItem('cockpit-actualise', '1'); } catch (e) { }
      location.replace(location.pathname.replace(/[^/]*$/, '') + '?maj=' + v + (location.hash || ''));
    }).catch(() => { }).finally(() => { enCours = false; }); };
  setTimeout(verifier, 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verifier(); });
})();
window.PAS = { get state() { return S; }, save, render, numeroter: () => numeroterFiches(S), ficheConcernee: e => ficheConcernee(S, e), quinzaineDe, dureeUnique, chevauchements, apercu: apercuEleve, profilsConnus: PROFILS_CONNUS, outilsEleve, libDisp, sansNomEleve, ppsSummary };
})();
