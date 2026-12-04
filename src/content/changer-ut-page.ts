// « Capturer mes UT », modes C et B (04/12/2026) : côté page TradingView.
//
// Mode C : le panneau demande « passe le graphique sur 240 » (CHANGER_UT_TV).
// La page ouvre le menu d'intervalle de la barre du haut et clique l'entrée
// dont `data-value` vaut la valeur demandée (ou le bouton favori qui porte
// cette valeur, s'il est dans la barre), puis attend que la barre affiche
// une autre UT et laisse au graphique le temps de se redessiner.
// VÉRIFIÉ sur fr.tradingview.com/chart sans compte le 04/12/2026 : la barre
// `#header-toolbar-intervals` contient un bouton `aria-haspopup="menu"`
// (classe `menuBtn-...`) ; un clic ouvre un menu dont chaque entrée porte
// `data-role="menuitem"` et `data-value` (« 1 », « 15 », « 60 », « 240 »,
// « 1D », « 1W », « 1M », « 30S »...) ; un clic sur l'entrée change l'UT.
// Le raccourci clavier (taper « 240 » puis Entrée) ne marche pas avec des
// événements fabriqués par un script : il n'est pas utilisé.
// Rien d'autre n'est touché : ni symbole, ni dessins, ni ordre.
//
// Mode B : la page dit où sont les cadres de la disposition et l'intervalle
// de la légende de chacun (LIRE_DISPOSITION_TV). Lecture seule.
//
// Script classique (voir content-script.ts) : aucun import runtime ici.

export interface ReponseChangerUT {
  ok: boolean
  /** Ce qui a coincé : pas de barre, pas de menu, valeur absente du menu, UT restée la même. */
  raison?: 'barre' | 'menu' | 'absente' | 'delai'
}

const attendre = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** Cherche un élément jusqu'à `maxMs`, par petits délais ponctuels (pas de minuterie périodique). */
async function chercher<T extends Element>(trouver: () => T | null, maxMs: number): Promise<T | null> {
  const fin = Date.now() + maxMs
  for (;;) {
    const el = trouver()
    if (el || Date.now() >= fin) return el
    await attendre(100)
  }
}

function etatBarre(barre: Element): string {
  const b = barre.querySelector('[aria-haspopup="menu"], [class*="menuBtn"]')
  const actif = barre.querySelector('[aria-checked="true"], [aria-pressed="true"], [class*="isActive"]')
  const legende = document.querySelector('[class*="legendMainSourceWrapper"] [class*="intervalTitle"]')
  return [b?.textContent ?? '', b?.getAttribute('aria-label') ?? '', actif?.getAttribute('data-value') ?? actif?.textContent ?? '', legende?.textContent ?? ''].join('|')
}

/**
 * Passe le graphique actif sur l'intervalle `valeur` (forme de TradingView :
 * « 240 », « 1D »). Rend la main quand la barre montre un autre intervalle
 * qu'avant et que `renduMs` est passé (le graphique se redessine), ou au bout
 * de `maxMs` sans changement.
 */
export async function changerUTTradingView(valeur: string, renduMs: number, maxMs: number): Promise<ReponseChangerUT> {
  const barre = document.querySelector('#header-toolbar-intervals')
  if (!barre) return { ok: false, raison: 'barre' }
  const avant = etatBarre(barre)
  const sel = `[data-value="${CSS.escape(valeur)}"]`
  // Un favori de la barre qui porte cette valeur : un clic suffit.
  const favori = barre.querySelector<HTMLElement>(sel)
  if (favori) {
    favori.click()
  } else {
    const bouton = barre.querySelector<HTMLElement>('[aria-haspopup="menu"], [class*="menuBtn"]')
    if (!bouton) return { ok: false, raison: 'menu' }
    bouton.click()
    const entree = await chercher(() => document.querySelector<HTMLElement>(`[data-role="menuitem"]${sel}`), 2000)
    if (!entree) {
      // Le menu ouvert se referme comme il s'est ouvert, rien n'est choisi.
      if (bouton.className.includes('isOpened') || document.querySelector('[data-role="menuitem"]')) bouton.click()
      return { ok: false, raison: 'absente' }
    }
    entree.click()
  }
  const change = await chercher(() => (etatBarre(barre) !== avant ? barre : null), maxMs)
  if (!change) return { ok: false, raison: 'delai' }
  await attendre(renduMs)
  return { ok: true }
}

export interface CadreDispositionLu {
  x: number
  y: number
  largeur: number
  hauteur: number
  intervalle: string | null
}

/**
 * Les cadres de la disposition : chaque `.chart-container` visible, sa place
 * dans la fenêtre (px CSS) et l'intervalle de sa légende
 * (`[class*="intervalTitle"]`). Un seul cadre : un seul graphique affiché.
 */
export function lireDispositionTradingView(): { largeurPage: number; cadres: CadreDispositionLu[] } {
  const cadres: CadreDispositionLu[] = []
  try {
    for (const el of Array.from(document.querySelectorAll('.chart-container'))) {
      const r = el.getBoundingClientRect()
      if (r.width < 40 || r.height < 40) continue
      const titre = el.querySelector('[class*="legendMainSourceWrapper"] [class*="intervalTitle"], [class*="intervalTitle"]')
      const intervalle = titre?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 16) || null
      cadres.push({ x: Math.round(r.left), y: Math.round(r.top), largeur: Math.round(r.width), hauteur: Math.round(r.height), intervalle })
    }
  } catch { /* rien */ }
  return { largeurPage: window.innerWidth, cadres }
}
