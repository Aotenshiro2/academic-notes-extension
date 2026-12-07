import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chercherAProposer, notesARecuperer, SEUIL_CARNET_PRESQUE_VIDE } from '../src/lib/restauration-regles.ts'

test('récupérer : seules les notes absentes d ici, ni même id ni même adresse', () => {
  const locales = [{ id: 'a', url: 'https://x.fr/1' }, { id: 'b', url: '' }]
  const journal = [{ id: 'a', url: '' }, { id: 'c', url: 'https://x.fr/1' }, { id: 'd', url: '' }, { id: 'e', url: 'https://x.fr/2' }]
  assert.deepEqual(notesARecuperer(locales, journal).map(n => n.id), ['d', 'e'])
})

test('Carnet vide : tout le Journal est à récupérer', () => {
  assert.equal(notesARecuperer([], [{ id: 'a' }, { id: 'b' }]).length, 2)
})

test('on ne cherche qu une fois connecté, notes lues, Carnet presque vide, jamais répondu', () => {
  const base = { connecte: true, notesChargees: true, nbLocales: 0, dejaRepondu: false }
  assert.equal(chercherAProposer(base), true)
  assert.equal(chercherAProposer({ ...base, nbLocales: SEUIL_CARNET_PRESQUE_VIDE }), true)
  assert.equal(chercherAProposer({ ...base, nbLocales: SEUIL_CARNET_PRESQUE_VIDE + 1 }), false)
  assert.equal(chercherAProposer({ ...base, connecte: null }), false)
  assert.equal(chercherAProposer({ ...base, connecte: false }), false)
  assert.equal(chercherAProposer({ ...base, notesChargees: false }), false)
  assert.equal(chercherAProposer({ ...base, dejaRepondu: true }), false)
})
