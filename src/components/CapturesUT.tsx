// « Capturer mes UT » (1.13.7) : l'indicateur discret pendant les 2 minutes.
// Il dit jusqu'à quand, ce qui est déjà capturé, et laisse arrêter. Posé
// au-dessus de la barre de capture, comme l'écoute de la vidéo.
import React from 'react'
import { Layers, Square } from 'lucide-react'
import { t, locale } from '@/lib/i18n'
import type { EtatCapturesUT } from '@/lib/use-captures-ut'

interface Props {
  etat: EtatCapturesUT
  onArreter: () => void
}

export default function CapturesUT({ etat, onArreter }: Props) {
  if (!etat.actif) return null
  const heure = etat.jusqua
    ? new Date(etat.jusqua).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    : ''
  return (
    <div
      className="mb-2 flex items-center gap-2 rounded-lg border border-border bg-popover px-3 py-1.5 text-xs text-muted-foreground"
      role="status"
      data-captures-ut
    >
      <Layers size={14} className="text-sky-500 flex-shrink-0" />
      <div className="min-w-0 flex-1">
        {etat.mode === 'C' ? (
          <>
            <div className="text-foreground" data-captures-ut-etape>{etat.etape || t('capturesUT.enCoursC')}</div>
            <div data-captures-ut-prises>{etat.prises ? t('capturesUT.prises', { uts: etat.prises }) : t('capturesUT.attenteC')}</div>
          </>
        ) : (
          <>
            <div className="text-foreground">{t('capturesUT.enCours', { heure })}</div>
            <div data-captures-ut-prises>{etat.prises ? t('capturesUT.prises', { uts: etat.prises }) : t('capturesUT.attente')}</div>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={onArreter}
        data-captures-ut-arreter
        className="flex items-center gap-1 rounded-md px-2 py-1 text-foreground hover:bg-muted transition-colors"
      >
        <Square size={12} />
        {t('capturesUT.arreter')}
      </button>
    </div>
  )
}
