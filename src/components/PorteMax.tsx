// La porte vers le Max dans « Mon forfait » (1.13.3, 03/12/2026) : une ligne
// « Passer au Max » avec son prix, sous la carte du forfait. Discrète, comme
// chez Claude : pas de carte de vente, pas d'urgence. Un clic ouvre le paiement
// Stripe préparé par le journal (POST /api/max/achat, jeton du membre).
import React, { useState } from 'react'
import { ArrowUpRight, Loader2 } from 'lucide-react'
import { t } from '@/lib/i18n'
import { formatPrix, prixCourt } from '@/lib/offres'
import { OFFRES_MAX, type ProduitMax, type SlugMax } from '@/lib/forfait-max'
import { demanderMax, ouvrirOnglet } from '@/lib/max-api'

export function PorteMax({ produit }: { produit: ProduitMax }) {
  const [enCours, setEnCours] = useState<SlugMax | null>(null)
  const [refus, setRefus] = useState<string | null>(null)
  const offre = OFFRES_MAX[produit]
  const titre = produit === 'duo-max' ? t('max.passerDuo') : t('max.passer')

  const payer = async (slug: SlugMax) => {
    if (enCours) return
    setEnCours(slug)
    setRefus(null)
    const r = await demanderMax(slug)
    setEnCours(null)
    if ('url' in r) ouvrirOnglet(r.url)
    else setRefus(t(r.refus))
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-card px-4 py-3">
      <button
        type="button"
        onClick={() => void payer(offre.slugMois)}
        disabled={enCours !== null}
        className="w-full flex items-center gap-2 text-left disabled:opacity-60"
      >
        <span className="flex-1 min-w-0">
          <span className="block text-xs font-semibold text-foreground">
            {titre} · {t('max.prixMois', { prix: formatPrix(offre.mois) })}
          </span>
          <span className="block text-[11px] text-muted-foreground leading-relaxed">
            {produit === 'duo-max' ? t('max.pitchDuo') : t('max.pitch')}
          </span>
        </span>
        {enCours === offre.slugMois
          ? <Loader2 size={14} className="flex-shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
          : <ArrowUpRight size={14} className="flex-shrink-0 text-muted-foreground" aria-hidden="true" />}
      </button>
      <button
        type="button"
        onClick={() => void payer(offre.slugAn)}
        disabled={enCours !== null}
        className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-60"
      >
        {t('max.ouAn', { prix: prixCourt(offre.an) })}
        {enCours === offre.slugAn && <Loader2 size={11} className="animate-spin" aria-hidden="true" />}
      </button>
      {refus && <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-400" role="alert">{refus}</p>}
    </div>
  )
}
