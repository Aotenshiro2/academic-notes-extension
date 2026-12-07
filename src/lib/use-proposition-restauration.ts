import { useCallback, useEffect, useRef, useState } from 'react'
import { getSession } from './auth'
import { pullFromJournal } from './sync'
import { toast } from './toast'
import { t } from './i18n'
import { dejaRepondu, noterRepondu, restaurerDepuisJournal } from './restauration-journal'
import { chercherAProposer, notesARecuperer } from './restauration-regles'
import type { NoteFolder } from '@/types/academic'

export interface PropositionRestauration {
  nb: number
  enCours: boolean
  accepter: () => void
  refuser: () => void
}

/**
 * Après connexion, sur un Carnet vide ou presque : « N notes sur ton compte,
 * les récupérer ? ». Une seule lecture du Journal par ouverture ; rien à
 * reprendre, accepté ou refusé : on ne repose plus la question à ce compte.
 */
export function usePropositionRestauration({ connecte, notes, notesChargees, folders, recharger }: {
  connecte: boolean | null
  notes: { id: string; url?: string | null }[]
  notesChargees: boolean
  folders: NoteFolder[]
  recharger: () => Promise<void>
}): PropositionRestauration | null {
  const [etat, setEtat] = useState<{ userId: string; nb: number; tirage: Awaited<ReturnType<typeof pullFromJournal>> } | null>(null)
  const [enCours, setEnCours] = useState(false)
  const cherche = useRef(false)
  const nbLocales = notes.length

  useEffect(() => {
    if (cherche.current || !chercherAProposer({ connecte, notesChargees, nbLocales, dejaRepondu: false })) return
    cherche.current = true
    void (async () => {
      const userId = (await getSession())?.user?.id
      if (!userId || await dejaRepondu(userId)) return
      const tirage = await pullFromJournal()
      if (tirage.error) { cherche.current = false; return }
      const nb = notesARecuperer(notes, tirage.notes).length
      if (nb === 0) { await noterRepondu(userId); return }
      setEtat({ userId, nb, tirage })
    })()
  }, [connecte, notesChargees, nbLocales, notes])

  const refuser = useCallback(() => {
    if (!etat) return
    void noterRepondu(etat.userId)
    setEtat(null)
  }, [etat])

  const accepter = useCallback(() => {
    if (!etat || enCours) return
    setEnCours(true)
    void (async () => {
      const r = await restaurerDepuisJournal(notes, folders, etat.tirage)
      setEnCours(false)
      if (r.error) { toast.error(t('restauration.echec')); return }
      await noterRepondu(etat.userId)
      setEtat(null)
      await recharger()
      toast.success(t('restauration.faite', { n: String(r.imported) }))
    })()
  }, [etat, enCours, notes, folders, recharger])

  return etat ? { nb: etat.nb, enCours, accepter, refuser } : null
}
