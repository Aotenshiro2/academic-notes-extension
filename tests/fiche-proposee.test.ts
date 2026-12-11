import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleLecon, noteAFiche, absenteEncore, blocsEnTete, ABSENTE_PENDANT_MS } from '../src/lib/fiche-proposee.ts'

test('cleLecon : une leçon de l\'Académie, rien ailleurs', () => {
  assert.equal(cleLecon('https://aoknowledge.com/academie/plan-de-trading-21-jours/2-0-statuts-du-marche'), 'plan-de-trading-21-jours/2-0-statuts-du-marche')
  assert.equal(cleLecon('https://www.tradingview.com/chart/'), null)
  assert.equal(cleLecon(undefined), null)
})

test('noteAFiche : repère le bloc fiche-lecon', () => {
  assert.equal(noteAFiche([{ id: 'a' }, { id: 'b', metadata: { bloc: 'fiche-lecon' } }]), true)
  assert.equal(noteAFiche([{ id: 'a', metadata: { bloc: 'resume' } }]), false)
  assert.equal(noteAFiche(undefined), false)
})

test('absenteEncore : six heures puis on redemande', () => {
  assert.equal(absenteEncore(1000, 1000 + ABSENTE_PENDANT_MS - 1), true)
  assert.equal(absenteEncore(1000, 1000 + ABSENTE_PENDANT_MS), false)
  assert.equal(absenteEncore(undefined, 5), false)
})

test('blocsEnTete : la fiche et ses images passent devant, le reste garde son ordre', () => {
  const m = ['t', 'u', 'f', 'i'].map(id => ({ id }))
  assert.deepEqual(blocsEnTete(m, ['f', 'i']).map(x => x.id), ['f', 'i', 't', 'u'])
  assert.deepEqual(blocsEnTete(m, ['zz']).map(x => x.id), ['t', 'u', 'f', 'i'])
})
