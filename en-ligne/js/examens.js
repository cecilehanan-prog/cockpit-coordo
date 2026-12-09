/* ====================== EXAMENS (07/12/2026, demande de Hanan) ======================
   Rubrique « Examens » de Cockpit. La direction prépare ses examens sur examens.html (lien + code direction) :
   épreuves, élèves, aménagements. Ici, la coordinatrice voit chaque examen, Cockpit propose une AESH pour chaque élève
   qui a une aide humaine, elle corrige si besoin, valide : la direction voit alors les AESH en face de ses élèves.
   Règles de Hanan (07/12) :
   - 1 AESH par élève, sur TOUS les jours de l'examen ; d'abord l'AESH qui suit l'élève dans l'année (puis son binôme) ;
   - sinon : élève en voie ordinaire → AESH de l'ordinaire, puis ULIS, puis SEGPA (SEGPA toujours en dernier) ;
     élève SEGPA → AESH SEGPA d'abord ; élève ULIS du collège → AESH ULIS d'abord, puis ordinaire ;
     CAP et bac pro (voie professionnelle) → l'AESH du lycée pro (Farida) d'abord, puis ordinaire, ULIS, SEGPA ;
   - préférence de chaque AESH (Brevet seulement / Bac, bac pro et CAP seulement / Tout, « Tout » par défaut) ;
   - la direction ne voit les AESH qu'après la validation de la coordinatrice.
   Rien n'est publié en clair : tout passe CHIFFRÉ avec le code direction (js/examens-commun.js). */
(function () {
'use strict';
if (window.EXAMENS_CHARGE) return; window.EXAMENS_CHARGE = true;
const X = window.EXAMENS_COMMUN;
const PAGE_DIRECTION = 'https://cecilehanan-prog.github.io/cockpit-coordo/examens.html';
const MOTS = 'abeille arbre automne balade bambou banane bateau biscuit bougie boussole brioche cactus cahier camion canard carotte cerise chapeau chocolat citron colibri comete crayon dauphin domino echarpe eclair epice etoile falaise fanfare farine fenetre flocon fontaine fougere fraise galet girafe glacier hibou horizon jardin kiwi lavande lune mandarine marmotte melon moulin nuage olive orange papillon pastel pelican piano pinceau planete pomme prairie radis renard rivage sapin soleil tambour tortue trefle tulipe vanille violon voilier'.split(' ');
const $ = q => document.querySelector(q);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 3000); };
const S = () => window.PAS && window.PAS.state;
const sauver = () => { try { window.PAS.save(); } catch (e) { console.warn('examens : enregistrement', e); } };
const hasard = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const nouveauCode = () => [0, 1, 2].map(() => MOTS[hasard(MOTS.length)]).join('-') + '-' + (100 + hasard(900));
const jour = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const triFr = (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true, sensitivity: 'base' });

function etat() {
  const s = S(); s.examens = s.examens || {};
  const x = s.examens; x.choix = x.choix || {}; x.valide = x.valide || {}; x.cache = x.cache || {}; x.index = x.index || [];
  return x;
}
const espace = () => (S().enligne || {}).e || '';
const actif = e => !e.archive && e.statut !== 'Sorti / fin de notification';
const dispositifDe = e => e.dispositif !== undefined && e.dispositif !== null ? (e.dispositif || null) : (e.site === 'SEGPA' ? 'SEGPA' : e.site === 'ULIS' ? 'ULIS' : (e.site === 'Collège' && /ULIS/i.test(e.classe || '') ? 'ULIS' : null));
const nomEleve = e => (String(e.nom || '').toUpperCase() + ' ' + (e.prenom || '')).trim();
const prefLib = { brevet: 'Brevet seulement', bac: 'Bac, bac pro, CAP seulement', '': 'Tout' };

// examens qu'un élève passe probablement, d'après sa classe (pour les proposer à la direction)
function examensDe(e) {
  const c = String(e.classe || '').trim(), site = e.site || '';
  if (site === 'Lycée Pro') { if (/^3/i.test(c)) return ['dnb']; if (/^T/i.test(c) && /CAP/i.test(c)) return ['cap']; if (/^T/i.test(c)) return ['bacpro']; return []; }
  if (site === 'Lycée GT') return /^(1|T)/i.test(c) ? ['bac'] : [];
  return /^3/.test(c) ? ['dnb'] : [];
}

/* ---------- lecture de ce que la direction a saisi ---------- */
let chargement = null, erreur = '';
async function actualiser(silencieux) {
  const x = etat(); if (!x.code || !espace()) return;
  if (chargement) return chargement;
  chargement = (async () => {
    try {
      const idx = await X.lire(espace(), await X.IDS.index(x.code), x.code);
      x.index = (idx && idx.examens) || [];
      for (const l of x.index) {
        const c = x.cache[l.id];
        if (c && c.maj === l.maj) continue;
        const ex = await X.lire(espace(), await X.IDS.examen(x.code, l.id), x.code);
        if (ex) x.cache[l.id] = ex;
      }
      x.lu = new Date().toISOString(); erreur = ''; sauver();
    } catch (e) { erreur = e.message || String(e); if (!silencieux) toast('Lecture impossible : ' + erreur); }
  })();
  try { await chargement; } finally { chargement = null; }
}
// élèves suivis publiés pour la direction (proposés quand elle prépare un examen) : seulement s'ils ont changé
async function publierSuivis(force) {
  const x = etat(); if (!x.code || !espace()) return false;
  const eleves = (S().eleves || []).filter(actif).map(e => ({ nom: String(e.nom || '').toUpperCase(), prenom: e.prenom || '', classe: e.classe || '', ex: examensDe(e) })).filter(e => e.ex.length).sort((a, b) => triFr(a.classe, b.classe) || triFr(a.nom, b.nom));
  const h = JSON.stringify([x.code, eleves]); let avant = ''; try { avant = localStorage.getItem('cockpit-examens-suivis') || ''; } catch (e) {}
  if (!force && h === avant) return false;
  await X.ecrire(espace(), await X.IDS.suivis(x.code), x.code, { genere: new Date().toISOString(), eleves }, await jeton());
  try { localStorage.setItem('cockpit-examens-suivis', h); } catch (e) {}
  return true;
}
async function jeton() {
  const u = window.firebase && firebase.auth && firebase.apps && firebase.apps.length && firebase.auth().currentUser;
  if (!u) throw new Error('connecte la Synchro sur cet appareil (en bas du menu)');
  return u.getIdToken();
}

/* ---------- proposition automatique des AESH ---------- */
function examensTries() {
  const x = etat();
  return x.index.filter(l => !l.supprime && x.cache[l.id] && !x.cache[l.id].supprime).map(l => x.cache[l.id])
    .sort((a, b) => ((X.datesDe(a)[0] || '9') + a.titre).localeCompare((X.datesDe(b)[0] || '9') + b.titre));
}
// élève du Cockpit qui correspond à l'élève saisi par la direction (nom + prénom, sans accents ni majuscules)
function eleveCockpit(el) {
  const k = X.cleNom(el.nom, el.prenom), L = (S().eleves || []).filter(actif);
  return L.find(e => X.cleNom(e.nom, e.prenom) === k) || null;
}
function calculer() {
  const s = S(), x = etat(), R = {}, occupe = {}; // occupe[aeshId] = [{ dates, exId }]
  const affs = s.affectations || [], eleves = s.eleves || [], parId = new Map(eleves.map(e => [e.id, e]));
  const aeshDe = e => affs.filter(a => a.eleveId === e.id && (a.heures || 0) > 0).sort((a, b) => (b.heures || 0) - (a.heures || 0)).map(a => a.aeshId);
  const voiePro = a => { let p = 0, t = 0; affs.filter(f => f.aeshId === a.id && (f.heures || 0) > 0).forEach(f => { const e = parId.get(f.eleveId); if (!e || !actif(e)) return; t += f.heures; if (e.site === 'Lycée Pro') p += f.heures; }); return t > 0 && p * 2 >= t; };
  const classesDe = a => new Set(affs.filter(f => f.aeshId === a.id && (f.heures || 0) > 0).map(f => (parId.get(f.eleveId) || {}).classe).filter(Boolean));
  const groupe = a => a.dispositif === 'ULIS' ? 'ULIS' : a.dispositif === 'SEGPA' ? 'SEGPA' : voiePro(a) ? 'PRO' : 'ORD';
  const nbExamens = {};
  for (const ex of examensTries()) {
    const t = X.typeDe(ex.type), dates = X.datesDe(ex), debut = dates[0] || jour(), pris = new Set(), res = R[ex.id] = {};
    const equipe = (s.aesh || []).filter(a => !a.longueDuree && !(a.dateSortie && debut >= a.dateSortie));
    const prefOk = a => !a.examPref || !t.groupe || a.examPref === t.groupe;
    const libre = a => !pris.has(a.id) && !(occupe[a.id] || []).some(o => o.exId !== ex.id && o.dates.some(d => dates.includes(d)));
    const prendre = (el, a, raison, manuel) => { res[el.id] = { aeshId: a ? a.id : '', raison, manuel: !!manuel }; if (a) { pris.add(a.id); (occupe[a.id] = occupe[a.id] || []).push({ dates, exId: ex.id }); nbExamens[a.id] = (nbExamens[a.id] || 0) + 1; } };
    const besoin = (ex.eleves || []).filter(X.aideHumaine);
    // 1. choix faits à la main par la coordinatrice
    const choix = x.choix[ex.id] || {};
    besoin.forEach(el => { const c = choix[el.id]; if (c === undefined) return; const a = equipe.find(z => z.id === c); prendre(el, a || null, a ? 'choisie par toi' : 'aucune AESH (choix)', true); });
    // 2. les autres : élèves suivis dans l'année d'abord (individuels, puis mutualisés), puis les autres
    const reste = besoin.filter(el => !res[el.id]).map(el => ({ el, e: eleveCockpit(el) }));
    const rang = r => !r.e ? 3 : r.e.type === 'Individuel' ? 1 : 2;
    reste.sort((a, b) => rang(a) - rang(b));
    reste.forEach(({ el, e }) => {
      const siens = e ? aeshDe(e).map(id => equipe.find(a => a.id === id)).filter(Boolean) : [];
      for (let i = 0; i < siens.length; i++) { const a = siens[i]; if (prefOk(a) && libre(a)) return prendre(el, a, i === 0 ? 'suit l\'élève dans l\'année' : 'binôme de l\'année'); }
      const disp = e ? dispositifDe(e) : (/SEGPA/i.test(el.classe || '') ? 'SEGPA' : /ULIS/i.test(el.classe || '') && !t.pro ? 'ULIS' : null);
      const ordre = disp === 'SEGPA' ? ['SEGPA', 'ORD', 'PRO', 'ULIS'] : disp === 'ULIS' ? ['ULIS', 'ORD', 'PRO', 'SEGPA'] : (t.pro || (e && e.site === 'Lycée Pro')) ? ['PRO', 'ORD', 'ULIS', 'SEGPA'] : ['ORD', 'PRO', 'ULIS', 'SEGPA'];
      const cl = el.classe || (e && e.classe) || '';
      const proche = a => { const C = classesDe(a); return C.has(cl) ? 0 : [...C].some(c => String(c)[0] === String(cl)[0]) ? 1 : 2; };
      const cands = equipe.filter(a => prefOk(a) && libre(a)).sort((a, b) => ordre.indexOf(groupe(a)) - ordre.indexOf(groupe(b)) || proche(a) - proche(b) || (nbExamens[a.id] || 0) - (nbExamens[b.id] || 0) || triFr(a.nom, b.nom));
      const a = cands[0];
      if (!a) return prendre(el, null, 'plus aucune AESH disponible');
      const g = groupe(a), lib = g === 'PRO' ? 'AESH du lycée pro' : g === 'ULIS' ? 'AESH ULIS' : g === 'SEGPA' ? 'AESH SEGPA' : 'AESH de l\'ordinaire';
      prendre(el, a, (siens.length ? 'son AESH n\'est pas libre · ' : e ? '' : 'pas suivi dans l\'année · ') + lib + (proche(a) === 0 ? ', connaît la classe' : ''));
    });
  }
  return R;
}
// signature de ce qui a été validé (pour voir si la direction a changé quelque chose depuis)
const signature = (ex, r) => JSON.stringify((ex.eleves || []).filter(X.aideHumaine).map(el => [el.id, (r[el.id] || {}).aeshId || '']));

/* ---------- page ---------- */
let ouvert = {};
function page() {
  const x = etat(), p = $('#page'); if (!p) return;
  $('#title').textContent = 'Examens'; $('#topactions').innerHTML = '';
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#/examens'));
  if (!espace()) { p.innerHTML = `<div class="card ex-cockpit"><h2>Examens</h2><p>Pour donner un lien à la direction, active d'abord l'appli en ligne (page <a href="#/absences">Absences AESH</a>).</p></div>`; return; }
  const R = calculer(), L = examensTries(), A = (S().aesh || []).filter(a => !(a.dateSortie && jour() >= a.dateSortie)).sort((a, b) => triFr(a.nom, b.nom));
  const lien = PAGE_DIRECTION + '#e=' + encodeURIComponent(espace());
  p.innerHTML = `<div class="ex-cockpit">
    <div class="card" style="margin-bottom:14px"><h2>Lien pour la direction</h2>
      ${x.code ? `<p class="small muted" style="margin-top:0">Envoie ce lien et ce code au chef d'établissement et aux adjoints seulement. Ils y préparent les examens (épreuves, élèves, aménagements) ; ils voient les AESH quand tu as validé.</p>
        <div class="ex-code"><div><span class="small muted">Lien</span><b style="word-break:break-all;font-weight:500">${esc(lien)}</b></div><div><span class="small muted">Code direction</span><b style="font-size:20px">${esc(x.code)}</b></div></div>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn" id="ex-copier">Copier le lien</button><a class="btn" href="${esc('mailto:?subject=' + encodeURIComponent('Examens : demande d\'AESH') + '&body=' + encodeURIComponent('Bonjour,\n\nPour préparer les examens (brevet, bac, bac pro, CAP, examens blancs) et nous indiquer les élèves qui ont une aide humaine, voici la page réservée à la direction :\n' + lien + '\n\nCode direction : ' + x.code + '\n\nVous y saisissez les épreuves (date, matière, horaires, salle), puis les élèves et leurs aménagements. L\'équipe AESH place ensuite une AESH en face de chaque élève, et vous la voyez sur la même page.\n\nCordialement,\nCécile BODIN\nCoordination AESH'))}">Préparer le mail à la direction</a><a class="btn" href="${esc(lien)}" target="_blank" rel="noopener">Voir la page de la direction</a></div>`
      : `<p>Crée le code direction : c'est lui qui protège la page (sans le code, on ne peut ni lire ni écrire).</p><button class="btn primary" id="ex-creer">Créer le code direction</button>`}
      <p class="small muted" style="margin-bottom:0">${erreur ? '<b style="color:var(--bad)">' + esc(erreur) + '</b> · ' : ''}${x.lu ? 'Dernière lecture : ' + new Date(x.lu).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}</p></div>
    ${x.code ? `<div class="card" style="margin-bottom:14px"><h2 style="display:flex;align-items:center;gap:10px">Examens préparés par la direction <button class="btn sm" id="ex-actu" style="margin-left:auto">↻ Actualiser</button></h2>
      ${L.length ? L.map(ex => blocExamen(ex, R[ex.id] || {}, A)).join('') : '<p class="muted">La direction n\'a encore préparé aucun examen.</p>'}</div>` : ''}
    <details class="card" ${ouvert.prefs ? 'open' : ''} id="ex-prefs"><summary style="cursor:pointer"><h2 style="display:inline">Préférences des AESH pour les examens</h2> <span class="small muted">· « Tout » par défaut</span></summary>
      <p class="small muted">Cockpit ne propose une AESH que pour les examens qu'elle accepte. Le CAP va avec le bac et le bac pro.</p>
      <div class="ex-prefs">${A.map(a => `<div class="ex-pref"><span><b>${esc(a.nom)}</b> <span class="small muted">${a.dispositif ? 'AESH ' + esc(a.dispositif) : 'ordinaire'}${a.longueDuree ? ' · arrêt longue durée' : ''}</span></span>
        <span class="seg">${['brevet', 'bac', ''].map(v => `<button type="button" class="${(a.examPref || '') === v ? 'on' : ''}" data-pref="${esc(a.id)}" data-v="${v}">${esc(prefLib[v])}</button>`).join('')}</span></div>`).join('')}</div></details>
    </div>`;
  brancher(R); pastille();
}
function blocExamen(ex, r, A) {
  const x = etat(), t = X.typeDe(ex.type), dates = X.datesDe(ex), besoin = (ex.eleves || []).filter(X.aideHumaine), sans = (ex.eleves || []).filter(el => !X.aideHumaine(el));
  const v = x.valide[ex.id], change = v && v.sig !== signature(ex, r), manquent = besoin.filter(el => !(r[el.id] || {}).aeshId).length;
  const etatV = !besoin.length ? '<span class="pill neutral">aucune aide humaine</span>' : v && !change ? `<span class="pill ok">✓ validé le ${esc(new Date(v.le).toLocaleDateString('fr-FR'))}</span>` : v ? '<span class="pill warn">modifié depuis ta validation</span>' : '<span class="pill warn">à valider</span>';
  const ep = (ex.epreuves || []).filter(p => p.matiere || p.date);
  return `<div class="ex-bloc" data-ex="${esc(ex.id)}">
    <div class="ex-tete"><div><b style="font-size:17px">${esc(ex.titre)}</b> ${etatV}<div class="small muted">${esc(t.nom)} · ${dates.length ? esc(dates.map(X.dateCourte).join(', ')) : 'dates à préciser'} · ${(ex.eleves || []).length} élève${(ex.eleves || []).length > 1 ? 's' : ''}, dont ${besoin.length} avec aide humaine${manquent ? ` · <b style="color:var(--bad)">${manquent} sans AESH</b>` : ''}</div></div></div>
    ${ep.length ? `<div class="small" style="margin:6px 0">${ep.map(p => `<span class="ex-ep">${esc(X.dateCourte(p.date))} · ${esc(p.matiere || '?')} ${p.debut ? esc(X.hh(p.debut)) + (p.fin ? '-' + esc(X.hh(p.fin)) : '') : ''}${p.salle ? ' · ' + esc(p.salle) : ''}</span>`).join('')}</div>` : ''}
    ${besoin.map(el => { const c = r[el.id] || {}, e = eleveCockpit(el);
      return `<div class="ex-el"><div class="ex-n"><b>${esc(nomEleve(el))}</b> <span class="muted">${esc(el.classe || '')}</span>${e ? '' : ' <span class="pill neutral">pas suivi dans l\'année</span>'}
          <div class="small muted">${esc((el.am || []).map(id => (X.amen(id) || {}).c).filter(Boolean).join(' · '))}${el.autre ? ' · ' + esc(el.autre) : ''}</div></div>
        <div class="ex-a"><select data-choix="${esc(el.id)}" class="${c.aeshId ? '' : 'ex-vide'}"><option value="">— Proposition automatique —</option><option value="-" ${c.manuel && !c.aeshId ? 'selected' : ''}>Aucune AESH</option>${A.filter(a => !a.longueDuree).map(a => `<option value="${esc(a.id)}" ${c.aeshId === a.id ? 'selected' : ''}>${esc(a.nom)}${a.examPref ? ' (' + esc(prefLib[a.examPref]) + ')' : ''}</option>`).join('')}</select>
          <div class="small ${c.aeshId ? 'muted' : ''}" style="${c.aeshId ? '' : 'color:var(--bad);font-weight:600'}">${esc(c.raison || '')}</div></div></div>`; }).join('')}
    ${sans.length ? `<p class="small muted" style="margin:8px 0 0">Sans aide humaine (pas d'AESH) : ${sans.map(el => esc(nomEleve(el) + ' (' + (el.classe || '?') + ')')).join(', ')}</p>` : ''}
    ${ex.note ? `<p class="small" style="margin:8px 0 0"><b>Mot de la direction :</b> ${esc(ex.note)}</p>` : ''}
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">${besoin.length ? `<button class="btn primary" data-valider="${esc(ex.id)}">${v ? 'Valider à nouveau' : 'Valider et montrer à la direction'}</button>` : ''}<button class="btn" data-pdf="${esc(ex.id)}">PDF par élève</button><button class="btn" data-plan="${esc(ex.id)}">Plan jour par jour</button>${Object.keys(x.choix[ex.id] || {}).length ? `<button class="btn ghost" data-auto="${esc(ex.id)}">Tout remettre en automatique</button>` : ''}</div></div>`;
}
function brancher(R) {
  const x = etat(), p = $('#page');
  const cr = $('#ex-creer'); if (cr) cr.onclick = async () => { x.code = nouveauCode(); sauver(); try { await publierSuivis(true); toast('Code direction créé'); } catch (e) { toast('Code créé, mais envoi impossible : ' + (e.message || e)); } page(); };
  const cp = $('#ex-copier'); if (cp) cp.onclick = () => { const l = PAGE_DIRECTION + '#e=' + encodeURIComponent(espace()); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(() => toast('Lien copié'), () => toast(l)); };
  const ac = $('#ex-actu'); if (ac) ac.onclick = async () => { ac.disabled = true; ac.textContent = 'Lecture…'; await actualiser(); publierSuivis().catch(() => {}); page(); };
  const pr = $('#ex-prefs'); if (pr) pr.ontoggle = () => { ouvert.prefs = pr.open; };
  p.querySelectorAll('[data-pref]').forEach(b => b.onclick = () => { const a = (S().aesh || []).find(z => z.id === b.dataset.pref); if (!a) return; if (b.dataset.v) a.examPref = b.dataset.v; else delete a.examPref; sauver(); page(); });
  p.querySelectorAll('[data-choix]').forEach(s => s.onchange = () => { const exId = s.closest('[data-ex]').dataset.ex, c = x.choix[exId] = x.choix[exId] || {}; if (s.value === '') delete c[s.dataset.choix]; else c[s.dataset.choix] = s.value === '-' ? '' : s.value; sauver(); page(); });
  p.querySelectorAll('[data-auto]').forEach(b => b.onclick = () => { delete x.choix[b.dataset.auto]; sauver(); page(); });
  p.querySelectorAll('[data-valider]').forEach(b => b.onclick = async () => {
    const ex = x.cache[b.dataset.valider], r = R[ex.id] || {}; b.disabled = true; b.textContent = 'Envoi…';
    const aesh = {}; (ex.eleves || []).filter(X.aideHumaine).forEach(el => { const a = (S().aesh || []).find(z => z.id === (r[el.id] || {}).aeshId); if (a) aesh[el.id] = a.nom; });
    try { await X.ecrire(espace(), await X.IDS.plan(x.code, ex.id), x.code, { valideLe: new Date().toISOString(), aesh }, await jeton());
      x.valide[ex.id] = { le: new Date().toISOString(), sig: signature(ex, r) }; sauver(); toast('Validé : la direction voit les AESH'); }
    catch (e) { toast('Envoi impossible : ' + (e.message || e)); }
    page();
  });
  p.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => imprimer(htmlEleves(x.cache[b.dataset.pdf], R[b.dataset.pdf] || {}), 'Examen-fiches-eleves'));
  p.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => imprimer(htmlPlan(x.cache[b.dataset.plan], R[b.dataset.plan] || {}), 'Examen-plan'));
}

/* ---------- PDF : une page par élève, plan jour par jour ---------- */
const nomA = id => { const a = (S().aesh || []).find(z => z.id === id); return a ? a.nom : ''; };
const mailA = id => { const a = (S().aesh || []).find(z => z.id === id); return a && a.email ? a.email : ''; };
function lignesEpreuves(ex, el) {
  const tiers = (el.am || []).includes('tiers');
  return `<table><thead><tr><th>Jour</th><th>Épreuve</th><th>Horaire</th>${tiers ? '<th>Fin avec temps majoré</th>' : ''}<th>Salle</th></tr></thead><tbody>${(ex.epreuves || []).filter(p => p.matiere || p.date).map(p => `<tr><td>${esc(X.dateLongue(p.date))}</td><td><b>${esc(p.matiere || '')}</b></td><td>${esc(X.hh(p.debut))}${p.fin ? ' - ' + esc(X.hh(p.fin)) : ''}</td>${tiers ? `<td><b>${esc(X.hh(X.finTiers(p.debut, p.fin)) || '')}</b></td>` : ''}<td>${esc(p.salle || '')}</td></tr>`).join('') || '<tr><td colspan="5">Épreuves pas encore saisies par la direction.</td></tr>'}</tbody></table>`;
}
function htmlEleves(ex, r) {
  const t = X.typeDe(ex.type);
  return (ex.eleves || []).filter(X.aideHumaine).map(el => {
    const c = r[el.id] || {}, aides = (el.am || []).map(X.amen).filter(a => a && a.f === 'aide'), autres = (el.am || []).map(X.amen).filter(a => a && a.f !== 'aide');
    return `<section class="exp-page"><div class="exp-st">${esc(ex.titre)} · ${esc(t.nom)} · fiche d'accompagnement</div>
      <h1>${esc(nomEleve(el))} <span>${esc(el.classe || '')}</span></h1>
      <div class="exp-aesh">AESH : <b>${esc(nomA(c.aeshId) || 'à désigner')}</b>${mailA(c.aeshId) ? ' · ' + esc(mailA(c.aeshId)) : ''}</div>
      <h2>Les épreuves</h2>${lignesEpreuves(ex, el)}
      <h2>Aménagements accordés</h2><p>${(el.am || []).map(id => '<span class="exp-ch">' + esc((X.amen(id) || {}).l || id) + '</span>').join(' ')}${el.autre ? ' <span class="exp-ch">' + esc(el.autre) + '</span>' : ''}</p>
      <h2>Ton rôle le jour de l'examen</h2>
      ${aides.map(a => `<div class="exp-role"><b>${esc(a.l)}</b><ul>${a.fait.map(f => '<li>✓ ' + esc(f) + '</li>').join('')}${a.pas.map(f => '<li>✗ ' + esc(f) + '</li>').join('')}</ul></div>`).join('')}
      ${autres.length ? `<p class="exp-pt">À vérifier aussi : ${autres.map(a => esc(a.l.toLowerCase())).join(', ')}${(el.am || []).includes('correcteur') && t.groupe === 'brevet' ? ' (pas de correcteur orthographique pendant la dictée)' : ''}.</p>` : ''}
      <div class="exp-interdit"><b>Interdit à toute aide humaine</b><ul>${X.INTERDIT.map(i => '<li>' + esc(i) + '</li>').join('')}</ul><p>En cas de doute : on s'en tient à ce qui est écrit dans la décision d'aménagement de l'élève, et on demande au chef de centre.</p></div>
      ${ex.note ? `<p class="exp-pt"><b>Mot de la direction :</b> ${esc(ex.note)}</p>` : ''}
      <p class="exp-pied">${esc(X.SOURCES)} Document interne, à ne pas afficher. Coordination AESH : Cécile BODIN.</p></section>`;
  }).join('') || '<section class="exp-page"><h1>Aucun élève avec une aide humaine.</h1></section>';
}
function htmlPlan(ex, r) {
  const t = X.typeDe(ex.type), besoin = (ex.eleves || []).filter(X.aideHumaine), parJour = {};
  (ex.epreuves || []).filter(p => p.matiere || p.date).forEach(p => (parJour[p.date || ''] = parJour[p.date || ''] || []).push(p));
  const tab = `<table><thead><tr><th>Élève</th><th>Classe</th><th>AESH</th><th>Aménagements</th></tr></thead><tbody>${besoin.map(el => `<tr><td><b>${esc(nomEleve(el))}</b></td><td>${esc(el.classe || '')}</td><td>${esc(nomA((r[el.id] || {}).aeshId) || 'à désigner')}</td><td class="exp-pt">${esc((el.am || []).map(id => (X.amen(id) || {}).c).filter(Boolean).join(', '))}</td></tr>`).join('')}</tbody></table>`;
  const jours = Object.keys(parJour).sort();
  return `<section class="exp-page"><div class="exp-st">${esc(t.nom)} · plan de la période d'examen · état au ${new Date().toLocaleDateString('fr-FR')}</div><h1>${esc(ex.titre)}</h1>
    <p>${besoin.length} élève${besoin.length > 1 ? 's' : ''} avec aide humaine, chacun avec la même AESH sur tous les jours de l'examen.</p>
    ${jours.map(j => `<h2>${esc(j ? X.dateLongue(j) : 'Date à préciser')}</h2><p>${parJour[j].map(p => `<span class="exp-ch">${esc(p.matiere || '?')} ${p.debut ? esc(X.hh(p.debut)) + (p.fin ? '-' + esc(X.hh(p.fin)) : '') : ''}${p.salle ? ' · salle ' + esc(p.salle) : ''}</span>`).join(' ')}</p>`).join('')}
    <h2>Qui accompagne qui</h2>${tab}
    <p class="exp-pied">Document interne, à ne pas afficher. Coordination AESH : Cécile BODIN.</p></section>`;
}
const CSS_PRINT = `#ex-print{display:none}
@media print{
  body.print-ex>*:not(#ex-print){display:none!important}
  body.print-ex #ex-print{display:block!important}}
#ex-print{font:12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#111;background:#fff}
#ex-print .exp-page{page-break-after:always;break-after:page}#ex-print .exp-page:last-child{page-break-after:auto;break-after:auto}
#ex-print .exp-st{font-size:10.5px;color:#555;text-transform:uppercase;letter-spacing:.04em}
#ex-print h1{font-size:22px;margin:4px 0 6px}#ex-print h1 span{font-size:15px;color:#37667F;font-weight:600;margin-left:6px}
#ex-print h2{font-size:13px;color:#37667F;text-transform:uppercase;letter-spacing:.04em;border-bottom:2px solid #37667F;padding-bottom:2px;margin:14px 0 6px}
#ex-print .exp-aesh{font-size:15px;background:#E3F4EA;color:#1E5E3A;padding:6px 10px;border-radius:6px;display:inline-block}
#ex-print table{width:100%;border-collapse:collapse}#ex-print th{text-align:left;font-size:10.5px;text-transform:uppercase;color:#37667F;border-bottom:1.5px solid #37667F;padding:4px 6px}
#ex-print td{padding:4px 6px;border-bottom:1px solid #DDE3EA;vertical-align:top}
#ex-print .exp-ch{display:inline-block;border:1px solid #37667F;border-radius:999px;padding:1px 8px;margin:0 3px 3px 0;font-size:11.5px}
#ex-print .exp-role{border-left:4px solid #7A3E9D;background:#F6F0FB;padding:6px 10px;margin:0 0 6px;border-radius:0 6px 6px 0}#ex-print .exp-role ul,#ex-print .exp-interdit ul{margin:3px 0 0;padding-left:16px;list-style:none}
#ex-print .exp-interdit{border:1.5px solid #C0392B;border-radius:6px;padding:6px 10px;margin-top:10px}#ex-print .exp-interdit b{color:#C0392B}#ex-print .exp-interdit ul{list-style:disc}#ex-print .exp-interdit p{margin:4px 0 0;font-size:11px}
#ex-print .exp-pt{font-size:11.5px}#ex-print .exp-pied{font-size:9.5px;color:#666;margin-top:14px}`;
function imprimer(html, titre) {
  if (!document.getElementById('ex-style')) { const s = document.createElement('style'); s.id = 'ex-style'; s.textContent = CSS_PRINT; document.head.appendChild(s); }
  let h = $('#ex-print'); if (!h) { h = document.createElement('div'); h.id = 'ex-print'; document.body.appendChild(h); } h.innerHTML = html;
  const avant = document.title; document.title = titre + '_' + jour();
  const pg = document.createElement('style'); pg.textContent = '@media print{@page{size:A4 portrait;margin:12mm}}'; document.head.appendChild(pg); // le reste de l'appli imprime en paysage (EDT)
  const fini = () => { document.body.classList.remove('print-ex'); h.innerHTML = ''; document.title = avant; pg.remove(); window.removeEventListener('afterprint', fini); };
  document.body.classList.add('print-ex'); window.addEventListener('afterprint', fini);
  setTimeout(() => { try { window.print(); } catch (e) { fini(); toast('L\'impression n\'a pas pu s\'ouvrir sur cet appareil.'); } }, 60);
}

/* ---------- styles de la rubrique, entrée du menu, pastille ---------- */
const CSS = `.ex-code{display:flex;gap:10px 24px;flex-wrap:wrap;background:var(--surface-2,#F3F6F8);border-radius:10px;padding:10px 12px}.ex-code>div{display:grid;gap:2px;min-width:0}
.ex-bloc{border:1px solid var(--line,#E2E7EE);border-radius:12px;padding:12px 14px;margin-top:12px}.ex-ep{display:inline-block;background:var(--surface-2,#F3F6F8);border-radius:6px;padding:2px 8px;margin:0 6px 4px 0}
.ex-el{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,300px);gap:6px 14px;align-items:start;padding:8px 0;border-top:1px solid var(--line,#E2E7EE)}.ex-el select{width:100%}.ex-el select.ex-vide{border-color:var(--bad,#C0392B)}
@media (max-width:640px){.ex-el{grid-template-columns:1fr}}
.ex-prefs{display:grid;gap:6px}.ex-pref{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;padding:6px 0;border-bottom:1px solid var(--line,#E2E7EE)}.ex-pref .seg button{font-size:13px}`;
function style() { if (document.getElementById('ex-style-page')) return; const s = document.createElement('style'); s.id = 'ex-style-page'; s.textContent = CSS; document.head.appendChild(s); }
const PICTO = '<svg class="pic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.2c1.4 1.4 3.3 2.1 5.5 2.1s4.1-.7 5.5-2.1v-4.2"/><path d="M21.5 9.5v5"/></svg>';
function menu() {
  const nav = document.getElementById('nav'); if (!nav || nav.querySelector('a[href="#/examens"]')) return;
  const apres = nav.querySelector('a[href="#/fiches"]') || nav.querySelector('a[href="#/evals"]');
  const a = document.createElement('a'); a.href = '#/examens'; a.innerHTML = `<span class="ico">${PICTO}</span><span class="lib">Examens <span class="pill warn" id="nav-examens" style="display:none"></span></span>`;
  if (apres) apres.insertAdjacentElement('afterend', a); else nav.appendChild(a);
  if (window.ordonnerMenu) window.ordonnerMenu();
  pastille();
}
// pastille : nombre d'examens dont les AESH sont à valider (ou à revalider)
function pastille() {
  const b = document.getElementById('nav-examens'); if (!b || !S()) return;
  let n = 0; try { const x = etat(), R = calculer(); examensTries().forEach(ex => { if (!(ex.eleves || []).some(X.aideHumaine)) return; const v = x.valide[ex.id]; if (!v || v.sig !== signature(ex, R[ex.id] || {})) n++; }); } catch (e) {}
  b.textContent = n; b.style.display = n ? '' : 'none'; b.title = n ? n + ' examen' + (n > 1 ? 's' : '') + ' à valider' : '';
}
function afficherSiExamens() {
  menu();
  if (!/^#\/examens/.test(location.hash)) return;
  style(); page();
  const b = document.querySelector('.bandeau-ess'), b2 = document.querySelector('.bandeau-ess-j2'); [b, b2].forEach(z => z && z.remove());
  const x = etat();
  if (x.code && espace() && (!x.lu || Date.now() - new Date(x.lu).getTime() > 60000)) actualiser(true).then(() => { if (/^#\/examens/.test(location.hash)) page(); pastille(); });
  if (x.code) publierSuivis().catch(e => console.warn('examens : élèves suivis', e));
}
window.addEventListener('hashchange', () => setTimeout(afficherSiExamens, 0));
// Cockpit ne connaît pas cette rubrique : s'il redessine la page (synchro, enregistrement…) pendant qu'on y est, on la remet
let veille = null;
function surveiller() { const pg = document.getElementById('page'); if (!pg || veille) return; veille = new MutationObserver(() => { if (/^#\/examens/.test(location.hash) && !pg.querySelector('.ex-cockpit')) { style(); page(); } }); veille.observe(pg, { childList: true }); }
function demarrer() { if (!S() || !document.getElementById('nav')) return setTimeout(demarrer, 300); surveiller(); afficherSiExamens();
  // à l'ouverture de Cockpit : relecture discrète des examens (une fois), pour la pastille du menu
  const x = etat(); if (x.code && espace()) setTimeout(() => actualiser(true).then(pastille), 4000); }
demarrer();
window.EXAMENS = { calculer, page, examensDe, actualiser };
})();
