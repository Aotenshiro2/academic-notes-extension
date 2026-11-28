/// <reference lib="webworker" />
// Dictée vocale 100 % locale : Whisper (small, multilingue) via
// @huggingface/transformers, dans un Web Worker pour ne jamais bloquer l'UI.
//
// Conformité Chrome Web Store MV3 : AUCUN code distant. Le runtime
// onnxruntime (wasm + mjs) est embarqué dans le bundle (dist/ort/, copié au
// build par scripts/copy-ort-wasm.mjs). Les POIDS du modèle, eux, sont de la
// donnée : téléchargés une fois depuis huggingface.co puis mis en cache
// navigateur (Cache API) — plus aucun réseau ensuite.
import { pipeline, env, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'

// Runtime onnx local (jamais le CDN)
env.allowLocalModels = false
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = new URL('/ort/', self.location.origin).href
}

// Whisper small : le meilleur compromis qualité française / taille pour un
// navigateur (~170 Mo quantisé q8, téléchargé une seule fois). Les modèles
// plus récents en tête des benchmarks 2026 (Canary, Parakeet…) sont
// anglais-centrés et taillés pour du GPU serveur, pas pour une extension.
const MODEL_ID = 'Xenova/whisper-small'

// `language` (1.12, écoute d'une vidéo) : la langue de la page écoutée.
// Absent : français, comme la dictée l'a toujours fait.
type InMessage = { type: 'transcribe'; audio: Float32Array; language?: 'french' | 'english' }
type OutMessage =
  | { type: 'progress'; status: string; file?: string; progress?: number }
  | { type: 'result'; text: string }
  | { type: 'error'; message: string }

const post = (m: OutMessage) => self.postMessage(m)

let asrPromise: Promise<AutomaticSpeechRecognitionPipeline> | null = null

// WebGPU quand la machine en a VRAIMENT un (transcription en quelques
// secondes), sinon wasm CPU (plus lent mais fonctionnel partout).
// `navigator.gpu` existe aussi quand aucun adaptateur n'est utilisable
// (pilote bloqué, GPU désactivé) : on demande l'adaptateur avant de choisir,
// sinon le chargement échouait sans repli (« Failed to get GPU adapter »).
async function choisirDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu
    if (gpu && await gpu.requestAdapter()) return 'webgpu'
  } catch { /* pas de WebGPU utilisable */ }
  return 'wasm'
}

// wasm (CPU) : l'optimiseur d'onnxruntime, au niveau par défaut ('all'),
// casse le décodeur q8 de Whisper à la création de session :
// « TransposeDQWeightsForMatMulNBits Missing required scale:
// model.decoder.embed_tokens.weight_merged_0_scale ». Cette réécriture QDQ
// (qdq_actions.cc, passe QDQSelectorActionTransformer) ne gère pas le poids
// d'embedding partagé avec la tête de sortie. On coupe cette seule passe et
// on garde les autres optimisations : mesuré le 29/11 dans Edge sans GPU,
// environ 10 à 25 % plus rapide que tout le niveau 'basic'. Si la passe
// change de nom dans une future version d'onnxruntime et que la session
// échoue encore, repli sur 'basic' (vérifié aussi le 29/11). WebGPU n'est
// pas touché.
type OptionsSession = { session_options?: Record<string, unknown> }
const SANS_PASSE_QDQ: OptionsSession = {
  session_options: { extra: { optimization: { disable_specified_optimizers: 'QDQSelectorActionTransformer' } } },
}
const OPTIMISATION_BASIC: OptionsSession = { session_options: { graphOptimizationLevel: 'basic' } }

function charger(device: 'webgpu' | 'wasm', options: OptionsSession) {
  return pipeline('automatic-speech-recognition', MODEL_ID, {
    dtype: 'q8',
    device,
    ...options,
    progress_callback: (p: { status: string; file?: string; progress?: number }) => {
      post({ type: 'progress', status: p.status, file: p.file, progress: p.progress })
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>
}

function loadPipeline(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (!asrPromise) {
    asrPromise = choisirDevice().then(async device => {
      if (device === 'webgpu') return charger(device, {})
      try {
        return await charger(device, SANS_PASSE_QDQ)
      } catch {
        return charger(device, OPTIMISATION_BASIC)
      }
    }).catch(err => {
      asrPromise = null // permettre un nouvel essai (réseau coupé pendant le téléchargement…)
      throw err
    }) as Promise<AutomaticSpeechRecognitionPipeline>
  }
  return asrPromise
}

self.onmessage = async (e: MessageEvent<InMessage>) => {
  const msg = e.data
  if (msg.type !== 'transcribe') return
  try {
    const asr = await loadPipeline()
    post({ type: 'progress', status: 'transcribing' })
    const output = await asr(msg.audio, {
      language: msg.language ?? 'french',
      task: 'transcribe',
      // Dictées longues : découpage standard Whisper 30 s avec recouvrement
      chunk_length_s: 30,
      stride_length_s: 5,
    })
    const text = (Array.isArray(output) ? output.map(o => o.text).join(' ') : output.text ?? '').trim()
    post({ type: 'result', text })
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
