import { test } from 'node:test'
import assert from 'node:assert/strict'
import { messageRestaure } from '../src/lib/message-restaure.ts'

const fixe = () => 1000
const id = () => 'neuf'

test('un message nu reste comme avant : id, type, contenu, date', () => {
  const m = messageRestaure({ id: 'a', type: 'image', content: 'x', createdAt: '2026-12-04T10:00:00.000Z' }, fixe, id)
  assert.deepEqual(m, { id: 'a', type: 'image', content: 'x', timestamp: Date.parse('2026-12-04T10:00:00.000Z') })
})

test('sans id ni date : un id neuf et maintenant ; type par défaut text', () => {
  assert.deepEqual(messageRestaure({}, fixe, id), { id: 'neuf', type: 'text', content: '', timestamp: 1000 })
})

test("l'id du Carnet (extensionMessageId) passe avant l'id du Journal", () => {
  assert.equal(messageRestaure({ id: 'journal', extensionMessageId: 'carnet' }, fixe, id).id, 'carnet')
})

test('les champs de rangement reviennent quand le Journal les rend', () => {
  const m = messageRestaure({
    id: 'c', type: 'image', content: 'img', tradeRef: 't1', auto: 'lancement',
    captureUT: true, uniteTemps: '240', etapeRoutine: 'Contexte', tags: ['ob', 3],
  }, fixe, id)
  assert.equal(m.captureUT, true)
  assert.equal(m.uniteTemps, '240')
  assert.equal(m.etapeRoutine, 'Contexte')
  assert.equal(m.tradeRef, 't1')
  assert.equal(m.auto, 'lancement')
  assert.deepEqual(m.tags, ['ob'])
})

test('la ligne sous un bandeau garde metadata.ligneUT', () => {
  const m = messageRestaure({ id: 'l', type: 'text', content: 'ok', metadata: { ligneUT: true } }, fixe, id)
  assert.equal(m.metadata?.ligneUT, true)
})

test('une capture de page de la routine garde uniteTemps null', () => {
  const m = messageRestaure({ id: 'p', type: 'image', content: 'x', captureUT: true, uniteTemps: null, etapeRoutine: 'News' }, fixe, id)
  assert.equal(m.uniteTemps, null)
  assert.equal('uniteTemps' in m, true)
})

test('valeurs étrangères ignorées : auto inconnu, captureUT non booléen, champs vides', () => {
  const m = messageRestaure({ id: 'z', auto: 'autre', captureUT: 'oui', etapeRoutine: '', tradeRef: '', uniteTemps: null }, fixe, id)
  assert.equal('auto' in m, false)
  assert.equal('captureUT' in m, false)
  assert.equal('etapeRoutine' in m, false)
  assert.equal('tradeRef' in m, false)
  assert.equal('uniteTemps' in m, false)
})

test("l'action sur la position revient ; une valeur inconnue est ignorée", () => {
  const m = messageRestaure({ id: 'p', type: 'image', content: 'img', auto: 'cloture', actionPosition: 'stop' }, fixe, id)
  assert.equal(m.actionPosition, 'stop')
  assert.equal(m.auto, 'cloture')
  const n = messageRestaure({ id: 'q', actionPosition: 'inconnue' }, fixe, id)
  assert.equal('actionPosition' in n, false)
})

test("l'instant de la vidéo (positionSec) revient avec le bloc, entier positif ou nul seulement", () => {
  assert.equal(messageRestaure({ id: 'v', positionSec: 754 }, fixe, id).positionSec, 754)
  assert.equal(messageRestaure({ id: 'v', positionSec: 0 }, fixe, id).positionSec, 0)
  for (const faux of [-3, 1.5, '12', null]) {
    assert.equal('positionSec' in messageRestaure({ id: 'v', positionSec: faux }, fixe, id), false)
  }
})
