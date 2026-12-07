import React from 'react'
import { t } from '@/lib/i18n'
import { Camera, History, Sparkles, Loader2, DownloadCloud } from 'lucide-react'
import type { PropositionRestauration } from '@/lib/use-proposition-restauration'
import { formatSmartDate } from '@/lib/date-utils'
import { noteLaPlusRecente } from '@/lib/ecrans-carnet'
import type { NoteSummary } from '@/types/academic'
import ActivityPanel from './ActivityPanel'

// L'accueil sans note, le même dans le panneau latéral et le plein écran
// (1.8.15) : les cartes de capture, la dernière note, l'activité. Pendant une
// capture intelligente, l'attente remplace les cartes ; son échec s'affiche
// au-dessus.

interface EmptyNoteViewProps {
  onCapturePage?: () => void
  onSmartCapture?: () => void
  isCapturing?: boolean
  /** Capture intelligente en cours : l'attente à la place des cartes. */
  analyseEnCours?: boolean
  /** Message d'échec de la dernière capture intelligente. */
  erreurCapture?: string | null
  /** Absent : la note la plus récente de `notes`. */
  lastNote?: NoteSummary
  onSelectNote?: (id: string) => void
  /** Même signal que dans le menu ＋ : l'anneau arc-en-ciel dit que la capture
   *  passe par l'IA. Il n'était posé que sur le ＋, alors que c'est le MÊME
   *  geste depuis l'accueil (remonté par Brice le 01/09). */
  captureIaActive?: boolean
  /** Résumés de toutes les notes : nourrissent le panneau d'activité. Absent =
   *  pas de panneau. */
  notes?: NoteSummary[]
  /** Après connexion, Carnet vide ou presque : récupérer les notes du compte (07/12/2026). */
  restauration?: PropositionRestauration | null
}

function EmptyNoteView({ onCapturePage, onSmartCapture, isCapturing = false, analyseEnCours = false, erreurCapture = null, lastNote: derniere, onSelectNote, captureIaActive = false, notes, restauration }: EmptyNoteViewProps) {
  const lastNote = derniere ?? (notes ? noteLaPlusRecente(notes) : undefined)

  if (analyseEnCours) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-purple-600 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">{t('smart.analyse')}</p>
        </div>
      </div>
    )
  }

  // Mise en page rééquilibrée avec le panneau d'activité (1.8.9) : la
  // salutation et les cartes se centrent dans la place qui reste, le panneau
  // se cale en bas, juste au-dessus de la barre d'écriture. min-h-full et pas
  // h-full : quand la barre grandit avant l'envoi, ou sur un petit écran,
  // l'accueil défile au lieu d'être coupé en haut (le justify-center d'une
  // boîte trop petite débordait des deux côtés, sans barre de défilement).
  // Sur un panneau bas, la phrase d'aide s'efface d'abord. Plus d'icône de
  // livre au-dessus de la salutation, cartes un peu plus basses (live du 07/12).
  return (
    <div className="flex flex-col items-center min-h-full">
      {erreurCapture && (
        <div className="self-stretch mx-4 mb-4 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
          <p className="text-sm text-destructive">{erreurCapture}</p>
        </div>
      )}
      <div className="flex-1 flex flex-col items-center justify-center w-full py-6 [@media(max-height:700px)]:py-2">
        {/* Salutation */}
        <div className="text-center mb-6 [@media(max-height:700px)]:mb-3">
          <h2 className="text-2xl font-semibold text-foreground mb-2">
            {t('accueil.titre')}
          </h2>
          <p className="text-muted-foreground max-w-md [@media(max-height:700px)]:hidden">
            {t('accueil.sous')}
          </p>
        </div>

        {/* Actions rapides */}
        <div className="space-y-3 [@media(max-height:700px)]:space-y-2 w-full max-w-md">
          {restauration && (
            <div className="w-full px-3 py-2.5 rounded-lg border border-primary/40 bg-primary/5">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0">
                  {restauration.enCours
                    ? <Loader2 size={16} className="text-primary animate-spin" />
                    : <DownloadCloud size={16} className="text-primary" />}
                </div>
                <div className="flex-1 min-w-0 font-medium text-foreground">
                  {t(restauration.nb > 1 ? 'restauration.titre' : 'restauration.titreUne', { n: String(restauration.nb) })}
                </div>
              </div>
              <div className="text-xs text-muted-foreground mt-1.5">{t('restauration.sous')}</div>
              <div className="flex gap-2 mt-2">
                <button onClick={restauration.accepter} disabled={restauration.enCours}
                  className="px-3 py-1 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                  {t('restauration.recuperer')}
                </button>
                <button onClick={restauration.refuser} disabled={restauration.enCours}
                  className="px-3 py-1 text-sm rounded-md text-muted-foreground hover:bg-muted disabled:opacity-50">
                  {t('restauration.nonMerci')}
                </button>
              </div>
            </div>
          )}
          {/* Bouton Capture intelligente */}
          {onSmartCapture && (
            <button
              onClick={onSmartCapture}
              className={`w-full flex items-center space-x-3 px-3 py-2.5 text-left rounded-lg border border-border hover:bg-muted/50 transition-colors ${captureIaActive ? 'aura-ia' : ''}`}
            >
              <div className="w-8 h-8 bg-muted rounded-lg flex items-center justify-center flex-shrink-0">
                <Sparkles size={16} className="text-foreground" />
              </div>
              <div>
                <div className="font-medium text-foreground">{t('capture.intelligente')}</div>
                <div className="text-sm text-muted-foreground">
                  {captureIaActive ? t('capture.intelligenteSousIA') : t('capture.intelligenteSous')}
                </div>
              </div>
            </button>
          )}

          {/* Bouton Capture */}
          {onCapturePage && (
            <button
              onClick={onCapturePage}
              disabled={isCapturing}
              className="w-full flex items-center space-x-3 px-3 py-2.5 text-left rounded-lg border border-border hover:bg-muted/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="w-8 h-8 bg-green-50 dark:bg-green-900/20 rounded-lg flex items-center justify-center flex-shrink-0">
                {isCapturing
                  ? <Loader2 size={16} className="text-green-600 dark:text-green-400 animate-spin" />
                  : <Camera size={16} className="text-green-600 dark:text-green-400" />
                }
              </div>
              <div>
                <div className="font-medium text-foreground">{isCapturing ? t('capture.enCours') : t('accueil.capturerPage')}</div>
                <div className="text-sm text-muted-foreground">{t('accueil.capturerPageSous')}</div>
              </div>
            </button>
          )}

          {/* Carte dernière conversation */}
          {lastNote && onSelectNote && (
            <button
              onClick={() => onSelectNote(lastNote.id)}
              className="w-full flex items-center space-x-3 px-3 py-2.5 text-left rounded-lg border border-border hover:bg-muted/50 transition-colors"
            >
              <div className="w-8 h-8 bg-blue-50 dark:bg-blue-900/20 rounded-lg flex items-center justify-center flex-shrink-0">
                <History size={16} className="text-blue-600 dark:text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-foreground truncate">{lastNote.title}</div>
                <div className="text-sm text-muted-foreground">
                  {formatSmartDate(lastNote.timestamp)}
                  {lastNote.metadata?.domain && ` • ${lastNote.metadata.domain}`}
                </div>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Activité : sous la dernière carte, au-dessus de la barre d'écriture.
          Collée en bas : quand la barre grandit, ce sont la salutation et les
          cartes qui défilent dessous, le panneau reste contre la barre. Le
          décalage de 1rem (bottom, pb, -mb) couvre le padding du conteneur de
          défilement : sans lui, une carte apparaissait dans la bande sous le
          panneau. */}
      {notes && (
        <div className="carte-activite sticky bottom-[-1rem] -mb-4 pb-4 w-full max-w-md pt-4 [@media(max-height:700px)]:pt-2 bg-background">
          <ActivityPanel notes={notes} />
        </div>
      )}
    </div>
  )
}

export default EmptyNoteView
