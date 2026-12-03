// La porte vers le Max (1.13.3, 03/12/2026, brief porte-vers-le-max).
//
// L'intention de Brice (11/11) : un upsell discret, comme Claude. La page de
// vente montre Libre et Premium ; le Max se choisit dans « Mon forfait », et
// quand un Premium arrive au bout de son quota d'études.
//
// Les forfaits du Carnet : Libre (gratuit), Premium, Max, Duo (Carnet Premium
// + Pilotage Premium) et Duo Max (Carnet Max + Pilotage Premium). Le Max donne
// environ trois fois plus d'études, jamais « une meilleure IA ». Aucune offre
// n'inclut le Max : le Live Club et les autres adhésions donnent le Premium.
//
// Le journal dit le forfait (`forfait` de /api/capture/acces, depuis le
// 03/12). Un journal plus ancien ne rend que le niveau IA ('club' = le Max) et
// la raison : forfaitDe s'en contente.
//
// La vente : POST /api/max/achat du journal, avec le jeton du membre (max-api.ts).
//
// Ce fichier est pur (aucun import) : tests/forfait-max.test.ts le teste avec Node seul.

export type Forfait = 'aucun' | 'libre' | 'premium' | 'premium-inclus' | 'duo' | 'carnet-max' | 'duo-max' | 'equipe'

const FORFAITS: readonly Forfait[] = ['aucun', 'libre', 'premium', 'premium-inclus', 'duo', 'carnet-max', 'duo-max', 'equipe']

/** Les raisons du journal qui viennent d'une adhésion (le Premium compris). */
const RAISONS_ADHESION = ['etm', 'manuel', 'liveclub', 'skool-vip', 'skool-premium', 'formation']

/** Le forfait du compte, d'après la réponse de /api/capture/acces. */
export function forfaitDe(acces: { niveau?: unknown; raison?: unknown; forfait?: unknown } | null | undefined): Forfait {
  if (!acces) return 'aucun'
  if (typeof acces.forfait === 'string' && (FORFAITS as readonly string[]).includes(acces.forfait)) return acces.forfait as Forfait
  const raison = typeof acces.raison === 'string' ? acces.raison : null
  switch (acces.niveau) {
    case 'club':
      if (raison === 'equipe') return 'equipe'
      if (raison === 'duo-max') return 'duo-max'
      return 'carnet-max'
    case 'premium':
      if (raison === 'duo') return 'duo'
      if (raison && RAISONS_ADHESION.includes(raison)) return 'premium-inclus'
      return 'premium'
    case 'libre':
      return 'libre'
    default:
      return 'aucun'
  }
}

export type ProduitMax = 'carnet-max' | 'duo-max'
export type SlugMax = 'carnet-max-mensuel' | 'carnet-max-annuel' | 'duo-max-mensuel' | 'duo-max-annuel'

/** Les prix du Max (Stripe Ao Knowledge, 27/11/2026) et leurs offres chez le journal. */
export const OFFRES_MAX: Record<ProduitMax, { mois: number; an: number; slugMois: SlugMax; slugAn: SlugMax }> = {
  'carnet-max': { mois: 11.99, an: 114, slugMois: 'carnet-max-mensuel', slugAn: 'carnet-max-annuel' },
  'duo-max': { mois: 14.99, an: 129, slugMois: 'duo-max-mensuel', slugAn: 'duo-max-annuel' },
}

/** Les prix des autres forfaits, pour la liste de « Mon forfait ». */
export const PRIX_FORFAITS = {
  premium: { mois: 5.99, an: 57.5 },
  duo: { mois: 8.99, an: 79 },
} as const

/**
 * La porte vers le Max, ou null : un Max (ou l'équipe) ne voit pas de porte.
 * Un Duo passe au Duo Max (il garde Pilotage Premium) ; les autres au Carnet Max.
 */
export function porteMaxDe(forfait: Forfait): ProduitMax | null {
  if (forfait === 'carnet-max' || forfait === 'duo-max' || forfait === 'equipe') return null
  return forfait === 'duo' ? 'duo-max' : 'carnet-max'
}

/** Le refus du journal, dit en une phrase (clé du dictionnaire). */
export function cleRefusMax(statut: number | null, erreur: unknown): 'max.deja' | 'max.ferme' | 'max.compte' | 'max.erreur' {
  if (statut === 401) return 'max.compte'
  if (erreur === 'deja') return 'max.deja'
  if (erreur === 'ferme') return 'max.ferme'
  return 'max.erreur'
}

/** Seule une page de paiement Stripe s'ouvre depuis le Carnet. */
export const urlCheckoutMax = (v: unknown): string | null =>
  typeof v === 'string' && /^https:\/\/checkout\.stripe\.com\//.test(v) ? v : null
