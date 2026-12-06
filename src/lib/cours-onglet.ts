// De quel cours vient une note : la partie qui lit l'onglet (voir cours.ts).
//
// Appelée par le stockage à la première capture d'une note, quel que soit le
// geste (saisie, capture intelligente, écoute de la vidéo, sélection) : c'est
// le seul point commun. Elle ne doit jamais bloquer ni faire échouer l'écriture
// de la note : page illisible, onglet fermé ou lecture trop lente = on rend ce
// que l'adresse seule permet, ou rien. Aucune permission nouvelle : `tabs`,
// `scripting` et l'accès aux pages sont déjà au manifeste.

import { coursDepuisIndices, lireIndicesCours, plateformeDuCours, type CoursNote, type IndicesPage } from './cours'

const DELAI_LECTURE_MS = 1500

function avecDelai<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise(resolve => {
    const minuterie = setTimeout(() => resolve(null), ms)
    p.then(v => { clearTimeout(minuterie); resolve(v) }, () => { clearTimeout(minuterie); resolve(null) })
  })
}

/** L'onglet qui montre cette adresse, l'actif d'abord */
async function ongletDe(url: string): Promise<chrome.tabs.Tab | null> {
  try {
    const actifs = await chrome.tabs.query({ active: true })
    const actif = actifs.find(t => t.url === url)
    if (actif) return actif
    const tous = await chrome.tabs.query({})
    return tous.find(t => t.url === url) ?? null
  } catch {
    return null
  }
}

/**
 * Le cours de la page `url` (l'adresse de la note), ou undefined.
 * `titreSecours` : le titre de l'onglet gardé par la note, si la page ne se lit plus.
 */
export async function detecterCours(url: string, titreSecours = ''): Promise<CoursNote | undefined> {
  if (!url || !plateformeDuCours(url)) return undefined
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
    return coursDepuisIndices({ url, titreDoc: titreSecours }) ?? undefined
  }
  const onglet = await ongletDe(url)
  let indices: IndicesPage | null = null
  if (onglet?.id !== undefined && chrome.scripting?.executeScript) {
    indices = await avecDelai(
      chrome.scripting.executeScript({ target: { tabId: onglet.id, frameIds: [0] }, func: lireIndicesCours })
        .then(r => (r?.[0]?.result as IndicesPage | undefined) ?? null),
      DELAI_LECTURE_MS,
    )
  }
  // La page a pu changer d'adresse entre-temps (navigation interne) : on
  // garde l'adresse de la note, et les indices seulement s'ils la décrivent.
  const lus = indices && indices.url === url ? indices : null
  const cours = coursDepuisIndices(lus ?? { url, titreDoc: onglet?.title || titreSecours })
  return cours ?? undefined
}

/** Lue DANS l'onglet : l'instant de la plus grande vidéo commencée, ou null.
 *  Sérialisée par executeScript, elle ne doit rien utiliser hors d'elle-même. */
export function lireInstantVideo(): number | null {
  let meilleur: number | null = null
  let surface = -1
  for (const v of Array.from(document.querySelectorAll('video'))) {
    const t = Number(v.currentTime)
    if (!Number.isFinite(t) || t <= 0) continue
    const r = v.getBoundingClientRect()
    const s = r.width * r.height
    if (s > surface) { surface = s; meilleur = Math.floor(t) }
  }
  return meilleur
}

const DELAI_INSTANT_MS = 800

/**
 * L'instant de la vidéo de la page `url` au moment d'un bloc (1.14.0) : le
 * Journal le garde par bloc (Message.positionSec). Jamais bloquant : onglet
 * fermé, page illisible ou lecture trop lente = undefined.
 */
export async function instantVideo(url: string): Promise<number | undefined> {
  if (!url || !plateformeDuCours(url) || typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return undefined
  const onglet = await ongletDe(url)
  if (onglet?.id === undefined) return undefined
  const t = await avecDelai(
    chrome.scripting.executeScript({ target: { tabId: onglet.id, frameIds: [0] }, func: lireInstantVideo })
      .then(r => (r?.[0]?.result as number | null | undefined) ?? null),
    DELAI_INSTANT_MS,
  )
  return typeof t === 'number' && t > 0 ? t : undefined
}
