// Restauration depuis le Journal (04/12/2026) : un message tel que le Journal
// le renvoie, remis en bloc de note. Pur, sans chrome : testé par
// tests/message-restaure.test.ts (node --test).
//
// Les champs qui rangent la note (planche des UT, sections de la routine,
// lignes sous un bandeau, trade) sont gardés S'ILS REVIENNENT. À ce jour le
// Journal ne les rend pas : son modèle Message ne stocke que content, order,
// type, extensionMessageId et tradeRef, et GET /api/notes ne renvoie aucun
// message. Ce module est prêt pour le jour où il les rendra.
import type { NoteMessage, NoteMessageType } from '../types/academic'

const AUTOS = new Set(['lancement', 'cloture'])

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function messageRestaure(m: any, maintenant: () => number = Date.now, nouvelId: () => string = () => crypto.randomUUID()): NoteMessage {
  const id = typeof m?.extensionMessageId === 'string' && m.extensionMessageId
    ? m.extensionMessageId
    : typeof m?.id === 'string' && m.id ? m.id : nouvelId()
  const bloc: NoteMessage = {
    id,
    type: (m?.type ?? 'text') as NoteMessageType,
    content: m?.content ?? '',
    timestamp: m?.createdAt ? new Date(m.createdAt).getTime() : typeof m?.timestamp === 'number' ? m.timestamp : maintenant(),
  }
  if (Array.isArray(m?.tags)) {
    const tags = m.tags.filter((t: unknown) => typeof t === 'string')
    if (tags.length) bloc.tags = tags
  }
  if (typeof m?.tradeRef === 'string' && m.tradeRef) bloc.tradeRef = m.tradeRef
  if (typeof m?.auto === 'string' && AUTOS.has(m.auto)) bloc.auto = m.auto
  if (m?.captureUT === true) bloc.captureUT = true
  if (typeof m?.uniteTemps === 'string' || m?.uniteTemps === null) {
    if (m.captureUT === true || typeof m.uniteTemps === 'string') bloc.uniteTemps = m.uniteTemps
  }
  if (typeof m?.etapeRoutine === 'string' && m.etapeRoutine) bloc.etapeRoutine = m.etapeRoutine
  if (m?.metadata && typeof m.metadata === 'object') bloc.metadata = { ...m.metadata }
  return bloc
}
