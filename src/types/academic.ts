import type { CoursNote } from '../lib/cours'

// Message types for individual note entries
// 'meta' = métadonnées de capture (date, titre, URL) — jamais du contenu :
// affichable/masquable dans les visualisateurs, exclu du travail sur canvas
export type NoteMessageType = 'text' | 'image' | 'capture' | 'screenshot' | 'meta'

export interface NoteMessage {
  id: string
  type: NoteMessageType
  content: string
  timestamp: number
  tags?: string[]
  tradeRef?: string // segment de trade auquel ce bloc appartient (réassignable)
  /** Capture du graphique prise par le Carnet au lancement ou à la clôture du
   *  trade (1.8.13), pas par le membre. Un bloc image ordinaire pour le reste
   *  (supprimer, remplacer, déplacer) ; le champ part au journal avec le bloc. */
  auto?: 'lancement' | 'cloture'
  /** Capture prise par le Carnet à une action sur la position lue dans
   *  TradingView (04/12/2026). Ouverture et clôture portent aussi `auto`
   *  (lancement, cloture) ; les autres actions n'ont que ce champ. */
  actionPosition?: 'ouverture' | 'renfort' | 'partielle' | 'stop' | 'tp' | 'cloture'
  /** Capture prise par « Capturer mes UT » (1.13.7) : une UT que le membre a
   *  affichée, son nom dans la légende. Champ à part plutôt qu'une valeur de
   *  plus dans `auto`, pour ne rien changer à ce que le Journal lit déjà. */
  captureUT?: boolean
  /** L'unité de temps du graphique capturé, normalisée ('1m', '5m', '1h',
   *  '4h', 'D', 'W', 'M', '3M'), null si elle n'a pas pu être lue. Le Journal
   *  s'en servira pour choisir un HTF et un LTF. */
  uniteTemps?: string | null
  /** L'étape de la routine top-down pendant laquelle la capture a été prise
   *  (« Structure », 04/12/2026) : la note la range sous une section titrée.
   *  Absent = capture hors routine. Voir lib/planche-ut.ts. */
  etapeRoutine?: string
  /** L'instant de la vidéo du cours quand le bloc a été écrit ou capturé
   *  (1.14.0), en secondes entières. Le Journal le garde par bloc
   *  (Message.positionSec). Absent hors vidéo. */
  positionSec?: number
  metadata?: {
    /** La ligne de texte écrite sous un bandeau d'UT (04/12/2026) : un bloc
     *  `text` ordinaire, `captureUT` et `uniteTemps` disent son bandeau. */
    ligneUT?: boolean
    sourceUrl?: string
    sourceTitle?: string
    dimensions?: { width: number; height: number }
    alt?: string
    /** Rôle du bloc dans une capture intelligente (01/09/2026). Il reste un
     *  bloc `text` — donc modifiable, exportable, synchronisé — mais il est
     *  rendu avec son titre et son accent, comme les anciennes cartes. */
    bloc?: 'points-cles' | 'resume' | 'fiche-lecon'
    /** Qui a écrit le bloc (11/12/2026) : 'carnet' = produit par le Carnet
     *  (capture intelligente, capture de page ou de sélection, transcription).
     *  Absent = écrit ou collé par l'élève. Décide de l'affichage d'un long
     *  texte : carte à la ChatGPT ou tuile compacte (lib/presentation-bloc.ts). */
    origine?: 'carnet'
    /** La fiche de cours cachée posée par la capture intelligente sur une
     *  leçon de l'Académie (05/12/2026, voir lib/fiche-lecon.ts) : son id,
     *  son état et sa date, pour dire « Brouillon » et dater la version. */
    ficheLecon?: { id: string; statut: 'brouillon' | 'relue'; majLe?: string }
  }
}

/**
 * Vue allégée d'une note, pour les listes et la recherche.
 *
 * Une liste de notes n'a besoin que d'un titre et d'un aperçu, mais charger un
 * AcademicNote complet ramène aussi `content` et `messages[]` — donc TOUTES les
 * images en base64. Sur un corpus fourni, les 1000 notes complètes chargées à
 * chaque rafraîchissement saturaient la mémoire et Chrome tuait le processus
 * (« Out of Memory », 05/08). Le résumé porte le texte, jamais les images.
 */
export interface NoteSummary {
  id: string
  title: string
  timestamp: number
  url: string
  favicon?: string
  type: ContentType
  tags: string[]
  concepts: string[]
  folderId?: string
  lastSyncAt?: number
  syncExcluded?: boolean
  /** Note epinglee : remonte en tete de l'historique quoi qu'il arrive.
   *  Introduit en 1.8.1 pour la note « Mentorat AOK », qui doit rester
   *  atteignable en un geste meme apres cinquante captures. */
  pinned?: boolean
  metadata: ContentMetadata
  summary?: string
  /** Le cours rattaché (titre et adresse seulement), pour l'afficher dans une
   *  formation sans recharger la note entière. */
  cours?: { lecon: string; url: string }
  /** Nombre de jugements A/B/C posés — sert au filtre « non triées » */
  annotationCount: number
  /** Texte brut du début de la note (jamais de HTML ni de base64) */
  preview: string
  /**
   * Texte de la note pour la recherche : plus large que l'aperçu affiché, mais
   * plafonné. Sans ce champ, chercher dans le corps d'une note aurait cessé de
   * fonctionner quand la liste est passée aux résumés.
   */
  searchText: string
  /** Tags portés par les blocs, agrégés — le filtre par tag en a besoin */
  messageTags: string[]
  imageCount: number
  /** Un segment de trade est ouvert dans cette note */
  hasOpenTrade: boolean
  /** Poids approximatif de l'enregistrement, pour le diagnostic mémoire */
  sizeBytes: number
  /** Ce que l'élève a fait dans cette note, jour par jour (clé AAAA-MM-JJ en
   *  heure locale). Calculé au même passage que le reste du résumé : le
   *  panneau d'activité de l'accueil n'a pas à recharger les notes complètes. */
  activite?: Record<string, ActiviteJour>
}

/** Une journée d'activité. Les notes ouvertes (consultations) ne vivent pas
 *  dans les notes : le panneau les ajoute depuis lib/consultations.ts. */
export interface ActiviteJour {
  /** blocs écrits ou capturés, warmups, cooldowns */
  ecrits: number
  /** messages de l'élève dans la note « Mentorat AOK » */
  mentor: number
  /** trades lancés */
  trades: number
  /** jugements A/B/C posés */
  jugements: number
}

export interface NoteFolder {
  id: string
  name: string
  createdAt: number
  /** Sous-dossier, 1 niveau max : id d'un dossier RACINE. Absent = racine. */
  parentId?: string
  /** Dossier racine réglé en « formation » (1.14.0, méthode Notion de Brice) :
   *  ses sous-dossiers sont ses cours, ses notes ses épisodes, rangés du
   *  premier au dernier et numérotés. Le réglage se pose en renommant le
   *  dossier, sans bouton neuf. Absent = dossier ordinaire. Ignoré sur un
   *  sous-dossier : c'est la racine qui fait la formation. */
  formation?: boolean
}

// ── Notation (masterclass edge) ───────────────────────────────────────────────
// Un jugement posé en 2e temps, découplé du résultat : grade + une phrase + cause.
// Miroir du modèle Annotation du journal (apps/journal-d-etude, /api/annotations).
// Nuances +/− depuis le 08/09/2026 (coaching Florent : « c'est l'élève qui
// rappelle au maître »). Le grade reste un ressenti : la lettre porte les
// stats, le modificateur porte la tendance fine. Stocké en ASCII ('B-'),
// affiché avec le vrai signe moins (« B− »).
// Le D (24/09/2026, entretien Brice avec Florent) : un plancher sous le C pour
// les élèves qui en ont l'usage. Il fait partie du type pour TOUS : un D déjà
// posé doit se relire et se modifier même si le réglage est éteint. Seul le
// fait de le PROPOSER dépend de `Settings.notationJusquaD`.
export type AnnotationLettre = 'A' | 'B' | 'C' | 'D'
export type AnnotationGrade =
  | 'A+' | 'A' | 'A-'
  | 'B+' | 'B' | 'B-'
  | 'C+' | 'C' | 'C-'
  | 'D+' | 'D' | 'D-'
export type AnnotationCause = 'technique' | 'connaissance' | 'emotionnel'

export interface Annotation {
  id: string
  noteId?: string        // id de la note extension (résolu via extensionNoteId côté journal)
  messageRef?: string    // NoteMessage.id si le jugement porte sur un message précis
  tradeRef?: string      // TradeSegment.id si le jugement porte sur un trade
  grade: AnnotationGrade
  phrase: string         // « pourquoi ce trade/cette note mérite cette note »
  causeCategory?: AnnotationCause // MC1/Tendler — LE jugement des SL (mis en avant sur perte)
  createdAt: number
  reviewDueAt?: number   // échéance de relecture (~2 semaines)
  reviewedAt?: number    // relue le (absent = pas encore relue)
}

export interface AcademicNote {
  id: string
  title: string
  content: string // Keep for backward compatibility with legacy notes
  messages?: NoteMessage[] // NEW: Individual messages
  summary?: string
  keyPoints?: string[]
  url: string
  favicon?: string
  timestamp: number
  lastSyncAt?: number
  syncExcluded?: boolean // true = exclue du journal (ne sera pas re-synquée automatiquement)
  /** Note epinglee : remonte en tete de l'historique. Local a l'extension pour
   *  l'instant (le journal ne porte pas la colonne), ce qui suffit : c'est un
   *  confort de navigation, pas une donnee d'etude. */
  pinned?: boolean
  folderId?: string // undefined = note libre (sans dossier)
  type: ContentType
  metadata: ContentMetadata
  tags: string[]
  concepts: string[]
  annotations?: Annotation[] // notation A/B/C (note entière : messageRef/tradeRef absents)
  trades?: TradeSegment[] // segments de trade de la séance (threads dans la note)
  warmup?: NoteWarmup // legacy : premier warmup (affiché en haut de note) — plus alimenté
  warmups?: NoteWarmup[] // warmups de séance, ancrés dans le fil au moment du lancement
  dols?: DolLevel[] // niveaux DOL (Draw on Liquidity) épinglés en haut de la note
  screenshots?: Screenshot[]
  mindmapStructure?: MindmapNode[]
  /** Le cours d'où vient la note (Académie, Skool, YouTube), lu à la PREMIÈRE
   *  capture et jamais réécrit ensuite. Absent = page qui n'est pas un cours.
   *  Non indexé (pas de migration Dexie) ; part au journal tel quel. */
  cours?: CoursNote
  /** « Pas mon trade » (1.13.0) : captures et trades écartés de la lecture des
   *  captures. Non indexé (pas de migration Dexie), local au Carnet. */
  capturesEcartees?: CaptureEcartee[]
  /** Les captures déjà lues par « Approfondir » (1.13.1), par `messageRef` :
   *  une capture n'est jamais lue (ni payée) deux fois. Local au Carnet. */
  capturesLues?: string[]
  /** Les trades lus sur les captures (1.13.1) qui attendent la réponse du
   *  membre (démo ou réel, « Pas mon trade ») sur la carte de la note. Rien
   *  n'entre dans `trades` sans son clic. Local au Carnet. */
  tradesEnAttente?: TradeCaptureLu[]
  /** Les captures lues comme relevé de trades (1.13.1), pas encore ouvertes
   *  dans l'import de Pilotage. Local au Carnet. */
  relevesEnAttente?: string[]
}

/** Un trade lu sur une capture par `extraire-trades` (1.13.0), nettoyé
 *  (voir lib/captures-trades, où il s'appelle `TradeLu`). */
export interface TradeCaptureLu {
  messageRef: string
  instrument?: string
  sens: SensTrade
  entree: number
  stop?: number
  tp?: number
  dateEntree?: string
  dateSortie?: string
  issue?: TradeOutcome
  confiance: number
  doutes?: string[]
  plateforme?: string
  semblePasAuTrader?: string
}

// ── Segments de trade ─────────────────────────────────────────────────────────
// Un trade = une IDÉE de trade (A → B, invalidation SL / validation TP) ; il peut
// contenir plusieurs positions (clôtures partielles). Un seul segment actif à la
// fois : en démarrer un nouveau clôt le précédent ; les blocs restent réassignables.
export type TradeOutcome = 'gain' | 'perte' | 'be'

export interface TradeSegment {
  id: string
  startedAt: number
  closedAt?: number
  outcome?: TradeOutcome // saisi à la clôture (3 chips), modifiable ensuite
  /** Résultat en R (multiple du risque initial, signé : +1.5, -1, +0.3).
   *  Saisie optionnelle — c'est elle qui débloque l'espérance, le coût des B
   *  et le contrefactuel des A+ dans le brief mentor (08/09/2026, comparaison
   *  avec le rapport perso de Florent). Un R n'est PAS un montant de compte :
   *  compatible avec la doctrine de masquage. */
  r?: number
  cooldown?: TradeCooldown // débrief mental de fin de trade (mental game)
  /** Prix saisis à la main par le membre (demande de Flow, 1.8.12) : entrée,
   *  sortie, taille. Ils restent dans le Carnet (et la note du journal qui en
   *  est la copie) : Pilotage ne reçoit QUE les trades du broker (règle de
   *  Brice), jamais une saisie manuelle. */
  prix?: TradePrix
  /** L'instrument du trade (1.8.13) : filtre la liste « Lier » (NQ et MNQ
   *  sont la même famille). Absent = celui que la note dit (adresse du
   *  graphique, titre) ; chaîne vide = pas de filtre, tous les instruments. */
  instrument?: string
  /** D'où vient le trade (1.13.0) : absent = 'seance' (lancé dans la note) ;
   *  'captures' = lu par l'IA sur une capture de la note, validé par le membre. */
  origine?: 'seance' | 'captures'
  /** Démo ou réel, déclaré par le membre, jamais deviné (1.13.0). */
  compte?: CompteTrade
  /** Heure du marché (ms), lue sur le graphique (1.13.0) ; `startedAt` reste l'heure de création. */
  dateEntree?: number
  dateSortie?: number
  /** Trace de la lecture IA (1.13.0) : sa confiance (0 à 1) et si le membre l'a corrigée. */
  lecture?: { confiance: number; corrige: boolean; cle?: string }
  /** La capture de la note sur laquelle ce trade a été lu (1.13.5). Une image
   *  peut porter plusieurs trades : chacun garde ici le lien vers SA capture,
   *  le `tradeRef` de l'image ne pointe que vers le premier. */
  captureRef?: string
  /** Coupe-circuit, étape 2 (1.13.x) : la position lue dans la plateforme qui a
   *  ouvert ou complété cette fiche. `cle` = actif + sens (voir
   *  lib/coupe-circuit/suivi-positions). Lecture seule : jamais un ordre.
   *  Non indexé (pas de migration Dexie). */
  positionLue?: PositionDuTrade
}

export interface PositionDuTrade {
  cle: string
  /** L'actif tel que la plateforme l'affiche (ex. « FX:EURUSD »). */
  symbole: string
  vueA: number
  /** Posés à la disparition de la position : l'heure et le dernier résultat lu. */
  fermeeA?: number
  resultat?: number | null
  devise?: string
}

export type CompteTrade = 'demo' | 'reel'

/** Un écart « Pas mon trade » (1.13.0) : une capture entière (sans `trade`) ou un
 *  trade de cette capture (`trade` : sa clé, voir lib/captures-trades). Gardé
 *  sur la note : il n'est plus proposé si l'extraction est relancée. */
export interface CaptureEcartee {
  messageRef: string
  trade?: string
  le: number
}

/** Le sens d'un trade, CHOISI par le membre (1.8.14) : il prime sur le sens déduit du stop. */
export type SensTrade = 'achat' | 'vente'
/** Le type d'ordre d'entrée (1.8.14), comme les onglets du panneau d'ordre de TradingView. */
export type TypeOrdre = 'marche' | 'limite' | 'stop'
/** Le risque du trade (1.8.14) : en USD ou en % du compte. */
export interface RisqueTrade { montant: number; unite: 'USD' | '%' }

/** Le « prévu » du membre (1.8.12, stop, TP et partiels en 1.8.13). */
export interface TradePrix {
  entree?: number
  sortie?: number
  taille?: number
  /** Toujours un PRIX : saisi en ticks, il est converti avec le pas de cotation (1.8.14). */
  stop?: number
  tp?: number
  /** Clôtures partielles prévues, 10 au plus. */
  partiels?: { prix: number; taille?: number }[]
  /** 1.8.14, tous facultatifs (les notes d'avant restent valables). */
  sens?: SensTrade
  typeOrdre?: TypeOrdre
  risque?: RisqueTrade
}

// Cooldown par trade (Tendler) : le débrief court après chaque trade fermé —
// distinct de la note A/B/C (jugement) : ici l'émotion, l'erreur, la leçon.
export interface TradeCooldown {
  emotion?: string
  error?: string
  lesson?: string
  doneAt?: number
}

// Warmup de séance (Tendler) : se situer AVANT d'ouvrir les graphiques. Vit sur la
// note (comme le cooldown vit sur le trade), lancé quand on se sent prêt à trader —
// jamais imposé (une note de cours n'en a pas). Le cooldown, lui, est par trade.
// Une même note peut contenir PLUSIEURS warmups (plusieurs séances dans la journée) :
// chacun s'ancre dans le fil au moment où il est lancé (startedAt).
export interface NoteWarmup {
  id?: string              // absent sur le warmup legacy unique (note.warmup)
  startedAt?: number       // ancrage chronologique dans le fil (absent = legacy, affiché en haut)
  physical?: string        // état physique
  emotional?: string       // état émotionnel
  dominantThought?: string // pensée dominante
  objective?: string       // objectif du jour (qualitatif)
  emotionLevel?: number    // émotion accumulée au démarrage (0–100)
  doneAt?: number
  /** Le point d'attention de CE warmup (1.9.2) : ce que le membre en a fait.
   *  Vaut pour la séance du warmup seulement ; le suivant se recalcule. */
  attention?: WarmupAttention
  /** Coupe-circuit, étape 3 (1.14.5) : les limites du jour posées au warmup.
   *  Elles restent dans le Carnet : la synchro vers le Journal les retire. */
  limites?: LimitesDuJour
}

/** Les limites du jour. Un champ absent n'est pas surveillé. */
export interface LimitesDuJour {
  /** Perte max du jour, en montant positif, dans la devise du compte. */
  perteMax?: number
  /** Nombre de trades max dans la journée. */
  tradesMax?: number
  /** Nombre de pertes d'affilée avant de s'arrêter. */
  pertesDaffileeMax?: number
  /** Le membre a acté ses limites (heure du clic) : elles ne se modifient plus
   *  et priment sur tout autre warmup du jour. Un engagement envers soi-même,
   *  pas encore un verrou (le blocage est l'étape 4). */
  acteesA?: number
}

/** Le geste du membre sur le point d'attention (lib/point-attention.ts). */
export interface WarmupAttention {
  /** Fermé sans le garder */
  fermeLe?: number
  /** « Je le garde en tête » : la cause choisie et sa phrase, en pastille */
  garde?: { cause: AnnotationCause; phrase: string; le: number }
}

// ── DOL — Draw on Liquidity (ICT / Smart Money) ──────────────────────────────
// Le niveau/la zone de liquidité qui attire le prix, défini pendant l'analyse HTF
// AVANT la séance. Épinglé en haut de la note pour ne jamais perdre la vision HTF
// une fois plongé dans les LTF. Statut mis à jour au fil de la séance.
export type DolStatus = 'actif' | 'atteint' | 'invalide'
export type DolBias = 'haussier' | 'baissier'

export interface DolLevel {
  id: string
  price: string        // saisie libre (« 23 450 », « 1.0850 »…) — pas de parsing imposé
  bias: DolBias        // direction vers laquelle le prix est attiré
  instrument?: string  // « NQ », « EURUSD »…
  comment?: string     // « sous les equal lows d'hier »…
  status: DolStatus
  createdAt: number
  updatedAt?: number
}

export type ContentType =
  | 'article' 
  | 'pdf' 
  | 'video' 
  | 'webpage' 
  | 'research-paper'
  | 'documentation'
  | 'manual'

export interface ContentMetadata {
  // Métadonnées communes
  title?: string
  description?: string
  author?: string
  publishDate?: string
  domain: string
  language?: string
  
  // Métadonnées spécifiques aux articles académiques
  journal?: string
  doi?: string
  citations?: number
  keywords?: string[]
  
  // Métadonnées vidéo
  duration?: number
  transcript?: string
  
  // Métadonnées PDF
  pages?: number
  fileSize?: number
  
  // Métadonnées web
  ogImage?: string
  siteName?: string
}

export interface MindmapNode {
  id: string
  text: string
  type: 'concept' | 'topic' | 'detail' | 'connection'
  level: number // Hiérarchie (0 = racine)
  parentId?: string
  children?: string[]
  position?: { x: number; y: number }
}

export interface Screenshot {
  id: string
  noteId: string
  url: string
  dataUrl: string
  timestamp: number
  area?: {
    x: number
    y: number
    width: number
    height: number
  }
}

export interface ExtractedText {
  id: string
  noteId: string
  text: string
  timestamp: number
  source: 'selection' | 'full-page' | 'ai-summary'
}

export interface SyncStatus {
  lastSync: number
  pendingNotes: string[]
  /** HISTORIQUE, plus lu par l'envoi automatique : il valait faux par défaut
   *  et n'a jamais rien coupé (la sync partait dès qu'une session existait).
   *  Le respecter tel quel aurait coupé la sync de tous les membres. */
  syncEnabled: boolean
  /** Le membre a coupé la synchronisation avec le journal (1.8.10). Absent =
   *  sync active : c'est le défaut, la coupure est un choix explicite, pris
   *  après l'avertissement du Compte. */
  syncCoupee?: boolean
  journalAppUrl: string
  apiKey?: string
}

export type AIProvider = 'openai' | 'anthropic' | 'gemini'

export type AnalysisProvider = 'chatgpt' | 'claude' | 'gemini' | 'perplexity' | 'grok' | 'other'

export interface AIConfig {
  provider: AIProvider
  apiKey: string
  model: string
}

export interface Settings {
  autoCapture: boolean
  aiSummaryEnabled: boolean
  aiConfig?: AIConfig
  analysisProvider?: AnalysisProvider
  providerThreadUrls?: Partial<Record<AnalysisProvider, string>>
  defaultTags: string[]
  folders: NoteFolder[]
  journalSync: SyncStatus
  captureScreenshots: boolean
  extractMainContent: boolean
  language: 'fr' | 'en'
  /** Micro choisi pour la dictée vocale (deviceId) ; absent = micro système */
  dictationDeviceId?: string
  /** Modèle PRÉFÉRÉ pour « Étudier la note » (1.8.0). Une préférence, pas un
   *  droit : le serveur la valide contre le palier du compte et retombe sur
   *  le défaut du palier si elle ne tient pas. Absent = défaut du palier. */
  modeleEtude?: string
  /** Cadrage du mode mentorat (01/09/2026) : les dossiers que le mentor a le
   *  droit de lire. Vide = tout le carnet. Un carnet melange le trading et le
   *  perso ; l'eleve choisit ce qu'il expose. Cocher un dossier racine emporte
   *  ses sous-dossiers, c'est le serveur qui les resout. */
  mentoratDossiers?: string[]
  /** Le cadrage a-t-il deja ete propose ? Sans ce drapeau on ne distinguerait
   *  pas « il a choisi tout le carnet » de « on ne lui a jamais demande ». */
  mentoratCadrageFait?: boolean
  /** Propose le grade D sous le C dans la notation (24/09/2026). Absent =
   *  false : la plupart des élèves n'en ont pas l'usage et trois lettres
   *  suffisent. C'est un choix d'AFFICHAGE seulement : le serveur accepte
   *  toujours un D existant, et un D déjà posé reste visible réglage éteint. */
  notationJusquaD?: boolean
  /** Capture du graphique TradingView au lancement et à la clôture d'un trade
   *  (1.8.13). Absent = activé : c'est le défaut voulu par Brice. */
  captureGraphiqueTrade?: boolean
  /** Une capture du graphique à chaque action sur la position lue dans
   *  TradingView : ouverture, renfort, clôture partielle, stop, TP, clôture
   *  (04/12/2026). Absent = activé. */
  captureActionsPosition?: boolean
}

// Messages pour communication entre composants
export type MessageType =
  | 'CAPTURE_CURRENT_PAGE'
  | 'CAPTURE_SELECTION'
  | 'CAPTURE_SCREENSHOT'
  | 'SMART_CAPTURE'
  | 'OPEN_SIDEBAR'
  | 'CLOSE_SIDEPANEL'
  | 'SAVE_NOTE'
  | 'SYNC_TO_JOURNAL'
  | 'EXTRACT_CONTENT'
  // 1.8.13 : du panneau au content script, au moment du geste
  | 'RELIRE_COMPTES_PILOTAGE'
  | 'LIRE_GRAPHIQUE_TV'
  // « Capturer mes UT », modes C et B (04/12/2026)
  | 'CHANGER_UT_TV'
  | 'LIRE_DISPOSITION_TV'
  // 07/12/2026 : le panneau trouve la page sans content script (extension rechargée), le service worker le pose
  | 'POSER_CONTENT_SCRIPT'
  // 1.9.2 : la bulle « Ouvrir le Carnet », du content script au service worker
  | 'BULLE_CARNET_DEMANDE'
  | 'BULLE_CARNET_OUVRIR'
  | 'BULLE_CARNET_RETIRER'
  // 1.13.6 : la bulle propose « Écouter » au démarrage d'une vidéo
  | 'BULLE_ECOUTE_DEMANDE'
  | 'BULLE_ECOUTE_OUVRIR'
  | 'BULLE_ECOUTE_RETIRER'
  // 1.13.9 : le Carnet superposé à la page, et la bulle sur demande (clic droit)
  | 'CARNET_SUPERPOSE'
  | 'CARNET_SUPERPOSE_VOILE'
  | 'BULLE_CARNET_AFFICHER'
  // 1.13.9, retouche : le menu d'apparence demande le Carnet superposé dans l'onglet visé
  | 'CARNET_APPARENCE_SUPERPOSER'
  // 11/12/2026 : le menu d'apparence ouvre la fenêtre détachée (ou ramène celle qui est ouverte)
  | 'CARNET_APPARENCE_FENETRE'
  // Coupe-circuit, étape 1 : le panneau demande les positions ouvertes de TradingView
  | 'LIRE_POSITIONS_TV'
  // Coupe-circuit : poser ou retirer le voile quand le Carnet ne voit plus les positions
  | 'VOILE_POSITIONS_TV'

export interface ExtensionMessage {
  type: MessageType
  payload?: any
  tabId?: number
  responseRequired?: boolean
  options?: any
}

export interface CaptureResult {
  success: boolean
  note?: AcademicNote
  error?: string
}