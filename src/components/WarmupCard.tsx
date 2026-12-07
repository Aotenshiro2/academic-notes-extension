import React, { useState } from 'react'
import { Sunrise, ChevronDown, ChevronRight, Trash2, Lock } from 'lucide-react'
import ConfirmDialog from './ConfirmDialog'
import PointAttention, { PastilleAttention } from './PointAttention'
import { t, type CleI18n } from '@/lib/i18n'
import type { LimitesDuJour, NoteWarmup } from '@/types/academic'
import { aDesLimites, estActeeCeJour, lireLimite } from '@/lib/coupe-circuit/compteur-jour'
import { useMontantsCaches } from '@/lib/montants-caches'

// Coupe-circuit, étape 3 « Compter » : les limites du jour, posées au warmup.
// Trois champs au choix. Un champ vide n'est pas surveillé.
const LIMITES: { key: keyof LimitesDuJour; label: CleI18n; exemple: string; entier: boolean }[] = [
  { key: 'perteMax', label: 'warmup.limitePerte', exemple: '200', entier: false },
  { key: 'tradesMax', label: 'warmup.limiteTrades', exemple: '3', entier: true },
  { key: 'pertesDaffileeMax', label: 'warmup.limiteAffilee', exemple: '2', entier: true },
]

// Warmup de séance, lancé DANS la note quand on est prêt à trader (le pendant du
// cooldown-par-trade). Non imposé : une note de cours l'ignore. Le débrief de fin,
// lui, est attaché à chaque trade (CooldownPopover).

// Clés du dictionnaire, traduites au rendu.
const FIELDS: { key: 'physical' | 'emotional' | 'dominantThought' | 'objective'; label: CleI18n; hint: CleI18n }[] = [
  { key: 'physical', label: 'warmup.physique', hint: 'warmup.physiqueAide' },
  { key: 'emotional', label: 'warmup.emotionnel', hint: 'warmup.emotionnelAide' },
  { key: 'dominantThought', label: 'warmup.pensee', hint: 'warmup.penseeAide' },
  { key: 'objective', label: 'warmup.objectif', hint: 'warmup.objectifAide' },
]

function hasContent(w?: NoteWarmup): boolean {
  return !!(w && (w.physical || w.emotional || w.dominantThought || w.objective || w.doneAt || aDesLimites(w.limites)))
}

/**
 * Warmup lancé mais jamais renseigné. À distinguer de `hasContent`, qui compte
 * `doneAt` — or `doneAt` est estampillé DÈS le clic sur « Lancer un warmup » :
 * un warmup déclenché par erreur est donc « fait » sans contenir une ligne.
 * Celui-là se supprime sans confirmation.
 */
function isBlank(w?: NoteWarmup): boolean {
  return !(w && (w.physical || w.emotional || w.dominantThought || w.objective || w.emotionLevel !== undefined || aDesLimites(w.limites)))
}

function gaugeStyle(v: number) {
  const color = v < 34 ? '#22c55e' : v < 67 ? '#f59e0b' : '#ef4444'
  const label = v < 34 ? t('warmup.calme') : v < 67 ? t('warmup.modere') : t('warmup.charge')
  return { color, label }
}

interface WarmupCardProps {
  warmup?: NoteWarmup
  onSave: (patch: Partial<NoteWarmup>) => void
  /** Heure de lancement affichée dans l'en-tête (warmups multiples dans le fil) */
  timeLabel?: string
  /** Ouvre la carte dès le rendu (warmup fraîchement lancé) */
  defaultOpen?: boolean
  /** Absent = warmup non supprimable (ancien modèle, sans identifiant) */
  onDelete?: () => void
}

export default function WarmupCard({ warmup, onSave, timeLabel, defaultOpen, onDelete }: WarmupCardProps) {
  const filled = hasContent(warmup)
  const [open, setOpen] = useState(defaultOpen ?? filled)
  const [gauge, setGauge] = useState(warmup?.emotionLevel ?? 0)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const caches = useMontantsCaches()
  // Limites actées aujourd'hui : plus modifiables, et le warmup ne se supprime
  // plus (sinon l'engagement se contourne d'un clic). Demain, il redevient libre.
  const actees = estActeeCeJour(warmup?.limites, Date.now())

  // Warmup vide (clic malencontreux) → on retire sans rien demander ;
  // warmup renseigné → confirmation, c'est du journal personnel
  const requestDelete = () => {
    if (!onDelete) return
    if (isBlank(warmup)) onDelete()
    else setConfirmDelete(true)
  }

  // Rien de rempli et replié → simple lanceur discret (le warmup n'est pas obligatoire)
  if (!open && !filled) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-500/5 transition-colors"
      >
        <Sunrise size={15} className="flex-shrink-0" />
        <span className="text-xs font-medium">{t('warmup.lancer')}</span>
        <span className="text-[10px] text-muted-foreground ml-auto hidden sm:inline">{t('warmup.lancerAide')}</span>
      </button>
    )
  }

  const g = gaugeStyle(gauge)

  return (
    <div className="group rounded-lg border border-blue-500/20 bg-blue-500/5 overflow-hidden">
      <div className="flex items-center px-3 py-2">
        <button onClick={() => setOpen(o => !o)} className="flex-1 min-w-0 flex items-center gap-1.5">
          <Sunrise size={14} className="text-blue-500 flex-shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">Warmup</span>
          {timeLabel && <span className="text-[10px] text-muted-foreground">· {timeLabel}</span>}
          {filled && <span className="text-[10px] font-medium ml-auto" style={{ color: g.color }}>{gauge} · {g.label}</span>}
          {open
            ? <ChevronDown size={13} className={`text-muted-foreground ${filled ? 'ml-1.5' : 'ml-auto'}`} />
            : <ChevronRight size={13} className={`text-muted-foreground ${filled ? 'ml-1.5' : 'ml-auto'}`} />}
        </button>
        {onDelete && !actees && (
          <button
            onClick={requestDelete}
            className="ml-1.5 p-1 flex-shrink-0 text-muted-foreground/50 hover:text-red-500 rounded opacity-0 group-hover:opacity-100"
            title={t('warmup.supprimer')}
            aria-label={t('warmup.supprimer')}
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>

      {open && (
        <div className="px-3 pb-3 space-y-2.5">
          {/* Le point d'attention (1.9.2) : en tête, avant les questions. Il ne
              se montre que pour la séance en cours et au-dessus du seuil. */}
          {warmup && <PointAttention warmup={warmup} onSave={onSave} />}
          {FIELDS.map(f => (
            <div key={f.key}>
              {/* « Je le garde en tête » : la pastille, au-dessus de l'objectif */}
              {f.key === 'objective' && warmup?.attention?.garde && (
                <div className="mb-1.5"><PastilleAttention warmup={warmup} /></div>
              )}
              <div className="text-[11px] font-medium mb-0.5 text-blue-600 dark:text-blue-400">{t(f.label)}</div>
              <textarea
                defaultValue={warmup?.[f.key] ?? ''}
                onBlur={e => { const v = e.target.value; if (v !== (warmup?.[f.key] ?? '')) onSave({ [f.key]: v }) }}
                placeholder={t(f.hint)}
                rows={1}
                className="w-full resize-y rounded-md px-2.5 py-1.5 text-[13px] bg-background border border-border text-foreground outline-none focus:border-primary"
                style={{ minHeight: 34 }}
              />
            </div>
          ))}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">{t('warmup.emotionAccumulee')}</span>
              <span className="text-[11px] font-semibold" style={{ color: g.color }}>{gauge} · {g.label}</span>
            </div>
            <input
              type="range" min={0} max={100} value={gauge}
              onChange={e => setGauge(Number(e.target.value))}
              onPointerUp={() => onSave({ emotionLevel: gauge })}
              onBlur={() => onSave({ emotionLevel: gauge })}
              className="w-full" style={{ accentColor: g.color }}
            />
            <p className="text-[10px] mt-0.5 text-muted-foreground">{t('warmup.pasDeZero')}</p>
          </div>
          <div className="pt-2.5 border-t border-blue-500/15">
            <div className="text-[11px] font-medium mb-1 text-blue-600 dark:text-blue-400">{t('warmup.limites')}</div>
            <div className="grid grid-cols-3 gap-2">
              {LIMITES.map(l => (
                <label key={l.key} className="block min-w-0">
                  <span className="block text-[10px] leading-tight text-muted-foreground mb-0.5">{t(l.label)}</span>
                  <input
                    type="text"
                    inputMode={l.entier ? 'numeric' : 'decimal'}
                    defaultValue={warmup?.limites?.[l.key] ?? ''}
                    placeholder={actees ? '' : l.exemple}
                    disabled={actees}
                    onBlur={e => {
                      const v = lireLimite(e.target.value, l.entier)
                      e.target.value = v == null ? '' : String(v)
                      if (v === warmup?.limites?.[l.key]) return
                      const limites: LimitesDuJour = { ...(warmup?.limites ?? {}) }
                      if (v == null) delete limites[l.key]
                      else limites[l.key] = v
                      onSave({ limites })
                    }}
                    // Montants cachés (partage d'écran) : la perte max s'affiche en points.
                    style={caches && l.key === 'perteMax' ? ({ WebkitTextSecurity: 'disc' } as React.CSSProperties) : undefined}
                    className="w-full rounded-md px-2 py-1 text-[13px] tabular-nums bg-background border border-border text-foreground outline-none focus:border-primary disabled:opacity-70 disabled:cursor-not-allowed"
                  />
                </label>
              ))}
            </div>
            {actees ? (
              <p className="text-[11px] mt-1.5 flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                <Lock size={11} className="flex-shrink-0" />
                {t('warmup.limitesActees', {
                  heure: new Date(warmup?.limites?.acteesA ?? 0).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                })}
              </p>
            ) : (
              <>
                <p className="text-[10px] mt-1 text-muted-foreground">{t('warmup.limitesAide')}</p>
                {aDesLimites(warmup?.limites) && (
                  <button
                    type="button"
                    onClick={() => onSave({ limites: { ...(warmup?.limites ?? {}), acteesA: Date.now() } })}
                    title={t('warmup.acterAide')}
                    className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-blue-500/40 px-2.5 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
                  >
                    <Lock size={11} className="flex-shrink-0" />
                    {t('warmup.acter')}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmDelete}
        title={t('warmup.supprimerTitre')}
        message={t('warmup.supprimerMessage')}
        onConfirm={() => { setConfirmDelete(false); onDelete?.() }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
