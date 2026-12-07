// Coupe-circuit, étape 3 « Compter » : les trades et le résultat du jour.
// Règles pures : aucune lecture, aucun stockage, aucune horloge cachée.
// Le résultat compte les trades clos ET la position en cours (choix de Brice,
// live du 07/12/2026). Il prévient, il ne bloque rien.
import type { LimitesDuJour, NoteWarmup, TradeSegment } from '../../types/academic'
import type { PositionLue } from './tradingview-positions'

export interface CompteurDuJour {
  /** Fiches ouvertes aujourd'hui, closes ou non. */
  trades: number
  clos: number
  enCours: number
  /** Somme des derniers résultats lus à la clôture. */
  resultatClos: number
  /** Somme des latents des positions lues en ce moment. */
  resultatEnCours: number
  /** Clos + en cours. */
  resultat: number
  /** Trades clos dont le Carnet n'a pas lu le résultat (lancés à la main) :
   *  le total est alors incomplet, et le panneau le dit. */
  closSansResultat: number
  /** Devise du total, vide si aucune n'a été lue. */
  devise: string
  /** Plusieurs devises : le total additionne des montants qui ne s'additionnent pas. */
  devisesMelangees: boolean
  /** Pertes d'affilée en fin de journée, dans l'ordre des clôtures. */
  pertesDaffilee: number
}

/** Minuit, heure locale, du jour de `maintenant`. */
export function debutDuJour(maintenant: number): number {
  const minuit = new Date(maintenant)
  minuit.setHours(0, 0, 0, 0)
  return minuit.getTime()
}

/** Un trade du jour : ouvert depuis minuit, dans la séance. Un ancien trade lu
 *  sur une capture n'est pas un trade d'aujourd'hui. */
export function estTradeDuJour(trade: TradeSegment, maintenant: number): boolean {
  if (trade.origine === 'captures') return false
  return trade.startedAt >= debutDuJour(maintenant) && trade.startedAt <= maintenant
}

/**
 * Compte la journée.
 * `trades` : les fiches de toutes les notes (le tri du jour se fait ici).
 * `positions` : la dernière lecture réussie des positions ouvertes, ou null si
 * le Carnet ne lit pas en ce moment (l'en cours vaut alors zéro).
 */
export function compterJour(
  trades: TradeSegment[],
  positions: PositionLue[] | null,
  maintenant: number,
): CompteurDuJour {
  const duJour = trades.filter(t => estTradeDuJour(t, maintenant))
  const clos = duJour.filter(t => t.closedAt != null)
  const devises = new Set<string>()

  let resultatClos = 0
  let closSansResultat = 0
  for (const t of clos) {
    const lu = t.positionLue?.resultat
    if (typeof lu === 'number' && Number.isFinite(lu)) {
      resultatClos += lu
      if (t.positionLue?.devise) devises.add(t.positionLue.devise)
    } else {
      closSansResultat++
    }
  }

  let resultatEnCours = 0
  for (const p of positions ?? []) {
    if (typeof p.resultat === 'number' && Number.isFinite(p.resultat)) {
      resultatEnCours += p.resultat
      if (p.devise) devises.add(p.devise)
    }
  }

  // Les pertes d'affilée : on remonte les clôtures depuis la dernière.
  const parCloture = [...clos].sort((a, b) => (a.closedAt ?? 0) - (b.closedAt ?? 0))
  let pertesDaffilee = 0
  for (let i = parCloture.length - 1; i >= 0; i--) {
    if (parCloture[i].outcome !== 'perte') break
    pertesDaffilee++
  }

  return {
    trades: duJour.length,
    clos: clos.length,
    enCours: duJour.length - clos.length,
    resultatClos: arrondi(resultatClos),
    resultatEnCours: arrondi(resultatEnCours),
    resultat: arrondi(resultatClos + resultatEnCours),
    closSansResultat,
    devise: devises.size === 1 ? [...devises][0] : '',
    devisesMelangees: devises.size > 1,
    pertesDaffilee,
  }
}

/**
 * Ce que le membre tape dans un champ de limite : « 200 », « 1 500,50 »,
 * « -200 » (une perte max se pense souvent avec son signe). Rend un nombre
 * positif, ou undefined si le champ est vide ou ne dit rien : la limite n'est
 * alors pas surveillée. `entier` : pour un nombre de trades.
 */
export function lireLimite(texte: string, entier = false): number | undefined {
  const propre = texte.replace(/[\s  ]/g, '').replace(/[−–]/g, '-').replace(',', '.')
  if (!propre) return undefined
  const n = Math.abs(Number(propre))
  if (!Number.isFinite(n) || n === 0) return undefined
  return entier ? Math.max(1, Math.round(n)) : arrondi(n)
}

/** Les limites en vigueur : celles du dernier warmup lancé aujourd'hui qui en
 *  porte, toutes notes confondues. Aucune : rien n'est surveillé. */
export function limitesEnVigueur(warmups: NoteWarmup[], maintenant: number): LimitesDuJour | null {
  const minuit = debutDuJour(maintenant)
  const duJour = warmups
    .filter(w => (w.startedAt ?? 0) >= minuit && (w.startedAt ?? 0) <= maintenant && aDesLimites(w.limites))
    .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
  // Des limites actées aujourd'hui priment : les premières actées tiennent
  // toute la journée, un warmup relancé ensuite ne les desserre pas.
  const actees = duJour
    .filter(w => estActeeCeJour(w.limites, maintenant))
    .sort((a, b) => (a.limites?.acteesA ?? 0) - (b.limites?.acteesA ?? 0))
  return (actees[0] ?? duJour[0])?.limites ?? null
}

/** Les limites ont été actées aujourd'hui : elles ne se modifient plus. */
export function estActeeCeJour(l: LimitesDuJour | undefined, maintenant: number): boolean {
  return !!l?.acteesA && l.acteesA >= debutDuJour(maintenant) && l.acteesA <= maintenant
}

export function aDesLimites(l?: LimitesDuJour): boolean {
  return !!l && (l.perteMax != null || l.tradesMax != null || l.pertesDaffileeMax != null)
}

/** Les notes à ouvrir pour compter la journée : celles où il s'est passé
 *  quelque chose aujourd'hui, ou qui portent un trade ouvert. Jamais tout le
 *  corpus : le panneau relit ces notes à chaque changement. */
export function notesDuJour(
  resumes: { id: string; timestamp: number; hasOpenTrade?: boolean; activite?: Record<string, unknown> }[],
  maintenant: number,
): string[] {
  const minuit = debutDuJour(maintenant)
  const d = new Date(maintenant)
  // Même clé que lib/activite (AAAA-MM-JJ, heure locale).
  const cle = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return resumes
    .filter(n => n.timestamp >= minuit || !!n.hasOpenTrade || !!n.activite?.[cle])
    .map(n => n.id)
}

export type GenreLimite = 'perte' | 'trades' | 'affilee'

export interface LimiteAtteinte {
  genre: GenreLimite
  /** Où en est le membre (perte en montant positif, ou un nombre). */
  valeur: number
  limite: number
}

/** La perte du jour, en montant positif. Zéro si la journée est gagnante. */
export function perteDuJour(c: CompteurDuJour): number {
  return c.resultat < 0 ? arrondi(-c.resultat) : 0
}

/** Les limites atteintes ou dépassées. Mode témoin : la liste sert à
 *  prévenir, rien n'est bloqué. */
export function limitesAtteintes(c: CompteurDuJour, limites: LimitesDuJour | null): LimiteAtteinte[] {
  if (!limites) return []
  const atteintes: LimiteAtteinte[] = []
  const perte = perteDuJour(c)
  if (limites.perteMax != null && perte >= limites.perteMax) {
    atteintes.push({ genre: 'perte', valeur: perte, limite: limites.perteMax })
  }
  if (limites.tradesMax != null && c.trades >= limites.tradesMax) {
    atteintes.push({ genre: 'trades', valeur: c.trades, limite: limites.tradesMax })
  }
  if (limites.pertesDaffileeMax != null && c.pertesDaffilee >= limites.pertesDaffileeMax) {
    atteintes.push({ genre: 'affilee', valeur: c.pertesDaffilee, limite: limites.pertesDaffileeMax })
  }
  return atteintes
}

/** La part de la perte max déjà consommée, en pourcentage entier. Sert à
 *  l'affichage « montants cachés » : on voit où on en est sans voir le montant.
 *  null sans perte max. */
export function partDeLaPerteMax(c: CompteurDuJour, limites: LimitesDuJour | null): number | null {
  if (!limites?.perteMax) return null
  return Math.round((perteDuJour(c) / limites.perteMax) * 100)
}

/** Deux décimales : 0,1 + 0,2 ne doit pas afficher 0,30000000000000004. */
function arrondi(n: number): number {
  return Math.round(n * 100) / 100
}
