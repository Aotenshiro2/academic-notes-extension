// Tuile à la Claude pour le collé, carte à la ChatGPT pour ce que le Carnet produit (11/12/2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  presentationBloc,
  estTexteDuCarnet,
  titreEnTete,
  texteBrut,
  idTexteEnTeteDeCours,
  SEUIL_TEXTE_LONG,
} from '../src/lib/presentation-bloc.ts'

const LONG = SEUIL_TEXTE_LONG + 1
const texte = (content: string, extra: Record<string, unknown> = {}) => ({ type: 'text' as const, content, ...extra })

test('texte brut : balises retirées, entités décodées, retours aux fins de paragraphe', () => {
  assert.equal(texteBrut('<p>a &amp; b</p><p>c<br>d</p>'), 'a & b\nc\nd')
})

test('titre en tête : <hr> optionnel puis un paragraphe fait d\'un seul gras', () => {
  assert.equal(titreEnTete('<hr><p><strong>Étude de la note</strong></p><p>x</p>'), 'Étude de la note')
  assert.equal(titreEnTete('<p><strong>Capture : Page</strong></p>'), 'Capture : Page')
  assert.equal(titreEnTete('<p><strong>Pour toi :</strong> suite</p>'), null)
  assert.equal(titreEnTete('<p>rien</p>'), null)
})

test('produit par le Carnet : marque explicite, rôles de capture, étude, transcription, mentor', () => {
  assert.equal(estTexteDuCarnet(texte('<p>x</p>', { metadata: { origine: 'carnet' } })), true)
  assert.equal(estTexteDuCarnet(texte('<ul><li>a</li></ul>', { metadata: { bloc: 'points-cles' } })), true)
  assert.equal(estTexteDuCarnet(texte('<hr><p><strong>Étude de la note</strong></p><p>x</p>')), true)
  assert.equal(estTexteDuCarnet(texte('<p><strong>Transcription (sous-titres)</strong></p><p>x</p>')), true)
  assert.equal(estTexteDuCarnet(texte('<p>réponse</p>', { tags: ['mentor'] })), true)
})

test('collé par l\'élève : aucune marque, donc pas produit par le Carnet', () => {
  assert.equal(estTexteDuCarnet(texte('<p>mon texte collé</p>')), false)
  assert.equal(estTexteDuCarnet(texte('<p><strong>Mon titre</strong></p><p>x</p>')), false)
  assert.equal(estTexteDuCarnet({ type: 'image', content: 'data:' }), false)
})

test('présentation : court = normal, long collé = tuile, long du Carnet = carte', () => {
  assert.equal(presentationBloc(texte('<p>x</p>'), 10), 'normal')
  assert.equal(presentationBloc(texte('<p>x</p>', { metadata: { origine: 'carnet' } }), SEUIL_TEXTE_LONG), 'normal')
  assert.equal(presentationBloc(texte('<p>x</p>'), LONG), 'tuile')
  assert.equal(presentationBloc(texte('<p>x</p>', { metadata: { origine: 'carnet' } }), LONG), 'carte')
})

test('présentation : la fiche de leçon garde son habillage, la tête d\'un cours passe en carte', () => {
  assert.equal(presentationBloc(texte('<p>x</p>', { metadata: { bloc: 'fiche-lecon' } }), LONG), 'fiche')
  assert.equal(presentationBloc(texte('<p>x</p>', { metadata: { bloc: 'fiche-lecon' } }), 10), 'fiche')
  assert.equal(presentationBloc(texte('<p>collé</p>'), LONG, true), 'carte')
})

test('tête de cours : premier bloc texte d\'une note qui porte un cours', () => {
  const messages = [
    { id: 'm', type: 'meta' as const },
    { id: 'i', type: 'image' as const },
    { id: 't1', type: 'text' as const },
    { id: 't2', type: 'text' as const },
  ]
  assert.equal(idTexteEnTeteDeCours({ cours: { lecon: 'L' }, messages }), 't1')
  assert.equal(idTexteEnTeteDeCours({ messages }), null)
  assert.equal(idTexteEnTeteDeCours(null), null)
  assert.equal(
    idTexteEnTeteDeCours({ cours: {}, messages: [{ id: 'f', type: 'text', metadata: { bloc: 'fiche-lecon' } }, ...messages] }),
    null,
  )
})
