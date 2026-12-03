// « Capturer mes UT » (1.14.1) : côté page. Le panneau ouvre un port
// (chrome.tabs.connect, nom NOM_PORT_UT) ; la page lui renvoie ce que le
// graphique affiche (symbole, intervalle) à l'ouverture, puis à chaque
// changement vu dans la barre d'intervalles, la légende ou le titre.
//
// Lecture seule : un MutationObserver, aucun clic, aucun événement envoyé à la
// page, rien de changé sur le graphique (promesse faite au Store). Pas de
// minuterie périodique : on suit les changements de la page. Le suivi s'arrête
// quand le panneau ferme le port (fin des 2 minutes, « Arrêter », panneau
// fermé), et de lui-même au bout de SUIVI_MAX_MS au cas où.
//
// Script classique (voir content-script.ts) : aucun import runtime ici.

export const NOM_PORT_UT = 'carnet-suivre-ut'
/** Filet : le suivi ne dure jamais plus que la fenêtre de 2 minutes et un peu de marge. */
const SUIVI_MAX_MS = 3 * 60_000

export interface LectureUTPage<P> {
  type: 'lecture'
  page: P | null
  titre: string
  url: string
}

export function brancherSuiviUT<P>(lire: () => P | null): void {
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== NOM_PORT_UT) return
    let fini = false
    let derniere = ''
    const observateurs: MutationObserver[] = []

    const envoyer = () => {
      if (fini) return
      const page = /(^|\.)tradingview\.com$/i.test(location.hostname) ? lire() : null
      const titre = document.title
      // Le titre change à chaque cotation (« NQ1! 21 052,25 ... ») : seul son
      // premier mot, le symbole, compte pour dire qu'une UT a changé.
      const cle = JSON.stringify([page, titre.trim().split(/\s+/)[0] ?? '', location.href])
      if (cle === derniere) return
      derniere = cle
      const lecture: LectureUTPage<P> = { type: 'lecture', page, titre, url: location.href }
      try { port.postMessage(lecture) } catch { arreter() }
    }

    const observer = (cible: Node | null | undefined, options: MutationObserverInit) => {
      if (!cible) return
      const o = new MutationObserver(envoyer)
      o.observe(cible, options)
      observateurs.push(o)
    }

    function arreter() {
      if (fini) return
      fini = true
      for (const o of observateurs) o.disconnect()
      clearTimeout(filet)
    }

    const tout: MutationObserverInit = { subtree: true, childList: true, characterData: true, attributes: true }
    const barre = document.querySelector('#header-toolbar-intervals')
    observer(barre, tout)
    observer(document.querySelector('#header-toolbar-symbol-search'), tout)
    observer(document.querySelector('head > title') ?? document.head, { subtree: true, childList: true, characterData: true })
    // Sans barre d'intervalles (mise en page inconnue) : la légende peut être
    // recréée, on suit donc la page entière ; `envoyer` ne poste qu'un vrai changement.
    if (!barre) observer(document.body, { subtree: true, childList: true, characterData: true })

    const filet = setTimeout(() => { arreter(); try { port.disconnect() } catch { /* déjà fermé */ } }, SUIVI_MAX_MS)
    port.onDisconnect.addListener(arreter)
    envoyer()
  })
}
