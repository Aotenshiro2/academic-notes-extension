// 1.13.9 : le Carnet « Superposé à droite » (lib/apparence.ts). Comme Glasp
// sur YouTube : un conteneur fixé à droite de la page, par-dessus le contenu,
// avec une croix. Il ne se déplace pas et ne pousse pas la page.
// 1.13.9, retouche : une carte flottante comme Glasp (retour de Brice : la 1.13.9,
// collée bord à bord sur toute la hauteur, mordait sur les graphiques) :
// 340 px, à 10 px du haut, de la droite et du bas, coins arrondis, ombre.
// Mêmes valeurs que lib/apparence.ts (LARGEUR, MARGE, RAYON_SUPERPOSE),
// vérifiées par tests/apparence.test.ts.
//
// Importé par le SEUL content script (script classique) : Vite le fond dedans.
// Aucun import runtime ici, seulement des `import type`.
//
// Le conteneur vit dans un Shadow DOM fermé (la page ne le style pas et ne le
// lit pas) et porte la page du Carnet dans une iframe. Son adresse et ses
// textes viennent du service worker, qui connaît l'onglet et la langue.

export interface DemandeSuperpose {
  type: 'CARNET_SUPERPOSE'
  /** basculer : l'icône (ouvre ou ferme) ; ouvrir : la bulle, le menu, le raccourci ; fermer : la croix de l'en-tête du Carnet. */
  action: 'basculer' | 'ouvrir' | 'fermer'
  adresse?: string
  titre?: string
  largeur?: number
}

const ID_HOTE = 'carnet-du-trader-superpose'
const LARGEUR = 340
const MARGE = 10
const RAYON = 12
// Effet vitre (Brice, 11/12) : la carte montre qu'elle est posée par-dessus la
// page. Le flou est posé ICI, sur le conteneur : un backdrop-filter dans
// l'iframe ne voit pas la page hôte. L'iframe est transparente et la page du
// Carnet peint ses fonds à 85 % (clair) ou 84 % (sombre) : sidepanel/index.css,
// html.apparence-superpose.
const FLOU = 20
const SATURATION = 140
const VITRE = `blur(${FLOU}px) saturate(${SATURATION}%)`
const BORDURE = '1px solid rgba(255,255,255,.28)'
const OMBRE = '0 8px 32px rgba(0,0,0,.35), 0 0 0 1px rgba(0,0,0,.08)'
let hote: HTMLElement | null = null

function estOuvert(): boolean {
  return !!hote && document.documentElement.contains(hote)
}

function fermerSuperpose(): void {
  hote?.remove()
  hote = null
}

// Plus de barre ni de croix ici : la croix est dans l'en-tête du Carnet
// (Header.tsx, mode superpose), qui envoie `fermer` à cette page.
function ouvrirSuperpose(d: DemandeSuperpose): void {
  if (!d.adresse) return
  const conteneur = document.createElement('div')
  conteneur.id = ID_HOTE
  conteneur.style.cssText = [
    'all: initial', 'position: fixed', `top: ${MARGE}px`, `right: ${MARGE}px`, `bottom: ${MARGE}px`, 'left: auto',
    `width: min(${Math.round(d.largeur ?? LARGEUR)}px, calc(100vw - ${2 * MARGE}px))`, 'height: auto',
    'box-sizing: border-box', `border: ${BORDURE}`,
    `border-radius: ${RAYON}px`, 'overflow: hidden', `box-shadow: ${OMBRE}`, 'background: transparent',
    `backdrop-filter: ${VITRE}`, `-webkit-backdrop-filter: ${VITRE}`,
    'z-index: 2147483647', 'display: block',
  ].map(r => `${r} !important`).join('; ')
  const racine = conteneur.attachShadow({ mode: 'closed' })

  const style = document.createElement('style')
  style.textContent = `
    .cadre { position: absolute; inset: 0; display: flex; flex-direction: column;
      border-radius: ${RAYON}px; overflow: hidden; }
    iframe { flex: 1 1 auto; display: block; width: 100%; height: 100%; border: 0;
      border-radius: ${RAYON}px; background: transparent; color-scheme: normal; }
  `
  const cadre = document.createElement('div')
  cadre.className = 'cadre'
  const cadreCarnet = document.createElement('iframe')
  cadreCarnet.src = d.adresse
  cadreCarnet.title = d.titre ?? 'Le Carnet du Trader'
  // Fond transparent : la vitre du conteneur se voit à travers la page du Carnet
  cadreCarnet.setAttribute('allowtransparency', 'true')
  // La dictée et le presse-papiers du Carnet marchent aussi dans la page
  cadreCarnet.allow = 'microphone; clipboard-read; clipboard-write'
  cadre.append(cadreCarnet)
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
