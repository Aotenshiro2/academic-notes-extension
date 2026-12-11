import type { ExtensionMessage, CaptureResult } from '@/types/academic'
import { findStrategy } from '@/lib/smart-capture/registry'
import { releverTradesDeLaPage } from '@/lib/smart-capture/trades-page'
import { storage, runFullBackup } from '@/lib/storage'
import { installerCaptureErreurs } from '@/lib/diagnostic-traces'
import { CLE_DEMANDE_PANNEAU, type DemandePanneau } from '@/lib/demandes-panneau'
import {
  CLE_APPARENCE, LARGEUR_SUPERPOSE, adressePage, lireApparence, peutSuperposer, popupPourApparence, type Apparence,
  CLE_FENETRE_DETACHEE, CLE_GEOMETRIE, GEOMETRIE_DEFAUT, geometrieValide,
} from '@/lib/apparence'
import { PORT_PANNEAU } from '@/lib/presence-panneau'
import {
  CLE_BULLE, CLE_BULLE_ONGLETS, hoteDansListe, lireReglagesBulle, marquerOnglet,
  ongletDejaPropose, reglagesBulleDefaut, retirerSite, ajouterSite, type TextesBulle,
} from '@/lib/bulle-carnet'
import {
  CLE_BULLE_ECOUTE, CLE_BULLE_ECOUTE_VUES, decisionEcoute, lireReglagesEcoute, marquerVideo, retirerSiteEcoute,
} from '@/lib/bulle-ecoute'
import { CLE_LANGUE, langueDepuisStockage, tPour, type Langue } from '@/lib/i18n'
import { ecouterLiensDeConnexion } from '@/lib/connexion-lien-extension'
import { lirePositionsTradingView, type LecturePositions } from '@/lib/coupe-circuit/tradingview-positions'
import { lirePositionsInternesTradingView, voileTradingView } from '@/lib/coupe-circuit/tradingview-interne'

// 1.8.14 : les erreurs du service worker rejoignent l'anneau du diagnostic
// (message nettoyé, fichier, ligne ; rien ne part sans le geste du membre).
installerCaptureErreurs('serviceWorker')

// 1.10.1 : le lien de connexion de l'email, passé par la page de retour du
// journal (externally_connectable), connecte le Carnet. Au premier niveau :
// Chrome réveille le service worker pour ce message.
ecouterLiensDeConnexion()

// Fallback pour les navigateurs Chromium sans sidePanel (Opera, etc.)
async function openSidePanel(tabId: number): Promise<void> {
  if (chrome.sidePanel) {
    await chrome.sidePanel.open({ tabId })
  } else {
    chrome.windows.create({
      url: chrome.runtime.getURL('src/sidepanel/index.html'),
      type: 'popup',
      width: 420,
      height: 700,
    })
  }
}

// ── 1.13.9 : l'apparence du Carnet (lib/apparence.ts) ───────────────────────
// Panneau latéral, compact (popup d'action) ou superposé à droite de la page.
// Ce que fait l'icône est posé dans le navigateur, relu à CHAQUE réveil :
// - panneau : sidePanel.setPanelBehavior({ openPanelOnActionClick: true }),
//   le navigateur ouvre le panneau lui-même (sans sidePanel, comme Opera :
//   action.onClicked ouvre la fenêtre de repli) ;
// - compact : action.setPopup vers la page compacte (onClicked ne part plus) ;
// - superposé : ni l'un ni l'autre, action.onClicked pose ou retire le Carnet
//   dans la page ;
// - fenêtre détachée (11/12/2026) : ni l'un ni l'autre, action.onClicked
//   ouvre la fenêtre, ou ramène au premier plan celle qui est ouverte.
// L'apparence est gardée en mémoire pour décider pendant le geste, sans
// attente (sidePanel.open et action.openPopup n'acceptent que le geste).
let apparence: Apparence = 'panneau'
let apparenceLue = false

// 1.13.9, retouche (#294768) : un nouveau clic sur l'icône referme le Carnet.
// Superposé : déjà le cas (action `basculer`). Panneau latéral : chaque
// panneau ouvert se déclare par un port (lib/presence-panneau.ts). Tant qu'un
// panneau est ouvert, openPanelOnActionClick passe à false : le clic arrive à
// action.onClicked, qui referme le panneau de la fenêtre (sidePanel.close si
// le navigateur l'a, sinon le message `fermer` au panneau), ou ouvre celui
// d'une autre fenêtre (sidePanel.open, appelé sans attente dans le geste).
// Aucun panneau ouvert : le navigateur ouvre le panneau lui-même, comme avant.
const panneauxOuverts = new Map<number, chrome.runtime.Port>()

function poserComportementPanneau(): void {
  const sp = chrome.sidePanel as unknown as { setPanelBehavior?: (o: { openPanelOnActionClick: boolean }) => Promise<void> } | undefined
  if (typeof sp?.setPanelBehavior === 'function') {
    sp.setPanelBehavior({ openPanelOnActionClick: apparence === 'panneau' && panneauxOuverts.size === 0 })
      .catch(() => { /* navigateur sans ce réglage */ })
  }
}

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== PORT_PANNEAU) return
  port.onMessage.addListener((m: { type?: string; windowId?: number }) => {
    if (m?.type === 'panneau-ouvert' && typeof m.windowId === 'number') {
      panneauxOuverts.set(m.windowId, port)
      poserComportementPanneau()
    }
  })
  port.onDisconnect.addListener(() => {
    for (const [w, p] of panneauxOuverts) if (p === port) panneauxOuverts.delete(w)
    poserComportementPanneau()
  })
})

/** Referme le panneau latéral de la fenêtre : sidePanel.close (Chrome 141+), sinon le panneau se ferme lui-même. */
function fermerPanneau(windowId: number): void {
  const port = panneauxOuverts.get(windowId)
  const parMessage = () => { try { port?.postMessage({ type: 'fermer' }) } catch { /* déjà fermé */ } }
  const sp = chrome.sidePanel as unknown as { close?: (o: { windowId: number }) => Promise<void> } | undefined
  if (typeof sp?.close === 'function') {
    sp.close({ windowId }).catch(parMessage)
  } else {
    parMessage()
  }
}

function appliquerApparence(a: Apparence): void {
  apparence = a
  apparenceLue = true
  chrome.action.setPopup({ popup: popupPourApparence(a) })
    .catch(error => console.warn('[SW] Popup d’action non posé :', error))
  poserComportementPanneau()
}

const apparencePrete: Promise<void> = chrome.storage.local.get(CLE_APPARENCE)
  .then(lu => appliquerApparence(lireApparence(lu[CLE_APPARENCE])))
  .catch(() => appliquerApparence('panneau'))
chrome.storage.onChanged.addListener((changes, zone) => {
  if (zone === 'local' && CLE_APPARENCE in changes) appliquerApparence(lireApparence(changes[CLE_APPARENCE].newValue))
})

/**
 * Un message au content script de l'onglet (cadre du haut). Absent (page
 * ouverte avant l'installation ou la mise à jour) : on le pose, puis on redemande.
 */
async function messageALaPage<T>(tabId: number, message: unknown): Promise<T> {
  try {
    return await chrome.tabs.sendMessage(tabId, message, { frameId: 0 })
  } catch {
    const fichier = chrome.runtime.getManifest().content_scripts?.[0]?.js?.[0]
    if (!fichier) throw new Error('content script introuvable')
    await chrome.scripting.executeScript({ target: { tabId }, files: [fichier] })
    return await chrome.tabs.sendMessage(tabId, message, { frameId: 0 })
  }
}

/** Superposé : pose (ou retire, sur l'icône) le Carnet à droite de la page. */
async function superposer(tab: chrome.tabs.Tab, action: 'basculer' | 'ouvrir'): Promise<void> {
  const tabId = tab.id as number
  const langue = langueDepuisStockage((await chrome.storage.local.get(CLE_LANGUE))[CLE_LANGUE])
  await messageALaPage(tabId, {
    type: 'CARNET_SUPERPOSE',
    action,
    adresse: chrome.runtime.getURL(adressePage('superpose', tabId)),
    titre: tPour(langue, 'bulle.titre'),
    largeur: LARGEUR_SUPERPOSE,
  })
}

// ── 11/12/2026 : la fenêtre détachée, 4e apparence (lib/apparence.ts) ───────
// Tant qu'elle est ouverte, l'icône, le raccourci, le clic droit et la bulle
// la ramènent au premier plan au lieu d'en ouvrir une seconde. Son id est
// gardé en mémoire et dans storage.session (pour le réveil suivant) ; la page
// de la fenêtre le redit aussi (lib/onglet-cible, garderGeometrie).
let fenetreDetachee: number | null = null
const fenetreDetacheeLue: Promise<void> = chrome.storage.session.get(CLE_FENETRE_DETACHEE)
  .then(lu => { if (typeof lu[CLE_FENETRE_DETACHEE] === 'number') fenetreDetachee = lu[CLE_FENETRE_DETACHEE] })
  .catch(() => { /* navigateur sans storage.session : la mémoire seule */ })
chrome.storage.onChanged.addListener((changes, zone) => {
  if (zone !== 'session' || !(CLE_FENETRE_DETACHEE in changes)) return
  const v = changes[CLE_FENETRE_DETACHEE].newValue
  fenetreDetachee = typeof v === 'number' ? v : null
})
chrome.windows.onRemoved.addListener(id => {
  if (id !== fenetreDetachee) return
  fenetreDetachee = null
  chrome.storage.session.remove(CLE_FENETRE_DETACHEE).catch(() => {})
})

/**
 * Ouvre la fenêtre détachée (taille et position gardées), ou ramène au
 * premier plan celle qui est ouverte. `source` : la fenêtre normale d'où
 * vient la demande, que le Carnet visera.
 */
async function ouvrirFenetreDetachee(source: number | undefined): Promise<void> {
  await fenetreDetacheeLue
  if (fenetreDetachee !== null) {
    try {
      await chrome.windows.update(fenetreDetachee, { focused: true })
      return
    } catch {
      fenetreDetachee = null // fermée entre-temps : on en ouvre une
    }
  }
  let g = GEOMETRIE_DEFAUT
  try {
    g = geometrieValide((await chrome.storage.local.get(CLE_GEOMETRIE))[CLE_GEOMETRIE]) ?? GEOMETRIE_DEFAUT
  } catch { /* taille par défaut */ }
  const w = await chrome.windows.create({
    url: chrome.runtime.getURL(adressePage('fenetre', source)),
    type: 'popup',
    focused: true,
    ...g,
  })
  const id = w?.id
  if (typeof id !== 'number') throw new Error('fenêtre détachée non créée')
  fenetreDetachee = id
  chrome.storage.session.set({ [CLE_FENETRE_DETACHEE]: id }).catch(() => {})
  // Certains Chromium ignorent la taille passée à create (Edge sans tête,
  // essai du 03/12) : on la repose, sans effet si elle est déjà bonne.
  chrome.windows.update(id, g).catch(() => {})
}

/**
 * Ouvre le Carnet selon l'apparence. `basculer` : l'icône (re-cliquer ferme
 * le superposé) ; `ouvrir` : la bulle, le menu, le raccourci.
 */
function ouvrirSelonApparence(tab: chrome.tabs.Tab, action: 'basculer' | 'ouvrir'): Promise<void> {
  const tabId = tab.id as number
  if (apparence === 'fenetre') {
    return ouvrirFenetreDetachee(tab.windowId).catch(error => {
      console.warn('[SW] Fenêtre détachée non ouverte, panneau latéral :', error)
      return openSidePanel(tabId)
    })
  }
  if (apparence === 'superpose' && peutSuperposer(tab.url)) {
    return superposer(tab, action).catch(error => {
      console.warn('[SW] Carnet non superposé, panneau latéral :', error)
      return openSidePanel(tabId)
    })
  }
  if (apparence === 'compact') {
    const openPopup = (chrome.action as unknown as { openPopup?: (o?: { windowId?: number }) => Promise<void> }).openPopup
    if (typeof openPopup === 'function') {
      return openPopup.call(chrome.action, { windowId: tab.windowId })
        .catch(error => {
          console.warn('[SW] Popup compact non ouvert, panneau latéral :', error)
          return openSidePanel(tabId)
        })
    }
  }
  // Panneau latéral, ou page qui ne peut pas recevoir le superposé (chrome://, boutiques)
  return openSidePanel(tabId)
}

// Ouvre le Carnet. L'apparence déjà lue : la décision part pendant le geste.
async function ouvrirCarnet(tab: chrome.tabs.Tab, action: 'basculer' | 'ouvrir' = 'ouvrir'): Promise<void> {
  if (!tab.id) return
  if (!apparenceLue) await apparencePrete
  await ouvrirSelonApparence(tab, action)
}

// Guard : évite d'empiler plusieurs setIntervals à chaque réveil du SW
let keepAliveInterval: ReturnType<typeof setInterval> | null = null

// Garder le service worker actif à chaque réveil
function keepAlive() {
  // Clear l'interval précédent avant d'en créer un nouveau
  if (keepAliveInterval) clearInterval(keepAliveInterval)
  keepAliveInterval = setInterval(() => {
    chrome.runtime.getPlatformInfo()
  }, 20000)

  // Recrée l'alarm proprement (clear puis create)
  chrome.alarms.clear('keepAlive', () => {
    chrome.alarms.create('keepAlive', { periodInMinutes: 0.4 }) // ~24s
  })
}

// Rattrapage de sauvegarde : ici et NULLE PART AILLEURS.
// Ce balayage lit toute la base (note par note) ; le faire depuis le panneau
// latéral, comme avant la 1.6.10, chargeait le corpus entier dans le processus
// d'interface et faisait planter Chrome. Dans le service worker, si ça meurt,
// l'utilisateur ne voit rien et ne perd rien.
const BACKUP_ALARM = 'fullBackup'
chrome.alarms.create(BACKUP_ALARM, { periodInMinutes: 30, delayInMinutes: 2 })

// Réveil forcé par l'alarme
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'keepAlive') {
    chrome.runtime.getPlatformInfo()
  }
  if (alarm.name === BACKUP_ALARM) {
    runFullBackup()
      .then(count => { if (count > 0) console.log(`[SW] Sauvegarde : ${count} note(s)`) })
      .catch(error => console.warn('[SW] Sauvegarde échouée:', error))
  }
})

// Appel unique au module level : s'exécute à CHAQUE réveil du SW
keepAlive()

// 1.13.9 (#294732) : la liste de la bulle est posée à chaque réveil, pas
// seulement à onInstalled (qu'un navigateur qui reprend les extensions d'un
// autre profil, comme Aside, peut ne jamais envoyer). Sans effet si elle existe.
poserListeBulle()

// Initialisation du service worker
chrome.runtime.onStartup.addListener(() => {
  // keepAlive déjà appelé au module level — ne pas dupliquer
})

chrome.runtime.onInstalled.addListener((details) => {
  console.log('Academic Notes Extension installed')
  setupContextMenus()
  const listePosee = poserListeBulle()
  if (details.reason === 'install') {
    listePosee.then(injecterDansLesOngletsOuverts)
      .catch(error => console.warn('[SW] Bulle non proposée dans les onglets ouverts :', error))
  }
  // keepAlive déjà appelé au module level — ne pas dupliquer
})

// ── La bulle « Ouvrir le Carnet » (1.9.2, lib/bulle-carnet.ts) ───────────────

// À l'installation et à la mise à jour : la liste de départ, si rien n'est
// réglé. Le content script ne lit que ce qui est stocké.
function poserListeBulle(): Promise<void> {
  return chrome.storage.local.get(CLE_BULLE)
    .then(lu => lu[CLE_BULLE] ? undefined : chrome.storage.local.set({ [CLE_BULLE]: reglagesBulleDefaut() }))
    .catch(error => console.warn('[SW] Liste de la bulle non posée :', error))
}

function textesBulle(langue: Langue): TextesBulle {
  return {
    titre: tPour(langue, 'bulle.titre'),
    ouvrir: tPour(langue, 'bulle.ouvrir'),
    nePlusProposer: tPour(langue, 'bulle.nePlusProposer'),
    fermer: tPour(langue, 'bulle.fermer'),
    cliqueIcone: tPour(langue, 'bulle.cliqueIcone'),
    retire: tPour(langue, 'bulle.retire'),
  }
}

// Le panneau du Carnet est-il ouvert dans cette fenêtre ? (runtime.getContexts,
// Chrome 116+). Edge 157 rend le panneau sans sa fenêtre (windowId -1, essai
// du 11/11) : sans fenêtre connue, un panneau ouvert quelque part suffit pour
// ne pas proposer. Sans getContexts : on propose.
async function panneauOuvertDans(windowId: number): Promise<boolean> {
  const getContexts = (chrome.runtime as unknown as {
    getContexts?: (filtre: { contextTypes: string[] }) => Promise<{ windowId?: number }[]>
  }).getContexts
  if (typeof getContexts !== 'function') return false
  try {
    const panneaux = await getContexts({ contextTypes: ['SIDE_PANEL'] })
    if (panneaux.length === 0) return false
    const fenetresConnues = panneaux.filter(p => typeof p.windowId === 'number' && p.windowId >= 0)
    return fenetresConnues.length === 0 || fenetresConnues.some(p => p.windowId === windowId)
  } catch { return false }
}

// 1.13.2, retour de Brice du 03/12 : TradingView déjà ouvert dans Aside au
// moment d'installer le Carnet, pas de bulle. Chrome n'injecte le content
// script qu'au chargement d'une page : à la PREMIÈRE installation, on le pose
// dans les onglets déjà ouverts sur un site de la liste. Pas à la mise à jour,
// où l'ancien script est encore dans la page.
async function injecterDansLesOngletsOuverts(): Promise<void> {
  const reglages = lireReglagesBulle((await chrome.storage.local.get(CLE_BULLE))[CLE_BULLE])
  const fichier = chrome.runtime.getManifest().content_scripts?.[0]?.js?.[0]
  if (!reglages.actif || !fichier) return
  for (const onglet of await chrome.tabs.query({})) {
    if (!onglet.id || !hoteDansListe(hoteDe(onglet.url), reglages.sites)) continue
    chrome.scripting.executeScript({ target: { tabId: onglet.id }, files: [fichier] }).catch(() => { /* onglet fermé, page interdite */ })
  }
}

// 1.13.2, demande de Brice du 03/12 : ajouter le site de la page à la liste
// de la bulle depuis le clic droit, sans passer par les réglages. Un geste
// explicite : la bulle se rallume si elle était coupée.
// 1.13.9 (#294733) : l'entrée s'appelle « Ajouter ce site à la bulle », et la
// bulle s'affiche aussitôt sur la page (déjà dans la liste : elle s'affiche
// aussi, rien d'autre). Si la page ne peut pas l'afficher : une notification.
async function ajouterSiteBulle(tab: chrome.tabs.Tab, url: string | undefined): Promise<void> {
  const hote = hoteDe(url)
  if (!hote) return
  const lu = await chrome.storage.local.get([CLE_BULLE, CLE_LANGUE])
  const reglages = lireReglagesBulle(lu[CLE_BULLE])
  await chrome.storage.local.set({ [CLE_BULLE]: { ...ajouterSite(reglages, hote), actif: true } })
  const langue = langueDepuisStockage(lu[CLE_LANGUE])
  try {
    await messageALaPage(tab.id as number, { type: 'BULLE_CARNET_AFFICHER', textes: textesBulle(langue) })
  } catch {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title: tPour(langue, 'bulle.titre'),
      message: tPour(langue, 'bulle.siteAjoute', { site: hote }),
    }, () => { void chrome.runtime.lastError /* notifications coupées */ })
  }
}

// 1.13.9 (#294732) : « une fois par onglet » survit à un navigateur sans
// chrome.storage.session (ou qui le refuse) : la mémoire du service worker prend le relais.
const ongletsProposesMemoire: number[] = []
async function lireOngletsProposes(): Promise<unknown> {
  try {
    return (await chrome.storage.session.get(CLE_BULLE_ONGLETS))[CLE_BULLE_ONGLETS]
  } catch {
    return ongletsProposesMemoire
  }
}
async function marquerOngletPropose(onglets: unknown, tabId: number): Promise<void> {
  const liste = marquerOnglet(onglets, tabId)
  ongletsProposesMemoire.splice(0, ongletsProposesMemoire.length, ...liste)
  try { await chrome.storage.session.set({ [CLE_BULLE_ONGLETS]: liste }) } catch { /* mémoire seule */ }
}

function hoteDe(url: string | undefined): string {
  try { return new URL(url ?? '').hostname } catch { return '' }
}

// Le content script a vu un site de la liste : une fois par onglet, panneau fermé.
async function decisionBulle(sender: chrome.runtime.MessageSender): Promise<{ proposer: boolean; textes?: TextesBulle }> {
  const tab = sender.tab
  if (!tab?.id || (sender.frameId ?? 0) !== 0) return { proposer: false }
  const lu = await chrome.storage.local.get([CLE_BULLE, CLE_LANGUE])
  const reglages = lireReglagesBulle(lu[CLE_BULLE])
  if (!reglages.actif || !hoteDansListe(hoteDe(sender.url ?? tab.url), reglages.sites)) return { proposer: false }
  const onglets = await lireOngletsProposes()
  if (ongletDejaPropose(onglets, tab.id)) return { proposer: false }
  if (await panneauOuvertDans(tab.windowId)) return { proposer: false }
  await marquerOngletPropose(onglets, tab.id)
  return { proposer: true, textes: textesBulle(langueDepuisStockage(lu[CLE_LANGUE])) }
}

// « Ne plus proposer ici » : le site de la page sort de la liste.
async function retirerSiteBulle(sender: chrome.runtime.MessageSender): Promise<void> {
  const hote = hoteDe(sender.url ?? sender.tab?.url)
  if (!hote) return
  const lu = await chrome.storage.local.get(CLE_BULLE)
  await chrome.storage.local.set({ [CLE_BULLE]: retirerSite(lireReglagesBulle(lu[CLE_BULLE]), hote) })
}

// ── 1.13.6 : la bulle propose « Écouter » (lib/bulle-ecoute.ts) ─────────────

function textesBulleEcoute(langue: Langue): TextesBulle {
  return {
    titre: tPour(langue, 'bulleEcoute.titre'),
    ouvrir: tPour(langue, 'bulleEcoute.ecouter'),
    nePlusProposer: tPour(langue, 'bulle.nePlusProposer'),
    fermer: tPour(langue, 'bulle.fermer'),
    cliqueIcone: tPour(langue, 'bulleEcoute.cliqueIcone'),
    retire: tPour(langue, 'bulleEcoute.retire'),
  }
}

// Une vidéo démarre dans le cadre du haut : une fois par vidéo, panneau fermé.
// `plusTard` : panneau ouvert, la page pourra redemander au prochain démarrage.
async function decisionBulleEcoute(
  sender: chrome.runtime.MessageSender, duree: unknown,
): Promise<{ proposer: boolean; plusTard?: boolean; textes?: TextesBulle }> {
  const tab = sender.tab
  if (!tab?.id || (sender.frameId ?? 0) !== 0) return { proposer: false }
  const lu = await chrome.storage.local.get([CLE_BULLE, CLE_BULLE_ECOUTE, CLE_BULLE_ECOUTE_VUES, CLE_LANGUE])
  // L'adresse ACTUELLE de l'onglet : sur YouTube, passer à une autre vidéo
  // par un lien interne change l'adresse sans recharger la page, et
  // `sender.url` garde celle du chargement (la vidéo d'avant, déjà proposée).
  const cle = decisionEcoute({
    url: tab.url || sender.url || '',
    duree,
    reglages: lireReglagesEcoute(lu[CLE_BULLE_ECOUTE]),
    sitesBulle: lireReglagesBulle(lu[CLE_BULLE]).sites,
    vues: lu[CLE_BULLE_ECOUTE_VUES],
  })
  if (!cle) return { proposer: false }
  if (await panneauOuvertDans(tab.windowId)) return { proposer: false, plusTard: true }
  await chrome.storage.local.set({ [CLE_BULLE_ECOUTE_VUES]: marquerVideo(lu[CLE_BULLE_ECOUTE_VUES], cle) })
  return { proposer: true, textes: textesBulleEcoute(langueDepuisStockage(lu[CLE_LANGUE])) }
}

// « Ne plus proposer ici » : le site de la page rejoint les retirés.
async function retirerSiteBulleEcoute(sender: chrome.runtime.MessageSender): Promise<void> {
  const hote = hoteDe(sender.url ?? sender.tab?.url)
  if (!hote) return
  const lu = await chrome.storage.local.get(CLE_BULLE_ECOUTE)
  await chrome.storage.local.set({ [CLE_BULLE_ECOUTE]: retirerSiteEcoute(lireReglagesEcoute(lu[CLE_BULLE_ECOUTE]), hote) })
}

// Configuration des menus contextuels (clic droit uniquement)
function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'open-sidebar',
      title: 'Ouvrir Le Carnet du Trader',
      contexts: ['page', 'selection']
    })

    chrome.contextMenus.create({
      id: 'capture-selection',
      title: 'Capturer la sélection',
      contexts: ['selection']
    })

    chrome.contextMenus.create({
      id: 'capture-page',
      title: 'Capturer cette page',
      contexts: ['page']
    })

    chrome.contextMenus.create({
      id: 'take-screenshot',
      title: 'Prendre une capture d\'écran',
      contexts: ['page']
    })

    chrome.contextMenus.create({
      id: 'bulle-ajouter-site',
      title: 'Ajouter ce site à la bulle',
      contexts: ['page']
    })
  })
}

// Ouvre le panneau sur un geste (clic dans le menu, raccourci). sidePanel.open
// n'est accepté que pendant le geste : l'appel part AVANT toute attente.
function ouvrirPanneauSurGeste(tab: chrome.tabs.Tab): void {
  ouvrirCarnet(tab).catch(error => console.warn('[SW] Panneau non ouvert :', error))
}

// 1.9.1 : la demande est confiée au panneau (lib/demandes-panneau), qui fait
// le même geste que ses propres boutons. Avant, ces entrées enregistraient en
// silence une note à l'ancien format, sans ouvrir le panneau : « rien ne se
// passait ».
function confierAuPanneau(demande: DemandePanneau): void {
  chrome.storage.session.set({ [CLE_DEMANDE_PANNEAU]: demande })
    .catch(error => console.warn('[SW] Demande au panneau perdue :', error))
}

// Gestion des clics sur les menus contextuels
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return
  const tabId = tab.id
  const windowId = tab.windowId
  const at = Date.now()

  // 1.13.2 : ajouter le site à la bulle n'ouvre pas le panneau
  if (info.menuItemId === 'bulle-ajouter-site') {
    ajouterSiteBulle(tab, info.pageUrl || tab.url)
      .catch(error => console.warn('[SW] Site non ajouté à la bulle :', error))
    return
  }

  ouvrirPanneauSurGeste(tab)

  switch (info.menuItemId) {
    case 'open-sidebar':
      break

    case 'capture-selection':
      if (info.selectionText) {
        confierAuPanneau({
          type: 'selection', tabId, windowId, at,
          texte: info.selectionText,
          url: info.pageUrl || tab.url || '',
          titre: tab.title || '',
        })
      }
      break

    case 'capture-page':
      // La capture intelligente, comme le bouton du panneau
      confierAuPanneau({ type: 'capture-intelligente', tabId, windowId, at })
      break

    case 'take-screenshot':
      confierAuPanneau({ type: 'capture-ecran', tabId, windowId, at })
      break
  }
})

// Gestion des commandes clavier
chrome.commands.onCommand.addListener((command, tab) => {
  if (!tab?.id) return

  switch (command) {
    case 'toggle-sidebar':
      ouvrirPanneauSurGeste(tab)
      break

    case 'quick-capture':
      // Même chemin que « Capturer cette page » du menu (1.9.1)
      ouvrirPanneauSurGeste(tab)
      confierAuPanneau({ type: 'capture-intelligente', tabId: tab.id, windowId: tab.windowId, at: Date.now() })
      break
  }
})

// Clic sur l'icône. Reçu seulement quand le navigateur ne fait pas le travail
// lui-même (1.13.9) : superposé (pose ou retire le Carnet dans la page),
// fenêtre détachée (l'ouvre ou la ramène au premier plan, 11/12/2026), ou
// panneau sans setPanelBehavior / sans sidePanel (panneau ou fenêtre de repli).
chrome.action.onClicked.addListener(async (tab) => {
  // 1.13.9, retouche (#294768) : panneau déjà ouvert dans cette fenêtre, le clic le referme
  if (apparenceLue && apparence === 'panneau' && panneauxOuverts.has(tab.windowId)) {
    fermerPanneau(tab.windowId)
    return
  }
  try {
    await ouvrirCarnet(tab, 'basculer')
  } catch (error) {
    console.error('Error opening sidepanel:', error)
  }
})

// Gestion des messages entre composants
chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, sendResponse) => {
  handleMessage(message, sender, sendResponse)
  return true // Réponse asynchrone
})

// Gestionnaire principal des messages
async function handleMessage(
  message: ExtensionMessage, 
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
) {
  try {
    // Le tabId explicite a priorité (pour le ciblage depuis fullscreen)
    const tabId = message.tabId || sender.tab?.id

    switch (message.type) {
      // 1.9.2 : le clic du membre sur la bulle. sidePanel.open part avant
      // toute attente, pendant le geste ; refusé, la bulle montre l'icône.
      case 'BULLE_CARNET_OUVRIR':
        if (!sender.tab?.id) { sendResponse({ ok: false }); break }
        try {
          await ouvrirCarnet(sender.tab)
          sendResponse({ ok: true })
        } catch (error) {
          console.warn('[SW] Panneau non ouvert depuis la bulle :', error)
          sendResponse({ ok: false })
        }
        break

      case 'BULLE_CARNET_DEMANDE':
        sendResponse(await decisionBulle(sender))
        break

      case 'BULLE_CARNET_RETIRER':
        await retirerSiteBulle(sender)
        sendResponse({ ok: true })
        break

      // 1.13.9, retouche : le menu d'apparence de l'en-tête (lib/bascule-apparence.ts)
      // pose le Carnet superposé dans l'onglet visé. `ok: false` si la page
      // ne peut pas le recevoir : le Carnet appelant reste ouvert et dit
      // « clique sur l'icône ».
      case 'CARNET_APPARENCE_SUPERPOSER': {
        try {
          const onglet = await chrome.tabs.get(message.tabId as number)
          if (!onglet.id || !peutSuperposer(onglet.url)) { sendResponse({ ok: false }); break }
          await superposer(onglet, 'ouvrir')
          sendResponse({ ok: true })
        } catch (error) {
          console.warn('[SW] Carnet non superposé depuis le menu :', error)
          sendResponse({ ok: false })
        }
        break
      }

      // 11/12/2026 : le menu d'apparence ouvre la fenêtre détachée (ou ramène
      // celle qui est ouverte). `ok: false` : le Carnet appelant reste ouvert
      // et dit « clique sur l'icône ».
      case 'CARNET_APPARENCE_FENETRE': {
        try {
          const source = (message.payload as { windowId?: unknown } | undefined)?.windowId
          await ouvrirFenetreDetachee(typeof source === 'number' ? source : undefined)
          sendResponse({ ok: true })
        } catch (error) {
          console.warn('[SW] Fenêtre détachée non ouverte depuis le menu :', error)
          sendResponse({ ok: false })
        }
        break
      }

      // 1.13.6 : « Écouter » dans la bulle. Le panneau s'ouvre pendant le
      // geste (sidePanel.open part avant toute attente), puis il reçoit la
      // demande d'écoute pour cet onglet et montre l'avertissement habituel.
      // 1.13.9 : compact ou superposé, le Carnet s'ouvre dans son apparence
      // et prend la demande de la même façon.
      case 'BULLE_ECOUTE_OUVRIR': {
        const onglet = sender.tab
        if (!onglet?.id || (sender.frameId ?? 0) !== 0) { sendResponse({ ok: false }); break }
        const ouverture = ouvrirCarnet(onglet)
        confierAuPanneau({ type: 'ecoute', tabId: onglet.id, windowId: onglet.windowId, at: Date.now() })
        try {
          await ouverture
          sendResponse({ ok: true })
        } catch (error) {
          console.warn('[SW] Panneau non ouvert depuis la bulle d’écoute :', error)
          sendResponse({ ok: false })
        }
        break
      }

      case 'BULLE_ECOUTE_DEMANDE':
        sendResponse(await decisionBulleEcoute(sender, (message as { duree?: unknown }).duree))
        break

      case 'BULLE_ECOUTE_RETIRER':
        await retirerSiteBulleEcoute(sender)
        sendResponse({ ok: true })
        break

      case 'CAPTURE_CURRENT_PAGE':
        if (tabId) {
          const result = await capturePage(tabId)
          sendResponse(result)
        }
        break

      case 'CAPTURE_SELECTION':
        if (tabId) {
          const result = await captureSelection(tabId, message.payload.text)
          sendResponse(result)
        }
        break

      case 'CAPTURE_SCREENSHOT': {
        const targetTabId = message.payload?.targetTabId

        if (targetTabId) {
          // Capture ciblée : activer l'onglet cible, capturer, revenir
          try {
            const senderTab = sender.tab
            const targetTab = await chrome.tabs.get(targetTabId)
            const windowId = targetTab.windowId

            // Activer l'onglet cible
            await chrome.tabs.update(targetTabId, { active: true })
            await chrome.windows.update(windowId, { focused: true })

            // Attendre que l'onglet soit rendu
            await new Promise(resolve => setTimeout(resolve, 350))

            // Capturer l'onglet visible dans cette fenêtre
            const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 85 })

            // Revenir à l'onglet appelant (fullscreen)
            if (senderTab?.id) {
              await chrome.tabs.update(senderTab.id, { active: true })
              if (senderTab.windowId !== windowId) {
                await chrome.windows.update(senderTab.windowId, { focused: true })
              }
            }

            sendResponse({ success: true, dataUrl })
          } catch (error) {
            console.error('Targeted screenshot failed:', error)
            sendResponse({ success: false, error: 'Erreur capture d\'écran ciblée' })
          }
        } else {
          // Comportement original : capturer l'onglet actif
          let screenshotTabId = tabId
          if (!screenshotTabId) {
            const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true })
            screenshotTabId = activeTab?.id
          }
          if (screenshotTabId) {
            try {
              // 1.13.6 : la fenêtre détachée donne la fenêtre du navigateur
              // à capturer (sinon : la fenêtre courante, comme avant)
              const fenetreDemandee = message.payload?.windowId
              const dataUrl = typeof fenetreDemandee === 'number'
                ? await chrome.tabs.captureVisibleTab(fenetreDemandee, { format: 'jpeg', quality: 85 })
                : await chrome.tabs.captureVisibleTab({ format: 'jpeg', quality: 85 })
              sendResponse({ success: true, dataUrl })
            } catch (error) {
              sendResponse({ success: false, error: 'Erreur capture d\'écran' })
            }
          } else {
            sendResponse({ success: false, error: 'Impossible de trouver l\'onglet actif' })
          }
        }
        break
      }

      case 'OPEN_SIDEBAR':
        if (tabId) {
          await openSidePanel(tabId)
          sendResponse({ success: true })
        }
        break

      case 'SAVE_NOTE': {
        // Sauvegarde demandée par le content script (sélection de zone) —
        // le stockage vit ici, dans l'origine de l'extension.
        const noteId = await storage.saveNote(message.payload.note)
        sendResponse({ success: true, noteId })
        break
      }

      case 'SMART_CAPTURE': {
        // Get current active tab if tabId not provided (sidepanel doesn't have sender.tab)
        let smartCaptureTabId = tabId
        if (!smartCaptureTabId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true })
          smartCaptureTabId = activeTab?.id
        }
        if (smartCaptureTabId) {
          const result = await smartCapture(smartCaptureTabId)
          sendResponse(result)
        } else {
          sendResponse({ success: false, error: 'Impossible de trouver l\'onglet actif' })
        }
        break
      }

      case 'LIRE_POSITIONS_TV':
        sendResponse(await lirePositionsTV())
        break

      // 07/12/2026 : extension rechargée ou mise à jour sans recharger l'onglet,
      // l'ancien content script ne répond plus. On pose le nouveau (cadre du haut).
      case 'POSER_CONTENT_SCRIPT': {
        const fichier = chrome.runtime.getManifest().content_scripts?.[0]?.js?.[0]
        if (!tabId || !fichier) { sendResponse({ ok: false }); break }
        try {
          await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: [fichier] })
          sendResponse({ ok: true })
        } catch {
          sendResponse({ ok: false })
        }
        break
      }

      case 'VOILE_POSITIONS_TV':
        await voilePositionsTV(message.payload)
        sendResponse({ ok: true })
        break

      case 'EXTRACT_CONTENT':
        if (tabId) {
          const result = await extractPageContent(tabId)
          sendResponse(result)
        }
        break

      default:
        sendResponse({ error: 'Unknown message type' })
    }
  } catch (error) {
    console.error('Error handling message:', error)
    sendResponse({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    })
  }
}

// ---- COUPE-CIRCUIT, ÉTAPE 1 « LIRE » ----

// L'onglet TradingView à lire : celui qui est devant, sinon le dernier utilisé.
async function ongletTradingView(): Promise<number | null> {
  // lastAccessed existe dans Chrome, pas encore dans nos types @types/chrome
  const onglets = (await chrome.tabs.query({ url: '*://*.tradingview.com/*' })) as Array<
    chrome.tabs.Tab & { lastAccessed?: number }
  >
  if (!onglets.length) return null
  const onglet =
    onglets.find((o) => o.active) ??
    onglets.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0]
  return onglet.id ?? null
}

// Lit les positions de TradingView. Lecture seule : aucun clic, aucun ordre.
// D'abord les données internes de la page, qui vivent même panneau replié.
// Si elles manquent (TradingView a changé), on retombe sur le tableau affiché.
async function lirePositionsTV(): Promise<LecturePositions> {
  const tabId = await ongletTradingView()
  if (tabId == null) return { ok: false, raison: 'onglet' }
  try {
    const [interne] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN', // le monde de la page : c'est là que vivent les données de TradingView
      func: lirePositionsInternesTradingView,
    })
    const lu = interne?.result as LecturePositions | null | undefined
    if (lu?.ok) return lu
  } catch (error) {
    console.warn('[SW] Lecture interne TradingView impossible, repli sur le tableau :', error)
  }
  const [r] = await chrome.scripting.executeScript({
    target: { tabId },
    func: lirePositionsTradingView,
  })
  return (r?.result as LecturePositions) ?? { ok: false, raison: 'format' }
}

// Pose ou retire le voile « le Carnet ne voit plus tes positions » sur TradingView.
async function voilePositionsTV(v: { poser: boolean; titre: string; texte: string; bouton: string }) {
  const tabId = await ongletTradingView()
  if (tabId == null) return
  await chrome.scripting.executeScript({ target: { tabId }, func: voileTradingView, args: [v] })
}

// ---- FONCTIONS DE CAPTURE ----

async function capturePage(tabId: number): Promise<CaptureResult> {
  try {
    // Obtenir les informations de l'onglet
    const tab = await chrome.tabs.get(tabId)
    
    // Extraire le contenu principal
    const [{ result: contentData }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractMainContent
    })

    if (!contentData.success) {
      return { success: false, error: contentData.error }
    }

    // Créer la note académique
    const note = {
      id: Date.now().toString(),
      title: contentData.title || tab.title || 'Page sans titre',
      content: contentData.content || '',
      url: tab.url || '',
      favicon: tab.favIconUrl,
      timestamp: Date.now(),
      type: detectContentType(tab.url || '', contentData.title || ''),
      metadata: {
        domain: new URL(tab.url || '').hostname,
        title: contentData.title,
        description: contentData.description,
        author: contentData.author,
        publishDate: contentData.publishDate,
        ogImage: contentData.ogImage,
        siteName: contentData.siteName,
        language: contentData.language
      },
      tags: [],
      concepts: [],
      screenshots: []
    }

    // Sauvegarder dans IndexedDB (origine extension, partagée avec le sidepanel)
    await storage.saveNote(note)

    return { success: true, note }
  } catch (error) {
    console.error('Error capturing page:', error)
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Erreur de capture' 
    }
  }
}

async function captureSelection(tabId: number, selectedText: string): Promise<CaptureResult> {
  try {
    const tab = await chrome.tabs.get(tabId)
    
    const note = {
      id: Date.now().toString(),
      title: `Sélection - ${tab.title || 'Page'}`,
      content: selectedText,
      url: tab.url || '',
      favicon: tab.favIconUrl,
      timestamp: Date.now(),
      type: 'webpage' as const,
      metadata: {
        domain: new URL(tab.url || '').hostname,
        title: tab.title
      },
      tags: ['sélection'],
      concepts: [],
      screenshots: []
    }

    await storage.saveNote(note)

    return { success: true, note }
  } catch (error) {
    console.error('Error capturing selection:', error)
    return { success: false, error: 'Erreur capture sélection' }
  }
}

async function extractPageContent(tabId: number) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractMainContent
    })
    return result
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Erreur extraction' }
  }
}

// ---- FONCTIONS D'EXTRACTION (injectées dans la page) ----

function extractMainContent() {
  try {
    // Extraction du contenu principal avec différentes stratégies
    let content = ''
    let title = ''
    let description = ''
    let author = ''
    let publishDate = ''
    let ogImage = ''
    let siteName = ''
    const language = document.documentElement.lang || 'fr'

    // Titre de la page
    title = document.title

    // Métadonnées Open Graph et Twitter
    const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content')
    const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute('content')
    const ogImg = document.querySelector('meta[property="og:image"]')?.getAttribute('content')
    const ogSite = document.querySelector('meta[property="og:site_name"]')?.getAttribute('content')
    const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content')
    const metaAuthor = document.querySelector('meta[name="author"]')?.getAttribute('content')
    const twitterDesc = document.querySelector('meta[name="twitter:description"]')?.getAttribute('content')

    title = ogTitle || title
    description = ogDesc || metaDesc || twitterDesc || ''
    author = metaAuthor || ''
    ogImage = ogImg || ''
    siteName = ogSite || ''

    // Date de publication (formats courants)
    const pubDateSelectors = [
      'meta[property="article:published_time"]',
      'meta[name="publication_date"]',
      'meta[name="date"]',
      'time[datetime]',
      '[datetime]'
    ]

    for (const selector of pubDateSelectors) {
      const element = document.querySelector(selector)
      if (element) {
        publishDate = element.getAttribute('content') ||
                     element.getAttribute('datetime') ||
                     element.textContent || ''
        break
      }
    }

    // Extraction du contenu principal - sélecteurs étendus pour blogs
    const contentSelectors = [
      // Sélecteurs sémantiques standards
      'article',
      'main',
      '[role="main"]',
      // Classes communes de blog/CMS
      '.post-content',
      '.entry-content',
      '.article-content',
      '.blog-content',
      '.blog-post',
      '.post-body',
      '.post',
      '.content',
      '.main-content',
      '.page-content',
      '.story-content',
      '.single-content',
      // IDs communs
      '#content',
      '#main',
      '#main-content',
      '#post',
      '#article',
      '#post-content',
      // Microdata
      '[itemprop="articleBody"]',
      '[itemprop="text"]',
      // WordPress spécifique
      '.wp-content',
      '.the-content',
      // Medium/Ghost
      '.section-content',
      '.post-full-content'
    ]

    let mainElement: Element | null = null

    for (const selector of contentSelectors) {
      mainElement = document.querySelector(selector)
      if (mainElement && mainElement.textContent && mainElement.textContent.trim().length > 100) {
        break
      }
      mainElement = null // Reset si le contenu est trop court
    }

    if (mainElement) {
      // Nettoyer le contenu (supprimer scripts, styles, nav, etc.)
      const clonedElement = mainElement.cloneNode(true) as Element

      // Supprimer les éléments indésirables
      const unwantedSelectors = [
        'script', 'style', 'nav', 'header', 'footer', 'aside',
        '.ads', '.advertisement', '.social', '.share', '.sidebar',
        '.comments', '.comment', '.related', '.recommended',
        '[class*="ad-"]', '[class*="ads-"]', '[id*="ad-"]',
        // YouTube-specific selectors
        '#secondary', '#related', '#comments',
        '.ytd-compact-video-renderer',
        '.ytd-watch-next-secondary-results-renderer',
        '[class*="ytp-endscreen"]',
        '.ytd-item-section-renderer',
        '.ytd-shelf-renderer',
        '#playlist',
        '.ytd-merch-shelf-renderer',
        '.ytd-watch-flexy #secondary-inner',
        '.ytd-watch-next-secondary-results-renderer'
      ]

      unwantedSelectors.forEach(selector => {
        try {
          clonedElement.querySelectorAll(selector).forEach(el => el.remove())
        } catch { /* ignore invalid selectors */ }
      })

      content = clonedElement.textContent?.trim() || ''
    }

    // Fallback robuste : utiliser document.body.innerText si rien trouvé
    if (!content || content.length < 100) {
      // Créer un clone du body pour nettoyer
      const bodyClone = document.body.cloneNode(true) as Element

      // Supprimer les éléments non-textuels
      bodyClone.querySelectorAll('script, style, nav, header, footer, aside, noscript, iframe, svg, img, video, audio').forEach(el => el.remove())

      // Utiliser innerText pour un texte plus propre (respecte le CSS display:none)
      const tempDiv = document.createElement('div')
      tempDiv.innerHTML = bodyClone.innerHTML
      document.body.appendChild(tempDiv)
      content = tempDiv.innerText?.trim() || ''
      tempDiv.remove()

      // Si toujours vide, fallback absolu
      if (!content || content.length < 50) {
        content = document.body.innerText?.trim() || ''
      }
    }

    // Limiter la taille du contenu
    if (content.length > 15000) {
      content = content.substring(0, 15000) + '...'
    }

    return {
      success: true,
      title,
      content,
      description,
      author,
      publishDate,
      ogImage,
      siteName,
      language
    }
  } catch (error) {
    // Fallback absolu en cas d'erreur
    try {
      return {
        success: true,
        title: document.title,
        content: document.body.innerText?.substring(0, 15000) || '',
        description: '',
        author: '',
        publishDate: '',
        ogImage: '',
        siteName: '',
        language: 'fr'
      }
    } catch {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur extraction contenu'
      }
    }
  }
}

// ---- CAPTURE INTELLIGENTE (MODE GRATUIT - HEURISTIQUES) ----

// Fonction injectée pour extraire le contenu structuré par heuristiques
function extractStructuredContent() {
  try {
    // 1. Résumé = meta description ou premier paragraphe significatif
    const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content')
    const metaOgDesc = document.querySelector('meta[property="og:description"]')?.getAttribute('content')

    // Chercher le premier paragraphe significatif
    const paragraphs = document.querySelectorAll('article p, main p, .content p, .post-content p, .entry-content p, p')
    let firstSignificantP = ''
    for (const p of paragraphs) {
      const text = p.textContent?.trim() || ''
      if (text.length > 80) {
        firstSignificantP = text.slice(0, 400)
        break
      }
    }

    const summary = metaOgDesc || metaDesc || firstSignificantP || document.title

    // 2. Points clés = titres H2/H3 du CONTENU PRINCIPAL UNIQUEMENT
    // D'abord trouver le conteneur principal
    const mainContainer = document.querySelector('article') ||
                          document.querySelector('main') ||
                          document.querySelector('[role="main"]') ||
                          document.querySelector('.post-content') ||
                          document.querySelector('.entry-content') ||
                          document.querySelector('.article-content') ||
                          document.querySelector('.blog-content') ||
                          document.querySelector('#content')

    // Liste noire complète des termes de sidebar/navigation/réseaux sociaux
    const blacklistTerms = [
      // Navigation
      'related', 'comments', 'share', 'subscribe', 'newsletter',
      'suivez', 'partager', 'also read', 'see also', 'à lire',
      'menu', 'navigation', 'footer', 'header', 'sidebar',
      'contact', 'about', 'à propos',
      // Réseaux sociaux
      'instagram', 'facebook', 'twitter', 'tiktok', 'linkedin', 'youtube',
      'pinterest', 'snapchat', 'discord', 'whatsapp', 'telegram',
      // Widgets sidebar
      'publications recommandées', 'articles similaires', 'articles récents',
      'recommended', 'popular posts', 'trending', 'recent posts',
      'archives', 'catégories', 'categories', 'tags',
      'recherche', 'search', 'widget'
    ]

    const isBlacklisted = (text: string): boolean => {
      const lower = text.toLowerCase()
      return blacklistTerms.some(term => lower.includes(term))
    }

    let headings: string[] = []

    if (mainContainer) {
      // Extraire H2/H3 SEULEMENT du conteneur principal avec filtre strict
      headings = Array.from(mainContainer.querySelectorAll('h2, h3'))
        .map(h => h.textContent?.trim())
        .filter((text): text is string =>
          !!text &&
          text.length > 5 &&
          text.length < 150 &&
          !isBlacklisted(text)
        )
        .slice(0, 8)
    }

    // PAS DE FALLBACK GLOBAL SUR h2, h3 (ça capture la sidebar!)
    // Si pas de headings, aller DIRECTEMENT aux paragraphes

    if (headings.length === 0) {
      // Extraire les premières phrases significatives des paragraphes du contenu principal
      const contentParagraphs = (mainContainer || document).querySelectorAll('p')
      headings = Array.from(contentParagraphs)
        .map(p => p.textContent?.trim())
        .filter((text): text is string =>
          !!text &&
          text.length > 80 &&
          !isBlacklisted(text)
        )
        .slice(0, 5)
        .map(text => {
          // Prendre la première phrase significative
          const firstSentence = text.match(/^[^.!?]+[.!?]/)?.[0]
          return firstSentence?.trim() || text.slice(0, 120) + '...'
        })
    }

    // 3. Concepts = texte en gras/strong + liens importants
    const bolds = Array.from(document.querySelectorAll('article strong, article b, main strong, main b, .content strong, .content b'))
      .map(el => el.textContent?.trim())
      .filter((t): t is string => !!t && t.length > 2 && t.length < 60)

    const importantLinks = Array.from(document.querySelectorAll('article a, main a, .content a'))
      .map(a => a.textContent?.trim())
      .filter((t): t is string => !!t && t.length > 3 && t.length < 50 && !t.startsWith('http'))

    const concepts = [...new Set([...bolds, ...importantLinks])].slice(0, 10)

    // 4. Tags = meta keywords ou catégories/tags de la page
    const metaKeywords = document.querySelector('meta[name="keywords"]')?.getAttribute('content')
    let tags: string[] = []

    if (metaKeywords) {
      tags = metaKeywords.split(',').map(k => k.trim().toLowerCase()).filter(k => k.length > 1 && k.length < 30)
    }

    // Chercher aussi les tags/catégories dans la page
    if (tags.length === 0) {
      const tagElements = document.querySelectorAll('.tag, .tags a, .category, .categories a, [rel="tag"]')
      tags = Array.from(tagElements)
        .map(el => el.textContent?.trim().toLowerCase())
        .filter((t): t is string => !!t && t.length > 1 && t.length < 30)
    }

    tags = [...new Set(tags)].slice(0, 6)

    // 5. Contenu principal
    let content = ''
    const contentSelectors = ['article', 'main', '[role="main"]', '.post-content', '.entry-content', '.content', '#content']

    for (const selector of contentSelectors) {
      const el = document.querySelector(selector)
      if (el) {
        const clone = el.cloneNode(true) as Element
        // Remove unwanted elements including YouTube-specific ones
        const unwantedSelectors = [
          'script', 'style', 'nav', 'aside', 'footer', '.ads', '.comments',
          // YouTube-specific
          '#secondary', '#related', '.ytd-compact-video-renderer',
          '.ytd-watch-next-secondary-results-renderer', '[class*="ytp-endscreen"]',
          '.ytd-item-section-renderer', '.ytd-shelf-renderer', '#playlist',
          '.ytd-merch-shelf-renderer'
        ]
        unwantedSelectors.forEach(sel => {
          try { clone.querySelectorAll(sel).forEach(e => e.remove()) } catch { /* sélecteur invalide : ignoré */ }
        })
        content = clone.textContent?.trim() || ''
        if (content.length > 100) break
      }
    }

    if (!content || content.length < 100) {
      content = document.body.innerText?.trim() || ''
    }

    // Limiter la taille
    if (content.length > 10000) {
      content = content.substring(0, 10000) + '...'
    }

    return {
      success: true,
      title: document.title,
      content,
      summary,
      keyPoints: headings,
      concepts,
      tags,
      description: metaOgDesc || metaDesc || '',
      author: document.querySelector('meta[name="author"]')?.getAttribute('content') || '',
      ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '',
      siteName: document.querySelector('meta[property="og:site_name"]')?.getAttribute('content') || ''
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erreur extraction'
    }
  }
}

/**
 * La capture intelligente d'un onglet : le contenu (stratégie du site, puis
 * heuristiques), et depuis la 1.10.0 le relevé des tableaux de trades de la
 * page (`tradesPage`, lib/smart-capture/trades-page.ts). Le panneau décide
 * ensuite s'il y a des trades fermés à lire pour Pilotage
 * (lib/trades-page.ts). Un relevé qui échoue ne fait jamais échouer la
 * capture.
 */
async function smartCapture(tabId: number) {
  const resultat = await smartCaptureContenu(tabId)
  if (!resultat?.success) return resultat
  // La bulle « Ouvrir le Carnet » (1.9.2) part de la page : le membre capture
  // avec le Carnet ouvert, elle n'a plus rien à proposer, et en bas à droite
  // elle cacherait la colonne P&L sur la capture d'écran qui suit.
  try {
    await chrome.scripting.executeScript({ target: { tabId }, func: () => { document.querySelectorAll('[data-carnet-bulle]').forEach(e => e.remove()) } })
  } catch { /* page fermée ou protégée : rien à retirer */ }
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: releverTradesDeLaPage })
    if (r?.result) (resultat as Record<string, unknown>).tradesPage = r.result
  } catch (e) {
    console.warn('[SmartCapture] Relevé des trades impossible :', e)
  }
  // Porte ouverte : une stratégie qui lit les trades sans IA (aucune en 1.10.0).
  const strategie = findStrategy((resultat as { url?: string }).url ?? '')
  if (strategie?.lireTrades) {
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: strategie.lireTrades })
      const trades = (r?.result as { trades?: unknown[] } | undefined)?.trades
      if (Array.isArray(trades) && trades.length) (resultat as Record<string, unknown>).tradesDirects = trades
    } catch (e) {
      console.warn('[SmartCapture] Lecture directe des trades impossible :', e)
    }
  }
  return resultat
}

async function smartCaptureContenu(tabId: number) {
  try {
    const tab = await chrome.tabs.get(tabId)
    const url = tab.url || ''
    const isYouTube = url.includes('youtube.com/watch') || url.includes('youtu.be/')

    let pageTitle = tab.title || 'Page sans titre'
    let content = ''
    let summary = ''
    let keyPoints: string[] = []
    let concepts: string[] = []
    let tags: string[] = []
    let description = ''
    let author = ''
    let ogImage = ''
    let siteName = ''

    // --- Stratégies de capture par domaine ---
    const strategy = findStrategy(url)
    if (strategy) {
      console.log(`[SmartCapture] Strategy "${strategy.id}" selected for ${url}`)
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: strategy.func
        })
        const data = results?.[0]?.result
        console.log(`[SmartCapture] Strategy "${strategy.id}" result:`, {
          success: data?.success,
          contentLength: data?.content?.length ?? 0,
          error: data?.error,
          pageTitle: data?.pageTitle
        })
        if (data?.success && data.content && data.content.length >= 50) {
          let domain = ''
          try { domain = new URL(url).hostname.replace('www.', '') } catch { /* ignore */ }
          return {
            success: true,
            content: data.content,
            pageTitle: data.pageTitle || pageTitle,
            url,
            favicon: tab.favIconUrl || '',
            domain,
            isYouTube,
            contentType: detectContentType(url, data.pageTitle || pageTitle),
            summary: data.summary || '',
            keyPoints: data.keyPoints || [],
            concepts: data.concepts || [],
            tags: data.tags || [],
            description: data.description || '',
            author: data.author || '',
            ogImage: data.ogImage || '',
            siteName: data.siteName || '',
            extras: data.extras || {}
          }
        }
      } catch (e) {
        console.warn(`[SmartCapture] Strategy "${strategy.id}" failed, falling back to generic`, e)
      }
    }

    if (isYouTube) {
      // Pour YouTube, extraire la transcription/description
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: extractYouTubeContent
        })
        const ytData = results?.[0]?.result
        if (ytData) {
          pageTitle = ytData.title || pageTitle
          author = ytData.author || ''
          description = ytData.description || ''

          // Priorité des points clés:
          // 1. Chapitres (timestamps dans description)
          // 2. Points clés de la transcription (si disponible)
          // 3. Points clés extraits de la description
          if (ytData.chapters && ytData.chapters.length > 0) {
            keyPoints = ytData.chapters.slice(0, 8)
          } else if (ytData.transcriptKeyPoints && ytData.transcriptKeyPoints.length > 0) {
            keyPoints = ytData.transcriptKeyPoints
          } else if (ytData.descriptionKeyPoints && ytData.descriptionKeyPoints.length > 0) {
            keyPoints = ytData.descriptionKeyPoints
          }

          // Contenu = transcription ou description
          content = ytData.transcript || ytData.description || ''
          summary = author ? `Vidéo de ${author}: ${pageTitle}` : pageTitle
        }
      } catch (error) {
        console.warn('YouTube extraction failed:', error)
      }
    }

    // Extraction structurée par heuristiques pour les pages web (PAS pour YouTube)
    // Car extractStructuredContent() capture les titres des vidéos recommandées
    if (!isYouTube && (!content || content.length < 50)) {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: extractStructuredContent
        })
        const data = results?.[0]?.result

        if (data?.success) {
          pageTitle = data.title || pageTitle
          content = data.content || ''
          summary = data.summary || ''
          keyPoints = data.keyPoints || []
          concepts = data.concepts || []
          tags = data.tags || []
          description = data.description || ''
          author = data.author || ''
          ogImage = data.ogImage || ''
          siteName = data.siteName || ''
        }
      } catch (error) {
        console.warn('Structured extraction failed:', error)
      }
    }

    // Dernier recours: extraction simple - MAIS PAS POUR YOUTUBE
    // YouTube a une UI complexe, innerText capture des éléments d'interface
    if (!isYouTube && (!content || content.length < 50)) {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => ({
            text: document.body?.innerText?.trim() || '',
            title: document.title
          })
        })
        const simple = results?.[0]?.result
        if (simple?.text && simple.text.length > 50) {
          content = simple.text.substring(0, 10000)
          pageTitle = simple.title || pageTitle
          summary = content.slice(0, 300)
        }
      } catch (error) {
        console.warn('Simple extraction failed:', error)
      }
    }

    // Pour YouTube, si content est toujours vide, utiliser les meta OG tags
    if (isYouTube && (!content || content.length < 50)) {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => {
            const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content')
            const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute('content')
            const channelName = document.querySelector('link[itemprop="name"]')?.getAttribute('content') ||
                               document.querySelector('#channel-name')?.textContent?.trim()
            return { ogTitle, ogDesc, channelName }
          }
        })
        const meta = results?.[0]?.result
        if (meta) {
          pageTitle = meta.ogTitle || pageTitle
          description = meta.ogDesc || description
          author = meta.channelName || author
          content = description || pageTitle
          summary = author
            ? `Vidéo de ${author}: ${pageTitle}`
            : `Vidéo YouTube: ${pageTitle}`
        }
      } catch (error) {
        console.warn('YouTube meta extraction failed:', error)
      }
    }

    // Si toujours pas de contenu pour YouTube, extraction robuste du titre
    if (isYouTube && (!content || content.length < 50)) {
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => {
            // Essayer plusieurs méthodes pour obtenir le titre
            const docTitle = document.title
            // Ne pas accepter "YouTube" seul
            if (docTitle && docTitle !== 'YouTube' && docTitle.length > 8) {
              return docTitle.replace(/\s*-\s*YouTube$/i, '').trim()
            }
            // Essayer og:title
            const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content')
            if (ogTitle) return ogTitle
            // Essayer le h1
            const h1 = document.querySelector('h1')?.textContent?.trim()
            if (h1 && h1 !== 'YouTube' && h1.length > 3) return h1
            return null
          }
        })
        const extractedTitle = results?.[0]?.result
        if (extractedTitle) {
          pageTitle = extractedTitle
          content = extractedTitle
          summary = `Vidéo YouTube: ${extractedTitle}`
        }
      } catch (error) {
        console.warn('YouTube title extraction failed:', error)
      }
    }

    // Ultime fallback - si pageTitle est toujours "YouTube" ou vide
    if (isYouTube && (!pageTitle || pageTitle === 'YouTube' || pageTitle === 'Page sans titre')) {
      summary = 'Vidéo YouTube (titre non disponible - attendez le chargement complet)'
      content = summary
      pageTitle = 'Vidéo YouTube'
    }

    // Erreur seulement si pas YouTube et pas de contenu
    if (!isYouTube && (!content || content.length < 50)) {
      return {
        success: false,
        error: 'Contenu insuffisant. Vérifiez que la page est bien chargée.'
      }
    }

    let domain = ''
    try {
      domain = new URL(url).hostname.replace('www.', '')
    } catch { /* ignore */ }

    // Retourner les données structurées directement (pas besoin d'IA)
    return {
      success: true,
      content,
      pageTitle,
      url,
      favicon: tab.favIconUrl || '',
      domain,
      isYouTube,
      contentType: detectContentType(url, pageTitle),
      // Données structurées extraites par heuristiques
      summary,
      keyPoints,
      concepts,
      tags,
      description,
      author,
      ogImage,
      siteName
    }
  } catch (error) {
    console.error('Error in smart capture:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erreur lors de la capture intelligente'
    }
  }
}

// YouTube-specific content extraction (injected into page)
function extractYouTubeContent() {
  try {
    // Title - multiple fallbacks pour être robuste
    let title = ''

    // 1. Essayer les éléments DOM spécifiques à YouTube
    const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string') ||
                    document.querySelector('#title h1') ||
                    document.querySelector('h1.title') ||
                    document.querySelector('[itemprop="name"]')
    if (titleEl?.textContent?.trim()) {
      title = titleEl.textContent.trim()
    }

    // 2. Fallback: meta og:title
    if (!title) {
      const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content')
      if (ogTitle) {
        title = ogTitle
      }
    }

    // 3. Fallback: document.title (nettoyer " - YouTube")
    if (!title) {
      const docTitle = document.title
      // Vérifier que ce n'est pas juste "YouTube"
      if (docTitle && docTitle !== 'YouTube' && docTitle.length > 8) {
        title = docTitle.replace(/\s*-\s*YouTube$/i, '').trim()
      }
    }

    // 4. Si toujours vide, utiliser un placeholder
    if (!title) {
      title = ''
    }

    // Author
    const channelEl = document.querySelector('#channel-name a') ||
                      document.querySelector('.ytd-channel-name a')
    const author = channelEl?.textContent?.trim() || ''

    // Description
    const descEl = document.querySelector('#description-inline-expander yt-formatted-string') ||
                   document.querySelector('#description yt-formatted-string') ||
                   document.querySelector('#description')
    const description = descEl?.textContent?.trim() || ''

    // Try transcript extraction from DOM
    let transcript = ''

    // Check if transcript panel is already open
    const segments = document.querySelectorAll(
      'ytd-transcript-segment-renderer .segment-text,' +
      'ytd-transcript-segment-renderer yt-formatted-string'
    )

    if (segments.length > 0) {
      transcript = Array.from(segments)
        .map(el => el.textContent?.trim())
        .filter(Boolean)
        .join(' ')
    }

    // Also try captions window
    if (!transcript) {
      const captionElements = document.querySelectorAll('.captions-text, .ytp-caption-segment')
      if (captionElements.length > 0) {
        transcript = Array.from(captionElements)
          .map(el => el.textContent?.trim())
          .filter(Boolean)
          .join(' ')
      }
    }

    // Extract chapters/timestamps from description
    const chapters: string[] = []
    if (description) {
      // Pattern: "0:00 Introduction" or "00:00 - Title" or "[0:00] Title" or "0:00:00 Title"
      const timestampRegex = /(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*[-–]?\s*)([^\n]+)/g
      let match
      while ((match = timestampRegex.exec(description)) !== null) {
        const chapterTitle = match[1].trim()
        if (chapterTitle.length > 3 && chapterTitle.length < 100) {
          chapters.push(chapterTitle)
        }
      }
    }

    // Extract key points from transcript (significant sentences)
    const transcriptKeyPoints: string[] = []
    if (transcript && transcript.length > 200) {
      // Split into sentences, filter significant ones
      const sentences = transcript
        .split(/[.!?]+/)
        .map(s => s.trim())
        .filter(s =>
          s.length > 40 &&
          s.length < 200 &&
          // Filter out common promotional phrases
          !s.toLowerCase().includes('subscribe') &&
          !s.toLowerCase().includes('like this video') &&
          !s.toLowerCase().includes('click the bell') &&
          !s.toLowerCase().includes('hit the like') &&
          !s.toLowerCase().includes('leave a comment') &&
          !s.toLowerCase().includes('check out my') &&
          !s.toLowerCase().includes('link in the description') &&
          !s.toLowerCase().includes('abonnez') &&
          !s.toLowerCase().includes('likez')
        )

      // Take distributed samples from the transcript for better coverage
      if (sentences.length > 0) {
        const step = Math.max(1, Math.floor(sentences.length / 5))
        for (let i = 0; i < sentences.length && transcriptKeyPoints.length < 5; i += step) {
          transcriptKeyPoints.push(sentences[i].slice(0, 150))
        }
      }
    }

    // Generate key points from description if no transcript and no chapters
    let descriptionKeyPoints: string[] = []
    if (description && transcriptKeyPoints.length === 0 && chapters.length === 0) {
      descriptionKeyPoints = description
        .split('\n')
        .map(line => line.trim())
        .filter(line =>
          line.length > 30 &&
          line.length < 150 &&
          !line.startsWith('http') &&
          !line.match(/^\d{1,2}:\d{2}/) && // Exclude timestamp lines
          !line.toLowerCase().includes('subscribe') &&
          !line.toLowerCase().includes('follow me') &&
          !line.toLowerCase().includes('instagram') &&
          !line.toLowerCase().includes('twitter') &&
          !line.toLowerCase().includes('discord') &&
          !line.toLowerCase().includes('patreon')
        )
        .slice(0, 5)
    }

    return {
      title,
      author,
      description,
      transcript: transcript || '',
      chapters,
      transcriptKeyPoints,
      descriptionKeyPoints
    }
  } catch (error) {
    return {
      title: document.title,
      author: '',
      description: '',
      transcript: '',
      chapters: [],
      transcriptKeyPoints: []
    }
  }
}

// ---- UTILITAIRES ----

function detectContentType(url: string, title: string): import('@/types/academic').ContentType {
  if (url.includes('.pdf')) return 'pdf'
  if (url.includes('youtube.com') || url.includes('youtu.be')) return 'video'
  if (title.toLowerCase().includes('research') || 
      title.toLowerCase().includes('study') ||
      title.toLowerCase().includes('journal')) return 'research-paper'
  if (url.includes('docs.') || url.includes('documentation')) return 'documentation'
  if (url.includes('article') || url.includes('blog')) return 'article'
  
  return 'webpage'
}

keepAlive()