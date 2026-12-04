// L'onglet que vise le Carnet (note de la page, captures, écoute...), selon
// son apparence (lib/apparence.ts, 1.13.9 ; reprend lib/fenetre-detachee de
// la 1.13.6, retirée avec le bouton « Détacher ») :
// - panneau latéral et compact (popup d'action) : l'onglet actif de la
//   fenêtre courante, exactement l'ancien appel ;
// - superposé : l'onglet hôte, celui qui porte le Carnet dans sa page, donné
//   par l'adresse de l'iframe (`?mode=superpose&onglet=<id>`).

import { lireAdresse, type Apparence } from './apparence'

const adresse: { mode: Apparence; onglet: number | null } =
  typeof location !== 'undefined' ? lireAdresse(location.search) : { mode: 'panneau', onglet: null }

/** L'apparence de cette page du Carnet. */
export function modePage(): Apparence {
  return adresse.mode
}

/** Vrai dans le Carnet superposé à la page (et seulement si l'onglet hôte est connu). */
export function estSuperpose(): boolean {
  return adresse.mode === 'superpose' && adresse.onglet !== null
}

/** L'onglet visé par les fonctions du Carnet. */
export async function ongletCible(): Promise<chrome.tabs.Tab | undefined> {
  if (estSuperpose()) {
    try { return await chrome.tabs.get(adresse.onglet as number) } catch { return undefined }
  }
  return (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
}

/** La fenêtre visée : `undefined` (la fenêtre courante, comme avant), sauf superposé : celle de l'onglet hôte. */
export async function fenetreCible(): Promise<number | undefined> {
  if (!estSuperpose()) return undefined
  try { return (await chrome.tabs.get(adresse.onglet as number)).windowId } catch { return undefined }
}

/** L'id de l'onglet visé, seulement quand il n'est pas l'onglet actif évident (superposé). */
export async function idOngletCible(): Promise<number | undefined> {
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
 * page le temps de la capture, pour ne pas se photographier lui-même.
 */
export async function capturerFenetreCible(options: chrome.tabs.CaptureVisibleTabOptions): Promise<string> {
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
