import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from './toast'
import { t, locale } from './i18n'
import storage from './storage'
import { lireGraphique, type GraphiqueLu, type PageLue } from './capture-graphique.ts'
import {
  DUREE_CAPTURES_UT_MS, STABILITE_UT_MS, arreterSession, cleUT, confirmerUT, deciderUT, legendeUT, libererUT,
  marquerPriseAuLancement, nomUT, noterLecture, nouvelleSession, reserverUT, resumeUT, type LectureUT, type SessionUT,
} from './captures-ut.ts'
import { capturerUT, trouverGraphique, type OngletSuivi } from './captures-ut-chrome'

/** Le nom du port ouvert vers la page (recopié de content/suivre-ut-page.ts, sans import). */
const NOM_PORT_UT = 'carnet-suivre-ut'
/** Chrome refuse plus de 2 captureVisibleTab par seconde. */
const ECART_CAPTURES_MS = 600

const pause = (ms: number) => new Promise(r => setTimeout(r, ms))

export interface EtatCapturesUT {
  actif: boolean
  /** L'heure de fin de la fenêtre, pour l'indicateur (« jusqu'à 10:42 »). */
  jusqua: number | null
  /** Les UT prises, dans l'ordre : « H4, H1 ». */
  prises: string
}

interface Suivi {
  noteId: string
  onglet: OngletSuivi
  port: chrome.runtime.Port
  session: SessionUT
  derniere: { lecture: LectureUT | null; g: GraphiqueLu | null }
  /** Le dernier bloc posé : la capture suivante se range juste après. */
  dernierBloc: string | null
  /** Les captures passent une à une. */
  file: Promise<void>
  derniereCapture: number
  fin: ReturnType<typeof setTimeout>
}

/**
 * « Capturer mes UT » (1.13.7, #294646). `demarrer(noteId)` ouvre une fenêtre
 * de 2 minutes : la page TradingView dit au panneau chaque changement
 * d'intervalle qu'elle affiche (content/suivre-ut-page.ts), et chaque UT
 * restée affichée STABILITE_UT_MS se capture une fois, rangée dans la note
 * avec sa légende. `arreter()` ferme la fenêtre avant les 2 minutes. Tout part
 * d'un geste ; aucune minuterie périodique, seulement des délais ponctuels
 * (stabilité, fin des 2 minutes).
 */
export function useCapturesUT(options: { onCapture?: (noteId: string) => void } = {}) {
  const [etat, setEtat] = useState<EtatCapturesUT>({ actif: false, jusqua: null, prises: '' })
  const suivi = useRef<Suivi | null>(null)
  const onCapture = useRef(options.onCapture)
  onCapture.current = options.onCapture

  const publier = (s: Suivi | null) => {
    setEtat(s ? { actif: true, jusqua: s.session.fin, prises: resumeUT(s.session, t('capturesUT.lancement')) } : { actif: false, jusqua: null, prises: '' })
  }

  const terminer = useCallback((dire: boolean) => {
    const s = suivi.current
    if (!s) return
    suivi.current = null
    s.session = arreterSession(s.session)
    clearTimeout(s.fin)
    try { s.port.disconnect() } catch { /* déjà fermé */ }
    publier(null)
    if (dire) {
      // Attendre la capture en cours avant de dire ce qui a été pris.
      void s.file.then(() => {
        const prises = resumeUT(s.session, t('capturesUT.lancement'))
        toast.info(prises ? t('capturesUT.fini', { uts: prises }) : t('capturesUT.finiVide'))
      })
    }
  }, [])

  const essayer = (s: Suivi) => {
    if (suivi.current !== s) return
    const { lecture, g } = s.derniere
    if (!g || !lecture || deciderUT(s.session, lecture, Date.now()) !== 'capturer') return
    const cle = cleUT(lecture)!
    s.session = reserverUT(s.session, cle)
    s.file = s.file.then(async () => {
      let id: string | null = null
      try {
        const attente = s.derniereCapture + ECART_CAPTURES_MS - Date.now()
        if (attente > 0) await pause(attente)
        const heure = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
        const legende = legendeUT(t('capturesUT.legende'), nomUT(lecture.uniteTemps) ?? lecture.uniteTemps ?? '', g.symbole, heure)
        // Une capture partie avant « Arrêter » ou la fin des 2 minutes se termine.
        id = await capturerUT(s.noteId, s.onglet, g, legende, s.dernierBloc, () => cleUT(s.derniere.lecture) === cle)
        s.derniereCapture = Date.now()
      } catch (e) {
        console.warn('[captures UT] capture non prise', e)
      }
      if (id) {
        s.session = confirmerUT(s.session, lecture)
        s.dernierBloc = id
        onCapture.current?.(s.noteId)
      } else {
        s.session = libererUT(s.session, cle)
        // Toujours affichée (l'onglet était caché un instant) : on réessaie au prochain changement.
      }
      if (suivi.current === s) publier(s)
    })
  }

  // Relu à chaque rendu : le délai de stabilité appelle toujours la version courante.
  const essayerRef = useRef(essayer)
  essayerRef.current = essayer

  /**
   * `depuisLancement` : l'id du trade quand les captures partent de la
   * proposition au lancement. L'UT de la capture du lancement compte alors
   * comme déjà prise. Le bouton du menu n'en passe pas : l'UT de départ se capture.
   */
  const demarrer = useCallback(async (noteId: string | null, depuisLancement?: string) => {
    if (!noteId || suivi.current) return
    let dejaPrise: LectureUT | null = null
    if (depuisLancement) {
      const note = await storage.getNote(noteId).catch(() => undefined)
      const bloc = note?.messages?.find(m => m.auto === 'lancement' && m.tradeRef === depuisLancement)
      const g = bloc ? lireGraphique({ tabId: 0, windowId: 0, url: bloc.metadata?.sourceUrl, titre: bloc.metadata?.sourceTitle }) : null
      if (g && bloc?.uniteTemps) dejaPrise = { symbole: g.symbole, uniteTemps: bloc.uniteTemps }
    }
    const onglet = await trouverGraphique()
    if (!onglet) {
      toast.info(t('capturesUT.pasDeGraphique'))
      return
    }
    let port: chrome.runtime.Port
    try {
      port = chrome.tabs.connect(onglet.tabId, { name: NOM_PORT_UT, frameId: 0 })
    } catch {
      toast.info(t('capturesUT.pasDeGraphique'))
      return
    }
    const maintenant = Date.now()
    const s: Suivi = {
      noteId,
      onglet,
      port,
      session: marquerPriseAuLancement(nouvelleSession(maintenant), dejaPrise),
      derniere: { lecture: null, g: null },
      dernierBloc: null,
      file: Promise.resolve(),
      derniereCapture: 0,
      fin: setTimeout(() => { if (suivi.current === s) terminer(true) }, DUREE_CAPTURES_UT_MS),
    }
    suivi.current = s
    port.onMessage.addListener((m: { type?: string; page?: PageLue | null; titre?: string; url?: string }) => {
      if (suivi.current !== s || m?.type !== 'lecture') return
      const g = lireGraphique({ tabId: onglet.tabId, windowId: onglet.windowId, url: m.url, titre: m.titre, page: m.page ?? null })
      const lecture: LectureUT | null = g ? { symbole: g.symbole, uniteTemps: g.uniteTemps } : null
      s.session = noterLecture(s.session, lecture, Date.now())
      s.derniere = { lecture, g }
      // La capture attend que l'UT reste affichée : le graphique se redessine.
      setTimeout(() => essayerRef.current(s), STABILITE_UT_MS + 30)
    })
    // Page rechargée ou fermée, content script absent : le suivi s'arrête.
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError
      if (suivi.current === s) terminer(true)
    })
    publier(s)
  }, [terminer])

  const arreter = useCallback(() => terminer(true), [terminer])

  // Panneau fermé ou vue démontée : le port se ferme, la page arrête de suivre.
  useEffect(() => () => terminer(false), [terminer])

  return { etat, demarrer, arreter }
}
