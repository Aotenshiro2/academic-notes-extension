// « Capturer mes UT » (1.13.7, #294646, option A choisie par Brice). Pur, sans
// chrome : testé par tests/captures-ut.test.ts (node --test). Le câblage
// (content script qui suit l'intervalle, captureVisibleTab, note) vit dans
// captures-ut-chrome.ts et use-captures-ut.ts.
//
// Pendant 2 minutes, chaque unité de temps que le membre affiche lui-même sur
// TradingView est capturée une fois. Le Carnet ne touche jamais au graphique :
// il lit ce que la page affiche, rien de plus (promesse faite au Store).

/** La fenêtre de capture : 2 minutes à partir du geste. */
export const DUREE_CAPTURES_UT_MS = 2 * 60_000

/**
 * Une UT ne se capture que si elle reste affichée ce temps-là : TradingView
 * redessine le graphique après un changement d'intervalle, et un membre qui
 * passe vite de H4 à M15 par H1 ne veut pas d'une image à moitié dessinée.
 */
export const STABILITE_UT_MS = 700

/** Ce qu'on lit du graphique à un instant : son symbole et son unité de temps normalisée. */
export interface LectureUT {
  symbole: string
  /** Forme normalisée de capture-graphique ('5m', '1h', 'D'...), null si illisible. */
  uniteTemps: string | null
}

export interface PriseUT {
  cle: string
  symbole: string
  uniteTemps: string
  /** Le nom montré au membre : « H4 », « M15 », « D1 ». */
  nom: string
  /** Déjà prise par la capture automatique du lancement du trade : comptée, pas recapturée. */
  lancement?: boolean
}

export interface SessionUT {
  debut: number
  fin: number
  /** « Arrêter » touché : plus rien n'est capturé. */
  arretee: boolean
  /** Les UT capturées, dans l'ordre. */
  prises: PriseUT[]
  /** Les UT dont la capture est partie et pas encore rangée. */
  enCours: string[]
  /** La dernière UT lue et depuis quand elle est affichée. */
  derniere: { cle: string; depuis: number } | null
}

export function nouvelleSession(maintenant: number, dureeMs: number = DUREE_CAPTURES_UT_MS): SessionUT {
  return { debut: maintenant, fin: maintenant + dureeMs, arretee: false, prises: [], enCours: [], derniere: null }
}

/** La fenêtre est-elle encore ouverte ? Close après 2 minutes ou après « Arrêter ». */
export function sessionOuverte(s: SessionUT | null | undefined, maintenant: number): boolean {
  return !!s && !s.arretee && maintenant < s.fin
}

export function arreterSession(s: SessionUT): SessionUT {
  return { ...s, arretee: true }
}

/** La clé d'une UT : symbole et unité de temps. null si l'unité n'est pas lisible : on ne capture pas sans savoir laquelle. */
export function cleUT(l: LectureUT | null | undefined): string | null {
  if (!l || !l.symbole || !l.uniteTemps) return null
  return `${l.symbole}|${l.uniteTemps}`
}

/** L'UT lue a-t-elle changé depuis la dernière lecture ? */
export function changementUT(s: SessionUT, l: LectureUT | null | undefined): boolean {
  return (s.derniere?.cle ?? null) !== cleUT(l)
}

/** Retient la lecture : une UT nouvelle repart de zéro pour sa stabilité, la même garde son instant. */
export function noterLecture(s: SessionUT, l: LectureUT | null | undefined, maintenant: number): SessionUT {
  if (!changementUT(s, l)) return s
  const cle = cleUT(l)
  return { ...s, derniere: cle ? { cle, depuis: maintenant } : null }
}

export type DecisionUT = 'capturer' | 'attendre' | 'deja-prise' | 'fermee' | 'illisible'

/**
 * Faut-il capturer ce que la page affiche maintenant ?
 * - fenêtre close (2 minutes passées, ou « Arrêter ») : non ;
 * - unité illisible : non ;
 * - UT déjà prise, ou dont la capture est en cours : non, une seule fois ;
 * - affichée depuis moins de STABILITE_UT_MS : attendre ;
 * - sinon : capturer.
 */
export function deciderUT(s: SessionUT, l: LectureUT | null | undefined, maintenant: number): DecisionUT {
  if (!sessionOuverte(s, maintenant)) return 'fermee'
  const cle = cleUT(l)
  if (!cle) return 'illisible'
  if (s.prises.some(p => p.cle === cle) || s.enCours.includes(cle)) return 'deja-prise'
  if (!s.derniere || s.derniere.cle !== cle || maintenant - s.derniere.depuis < STABILITE_UT_MS) return 'attendre'
  return 'capturer'
}

/** La capture part : l'UT est réservée, une seconde lecture ne la relance pas. */
export function reserverUT(s: SessionUT, cle: string): SessionUT {
  return s.enCours.includes(cle) ? s : { ...s, enCours: [...s.enCours, cle] }
}

/** La capture est rangée dans la note : l'UT est prise pour de bon. */
export function confirmerUT(s: SessionUT, l: LectureUT): SessionUT {
  const cle = cleUT(l)
  if (!cle || !l.uniteTemps) return s
  const enCours = s.enCours.filter(c => c !== cle)
  if (s.prises.some(p => p.cle === cle)) return { ...s, enCours }
  return { ...s, enCours, prises: [...s.prises, { cle, symbole: l.symbole, uniteTemps: l.uniteTemps, nom: nomUT(l.uniteTemps) ?? l.uniteTemps }] }
}

/** La capture a échoué (onglet changé, UT changée pendant la prise) : l'UT redevient libre. */
export function libererUT(s: SessionUT, cle: string): SessionUT {
  return { ...s, enCours: s.enCours.filter(c => c !== cle) }
}

/**
 * Le nom d'une UT tel que les traders l'écrivent : '4h' -> « H4 », '15m' ->
 * « M15 », '30s' -> « S30 », 'D' -> « D1 », '2D' -> « D2 », 'W' -> « W1 »,
 * 'M' -> « MN1 », '3M' -> « MN3 ». null si la forme n'est pas reconnue.
 */
export function nomUT(norme: string | null | undefined): string | null {
  if (!norme) return null
  const m = /^(\d*)([smhDWM])$/.exec(norme)
  if (!m) return null
  const n = m[1] ? Number(m[1]) : 1
  if (!Number.isFinite(n) || n <= 0) return null
  switch (m[2]) {
    case 's': return `S${n}`
    case 'm': return `M${n}`
    case 'h': return `H${n}`
    case 'D': return `D${n}`
    case 'W': return `W${n}`
    case 'M': return `MN${n}`
    default: return null
  }
}

/**
 * Captures parties de la proposition au lancement d'un trade : l'UT affichée
 * à ce moment est déjà dans la capture du lancement. Elle compte comme prise
 * (pas de seconde image), et l'indicateur la nomme « H4 (lancement) ».
 */
export function marquerPriseAuLancement(s: SessionUT, l: LectureUT | null | undefined): SessionUT {
  const cle = cleUT(l)
  if (!cle || !l?.uniteTemps || s.prises.some(p => p.cle === cle)) return s
  return { ...s, prises: [...s.prises, { cle, symbole: l.symbole, uniteTemps: l.uniteTemps, nom: nomUT(l.uniteTemps) ?? l.uniteTemps, lancement: true }] }
}

/** Ce que dit l'indicateur : « H4 (lancement), H1 » (les UT prises, dans l'ordre). */
export function resumeUT(s: SessionUT | null | undefined, motLancement = 'lancement'): string {
  return (s?.prises ?? []).map(p => (p.lancement ? `${p.nom} (${motLancement})` : p.nom)).join(', ')
}

/** Le texte sous l'image : « UT H4, NQ1!, 09:40 ». */
export function legendeUT(prefixe: string, nom: string, symbole: string, heure: string): string {
  return [`${prefixe} ${nom}`.trim(), symbole, heure].filter(Boolean).join(', ')
}
