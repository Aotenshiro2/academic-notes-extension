// Coupe-circuit, étape 2 « Noter » : compare deux lectures des positions et dit
// ce qui s'est ouvert, ce qui a changé de taille et ce qui s'est fermé.
// Règles pures : aucune API du navigateur, aucun ordre, rien n'est écrit ici.
import type { LecturePositions, PositionLue } from './tradingview-positions'
import type { TradeSegment } from '../../types/academic'

export interface MouvementsPositions {
  /** Positions présentes maintenant et absentes de la lecture d'avant. */
  ouvertes: PositionLue[]
  /** Positions de la lecture d'avant qui ne sont plus là, avec leur DERNIER état lu. */
  fermees: PositionLue[]
  /** Positions toujours là dont la taille a changé : clôture partielle ou renfort. */
  tailles: { avant: PositionLue; maintenant: PositionLue }[]
  /** Stop ou TP posé, déplacé ou retiré (04/12/2026). Comparé seulement quand
   *  les deux lectures ont lu les ordres (`niveauxLus`). */
  niveaux: ChangementNiveau[]
}

/** Un stop ou un TP qui a changé : valeur d'avant et valeur d'après
 *  (undefined = pas de stop, ou pas de TP). */
export interface ChangementNiveau {
  cle: string
  genre: 'stop' | 'tp'
  avant?: number
  apres?: number
  /** La position telle que lue maintenant. */
  position: PositionLue
}

const RIEN: MouvementsPositions = { ouvertes: [], fermees: [], tailles: [], niveaux: [] }

/** Une position se reconnaît à son actif et à son sens. Retourner sa position
 *  (long puis short) compte donc pour une fermeture suivie d'une ouverture. */
export function clePosition(p: PositionLue): string {
  return `${p.symbole.trim().toUpperCase()}|${sensNormalise(p.sens)}`
}

/** « long » et « buy » disent la même chose, « short » et « sell » aussi. */
export function sensNormalise(sens: string): 'achat' | 'vente' | 'inconnu' {
  const s = sens.trim().toLowerCase()
  if (s === 'long' || s === 'buy' || s === 'achat') return 'achat'
  if (s === 'short' || s === 'sell' || s === 'vente') return 'vente'
  return 'inconnu'
}

/**
 * Compare la lecture d'avant et celle de maintenant.
 * `avant` vaut null à la toute première lecture : une position déjà là est
 * alors vue comme une ouverture (le Carnet la découvre).
 */
export function comparerPositions(avant: PositionLue[] | null, maintenant: PositionLue[]): MouvementsPositions {
  const parCleAvant = new Map((avant ?? []).map(p => [clePosition(p), p]))
  const clesMaintenant = new Set(maintenant.map(clePosition))
  const tailles: MouvementsPositions['tailles'] = []
  const niveaux: ChangementNiveau[] = []
  for (const p of maintenant) {
    const cle = clePosition(p)
    const precedente = parCleAvant.get(cle)
    if (precedente && precedente.taille !== p.taille) tailles.push({ avant: precedente, maintenant: p })
    if (precedente?.niveauxLus && p.niveauxLus) {
      for (const genre of ['stop', 'tp'] as const) {
        if (precedente[genre] !== p[genre]) niveaux.push({ cle, genre, avant: precedente[genre], apres: p[genre], position: p })
      }
    }
  }
  return {
    ouvertes: maintenant.filter(p => !parCleAvant.has(clePosition(p))),
    fermees: (avant ?? []).filter(p => !clesMaintenant.has(clePosition(p))),
    tailles,
    niveaux,
  }
}

/**
 * La mémoire du suivi : garde la dernière lecture RÉUSSIE et rend les mouvements.
 * Une lecture en panne (onglet fermé, panneau replié, format changé) ne dit
 * rien : elle ne ferme jamais une position, on attend la prochaine lecture.
 */
export function creerSuiviPositions() {
  let derniere: PositionLue[] | null = null
  return {
    observer(lecture: LecturePositions): MouvementsPositions {
      if (!lecture.ok) return RIEN
      const mouvements = comparerPositions(derniere, lecture.positions)
      derniere = lecture.positions
      return mouvements
    },
    /** Remet la mémoire à zéro (changement d'onglet, de compte ou de note). */
    oublier(): void {
      derniere = null
    },
  }
}

/** « FX:EURUSD » devient « EURUSD » : le préfixe est la place de cotation, pas l'actif. */
export function instrumentDepuisSymbole(symbole: string): string {
  const s = symbole.trim()
  return s.includes(':') ? s.slice(s.lastIndexOf(':') + 1) : s
}

/** La fiche encore ouverte qui porte cette position, la plus récente d'abord. */
export function ficheDeLaPosition(trades: TradeSegment[], cle: string): TradeSegment | undefined {
  return [...trades].reverse().find(t => t.positionLue?.cle === cle && t.positionLue.fermeeA == null)
}

const estUnPrix = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

/**
 * Une position vient d'apparaître : rend les trades de la note avec sa fiche.
 * - Une fiche porte déjà cette position : rien ne change.
 * - Un trade ouvert lancé à la main, sans position : on le complète, sans
 *   écraser ce que le membre a saisi.
 * - Sinon : une nouvelle fiche s'ouvre. Les fiches des AUTRES positions restent
 *   ouvertes : deux positions en même temps, deux fiches.
 * `cree` dit si la note a changé. C'est une fiche, jamais un ordre.
 */
export function noterOuverture(
  trades: TradeSegment[],
  position: PositionLue,
  maintenant: number,
  nouvelId: string,
): { trades: TradeSegment[]; tradeId: string; cree: boolean } {
  const cle = clePosition(position)
  const sens = sensNormalise(position.sens)
  const positionLue = { cle, symbole: position.symbole, vueA: maintenant }

  const dejaLa = ficheDeLaPosition(trades, cle)
  if (dejaLa) return { trades, tradeId: dejaLa.id, cree: false }

  const completer = (t: TradeSegment): TradeSegment => ({
    ...t,
    instrument: t.instrument ?? instrumentDepuisSymbole(position.symbole),
    prix: {
      ...t.prix,
      ...(t.prix?.sens || sens === 'inconnu' ? {} : { sens }),
      ...(t.prix?.taille != null ? {} : { taille: position.taille }),
      ...(t.prix?.entree != null || !estUnPrix(position.prixEntree) ? {} : { entree: position.prixEntree }),
    },
    positionLue,
  })

  const aLaMain = trades.find(t => !t.closedAt && !t.positionLue)
  if (aLaMain) {
    return { trades: trades.map(t => (t.id === aLaMain.id ? completer(t) : t)), tradeId: aLaMain.id, cree: true }
  }
  return { trades: [...trades, completer({ id: nouvelId, startedAt: maintenant })], tradeId: nouvelId, cree: true }
}

/**
 * La taille d'une position a changé sans qu'elle se ferme.
 * - Elle baisse : une clôture partielle s'ajoute à la fiche (10 au plus), au
 *   dernier prix lu. Sans prix lu, rien n'est inventé.
 * - Elle monte (renfort) : la taille et l'entrée de la fiche suivent, sauf si
 *   le membre les a changées à la main.
 */
export function noterTaille(
  trades: TradeSegment[],
  avant: PositionLue,
  maintenant: PositionLue,
): { trades: TradeSegment[]; tradeId: string | null } {
  const fiche = ficheDeLaPosition(trades, clePosition(maintenant))
  if (!fiche) return { trades, tradeId: null }
  const prix = { ...fiche.prix }

  if (maintenant.taille < avant.taille) {
    const partiels = prix.partiels ?? []
    if (!estUnPrix(maintenant.prixActuel) || partiels.length >= 10) return { trades, tradeId: null }
    const taille = Math.round((avant.taille - maintenant.taille) * 1e8) / 1e8
    prix.partiels = [...partiels, { prix: maintenant.prixActuel, taille }]
  } else {
    if (prix.taille === avant.taille) prix.taille = maintenant.taille
    if (prix.entree === avant.prixEntree && estUnPrix(maintenant.prixEntree)) prix.entree = maintenant.prixEntree
  }
  return { trades: trades.map(t => (t.id === fiche.id ? { ...fiche, prix } : t)), tradeId: fiche.id }
}

/**
 * Une position vient de disparaître : sa fiche se clôt, avec l'heure, le
 * dernier prix lu en sortie et le dernier résultat lu (vieux de 2 s au plus,
 * donc à corriger si besoin). Ce que le membre a déjà saisi n'est jamais
 * écrasé. `tradeId` vaut null si aucune fiche ne porte cette position.
 */
export function noterFermeture(
  trades: TradeSegment[],
  position: PositionLue,
  maintenant: number,
): { trades: TradeSegment[]; tradeId: string | null } {
  const fiche = ficheDeLaPosition(trades, clePosition(position))
  if (!fiche?.positionLue) return { trades, tradeId: null }
  const issue = issueDepuisResultat(position.resultat)
  const close: TradeSegment = {
    ...fiche,
    closedAt: fiche.closedAt ?? maintenant,
    ...(fiche.outcome || !issue ? {} : { outcome: issue }),
    ...(fiche.prix?.sortie != null || !estUnPrix(position.prixActuel)
      ? {}
      : { prix: { ...fiche.prix, sortie: position.prixActuel } }),
    positionLue: { ...fiche.positionLue, fermeeA: maintenant, resultat: position.resultat, devise: position.devise },
  }
  return { trades: trades.map(t => (t.id === fiche.id ? close : t)), tradeId: fiche.id }
}

/** Gain, perte ou neutre, d'après le dernier résultat lu. null : résultat illisible. */
export function issueDepuisResultat(resultat: number | null): 'gain' | 'perte' | 'be' | null {
  if (resultat == null || Number.isNaN(resultat)) return null
  if (resultat > 0) return 'gain'
  if (resultat < 0) return 'perte'
  return 'be'
}
