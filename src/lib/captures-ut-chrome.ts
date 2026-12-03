import storage from './storage'
import { compressImage } from './image-utils'
import { ongletCible } from './fenetre-detachee'
import { REDUCTION_CAPTURE, estTradingView, type GraphiqueLu } from './capture-graphique.ts'

/**
 * « Capturer mes UT » (1.14.1) : le câblage Chrome. Trouver le graphique
 * TradingView du membre, prendre une capture de ce qu'il affiche, la ranger
 * dans la note. Jamais un clic, jamais un changement de symbole ou d'UT : le
 * Carnet regarde l'écran, il ne touche pas au graphique.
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
): Promise<string | null> {
  if (!(await toujoursVisible(o))) return null
  const brute = await chrome.tabs.captureVisibleTab(o.windowId, { format: 'jpeg', quality: 90 })
  if (!encoreAffichee() || !(await toujoursVisible(o))) return null
  const image = await compressImage(brute, {
    maxWidth: REDUCTION_CAPTURE.largeur, maxHeight: 100_000, quality: REDUCTION_CAPTURE.qualite, format: 'jpeg',
  })
  const note = await storage.getNote(noteId)
  const ancre = apres && (note?.messages ?? []).some(m => m.id === apres) ? apres : null
  return storage.addMessageToNote(noteId, {
    type: 'image',
    content: image,
    captureUT: true,
    uniteTemps: g.uniteTemps,
    metadata: { alt: legende, sourceUrl: g.url, sourceTitle: g.titre },
  }, ancre ? { afterMessageId: ancre } : undefined)
}
