// 1.13.9 : les trois apparences du Carnet (demande de Brice du 04/12/2026,
// captures de référence Phantom et Glasp).
//
// - « panneau » : le panneau latéral du navigateur (comme avant, par défaut) ;
// - « compact » : un clic sur l'icône ouvre le popup d'action (environ
//   380 x 600), qui descend de l'icône. La même page que le panneau, en
//   mise en page étroite (`?mode=compact`) ;
// - « superpose » : un clic sur l'icône pose dans la page un conteneur fixé à
//   droite, sur toute la hauteur, par-dessus le contenu (content/carnet-superpose.ts).
//   Il contient la page du panneau dans une iframe (`?mode=superpose&onglet=<id>`).
//   Non déplaçable ; re-cliquer l'icône le ferme. Là où la page ne peut pas le
//   recevoir (pages du navigateur, boutiques d'extensions), le panneau latéral.
// - « fenetre » (demande de Brice du 11/12/2026) : la fenêtre détachée de la
//   1.13.6 revient comme 4e apparence, pour prendre des notes à côté d'une
//   application hors du navigateur. Une petite fenêtre à part (type popup)
//   que le membre place où il veut (`?mode=fenetre&fenetre=<id de la fenêtre
//   normale d'origine>`). Taille et position gardées ; l'icône, le raccourci,
//   le clic droit et la bulle la ramènent au premier plan au lieu d'en ouvrir
//   une seconde. Elle vise l'onglet actif de la dernière fenêtre normale.
//
// Le choix vit dans chrome.storage.local ; le service worker le relit à
// chaque réveil et pose le popup d'action en conséquence.
//
// Règles pures, testées dans tests/apparence.test.ts.

export type Apparence = 'panneau' | 'compact' | 'superpose' | 'fenetre'

export const APPARENCES: Apparence[] = ['panneau', 'compact', 'superpose', 'fenetre']
/** chrome.storage.local : l'apparence choisie. */
export const CLE_APPARENCE = 'carnet-apparence'
/** La page du Carnet, la même pour toutes les apparences. */
export const PAGE_CARNET = 'src/sidepanel/index.html'
export const PARAM_MODE = 'mode'
export const PARAM_ONGLET = 'onglet'
/** Fenêtre détachée : la fenêtre normale d'où elle a été ouverte. */
export const PARAM_FENETRE = 'fenetre'
export const LARGEUR_COMPACT = 380
export const HAUTEUR_COMPACT = 600
// 1.13.9, retouche : le superposé devient une carte flottante, comme Glasp sur YouTube
// (capture de référence de Brice, 04/12/2026) : 340 px de large (au plus la
// largeur de la page moins les marges), à 10 px du haut, de la droite et du
// bas, coins arrondis, ombre. Les mêmes valeurs sont écrites dans
// content/carnet-superpose.ts (le content script n'importe rien au runtime) ;
// tests/apparence.test.ts vérifie l'accord.
export const LARGEUR_SUPERPOSE = 340
export const MARGE_SUPERPOSE = 10
export const RAYON_SUPERPOSE = 12
// Effet vitre (Brice, 11/12/2026) : la carte se voit posée PAR-DESSUS la page.
// Flou et saturation de ce qu'il y a derrière, posés sur le conteneur dans la
// page hôte (content/carnet-superpose.ts, même accord vérifié par le test) ;
// les fonds de la page du Carnet passent à 85 % (clair) et 84 % (sombre)
// dans sidepanel/index.css.
export const FLOU_SUPERPOSE = 20
export const SATURATION_SUPERPOSE = 140

// ── 11/12/2026 : la fenêtre détachée, 4e apparence ───────────────────────────
// Mêmes clés que la 1.13.6 : une taille gardée à l'époque resservira.

/** chrome.storage.local : taille et position de la fenêtre détachée. */
export const CLE_GEOMETRIE = 'carnet-fenetre-detachee-geometrie'
/** chrome.storage.session : l'id de la fenêtre détachée ouverte. */
export const CLE_FENETRE_DETACHEE = 'carnet-fenetre-detachee-id'

export interface Geometrie { left?: number; top?: number; width: number; height: number }

export const GEOMETRIE_DEFAUT: Geometrie = { width: 420, height: 760 }
const LARGEUR_MIN = 300
const HAUTEUR_MIN = 360
const COTE_MAX = 10000

const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Une géométrie gardée, relue sans faire confiance au stockage. */
export function geometrieValide(v: unknown): Geometrie | null {
  if (!v || typeof v !== 'object') return null
  const g = v as Record<string, unknown>
  if (!nombre(g.width) || !nombre(g.height)) return null
  if (g.width < LARGEUR_MIN || g.height < HAUTEUR_MIN || g.width > COTE_MAX || g.height > COTE_MAX) return null
  const sortie: Geometrie = { width: Math.round(g.width), height: Math.round(g.height) }
  // Une position n'est gardée que si les deux coordonnées sont lisibles :
  // sinon Chrome place la fenêtre lui-même.
  if (nombre(g.left) && nombre(g.top) && Math.abs(g.left) <= COTE_MAX && Math.abs(g.top) <= COTE_MAX) {
    sortie.left = Math.round(g.left)
    sortie.top = Math.round(g.top)
  }
  return sortie
}

// ── 1.13.9, retouche : le menu d'apparence de l'en-tête ──────────────────────────────
// Un bouton visible dans l'en-tête du Carnet ouvre les choix ; le choix
// agit tout de suite : la nouvelle apparence s'ouvre, puis l'ancienne se
// ferme (lib/bascule-apparence.ts).

/** Les choix du menu, dans l'ordre, l'apparence de la page cochée. */
export function optionsMenuApparence(courante: Apparence): { apparence: Apparence; coche: boolean }[] {
  return APPARENCES.map(apparence => ({ apparence, coche: apparence === courante }))
}

/**
 * Le chemin d'une bascule d'une apparence vers une autre :
 * - `ouvrir` : `panneau` (sidePanel.open pendant le geste), `popup`
 *   (action.setPopup puis action.openPopup), `superpose` (le service worker
 *   pose le Carnet dans l'onglet visé), `fenetre` (le service worker ouvre la
 *   fenêtre détachée, ou ramène celle qui est ouverte) ;
 * - `fermer` : `fenetre` (window.close du panneau, du popup ou de la fenêtre
 *   détachée) ou `superpose`
 *   (la page hôte retire son conteneur).
 * Même apparence : `null`, rien à ouvrir ni à fermer.
 */
export interface CheminBascule {
  ouvrir: 'panneau' | 'popup' | 'superpose' | 'fenetre'
  fermer: 'fenetre' | 'superpose'
}

export function cheminBascule(depuis: Apparence, vers: Apparence): CheminBascule | null {
  if (depuis === vers) return null
  return {
    ouvrir: vers === 'compact' ? 'popup' : vers,
    fermer: depuis === 'superpose' ? 'superpose' : 'fenetre',
  }
}

/** Ce qui est stocké, relu prudemment : rien de lisible, le panneau latéral. */
export function lireApparence(v: unknown): Apparence {
  return APPARENCES.includes(v as Apparence) ? (v as Apparence) : 'panneau'
}

/** Ce que dit l'adresse de la page : quelle apparence, et quel onglet hôte (superposé). */
export function lireAdresse(search: string): { mode: Apparence; onglet: number | null } {
  const p = new URLSearchParams(search)
  const mode = lireApparence(p.get(PARAM_MODE))
  const brut = Number(p.get(PARAM_ONGLET))
  const onglet = mode === 'superpose' && Number.isInteger(brut) && brut > 0 ? brut : null
  return { mode, onglet }
}

/**
 * Le chemin de la page du Carnet pour une apparence (relatif à l'extension).
 * `cible` : l'onglet hôte (superposé) ou la fenêtre normale d'origine
 * (fenêtre détachée).
 */
export function adressePage(mode: Apparence, cible?: number | null): string {
  if (mode === 'panneau') return PAGE_CARNET
  const p = new URLSearchParams({ [PARAM_MODE]: mode })
  if (mode === 'superpose' && typeof cible === 'number') p.set(PARAM_ONGLET, String(cible))
  if (mode === 'fenetre' && typeof cible === 'number') p.set(PARAM_FENETRE, String(cible))
  return `${PAGE_CARNET}?${p.toString()}`
}

/** Fenêtre détachée : la fenêtre normale d'où elle vient, lue dans l'adresse (sinon null). */
export function lireFenetreSource(search: string): number | null {
  const p = new URLSearchParams(search)
  if (lireApparence(p.get(PARAM_MODE)) !== 'fenetre') return null
  const brut = Number(p.get(PARAM_FENETRE))
  return Number.isInteger(brut) && brut > 0 ? brut : null
}

/** Le popup d'action à poser : la page compacte, ou rien (l'icône ouvre alors le panneau ou la superposition). */
export function popupPourApparence(mode: Apparence): string {
  return mode === 'compact' ? adressePage('compact') : ''
}

/**
 * La page peut-elle recevoir le Carnet superposé ? Seulement une page web
 * (http, https), hors boutiques d'extensions où aucun script ne tourne.
 */
export function peutSuperposer(url: string | undefined): boolean {
  let u: URL
  try { u = new URL(url ?? '') } catch { return false }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
  const h = u.hostname.toLowerCase()
  if (h === 'chromewebstore.google.com' || h === 'microsoftedge.microsoft.com') return false
  if (h === 'chrome.google.com' && u.pathname.startsWith('/webstore')) return false
  return true
}
