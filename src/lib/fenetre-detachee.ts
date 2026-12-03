// 1.13.7 : « Détacher » le Carnet dans une fenêtre à part (#294729 à #294731).
//
// Par défaut, rien ne change : le Carnet vit dans le panneau latéral. Le bouton
// « Détacher » de l'en-tête l'ouvre dans une petite fenêtre (type popup) que le
// membre place où il veut, sur un second écran par exemple. La même page
// (src/sidepanel/index.html) y tourne, avec `?detache=1&fenetre=<id>`.
//
// Le point délicat : dans la fenêtre détachée, « l'onglet actif de la fenêtre
// courante » est la fenêtre du Carnet elle-même, pas la page du membre. Tout ce
// qui vise l'onglet courant passe donc par `ongletCible()` / `fenetreCible()` :
// - dans le panneau latéral, c'est exactement l'ancien appel
//   (`{ active: true, currentWindow: true }`), rien ne bouge ;
// - dans la fenêtre détachée, c'est l'onglet actif de la DERNIÈRE fenêtre
//   normale du navigateur qui a eu le focus, suivie tant que la fenêtre vit.
//
// Limite assumée : Chrome ne laisse pas une extension garder sa fenêtre
// au-dessus des autres.

/** Taille et position de la fenêtre détachée (chrome.storage.local). */
export const CLE_GEOMETRIE = 'carnet-fenetre-detachee-geometrie'
/** L'id de la fenêtre détachée ouverte (chrome.storage.session). */
export const CLE_FENETRE_DETACHEE = 'carnet-fenetre-detachee-id'
export const PARAM_DETACHE = 'detache'
export const PARAM_FENETRE = 'fenetre'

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

/** Ce que dit l'adresse de la page : fenêtre détachée ? Et de quelle fenêtre vient-elle ? */
export function lireAdresse(search: string): { detache: boolean; fenetre: number | null } {
  const p = new URLSearchParams(search)
  const detache = p.get(PARAM_DETACHE) === '1'
  const brut = Number(p.get(PARAM_FENETRE))
  const fenetre = detache && Number.isInteger(brut) && brut > 0 ? brut : null
  return { detache, fenetre }
}

/** L'adresse de la page du Carnet pour la fenêtre détachée. */
export function adresseDetachee(base: string, fenetre: number | null): string {
  const p = new URLSearchParams({ [PARAM_DETACHE]: '1' })
  if (fenetre !== null) p.set(PARAM_FENETRE, String(fenetre))
  return `${base}?${p.toString()}`
}

// ---------------------------------------------------------------------------
// Ce qui suit touche à chrome.* et ne tourne que dans les pages de l'extension.

const adresse = typeof location !== 'undefined' ? lireAdresse(location.search) : { detache: false, fenetre: null }
/** La dernière fenêtre normale (la page du membre), connue de la fenêtre détachée. */
let fenetreNormale: number | null = adresse.fenetre

/** Vrai dans la fenêtre détachée, faux dans le panneau latéral et le plein écran. */
export function estDetache(): boolean {
  return adresse.detache
}

async function fenetreNormaleExiste(id: number): Promise<boolean> {
  try {
    const w = await chrome.windows.get(id)
    return w.type === 'normal'
  } catch {
    return false
  }
}

/**
 * La fenêtre que visent les fonctions du Carnet : `undefined` dans le panneau
 * latéral (la fenêtre courante, comme avant), la dernière fenêtre normale dans
 * la fenêtre détachée.
 */
export async function fenetreCible(): Promise<number | undefined> {
  if (!estDetache()) return undefined
  if (fenetreNormale !== null && await fenetreNormaleExiste(fenetreNormale)) return fenetreNormale
  try {
    const w = await chrome.windows.getLastFocused({ windowTypes: ['normal'] })
    if (w?.id !== undefined && w.type === 'normal') { fenetreNormale = w.id; return w.id }
  } catch { /* aucune fenêtre normale */ }
  try {
    const toutes = await chrome.windows.getAll({ windowTypes: ['normal'] })
    const w = toutes.find(f => f.focused) ?? toutes[0]
    if (w?.id !== undefined) { fenetreNormale = w.id; return w.id }
  } catch { /* rien */ }
  return undefined
}

/** L'onglet que visent les fonctions du Carnet (note de la page, capture, écoute...). */
export async function ongletCible(): Promise<chrome.tabs.Tab | undefined> {
  if (!estDetache()) return (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
  const fenetre = await fenetreCible()
  if (fenetre === undefined) return undefined
  return (await chrome.tabs.query({ active: true, windowId: fenetre }))[0]
}

/** L'id de l'onglet visé, mais seulement dans la fenêtre détachée (ailleurs : undefined, comme avant). */
export async function idOngletSiDetache(): Promise<number | undefined> {
  if (!estDetache()) return undefined
  return (await ongletCible())?.id
}

/** captureVisibleTab de la fenêtre visée (dans le panneau : la fenêtre courante, comme avant). */
export async function capturerFenetreCible(options: chrome.tabs.CaptureVisibleTabOptions): Promise<string> {
  const fenetre = await fenetreCible()
  return fenetre === undefined
    ? chrome.tabs.captureVisibleTab(options)
    : chrome.tabs.captureVisibleTab(fenetre, options)
}

/**
 * Dans la fenêtre détachée : suit la fenêtre normale qui prend le focus, et
 * prévient `rappel` (relire la page). Ailleurs : ne fait rien.
 */
export function suivreFenetreNormale(rappel: () => void): () => void {
  if (!estDetache() || !chrome.windows?.onFocusChanged) return () => {}
  const surFocus = (id: number) => {
    if (id === chrome.windows.WINDOW_ID_NONE) return
    chrome.windows.get(id).then(w => {
      if (w.type !== 'normal' || w.id === undefined) return
      if (fenetreNormale !== w.id) { fenetreNormale = w.id; rappel() }
    }).catch(() => {})
  }
  chrome.windows.onFocusChanged.addListener(surFocus)
  return () => chrome.windows.onFocusChanged.removeListener(surFocus)
}

async function lireGeometrie(): Promise<Geometrie> {
  try {
    const lu = await chrome.storage.local.get(CLE_GEOMETRIE)
    return geometrieValide(lu[CLE_GEOMETRIE]) ?? GEOMETRIE_DEFAUT
  } catch {
    return GEOMETRIE_DEFAUT
  }
}

/**
 * « Détacher » (depuis le panneau latéral). Ouvre la fenêtre (ou ramène celle
 * qui existe déjà), puis ferme le panneau. Rend l'id de la fenêtre détachée.
 */
export async function detacher(): Promise<number | null> {
  const courante = await chrome.windows.getCurrent()
  const source = courante.type === 'normal' && courante.id !== undefined ? courante.id : null

  let id: number | null = null
  try {
    const lu = await chrome.storage.session.get(CLE_FENETRE_DETACHEE)
    const deja = lu[CLE_FENETRE_DETACHEE]
    if (typeof deja === 'number') {
      const w = await chrome.windows.update(deja, { focused: true })
      id = w.id ?? null
    }
  } catch { /* elle a été fermée : on en ouvre une */ }

  if (id === null) {
    const g = await lireGeometrie()
    const w = await chrome.windows.create({
      url: adresseDetachee(chrome.runtime.getURL('src/sidepanel/index.html'), source),
      type: 'popup',
      focused: true,
      ...g,
    })
    id = w?.id ?? null
    if (id !== null) {
      await chrome.storage.session.set({ [CLE_FENETRE_DETACHEE]: id })
      // Certains Chromium ignorent la taille passée à create (Edge sans tête,
      // essai du 03/12) : on la repose, sans effet si elle est déjà bonne.
      chrome.windows.update(id, g).catch(() => {})
    }
  }

  fermerPanneauLateral(source)
  return id
}

/** Ferme le panneau latéral de cette fenêtre (sidePanel.close si Chrome l'a, sinon window.close). */
function fermerPanneauLateral(fenetre: number | null): void {
  const sp = chrome.sidePanel as unknown as { close?: (o: { windowId: number }) => Promise<void> }
  if (fenetre !== null && typeof sp?.close === 'function') {
    sp.close({ windowId: fenetre }).catch(() => window.close())
    return
  }
  window.close()
}

/**
 * « Rattacher » (depuis la fenêtre détachée). `sidePanel.open` part tout de
 * suite, pendant le clic (Chrome refuse sinon), puis la fenêtre se ferme.
 */
export function rattacher(): Promise<void> {
  const fenetre = fenetreNormale
  const ouverture: Promise<void> = fenetre !== null && chrome.sidePanel?.open
    ? chrome.sidePanel.open({ windowId: fenetre })
    : Promise.reject(new Error('fenêtre normale inconnue'))
  return ouverture
    .catch(error => console.warn('[Carnet] Panneau latéral non rouvert :', error))
    .then(async () => {
      if (fenetre !== null) {
        try { await chrome.windows.update(fenetre, { focused: true }) } catch { /* fermée */ }
      }
      try { await chrome.storage.session.remove(CLE_FENETRE_DETACHEE) } catch { /* rien */ }
      window.close()
    })
}

/**
 * Dans la fenêtre détachée : garde sa taille et sa position à chaque
 * changement (chrome.windows.onBoundsChanged), pour la prochaine ouverture.
 */
export function garderGeometrie(): () => void {
  if (!estDetache() || !chrome.windows?.getCurrent) return () => {}
  let propre: number | null = null
  let minuterie: ReturnType<typeof setTimeout> | null = null
  const enregistrer = (w: chrome.windows.Window) => {
    const g = geometrieValide(w)
    if (!g) return
    if (minuterie) clearTimeout(minuterie)
    minuterie = setTimeout(() => { chrome.storage.local.set({ [CLE_GEOMETRIE]: g }).catch(() => {}) }, 250)
  }
  const surBornes = (w: chrome.windows.Window) => { if (propre !== null && w.id === propre) enregistrer(w) }
  // Repli : un redimensionnement se voit aussi dans la page
  const surResize = () => { chrome.windows.getCurrent().then(enregistrer).catch(() => {}) }
  chrome.windows.getCurrent().then(w => {
    propre = w.id ?? null
    if (propre !== null) chrome.storage.session.set({ [CLE_FENETRE_DETACHEE]: propre }).catch(() => {})
  }).catch(() => {})
  chrome.windows.onBoundsChanged?.addListener(surBornes)
  window.addEventListener('resize', surResize)
  return () => {
    chrome.windows.onBoundsChanged?.removeListener(surBornes)
    window.removeEventListener('resize', surResize)
    if (minuterie) clearTimeout(minuterie)
  }
}
