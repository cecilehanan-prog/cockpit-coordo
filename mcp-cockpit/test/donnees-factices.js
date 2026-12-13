// Données 100 % INVENTÉES, au format de « Exporter JSON » du cockpit, pour tester sans aucune donnée réelle.
export function exportFactice() {
  const aesh = [
    { id: 'a1', nom: 'Alice TESTARD', site: 'Collège', quotite: 26, statut: 'Actif', heuresCoordo: 0 },
    { id: 'a2', nom: 'Bruno EXEMPLE', site: 'Collège', quotite: 24, statut: 'Actif' },
    { id: 'a3', nom: 'Chloé FICTIVE', site: 'Collège', quotite: 26, statut: 'Arrêt maladie', longueDuree: true },
    { id: 'a4', nom: 'Dina MODELE', site: 'Collège', quotite: 30, statut: 'Actif', heuresCoordo: 1 },
    { id: 'a5', nom: 'Eve SEGPATEST', site: 'Collège', quotite: 26, statut: 'Actif', remarques: 'SEGPA' },
  ];
  const cours6A = [
    { j: 1, d: '08:10', f: '09:05', m: 'FRANCAIS', p: 'PROF A.', s: 'B101' },
    { j: 1, d: '09:05', f: '10:00', m: 'MATHEMATIQUES', p: 'PROF B.', s: 'B102' },
    { j: 1, d: '10:15', f: '11:10', m: 'HIST.GEO.', p: 'PROF C.', s: 'B103' },
    { j: 1, d: '11:10', f: '12:05', q: 'Q1', m: 'SVT', p: 'PROF D.', s: 'LABO' },
    { j: 1, d: '11:10', f: '12:05', q: 'Q2', m: 'TECHNOLOGIE', p: 'PROF E.', s: 'TECH' },
    { j: 1, d: '13:55', f: '14:50', m: 'ANGLAIS', p: 'PROF F.', s: 'B104' },
    { j: 1, d: '14:50', f: '15:45', m: 'ED.PHYSIQUE', p: 'PROF G.' },
    { j: 2, d: '08:10', f: '09:05', m: 'MATHEMATIQUES', p: 'PROF B.', s: 'B102' },
    { j: 2, d: '09:05', f: '10:00', m: 'FRANCAIS', p: 'PROF A.', s: 'B101' },
    { j: 3, d: '08:10', f: '09:05', m: 'FRANCAIS', p: 'PROF A.', s: 'B101' },
    { j: 4, d: '10:15', f: '11:10', q: 'Q1', m: 'MUSIQUE', p: 'PROF H.', s: 'MUS' },
  ];
  const eleves = [
    { id: 'e1', nom: 'DUPONT', prenom: 'Léo', classe: '6e A', site: 'Collège', niveau: '6e', type: 'Individuel', statut: 'Notifié', heures: 4, notifFin: '2027-08-31', adresse: 'NE DOIT PAS SORTIR', tel: '00 00', cours: cours6A, essDate: '2026-12-15', essHeure: '16:00' },
    { id: 'e2', nom: 'MARTIN', prenom: 'Zoé', classe: '6e A', site: 'Collège', niveau: '6e', type: 'Mutualisé', statut: 'Notifié', heures: null, cours: cours6A },
    { id: 'e3', nom: 'BERNARDO', prenom: 'Sam', classe: '6e A', site: 'Collège', niveau: '6e', type: 'Mutualisé', statut: 'Notifié', heures: null, cours: cours6A },
    { id: 'e4', nom: 'PETIT', prenom: 'Inès', classe: '5e B', site: 'Collège', niveau: '5e', type: 'Individuel', statut: 'Notifié', heures: 3, notifFin: '2026-12-20' },
    { id: 'e5', nom: 'ANCIEN', prenom: 'Max', classe: '4e C', site: 'Collège', niveau: '4e', type: 'Individuel', statut: 'Notifié', heures: 2, archive: true },
  ];
  const cr = (id, e, a, jour, debut, fin, matiere, groupe = '') => ({ id, eleveId: e, aeshId: a, jour, debut, fin, matiere, ...(groupe ? { groupe } : {}) });
  const creneaux = [
    // Alice : lundi plein avec pause 12h05-13h55 trop longue ; individuel Léo 4 h exactes
    cr('c1', 'e1', 'a1', 1, '08:10', '09:05', 'Français'),
    cr('c2', 'e1', 'a1', 1, '09:05', '10:00', 'Maths'),
    cr('c3', 'e1', 'a1', 1, '10:15', '11:10', 'HG'),
    cr('c4', 'e1', 'a1', 1, '11:10', '12:05', 'SVT', 'Q1'),
    cr('c5', 'e2', 'a1', 1, '11:10', '12:05', 'Techno', 'Q2'),
    cr('c6', 'e1', 'a1', 1, '13:55', '14:50', 'Anglais'),
    cr('c6b', 'e1', 'a1', 2, '08:10', '09:05', 'Maths', 'Q1'),
    // Bruno : mardi avec un trou (8h10 puis 10h15), doublon avec Alice sur Léo lundi 8h10
    cr('c7', 'e4', 'a2', 2, '08:10', '09:05', 'Français'),
    cr('c8', 'e4', 'a2', 2, '10:15', '11:10', 'Maths'),
    cr('c9', 'e1', 'a2', 1, '08:10', '09:05', 'Français'),
    cr('c9b', 'e3', 'a2', 1, '10:15', '11:10', 'HG'),
    cr('c9c', 'e3', 'a2', 1, '13:55', '14:50', 'Anglais'),
    // Chloé (en arrêt) a encore un créneau
    cr('c10', 'e4', 'a3', 3, '08:10', '09:05', 'Français'),
    // Dina : lundi sans pause déjeuner, mutualisée Zoé 1 h tous les 15 jours
    cr('c11', 'e3', 'a4', 1, '08:10', '09:05', 'Français'),
    cr('c12', 'e3', 'a4', 1, '09:05', '10:00', 'Maths'),
    cr('c13', 'e4', 'a4', 1, '11:10', '12:05', 'Français'),
    cr('c14', 'e4', 'a4', 1, '12:05', '13:00', 'Maths'),
    cr('c15', 'e4', 'a4', 1, '13:00', '13:55', 'HG'),
    cr('c16', 'e2', 'a4', 1, '13:55', '14:50', 'Anglais', 'Q1'),
  ];
  const affectations = [
    { eleveId: 'e1', aeshId: 'a1', heures: 4.5 }, { eleveId: 'e2', aeshId: 'a1', heures: 0.5 },
    { eleveId: 'e4', aeshId: 'a2', heures: 2 }, { eleveId: 'e1', aeshId: 'a2', heures: 1 }, { eleveId: 'e3', aeshId: 'a2', heures: 2 },
    { eleveId: 'e3', aeshId: 'a4', heures: 2 }, { eleveId: 'e4', aeshId: 'a4', heures: 3 }, { eleveId: 'e2', aeshId: 'a4', heures: 0.5 },
  ];
  return {
    schemaVersion: 1, annee: '2026-2027', aesh, eleves, classes: [{ id: 'c1', nom: '6e A', site: 'Collège', niveau: '6e' }],
    affectations, creneaux, journal: [{ date: '2026-12-12T10:00:00Z', type: 'planning', texte: 'Créneau ajouté pour DUPONT Léo' }],
    calendrier: { annee: '2026-2027', refLundi: '2026-09-21', refQ: 'Q2', vacances: [{ nom: 'Noël', debut: '2026-12-21', fin: '2027-01-03' }], feries: [] },
    absences: [{ id: 'x1', aeshId: 'a3', debut: '2026-11-01', fin: '', motif: 'Arrêt maladie', ouvert: true }],
    conseils: [{ date: '2026-12-16', heure: '17:00', classe: '6e A', salle: 'B101' }],
    datesEtab: [{ date: '2026-12-18', titre: 'Fin du trimestre (factice)' }],
    _savedAt: '2026-12-13T08:00:00.000Z',
  };
}
