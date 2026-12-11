// L'onglet que vise le Carnet (note de la page, captures, écoute...), selon
// son apparence (lib/apparence.ts, 1.13.9 ; reprend lib/fenetre-detachee de
// la 1.13.6, retirée avec le bouton « Détacher ») :
// - panneau latéral et compact (popup d'action) : l'onglet actif de la
//   fenêtre courante, exactement l'ancien appel ;
// - superposé : l'onglet hôte, celui qui porte le Carnet dans sa page, donné
//   par l'adresse de l'iframe (`?mode=superpose&onglet=<id>`) ;
// - fenêtre détachée (4e apparence, 11/12/2026) : « l'onglet actif de la
//   fenêtre courante » serait la fenêtre du Carnet elle-même. Le Carnet vise
//   donc l'onglet actif de la DERNIÈRE fenêtre normale du navigateur qui a eu
//   le focus, suivie tant que la fenêtre vit (`?mode=fenetre&fenetre=<id>`).
//   Limite assumée : Chrome ne laisse pas une extension garder sa fenêtre
//   au-dessus des autres.

import {
  CLE_FENETRE_DETACHEE, CLE_GEOMETRIE, geometrieValide, lireAdresse, lireFenetreSource, type Apparence,
} from './apparence'

const adresse: { mode: Apparence; onglet: number | null } =
  typeof location !== 'undefined' ? lireAdresse(location.search) : { mode: 'panneau', onglet: null }

/** Fenêtre détachée : la dernière fenêtre normale du navigateur (la page du membre). */
let fenetreNormale: number | null = typeof location !== 'undefined' ? lireFenetreSource(location.search) : null

/** L'apparence de cette page du Carnet. */
export function modePage(): Apparence {
  return adresse.mode
}

/** Vrai dans le Carnet superposé à la page (et seulement si l'onglet hôte est connu). */
export function estSuperpose(): boolean {
  return adresse.mode === 'superpose' && adresse.onglet !== null
}

/** Vrai dans la fenêtre détachée. */
export function estFenetre(): boolean {
  return adresse.mode === 'fenetre'
}

async function fenetreNormaleExiste(id: number): Promise<boolean> {
  try {
    const w = await chrome.windows.get(id)
    return w.type === 'normal'
  } catch {
    return false
  }
}

/** Fenêtre détachée : la fenêtre normale visée (la dernière qui a eu le focus). */
async function derniereFenetreNormale(): Promise<number | undefined> {
  if (fenetreNormale !== null && await fenetreNormaleExiste(fenetreNormale)) return fenetreNormale
  try {
    const w = await chrome.windows.getLastFocused({ windowTypes: ['normal'] })
    if (w?.id !== undefined && w.type === 'normal') { fenetreNormale = w.id; return w.id }
  } catch { /* aucune fenêtre normale */ }
  try {
    const toutes = await chrome.windows.getAll({ windowTypes: ['normal'] })
    const w = toutes.find(f => f.focused) ?? toutes[0]
    if (w?.id !== undefined) { fenetreNormale = w.id; return w.id }
  } catch { /* rien */ }
  return undefined
}

/** L'onglet visé par les fonctions du Carnet. */
export async function ongletCible(): Promise<chrome.tabs.Tab | undefined> {
  if (estSuperpose()) {
    try { return await chrome.tabs.get(adresse.onglet as number) } catch { return undefined }
  }
  if (estFenetre()) {
    const fenetre = await derniereFenetreNormale()
    if (fenetre === undefined) return undefined
    return (await chrome.tabs.query({ active: true, windowId: fenetre }))[0]
  }
  return (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
}

/**
 * La fenêtre visée : `undefined` (la fenêtre courante, comme avant), sauf
 * superposé (celle de l'onglet hôte) et fenêtre détachée (la dernière
 * fenêtre normale).
 */
export async function fenetreCible(): Promise<number | undefined> {
  if (estFenetre()) return derniereFenetreNormale()
  if (!estSuperpose()) return undefined
  try { return (await chrome.tabs.get(adresse.onglet as number)).windowId } catch { return undefined }
}

/** L'id de l'onglet visé, seulement quand il n'est pas l'onglet actif évident (superposé, fenêtre détachée). */
export async function idOngletCible(): Promise<number | undefined> {
  if (estFenetre()) return (await ongletCible())?.id
  return estSuperpose() ? (adresse.onglet as number) : undefined
}

/** Superposé : la croix de l'en-tête demande à la page hôte de retirer le Carnet. */
export async function fermerSuperpose(): Promise<void> {
  if (!estSuperpose()) return
  try {
    await chrome.tabs.sendMessage(adresse.onglet as number, { type: 'CARNET_SUPERPOSE', action: 'fermer' }, { frameId: 0 })
  } catch { /* page rechargée : le Carnet n'y est plus */ }
}

/** Superposé : masque ou remontre le Carnet dans la page, le temps d'une capture. */
async function voilerSuperpose(masquer: boolean): Promise<void> {
  try {
    await chrome.tabs.sendMessage(adresse.onglet as number, { type: 'CARNET_SUPERPOSE_VOILE', masquer })
  } catch { /* page rechargée : rien à masquer */ }
}

/**
 * captureVisibleTab de la fenêtre visée. Superposé : le Carnet se retire de la
 * page le temps de la capture, pour ne pas se photographier lui-même. Fenêtre
 * détachée : la fenêtre du navigateur, pas celle du Carnet.
 */
export async function capturerFenetreCible(options: chrome.tabs.CaptureVisibleTabOptions): Promise<string> {
  if (estFenetre()) {
    const fenetre = await fenetreCible()
    return fenetre === undefined
      ? chrome.tabs.captureVisibleTab(options)
      : chrome.tabs.captureVisibleTab(fenetre, options)
  }
  if (!estSuperpose()) return chrome.tabs.captureVisibleTab(options)
  const fenetre = await fenetreCible()
  await voilerSuperpose(true)
  try {
    return fenetre === undefined
      ? await chrome.tabs.captureVisibleTab(options)
      : await chrome.tabs.captureVisibleTab(fenetre, options)
  } finally {
    void voilerSuperpose(false)
  }
}

/**
 * Fenêtre détachée : suit la fenêtre normale qui prend le focus, et prévient
 * `rappel` (relire la page). Ailleurs : ne fait rien.
 */
export function suivreFenetreNormale(rappel: () => void): () => void {
  if (!estFenetre() || !chrome.windows?.onFocusChanged) return () => {}
  const surFocus = (id: number) => {
    if (id === chrome.windows.WINDOW_ID_NONE) return
    chrome.windows.get(id).then(w => {
      if (w.type !== 'normal' || w.id === undefined) return
      if (fenetreNormale !== w.id) { fenetreNormale = w.id; rappel() }
    }).catch(() => {})
  }
  chrome.windows.onFocusChanged.addListener(surFocus)
  return () => chrome.windows.onFocusChanged.removeListener(surFocus)
}

/**
 * Fenêtre détachée : garde sa taille et sa position à chaque changement
 * (chrome.windows.onBoundsChanged), pour la prochaine ouverture, et redit son
 * id au service worker (chrome.storage.session). Ailleurs : ne fait rien.
 */
export function garderGeometrie(): () => void {
  if (!estFenetre() || !chrome.windows?.getCurrent) return () => {}
  let propre: number | null = null
  let minuterie: ReturnType<typeof setTimeout> | null = null
  const enregistrer = (w: chrome.windows.Window) => {
    const g = geometrieValide(w)
    if (!g) return
    if (minuterie) clearTimeout(minuterie)
    minuterie = setTimeout(() => { chrome.storage.local.set({ [CLE_GEOMETRIE]: g }).catch(() => {}) }, 250)
  }
  const surBornes = (w: chrome.windows.Window) => { if (propre !== null && w.id === propre) enregistrer(w) }
  // Repli : un redimensionnement se voit aussi dans la page
  const surResize = () => { chrome.windows.getCurrent().then(enregistrer).catch(() => {}) }
  chrome.windows.getCurrent().then(w => {
    propre = w.id ?? null
    if (propre !== null) chrome.storage.session.set({ [CLE_FENETRE_DETACHEE]: propre }).catch(() => {})
  }).catch(() => {})
  chrome.windows.onBoundsChanged?.addListener(surBornes)
  window.addEventListener('resize', surResize)
  return () => {
    chrome.windows.onBoundsChanged?.removeListener(surBornes)
    window.removeEventListener('resize', surResize)
    if (minuterie) clearTimeout(minuterie)
  }
}
