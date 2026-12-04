import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from './toast'
import { t, locale } from './i18n'
import storage from './storage'
import { lireGraphique, type GraphiqueLu, type PageLue } from './capture-graphique.ts'
import {
  DUREE_CAPTURES_UT_MS, STABILITE_UT_MS, arreterSession, cleUT, confirmerUT, deciderUT, legendeUT, libererUT,
  marquerPriseAuLancement, nomUT, noterLecture, nouvelleSession, reserverUT, resumeUT, type LectureUT, type SessionUT,
} from './captures-ut.ts'
import { capturerDisposition, capturerPageOuverte, capturerUT, changerUT, lireDisposition, lireUTAffichee, trouverGraphique, type OngletSuivi } from './captures-ut-chrome'
import {
  CLE_LISTE_UT, CLE_MODE_UT, cadresDisposition, executerSequenceC, legendeDisposition, lireListeUT, lireModeUT,
  resumeSequenceC, sauteesSequenceC, type ModeCapturesUT,
} from './captures-ut-modes.ts'

/** Le nom du port ouvert vers la page (recopié de content/suivre-ut-page.ts, sans import). */
const NOM_PORT_UT = 'carnet-suivre-ut'
/** Chrome refuse plus de 2 captureVisibleTab par seconde. */
const ECART_CAPTURES_MS = 600

const pause = (ms: number) => new Promise(r => setTimeout(r, ms))

export interface EtatCapturesUT {
  actif: boolean
  /** Le mode en cours : A (2 minutes) ou C (le Carnet change les UT). B est instantané. */
  mode?: 'A' | 'C'
  /** Mode C : l'UT en cours et son rang, « H1 (2/4) ». */
  etape?: string
  /** L'heure de fin de la fenêtre, pour l'indicateur (« jusqu'à 10:42 »). */
  jusqua: number | null
  /** Les UT prises, dans l'ordre : « H4, H1 ». */
  prises: string
}

/**
 * Où et quoi capturer (04/12/2026) : la routine top-down passe ses UT et le nom
 * de son étape ; le « + » d'un bandeau passe le dernier bloc de la planche,
 * pour que la capture s'y range.
 */
export interface OptionsCapturesUT {
  /** Mode C : les UT à passer, à la place de la liste des réglages. */
  liste?: string[]
  /** Le nom de l'étape de la routine, posé sur chaque capture. */
  etape?: string | null
  /** La première capture se range après ce bloc (sinon en fin de note). */
  apres?: string | null
}

interface Suivi {
  noteId: string
  etape: string | null
  /** Rendu quand la fenêtre se ferme : le nombre d'UT prises. */
  resoudre: (prises: number) => void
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
    setEtat(s ? { actif: true, mode: 'A', jusqua: s.session.fin, prises: resumeUT(s.session, t('capturesUT.lancement')) } : { actif: false, jusqua: null, prises: '' })
  }
  /** Mode C en cours : « Arrêter » lève ce drapeau, la séquence le lit avant chaque UT. */
  const sequenceC = useRef<{ arretee: boolean } | null>(null)

  const terminer = useCallback((dire: boolean) => {
    const s = suivi.current
    if (!s) return
    suivi.current = null
    s.session = arreterSession(s.session)
    clearTimeout(s.fin)
    try { s.port.disconnect() } catch { /* déjà fermé */ }
    publier(null)
    void s.file.then(() => s.resoudre(s.session.prises.filter(p => !p.lancement).length))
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
        id = await capturerUT(s.noteId, s.onglet, g, legende, s.dernierBloc, () => cleUT(s.derniere.lecture) === cle, s.etape)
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
  const demarrer = useCallback(async (noteId: string | null, depuisLancement?: string, options: OptionsCapturesUT = {}): Promise<number> => {
    if (!noteId || suivi.current) return 0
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
      return 0
    }
    let port: chrome.runtime.Port
    try {
      port = chrome.tabs.connect(onglet.tabId, { name: NOM_PORT_UT, frameId: 0 })
    } catch {
      toast.info(t('capturesUT.pasDeGraphique'))
      return 0
    }
    const maintenant = Date.now()
    let resoudre: (n: number) => void = () => {}
    const fini = new Promise<number>(r => { resoudre = r })
    const s: Suivi = {
      noteId,
      etape: options.etape ?? null,
      resoudre,
      onglet,
      port,
      session: marquerPriseAuLancement(nouvelleSession(maintenant), dejaPrise),
      derniere: { lecture: null, g: null },
      dernierBloc: options.apres ?? null,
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
    return fini
  }, [terminer])

  /** L'UT de la capture du lancement du trade (pour ne pas la reprendre), ou null. */
  const utDuLancement = async (noteId: string, tradeId?: string): Promise<string | null> => {
    if (!tradeId) return null
    const note = await storage.getNote(noteId).catch(() => undefined)
    return note?.messages?.find(m => m.auto === 'lancement' && m.tradeRef === tradeId)?.uniteTemps ?? null
  }

  /**
   * Mode C (04/12/2026) : le Carnet passe le graphique sur chaque UT de la
   * liste des réglages, capture et étiquette, puis remet l'UT de départ. Les
   * UT sautées et un retour raté sont dits dans la note.
   */
  const demarrerC = useCallback(async (noteId: string | null, depuisLancement?: string, options: OptionsCapturesUT = {}): Promise<number> => {
    if (!noteId || suivi.current || sequenceC.current) return 0
    const onglet = await trouverGraphique()
    if (!onglet) { toast.info(t('capturesUT.pasDeGraphique')); return 0 }
    const depart = await lireUTAffichee(onglet)
    if (!depart?.uniteTemps) { toast.info(t('capturesUT.departIllisible')); return 0 }
    const lu = await chrome.storage.local.get(CLE_LISTE_UT).catch(() => ({} as Record<string, unknown>))
    const liste = options.liste?.length ? options.liste : lireListeUT(lu[CLE_LISTE_UT])
    const dejaPrise = await utDuLancement(noteId, depuisLancement)
    const drapeau = { arretee: false }
    sequenceC.current = drapeau
    let dernierBloc: string | null = options.apres ?? null
    let derniereCapture = 0
    setEtat({ actif: true, mode: 'C', jusqua: null, prises: '', etape: '' })
    const r = await executerSequenceC(liste, depart.uniteTemps, {
      arretee: () => drapeau.arretee,
      surEtape: (norme, rang, total) => {
        setEtat(e => ({ ...e, etape: t('capturesUT.etape', { ut: nomUT(norme) ?? norme, rang, total }) }))
      },
      changer: norme => changerUT(onglet, norme, depart.symbole),
      capturer: async norme => {
        const g = await lireUTAffichee(onglet)
        if (!g || g.uniteTemps !== norme) return false
        const attente = derniereCapture + ECART_CAPTURES_MS - Date.now()
        if (attente > 0) await pause(attente)
        const heure = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
        const legende = legendeUT(t('capturesUT.legende'), nomUT(norme) ?? norme, g.symbole, heure)
        const id = await capturerUT(noteId, onglet, g, legende, dernierBloc, () => true, options.etape ?? null).catch(() => null)
        derniereCapture = Date.now()
        if (!id) return false
        dernierBloc = id
        onCapture.current?.(noteId)
        setEtat(e => ({ ...e, prises: [e.prises, nomUT(norme) ?? norme].filter(Boolean).join(', ') }))
        return true
      },
    }, dejaPrise)
    sequenceC.current = null
    // Ce qui n'a pas marché se lit dans la note, juste après les captures.
    const sautees = sauteesSequenceC(r)
    const lignes = [
      sautees ? t('capturesUT.noteSautees', { uts: sautees }) : '',
      r.retour === 'echec' ? t('capturesUT.noteRetourRate', { ut: nomUT(depart.uniteTemps) ?? depart.uniteTemps }) : '',
    ].filter(Boolean)
    if (lignes.length) {
      await storage.addMessageToNote(noteId, { type: 'text', content: lignes.join('\n') }, dernierBloc ? { afterMessageId: dernierBloc } : undefined).catch(() => null)
      onCapture.current?.(noteId)
    }
    setEtat({ actif: false, jusqua: null, prises: '' })
    const prises = resumeSequenceC(r, t('capturesUT.lancement'))
    if (r.retour === 'echec') toast.error(t('capturesUT.retourRate', { ut: nomUT(depart.uniteTemps) ?? depart.uniteTemps }))
    else toast.info(prises ? t('capturesUT.fini', { uts: prises }) + (sautees ? ' ' + t('capturesUT.sautees', { uts: sautees }) : '') : t('capturesUT.finiVide'))
    return r.prises.length
  }, [])

  /**
   * Mode B : une seule capture de la disposition à plusieurs graphiques,
   * chaque cadre étiqueté par son UT. Un seul graphique à l'écran : le dire,
   * et proposer que le Carnet change les UT (C).
   */
  const capturerB = useCallback(async (noteId: string | null, options: OptionsCapturesUT = {}): Promise<number> => {
    if (!noteId || suivi.current || sequenceC.current) return 0
    const onglet = await trouverGraphique()
    if (!onglet) { toast.info(t('capturesUT.pasDeGraphique')); return 0 }
    const [g, disposition] = await Promise.all([lireUTAffichee(onglet), lireDisposition(onglet)])
    const cadres = cadresDisposition(disposition?.cadres ?? [])
    if (!g || cadres.length < 2) {
      toast.avecAction('info', t('capturesUT.unSeulGraphique'), {
        label: t('capturesUT.essayerC'),
        onClick: () => { void demarrerC(noteId, undefined, options) },
      })
      return 0
    }
    const heure = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    const legende = legendeDisposition(t('capturesUT.legende'), cadres, g.symbole, heure)
    const id = await capturerDisposition(noteId, onglet, g, cadres, disposition?.largeurPage ?? 0, legende, { apres: options.apres, etape: options.etape }).catch(() => null)
    if (!id) { toast.info(t('capturesUT.finiVide')); return 0 }
    onCapture.current?.(noteId)
    toast.info(t('capturesUT.fini', { uts: cadres.map(c => c.nom).join(', ') }))
    return 1
  }, [demarrerC])

  /**
   * Le bouton « Capturer mes UT », la proposition au lancement et chaque étape
   * de la routine top-down : le mode des réglages. Rendu quand c'est fini : le
   * nombre de captures rangées (mode A : à la fin des 2 minutes ou à « Arrêter »).
   */
  const lancer = useCallback(async (noteId: string | null, depuisLancement?: string, options: OptionsCapturesUT = {}): Promise<number> => {
    const lu = await chrome.storage.local.get(CLE_MODE_UT).catch(() => ({} as Record<string, unknown>))
    const mode: ModeCapturesUT = lireModeUT(lu[CLE_MODE_UT])
    if (mode === 'A') return demarrer(noteId, depuisLancement, options)
    if (mode === 'B') return capturerB(noteId, options)
    return demarrerC(noteId, depuisLancement, options)
  }, [demarrer, capturerB, demarrerC])

  /** Routine, étape sans UT : une capture de la page ouverte (le calendrier économique). */
  const capturerPage = useCallback(async (noteId: string | null, options: OptionsCapturesUT = {}): Promise<number> => {
    if (!noteId || suivi.current || sequenceC.current) return 0
    const heure = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    const legende = [options.etape ?? '', heure].filter(Boolean).join(', ')
    const id = await capturerPageOuverte(noteId, legende, { apres: options.apres, etape: options.etape }).catch(() => null)
    if (!id) { toast.info(t('routine.pageRatee')); return 0 }
    onCapture.current?.(noteId)
    return 1
  }, [])

  /**
   * Le « + » d'un bandeau : une capture de plus sous ce bandeau, rangée après
   * le dernier bloc de la planche. Mode C : le Carnet passe le graphique sur
   * l'UT du bandeau puis revient. Modes A et B : l'UT affichée, telle quelle
   * (le Carnet ne touche pas au graphique) ; si ce n'est pas celle du
   * bandeau, la capture va sous son propre bandeau. Bandeau sans UT : la page
   * ouverte (étape « News »), ou la disposition.
   */
  const ajouterAuBandeau = useCallback(async (noteId: string | null, uniteTemps: string | null, options: OptionsCapturesUT = {}): Promise<number> => {
    if (!noteId || suivi.current || sequenceC.current) return 0
    const lu = await chrome.storage.local.get(CLE_MODE_UT).catch(() => ({} as Record<string, unknown>))
    const mode: ModeCapturesUT = lireModeUT(lu[CLE_MODE_UT])
    if (!uniteTemps) return mode === 'B' && !options.etape ? capturerB(noteId, options) : capturerPage(noteId, options)
    if (mode === 'C') return demarrerC(noteId, undefined, { ...options, liste: [uniteTemps] })
    const onglet = await trouverGraphique()
    if (!onglet) { toast.info(t('capturesUT.pasDeGraphique')); return 0 }
    const g = await lireUTAffichee(onglet)
    if (!g?.uniteTemps) { toast.info(t('capturesUT.departIllisible')); return 0 }
    const heure = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    const legende = legendeUT(t('capturesUT.legende'), nomUT(g.uniteTemps) ?? g.uniteTemps, g.symbole, heure)
    const id = await capturerUT(noteId, onglet, g, legende, options.apres ?? null, () => true, options.etape ?? null).catch(() => null)
    if (!id) { toast.info(t('capturesUT.finiVide')); return 0 }
    onCapture.current?.(noteId)
    if (g.uniteTemps !== uniteTemps) toast.info(t('planche.autreUT', { ut: nomUT(g.uniteTemps) ?? g.uniteTemps }))
    return 1
  }, [capturerB, capturerPage, demarrerC])

  const arreter = useCallback(() => {
    if (sequenceC.current) {
      // La séquence finit l'UT en cours, puis remet l'UT de départ.
      sequenceC.current.arretee = true
      setEtat(e => ({ ...e, etape: t('capturesUT.arretEnCours') }))
      return
    }
    terminer(true)
  }, [terminer])

  // Panneau fermé ou vue démontée : le port se ferme, la page arrête de suivre.
  useEffect(() => () => terminer(false), [terminer])

  // Le mode des réglages, pour le sous-titre du geste : lu à l'ouverture, suivi s'il change.
  const [modeReglage, setModeReglage] = useState<ModeCapturesUT>('C')
  useEffect(() => {
    let vivant = true
    chrome.storage.local.get(CLE_MODE_UT).then(lu => { if (vivant) setModeReglage(lireModeUT(lu[CLE_MODE_UT])) }).catch(() => { /* C par défaut */ })
    const suivre = (changes: Record<string, chrome.storage.StorageChange>, zone: string) => {
      if (vivant && zone === 'local' && CLE_MODE_UT in changes) setModeReglage(lireModeUT(changes[CLE_MODE_UT].newValue))
    }
    chrome.storage.onChanged.addListener(suivre)
    return () => { vivant = false; chrome.storage.onChanged.removeListener(suivre) }
  }, [])

  return { etat, demarrer, lancer, arreter, modeReglage, capturerPage, ajouterAuBandeau }
}
