// 1.13.9, retouche (#294768) : un nouveau clic sur l'icône referme le Carnet ouvert.
// Le panneau latéral dit au service worker qu'il est ouvert, et dans quelle
// fenêtre, par un port (chrome.runtime.connect) : le port qui se coupe dit
// qu'il s'est fermé. Tant qu'un panneau est ouvert, le service worker reçoit
// le clic sur l'icône (action.onClicked) et le referme : chrome.sidePanel.close
// si le navigateur l'offre (Chrome 141 et plus), sinon le message `fermer`
// ci-dessous, qui fait window.close(). Sans panneau ouvert, le navigateur
// ouvre le panneau lui-même (openPanelOnActionClick), comme avant.
//
// Seulement dans le vrai panneau latéral : une page du Carnet ouverte dans un
// onglet a un onglet (tabs.getCurrent), le panneau n'en a pas.

export const PORT_PANNEAU = 'carnet-panneau'

export async function signalerPanneauOuvert(): Promise<void> {
  try {
    if (await chrome.tabs.getCurrent()) return
    const windowId = (await chrome.windows.getCurrent()).id
    if (typeof windowId !== 'number') return
    const relier = () => {
      const port = chrome.runtime.connect({ name: PORT_PANNEAU })
      port.postMessage({ type: 'panneau-ouvert', windowId })
      port.onMessage.addListener((m: { type?: string }) => { if (m?.type === 'fermer') window.close() })
      // Le service worker s'est endormi ou relancé : on se redéclare
      port.onDisconnect.addListener(() => { setTimeout(relier, 1000) })
    }
    relier()
  } catch (error) {
    console.warn('[Panneau] Présence non signalée :', error)
  }
}
