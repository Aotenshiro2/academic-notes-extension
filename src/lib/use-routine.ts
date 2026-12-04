import { useCallback, useRef, useState } from 'react'
import storage from './storage'
import { toast } from './toast'
import { t } from './i18n'
import type { AcademicNote } from '../types/academic'
import { lireUTAffichee, trouverGraphique } from './captures-ut-chrome'
import type { OptionsCapturesUT } from './use-captures-ut'
import {
  CLE_ROUTINE, bilanRoutine, demarrerRoutine, etapeCourante, etapeFaite, lireRoutine, passerEtape, terminerRoutine,
  titreNoteRoutine, type ProgressionRoutine,
} from './routine-topdown.ts'

/**
 * « Lancer ma routine » (04/12/2026) : le top-down guidé. Crée ou complète la
 * note du jour pour le symbole affiché, puis propose les étapes une à une ;
 * « Capturer cette étape » passe par le mode des réglages (A, B ou C) avec les
 * UT de l'étape, et chaque capture porte le nom de l'étape (la note en fait une
 * section). Rien ne part sans un geste.
 */
export function useRoutine(options: {
  /** La note ouverte : la routine la complète. */
  noteOuverte: string | null
  /** Une note du jour vient d'être créée ou retrouvée : la vue l'ouvre. */
  ouvrirNote: (id: string) => void
  /** Les captures des UT (use-captures-ut) : le mode des réglages. */
  lancerCaptures: (noteId: string, options: OptionsCapturesUT, depuisLancement?: string) => Promise<number>
  /** L'étape sans UT : la page ouverte. */
  capturerPage: (noteId: string, options: OptionsCapturesUT) => Promise<number>
}) {
  const [progression, setProgression] = useState<ProgressionRoutine | null>(null)
  const [occupee, setOccupee] = useState(false)
  const debut = useRef(0)
  /** Routine lancée depuis la proposition au lancement d'un trade : son id (l'UT déjà prise n'est pas reprise). */
  const trade = useRef<string | undefined>(undefined)
  const opts = useRef(options)
  opts.current = options

  /** La note du jour : la note ouverte, sinon celle d'aujourd'hui pour ce symbole, sinon une nouvelle. */
  const noteDuJour = async (): Promise<string | null> => {
    if (opts.current.noteOuverte) return opts.current.noteOuverte
    const onglet = await trouverGraphique()
    const g = onglet ? await lireUTAffichee(onglet) : null
    const jour = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
    const titre = titreNoteRoutine(g?.symbole ?? null, jour)
    const minuit = new Date(); minuit.setHours(0, 0, 0, 0)
    const resumes = await storage.getNoteSummaries(200).catch(() => [])
    const existante = resumes.find(n => n.title === titre && n.timestamp >= minuit.getTime())
    if (existante) { opts.current.ouvrirNote(existante.id); return existante.id }
    const id = Date.now().toString()
    let domain = ''
    try { domain = g?.url ? new URL(g.url).hostname : '' } catch { /* sans domaine */ }
    const note: AcademicNote = {
      id,
      title: titre,
      content: '',
      url: g?.url ?? '',
      timestamp: Date.now(),
      type: 'manual',
      tags: [],
      concepts: [],
      screenshots: [],
      metadata: { domain, title: titre, language: 'fr' },
    }
    await storage.saveNote(note)
    opts.current.ouvrirNote(id)
    return id
  }

  /**
   * Sans argument : la note ouverte ou la note du jour. Avec `dansNote` (la
   * proposition au lancement d'un trade, 04/12/2026) : les étapes se rangent
   * dans la note du trade, et le trade actif les rattache (tradeRef, posé par
   * storage.addMessageToNote) comme les captures d'UT.
   */
  const lancer = useCallback(async (dansNote?: string, tradeId?: string) => {
    if (progression && !progression.finie) return
    const lu = await chrome.storage.local.get(CLE_ROUTINE).catch(() => ({} as Record<string, unknown>))
    const etapes = lireRoutine(lu[CLE_ROUTINE])
    const noteId = dansNote ?? await noteDuJour()
    if (!noteId) return
    trade.current = dansNote ? tradeId : undefined
    debut.current = Date.now()
    setProgression(demarrerRoutine(noteId, etapes))
  }, [progression])

  /** Le dernier bloc de la routine dans la note : l'étape suivante se range après lui, dans la même planche. */
  const dernierBloc = async (p: ProgressionRoutine): Promise<string | null> => {
    const note = await storage.getNote(p.noteId).catch(() => undefined)
    const noms = new Set(p.etapes.map(e => e.nom))
    const blocs = (note?.messages ?? []).filter(m => m.captureUT && m.etapeRoutine && noms.has(m.etapeRoutine) && m.timestamp >= debut.current)
    return blocs.length ? blocs[blocs.length - 1].id : null
  }

  const capturer = useCallback(async () => {
    const p = progression
    const etape = etapeCourante(p)
    if (!p || !etape || occupee) return
    setOccupee(true)
    try {
      const apres = await dernierBloc(p)
      const o: OptionsCapturesUT = { etape: etape.nom, apres, liste: etape.uts }
      const n = etape.uts.length ? await opts.current.lancerCaptures(p.noteId, o, trade.current) : await opts.current.capturerPage(p.noteId, o)
      if (n > 0) {
        const suite = etapeFaite(p)
        setProgression(prev => (prev === p ? suite : prev))
        if (suite.finie) dire(suite)
      } else {
        toast.info(t('routine.etapeVide'))
      }
    } finally {
      setOccupee(false)
    }
  }, [progression, occupee])

  const dire = (p: ProgressionRoutine) => {
    const { faites, total } = bilanRoutine(p)
    toast.info(t('routine.finie', { faites, total }))
  }

  const passer = useCallback(() => {
    if (!progression || occupee) return
    const suite = passerEtape(progression)
    setProgression(suite)
    if (suite.finie) dire(suite)
  }, [progression, occupee])

  const terminer = useCallback(() => {
    if (progression && !progression.finie) dire(terminerRoutine(progression))
    setProgression(null)
  }, [progression])

  /** Le bandeau se ferme une fois la routine finie (le bilan est dit). */
  const fermer = useCallback(() => setProgression(null), [])

  return { progression, occupee, lancer, capturer, passer, terminer, fermer }
}
