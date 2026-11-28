// Écouter la vidéo (1.12) : ce qui tourne DANS LA PAGE. Le panneau ouvre un
// port (chrome.tabs.connect, nom NOM_PORT) ; on prend le son de la balise
// <video> par captureStream(), on le passe à un AudioContext (jamais branché
// sur les haut-parleurs : la vidéo continue de jouer normalement, rien n'est
// coupé ni rendu muet), on le ramène à 16 kHz mono et on l'envoie au panneau
// par morceaux d'une seconde. Vidéo en pause : rien n'est envoyé.
//
// Importé par content-script.ts seul : Vite le fond dans ce fichier (aucun
// import runtime ne doit apparaître dans dist/content/content-script.js).
import { Reechantillonneur, encoderPcm16, versMono, FREQUENCE_WHISPER } from '@/lib/ecoute-reechantillonnage'

/** Même valeur que dans use-ecoute-video.ts (pas d'import partagé : il créerait un chunk) */
const NOM_PORT = 'carnet-ecoute-video'

/** Au-delà de ce temps de LECTURE sans un seul échantillon non nul, le son est
 *  illisible (vidéo d'un autre site servie sans CORS : Chrome rend des zéros). */
const DELAI_SON_ILLISIBLE_S = 8

export type CodeErreurEcoute = 'aucune-video' | 'non-supporte' | 'protegee' | 'son-illisible' | 'audio-bloque'

type CaptureVideo = HTMLVideoElement & {
  captureStream?: () => MediaStream
  mozCaptureStream?: () => MediaStream
}

/** La vidéo qui joue, sinon la plus grande visible qui a une source */
export function choisirVideo(): HTMLVideoElement | null {
  const videos = Array.from(document.querySelectorAll('video'))
    .filter(v => v.readyState > 0 || !!v.currentSrc || !!v.src || !!v.querySelector('source'))
  if (videos.length === 0) return null
  const joue = videos.find(v => !v.paused && !v.ended)
  if (joue) return joue
  const aire = (v: HTMLVideoElement) => { const r = v.getBoundingClientRect(); return r.width * r.height }
  return videos.sort((a, b) => aire(b) - aire(a))[0]
}

function ecouter(port: chrome.runtime.Port): void {
  const video = choisirVideo() as CaptureVideo | null
  const erreur = (code: CodeErreurEcoute, detail?: string) => {
    try { port.postMessage({ type: 'erreur', code, detail }) } catch { /* port fermé */ }
  }
  if (!video) { erreur('aucune-video'); return }
  const capturer = video.captureStream ?? video.mozCaptureStream
  if (!capturer) { erreur('non-supporte'); return }

  let flux: MediaStream
  try {
    flux = capturer.call(video)
  } catch (e) {
    // NotSupportedError : vidéo protégée (DRM, EME). SecurityError : autre origine.
    const nom = e instanceof Error ? e.name : ''
    erreur(nom === 'NotSupportedError' ? 'protegee' : 'son-illisible', e instanceof Error ? e.message : String(e))
    return
  }

  let ctx: AudioContext | null = null
  let source: MediaStreamAudioSourceNode | null = null
  let processeur: ScriptProcessorNode | null = null
  let reechantillonneur: Reechantillonneur | null = null
  let attente: Float32Array[] = []
  let enAttente = 0
  let lusS = 0
  let entendu = false
  let fini = false

  const envoyerAttente = () => {
    if (enAttente === 0) return
    const tout = new Float32Array(enAttente)
    let o = 0
    for (const m of attente) { tout.set(m, o); o += m.length }
    attente = []
    enAttente = 0
    try { port.postMessage({ type: 'audio', pcm: encoderPcm16(tout) }) } catch { /* port fermé */ }
  }

  const nettoyer = () => {
    video.removeEventListener('pause', surPause)
    video.removeEventListener('play', surLecture)
    video.removeEventListener('playing', surLecture)
    video.removeEventListener('ended', surFin)
    flux.removeEventListener('addtrack', brancher)
    try { processeur?.disconnect() } catch { /* déjà débranché */ }
    try { source?.disconnect() } catch { /* déjà débranché */ }
    if (processeur) processeur.onaudioprocess = null
    void ctx?.close().catch(() => undefined)
    ctx = null
    // Arrêter les pistes CAPTURÉES ne touche pas la lecture de la vidéo
    flux.getTracks().forEach(t => t.stop())
  }

  const terminer = () => {
    if (fini) return
    fini = true
    envoyerAttente()
    try { port.postMessage({ type: 'fin' }) } catch { /* port fermé */ }
    nettoyer()
  }

  function surPause() { try { port.postMessage({ type: 'etat', enLecture: false }) } catch { /* port fermé */ } }
  function surLecture() {
    void ctx?.resume().catch(() => undefined)
    try { port.postMessage({ type: 'etat', enLecture: true }) } catch { /* port fermé */ }
  }
  function surFin() { terminer() }

  function brancher() {
    if (ctx || fini) return
    const piste = flux.getAudioTracks()[0]
    if (!piste) return // pas encore de son : on attend « addtrack »
    try {
      ctx = new AudioContext()
      reechantillonneur = new Reechantillonneur(ctx.sampleRate, FREQUENCE_WHISPER)
      source = ctx.createMediaStreamSource(new MediaStream([piste]))
      // ScriptProcessor plutôt qu'un AudioWorklet : un worklet se charge par
      // URL, et la CSP de beaucoup de sites (YouTube compris) le refuserait.
      processeur = ctx.createScriptProcessor(4096, 2, 1)
      const muet = ctx.createGain()
      muet.gain.value = 0 // le processeur doit aboutir à la sortie pour tourner ; à volume nul
      source.connect(processeur)
      processeur.connect(muet)
      muet.connect(ctx.destination)
    } catch (e) {
      erreur('non-supporte', e instanceof Error ? e.message : String(e))
      fini = true
      nettoyer()
      return
    }
    processeur.onaudioprocess = ev => {
      if (fini || video.paused || video.ended || !reechantillonneur) return
      const b = ev.inputBuffer
      const canaux: Float32Array[] = []
      for (let c = 0; c < b.numberOfChannels; c++) canaux.push(b.getChannelData(c))
      const mono = versMono(canaux)
      if (!entendu) {
        for (let i = 0; i < mono.length; i++) if (mono[i] !== 0) { entendu = true; break }
        lusS += b.duration
        if (!entendu && lusS >= DELAI_SON_ILLISIBLE_S) {
          erreur('son-illisible')
          fini = true
          nettoyer()
          return
        }
      }
      const sortie = reechantillonneur.pousser(mono)
      attente.push(sortie)
      enAttente += sortie.length
      if (enAttente >= FREQUENCE_WHISPER) envoyerAttente()
    }
    // Sans geste dans la page, Chrome peut laisser le contexte suspendu
    void ctx.resume().catch(() => undefined)
    setTimeout(() => {
      if (!fini && ctx && ctx.state !== 'running' && !video.paused) erreur('audio-bloque')
    }, 3000)
  }

  video.addEventListener('pause', surPause)
  video.addEventListener('play', surLecture)
  video.addEventListener('playing', surLecture)
  video.addEventListener('ended', surFin)
  flux.addEventListener('addtrack', brancher)
  brancher()

  port.onMessage.addListener((m: { type?: string }) => {
    if (m?.type === 'stop') terminer()
  })
  port.onDisconnect.addListener(() => { fini = true; nettoyer() })

  port.postMessage({
    type: 'pret',
    titre: document.title,
    url: location.href,
    enLecture: !video.paused && !video.ended,
  })
}

let branche = false
/** À appeler une fois au chargement du content script */
export function brancherEcouteVideo(): void {
  if (branche) return
  branche = true
  chrome.runtime.onConnect.addListener(port => {
    if (port.name === NOM_PORT) ecouter(port)
  })
}
