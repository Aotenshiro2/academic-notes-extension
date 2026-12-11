import React, { useEffect, useRef, useState } from 'react'
import { AppWindow, Check } from 'lucide-react'
import { t, type CleI18n } from '@/lib/i18n'
import { optionsMenuApparence, type Apparence } from '@/lib/apparence'
import { modePage } from '@/lib/onglet-cible'
import { basculerApparence, preparerBascule, type ContexteBascule } from '@/lib/bascule-apparence'

// 1.13.9, retouche : le bouton d'apparence de l'en-tête (là où était « Détacher »).
// Un clic ouvre quatre choix (la fenêtre détachée depuis le 11/12/2026),
// l'apparence de cette page cochée ; un choix agit
// tout de suite (lib/bascule-apparence.ts) et s'enregistre comme le réglage.

const TITRES: Record<Apparence, CleI18n> = {
  panneau: 'reglages.apparencePanneau',
  compact: 'reglages.apparenceCompact',
  superpose: 'reglages.apparenceSuperpose',
  fenetre: 'reglages.apparenceFenetre',
}

export default function MenuApparence() {
  const [ouvert, setOuvert] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const ctx = useRef<ContexteBascule>({})
  const zone = useRef<HTMLDivElement>(null)
  const courante = modePage()

  // La fenêtre et l'onglet visés sont lus d'avance : le clic sur un choix
  // ouvre la nouvelle apparence sans rien attendre (sinon le navigateur
  // refuse sidePanel.open et action.openPopup).
  useEffect(() => {
    void preparerBascule().then(c => { ctx.current = c }).catch(() => { /* rien */ })
  }, [])

  useEffect(() => {
    if (!ouvert) return
    void preparerBascule().then(c => { ctx.current = c }).catch(() => { /* rien */ })
    const dehors = (e: MouseEvent) => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(false)
    }
    const echap = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false) }
    document.addEventListener('mousedown', dehors)
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('mousedown', dehors)
      document.removeEventListener('keydown', echap)
    }
  }, [ouvert])

  useEffect(() => {
    if (!message) return
    const minuteur = setTimeout(() => setMessage(null), 7000)
    return () => clearTimeout(minuteur)
  }, [message])

  const choisir = (a: Apparence) => {
    setOuvert(false)
    setMessage(null)
    // Aucune attente avant cet appel : il ouvre la nouvelle apparence pendant le geste
    void basculerApparence(a, ctx.current).then(r => {
      if (r === 'repli') setMessage(t('apparence.repli'))
    })
  }

  return (
    <div ref={zone} className="relative">
      <button
        onClick={() => setOuvert(v => !v)}
        className={`p-2 rounded-md transition-colors ${ouvert ? 'text-foreground bg-muted' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
        title={t('apparence.menu')}
        aria-label={t('apparence.menu')}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        data-carnet="menu-apparence"
      >
        <AppWindow size={18} />
      </button>

      {ouvert && (
        <div
          role="menu"
          aria-label={t('apparence.menu')}
          className="absolute right-0 top-full mt-1 z-50 min-w-[200px] rounded-lg border border-border bg-popover shadow-lg py-1"
          data-carnet="menu-apparence-choix"
        >
          {optionsMenuApparence(courante).map(({ apparence, coche }) => (
            <button
              key={apparence}
              role="menuitemradio"
              aria-checked={coche}
              data-apparence={apparence}
              onClick={() => choisir(apparence)}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors text-left"
            >
              <span className="w-4 flex-shrink-0">{coche && <Check size={14} className="text-blue-500" />}</span>
              <span className={coche ? 'font-medium' : ''}>{t(TITRES[apparence])}</span>
            </button>
          ))}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="absolute right-0 top-full mt-1 z-50 w-[240px] rounded-lg border border-border bg-popover shadow-lg px-3 py-2 text-xs text-foreground"
          data-carnet="menu-apparence-repli"
        >
          {message}
        </div>
      )}
    </div>
  )
}
