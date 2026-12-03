// « Mon forfait » — écran de vente (31/08/2026, refait après retour de Brice).
//
// La v0 du 28/08 annonçait le mentorat comme « bientôt » ; c'était vrai ce
// jour-là et faux depuis la 1.8.1. Ma première reprise était juste sur le fond
// mais ratée sur la forme : quatre cartes de couleurs différentes empilées et
// des paragraphes là où il fallait des coches.
//
// La forme vient maintenant de trois modèles choisis par Brice dans le
// catalogue 21st.dev — « Pricing Card » d'Efferd, « Pricing Plan Card » de
// Cnippet, « Pricing Cards » de prebuiltui. Leur ADN commun :
//   une bascule de période en haut, un PRIX ÉNORME avec le prix barré à côté,
//   une liste courte à coches, un bouton plein sur toute la largeur,
//   un seul accent de couleur et un anneau autour de la carte.
// Le cadenas qui s'ouvre est l'idée de Brice : il dit « ça se débloque » sans
// une seule ligne de texte.
//
// L'écran s'adapte au forfait : on ne vend rien à un membre dont l'adhésion
// ouvre déjà le Premium, sauf la porte discrète vers le Max.
//
// Texte revu le 01/10/2026 (mise en page inchangée) : la carte de vente dit
// que Carnet Premium est inclus pour les membres du Live Club et du 10% Club
// (fait confirmé par Brice le 01/10, déjà écrit sur /library/extension), et le
// rappel du gratuit cite « Analyser avec une IA », qui marche sans clé. Tous
// les textes passent par le dictionnaire (clés `forfait.*`).
//
// 1.13.3 (03/12/2026, brief porte-vers-le-max) : les forfaits de fin novembre.
// Depuis le lancement du Max (27/11), le niveau 'club' du journal est celui du
// Max, et les adhésions donnent le Premium : l'écran disait « Tout est déjà
// ouvert, ton accès vient de ton adhésion » à un acheteur du Max, et « ton
// abonnement paie l'IA » à un membre du Live Club. Il lit maintenant le forfait
// (forfait-max.ts) : Libre, Premium (payé ou compris), Max, Duo, Duo Max.
// Sous la carte, la porte vers le Max (PorteMax) pour tous sauf un Max, et la
// liste des forfaits avec le sien marqué.
import React, { useEffect, useState } from 'react'
import { ArrowLeft, BadgeCheck, Check, Loader2, Unlock, ShieldCheck } from 'lucide-react'
import { fetchAccesCaptureIA, type NiveauIA } from '@/lib/sync'
import { getSession } from '@/lib/auth'
import { t, type CleI18n } from '@/lib/i18n'
// L'offre et le lien pré-rempli vivent dans lib/offres : la carte d'upsell du
// mentorat lit la même source, sinon les deux prix divergent (c'était le cas).
import { OFFRES, formatPrix, lienPaiement, prixCourt, type Periode } from '@/lib/offres'
// 1.9.0 : « Soutenir le Carnet », sous « Tout est déjà ouvert » (labo du soutien, 11/11/2026).
import { lireSoutien } from '@/lib/soutien-api'
import type { EtatSoutien } from '@/lib/soutien-carnet'
import { SoutienCarnet } from './SoutienCarnet'
import { forfaitDe, porteMaxDe, OFFRES_MAX, PRIX_FORFAITS, type Forfait } from '@/lib/forfait-max'
import { PorteMax } from './PorteMax'

const AVANTAGES: CleI18n[] = [
  'forfait.avantageCapture',
  'forfait.avantageGraphiques',
  'forfait.avantageNotes',
  'forfait.avantageMentorat',
]

/** Le titre et la phrase de la carte d'un forfait actif. */
const CARTE: Record<Exclude<Forfait, 'aucun' | 'libre'>, { titre: CleI18n; texte: CleI18n }> = {
  'premium': { titre: 'forfait.premiumActif', texte: 'forfait.merci' },
  'premium-inclus': { titre: 'forfait.premiumActif', texte: 'forfait.parAdhesion' },
  'duo': { titre: 'forfait.duoActif', texte: 'forfait.merci' },
  'carnet-max': { titre: 'forfait.maxActif', texte: 'forfait.merciMax' },
  'duo-max': { titre: 'forfait.duoMaxActif', texte: 'forfait.merciMax' },
  'equipe': { titre: 'forfait.toutOuvert', texte: 'forfait.equipe' },
}

/** Les forfaits du Carnet, le sien marqué. Une liste repliée : l'écran reste celui de son forfait. */
function ListeForfaits({ actuel }: { actuel: Forfait }) {
  const lignes: { nom: string; prix: string; texte: CleI18n; siens: Forfait[] }[] = [
    { nom: 'Libre', prix: t('forfait.gratuit'), texte: 'forfait.ligneLibre', siens: ['aucun', 'libre'] },
    { nom: 'Premium', prix: t('max.prixMois', { prix: formatPrix(PRIX_FORFAITS.premium.mois) }), texte: 'forfait.lignePremium', siens: ['premium', 'premium-inclus'] },
    { nom: 'Max', prix: t('max.prixMois', { prix: formatPrix(OFFRES_MAX['carnet-max'].mois) }), texte: 'forfait.ligneMax', siens: ['carnet-max', 'equipe'] },
    { nom: 'Duo', prix: t('max.prixMois', { prix: formatPrix(PRIX_FORFAITS.duo.mois) }), texte: 'forfait.ligneDuo', siens: ['duo'] },
    { nom: 'Duo Max', prix: t('max.prixMois', { prix: formatPrix(OFFRES_MAX['duo-max'].mois) }), texte: 'forfait.ligneDuoMax', siens: ['duo-max'] },
  ]
  return (
    <details className="group mt-3">
      <summary className="px-1 py-1 text-xs font-medium text-foreground/85 hover:text-foreground cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="group-open:underline underline-offset-4">{t('forfait.liste')}</span>
      </summary>
      <ul className="mt-2 rounded-xl border border-border bg-card p-4 space-y-2.5">
        {lignes.map(l => {
          const sien = actuel !== 'aucun' && l.siens.includes(actuel)
          return (
            <li key={l.nom} className="text-[11px] leading-relaxed text-muted-foreground">
              <span className="font-semibold text-foreground">{l.nom}</span>
              {' · '}{l.prix}
              {sien && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  {t('forfait.leTien')}
                </span>
              )}
              <br />
              {t(l.texte, { premium: prixCourt(PRIX_FORFAITS.premium.an), max: prixCourt(OFFRES_MAX['carnet-max'].an) })}
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function PlansView({ onBack }: { onBack: () => void }) {
  const [niveau, setNiveau] = useState<NiveauIA | null>(null)
  const [forfait, setForfait] = useState<Forfait>('aucun')
  const [email, setEmail] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [periode, setPeriode] = useState<Periode>('an')
  const [chargement, setChargement] = useState(true)
  const [soutien, setSoutien] = useState<EtatSoutien | null>(null)

  useEffect(() => {
    let vivant = true
    // Le soutien se lit à part (il passe par Stripe) : l'écran ne l'attend pas, la ligne arrive quand elle est sûre.
    void lireSoutien().then(e => { if (vivant) setSoutien(e) })
    Promise.all([fetchAccesCaptureIA(), getSession()])
      .then(([{ acces }, session]) => {
        if (!vivant) return
        if (acces) {
          setNiveau(acces.niveau)
          setForfait(forfaitDe(acces))
        }
        setEmail(session?.user?.email ?? null)
        setUserId(session?.user?.id ?? null)
      })
      .catch(() => { /* hors ligne : l'offre s'affiche sans personnalisation */ })
      .finally(() => { if (vivant) setChargement(false) })
    return () => { vivant = false }
  }, [])

  const entete = (
    <div className="flex items-center gap-2 mb-4">
      <button
        onClick={onBack}
        className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
        aria-label={t('commun.retour')}
      >
        <ArrowLeft size={16} />
      </button>
      <BadgeCheck size={16} className="text-muted-foreground flex-shrink-0" />
      <h2 className="text-sm font-semibold text-foreground">{t('menu.forfait')}</h2>
    </div>
  )

  // Une ligne, pas une carte : le gratuit n'a pas à être vendu, juste rassuré.
  const rappelGratuit = (
    <p className="text-[11px] text-muted-foreground leading-relaxed pt-3 border-t border-border">
      {t('forfait.rappelGratuit')}
    </p>
  )

  if (chargement) {
    return (
      <div className="flex-1 overflow-y-auto scrollbar-thin p-4">
        {entete}
        <div className="flex items-center justify-center py-10">
          <Loader2 size={20} className="animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  const porte = porteMaxDe(forfait)

  if (forfait !== 'aucun' && forfait !== 'libre') {
    const carte = CARTE[forfait]
    const avecMax = forfait === 'carnet-max' || forfait === 'duo-max' || forfait === 'equipe'
    const avantages: CleI18n[] = avecMax ? [...AVANTAGES, 'forfait.avantageMax'] : AVANTAGES
    return (
      <div className="flex-1 overflow-y-auto scrollbar-thin p-4">
        {entete}
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center justify-center w-11 h-11 rounded-full bg-emerald-500/10 mb-3">
            <Unlock size={20} className="text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-sm font-semibold text-foreground mb-1">{t(carte.titre)}</p>
          <p className="text-xs text-muted-foreground leading-relaxed">{t(carte.texte)}</p>
          <ul className="mt-4 space-y-2">
            {avantages.map(a => (
              <li key={a} className="flex items-start gap-2 text-xs text-foreground/85">
                <Check size={14} className="mt-0.5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={2.6} />
                {t(a)}
              </li>
            ))}
          </ul>
          <div className="mt-4">{rappelGratuit}</div>
        </div>
        {porte && <PorteMax produit={porte} />}
        <SoutienCarnet niveau={niveau} etat={soutien} />
        <ListeForfaits actuel={forfait} />
      </div>
    )
  }

  const offre = OFFRES[periode]
  const note = offre.totalAn !== null && offre.economie !== null
    ? t('forfait.noteAn', { total: formatPrix(offre.totalAn), economie: formatPrix(offre.economie) })
    : t('forfait.noteMois')

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin p-4">
      {entete}

      {/* La carte, anneau compris. Un seul bloc, un seul accent. */}
      <div className="rounded-2xl border border-border bg-card p-5">

        {/* Bascule de période, reprise du modèle d'Efferd : c'est elle qui
            porte la remise, et elle est la première chose qu'on voit. */}
        <div className="flex items-center p-0.5 rounded-lg bg-muted mb-5">
          {(['mois', 'an'] as Periode[]).map(p => (
            <button
              key={p}
              onClick={() => setPeriode(p)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                periode === p ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {p === 'mois' ? t('forfait.mensuel') : t('forfait.annuel')}
              {p === 'an' && (
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  {t('forfait.remise')}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-muted-foreground">Carnet Premium</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-muted text-muted-foreground">
            {t('forfait.lancement')}
          </span>
        </div>

        {/* Le prix domine. Le cadenas ouvert à sa hauteur dit ce que ça fait. */}
        <div className="flex items-center gap-2.5 mb-1.5">
          <Unlock size={26} className="text-muted-foreground flex-shrink-0" strokeWidth={1.7} />
          <span className="text-[42px] leading-none font-bold tracking-tight text-foreground">
            {formatPrix(offre.prix)}
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-xs text-muted-foreground">{t('forfait.parMois')}</span>
            {offre.barre !== null && (
              <span className="text-xs text-muted-foreground/60 line-through">{formatPrix(offre.barre)}</span>
            )}
          </span>
        </div>
        {/* La seconde ligne évite à un membre de payer ce qu'il a déjà : sans
            elle, quelqu'un qui n'est pas connecté, ou connecté avec un autre
            email, ne voit qu'un prix. */}
        <p className="text-[11px] text-muted-foreground mb-5">
          {note}
          <br />
          {t('forfait.inclusMembres')}
        </p>

        <ul className="space-y-2.5 mb-5">
          {AVANTAGES.map(a => (
            <li key={a} className="flex items-start gap-2.5 text-[13px] text-foreground/90">
              <Check size={15} className="mt-0.5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={2.6} />
              {t(a)}
            </li>
          ))}
        </ul>

        <a
          href={lienPaiement(offre.lien, email, userId)}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-foreground text-background hover:opacity-90 text-sm font-semibold transition-opacity"
        >
          <Unlock size={16} strokeWidth={2.2} />
          {t('forfait.debloquer')}
        </a>

        <p className="flex items-center justify-center gap-1.5 text-[10.5px] text-muted-foreground mt-3">
          <ShieldCheck size={12} className="flex-shrink-0" />
          {email
            ? t('forfait.paiementEmail', { email })
            : t('forfait.paiementConnexion')}
        </p>

        <div className="mt-4">{rappelGratuit}</div>
      </div>
      {/* Le Max se choisit ici, pas sur la page de vente : une ligne sous la carte du Premium. */}
      {porte && <PorteMax produit={porte} />}
      <ListeForfaits actuel={forfait} />
    </div>
  )
}

export default PlansView
