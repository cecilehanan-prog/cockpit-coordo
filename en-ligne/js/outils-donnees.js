/* Fiches outils de l'équipe AESH : version de base (09/12/2026).
   Contenu général, AUCUNE donnée d'élève. La coordinatrice peut tout modifier dans le cockpit (rubrique « Fiches outils ») :
   sa version, publiée en ligne, remplace alors celle-ci dans l'appli des collègues.
   Sources principales : HAS, recommandations TDAH de l'enfant et de l'adolescent (sept. 2024) ; HAS/ANESM autisme ; recherches récentes
   sur la neurodiversité (approche neuro-affirmative, double empathie, monotropisme, intéroception, épuisement autistique, masquage) ;
   méta-analyses sur les fidgets (effets variables, parfois négatifs) ; absence de preuve pour polices « dys » et filtres colorés. */
window.OUTILS_DEFAUT = {
  version: '2026-12-09',
  fiches: [
    { id: 'bases', ic: '★', titre: 'Les bases pour tous nos élèves', court: 'notre posture, pour tous les profils', s: [
      ['Comprendre', [
        'Neurodiversité : un cerveau qui fonctionne autrement, pas « en panne ». Nous cherchons ce qui aide CET élève.',
        'Chaque élève est unique : deux élèves avec le même diagnostic n\'ont pas les mêmes besoins. Le PPS / PAP et l\'élève lui-même passent avant cette fiche.',
        'Double empathie : les malentendus vont dans les deux sens. Ce n\'est pas seulement l\'élève qui « ne comprend pas » : nous aussi devons apprendre son mode de communication.',
        'Un comportement est un message (fatigue, bruit, peur, incompréhension). Nous cherchons la cause avant de corriger.',
        'Beaucoup d\'élèves « masquent » leurs difficultés pour paraître comme les autres : c\'est épuisant. Un élève calme en classe peut exploser ou s\'effondrer après.'
      ]],
      ['En classe', [
        'Présumer la compétence : l\'élève comprend souvent plus qu\'il ne peut le montrer.',
        'Nous aidons juste ce qu\'il faut, puis nous nous retirons peu à peu : le but est l\'autonomie.',
        'Nous nous plaçons de côté ou un peu en retrait, jamais en « garde du corps » collé à l\'élève.',
        'Consignes : courtes, une à la fois, écrites si possible, en vérifiant ce qui a été compris (lui faire reformuler).',
        'Nous prévenons des changements (salle, prof absent, sortie) le plus tôt possible.',
        'Nous valorisons l\'effort et les réussites, en privé si l\'élève n\'aime pas être mis en avant.'
      ]],
      ['Entre deux cours et hors classe', [
        'Les intercours, la cantine et la cour sont souvent plus durs que la classe : bruit, foule, imprévu.',
        'Proposer un repère fixe (un lieu calme, une personne) pour les moments difficiles.',
        'Un temps de pause n\'est pas une récompense ni une punition : c\'est un besoin.'
      ]],
      ['Stress, crise : que faire', [
        'Prévenir vaut mieux que gérer : repérer les signes avant-coureurs (agitation, repli, mains sur les oreilles, rougeur).',
        'Pendant une crise : peu de mots, voix calme et basse, ne pas toucher sans accord, réduire le public et le bruit.',
        'La sortie de classe est possible si elle est prévue (PPS, PAP ou accord du prof) : nous accompagnons ou restons en vue.',
        'Après la crise : laisser récupérer, puis en parler plus tard, sans reproche, pour trouver ensemble ce qui aiderait.',
        'Toujours informer la coordinatrice, et la CPE si besoin.'
      ]],
      ['Matériel utile', [
        'Cartes d\'expression (pause, aide, trop de bruit) : voir les PDF à imprimer.',
        'Échelle des émotions de 1 à 5.',
        'Emploi du temps visuel et tableau « D\'abord / Ensuite ».',
        'Le matériel se choisit AVEC l\'élève et se teste : ce qui aide l\'un gêne l\'autre.'
      ]],
      ['À ne surtout pas faire', [
        'Parler de l\'élève, de son trouble ou de son dossier devant lui ou devant la classe.',
        'Faire à sa place ce qu\'il peut faire seul (même lentement).',
        'Comparer avec les autres élèves ou avec un autre élève « qui a la même chose ».',
        'Punir un comportement lié au trouble (crise sensorielle, besoin de bouger, tics).',
        'Imposer le même outil à tous (fidget, casque, police d\'écriture…).',
        'Diffuser des informations sur l\'élève hors de l\'équipe (secret professionnel).'
      ]]
    ], pdf: ['cartes', 'emotions', 'dabord'] },

    { id: 'crise', ic: '♡', titre: 'Stress et crise : se détendre', court: 'exercices rapides, en classe ou dehors', s: [
      ['Comprendre', [
        'Sous stress, le cerveau passe en mode « alarme » : l\'élève ne peut plus réfléchir ni écouter de longues phrases.',
        'Le corps aide le cerveau à se calmer : respiration lente, pression profonde, mouvement.',
        'Certains élèves sentent mal leurs signaux internes (faim, soif, fatigue, montée de stress) : on les aide à les repérer (intéroception).',
        'Ce qui calme un élève peut en énerver un autre : on teste avec lui, à froid.'
      ]],
      ['En classe (discret)', [
        'Respiration du carré : inspirer 4 s, bloquer 4 s, souffler 4 s, attendre 4 s. 3 tours.',
        'Souffle long : souffler deux fois plus longtemps qu\'on inspire (par ex. 3 s / 6 s).',
        'Serrer-relâcher : serrer fort les poings ou les orteils 5 s, puis relâcher. 3 fois.',
        'Paumes : appuyer fort les mains l\'une contre l\'autre 10 s.',
        'Ancrage 5-4-3-2-1 : 5 choses que je vois, 4 que je touche, 3 que j\'entends, 2 que je sens, 1 que je goûte.',
        'Montrer l\'échelle des émotions : l\'élève pointe son niveau sans parler.'
      ]],
      ['Entre deux cours et hors classe', [
        'Pousser un mur 10 s, bras tendus (pression profonde, très calmant).',
        'Marcher quelques minutes dans un couloir calme, porter quelque chose de lourd (cartable, pile de livres).',
        'Boire de l\'eau fraîche, se passer de l\'eau froide sur les mains ou le visage.',
        'S\'isoler dans un coin calme prévu d\'avance, avec casque si besoin.',
        'Pour un élève qui va passer une évaluation : arriver un peu avant, voir la salle, savoir où s\'asseoir.'
      ]],
      ['Crise : que faire', [
        '1. Sécurité d\'abord : l\'élève et les autres.',
        '2. Réduire : moins de mots, moins de bruit, moins de monde.',
        '3. Proposer une sortie prévue (carte pause), sans négocier pendant la crise.',
        '4. Rester présente, calme, à distance respectueuse, sans toucher sans accord.',
        '5. Attendre : le retour au calme peut prendre 20 minutes ou plus.',
        '6. Après : récupérer, puis plus tard en parler simplement et prévenir la coordinatrice.'
      ]],
      ['Matériel utile', [
        'Carte pause / carte de sortie (si autorisée par le PPS, le PAP ou le prof).',
        'Échelle des émotions 1 à 5 avec « ce que je peux faire ».',
        'Fiche des exercices de déstress à garder dans la trousse.',
        'Casque antibruit ou bouchons d\'oreilles pour ceux à qui ça convient.'
      ]],
      ['À ne surtout pas faire', [
        'Dire « calme-toi » ou « ce n\'est rien » : ça augmente souvent le stress.',
        'Crier, menacer, faire la morale pendant la crise.',
        'Retenir physiquement l\'élève (sauf danger immédiat, et selon le protocole de l\'établissement).',
        'Faire sortir la classe en spectacle ou laisser filmer.',
        'Exiger des excuses ou une explication tout de suite après.'
      ]]
    ], pdf: ['destress', 'emotions', 'pause'] },

    { id: 'tsa', ic: '∞', titre: 'Autisme (TSA)', court: 'sensoriel, prévisibilité, communication', s: [
      ['Comprendre', [
        'L\'autisme est un spectre : profils très différents (verbal ou non, avec ou sans déficience intellectuelle).',
        'Particularités sensorielles fréquentes : bruit, lumière, odeurs, contact peuvent faire mal ou au contraire être recherchés.',
        'Monotropisme : l\'attention se concentre fortement sur un sujet ; changer d\'activité coûte cher. Les intérêts forts sont une ressource.',
        'Besoin de prévisibilité : l\'imprévu crée de l\'anxiété.',
        'Le « stimming » (se balancer, bouger les mains, sons) aide à se réguler : c\'est utile, pas un caprice.',
        'Risque d\'épuisement autistique (burnout) quand l\'élève masque trop longtemps : fatigue, perte de compétences, crises plus fréquentes.'
      ]],
      ['En classe', [
        'Annoncer le déroulé du cours (au tableau ou sur une petite fiche) et prévenir avant chaque transition.',
        'Langage clair et littéral : éviter l\'ironie, les expressions imagées, les sous-entendus.',
        'Laisser du temps de réponse (compter 10 s dans sa tête).',
        'Place stable, loin des sources de bruit (porte, fenêtre, ventilation), dos au mur si ça rassure.',
        'Utiliser ses intérêts forts pour entrer dans une tâche.',
        'Évaluation : prévenir de la date, montrer le format, autoriser casque ou bouchons si prévu, salle à part si besoin.'
      ]],
      ['Entre deux cours et hors classe', [
        'Sortir un peu avant ou après les autres pour éviter la foule (si accord).',
        'Cantine : place fixe, coin calme, casque autorisé si possible.',
        'Un lieu refuge connu (CDI, salle calme, bureau) où il peut aller s\'apaiser.',
        'Relations : ne pas forcer la socialisation ; proposer des activités structurées autour d\'un intérêt.'
      ]],
      ['Stress, crise : que faire', [
        'Distinguer crise de colère et « meltdown » (surcharge) : le meltdown n\'est pas volontaire.',
        'Shutdown : l\'élève se fige, ne répond plus. Ne pas insister, laisser du temps.',
        'Réduire immédiatement les stimulations : lumière, bruit, nombre de personnes, mots.',
        'Proposer sans exiger : casque, lieu calme, objet apaisant, carte de communication.',
        'Après : temps de récupération long, journée allégée si possible.'
      ]],
      ['Matériel utile', [
        'Casque antibruit, bouchons d\'oreilles, écouteurs (bruit blanc) si cela convient à l\'élève.',
        'Emploi du temps visuel, timer visuel (Time Timer), tableau « D\'abord / Ensuite ».',
        'Cartes d\'expression et de besoins, échelle des émotions.',
        'Objets de régulation choisis avec l\'élève (pâte à malaxer, objet lesté…), seulement s\'ils l\'aident.',
        'Surligneurs ou codes couleur pour repérer l\'essentiel d\'une consigne.'
      ]],
      ['À ne surtout pas faire', [
        'Exiger le contact visuel.',
        'Interdire le stimming s\'il ne met personne en danger.',
        'Toucher l\'élève sans prévenir.',
        'Changer de plan à la dernière minute sans explication.',
        'Interpréter son ton ou son visage comme de l\'insolence.',
        'Le forcer à participer à l\'oral ou en groupe pour « l\'habituer ».'
      ]]
    ], pdf: ['cartes', 'dabord', 'pause', 'fidgets'] },

    { id: 'tdah', ic: '⚡', titre: 'TDAH', court: 'attention, impulsivité, besoin de bouger', s: [
      ['Comprendre', [
        'TDAH : difficulté à réguler l\'attention (pas un manque d\'attention), impulsivité, et parfois hyperactivité.',
        'Les fonctions exécutives sont touchées : démarrer, s\'organiser, retenir une consigne, gérer le temps.',
        'L\'attention peut être très forte sur ce qui intéresse (hyperfocalisation) : ce n\'est pas de la mauvaise volonté ailleurs.',
        'Émotions intenses et rapides, forte sensibilité au rejet et aux remarques.',
        'Souvent associé à un trouble dys, à l\'anxiété ou à un TSA.'
      ]],
      ['En classe', [
        'Place près de l\'enseignant, loin de la fenêtre et de la porte, à côté d\'un élève calme.',
        'Découper le travail en petites étapes avec un repère de fin (cocher chaque étape).',
        'Une consigne à la fois ; l\'écrire ; lui faire reformuler.',
        'Prévoir des pauses de mouvement légitimes : distribuer, effacer le tableau, aller chercher un document.',
        'Retours positifs fréquents et rapides sur ce qui va bien.',
        'Présence à côté pendant le travail (« body doubling ») : l\'aide à démarrer et à tenir.',
        'Évaluation : tiers-temps si prévu, sujet découpé, consignes surlignées, rappel du temps restant.'
      ]],
      ['Entre deux cours et hors classe', [
        'Aider à préparer le cartable avec une liste visuelle.',
        'Vérifier que les devoirs sont notés (photo du cahier de textes si accepté).',
        'Laisser se dépenser à la récréation : ne pas supprimer la récré comme punition.'
      ]],
      ['Stress, crise : que faire', [
        'Anticiper les moments à risque : fin de journée, consignes longues, attente.',
        'Proposer une sortie courte et prévue (aller boire, marcher 2 minutes).',
        'Parler calmement, peu de mots, ne pas entrer dans une négociation devant la classe.',
        'Reprendre ensuite à froid, en privé.'
      ]],
      ['Matériel utile', [
        'Timer visuel pour rendre le temps concret.',
        'Liste de tâches à cocher, code couleur par matière.',
        'Objet de manipulation discret OU bande élastique aux pieds de la chaise : seulement si cela l\'aide à se concentrer (on teste).',
        'Casque antibruit pendant le travail individuel si les bruits le distraient.'
      ]],
      ['À ne surtout pas faire', [
        'Penser que tous les élèves TDAH ont besoin d\'un fidget : chez certains, il distrait encore plus (jouet sur la table, spinner).',
        'Le punir pour bouger s\'il ne gêne pas les autres.',
        'Lui retirer la récréation ou le sport.',
        'Accumuler les remarques négatives en public.',
        'Donner plusieurs consignes d\'un coup à l\'oral.'
      ]]
    ], pdf: ['fidgets', 'destress', 'emotions'] },

    { id: 'dyslexie', ic: 'Aa', titre: 'Dyslexie et dysorthographie', court: 'lire et écrire', s: [
      ['Comprendre', [
        'Dyslexie : trouble durable de l\'apprentissage de la lecture (décodage lent ou erroné), sans lien avec l\'intelligence.',
        'Dysorthographie : difficulté durable à écrire les mots correctement ; souvent associée à la dyslexie.',
        'Lire coûte beaucoup d\'énergie : l\'élève se fatigue vite et comprend moins quand il doit tout décoder seul.',
        'À l\'oral, l\'élève peut très bien comprendre et raisonner.'
      ]],
      ['En classe', [
        'Lire les consignes à voix haute, ou lui faire écouter (synthèse vocale).',
        'Textes aérés : police simple (Arial, Verdana), taille 12-14, interligne 1,5, pas de justification.',
        'Mettre en évidence l\'essentiel : surligner les mots clés de la consigne.',
        'Réduire la copie : photocopie du cours, photo du tableau, texte à trous.',
        'Ne pas compter l\'orthographe hors des exercices d\'orthographe (si prévu au PAP / PPS).',
        'Évaluation : lecteur ou lecture audio, tiers-temps, sujet agrandi si prévu.'
      ]],
      ['Entre deux cours et hors classe', [
        'Aider à noter les devoirs : les écrire pour lui ou photographier.',
        'Proposer des livres audio pour les lectures longues.'
      ]],
      ['Stress, crise : que faire', [
        'Éviter de le faire lire à voix haute devant la classe sans accord.',
        'Si blocage : lire avec lui, alterner les lignes, ou lire pour lui.'
      ]],
      ['Matériel utile', [
        'Règle de lecture (cache-ligne) si elle l\'aide à suivre la ligne.',
        'Ordinateur ou tablette avec synthèse vocale et correcteur (si prévu).',
        'Surligneurs pour repérer les mots clés.'
      ]],
      ['À ne surtout pas faire', [
        'Croire qu\'une police « spéciale dys » ou des filtres colorés soignent la dyslexie : les études ne montrent pas d\'effet général. Seulement si l\'élève dit que ça l\'aide.',
        'Le faire lire à voix haute devant les autres pour « l\'entraîner ».',
        'Lui faire recopier ses erreurs plusieurs fois.',
        'Confondre lenteur et paresse.'
      ]]
    ], pdf: ['cartes'] },

    { id: 'dyscalculie', ic: '∑', titre: 'Dyscalculie', court: 'nombres, calcul, quantités', s: [
      ['Comprendre', [
        'Dyscalculie : trouble durable du sens des nombres et du calcul, sans lien avec l\'intelligence.',
        'Difficultés possibles : estimer une quantité, retenir les tables, poser une opération, lire l\'heure, gérer l\'argent.',
        'La mémoire de travail est souvent saturée : l\'élève perd le fil d\'un calcul en plusieurs étapes.'
      ]],
      ['En classe', [
        'Utiliser du concret et du visuel : jetons, bandes numériques, schémas.',
        'Fiche des tables et des formules autorisée (si prévu).',
        'Calculatrice autorisée pour libérer le raisonnement (si prévu).',
        'Découper les problèmes en étapes, une ligne par étape.',
        'Papier quadrillé à gros carreaux pour aligner les chiffres ; couleurs pour unités / dizaines / centaines.',
        'Évaluation : tiers-temps, calculatrice et fiche-outils si prévus, énoncés lus.'
      ]],
      ['Entre deux cours et hors classe', [
        'Aider à lire l\'heure et l\'emploi du temps (horloge à aiguilles difficile : montre digitale).',
        'Cantine, monnaie, codes : vérifier discrètement que tout va bien.'
      ]],
      ['Stress, crise : que faire', [
        'L\'anxiété face aux maths est fréquente : la reconnaître, rassurer, recommencer par une étape réussie.',
        'Éviter le calcul mental chronométré devant la classe.'
      ]],
      ['Matériel utile', [
        'Calculatrice simple, table de Pythagore, frise numérique.',
        'Fiche méthode illustrée pour chaque type d\'opération.',
        'Matériel de manipulation (cubes, jetons) si l\'élève l\'accepte.'
      ]],
      ['À ne surtout pas faire', [
        'Interroger sur les tables devant tout le monde.',
        'Retirer la calculatrice prévue au PAP / PPS.',
        'Dire « c\'est pourtant facile ».'
      ]]
    ], pdf: [] },

    { id: 'dyspraxie', ic: '✍', titre: 'Dyspraxie (TDC) et dysgraphie', court: 'gestes, écriture, organisation dans l\'espace', s: [
      ['Comprendre', [
        'Dyspraxie ou TDC (trouble développemental de la coordination) : difficulté à planifier et automatiser les gestes.',
        'Dysgraphie : écriture lente, pénible, peu lisible, parfois douloureuse.',
        'Écrire mobilise toute l\'attention : l\'élève ne peut pas écouter et écrire en même temps.',
        'Difficultés possibles avec la géométrie, les tableaux, le repérage sur la page, s\'habiller en sport.'
      ]],
      ['En classe', [
        'Réduire l\'écrit : photocopies, cours numériques, réponses courtes ou orales.',
        'Prendre des notes pour lui ou utiliser l\'ordinateur (si prévu).',
        'Documents aérés, peu d\'éléments par page, repères de couleur.',
        'Géométrie : outils adaptés ou logiciel ; nous pouvons tenir la règle.',
        'Évaluation : tiers-temps, secrétaire (dicter), ordinateur si prévus ; ne pas noter la présentation.'
      ]],
      ['Entre deux cours et hors classe', [
        'Aider à ranger le cartable et à trouver la bonne salle (plan, repères).',
        'En EPS : prévenir l\'enseignant, valoriser d\'autres rôles si besoin.',
        'Laisser plus de temps pour se déplacer ou s\'habiller.'
      ]],
      ['Stress, crise : que faire', [
        'La fatigue arrive vite : prévoir des pauses courtes.',
        'Si l\'élève est débordé : réduire la quantité, garder l\'essentiel.'
      ]],
      ['Matériel utile', [
        'Ordinateur ou tablette (si prévu au PPS), clé USB, logiciel de géométrie.',
        'Stylos ergonomiques, guide-doigts, règle antidérapante.',
        'Classeur à une seule pochette par matière, code couleur.'
      ]],
      ['À ne surtout pas faire', [
        'Lui faire recopier une leçon « parce que c\'est mal écrit ».',
        'Exiger une belle présentation.',
        'Penser qu\'il est maladroit ou désordonné par négligence.'
      ]]
    ], pdf: [] },

    { id: 'tdl', ic: '❝', titre: 'Dysphasie (TDL)', court: 'trouble du langage oral', s: [
      ['Comprendre', [
        'TDL (trouble développemental du langage, ancienne « dysphasie ») : trouble durable du langage oral, pour comprendre et / ou s\'exprimer.',
        'L\'élève peut chercher ses mots, faire des phrases courtes ou mal construites, mal comprendre les phrases longues.',
        'Il comprend souvent mieux avec un support visuel.',
        'Risque de repli ou de frustration quand il n\'arrive pas à se faire comprendre.'
      ]],
      ['En classe', [
        'Phrases courtes, vocabulaire simple, un message à la fois.',
        'Doubler l\'oral par l\'écrit, des images, des gestes.',
        'Laisser du temps pour répondre, ne pas finir ses phrases à sa place.',
        'Vérifier la compréhension par une question fermée ou en lui faisant montrer.',
        'Lexique illustré des mots importants de la leçon.',
        'Évaluation : consignes reformulées et lues, questions fermées, QCM si prévu.'
      ]],
      ['Entre deux cours et hors classe', [
        'Aider à comprendre les annonces orales (changement de salle, sortie).',
        'Accompagner les échanges avec les camarades sans parler à sa place.'
      ]],
      ['Stress, crise : que faire', [
        'Proposer de montrer, dessiner, écrire ou pointer une carte plutôt que parler.',
        'Ne pas le presser : la pression bloque encore plus la parole.'
      ]],
      ['Matériel utile', [
        'Cartes d\'expression et pictogrammes.',
        'Lexiques illustrés, cartes mentales.',
        'Emploi du temps visuel.'
      ]],
      ['À ne surtout pas faire', [
        'Le corriger en public à chaque erreur de langage.',
        'Parler plus fort ou plus lentement de façon exagérée.',
        'Parler de lui à la troisième personne en sa présence.'
      ]]
    ], pdf: ['cartes', 'emotions'] },

    { id: 'caa', ic: '☺', titre: 'Élève non-verbal ou peu verbal', court: 'communication alternative (CAA)', s: [
      ['Comprendre', [
        'Ne pas parler ne veut pas dire ne pas comprendre : nous présumons la compétence.',
        'La CAA (communication alternative et améliorée) regroupe images, pictogrammes, gestes, tableaux, tablettes à synthèse vocale.',
        'La CAA n\'empêche pas la parole d\'apparaître : elle la soutient souvent.',
        'Certains élèves parlent par moments et pas à d\'autres (stress, fatigue) : c\'est normal.'
      ]],
      ['En classe', [
        'Avoir toujours son outil de communication à portée de main (classeur, tablette, cartes).',
        'Lui parler normalement, à hauteur, en montrant les pictos en même temps (« modélisation »).',
        'Proposer des choix (2 ou 3 images) plutôt que des questions ouvertes.',
        'Accepter toutes les formes de réponse : pointer, geste, regard, écrit.',
        'Laisser beaucoup de temps de réponse.'
      ]],
      ['Entre deux cours et hors classe', [
        'Cartes de besoins à portée : toilettes, soif, faim, mal, pause.',
        'Expliquer aux camarades comment communiquer avec lui (avec son accord).'
      ]],
      ['Stress, crise : que faire', [
        'Montrer l\'échelle des émotions ou les cartes « stop », « pause », « j\'ai mal ».',
        'Chercher une cause physique (douleur, faim, toilettes, bruit) avant tout.'
      ]],
      ['Matériel utile', [
        'Cartes d\'expression à imprimer (PDF), porte-clés de pictogrammes.',
        'Classeur de communication ou application de CAA prévue par l\'orthophoniste.',
        'Tableau « D\'abord / Ensuite ».'
      ]],
      ['À ne surtout pas faire', [
        'Parler de lui devant lui comme s\'il ne comprenait pas.',
        'Retirer l\'outil de communication (même en punition).',
        'Exiger qu\'il « dise » avec des mots pour obtenir quelque chose.',
        'Choisir à sa place sans lui proposer de choix.'
      ]]
    ], pdf: ['cartes', 'emotions', 'dabord'] },

    { id: 'anxiete', ic: '☁', titre: 'Anxiété et phobie scolaire', court: 'peurs, évitement, refus scolaire anxieux', s: [
      ['Comprendre', [
        'L\'anxiété est fréquente chez nos élèves, souvent en plus d\'un autre trouble.',
        'Refus scolaire anxieux (ancienne « phobie scolaire ») : l\'élève veut venir mais n\'y arrive pas. Ce n\'est pas un caprice.',
        'Signes : maux de ventre ou de tête, retards, absences, perfectionnisme, besoin d\'être rassuré.'
      ]],
      ['En classe', [
        'Prévenir à l\'avance des évaluations, des oraux, des changements.',
        'Proposer une participation progressive (répondre par écrit, en petit groupe, puis à l\'oral).',
        'Valoriser chaque petit pas.',
        'Évaluation : salle calme, tiers-temps si prévu, possibilité de sortir quelques minutes.'
      ]],
      ['Entre deux cours et hors classe', [
        'Un adulte repère et un lieu calme connus.',
        'Retour en classe après absence : accueil sans remarque, aide pour rattraper l\'essentiel seulement.'
      ]],
      ['Stress, crise : que faire', [
        'Crise d\'angoisse : rester à côté, respiration lente ensemble (souffle long), ancrage 5-4-3-2-1.',
        'Ne pas minimiser (« ce n\'est rien ») ni dramatiser.',
        'Prévenir l\'infirmière et la coordinatrice.'
      ]],
      ['Matériel utile', [
        'Fiche des exercices de déstress, échelle des émotions.',
        'Carte pause.',
        'Petit carnet pour écrire ce qui inquiète.'
      ]],
      ['À ne surtout pas faire', [
        'Forcer brutalement la participation orale « pour qu\'il s\'habitue ».',
        'Faire des remarques sur les absences devant la classe.',
        'Promettre que « tout va bien se passer » sans savoir.'
      ]]
    ], pdf: ['destress', 'emotions', 'pause'] },

    { id: 'tdi', ic: '◆', titre: 'Trouble du développement intellectuel', court: 'apprendre à son rythme', s: [
      ['Comprendre', [
        'TDI : apprentissages plus lents, difficultés d\'abstraction et de généralisation, mémoire de travail limitée.',
        'L\'élève apprend : avec du temps, des répétitions et du concret.',
        'Il peut avoir conscience de ses difficultés et en souffrir.'
      ]],
      ['En classe', [
        'Objectifs simplifiés et adaptés (voir avec l\'enseignant et l\'ULIS).',
        'Du concret, des images, des exemples de la vie quotidienne.',
        'Répéter, reformuler, revenir souvent sur l\'essentiel.',
        'Consignes très courtes, une action à la fois, avec un modèle fait devant lui.',
        'Valoriser ce qu\'il réussit.'
      ]],
      ['Entre deux cours et hors classe', [
        'Routines stables, repères visuels pour se déplacer.',
        'Accompagner l\'autonomie au quotidien (cantine, casier, emploi du temps) en s\'effaçant peu à peu.',
        'Veiller aux relations avec les autres (moqueries, influence).'
      ]],
      ['Stress, crise : que faire', [
        'Simplifier la situation, rassurer avec des mots simples.',
        'Proposer un choix entre deux options.'
      ]],
      ['Matériel utile', [
        'Emploi du temps visuel, pictogrammes, tableau « D\'abord / Ensuite ».',
        'Fiches méthodes illustrées.',
        'Cartes d\'expression.'
      ]],
      ['À ne surtout pas faire', [
        'Lui parler comme à un petit enfant.',
        'Faire à sa place pour aller plus vite.',
        'Lui donner le même travail que les autres sans adaptation.'
      ]]
    ], pdf: ['dabord', 'cartes'] },

    { id: 'hpi', ic: '✦', titre: 'Haut potentiel (HPI)', court: 'et double exceptionnalité', s: [
      ['Comprendre', [
        'Le haut potentiel n\'est pas un trouble, mais il peut s\'accompagner de difficultés (ennui, anxiété, perfectionnisme).',
        'Double exceptionnalité : HPI + TDAH, TSA ou dys. Les deux se masquent l\'un l\'autre ; les besoins sont réels.',
        'Raisonnement rapide mais parfois difficulté à montrer sa démarche ou à faire les tâches répétitives.'
      ]],
      ['En classe', [
        'Donner du sens : expliquer pourquoi on fait la tâche.',
        'Proposer des défis ou approfondissements quand le travail est fini.',
        'Aider à poser les étapes par écrit (méthodologie).',
        'Accepter l\'erreur comme normale : rassurer face au perfectionnisme.'
      ]],
      ['Entre deux cours et hors classe', [
        'Être attentive à l\'isolement : aider à trouver des pairs avec les mêmes intérêts.',
        'Hypersensibilité émotionnelle possible : écouter.'
      ]],
      ['Stress, crise : que faire', [
        'Mettre des mots sur ce qu\'il ressent, sans juger.',
        'Proposer une pause, puis reprendre avec un objectif clair.'
      ]],
      ['Matériel utile', [
        'Fiches méthodes, cartes mentales.',
        'Exercices de déstress.'
      ]],
      ['À ne surtout pas faire', [
        'Dire « toi qui es intelligent, tu devrais y arriver ».',
        'Donner plus de la même chose comme « récompense ».',
        'Ignorer un trouble associé parce qu\'il « réussit bien ».'
      ]]
    ], pdf: ['destress'] },

    { id: 'sourd', ic: '◖', titre: 'Élève sourd ou malentendant', court: 'audition, lecture labiale, LSF', s: [
      ['Comprendre', [
        'De la gêne légère à la surdité profonde. L\'élève peut porter des appareils ou un implant, utiliser la LSF (langue des signes) ou la LfPC (code LPC).',
        'Lire sur les lèvres ne donne qu\'une partie du message : l\'élève devine le reste, c\'est très fatigant.',
        'Le bruit de fond (chaises, couloir, ventilation) brouille tout, même avec un appareil.',
        'Le PPS précise les aides (interprète, codeur LPC, SSEFS, micro HF) : nous nous y référons toujours.'
      ]],
      ['En classe', [
        'Place devant, de côté, dos à la fenêtre (le visage de l\'enseignant éclairé, pas à contre-jour).',
        'Parler face à lui, à son rythme normal, sans main devant la bouche ni chewing-gum.',
        'Écrire au tableau les mots clés, les consignes, les devoirs et les dates.',
        'Pendant les échanges : signaler qui parle, répéter les questions des camarades.',
        'Vidéos sous-titrées ; transcription si pas de sous-titres.',
        'Évaluation : consignes écrites, tiers-temps, dictée adaptée ou remplacée si prévus.'
      ]],
      ['Entre deux cours et hors classe', [
        'Annonces orales et alarmes : le prévenir nous-mêmes (changement de salle, exercice incendie).',
        'Cantine et cour très bruyantes : se placer face à lui pour lui parler, dans un coin plus calme.',
        'Encourager les échanges avec les camarades (quelques signes de base, se mettre face à lui).'
      ]],
      ['Stress, crise : que faire', [
        'Fatigue auditive en fin de journée : proposer une pause au calme.',
        'Vérifier d\'abord le matériel : pile, micro HF allumé, appareil bien en place.',
        'Pour l\'attirer : toucher doucement l\'épaule ou faire un signe dans son champ de vision, jamais par surprise dans le dos.'
      ]],
      ['Matériel utile', [
        'Micro HF porté par l\'enseignant (le rappeler en début de cours), piles de rechange.',
        'Supports écrits du cours, sous-titres, applications de transcription si autorisées.',
        'Cartes d\'expression pour les moments où l\'oral ne passe pas.'
      ]],
      ['À ne surtout pas faire', [
        'Parler en tournant le dos, en écrivant au tableau ou en marchant.',
        'Crier ou articuler à l\'excès : ça déforme les lèvres et gêne la lecture labiale.',
        'Dire « laisse tomber, ce n\'est pas important » quand il demande de répéter.',
        'Penser qu\'il n\'écoute pas ou qu\'il est lent : il n\'a peut-être pas entendu.'
      ]]
    ], pdf: ['cartes'] },

    { id: 'malvoyant', ic: '◉', titre: 'Élève aveugle ou malvoyant', court: 'vision, agrandissement, repères', s: [
      ['Comprendre', [
        'De la malvoyance à la cécité : acuité, champ de vision, contraste, éblouissement… chaque élève voit différemment.',
        'Lire et suivre le tableau demande beaucoup d\'effort : la fatigue visuelle arrive vite.',
        'L\'élève peut utiliser le braille, l\'agrandissement, une tablette ou un logiciel de lecture d\'écran.',
        'Le PPS précise les aides (SAAAIS, transcription, matériel) : nous nous y référons toujours.'
      ]],
      ['En classe', [
        'Place choisie avec l\'élève (près du tableau, dos à la lumière, loin des reflets).',
        'Documents agrandis ou numériques, taille et contraste choisis par l\'élève, police simple, peu d\'éléments par page.',
        'Dire à voix haute ce qui est écrit ou montré au tableau et à l\'écran.',
        'Donner le support avant le cours si possible pour qu\'il le prépare.',
        'Laisser plus de temps pour lire, chercher sur la page, écrire.',
        'Évaluation : sujet adapté (agrandi, braille, numérique), tiers-temps, éclairage adapté si prévus.'
      ]],
      ['Entre deux cours et hors classe', [
        'Repérer les trajets avec lui (escaliers, portes, marches) ; signaler les changements.',
        'Ne pas déplacer ses affaires ni le mobilier sans le prévenir.',
        'Pour guider : proposer le bras, il le prend au-dessus du coude ; annoncer marches et obstacles.'
      ]],
      ['Stress, crise : que faire', [
        'Se présenter par son prénom en arrivant (« C\'est Nadia »), dire quand on part.',
        'Fatigue visuelle : proposer une pause, fermer les yeux, passer à l\'oral.',
        'Vérifier le matériel (tablette chargée, loupe, éclairage).'
      ]],
      ['Matériel utile', [
        'Loupe, télé-agrandisseur, tablette ou ordinateur avec agrandissement ou synthèse vocale.',
        'Cahiers à lignes renforcées, feutres noirs épais, pupitre incliné.',
        'Éclairage adapté, pas de reflets sur le tableau ; craie ou feutre bien contrasté.'
      ]],
      ['À ne surtout pas faire', [
        'Dire « regarde là » ou « ça » en montrant du doigt : décrire avec des mots (« en haut à gauche »).',
        'Toucher ou tirer l\'élève sans prévenir.',
        'Laisser une porte entrouverte ou un sac au milieu du passage.',
        'Faire à sa place ce qu\'il peut faire avec le bon outil.'
      ]]
    ], pdf: ['cartes'] },

    { id: 'chronique', ic: '✚', titre: 'Épilepsie et maladies chroniques', court: 'PAI, fatigue, absences', s: [
      ['Comprendre', [
        'Épilepsie, diabète, asthme, allergies, maladies digestives… : beaucoup ont un PAI (projet d\'accueil individualisé) qui dit quoi faire.',
        'La maladie et les traitements donnent souvent fatigue, troubles de l\'attention, absences répétées.',
        'Épilepsie : certaines crises sont discrètes (absence de quelques secondes, regard fixe).',
        'Nous ne faisons que ce que prévoit le PAI : les gestes médicaux ne sont pas notre rôle, sauf ce qui y est écrit.'
      ]],
      ['En classe', [
        'Connaître le PAI de l\'élève et où est sa trousse d\'urgence.',
        'Accepter les pauses prévues (boire, manger, aller à l\'infirmerie, toilettes).',
        'Aider à rattraper l\'essentiel après une absence (cours photocopiés, résumé).',
        'Évaluation : tiers-temps, pauses ou report si prévus.'
      ]],
      ['Entre deux cours et hors classe', [
        'Sorties et EPS : vérifier que la trousse PAI suit l\'élève.',
        'Cantine : respecter strictement le régime ou les allergies prévus.',
        'Être attentive aux signes inhabituels (pâleur, malaise, regard fixe) et prévenir.'
      ]],
      ['Crise : que faire', [
        'Suivre le PAI et appeler l\'infirmière ou le 15 selon le protocole.',
        'Crise d\'épilepsie : protéger la tête, écarter ce qui est dangereux, noter l\'heure du début, mettre en position latérale de sécurité après la crise.',
        'Ne rien mettre dans la bouche, ne pas retenir les mouvements.',
        'Éloigner les autres élèves et rester avec lui jusqu\'à l\'arrivée des secours.'
      ]],
      ['Matériel utile', [
        'Copie du PAI (sans le diffuser), trousse d\'urgence à portée.',
        'Bouteille d\'eau, collation autorisée.',
        'Fiche de liaison pour les cours manqués.'
      ]],
      ['À ne surtout pas faire', [
        'Donner un médicament non prévu par le PAI.',
        'Mettre un objet dans la bouche pendant une crise d\'épilepsie.',
        'Laisser l\'élève seul après un malaise.',
        'Parler de sa maladie aux autres sans son accord et celui de la famille.'
      ]]
    ], pdf: [] },

    { id: 'tics', ic: '≋', titre: 'Tics et syndrome de Gilles de la Tourette', court: 'tics moteurs et vocaux', s: [
      ['Comprendre', [
        'Les tics sont involontaires : l\'élève peut parfois les retenir un moment, mais au prix d\'un grand effort et ils reviennent plus forts.',
        'Ils augmentent avec le stress, la fatigue, l\'excitation ; ils diminuent quand l\'élève est concentré sur une activité qui l\'intéresse.',
        'Souvent associés à un TDAH, à de l\'anxiété ou à des TOC.'
      ]],
      ['En classe', [
        'Ignorer les tics : ne pas les commenter, ne pas regarder fixement.',
        'Place où il peut bouger sans être vu de tous (fond de classe, bord de rangée) si l\'élève le souhaite.',
        'Possibilité de sortir quelques minutes pour « relâcher » les tics.',
        'Évaluation : salle à part si les tics vocaux le gênent ou l\'inquiètent.'
      ]],
      ['Entre deux cours et hors classe', [
        'Être attentive aux moqueries et intervenir.',
        'Expliquer aux camarades, avec son accord et celui de la famille.'
      ]],
      ['Stress, crise : que faire', [
        'Réduire la pression, proposer une pause.',
        'Rassurer : « Tu peux prendre ton temps. »'
      ]],
      ['Matériel utile', [
        'Carte pause / sortie.',
        'Exercices de déstress.'
      ]],
      ['À ne surtout pas faire', [
        'Lui demander d\'arrêter ses tics.',
        'Punir un tic (même vocal ou grossier : la coprolalie est involontaire).',
        'Faire remarquer le tic devant la classe.'
      ]]
    ], pdf: ['pause', 'destress'] }
  ],
  // PDF à imprimer (fichiers dans outils/ sur le site, contenu général)
  pdf: {
    cartes: { titre: 'Cartes d\'expression et de besoins', fichier: 'outils/cartes-expression.pdf' },
    emotions: { titre: 'Échelle des émotions 1 à 5', fichier: 'outils/echelle-emotions.pdf' },
    pause: { titre: 'Carte pause', fichier: 'outils/carte-pause.pdf' },
    destress: { titre: 'Exercices pour se détendre', fichier: 'outils/exercices-destress.pdf' },
    dabord: { titre: 'D\'abord / Ensuite', fichier: 'outils/dabord-ensuite.pdf' },
    fidgets: { titre: 'Fidgets : pour qui, pour qui pas', fichier: 'outils/fidgets.pdf' }
  }
};
