// « Comment capturer mes UT » (04/12/2026, choix de Brice : « je préfère le C,
// puis le B, mais on peut proposer les 3 en fonction d'un paramètre »). Pur,
// sans chrome : testé par tests/captures-ut-modes.test.ts (node --test).
//
// - A : pendant 2 minutes, chaque UT que le membre affiche lui-même est
//   capturée une fois (captures-ut.ts, use-captures-ut.ts) ;
// - B : la disposition TradingView montre plusieurs graphiques : une seule
//   capture, chaque cadre étiqueté par son UT ;
// - C (par défaut) : le Carnet passe le graphique actif sur chaque UT de la
//   liste choisie, capture et étiquette, puis remet l'UT de départ. Il ne
//   touche à rien d'autre : ni symbole, ni dessins, ni ordre.

import { normaliserUniteTemps } from './capture-graphique.ts'
import { nomUT } from './captures-ut.ts'

export type ModeCapturesUT = 'A' | 'B' | 'C'
/** Dans l'ordre des réglages : C (préféré de Brice), puis B, puis A. */
export const MODES_CAPTURES_UT: ModeCapturesUT[] = ['C', 'B', 'A']
/** chrome.storage.local : le mode choisi. */
export const CLE_MODE_UT = 'carnet-captures-ut-mode'
/** chrome.storage.local : la liste d'UT du mode C (formes normalisées). */
export const CLE_LISTE_UT = 'carnet-captures-ut-liste'
/** La liste proposée par défaut : D1, H4, H1, M15. */
export const LISTE_UT_DEFAUT = ['D', '4h', '1h', '15m']
/** Au plus 8 UT dans une séquence : au-delà, le membre attendrait trop. */
export const LISTE_UT_MAX = 8

/** Mode C : délai maximum pour qu'une UT s'affiche, puis attente du rendu une fois affichée. */
export const DELAI_MAX_UT_MS = 10_000
export const RENDU_UT_MS = 1_500

/** Ce qui est stocké, relu prudemment : rien de lisible, C (choix de Brice). */
export function lireModeUT(v: unknown): ModeCapturesUT {
  return MODES_CAPTURES_UT.includes(v as ModeCapturesUT) ? (v as ModeCapturesUT) : 'C'
}

function dedoublonner(liste: string[]): string[] {
  return liste.filter((x, i) => liste.indexOf(x) === i)
}

/** La liste stockée, relue prudemment : formes reconnues, sans doublon ; vide ou illisible, la liste par défaut. */
export function lireListeUT(v: unknown): string[] {
  if (!Array.isArray(v)) return [...LISTE_UT_DEFAUT]
  const liste = dedoublonner(v.filter((x): x is string => typeof x === 'string' && !!nomUT(x)))
  return liste.length ? liste.slice(0, LISTE_UT_MAX) : [...LISTE_UT_DEFAUT]
}

/**
 * Une UT écrite par le membre, sous sa forme normalisée. Accepte le nom des
 * traders (« H4 », « M15 », « D1 », « W1 », « MN1 », « S30 », casse libre) et
 * les formes de TradingView (« 240 », « 15 », « 1D », « 1W », « 1M » pour un
 * mois, « 4h », « 15m »). null si rien n'est reconnu.
 */
export function analyserUT(brut: string | null | undefined): string | null {
  const s = (brut ?? '').trim()
  if (!s) return null
  const m = /^(MN|S|M|H|D|W)\s*(\d+)$/i.exec(s)
  if (m) {
    const n = Number(m[2])
    if (!Number.isFinite(n) || n <= 0) return null
    switch (m[1].toUpperCase()) {
      case 'S': return normaliserUniteTemps(`${n}S`)
      case 'M': return normaliserUniteTemps(String(n))
      case 'H': return normaliserUniteTemps(String(n * 60))
      case 'D': return normaliserUniteTemps(`${n}D`)
      case 'W': return normaliserUniteTemps(`${n}W`)
      case 'MN': return normaliserUniteTemps(`${n}M`)
    }
  }
  const norme = normaliserUniteTemps(s)
  return norme && nomUT(norme) ? norme : null
}

/** La liste tapée par le membre (« D1, H4, H1, M15 ») : reconnues, sans doublon, et celles qui ne le sont pas. */
export function analyserListeUT(texte: string): { liste: string[]; refusees: string[] } {
  const morceaux = texte.split(/[\s,;|/]+/).map(x => x.trim()).filter(Boolean)
  const liste: string[] = []
  const refusees: string[] = []
  for (const m of morceaux) {
    const norme = analyserUT(m)
    if (!norme) refusees.push(m)
    else if (!liste.includes(norme)) liste.push(norme)
  }
  return { liste: liste.slice(0, LISTE_UT_MAX), refusees }
}

/** La liste montrée au membre : « D1, H4, H1, M15 ». */
export function texteListeUT(liste: string[]): string {
  return liste.map(n => nomUT(n) ?? n).join(', ')
}

/**
 * La valeur que TradingView donne à une UT dans son menu d'intervalles
 * (`data-value` : « 240 », « 15 », « 1D », « 1W », « 1M », « 30S »), vérifiée
 * sur fr.tradingview.com/chart sans compte le 04/12/2026. null si la forme
 * n'est pas reconnue.
 */
export function valeurTradingView(norme: string | null | undefined): string | null {
  const m = /^(\d*)([smhDWM])$/.exec(norme ?? '')
  if (!m) return null
  const n = m[1] ? Number(m[1]) : 1
  if (!Number.isFinite(n) || n <= 0) return null
  switch (m[2]) {
    case 's': return `${n}S`
    case 'm': return String(n)
    case 'h': return String(n * 60)
    case 'D': return `${n}D`
    case 'W': return `${n}W`
    case 'M': return `${n}M`
    default: return null
  }
}

// ── Mode C : la séquence ────────────────────────────────────────────────────

export type RaisonSaut = 'changement' | 'capture'

export interface ResultatSequenceC {
  /** Les UT capturées, dans l'ordre (formes normalisées). */
  prises: string[]
  /** Déjà dans la capture du lancement du trade : comptée, pas recapturée. */
  lancement: string | null
  /** Les UT sautées et pourquoi : le graphique n'a pas pris l'UT, ou la capture a échoué. */
  sautees: { norme: string; raison: RaisonSaut }[]
  /** « Arrêter » touché pendant la séquence. */
  arretee: boolean
  /** Le retour à l'UT de départ : inutile (jamais quittée), fait, ou raté. */
  retour: 'inutile' | 'fait' | 'echec'
}

export interface OutilsSequenceC {
  /** Passe le graphique sur cette UT et attend son rendu. true si elle est affichée. */
  changer: (norme: string) => Promise<boolean>
  /** Capture l'UT affichée et la range dans la note. true si l'image est rangée. */
  capturer: (norme: string) => Promise<boolean>
  /** « Arrêter » touché ? Lu avant chaque UT. */
  arretee: () => boolean
  /** Pour l'indicateur : l'UT en cours, son rang (à partir de 1), le total. */
  surEtape?: (norme: string, rang: number, total: number) => void
}

/**
 * Le mode C : chaque UT de la liste, dans l'ordre. Une UT déjà affichée se
 * capture sans changement ; une UT que le graphique ne prend pas, ou dont la
 * capture échoue, est sautée (et dite). « Arrêter » coupe la suite. Dans tous
 * les cas, si le graphique a quitté l'UT de départ, il y revient : c'est la
 * dernière chose faite, même après un échec ou un arrêt.
 * `dejaPrise` : l'UT de la capture du lancement du trade, pas recapturée.
 */
export async function executerSequenceC(
  liste: string[], depart: string, outils: OutilsSequenceC, dejaPrise: string | null = null,
): Promise<ResultatSequenceC> {
  const etapes = dedoublonner(liste)
  const r: ResultatSequenceC = { prises: [], lancement: null, sautees: [], arretee: false, retour: 'inutile' }
  // L'UT affichée, si on la connaît (null après un changement raté : on ne sait plus).
  let affichee: string | null = depart
  let quittee = false
  try {
    for (let i = 0; i < etapes.length; i++) {
      const norme = etapes[i]
      if (outils.arretee()) { r.arretee = true; break }
      if (dejaPrise && norme === dejaPrise) { r.lancement = norme; continue }
      outils.surEtape?.(norme, i + 1, etapes.length)
      if (affichee !== norme) {
        quittee = true
        let ok = false
        try { ok = await outils.changer(norme) } catch { ok = false }
        if (!ok) { affichee = null; r.sautees.push({ norme, raison: 'changement' }); continue }
        affichee = norme
      }
      let pris = false
      try { pris = await outils.capturer(norme) } catch { pris = false }
      if (pris) r.prises.push(norme)
      else r.sautees.push({ norme, raison: 'capture' })
    }
  } finally {
    if (quittee && affichee === depart) {
      r.retour = 'fait' // la liste finissait sur l'UT de départ
    } else if (quittee) {
      let ok = false
      try { ok = await outils.changer(depart) } catch { ok = false }
      r.retour = ok ? 'fait' : 'echec'
    }
  }
  return r
}

/** Le bilan en une ligne : « H4 (lancement), H1, M15 ». */
export function resumeSequenceC(r: ResultatSequenceC, motLancement = 'lancement'): string {
  const prises = r.prises.map(n => nomUT(n) ?? n)
  return [...(r.lancement ? [`${nomUT(r.lancement) ?? r.lancement} (${motLancement})`] : []), ...prises].join(', ')
}

/** Les UT sautées, pour la note : « M15, M5 ». Vide s'il n'y en a pas. */
export function sauteesSequenceC(r: ResultatSequenceC): string {
  return r.sautees.map(s => nomUT(s.norme) ?? s.norme).join(', ')
}

// ── Mode B : la disposition à plusieurs graphiques ──────────────────────────

/** Un cadre lu dans la page : sa place à l'écran (px CSS) et le texte d'intervalle de sa légende. */
export interface CadreLu {
  x: number
  y: number
  largeur: number
  hauteur: number
  intervalle: string | null
}

export interface CadreEtiquete extends CadreLu {
  uniteTemps: string | null
  /** « H4 », ou « ? » si l'intervalle n'est pas lisible. */
  nom: string
}

/**
 * Les cadres de la disposition, dans l'ordre de lecture (de haut en bas, puis
 * de gauche à droite ; deux cadres dont le haut diffère de moins de 8 px sont
 * sur la même ligne). Les cadres vides (0 px) sont écartés.
 */
export function cadresDisposition(cadres: CadreLu[]): CadreEtiquete[] {
  return cadres
    .filter(c => c.largeur > 0 && c.hauteur > 0)
    .sort((a, b) => (Math.abs(a.y - b.y) < 8 ? a.x - b.x : a.y - b.y))
    .map(c => {
      const uniteTemps = normaliserUniteTemps(c.intervalle)
      return { ...c, uniteTemps, nom: nomUT(uniteTemps) ?? '?' }
    })
}

/** Les étiquettes à poser sur l'image : en haut à gauche de chaque cadre, à l'échelle de l'image. */
export function etiquettesDisposition(cadres: CadreEtiquete[], largeurPage: number, largeurImage: number): { x: number; y: number; texte: string }[] {
  const echelle = largeurPage > 0 && largeurImage > 0 ? largeurImage / largeurPage : 1
  return cadres.map(c => ({ x: Math.round((c.x + 6) * echelle), y: Math.round((c.y + 6) * echelle), texte: c.nom }))
}

/** La légende sous l'image : « UT H4 | H1 | M15, NQ1!, 09:40 ». */
export function legendeDisposition(prefixe: string, cadres: CadreEtiquete[], symbole: string, heure: string): string {
  return [`${prefixe} ${cadres.map(c => c.nom).join(' | ')}`.trim(), symbole, heure].filter(Boolean).join(', ')
}
