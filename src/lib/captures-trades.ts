import type {
  AcademicNote, Annotation, AnnotationCause, AnnotationGrade, CaptureEcartee, CompteTrade,
  NoteMessage, SensTrade, TradeOutcome, TradeSegment,
} from '../types/academic'

// Les captures d'une note changées en trades à noter (1.13.0, cadrage
// docs/captures-en-trades.md). Pur : testé par tests/captures-trades.test.ts.
//
// Le parcours :
// 1. « Trades des captures » lit les images de la note, une par appel, par
//    `POST /api/carnet/extraire-trades` du Journal (le lot boucle ici, la
//    fonction Vercel s'arrête à 60 s).
// 2. Chaque capture a une nature : `graphique` (positions dessinées, elles
//    deviennent des trades à noter), `releve` (liste de trades, elle part à
//    Pilotage par le chemin des trades de la page) ou `autre`.
// 3. L'aperçu : rien n'entre sans le clic du membre, démo ou réel est demandé
//    pour tout le lot, « Pas mon trade » écarte un trade ou une capture et
//    l'écart est gardé sur la note.
// 4. Chaque trade validé devient un `TradeSegment` (origine `captures`), sa
//    capture s'y rattache par `tradeRef`.
// 5. « Noter les trades » passe d'un trade non noté au suivant.

export type NatureCapture = 'graphique' | 'releve' | 'autre'
export const NATURES: NatureCapture[] = ['graphique', 'releve', 'autre']

/** Un trade lu sur une capture, tel que la route le rend, nettoyé. */
export interface TradeLu {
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

/** Où va une capture selon sa nature (lue, ou corrigée par le trader). */
export type Routage = 'apercu' | 'pilotage' | 'rien'
export function routage(nature: NatureCapture): Routage {
  return nature === 'graphique' ? 'apercu' : nature === 'releve' ? 'pilotage' : 'rien'
}

// ── Le lot ───────────────────────────────────────────────────────────────────

const TYPES_IMAGE = new Set(['image', 'screenshot', 'capture'])

/** La note a-t-elle au moins une image (le bouton n'apparaît que dans ce cas) ? */
export function noteAImages(note: Pick<AcademicNote, 'messages'> | null | undefined): boolean {
  return !!note?.messages?.some(m => TYPES_IMAGE.has(m.type) && !!m.content)
}

/**
 * Les captures à lire, dans l'ordre de la note. Sont laissées de côté : les
 * captures écartées (« Cette capture ne me concerne pas ») et celles déjà
 * rattachées à un trade (une capture de séance, ou une capture déjà changée en
 * trade : la relire créerait un doublon).
 */
export function capturesALire(note: Pick<AcademicNote, 'messages' | 'capturesEcartees'>): NoteMessage[] {
  const ecartees = new Set((note.capturesEcartees ?? []).filter(e => !e.trade).map(e => e.messageRef))
  return (note.messages ?? []).filter(m =>
    TYPES_IMAGE.has(m.type) && !!m.content && !m.tradeRef && !ecartees.has(m.id)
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
 * lot proprement : ce qui est lu reste, ce qui ne l'est pas reste à lire.
 * Un 502, 503 ou 504 n'est pas compté : la capture est marquée à réessayer
 * et le lot continue.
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

/** Une capture marquée en erreur repart dans le lot (« Réessayer »). */
export function relancerCaptures(etat: EtatLot, refs: string[]): EtatLot {
  const a = new Set(refs)
  return {
    ...etat,
    arret: null,
    faites: etat.faites.filter(f => !a.has(f.messageRef)),
    reste: [...etat.reste, ...refs.filter(r => !etat.reste.includes(r))],
  }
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

/** Les trades lus qui restent à proposer (ni écartés, ni sur une capture écartée). */
export function tradesProposes(faites: ResultatCapture[], ecarts: CaptureEcartee[] | undefined): TradeLu[] {
  return faites.flatMap(f => f.trades).filter(t => !tradeEcarte(ecarts, t))
}

// ── L'aperçu et le rangement ─────────────────────────────────────────────────

/** Une ligne de l'aperçu : le trade lu et ce que le trader en a fait. */
export interface LigneApercuCapture {
  lu: TradeLu
  coche: boolean
  sens: SensTrade
  entree: number | null
  stop: number | null
  tp: number | null
  /** Réponse propre à ce trade ; null = celle du lot. */
  compte: CompteTrade | null
}

/** La ligne de départ : décochée si la capture semble venir d'ailleurs. */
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

/** Un prix tapé (« 21 345,5 » ou « 1.0842 ») ; null s'il est vide ou illisible. */
export function lirePrix(saisie: string): number | null {
  const net = saisie.replace(/[\s  ]/g, '').replace(',', '.')
  if (!net) return null
  const n = Number(net)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Le trader a-t-il changé la lecture ? */
export function ligneCorrigee(l: LigneApercuCapture): boolean {
  return l.sens !== l.lu.sens || l.entree !== l.lu.entree || l.stop !== (l.lu.stop ?? null) || l.tp !== (l.lu.tp ?? null)
}

/**
 * Peut-on valider ? Démo ou réel est obligatoire pour le lot (aucune réponse
 * par défaut), et chaque trade coché doit avoir une entrée.
 */
export function peutValider(lignes: LigneApercuCapture[], compteLot: CompteTrade | null): boolean {
  const cochees = lignes.filter(l => l.coche)
  return compteLot !== null && cochees.length > 0 && cochees.every(l => l.entree !== null)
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
    lecture: { confiance: l.lu.confiance, corrige: ligneCorrigee(l) },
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
 * au premier trade qu'elle porte (un bloc n'a qu'un `tradeRef`).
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

// ── « Noter les trades » ─────────────────────────────────────────────────────

/** Les trades de la note qui n'ont pas encore de note A/B/C, dans l'ordre (ceux des captures d'abord). */
export function tradesANoter(note: Pick<AcademicNote, 'trades' | 'annotations'>): TradeSegment[] {
  const notes = new Set((note.annotations ?? []).map(a => a.tradeRef).filter(Boolean))
  const restants = (note.trades ?? []).filter(t => !notes.has(t.id))
  return [
    ...restants.filter(t => t.origine === 'captures'),
    ...restants.filter(t => t.origine !== 'captures'),
  ]
}

/** La capture d'un trade : le premier bloc image rattaché à ce trade. */
export function captureDuTrade(note: Pick<AcademicNote, 'messages'>, tradeId: string): string | null {
  return note.messages?.find(m => m.tradeRef === tradeId && TYPES_IMAGE.has(m.type))?.content ?? null
}

export const DELAI_RELECTURE_MS = 14 * 24 * 60 * 60 * 1000

/** La note avec le jugement posé sur un trade (re-jugement : même id, comme la vue de la note). */
export function noteAvecJugement(
  note: AcademicNote,
  tradeRef: string,
  jugement: { grade: AnnotationGrade; phrase: string; cause: AnnotationCause | null },
  id: string,
  maintenant: number
): AcademicNote {
  const existant = (note.annotations ?? []).find(a => a.tradeRef === tradeRef)
  const reste = (note.annotations ?? []).filter(a => a !== existant)
  const annotation: Annotation = existant
    ? { ...existant, grade: jugement.grade, phrase: jugement.phrase, causeCategory: jugement.cause ?? undefined }
    : {
        id,
        noteId: note.id,
        tradeRef,
        grade: jugement.grade,
        phrase: jugement.phrase,
        causeCategory: jugement.cause ?? undefined,
        createdAt: maintenant,
        reviewDueAt: maintenant + DELAI_RELECTURE_MS,
      }
  return { ...note, annotations: [...reste, annotation] }
}
