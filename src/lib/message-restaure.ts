// Restauration depuis le Journal (04/12/2026) : un message tel que le Journal
// le renvoie, remis en bloc de note. Pur, sans chrome : testé par
// tests/message-restaure.test.ts (node --test).
//
// Les champs qui rangent la note (planche des UT, sections de la routine,
// lignes sous un bandeau, trade, captures automatiques) sont recopiés tels
// que le Journal les rend. Depuis le 05/12/2026, GET /api/notes renvoie les
// blocs avec captureUT, uniteTemps, etapeRoutine et metadata (branche
// journal-du-jour du Journal), puis actionPosition, auto et les tags du bloc.
import type { NoteMessage, NoteMessageType } from '../types/academic'
import { srcImage } from './src-image.ts'

const AUTOS = new Set(['lancement', 'cloture'])
const ACTIONS = new Set(['ouverture', 'renfort', 'partielle', 'stop', 'tp', 'cloture'])

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function messageRestaure(m: any, maintenant: () => number = Date.now, nouvelId: () => string = () => crypto.randomUUID()): NoteMessage {
  const id = typeof m?.extensionMessageId === 'string' && m.extensionMessageId
    ? m.extensionMessageId
    : typeof m?.id === 'string' && m.id ? m.id : nouvelId()
  const type = (m?.type ?? 'text') as NoteMessageType
  // Bloc image : le Journal rend du HTML, le Carnet veut l'adresse seule (lib/src-image)
  const brut = m?.content ?? ''
  const bloc: NoteMessage = {
    id,
    type,
    content: type === 'image' || type === 'screenshot' || type === 'capture' ? srcImage(brut) : brut,
    timestamp: m?.createdAt ? new Date(m.createdAt).getTime() : typeof m?.timestamp === 'number' ? m.timestamp : maintenant(),
  }
  if (Array.isArray(m?.tags)) {
    const tags = m.tags.filter((t: unknown) => typeof t === 'string')
    if (tags.length) bloc.tags = tags
  }
  if (typeof m?.tradeRef === 'string' && m.tradeRef) bloc.tradeRef = m.tradeRef
  if (typeof m?.auto === 'string' && AUTOS.has(m.auto)) bloc.auto = m.auto
  if (typeof m?.actionPosition === 'string' && ACTIONS.has(m.actionPosition)) bloc.actionPosition = m.actionPosition
  if (m?.captureUT === true) bloc.captureUT = true
  if (typeof m?.uniteTemps === 'string' || m?.uniteTemps === null) {
    if (m.captureUT === true || typeof m.uniteTemps === 'string') bloc.uniteTemps = m.uniteTemps
  }
  if (typeof m?.etapeRoutine === 'string' && m.etapeRoutine) bloc.etapeRoutine = m.etapeRoutine
  if (m?.metadata && typeof m.metadata === 'object') bloc.metadata = { ...m.metadata }
  // L'instant de la vidéo du bloc : rendu par le pull depuis le Journal 0.1.4 (07/12/2026)
  if (typeof m?.positionSec === 'number' && Number.isInteger(m.positionSec) && m.positionSec >= 0) bloc.positionSec = m.positionSec
  return bloc
}
