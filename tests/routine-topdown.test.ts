import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ROUTINE_DEFAUT, bilanRoutine, demarrerRoutine, deplacerEtape, etapeCourante, etapeDepuisSaisie, etapeFaite,
  libelleEtape, lireRoutine, passerEtape, terminerRoutine, titreNoteRoutine,
} from '../src/lib/routine-topdown.ts'
import { texteListeUT } from '../src/lib/captures-ut-modes.ts'

test("étapes par défaut : le modèle de journal de Brice, 3M to 1D, Market Structure, Intraday Session, Snapshot News", () => {
  assert.deepEqual(ROUTINE_DEFAUT.map(e => e.nom), ["3M to 1D", "Market Structure", "Intraday Session", "Snapshot News"])
  assert.deepEqual(ROUTINE_DEFAUT.map(e => texteListeUT(e.uts)), ["MN3, MN1, W1, D1", "H4, H2, H1", "M30, M15, M5, M1", ""])
  assert.equal(libelleEtape(ROUTINE_DEFAUT[1]), "Market Structure (H4, H2, H1)")
  assert.equal(libelleEtape(ROUTINE_DEFAUT[3]), "Snapshot News")
})

test('routine stockée relue prudemment : rien de lisible, la routine par défaut', () => {
  assert.deepEqual(lireRoutine(undefined).map(e => e.id), ROUTINE_DEFAUT.map(e => e.id))
  assert.deepEqual(lireRoutine([]).map(e => e.nom), ROUTINE_DEFAUT.map(e => e.nom))
  assert.deepEqual(lireRoutine([{ nom: '' }, 3, null]).map(e => e.nom), ROUTINE_DEFAUT.map(e => e.nom))
  const lue = lireRoutine([{ id: 'a', nom: ' HTF ', uts: ['W', 'bof', 'W', 'D'] }, { id: 'a', nom: 'News', uts: 'x' }])
  assert.deepEqual(lue, [{ id: 'a', nom: 'HTF', uts: ['W', 'D'] }, { id: 'etape-2', nom: 'News', uts: [] }])
})

test('étape tapée par le membre : UT reconnues, refusées dites, un aller-retour stable', () => {
  const { etape, refusees } = etapeDepuisSaisie('x', 'Macro', 'MN1, W1, D1, zz')
  assert.deepEqual(etape.uts, ['M', 'W', 'D'])
  assert.deepEqual(refusees, ['zz'])
  assert.deepEqual(etapeDepuisSaisie('x', 'Macro', texteListeUT(etape.uts)).etape.uts, ['M', 'W', 'D'])
  assert.deepEqual(etapeDepuisSaisie('n', 'News', '').etape.uts, [])
})

test('réordonner : monter et descendre d’un cran, jamais hors de la liste', () => {
  const ids = (l: typeof ROUTINE_DEFAUT) => l.map(e => e.id)
  assert.deepEqual(ids(deplacerEtape(ROUTINE_DEFAUT, 1, -1)), ['structure', 'macro', 'intraday', 'news'])
  assert.deepEqual(ids(deplacerEtape(ROUTINE_DEFAUT, 3, 1)), ids(ROUTINE_DEFAUT))
})

test('progression : faite cochée, passer, puis la fin quand tout est fait ou passé', () => {
  let p = demarrerRoutine('n1', ROUTINE_DEFAUT)
  assert.equal(etapeCourante(p)?.nom, "3M to 1D")
  p = etapeFaite(p)
  assert.equal(etapeCourante(p)?.nom, "Market Structure")
  p = passerEtape(p)
  assert.equal(etapeCourante(p)?.nom, "Intraday Session")
  p = etapeFaite(p)
  assert.equal(p.finie, false)
  p = etapeFaite(p)
  assert.equal(p.finie, true)
  assert.equal(etapeCourante(p), null)
  assert.deepEqual(p.statuts, ['faite', 'passee', 'faite', 'faite'])
  assert.deepEqual(bilanRoutine(p), { faites: 3, total: 4 })
  // Une routine finie ne bouge plus.
  assert.equal(etapeFaite(p), p)
})

test('terminer : la routine s’arrête, ce qui est fait reste compté', () => {
  const p = terminerRoutine(etapeFaite(demarrerRoutine('n1', ROUTINE_DEFAUT)))
  assert.equal(p.finie, true)
  assert.equal(etapeCourante(p), null)
  assert.deepEqual(bilanRoutine(p), { faites: 1, total: 4 })
})

test('titre de la note du jour', () => {
  assert.equal(titreNoteRoutine('NQ1!', '04/12'), 'Top-down NQ1!, 04/12')
  assert.equal(titreNoteRoutine(null, '04/12'), 'Top-down, 04/12')
})
