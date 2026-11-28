// Écouter la vidéo (1.12) : l'avertissement avant de démarrer, puis le
// bandeau pendant l'écoute (rappel discret, texte qui avance, Arrêter).
// Posé au-dessus de la barre de capture : pas d'écran à part.
import React from 'react'
import { Headphones, Loader2, Square, Pause } from 'lucide-react'
import { t } from '@/lib/i18n'
import type { EtatEcoute } from '@/lib/use-ecoute-video'

interface Props {
  etat: EtatEcoute
  onConfirmer: () => void
  onAnnuler: () => void
  onArreter: () => void
}

export default function EcouteVideo({ etat, onConfirmer, onAnnuler, onArreter }: Props) {
  if (etat.etape === 'repos') return null

  if (etat.etape === 'avertissement') {
    const { video, premiere } = etat
    return (
      <div className="mb-2 bg-popover border border-border rounded-xl shadow-sm p-3 text-sm animate-scale-in" role="dialog" aria-label={t('ecoute.avertTitre')}>
        <div className="flex items-center gap-2 font-medium text-foreground">
          <Headphones size={16} className="text-violet-500 flex-shrink-0" />
          {t('ecoute.avertTitre')}
        </div>
        {video.sousTitres && (
          <p className="mt-2 text-foreground">{t('ecoute.sousTitres')}</p>
        )}
        <p className="mt-2 text-foreground">{t('ecoute.avert')}</p>
        <p className="mt-1 text-muted-foreground">{t('ecoute.avertDuree')}</p>
        {premiere && <p className="mt-1 text-muted-foreground">{t('ecoute.avertModele')}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={onAnnuler}
            className="px-3 py-1.5 rounded-lg text-sm text-muted-foreground hover:bg-muted transition-colors"
          >
            {t('commun.annuler')}
          </button>
          <button
            type="button"
            onClick={onConfirmer}
            className="px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
          >
            {video.sousTitres ? t('ecoute.demarrerQuandMeme') : t('ecoute.demarrer')}
          </button>
        </div>
      </div>
    )
  }

  const { enLecture, phase, pct, texte } = etat
  const statut =
    phase === 'finalisation' ? t('ecoute.finalisation')
      : phase === 'telechargement' ? t('ecoute.telechargement', { pct: String(pct) })
        : phase === 'transcription' ? t('ecoute.transcription')
          : enLecture ? t('ecoute.enEcoute')
            : texte ? t('ecoute.enPause') : t('ecoute.attenteLecture')
  const occupe = phase !== 'attente'

  return (
    <div className="mb-2 bg-popover border border-border rounded-xl shadow-sm p-3 text-sm" aria-live="polite" data-ecoute-video>
      <div className="flex items-center gap-2">
        {occupe
          ? <Loader2 size={16} className="text-violet-500 flex-shrink-0 animate-spin" />
          : enLecture
            ? <Headphones size={16} className="text-violet-500 flex-shrink-0 animate-pulse" />
            : <Pause size={16} className="text-muted-foreground flex-shrink-0" />}
        <span className="font-medium text-foreground flex-1 min-w-0 truncate">{statut}</span>
        <button
          type="button"
          onClick={onArreter}
          disabled={phase === 'finalisation'}
          title={t('ecoute.arreterAide')}
          className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-foreground border border-border hover:bg-muted transition-colors disabled:opacity-50"
        >
          <Square size={12} />
          {t('ecoute.arreter')}
        </button>
      </div>
      {texte && (
        <p className="mt-2 text-xs text-foreground line-clamp-3" dir="auto">
          {texte.length > 280 ? '...' + texte.slice(-280) : texte}
        </p>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">{t('ecoute.rappel')}</p>
    </div>
  )
}
