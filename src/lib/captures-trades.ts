import type {
  AcademicNote, CaptureEcartee, CompteTrade, NoteMessage, SensTrade, TradeCaptureLu, TradeSegment,
} from '../types/academic'

// Les captures d'une note changées en trades (1.13.0, revu en 1.13.1, cadrage
// docs/captures-en-trades.md). Pur : testé par tests/captures-trades.test.ts.
//
// Le parcours depuis la 1.13.1 (Brice, 01/12 : « le plus simple possible
// d'usage ») :
// 1. « Approfondir » lit aussi les images jamais lues de la note, une par
//    appel, par `POST /api/carnet/extraire-trades` du Journal (le lot boucle
//    ici, la fonction Vercel s'arrête à 60 s). Une capture lue est retenue sur
//    la note (`capturesLues`) : elle n'est jamais relue ni repayée.
// 2. Chaque capture a une nature : `graphique` (ses trades vont en attente sur
//    la note), `releve` (proposé à l'import de Pilotage) ou `autre`.
// 3. La carte de la note pose une seule question, démo ou réel, et propose
//    « Pas mon trade ». Rien n'entre sans le clic « Ajouter à la note ».
// 4. Chaque trade gardé devient un `TradeSegment` (origine `captures`), sa
//    capture s'y rattache par `tradeRef`. La note A/B/C se pose comme pour
//    tout trade, en cliquant le trade dans la note.

export type NatureCapture = 'graphique' | 'releve' | 'autre'
export const NATURES: NatureCapture[] = ['graphique', 'releve', 'autre']

/** Un trade lu sur une capture, tel que la route le rend, nettoyé. */
export type TradeLu = TradeCaptureLu

const objet = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null
const nombre = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined
const texte = (v: unknown, max = 200): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined

// ── Les dates ────────────────────────────────────────────────────────────────

const MS_2000 = Date.UTC(2000, 0, 1)
const MS_2100 = Date.UTC(2100, 0, 1)

/**
 * Une date ISO de la route en ms. Elle arrive sans fuseau, lue sur l'axe du
 * temps du graphique : on la lit comme de l'UTC (on ajoute `Z`), comme
 * l'affichage du Journal. Une date qui porte déjà un fuseau est gardée telle
 * quelle. Hors de 2000 à 2100 (le contrôle du Journal), elle est écartée.
 */
export function dateEnMs(iso: unknown): number | undefined {
  if (typeof iso !== 'string' || !iso.trim()) return undefined
  const brut = iso.trim()
  const aUnFuseau = /([zZ]|[+-]\d{2}:?\d{2})$/.test(brut)
  const avecHeure = brut.includes('T') ? brut : /^\d{4}-\d{2}-\d{2}$/.test(brut) ? `${brut}T00:00:00` : brut
  const ms = Date.parse(aUnFuseau ? avecHeure : `${avecHeure}Z`)
  if (!Number.isFinite(ms) || ms < MS_2000 || ms >= MS_2100) return undefined
  return ms
}

// ── La réponse de la route ───────────────────────────────────────────────────

/** Un TradeLu propre, ou null s'il manque le sens ou l'entrée. */
export function normaliseTradeLu(brut: unknown, messageRef: string): TradeLu | null {
  const o = objet(brut)
  if (!o) return null
  const sens = o.sens === 'achat' || o.sens === 'vente' ? o.sens : null
  const entree = nombre(o.entree)
  if (!sens || entree === undefined || entree <= 0) return null
  const conf = nombre(o.confiance)
  const issue = o.issue === 'gain' || o.issue === 'perte' || o.issue === 'be' ? o.issue : undefined
  const doutes = Array.isArray(o.doutes) ? o.doutes.map(d => texte(d)).filter((d): d is string => !!d).slice(0, 8) : []
  const lu: TradeLu = {
    messageRef,
    sens,
    entree,
    confiance: conf === undefined ? 0 : Math.min(1, Math.max(0, conf)),
  }
  const instrument = texte(o.instrument, 40)
  if (instrument) lu.instrument = instrument
  const stop = nombre(o.stop)
  if (stop !== undefined && stop > 0) lu.stop = stop
  const tp = nombre(o.tp)
  if (tp !== undefined && tp > 0) lu.tp = tp
  const dateEntree = texte(o.dateEntree, 40)
  if (dateEntree) lu.dateEntree = dateEntree
  const dateSortie = texte(o.dateSortie, 40)
  if (dateSortie) lu.dateSortie = dateSortie
  if (issue) lu.issue = issue
  if (doutes.length) lu.doutes = doutes
  const plateforme = texte(o.plateforme, 60)
  if (plateforme) lu.plateforme = plateforme
  const ailleurs = texte(o.semblePasAuTrader, 300)
  if (ailleurs) lu.semblePasAuTrader = ailleurs
  return lu
}

export interface LectureCapture {
  nature: NatureCapture
  trades: TradeLu[]
  remarque?: string
}

/** La sortie de la route, nettoyée. Les trades ne comptent que pour un graphique. */
export function normaliseExtraction(data: unknown, messageRef: string): LectureCapture {
  const o = objet(data) ?? {}
  const nature: NatureCapture = NATURES.includes(o.nature as NatureCapture) ? o.nature as NatureCapture : 'autre'
  const trades = nature === 'graphique' && Array.isArray(o.trades)
    ? o.trades.slice(0, 20).map(t => normaliseTradeLu(t, messageRef)).filter((t): t is TradeLu => !!t)
    : []
  const remarque = texte(o.remarque, 400)
  return remarque ? { nature, trades, remarque } : { nature, trades }
}

// ── Les images à lire ────────────────────────────────────────────────────────

const TYPES_IMAGE = new Set(['image', 'screenshot', 'capture'])

/**
 * Les images qu'« Approfondir » doit lire, dans l'ordre de la note : celles
 * qui n'ont jamais été lues. Sont laissées de côté les images déjà rattachées
 * à un trade (une capture de séance, ou une capture déjà changée en trade : la
 * relire créerait un doublon), les captures écartées entières et celles déjà
 * lues lors d'une étude précédente (`capturesLues`).
 */
export function capturesALire(note: Pick<AcademicNote, 'messages' | 'capturesEcartees' | 'capturesLues'>): NoteMessage[] {
  const ecartees = new Set((note.capturesEcartees ?? []).filter(e => !e.trade).map(e => e.messageRef))
  const lues = new Set(note.capturesLues ?? [])
  return (note.messages ?? []).filter(m =>
    TYPES_IMAGE.has(m.type) && !!m.content && !m.tradeRef && !ecartees.has(m.id) && !lues.has(m.id)
  )
}

export type ErreurCapture = 'indisponible' | 'trop-lourd' | 'refus' | 'reseau' | 'illisible'

/** Ce que le lot sait d'une capture. */
export interface ResultatCapture {
  messageRef: string
  nature?: NatureCapture
  trades: TradeLu[]
  remarque?: string
  erreur?: ErreurCapture
}

export interface EtatLot {
  /** Les captures traitées, dans l'ordre. */
  faites: ResultatCapture[]
  /** Les captures qui restent à lire. */
  reste: string[]
  /** Le lot s'est arrêté : quota épuisé (429) ou personne de connecté. */
  arret: null | 'quota' | 'connexion'
  quota: unknown
}

export function lotNeuf(refs: string[]): EtatLot {
  return { faites: [], reste: [...refs], arret: null, quota: null }
}

/** La réponse brute de la route : null = pas de session ; status 0 = réseau. */
export type ReponseRoute = { status: number; data: Record<string, unknown> } | null

/**
 * Le lot après la réponse de la route pour la capture `ref`. Un 429 arrête le
 * lot proprement : ce qui est lu reste, ce qui ne l'est pas reste à lire à la
 * prochaine étude. Un 502, 503 ou 504 n'est pas compté : la capture est
 * marquée en erreur (elle sera relue à la prochaine étude) et le lot continue.
 */
export function suiteDuLot(etat: EtatLot, ref: string, reponse: ReponseRoute): EtatLot {
  const quota = reponse?.data && 'quota' in reponse.data ? reponse.data.quota : etat.quota
  if (!reponse || reponse.status === 401) return { ...etat, arret: 'connexion', quota }
  if (reponse.status === 429) return { ...etat, arret: 'quota', quota }
  const reste = etat.reste.filter(r => r !== ref)
  if (reponse.status >= 200 && reponse.status < 300) {
    return { ...etat, reste, quota, faites: [...etat.faites, { messageRef: ref, ...normaliseExtraction(reponse.data, ref) }] }
  }
  const erreur: ErreurCapture = reponse.status === 0 ? 'reseau'
    : reponse.status === 413 ? 'trop-lourd'
    : reponse.status === 502 || reponse.status === 503 || reponse.status === 504 || reponse.status === 404 ? 'indisponible'
    : 'refus'
  return { ...etat, reste, quota, faites: [...etat.faites, { messageRef: ref, trades: [], erreur }] }
}

// ── « Pas mon trade » ────────────────────────────────────────────────────────

/** La clé d'un trade lu : sa capture, son sens et son entrée (stables d'une lecture à l'autre). */
export function cleTrade(t: Pick<TradeLu, 'messageRef' | 'sens' | 'entree'>): string {
  return `${t.messageRef}|${t.sens}|${t.entree}`
}

export function captureEcartee(ecarts: CaptureEcartee[] | undefined, messageRef: string): boolean {
  return !!ecarts?.some(e => e.messageRef === messageRef && !e.trade)
}

export function tradeEcarte(ecarts: CaptureEcartee[] | undefined, t: Pick<TradeLu, 'messageRef' | 'sens' | 'entree'>): boolean {
  const cle = cleTrade(t)
  return !!ecarts?.some(e => e.messageRef === t.messageRef && (!e.trade || e.trade === cle))
}

/** Écarte une capture entière, ou un trade de cette capture (`trade` : sa clé). Sans doublon. */
export function ecarter(ecarts: CaptureEcartee[] | undefined, messageRef: string, trade: string | null, maintenant: number): CaptureEcartee[] {
  const liste = ecarts ?? []
  if (liste.some(e => e.messageRef === messageRef && (trade ? e.trade === trade : !e.trade))) return liste
  return [...liste, trade ? { messageRef, trade, le: maintenant } : { messageRef, le: maintenant }]
}

/** Reprend un trade ou une capture écartés. */
export function reprendre(ecarts: CaptureEcartee[] | undefined, messageRef: string, trade: string | null): CaptureEcartee[] {
  return (ecarts ?? []).filter(e => !(e.messageRef === messageRef && (trade ? e.trade === trade : !e.trade)))
}

// ── Les trades en attente sur la note ────────────────────────────────────────

/**
 * Les erreurs qui ne changeront pas à la relecture : la capture est retenue
 * comme lue. Les autres (indisponible, réseau, image pas préparée) seront
 * retentées à la prochaine étude ; aucune n'a été comptée.
 */
const ERREURS_DEFINITIVES: ErreurCapture[] = ['trop-lourd', 'refus']

/**
 * La note après la lecture de captures (une ou plusieurs) : chaque capture lue
 * est retenue dans `capturesLues`, ses trades passent en attente (sans doublon,
 * sans ceux déjà écartés) et un relevé est mis de côté pour l'import.
 */
export function noteApresLecture(note: AcademicNote, faites: ResultatCapture[]): AcademicNote {
  const lues = [...(note.capturesLues ?? [])]
  const attente = [...(note.tradesEnAttente ?? [])]
  // 1.13.5 : un trade déjà ajouté à la note ne revient pas en attente (la
  // réconciliation de fin de lot réapplique tout le lot).
  const cles = new Set([...attente.map(cleTrade), ...clesDejaAjoutees(note)])
  const releves = [...(note.relevesEnAttente ?? [])]
  for (const f of faites) {
    if (f.erreur && !ERREURS_DEFINITIVES.includes(f.erreur)) continue
    if (!lues.includes(f.messageRef)) lues.push(f.messageRef)
    if (f.erreur) continue
    if (f.nature === 'releve' && !releves.includes(f.messageRef)) releves.push(f.messageRef)
    for (const t of f.trades) {
      const cle = cleTrade(t)
      if (cles.has(cle) || tradeEcarte(note.capturesEcartees, t)) continue
      cles.add(cle)
      attente.push(t)
    }
  }
  return { ...note, capturesLues: lues, tradesEnAttente: attente, relevesEnAttente: releves }
}

/** Les clés des trades lus déjà devenus des trades de la note (1.13.5). */
function clesDejaAjoutees(note: Pick<AcademicNote, 'trades'>): Set<string> {
  return new Set((note.trades ?? []).map(t => t.lecture?.cle).filter((c): c is string => !!c))
}

/**
 * Ce qui attend le membre sur la carte : les trades lus et les relevés dont la
 * capture est encore dans la note, et pas rattachée à un trade d'ailleurs.
 *
 * 1.13.5 : une capture rattachée à un trade QU'ELLE A DONNÉ (`captureRef`)
 * garde ses autres trades en attente. Avant, garder le premier trade d'une
 * image qui en porte trois faisait disparaître les deux autres.
 */
export function enAttente(note: Pick<AcademicNote, 'messages' | 'tradesEnAttente' | 'relevesEnAttente' | 'trades'> | null | undefined): { trades: TradeLu[]; releves: string[] } {
  if (!note) return { trades: [], releves: [] }
  const issusDeCaptures = new Map((note.trades ?? []).filter(t => t.captureRef).map(t => [t.id, t.captureRef]))
  const images = (note.messages ?? []).filter(m => TYPES_IMAGE.has(m.type))
  const libres = new Set(images.filter(m => !m.tradeRef).map(m => m.id))
  const lisibles = new Set(images.filter(m => !m.tradeRef || issusDeCaptures.get(m.tradeRef) === m.id).map(m => m.id))
  const deja = clesDejaAjoutees(note)
  return {
    trades: (note.tradesEnAttente ?? []).filter(t => lisibles.has(t.messageRef) && !deja.has(cleTrade(t))),
    releves: (note.relevesEnAttente ?? []).filter(r => libres.has(r)),
  }
}

/** Le relevé ouvert dans l'import de Pilotage quitte la carte. */
export function noteSansReleve(note: AcademicNote, messageRef: string): AcademicNote {
  return { ...note, relevesEnAttente: (note.relevesEnAttente ?? []).filter(r => r !== messageRef) }
}

// ── La carte et le rangement ─────────────────────────────────────────────────

/** Une ligne de la carte : le trade lu et ce que le trader en a fait. */
export interface LigneApercuCapture {
  lu: TradeLu
  /** Gardé ; false = « Pas mon trade ». */
  coche: boolean
  sens: SensTrade
  entree: number | null
  stop: number | null
  tp: number | null
  /** Réponse propre à ce trade ; null = celle du lot. */
  compte: CompteTrade | null
}

/** La ligne de départ : marquée « Pas mon trade » si la capture semble venir d'ailleurs. */
export function ligneDe(lu: TradeLu): LigneApercuCapture {
  return {
    lu,
    coche: !lu.semblePasAuTrader,
    sens: lu.sens,
    entree: lu.entree,
    stop: lu.stop ?? null,
    tp: lu.tp ?? null,
    compte: null,
  }
}

/** Le trader a-t-il changé la lecture ? (Les prix se corrigent ensuite dans l'éditeur du trade.) */
export function ligneCorrigee(l: LigneApercuCapture): boolean {
  return l.sens !== l.lu.sens || l.entree !== l.lu.entree || l.stop !== (l.lu.stop ?? null) || l.tp !== (l.lu.tp ?? null)
}

/**
 * Peut-on cliquer « Ajouter à la note » ? Démo ou réel est obligatoire dès
 * qu'un trade est gardé (aucune réponse par défaut). Si tous sont « Pas mon
 * trade », le clic les écarte seulement, sans question.
 */
export function peutAjouter(lignes: LigneApercuCapture[], compteLot: CompteTrade | null): boolean {
  if (!lignes.length) return false
  const gardees = lignes.filter(l => l.coche)
  return gardees.length === 0 || (compteLot !== null && gardees.every(l => l.entree !== null))
}

/** Le trade validé, changé en segment de la note. `startedAt` reste l'heure de création. */
export function segmentDeLigne(l: LigneApercuCapture, compteLot: CompteTrade, id: string, maintenant: number): TradeSegment {
  const prix: NonNullable<TradeSegment['prix']> = { sens: l.sens }
  if (l.entree !== null) prix.entree = l.entree
  if (l.stop !== null) prix.stop = l.stop
  if (l.tp !== null) prix.tp = l.tp
  const segment: TradeSegment = {
    id,
    startedAt: maintenant,
    // Un trade passé : clos d'office, pour ne jamais devenir le trade actif de la séance.
    closedAt: maintenant,
    origine: 'captures',
    compte: l.compte ?? compteLot,
    prix,
    lecture: { confiance: l.lu.confiance, corrige: ligneCorrigee(l), cle: cleTrade(l.lu) },
    captureRef: l.lu.messageRef,
  }
  if (l.lu.instrument) segment.instrument = l.lu.instrument
  if (l.lu.issue) segment.outcome = l.lu.issue
  const entree = dateEnMs(l.lu.dateEntree)
  if (entree !== undefined) segment.dateEntree = entree
  const sortie = dateEnMs(l.lu.dateSortie)
  if (sortie !== undefined) segment.dateSortie = sortie
  return segment
}

/**
 * La note avec les trades validés. Chaque capture se rattache par `tradeRef`
 * au premier trade qu'elle porte (un bloc n'a qu'un `tradeRef`) ; chaque trade
 * garde sa capture dans `captureRef` (1.13.5).
 */
export function noteAvecTradesDesCaptures(
  note: AcademicNote,
  lignes: LigneApercuCapture[],
  compteLot: CompteTrade,
  nouvelId: () => string,
  maintenant: number
): { note: AcademicNote; ajoutes: TradeSegment[] } {
  const ajoutes: TradeSegment[] = []
  const captureVersTrade = new Map<string, string>()
  for (const l of lignes) {
    if (!l.coche || l.entree === null) continue
    const segment = segmentDeLigne(l, compteLot, nouvelId(), maintenant)
    ajoutes.push(segment)
    if (!captureVersTrade.has(l.lu.messageRef)) captureVersTrade.set(l.lu.messageRef, segment.id)
  }
  if (!ajoutes.length) return { note, ajoutes }
  const messages = (note.messages ?? []).map(m => {
    const ref = captureVersTrade.get(m.id)
    return ref && !m.tradeRef ? { ...m, tradeRef: ref } : m
  })
  return { note: { ...note, messages, trades: [...(note.trades ?? []), ...ajoutes] }, ajoutes }
}

/**
 * Le clic « Ajouter à la note » : les trades gardés deviennent des segments
 * (comme en 1.13.0), les « Pas mon trade » sont retenus comme écartés, et tous
 * ces trades quittent l'attente. Sans réponse démo ou réel alors qu'un trade
 * est gardé, rien ne change.
 */
export function noteApresAjout(
  note: AcademicNote,
  lignes: LigneApercuCapture[],
  compteLot: CompteTrade | null,
  nouvelId: () => string,
  maintenant: number
): { note: AcademicNote; ajoutes: TradeSegment[] } {
  if (!peutAjouter(lignes, compteLot)) return { note, ajoutes: [] }
  const gardees = lignes.filter(l => l.coche)
  const base = gardees.length && compteLot
    ? noteAvecTradesDesCaptures(note, gardees, compteLot, nouvelId, maintenant)
    : { note, ajoutes: [] as TradeSegment[] }
  let ecarts = base.note.capturesEcartees
  for (const l of lignes) if (!l.coche) ecarts = ecarter(ecarts, l.lu.messageRef, cleTrade(l.lu), maintenant)
  const traites = new Set(lignes.map(l => cleTrade(l.lu)))
  const suite: AcademicNote = {
    ...base.note,
    tradesEnAttente: (base.note.tradesEnAttente ?? []).filter(t => !traites.has(cleTrade(t))),
    ...(ecarts ? { capturesEcartees: ecarts } : {}),
  }
  return { note: suite, ajoutes: base.ajoutes }
}
