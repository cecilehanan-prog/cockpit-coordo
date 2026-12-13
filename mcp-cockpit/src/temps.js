// Outils de calcul sur les heures, les semaines Q1/Q2 et le calendrier.
// Mêmes règles que le cockpit (js/app.js) : un créneau Q1 ou Q2 seul compte pour moitié.

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const jourNom = j => JOURS[(+j || 1) - 1] || '?';
export const jourNum = txt => {
  if (txt == null) return null;
  if (typeof txt === 'number') return txt;
  const t = String(txt).trim().toLowerCase();
  if (/^\d$/.test(t)) return +t;
  const i = JOURS.findIndex(j => j.startsWith(t.slice(0, 3)));
  return i >= 0 ? i + 1 : null;
};

export const t2m = t => { const [h, m] = String(t || '00:00').split(':').map(Number); return h * 60 + (m || 0); };
export const m2t = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const hFr = t => { const [h, m] = String(t).split(':'); return `${+h}h${m}`; };
export const heuresFr = n => (n == null ? '—' : (Math.round(n * 100) / 100).toString().replace('.', ',') + ' h');

// Q1 / Q2 : semaines où le créneau a lieu
export const semainesDe = c => (c && (c.groupe === 'Q1' || c.groupe === 'Q2')) ? [c.groupe] : ['Q1', 'Q2'];
export const seRecoupent = (a, b) => semainesDe(a).some(w => semainesDe(b).includes(w));
export const chevauche = (a, b) => +a.jour === +b.jour && t2m(a.debut) < t2m(b.fin) && t2m(b.debut) < t2m(a.fin) && seRecoupent(a, b);

// Poids d'un créneau : 55 min = 1 h ; arrondi à la demi-heure (comme le cockpit)
export const poids = c => Math.max(0.5, Math.round((t2m(c.fin) - t2m(c.debut)) / 30) * 0.5);

// Heures hebdomadaires moyennes d'une liste de créneaux, sans compter deux fois le même créneau (copie de dureeUnique du cockpit)
export function dureeUnique(liste) {
  const slots = {};
  liste.forEach(b => {
    const k = b.jour + '|' + b.debut + '|' + b.fin;
    const st = (slots[k] ||= { sem: new Set(), poids: 0 });
    semainesDe(b).forEach(w => st.sem.add(w));
    st.poids = poids(b);
  });
  return Object.values(slots).reduce((t, st) => t + st.sem.size / 2 * st.poids, 0);
}

/* ---------- calendrier ---------- */
const isoLocal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const lundiDe = iso => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
export const aujourdhui = () => isoLocal(new Date());
export const jourDeDate = iso => ((new Date(iso + 'T12:00:00').getDay() + 6) % 7) + 1; // 1 = lundi

export function enVacances(cal, iso) {
  return (cal?.vacances || []).find(v => v.debut && v.fin && iso >= v.debut && iso <= v.fin) || null;
}
export function ferie(cal, iso) { return (cal?.feries || []).find(f => f.date === iso) || null; }

// Semaine Q1 ou Q2 d'une date (les semaines de vacances sont sautées), comme quinzaineDe du cockpit
export function quinzaineDe(cal, iso) {
  if (!cal || !cal.refLundi) return null;
  const semVac = lundi => { const mer = new Date(lundi); mer.setDate(mer.getDate() + 2); return !!enVacances(cal, isoLocal(mer)); };
  const cible = lundiDe(iso); if (semVac(cible)) return null;
  const ref = lundiDe(cal.refLundi), pas = cible >= ref ? 7 : -7; const cur = new Date(ref); let n = 0;
  for (let i = 0; i < 700 && isoLocal(cur) !== isoLocal(cible); i++) { cur.setDate(cur.getDate() + pas); if (!semVac(cur)) n++; }
  return (n % 2 === 0) === (cal.refQ === 'Q1') ? 'Q1' : 'Q2';
}

// Semestre des EDT de classe : S1 jusqu'au 31 janvier, S2 ensuite
export const semestreDe = iso => { const m = +iso.split('-')[1]; return (m >= 2 && m <= 7) ? 'S2' : 'S1'; };

export const dateFr = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
export const dateCourte = iso => iso ? iso.split('-').reverse().join('/') : '—';
