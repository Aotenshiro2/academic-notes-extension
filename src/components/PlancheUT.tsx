// Les captures d'UT rangées dans la note (04/12/2026, modèle : le journal
// Notion d'Adrien). Une planche = une suite de captures d'UT qui se suivent
// dans le fil ; elle se range par étape de routine (section titrée), puis par
// UT de la plus grande à la plus petite, sous un bandeau de couleur par
// famille (mois, semaine, jour, heures, minutes). Sous chaque bandeau : les
// captures, et une ligne de texte libre. Le rangement est calculé
// (lib/planche-ut.ts) : les blocs restent à plat dans la note.
import React, { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { t } from '@/lib/i18n'
import storage from '@/lib/storage'
import type { NoteMessage } from '@/types/academic'
import { ligneDepuisHtml, ligneVersHtml, rangerPlanche, type FamilleUT, type GroupeUT } from '@/lib/planche-ut'

/** Une couleur par famille, lisible en clair et en sombre (classes écrites en entier pour Tailwind). */
const COULEURS: Record<FamilleUT, string> = {
  mois: 'bg-violet-500/15 text-violet-800 border-violet-500/40 dark:bg-violet-400/15 dark:text-violet-200 dark:border-violet-400/40',
  semaine: 'bg-indigo-500/15 text-indigo-800 border-indigo-500/40 dark:bg-indigo-400/15 dark:text-indigo-200 dark:border-indigo-400/40',
  jour: 'bg-sky-500/15 text-sky-800 border-sky-500/40 dark:bg-sky-400/15 dark:text-sky-200 dark:border-sky-400/40',
  heures: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/40 dark:bg-emerald-400/15 dark:text-emerald-200 dark:border-emerald-400/40',
  minutes: 'bg-amber-500/15 text-amber-800 border-amber-500/40 dark:bg-amber-400/15 dark:text-amber-200 dark:border-amber-400/40',
  secondes: 'bg-rose-500/15 text-rose-800 border-rose-500/40 dark:bg-rose-400/15 dark:text-rose-200 dark:border-rose-400/40',
  autre: 'bg-slate-500/15 text-slate-800 border-slate-500/40 dark:bg-slate-400/15 dark:text-slate-200 dark:border-slate-400/40',
}

interface Props {
  noteId: string
  messages: NoteMessage[]
  /** Le rendu d'une capture : le bloc image de la note, avec ses gestes (agrandir, supprimer). */
  renderImage: (m: NoteMessage) => React.ReactNode
  /** Le « + » d'un bandeau : absent (plein écran), pas de « + ». */
  onAjouter?: (uniteTemps: string | null, etape: string | null, apres: string) => void
  /** Une ligne écrite : relire la note. */
  onChange: () => void
  /** Une capture est en cours : le « + » attend. */
  occupe?: boolean
}

function LigneSousBandeau({ noteId, groupe, etape, apres, onChange }: {
  noteId: string; groupe: GroupeUT<NoteMessage>; etape: string | null; apres: string; onChange: () => void
}) {
  const initiale = ligneDepuisHtml(groupe.ligne?.content)
  const [texte, setTexte] = useState(initiale)
  useEffect(() => { setTexte(initiale) }, [initiale])
  const enregistrer = async () => {
    if (texte.trim() === initiale) return
    const html = ligneVersHtml(texte)
    if (groupe.ligne) {
      await storage.updateMessage(noteId, groupe.ligne.id, { content: html })
    } else if (html) {
      await storage.addMessageToNote(noteId, {
        type: 'text',
        content: html,
        captureUT: true,
        uniteTemps: groupe.uniteTemps,
        ...(etape ? { etapeRoutine: etape } : {}),
        metadata: { ligneUT: true },
      }, { afterMessageId: apres })
    }
    onChange()
  }
  return (
    <input
      type="text"
      value={texte}
      onChange={e => setTexte(e.target.value)}
      onBlur={() => { void enregistrer() }}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      placeholder={t('planche.lignePlaceholder')}
      aria-label={t('planche.ligneLabel', { ut: groupe.nom ?? '' })}
      data-ligne-ut={groupe.cle || 'autre'}
      className="w-full bg-transparent border-0 border-b border-dashed border-border/70 px-1 py-0.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-foreground/40"
    />
  )
}

export default function PlancheUT({ noteId, messages, renderImage, onAjouter, onChange, occupe }: Props) {
  const sections = rangerPlanche(messages)
  const apres = messages[messages.length - 1]?.id
  return (
    <div className="space-y-3 py-1" data-planche-ut>
      {sections.map(section => (
        <section key={section.etape ?? '-'} data-section-routine={section.etape ?? ''} className="space-y-2">
          {section.etape && (
            <h3 className="text-sm font-semibold text-foreground border-b border-border pb-0.5">{section.etape}</h3>
          )}
          {section.groupes.map(groupe => {
            const titre = groupe.nom ?? (section.etape ? t('planche.page') : t('planche.disposition'))
            return (
              <div key={groupe.cle || 'autre'} className="space-y-1.5" data-groupe-ut={groupe.cle || 'autre'}>
                <div className={`flex items-center gap-2 rounded-md border px-2 py-0.5 ${COULEURS[groupe.famille]}`} data-bandeau-ut={groupe.cle || 'autre'} data-famille={groupe.famille}>
                  <span className="text-xs font-semibold tracking-wide">{titre}</span>
                  {groupe.images.length > 1 && <span className="text-[10px] opacity-70">{t('planche.nbCaptures', { n: groupe.images.length })}</span>}
                  <span className="flex-1" />
                  {onAjouter && apres && (
                    <button
                      type="button"
                      disabled={occupe}
                      onClick={() => onAjouter(groupe.uniteTemps, section.etape, apres)}
                      className="flex items-center justify-center w-5 h-5 rounded hover:bg-background/60 disabled:opacity-40"
                      title={t('planche.ajouter', { ut: titre })}
                      aria-label={t('planche.ajouter', { ut: titre })}
                      data-ajouter-ut={groupe.cle || 'autre'}
                    >
                      <Plus size={12} />
                    </button>
                  )}
                </div>
                {groupe.images.map(m => <div key={m.id}>{renderImage(m)}</div>)}
                {apres && <LigneSousBandeau noteId={noteId} groupe={groupe} etape={section.etape} apres={apres} onChange={onChange} />}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
