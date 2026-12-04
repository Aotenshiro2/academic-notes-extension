// Coupe-circuit, étape 1 « Lire » : lit les positions ouvertes dans le panneau
// de trading de TradingView (tous brokers connectés, Paper Trading compris).
// Lecture seule : cette fonction ne clique sur rien et ne passe aucun ordre.
// Sélecteurs repris de la démo, vérifiés sur le Paper Trading le 20/11/2026.

export interface PositionLue {
  /** Actif, tel qu'affiché par TradingView (ex. « NQ1! ») */
  symbole: string
  /** Sens, en minuscules (« long », « short », « buy », « sell » selon le broker) */
  sens: string
  /** Taille, toujours positive */
  taille: number
  /** Résultat latent, null si la cellule ne contient pas de nombre */
  resultat: number | null
  /** Devise du résultat (ex. « USD »), vide si absente */
  devise: string
  /** Prix moyen d'entrée et dernier prix (étape 2). Lus dans les données
   *  internes seulement : absents quand la lecture retombe sur le tableau. */
  prixEntree?: number
  prixActuel?: number
  /** Stop et objectif (TP) en cours sur la position, lus dans les ordres du
   *  broker (04/12/2026). Absents : pas de stop, pas de TP. */
  stop?: number
  tp?: number
  /** true quand les ordres ont bien été lus. Sans ce drapeau (repli sur le
   *  tableau, broker muet), l'absence de stop ou de TP ne veut rien dire : le
   *  suivi ne compare pas. */
  niveauxLus?: boolean
}

export type LecturePositions =
  | { ok: true; positions: PositionLue[] }
  /** onglet : aucun onglet TradingView ouvert (réponse du service worker)
   *  panneau : tableau des positions absent (panneau replié ou autre page)
   *  format : TradingView a changé son tableau, la lecture est en panne */
  | { ok: false; raison: 'onglet' | 'panneau' | 'format' }

/**
 * Injectée dans l'onglet TradingView par chrome.scripting.executeScript.
 * Elle doit rester AUTONOME : aucune variable ni fonction venue de l'extérieur.
 */
export function lirePositionsTradingView(): LecturePositions {
  // « −1,040.00 USD », « 1 040,00 », « 2 » -> nombre. null si pas de nombre.
  const nombre = (texte: string): number | null => {
    let s = String(texte)
      .replace(/[\s  ]/g, '')
      .replace(/[−–]/g, '-')
      .replace(/[^0-9.,-]/g, '')
    if (!/\d/.test(s)) return null
    const virgule = s.lastIndexOf(',')
    const point = s.lastIndexOf('.')
    if (virgule >= 0 && point >= 0) {
      s = virgule > point ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
    } else if (virgule >= 0) {
      s = s.indexOf(',') === virgule && !/,\d{3}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '')
    } else if (point >= 0 && s.indexOf('.') !== point) {
      s = s.replace(/\./g, '')
    }
    const n = Number(s)
    return Number.isFinite(n) ? n : null
  }

  const table = document.querySelector('table[data-name$="positions-table"]')
  if (!table) return { ok: false, raison: 'panneau' }
  // Panneau replié : TradingView garde le tableau dans la page, caché (hauteur 0)
  // et figé. Ses chiffres ne bougent plus : on ne les lit pas (vu en live le 27/11).
  if (table.getClientRects().length === 0 || table.getBoundingClientRect().height === 0) {
    return { ok: false, raison: 'panneau' }
  }

  // Les colonnes se repèrent par leur id, pas par leur place : l'élève peut les déplacer.
  const colonnes = Array.from(table.querySelectorAll('thead th')).map(
    (th) => th.id || (th.getAttribute('data-name') || '').replace(/-column$/, ''),
  )
  const ix = {
    symbole: colonnes.indexOf('symbol'),
    sens: colonnes.indexOf('side'),
    taille: colonnes.indexOf('qty'),
    resultat: colonnes.indexOf('pl'),
  }
  if (Object.values(ix).some((i) => i < 0)) return { ok: false, raison: 'format' }

  const positions: PositionLue[] = []
  for (const tr of Array.from(table.querySelectorAll('tbody tr[data-row-id]'))) {
    const cellules = tr.children
    if (cellules.length !== colonnes.length) return { ok: false, raison: 'format' }
    const taille = nombre(cellules[ix.taille].textContent || '')
    if (taille == null) return { ok: false, raison: 'format' }
    const texteResultat = cellules[ix.resultat].textContent || ''
    positions.push({
      symbole: (cellules[ix.symbole].textContent || '').trim().slice(0, 60),
      sens: (cellules[ix.sens].textContent || '').trim().toLowerCase().slice(0, 20),
      taille: Math.abs(taille),
      resultat: nombre(texteResultat),
      devise: (texteResultat.match(/[A-Z]{3}/) || [''])[0],
    })
  }
  return { ok: true, positions }
}
