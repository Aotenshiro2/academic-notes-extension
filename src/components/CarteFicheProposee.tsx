import React, { useEffect, useState } from 'react'
import { GraduationCap, Loader2, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import { toast } from '../lib/toast'
import storage from '@/lib/storage'
import { ficheDeLaPage, type FicheRecue } from '@/lib/fiche-lecon-reseau'
import { htmlFiche } from '@/lib/fiche-lecon'
import { cleLecon, noteAFiche, absenteEncore, blocsEnTete } from '@/lib/fiche-proposee'
import type { AcademicNote } from '@/types/academic'

// La carte dorée « une fiche de cours existe » en haut d'une note prise sur
// une leçon de l'Académie (Brice, 11/12/2026). Voir lib/fiche-proposee.ts.

const CLE_ABSENTES = 'fichesAbsentes'
const CLE_ECARTEES = 'fichesEcartees'
// Une fiche reçue sert toutes les notes de la même leçon pendant la session :
// une seule demande (donc un seul décompte) par leçon.
const recues = new Map<string, FicheRecue>()

async function lireLocal<T>(cle: string): Promise<T | undefined> {
  try { return (await chrome.storage?.local.get(cle))?.[cle] as T | undefined } catch { return undefined }
}
async function ecrireLocal(cle: string, valeur: unknown): Promise<void> {
  try { await chrome.storage?.local.set({ [cle]: valeur }) } catch { /* rien */ }
}

interface Props {
  note: AcademicNote
  onAjoutee: () => void | Promise<void>
}

export default function CarteFicheProposee({ note, onAjoutee }: Props) {
  const lecon = cleLecon(note.url)
  const dejaLa = noteAFiche(note.messages)
  const [fiche, setFiche] = useState<FicheRecue | null>(null)
  const [enCours, setEnCours] = useState(false)

  useEffect(() => {
    setFiche(null)
    if (!lecon || dejaLa) return
    let annule = false
    void (async () => {
      const ecartees = (await lireLocal<Record<string, true>>(CLE_ECARTEES)) ?? {}
      if (ecartees[note.id]) return
      const connue = recues.get(lecon)
      if (connue) { if (!annule) setFiche(connue); return }
      const absentes = (await lireLocal<Record<string, number>>(CLE_ABSENTES)) ?? {}
      if (absenteEncore(absentes[lecon], Date.now())) return
      const recue = await ficheDeLaPage(note.url).catch(() => null)
      if (!recue) {
        await ecrireLocal(CLE_ABSENTES, { ...absentes, [lecon]: Date.now() })
        return
      }
      recues.set(lecon, recue)
      if (!annule) setFiche(recue)
    })()
    return () => { annule = true }
  }, [note.id, lecon, dejaLa, note.url])

  if (!fiche || dejaLa) return null

  const ecarter = async () => {
    const ecartees = (await lireLocal<Record<string, true>>(CLE_ECARTEES)) ?? {}
    await ecrireLocal(CLE_ECARTEES, { ...ecartees, [note.id]: true })
    setFiche(null)
  }

  const ajouter = async () => {
    setEnCours(true)
    try {
      const ids: string[] = []
      const idTexte = await storage.addMessageToNote(note.id, {
        type: 'text',
        content: htmlFiche(fiche, date => t('fiche.majLe', { date })),
        metadata: {
          bloc: 'fiche-lecon',
          sourceUrl: note.url,
          ficheLecon: { id: fiche.id, statut: fiche.statut, ...(fiche.majLe ? { majLe: fiche.majLe } : {}) },
        },
      })
      if (idTexte) ids.push(idTexte)
      for (const img of fiche.imagesPretes) {
        const id = await storage.addMessageToNote(note.id, {
          type: 'image',
          content: img.content,
          metadata: { alt: img.alt || t('fiche.titre'), sourceUrl: note.url },
        })
        if (id) ids.push(id)
      }
      const apres = await storage.getNote(note.id)
      if (apres) await storage.saveNote({ ...apres, messages: blocsEnTete(apres.messages ?? [], ids) })
      await onAjoutee()
    } catch (e) {
      console.error('[fiche proposee]', e)
      toast.error(t('fiche.ajoutImpossible'))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div className="relative rounded-lg border border-yellow-500/50 bg-yellow-500/10 px-3 py-2.5 my-1.5">
      <button
        onClick={() => void ecarter()}
        className="absolute top-1.5 right-1.5 p-1 rounded text-muted-foreground hover:text-foreground"
        title={t('fiche.ecarter')}
        aria-label={t('fiche.ecarter')}
      >
        <X size={13} />
      </button>
      <div className="flex items-center gap-1.5 text-[13px] font-semibold text-yellow-700 dark:text-yellow-300 pr-6">
        <GraduationCap size={16} className="flex-shrink-0" />
        <span>{t('fiche.existe')}</span>
      </div>
      <p className="mt-1 text-xs text-foreground/90">
        {fiche.titre}
        {fiche.statut !== 'relue' && (
          <span className="ml-1.5 px-1.5 py-px rounded-full text-[10px] border border-yellow-600/40 text-yellow-700 dark:text-yellow-300">{t('fiche.brouillon')}</span>
        )}
      </p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{t('fiche.pourEleves')}</p>
      <button
        onClick={() => void ajouter()}
        disabled={enCours}
        className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-yellow-500 text-black hover:bg-yellow-400 disabled:opacity-60"
      >
        {enCours && <Loader2 size={12} className="animate-spin" />}
        {t('fiche.ajouterEnTete')}
      </button>
    </div>
  )
}
