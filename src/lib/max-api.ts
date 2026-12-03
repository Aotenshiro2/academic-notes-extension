// La vente du Max depuis le Carnet (1.13.3, 03/12/2026) : POST /api/max/achat
// du journal avec le jeton du membre. Le journal choisit le prix, pose le
// compte sur la session Stripe et pré-remplit l'email ; l'extension ouvre la
// page de paiement. Règles pures : forfait-max.ts.
import { getBearerToken } from './auth'
import { JOURNAL_API, fetchAccesCaptureIA } from './sync'
import { cleRefusMax, forfaitDe, porteMaxDe, urlCheckoutMax, OFFRES_MAX, type Forfait, type SlugMax } from './forfait-max'
import { t } from './i18n'
import { formatPrix } from './offres'
import { toast } from './toast'

/** Un onglet : chrome.tabs dans l'extension, window.open ailleurs (démo). */
export function ouvrirOnglet(url: string) {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) void chrome.tabs.create({ url })
  else window.open(url, '_blank', 'noopener')
}

/** La page de paiement Stripe du Max, ou la clé de la phrase qui dit pourquoi elle ne s'ouvre pas. */
export async function demanderMax(offre: SlugMax): Promise<{ url: string } | { refus: ReturnType<typeof cleRefusMax> }> {
  const token = await getBearerToken()
  if (!token) return { refus: 'max.compte' }
  try {
    const res = await fetch(`${JOURNAL_API}/api/max/achat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      // Abandon du paiement : l'accueil d'aoknowledge.com, pas la boutique du Black Friday.
      body: JSON.stringify({ offre, retour: '/' }),
    })
    const corps = await res.json().catch(() => null) as { url?: unknown; erreur?: unknown } | null
    const url = res.ok ? urlCheckoutMax(corps?.url) : null
    return url ? { url } : { refus: cleRefusMax(res.status, corps?.erreur) }
  } catch {
    return { refus: 'max.erreur' }
  }
}

/** Le forfait du compte connecté, ou null quand il ne se lit pas (hors ligne, pas connecté). */
export async function lireForfait(): Promise<Forfait | null> {
  const { acces } = await fetchAccesCaptureIA().catch(() => ({ acces: undefined }))
  return acces ? forfaitDe(acces) : null
}

/** La porte vers le Max du compte connecté, ou null (un Max, l'équipe, ou rien de lisible). */
export async function porteMaxDuCompte() {
  const forfait = await lireForfait()
  return forfait ? porteMaxDe(forfait) : null
}

/**
 * Le quota d'études atteint (429 de l'étude ou du mentor). Le message vient du
 * journal, qui cite le Max à un Premium depuis le 03/12 ; dessous, le bouton
 * « Passer au Max » avec son prix. Un Max, l'équipe ou un forfait illisible :
 * le message seul, comme avant.
 */
export async function direQuotaEtude(message: string) {
  const produit = await porteMaxDuCompte().catch(() => null)
  if (!produit) {
    toast.error(message)
    return
  }
  const offre = OFFRES_MAX[produit]
  const label = `${t(produit === 'duo-max' ? 'max.passerDuo' : 'max.passer')} · ${t('max.prixMois', { prix: formatPrix(offre.mois) })}`
  toast.avecAction('info', message, {
    label,
    onClick: () => {
      void demanderMax(offre.slugMois).then(r => {
        if ('url' in r) ouvrirOnglet(r.url)
        else toast.error(t(r.refus))
      })
    },
  })
}
