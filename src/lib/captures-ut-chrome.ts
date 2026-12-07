import storage from './storage'
import { compressImage } from './image-utils'
import { estSuperpose, ongletCible } from './onglet-cible'
import { REDUCTION_CAPTURE, estTradingView, lireGraphique, type GraphiqueLu, type PageLue } from './capture-graphique.ts'
import {
  DELAI_MAX_UT_MS, RENDU_UT_MS, etiquettesDisposition, valeurTradingView, type CadreEtiquete, type CadreLu,
} from './captures-ut-modes.ts'

/** Un message au content script du cadre principal de l'onglet, avec un délai au bout duquel on renonce. */
function envoyerUneFois<T>(tabId: number, message: Record<string, unknown>, delaiMs: number): Promise<{ absent: boolean; reponse: T | null }> {
  return new Promise(resolve => {
    let fini = false
    const finir = (absent: boolean, v: T | null) => { if (!fini) { fini = true; resolve({ absent, reponse: v }) } }
    const minuteur = setTimeout(() => finir(false, null), delaiMs)
    try {
      chrome.tabs.sendMessage(tabId, message, { frameId: 0 }, (reponse: T | undefined) => {
        clearTimeout(minuteur)
        if (chrome.runtime.lastError) finir(true, null)
        else finir(false, reponse ?? null)
      })
    } catch {
      clearTimeout(minuteur)
      finir(true, null)
    }
  })
}

/**
 * Un message au content script du cadre du haut. Absent (extension rechargée
 * ou mise à jour sans recharger l'onglet : l'ancien script ne répond plus),
 * le service worker le pose et on redemande une fois (07/12/2026,
 * « Capturer mes UT » refusait de démarrer : UT de départ illisible).
 */
async function messagePagePrincipale<T>(tabId: number, message: Record<string, unknown>, delaiMs: number): Promise<T | null> {
  const premier = await envoyerUneFois<T>(tabId, message, delaiMs)
  if (!premier.absent) return premier.reponse
  try {
    const r = await chrome.runtime.sendMessage({ type: 'POSER_CONTENT_SCRIPT', tabId }) as { ok?: boolean } | undefined
    if (!r?.ok) return null
  } catch {
    return null
  }
  return (await envoyerUneFois<T>(tabId, message, delaiMs)).reponse
}

/** Ce que le graphique de l'onglet affiche maintenant (symbole, UT normalisée). null si rien n'est lisible. */
export async function lireUTAffichee(o: OngletSuivi): Promise<GraphiqueLu | null> {
  try {
    const onglet = await chrome.tabs.get(o.tabId)
    const page = await messagePagePrincipale<PageLue>(o.tabId, { type: 'LIRE_GRAPHIQUE_TV' }, 1500)
    return lireGraphique({ tabId: o.tabId, windowId: o.windowId, url: onglet.url, titre: onglet.title, page })
  } catch {
    return null
  }
}

/**
 * Mode C : passe le graphique sur l'UT `norme` (menu d'intervalle de la page,
 * content/changer-ut-page.ts), attend son rendu, puis relit la page : true
 * seulement si le graphique affiche bien cette UT et le même symbole.
 */
export async function changerUT(o: OngletSuivi, norme: string, symbole: string): Promise<boolean> {
  const valeur = valeurTradingView(norme)
  if (!valeur) return false
  const r = await messagePagePrincipale<{ ok?: boolean }>(
    o.tabId, { type: 'CHANGER_UT_TV', valeur, renduMs: RENDU_UT_MS, maxMs: DELAI_MAX_UT_MS }, DELAI_MAX_UT_MS + RENDU_UT_MS + 4000,
  )
  if (!r?.ok) return false
  const g = await lireUTAffichee(o)
  return !!g && g.uniteTemps === norme && g.symbole === symbole
}

/** Mode B : les cadres de la disposition et la largeur de la page (px CSS). */
export async function lireDisposition(o: OngletSuivi): Promise<{ largeurPage: number; cadres: CadreLu[] } | null> {
  return messagePagePrincipale(o.tabId, { type: 'LIRE_DISPOSITION_TV' }, 1500)
}

/** Superposé : le Carnet se retire de la page le temps de la capture, pour ne pas se photographier lui-même. */
async function voiler(o: OngletSuivi, masquer: boolean): Promise<void> {
  if (!estSuperpose()) return
  await messagePagePrincipale(o.tabId, { type: 'CARNET_SUPERPOSE_VOILE', masquer }, 800)
}

async function prendreEcran(o: OngletSuivi): Promise<string> {
  await voiler(o, true)
  try {
    return await chrome.tabs.captureVisibleTab(o.windowId, { format: 'jpeg', quality: 90 })
  } finally {
    void voiler(o, false)
  }
}

/** Mode B : pose le nom de l'UT en haut à gauche de chaque cadre, sur l'image même. */
async function etiqueterImage(image: string, cadres: CadreEtiquete[], largeurPage: number): Promise<string> {
  const img = new Image()
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('image illisible')); img.src = image })
  const toile = document.createElement('canvas')
  toile.width = img.naturalWidth
  toile.height = img.naturalHeight
  const ctx = toile.getContext('2d')
  if (!ctx) return image
  ctx.drawImage(img, 0, 0)
  const echelle = largeurPage > 0 ? img.naturalWidth / largeurPage : 1
  const taille = Math.max(14, Math.round(18 * echelle))
  ctx.font = `bold ${taille}px system-ui, sans-serif`
  ctx.textBaseline = 'top'
  for (const e of etiquettesDisposition(cadres, largeurPage, img.naturalWidth)) {
    const pad = Math.round(taille * 0.35)
    const l = ctx.measureText(e.texte).width + pad * 2
    ctx.fillStyle = 'rgba(14, 116, 144, 0.92)'
    ctx.fillRect(e.x, e.y, l, taille + pad * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(e.texte, e.x + pad, e.y + pad)
  }
  return toile.toDataURL('image/jpeg', 0.9)
}

/**
 * Mode B : une seule capture de la disposition, chaque cadre étiqueté par son
 * UT sur l'image, la liste des UT dans la légende. Rend l'id du bloc, ou null.
 */
export async function capturerDisposition(
  noteId: string, o: OngletSuivi, g: GraphiqueLu, cadres: CadreEtiquete[], largeurPage: number, legende: string,
  rangement: RangementCapture = {},
): Promise<string | null> {
  if (!(await toujoursVisible(o))) return null
  const brute = await prendreEcran(o)
  let etiquetee = brute
  try { etiquetee = await etiqueterImage(brute, cadres, largeurPage) } catch { /* l'image sans étiquettes, la légende dit les UT */ }
  const image = await compressImage(etiquetee, {
    maxWidth: REDUCTION_CAPTURE.largeur, maxHeight: 100_000, quality: REDUCTION_CAPTURE.qualite, format: 'jpeg',
  })
  const ancre = await ancreValide(noteId, rangement.apres ?? null)
  return storage.addMessageToNote(noteId, {
    type: 'image',
    content: image,
    captureUT: true,
    uniteTemps: null,
    ...(rangement.etape ? { etapeRoutine: rangement.etape } : {}),
    metadata: { alt: legende, sourceUrl: g.url, sourceTitle: g.titre },
  }, ancre ? { afterMessageId: ancre } : undefined)
}

/** Où ranger une capture : après quel bloc, et sous quelle étape de la routine. */
export interface RangementCapture {
  apres?: string | null
  etape?: string | null
}

/** Le bloc d'ancrage existe-t-il toujours dans la note ? Sinon la capture va en fin de note. */
async function ancreValide(noteId: string, apres: string | null): Promise<string | null> {
  if (!apres) return null
  const note = await storage.getNote(noteId)
  return (note?.messages ?? []).some(m => m.id === apres) ? apres : null
}

/**
 * Routine top-down, étape sans UT (« News du jour ») : une capture de la page
 * que le membre regarde (le calendrier économique, par exemple), rangée dans
 * la planche sous le nom de l'étape. Rend l'id du bloc, ou null.
 */
export async function capturerPageOuverte(noteId: string, legende: string, rangement: RangementCapture = {}): Promise<string | null> {
  const cible = await ongletCible().catch(() => null)
  if (!cible || typeof cible.id !== 'number') return null
  const o = { tabId: cible.id, windowId: cible.windowId }
  let brute: string
  try { brute = await prendreEcran(o) } catch { return null }
  const image = await compressImage(brute, {
    maxWidth: REDUCTION_CAPTURE.largeur, maxHeight: 100_000, quality: REDUCTION_CAPTURE.qualite, format: 'jpeg',
  })
  const ancre = await ancreValide(noteId, rangement.apres ?? null)
  return storage.addMessageToNote(noteId, {
    type: 'image',
    content: image,
    captureUT: true,
    uniteTemps: null,
    ...(rangement.etape ? { etapeRoutine: rangement.etape } : {}),
    metadata: { alt: legende, sourceUrl: cible.url, sourceTitle: cible.title },
  }, ancre ? { afterMessageId: ancre } : undefined)
}

/**
 * « Capturer mes UT » (1.13.7) : le câblage Chrome. Trouver le graphique
 * TradingView du membre, prendre une capture de ce qu'il affiche, la ranger
 * dans la note. Modes A et B : jamais un clic, le Carnet regarde l'écran.
 * Mode C (04/12/2026, choix du membre dans les réglages) : le Carnet change
 * l'UT du graphique, et rien d'autre (ni symbole, ni dessins, ni ordre), puis
 * remet l'UT de départ.
 */

/** L'onglet suivi : son id, sa fenêtre. */
export interface OngletSuivi {
  tabId: number
  windowId: number
}

/**
 * Le graphique à suivre : l'onglet que vise le Carnet s'il est sur
 * TradingView (la fenêtre du panneau, ou la dernière fenêtre normale pour la
 * fenêtre détachée) ; sinon l'onglet actif de TradingView d'une fenêtre non
 * réduite, celle au premier plan d'abord. null : aucun TradingView à l'écran.
 */
export async function trouverGraphique(): Promise<OngletSuivi | null> {
  try {
    const cible = await ongletCible()
    if (cible && typeof cible.id === 'number' && estTradingView(cible.url)) return { tabId: cible.id, windowId: cible.windowId }
  } catch { /* on cherche ailleurs */ }
  try {
    const [onglets, fenetres] = await Promise.all([
      chrome.tabs.query({ url: ['*://*.tradingview.com/*'], active: true }),
      chrome.windows.getAll({}),
    ])
    const parId = new Map(fenetres.map(f => [f.id, f]))
    const vus = onglets
      .filter(o => typeof o.id === 'number' && estTradingView(o.url) && parId.get(o.windowId)?.state !== 'minimized')
      .sort((a, b) => Number(!!parId.get(b.windowId)?.focused) - Number(!!parId.get(a.windowId)?.focused))
    return vus[0] ? { tabId: vus[0].id!, windowId: vus[0].windowId } : null
  } catch {
    return null
  }
}

/** L'onglet suivi est-il toujours l'onglet visible de sa fenêtre ? Sinon la capture montrerait autre chose. */
async function toujoursVisible(o: OngletSuivi): Promise<boolean> {
  try {
    const onglet = await chrome.tabs.get(o.tabId)
    return !!onglet.active && onglet.windowId === o.windowId && estTradingView(onglet.url)
  } catch {
    return false
  }
}

/**
 * Capture l'UT affichée et la range dans la note : un bloc image, l'UT
 * normalisée dans `uniteTemps` (le Journal s'en sert pour le HTF et le LTF),
 * la légende sous l'image. La première capture va en fin de note, les
 * suivantes juste après la précédente (`apres`) : elles restent ensemble et
 * dans l'ordre. Le bloc se rattache au trade en cours s'il y en a un (règle
 * du stockage). `encoreAffichee` est relue après la prise : si le membre a
 * changé d'UT entre-temps, l'image est jetée. Rend l'id du bloc, ou null.
 */
export async function capturerUT(
  noteId: string,
  o: OngletSuivi,
  g: GraphiqueLu,
  legende: string,
  apres: string | null,
  encoreAffichee: () => boolean,
  etape: string | null = null,
): Promise<string | null> {
  if (!(await toujoursVisible(o))) return null
  const brute = await prendreEcran(o)
  if (!encoreAffichee() || !(await toujoursVisible(o))) return null
  const image = await compressImage(brute, {
    maxWidth: REDUCTION_CAPTURE.largeur, maxHeight: 100_000, quality: REDUCTION_CAPTURE.qualite, format: 'jpeg',
  })
  const ancre = await ancreValide(noteId, apres)
  return storage.addMessageToNote(noteId, {
    type: 'image',
    content: image,
    captureUT: true,
    uniteTemps: g.uniteTemps,
    ...(etape ? { etapeRoutine: etape } : {}),
    metadata: { alt: legende, sourceUrl: g.url, sourceTitle: g.titre },
  }, ancre ? { afterMessageId: ancre } : undefined)
}
