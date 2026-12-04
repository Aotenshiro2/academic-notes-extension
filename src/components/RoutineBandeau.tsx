// « Lancer ma routine » (04/12/2026) : le petit bandeau qui guide le top-down,
// posé au-dessus de la barre de capture comme l'indicateur des UT. Il dit
// l'étape proposée, coche les étapes faites, et laisse capturer, passer ou
// terminer.
// Panneau étroit (superposé 340 px, compact 380 px, 04/12/2026) : le texte de
// l'étape passe à la ligne, les boutons ne rétrécissent jamais et, sous 360 px,
// « Terminer » et « Passer » ne gardent que leur icône (le titre reste au survol).
import React from 'react'
import { Check, ListChecks, Loader2, SkipForward, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { etapeCourante, libelleEtape, type ProgressionRoutine } from '@/lib/routine-topdown'

interface Props {
  progression: ProgressionRoutine | null
  occupee: boolean
  onCapturer: () => void
  onPasser: () => void
  onTerminer: () => void
}

export default function RoutineBandeau({ progression: p, occupee, onCapturer, onPasser, onTerminer }: Props) {
  if (!p) return null
  const etape = etapeCourante(p)
  return (
    <div className="mb-2 rounded-lg border border-violet-500/40 bg-popover px-3 py-2 text-xs" role="status" data-routine>
      <div className="flex items-start gap-2 min-w-0">
        <ListChecks size={14} className="mt-0.5 text-violet-500 flex-shrink-0" />
        <div className="min-w-0 flex-1 font-medium text-foreground break-words" data-routine-etape>
          {etape
            ? t('routine.etape', { rang: p.courante + 1, total: p.etapes.length, etape: libelleEtape(etape) })
            : t('routine.finie', { faites: p.statuts.filter(s => s === 'faite').length, total: p.etapes.length })}
        </div>
        <button
          type="button"
          onClick={onTerminer}
          disabled={occupee}
          data-routine-terminer
          className="flex flex-shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-50"
          title={t('routine.terminer')}
          aria-label={t('routine.terminer')}
        >
          <X size={12} />
          <span className="max-[359px]:hidden">{t('routine.terminer')}</span>
        </button>
      </div>
      <ol className="mt-1.5 flex flex-wrap gap-1" data-routine-etapes>
        {p.etapes.map((e, i) => {
          const statut = p.statuts[i]
          const courante = !p.finie && i === p.courante
          return (
            <li
              key={e.id}
              data-statut={statut}
              className={`flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 break-words ${
                courante ? 'border-violet-500 text-foreground' : statut === 'faite' ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300' : 'border-border text-muted-foreground'
              } ${statut === 'passee' ? 'line-through' : ''}`}
            >
              {statut === 'faite' && <Check size={10} />}
              {e.nom}
            </li>
          )
        })}
      </ol>
      {etape && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCapturer}
            disabled={occupee}
            data-routine-capturer
            className="flex min-w-0 items-center gap-1.5 rounded-md bg-violet-600 px-2.5 py-1 text-left font-medium text-white hover:bg-violet-700 disabled:opacity-60"
          >
            {occupee && <Loader2 size={12} className="animate-spin" />}
            {occupee ? t('routine.enCours') : t('routine.capturer')}
          </button>
          <button
            type="button"
            onClick={onPasser}
            disabled={occupee}
            data-routine-passer
            className="flex flex-shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-foreground hover:bg-muted disabled:opacity-50"
            title={t('routine.passer')}
            aria-label={t('routine.passer')}
          >
            <SkipForward size={12} />
            <span className="max-[359px]:hidden">{t('routine.passer')}</span>
          </button>
        </div>
      )}
    </div>
  )
}
