// 1.13.9, retouche : changer d'apparence depuis le menu de l'en-tête du Carnet
// (components/MenuApparence.tsx). Retour de Brice sur la 1.13.9 : le choix
// doit être visible et agir tout de suite, sans passer par les réglages.
//
// Le chemin vient de lib/apparence.ts (cheminBascule, testé) :
// 1. ouvrir la nouvelle apparence PENDANT le geste (sidePanel.open et
//    action.openPopup ne marchent que dans le clic : aucune attente avant) ;
// 2. enregistrer le choix (même clé que le réglage, qui suit) ;
// 3. une fois la nouvelle ouverte, retirer l'ancienne (window.close du
//    panneau ou du popup, ou la page hôte retire le superposé).
// Si l'ouverture échoue, le choix reste enregistré et l'appelant dit
// « clique sur l'icône du Carnet » : rien ne se ferme.

import { CLE_APPARENCE, adressePage, cheminBascule, type Apparence, type CheminBascule } from './apparence'
import { modePage, ongletCible, fermerSuperpose } from './onglet-cible'

/** La fenêtre et l'onglet visés, lus à l'ouverture du menu pour ne rien attendre pendant le clic. */
export interface ContexteBascule {
  windowId?: number
  tabId?: number
}

export async function preparerBascule(): Promise<ContexteBascule> {
  const onglet = await ongletCible().catch(() => undefined)
  let windowId = onglet?.windowId
  if (windowId === undefined) {
    try { windowId = (await chrome.windows.getCurrent()).id } catch { /* rien */ }
  }
  return { windowId, tabId: onglet?.id }
}

export type ResultatBascule = 'fait' | 'rien' | 'repli'

type ApiOuverture = {
  openPopup?: (o?: { windowId?: number }) => Promise<void>
}

/** Ouvre le Carnet dans la nouvelle apparence. Appel synchrone : le geste est encore là. */
function ouvrir(cible: CheminBascule['ouvrir'], ctx: ContexteBascule): Promise<unknown> {
  if (cible === 'panneau') {
    if (typeof chrome.sidePanel?.open !== 'function') return Promise.reject(new Error('sidePanel.open absent'))
    if (ctx.windowId !== undefined) return chrome.sidePanel.open({ windowId: ctx.windowId })
    if (ctx.tabId !== undefined) return chrome.sidePanel.open({ tabId: ctx.tabId })
    return Promise.reject(new Error('fenêtre inconnue'))
  }
  if (cible === 'popup') {
    const action = chrome.action as unknown as ApiOuverture
    if (typeof action.openPopup !== 'function') return Promise.reject(new Error('action.openPopup absent'))
    // Le popup doit être posé avant d'être ouvert : les deux appels partent
    // dans l'ordre, sans attente entre eux (le service worker le reposera
    // aussi en voyant le choix enregistré).
    void chrome.action.setPopup({ popup: adressePage('compact') }).catch(() => { /* reposé par le service worker */ })
    return action.openPopup.call(chrome.action, ctx.windowId !== undefined ? { windowId: ctx.windowId } : undefined)
  }
  if (cible === 'fenetre') {
    // Fenêtre détachée (11/12/2026) : le service worker l'ouvre, ou ramène
    // celle qui est déjà ouverte, et garde son id
    return chrome.runtime.sendMessage({ type: 'CARNET_APPARENCE_FENETRE', payload: { windowId: ctx.windowId } })
      .then((r: { ok?: boolean } | undefined) => { if (!r?.ok) throw new Error('fenêtre détachée non ouverte') })
  }
  // Superposé : le service worker connaît l'adresse et les textes, il pose le Carnet dans l'onglet
  return chrome.runtime.sendMessage({ type: 'CARNET_APPARENCE_SUPERPOSER', tabId: ctx.tabId })
    .then((r: { ok?: boolean } | undefined) => { if (!r?.ok) throw new Error('page sans superposé') })
}

/** Retire l'ancienne apparence, une fois la nouvelle ouverte. */
async function fermer(quoi: CheminBascule['fermer']): Promise<void> {
  if (quoi === 'superpose') { await fermerSuperpose(); return }
  window.close()
}

/**
 * Bascule vers `vers`, depuis l'apparence de cette page. À appeler DANS le
 * gestionnaire du clic, sans attente avant.
 */
export async function basculerApparence(vers: Apparence, ctx: ContexteBascule): Promise<ResultatBascule> {
  const chemin = cheminBascule(modePage(), vers)
  let ouverture: Promise<unknown>
  try {
    ouverture = chemin ? ouvrir(chemin.ouvrir, ctx) : Promise.resolve()
  } catch (error) {
    ouverture = Promise.reject(error)
  }
  const enregistre = chrome.storage.local.set({ [CLE_APPARENCE]: vers })
    .catch(error => console.warn('[Apparence] Choix non enregistré :', error))
  if (!chemin) { await enregistre; return 'rien' }
  try {
    // Une ouverture sans réponse (navigateur qui ne l'offre pas) devient un repli
    await Promise.race([ouverture, new Promise((_, rejeter) => setTimeout(() => rejeter(new Error('sans réponse')), 4000))])
  } catch (error) {
    console.warn('[Apparence] Nouvelle apparence non ouverte, repli sur l’icône :', error)
    await enregistre
    return 'repli'
  }
  await enregistre
  await fermer(chemin.fermer)
  return 'fait'
}
