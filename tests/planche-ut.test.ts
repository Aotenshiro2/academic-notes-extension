import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  comparerUT, decouperFil, dureeUT, estDeLaPlanche, familleUT, ligneDepuisHtml, ligneVersHtml, rangerPlanche,
} from '../src/lib/planche-ut.ts'
import type { NoteMessage } from '../src/types/academic.ts'

let n = 0
const img = (uniteTemps: string | null, extra: Partial<NoteMessage> = {}): NoteMessage => ({
  id: `m${++n}`, type: 'image', content: 'data:', timestamp: n, captureUT: true, uniteTemps, ...extra,
})
const texte = (extra: Partial<NoteMessage> = {}): NoteMessage => ({ id: `m${++n}`, type: 'text', content: 'x', timestamp: n, ...extra })

test('ordre du top-down : de la plus grande UT à la plus petite, les illisibles à la fin', () => {
  const uts = ['1m', '4h', null, 'D', '15m', 'M', '2h', 'W', '1h', '30m', '5m', '3M']
  const rangees = [...uts].sort(comparerUT)
  assert.deepEqual(rangees, ['3M', 'M', 'W', 'D', '4h', '2h', '1h', '30m', '15m', '5m', '1m', null])
  assert.equal(dureeUT('4h'), 14_400)
  assert.equal(dureeUT('bof'), null)
})

test('familles de couleur : mois, semaine, jour, heures, minutes, secondes, autre', () => {
  assert.equal(familleUT('M'), 'mois')
  assert.equal(familleUT('3M'), 'mois')
  assert.equal(familleUT('W'), 'semaine')
  assert.equal(familleUT('D'), 'jour')
  assert.equal(familleUT('4h'), 'heures')
  assert.equal(familleUT('15m'), 'minutes')
  assert.equal(familleUT('30s'), 'secondes')
  assert.equal(familleUT(null), 'autre')
  assert.equal(familleUT('0h'), 'autre')
})

test('le fil découpé : les captures d’UT qui se suivent forment une planche, le reste est inchangé', () => {
  const fil = [texte(), img('1h'), img('4h'), texte(), img('D'), { ...img('15m'), type: 'meta' as const }]
  const morceaux = decouperFil(fil)
  assert.deepEqual(morceaux.map(m => m.type), ['bloc', 'planche', 'bloc', 'planche', 'bloc'])
  assert.equal(morceaux[1].type === 'planche' && morceaux[1].messages.length, 2)
  assert.equal(estDeLaPlanche(texte()), false)
})

test('ancienne note (1.13.7, sans étape ni ligne) : rangée par UT, rien de perdu', () => {
  // L'ordre d'arrivée du mode A : le membre a affiché H1, puis D1, puis M15, puis H4.
  const fil = [img('1h'), img('D'), img('15m'), img('4h')]
  const sections = rangerPlanche(fil)
  assert.equal(sections.length, 1)
  assert.equal(sections[0].etape, null)
  assert.deepEqual(sections[0].groupes.map(g => g.nom), ['D1', 'H4', 'H1', 'M15'])
  assert.equal(sections[0].groupes.reduce((s, g) => s + g.images.length, 0), 4)
})

test('plusieurs captures de la même UT : sous le même bandeau, dans l’ordre d’arrivée', () => {
  const a = img('4h')
  const b = img('1h')
  const c = img('4h')
  const sections = rangerPlanche([a, b, c])
  const h4 = sections[0].groupes[0]
  assert.equal(h4.nom, 'H4')
  assert.deepEqual(h4.images.map(m => m.id), [a.id, c.id])
})

test('la ligne sous un bandeau : un bloc texte marqué, rangé avec son UT', () => {
  const ligne: NoteMessage = { ...texte({ captureUT: true, uniteTemps: '4h', metadata: { ligneUT: true } }), content: 'Range &amp; liquidité' }
  const sections = rangerPlanche([img('4h'), img('1h'), ligne])
  assert.equal(sections[0].groupes[0].ligne?.id, ligne.id)
  assert.equal(sections[0].groupes[0].images.length, 1)
  assert.equal(sections[0].groupes[1].ligne, null)
  assert.equal(ligneDepuisHtml(ligne.content), 'Range & liquidité')
  assert.equal(ligneVersHtml(' a < b & c '), 'a &lt; b &amp; c')
  assert.equal(ligneDepuisHtml('<p>Haussier<br>propre</p>'), 'Haussier propre')
})

test('routine : une section par étape, dans l’ordre d’arrivée, les UT rangées dedans', () => {
  const fil = [
    img('D', { etapeRoutine: 'Macro' }), img('M', { etapeRoutine: 'Macro' }), img('W', { etapeRoutine: 'Macro' }),
    img('1h', { etapeRoutine: 'Structure' }), img('4h', { etapeRoutine: 'Structure' }),
    img(null, { etapeRoutine: 'News du jour' }),
  ]
  const sections = rangerPlanche(fil)
  assert.deepEqual(sections.map(s => s.etape), ['Macro', 'Structure', 'News du jour'])
  assert.deepEqual(sections[0].groupes.map(g => g.nom), ['MN1', 'W1', 'D1'])
  assert.deepEqual(sections[1].groupes.map(g => g.nom), ['H4', 'H1'])
  assert.equal(sections[2].groupes[0].nom, null)
  assert.equal(sections[2].groupes[0].famille, 'autre')
})

test('capture de disposition (mode B, sans UT) : un bandeau à part, après les UT', () => {
  const sections = rangerPlanche([img(null), img('1h')])
  assert.deepEqual(sections[0].groupes.map(g => g.cle), ['1h', ''])
})
