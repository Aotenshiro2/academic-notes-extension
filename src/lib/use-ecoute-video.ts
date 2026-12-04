// Écouter la vidéo (1.12), côté panneau. Décision de Brice du 28/11/2026 :
// on écoute la vidéo en direct, mais on PRÉVIENT d'abord que le Carnet
// récupère le son de la vidéo pendant qu'on la regarde.
//
// Le son arrive de la page (content/ecoute-video-page.ts) par un port, en
// morceaux d'une seconde à 16 kHz mono ; on le regroupe en tranches de 30 s
// (lib/ecoute-tranches.ts) que transcrit le worker Whisper de la dictée, le
// même modèle, sur la machine. Dès la première tranche transcrite, un bloc
// texte part dans la note ouverte au départ (sinon dans une note neuve,
// comme la capture intelligente), puis CE bloc est réécrit à chaque tranche.
import { useCallback, useEffect, useRef, useState } from 'react'
import { transcribePcm, type DictationProgress } from './dictation'
import { DecoupeurTranches, blocTranscription, decoderPcm16, estSilencieux, nettoyerTexte } from './ecoute-tranches'
import { t, type CleI18n } from './i18n'
import { toast } from './toast'
import { ongletCible } from './fenetre-detachee'

/** Même valeur que dans content/ecoute-video-page.ts */
const NOM_PORT = 'carnet-ecoute-video'
/** L'avertissement complet n'est montré qu'au premier usage */
const CLE_AVERTI = 'ecouteVideoAverti'

type Langue = 'french' | 'english'

export interface VideoOnglet {
  tabId: number
  sousTitres: boolean
  dansUnCadre: boolean
  langue: Langue
}

export type Phase = 'attente' | 'transcription' | 'telechargement' | 'finalisation'

export type EtatEcoute =
  | { etape: 'repos' }
  | { etape: 'avertissement'; video: VideoOnglet; premiere: boolean }
  | { etape: 'ecoute'; enLecture: boolean; phase: Phase; pct: number; texte: string }

const ERREURS: Record<string, CleI18n> = {
  'aucune-video': 'ecoute.erreurAucune',
  'non-supporte': 'ecoute.erreurNonSupporte',
  protegee: 'ecoute.erreurProtegee',
  'son-illisible': 'ecoute.erreurIllisible',
}

/** Lu dans tous les cadres de l'onglet : y a-t-il une <video> qui a une source ? */
function sonderCadre() {
  const videos = Array.from(document.querySelectorAll('video'))
    .filter(v => v.readyState > 0 || !!v.currentSrc || !!v.src || !!v.querySelector('source'))
  // YouTube : la page porte ses pistes de sous-titres dans ytInitialPlayerResponse,
  // celles que la capture intelligente reprend (smart-capture/strategies/youtube.ts)
  const youtube = /(^|\.)youtube\.com$/.test(location.hostname) && location.pathname === '/watch'
  const sousTitres = youtube && Array.from(document.scripts).some(s => (s.textContent ?? '').includes('"captionTracks":'))
  // La langue parlée (1.13.2, retour de Brice du 03/12 : vidéo en français
  // transcrite en anglais). Sur YouTube, <html lang> est la langue de
  // l'interface du membre, pas celle de la vidéo : on ne s'en sert pas. La
  // piste de sous-titres automatiques (vssId « a.xx ») dit la langue parlée.
  // Une page YouTube naviguée sans rechargement garde les données de la
  // première vidéo : elles ne comptent que si elles portent l'id de l'adresse.
  let langueVideo = ''
  if (youtube) {
    const id = new URLSearchParams(location.search).get('v') ?? ''
    const donnees = Array.from(document.scripts).map(s => s.textContent ?? '').find(t => t.includes('"captionTracks":'))
    // 1.13.5 : l'id lu dans « videoDetails », celui de la vidéo que ces données
    // décrivent. Un simple « "videoId" » se trouve aussi dans les suggestions
    // et l'écran de fin : la langue d'une autre vidéo aurait pu être prise.
    if (donnees && id && donnees.includes('"videoDetails":{"videoId":"' + id + '"')) {
      const piste = /"vssId":"a\.([A-Za-z-]+)"/.exec(donnees) ?? /"vssId":"\.([A-Za-z-]+)"/.exec(donnees)
      langueVideo = piste?.[1] ?? ''
    }
  }
  return {
    videos: videos.length, haut: window === window.top, sousTitres,
    lang: youtube ? '' : (document.documentElement.lang || ''), langueVideo,
  }
}

/** `tabId` : l'onglet de la bulle « Écouter » (1.13.6) ; sans lui, l'onglet actif de la fenêtre. */
export async function detecterVideoOnglet(tabId?: number): Promise<VideoOnglet | null> {
  try {
    const onglet = typeof tabId === 'number'
      ? await chrome.tabs.get(tabId)
      : await ongletCible()
    if (!onglet?.id || !/^https?:|^file:/.test(onglet.url ?? '')) return null
    const resultats = await chrome.scripting.executeScript({ target: { tabId: onglet.id, allFrames: true }, func: sonderCadre })
    const lus = resultats.map(r => r.result).filter((r): r is ReturnType<typeof sonderCadre> => !!r)
    const haut = lus.find(r => r.haut)
    const enHaut = (haut?.videos ?? 0) > 0
    const ailleurs = lus.some(r => !r.haut && r.videos > 0)
    if (!enHaut && !ailleurs) return null
    return {
      tabId: onglet.id,
      sousTitres: !!haut?.sousTitres,
      dansUnCadre: !enHaut,
      langue: /^en\b/i.test(haut?.langueVideo || haut?.lang || '') ? 'english' : 'french',
    }
  } catch {
    return null // page interne du navigateur, onglet fermé...
  }
}

interface MessagePage {
  type: 'pret' | 'audio' | 'etat' | 'fin' | 'erreur'
  pcm?: string
  enLecture?: boolean
  titre?: string
  code?: string
}

/** Ouvre le port vers la page ; injecte le content script s'il manque (onglet
 *  ouvert avant l'installation ou la mise à jour du Carnet), une seule fois. */
async function ouvrirPort(tabId: number): Promise<{ port: chrome.runtime.Port; premier: MessagePage } | null> {
  const essai = () => new Promise<{ port: chrome.runtime.Port; premier: MessagePage } | null>(resolve => {
    let port: chrome.runtime.Port
    try {
      port = chrome.tabs.connect(tabId, { name: NOM_PORT, frameId: 0 })
    } catch {
      resolve(null)
      return
    }
    const fin = (r: { port: chrome.runtime.Port; premier: MessagePage } | null) => {
      clearTimeout(minuterie)
      port.onMessage.removeListener(surMessage)
      port.onDisconnect.removeListener(surCoupure)
      resolve(r)
    }
    const surMessage = (m: MessagePage) => fin({ port, premier: m })
    const surCoupure = () => { void chrome.runtime.lastError; fin(null) }
    const minuterie = setTimeout(() => { try { port.disconnect() } catch { /* déjà fermé */ } fin(null) }, 3000)
    port.onMessage.addListener(surMessage)
    port.onDisconnect.addListener(surCoupure)
  })
  const premier = await essai()
  if (premier) return premier
  try {
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: ['content/content-script.js'] })
  } catch {
    return null
  }
  return essai()
}

/** Le bloc de transcription déjà posé : on le met à jour à chaque tranche */
export interface BlocPose { noteId: string; messageId: string }

export interface OptionsEcoute {
  /**
   * Pose le bloc ou le met à jour. `cible` null : premier passage, le bloc
   * est ajouté dans `noteId` (note neuve s'il est null). `cible` connue :
   * CE bloc est réécrit ; s'il a disparu entre-temps, un bloc neuf est posé.
   * Rend le bloc tel qu'il est en base.
   */
  poserBloc: (html: string, noteId: string | null, cible: BlocPose | null) => Promise<BlocPose>
  noteCourante: string | null
}

export function useEcouteVideo({ poserBloc, noteCourante }: OptionsEcoute) {
  const [video, setVideo] = useState<VideoOnglet | null>(null)
  const [etat, setEtat] = useState<EtatEcoute>({ etape: 'repos' })

  const portRef = useRef<chrome.runtime.Port | null>(null)
  const poserRef = useRef(poserBloc)
  poserRef.current = poserBloc
  const noteRef = useRef(noteCourante)
  noteRef.current = noteCourante

  const verifier = useCallback(async () => {
    setVideo(await detecterVideoOnglet())
  }, [])

  const majEcoute = useCallback((maj: Partial<Extract<EtatEcoute, { etape: 'ecoute' }>>) =>
    setEtat(e => (e.etape === 'ecoute' ? { ...e, ...maj } : e)), [])
  const arreterRef = useRef<() => void>(() => undefined)

  const demarrer = useCallback(async (v: VideoOnglet) => {
    setEtat({ etape: 'ecoute', enLecture: false, phase: 'attente', pct: 0, texte: '' })
    const ouvert = await ouvrirPort(v.tabId)
    if (!ouvert) {
      toast.error(t('ecoute.erreurPage'))
      setEtat({ etape: 'repos' })
      return
    }
    const { port, premier } = ouvert
    portRef.current = port
    const noteId = noteRef.current
    const decoupeur = new DecoupeurTranches()
    const morceaux: string[] = []
    let titre = ''
    let file: Promise<void> = Promise.resolve()
    let fini = false
    let erreurMontree = false
    let erreurPoseMontree = false
    let filet: ReturnType<typeof setTimeout> | null = null
    let bloc: BlocPose | null = null

    // Écriture au fil de l'eau : le bloc est posé dès la première tranche
    // transcrite, puis réécrit à chaque tranche. Panneau fermé en route :
    // ce qui est déjà transcrit reste dans la note.
    const ecrire = async () => {
      const html = blocTranscription(titre, t('ecoute.mention'), morceaux)
      if (!html) return
      try {
        bloc = await poserRef.current(html, noteId, bloc)
      } catch (e) {
        console.error('[EcouteVideo] bloc non posé :', e)
        if (!erreurPoseMontree) toast.error(t('ecoute.erreurPage'))
        erreurPoseMontree = true
      }
    }

    const planifier = (tranche: Float32Array) => {
      if (estSilencieux(tranche)) return
      file = file.then(async () => {
        majEcoute({ phase: 'transcription' })
        try {
          const texte = nettoyerTexte(await transcribePcm(tranche, (p: DictationProgress) => {
            if (p.phase === 'downloading') majEcoute({ phase: 'telechargement', pct: p.progress })
            else majEcoute({ phase: 'transcription' })
          }, v.langue))
          if (texte) {
            morceaux.push(texte)
            await ecrire()
          }
          majEcoute({ texte: morceaux.join(' ') })
        } catch (e) {
          console.error('[EcouteVideo] tranche non transcrite :', e)
          toast.error(t('ecoute.erreurTranscription'))
        }
        if (!fini) majEcoute({ phase: 'attente' })
      })
    }

    const finaliser = async () => {
      if (fini) return
      fini = true
      if (filet) clearTimeout(filet)
      majEcoute({ phase: 'finalisation' })
      const reste = decoupeur.vider()
      if (reste) planifier(reste)
      try { port.disconnect() } catch { /* déjà fermé */ }
      portRef.current = null
      await file
      // Chaque tranche a déjà écrit le bloc : il ne reste qu'à le dire
      if (bloc) {
        toast.success(t('ecoute.ajoute'))
      } else if (!erreurMontree && !erreurPoseMontree) {
        toast.info(t('ecoute.rien'))
      }
      setEtat({ etape: 'repos' })
    }

    const traiter = (m: MessagePage) => {
      if (fini) return
      switch (m.type) {
        case 'pret':
          titre = m.titre ?? ''
          majEcoute({ enLecture: !!m.enLecture })
          break
        case 'audio':
          if (m.pcm) for (const tranche of decoupeur.pousser(decoderPcm16(m.pcm))) planifier(tranche)
          majEcoute({ enLecture: true })
          break
        case 'etat':
          majEcoute({ enLecture: !!m.enLecture })
          break
        case 'fin':
          void finaliser()
          break
        case 'erreur':
          if (m.code === 'audio-bloque') { toast.info(t('ecoute.erreurBloque')); break }
          erreurMontree = true
          toast.error(t(ERREURS[m.code ?? ''] ?? 'ecoute.erreurPage'))
          void finaliser()
          break
      }
    }

    port.onMessage.addListener(traiter)
    // Onglet fermé ou page quittée : on finit avec ce qu'on a
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; void finaliser() })
    // Arrêter : la page vide son dernier morceau puis répond « fin » ; filet
    // si elle ne répond plus
    arreterRef.current = () => {
      if (fini) return
      majEcoute({ phase: 'finalisation' })
      try { port.postMessage({ type: 'stop' }) } catch { /* déjà fermé */ }
      filet = setTimeout(() => { void finaliser() }, 3000)
    }
    traiter(premier)
  }, [majEcoute])

  // `tabId` : la demande vient de la bulle « Écouter » de cet onglet (1.13.6) ;
  // on relit sa vidéo plutôt que celle vue à l'ouverture du menu.
  const demander = useCallback(async (tabId?: number) => {
    const v = typeof tabId === 'number' ? await detecterVideoOnglet(tabId) : (video ?? await detecterVideoOnglet())
    if (!v) { toast.error(t('ecoute.erreurAucune')); return }
    if (v.dansUnCadre) { toast.error(t('ecoute.erreurCadre')); return }
    let averti = false
    try { averti = !!(await chrome.storage.local.get(CLE_AVERTI))[CLE_AVERTI] } catch { /* première fois */ }
    if (!averti || v.sousTitres) setEtat({ etape: 'avertissement', video: v, premiere: !averti })
    else void demarrer(v)
  }, [video, demarrer])

  const confirmer = useCallback(() => {
    if (etat.etape !== 'avertissement') return
    void chrome.storage.local.set({ [CLE_AVERTI]: true }).catch(() => undefined)
    void demarrer(etat.video)
  }, [etat, demarrer])

  const annuler = useCallback(() => setEtat({ etape: 'repos' }), [])
  const arreter = useCallback(() => arreterRef.current(), [])

  // Panneau fermé : on lâche la page (elle arrête de capter)
  useEffect(() => () => { try { portRef.current?.disconnect() } catch { /* déjà fermé */ } }, [])

  return { video, etat, verifier, demander, confirmer, annuler, arreter }
}
