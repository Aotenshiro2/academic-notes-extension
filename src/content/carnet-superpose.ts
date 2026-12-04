// 1.13.9 : le Carnet « Superposé à droite » (lib/apparence.ts). Comme Glasp
// sur YouTube : un conteneur fixé à droite de la page, sur toute la hauteur,
// par-dessus le contenu, avec une croix. Il ne se déplace pas.
//
// Importé par le SEUL content script (script classique) : Vite le fond dedans.
// Aucun import runtime ici, seulement des `import type`.
//
// Le conteneur vit dans un Shadow DOM fermé (la page ne le style pas et ne le
// lit pas) et porte la page du Carnet dans une iframe. Son adresse et ses
// textes viennent du service worker, qui connaît l'onglet et la langue.

export interface DemandeSuperpose {
  type: 'CARNET_SUPERPOSE'
  /** basculer : l'icône (ouvre ou ferme) ; ouvrir : la bulle, le menu, le raccourci ; fermer. */
  action: 'basculer' | 'ouvrir' | 'fermer'
  adresse: string
  titre: string
  fermer: string
  largeur: number
}

const ID_HOTE = 'carnet-du-trader-superpose'
let hote: HTMLElement | null = null

function estOuvert(): boolean {
  return !!hote && document.documentElement.contains(hote)
}

function fermerSuperpose(): void {
  hote?.remove()
  hote = null
}

function ouvrirSuperpose(d: DemandeSuperpose): void {
  const conteneur = document.createElement('div')
  conteneur.id = ID_HOTE
  conteneur.style.cssText = [
    'all: initial', 'position: fixed', 'top: 0', 'right: 0', 'bottom: 0',
    `width: ${Math.max(300, Math.round(d.largeur))}px`, 'max-width: 100vw', 'height: 100vh',
    'z-index: 2147483647', 'display: block',
  ].map(r => `${r} !important`).join('; ')
  const racine = conteneur.attachShadow({ mode: 'closed' })

  const style = document.createElement('style')
  style.textContent = `
    .cadre { position: absolute; inset: 0; display: flex; flex-direction: column; background: #fff;
      border-left: 1px solid rgba(0,0,0,.12); box-shadow: -8px 0 28px rgba(0,0,0,.22);
      font: 500 13px/1 system-ui, -apple-system, "Segoe UI", sans-serif; color: #1f2937; }
    .barre { flex: 0 0 auto; height: 32px; display: flex; align-items: center; justify-content: space-between;
      padding: 0 6px 0 12px; background: #f8fafc; border-bottom: 1px solid rgba(0,0,0,.08); }
    .titre { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .fermer { all: unset; cursor: pointer; width: 26px; height: 26px; display: grid; place-items: center;
      border-radius: 6px; font-size: 18px; line-height: 1; color: #475569; }
    .fermer:hover, .fermer:focus-visible { background: rgba(0,0,0,.08); color: #111827; }
    iframe { flex: 1 1 auto; width: 100%; border: 0; background: #fff; }
  `
  const cadre = document.createElement('div')
  cadre.className = 'cadre'
  const barre = document.createElement('div')
  barre.className = 'barre'
  const titre = document.createElement('span')
  titre.className = 'titre'
  titre.textContent = d.titre
  const fermer = document.createElement('button')
  fermer.className = 'fermer'
  fermer.type = 'button'
  fermer.textContent = '×'
  fermer.title = d.fermer
  fermer.setAttribute('aria-label', d.fermer)
  fermer.addEventListener('click', fermerSuperpose)
  barre.append(titre, fermer)
  const cadreCarnet = document.createElement('iframe')
  cadreCarnet.src = d.adresse
  cadreCarnet.title = d.titre
  // La dictée et le presse-papiers du Carnet marchent aussi dans la page
  cadreCarnet.allow = 'microphone; clipboard-read; clipboard-write'
  cadre.append(barre, cadreCarnet)
  racine.append(style, cadre)

  document.documentElement.appendChild(conteneur)
  hote = conteneur
}

/** Rend vrai si le Carnet est ouvert dans la page après la demande. */
export function demandeSuperpose(d: DemandeSuperpose): boolean {
  if (window.top !== window) return false
  if (estOuvert()) {
    if (d.action === 'ouvrir') { hote!.style.setProperty('visibility', 'visible', 'important'); return true }
    fermerSuperpose()
    return false
  }
  if (d.action === 'fermer') return false
  ouvrirSuperpose(d)
  return true
}

/**
 * Le Carnet capture la page : il se retire le temps de la photo. La réponse
 * part après deux images, quand le retrait est peint.
 */
export function voilerSuperpose(masquer: boolean): Promise<void> {
  if (!estOuvert()) return Promise.resolve()
  hote!.style.setProperty('visibility', masquer ? 'hidden' : 'visible', 'important')
  if (!masquer) return Promise.resolve()
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}
