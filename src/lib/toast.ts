// Notifications in-app qui remplacent les alert() natifs. Chrome permet de
// supprimer les boîtes de dialogue d'une page (« ne plus afficher ce type de
// boîte ») : chez un élève qui a coché ça, tous les alert() deviennent
// silencieux — le message d'erreur n'existe plus. Même racine que le bug des
// confirm() (réglé par ConfirmDialog). Ici pas d'action à bloquer, un toast
// suffit. Module impératif sans provider : utilisable depuis le sidepanel ET
// le fullscreen sans câblage React.

import { cleDuTexte } from './i18n'
import { lieuDeLaPage, noterErreur } from './diagnostic-traces'

type ToastKind = 'success' | 'error' | 'info'

// 1.14.4 : deux piles. Les toasts courts restent en bas ; ceux qui portent un
// bouton (12 s) montent en haut du panneau, sous l'en-tête : en bas, ils
// recouvraient les boutons Démo, Réel et Ajouter de la carte des trades.
const piles: { bas: HTMLDivElement | null; haut: HTMLDivElement | null } = { bas: null, haut: null }

function getContainer(ou: 'bas' | 'haut' = 'bas'): HTMLDivElement {
  const existant = piles[ou]
  if (existant && document.body.contains(existant)) return existant
  const pile = document.createElement('div')
  pile.className =
    `fixed ${ou === 'haut' ? 'top-12' : 'bottom-16'} left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center gap-2 pointer-events-none`
  document.body.appendChild(pile)
  piles[ou] = pile
  return pile
}

/** Un bouton sous le message (1.13.3, la porte vers le Max). */
export type ActionToast = { label: string; onClick: () => void }

/** Une action ou plusieurs (04/12/2026 : « Capturer mes UT » et « Lancer ma routine » au lancement d'un trade). */
export function listeActions(action: ActionToast | ActionToast[] | undefined): ActionToast[] {
  if (!action) return []
  return (Array.isArray(action) ? action : [action]).filter(a => a && a.label)
}

function show(kind: ToastKind, message: string, durationMs: number, actions: ActionToast[] = []) {
  const tone =
    kind === 'error'
      ? 'border-red-500/40 text-red-600 dark:text-red-400'
      : kind === 'success'
        ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
        : 'border-border text-foreground'

  const el = document.createElement('div')
  el.className = `pointer-events-auto max-w-[320px] px-3 py-2 rounded-lg border bg-card shadow-lg text-sm leading-snug cursor-pointer transition-opacity duration-300 ${tone}`
  if (actions.length) {
    const texte = document.createElement('span')
    texte.textContent = message
    // Les boutons côte à côte, et à la ligne si le panneau est étroit.
    const rangee = document.createElement('div')
    rangee.className = 'mt-1.5 flex flex-wrap gap-x-3 gap-y-1'
    for (const action of actions) {
      const bouton = document.createElement('button')
      bouton.type = 'button'
      bouton.className = 'text-left font-semibold underline underline-offset-2'
      bouton.setAttribute('data-toast-action', '')
      bouton.textContent = action.label
      // Le clic remonte ensuite au toast, qui se ferme.
      bouton.addEventListener('click', () => action.onClick())
      rangee.append(bouton)
    }
    el.append(texte, rangee)
  } else {
    el.textContent = message
  }
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status')
  getContainer(actions.length ? 'haut' : 'bas').appendChild(el)

  let removed = false
  const remove = () => {
    if (removed) return
    removed = true
    el.style.opacity = '0'
    setTimeout(() => el.remove(), 300)
  }
  const timer = setTimeout(remove, durationMs)
  el.addEventListener('click', () => {
    clearTimeout(timer)
    remove()
  })
}

export const toast = {
  success: (message: string) => show('success', message, 4000),
  info: (message: string) => show('info', message, 4000),
  // Les erreurs restent plus longtemps : c'est le seul canal restant.
  // Le diagnostic (1.8.14) garde la CLÉ du message affiché, jamais son texte.
  error: (message: string) => {
    show('error', message, 7000)
    noterErreur(lieuDeLaPage(), 'toast', { code: cleDuTexte(message) })
  },
  /** Un message et son bouton (ou ses boutons) : il reste 12 s, le temps de lire et de choisir. */
  avecAction: (kind: 'info' | 'error', message: string, action: ActionToast | ActionToast[]) => show(kind, message, 12000, listeActions(action)),
}
