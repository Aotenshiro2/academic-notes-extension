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
//
// Le choix vit dans chrome.storage.local ; le service worker le relit à
// chaque réveil et pose le popup d'action en conséquence.
//
// Règles pures, testées dans tests/apparence.test.ts.

export type Apparence = 'panneau' | 'compact' | 'superpose'

export const APPARENCES: Apparence[] = ['panneau', 'compact', 'superpose']
/** chrome.storage.local : l'apparence choisie. */
export const CLE_APPARENCE = 'carnet-apparence'
/** La page du Carnet, la même pour les trois apparences. */
export const PAGE_CARNET = 'src/sidepanel/index.html'
export const PARAM_MODE = 'mode'
export const PARAM_ONGLET = 'onglet'
export const LARGEUR_COMPACT = 380
export const HAUTEUR_COMPACT = 600
export const LARGEUR_SUPERPOSE = 400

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

/** Le chemin de la page du Carnet pour une apparence (relatif à l'extension). */
export function adressePage(mode: Apparence, onglet?: number | null): string {
  if (mode === 'panneau') return PAGE_CARNET
  const p = new URLSearchParams({ [PARAM_MODE]: mode })
  if (mode === 'superpose' && typeof onglet === 'number') p.set(PARAM_ONGLET, String(onglet))
  return `${PAGE_CARNET}?${p.toString()}`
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
