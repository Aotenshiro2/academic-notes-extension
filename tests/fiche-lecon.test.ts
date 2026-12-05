// Les fiches de cours cachées (05/12/2026) : adresse, lecture de la réponse,
// Markdown vers HTML, date.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adresseFiche, lireFiche, markdownVersHtml, dateFiche, htmlFiche } from '../src/lib/fiche-lecon.ts'

const BASE = 'https://journal.exemple'

test("une leçon de l'Académie donne l'adresse de sa fiche, par ses slugs", () => {
  assert.equal(
    adresseFiche(BASE, 'https://aoknowledge.com/academie/plan-21-jours/statuts-du-marche?utm_source=x'),
    `${BASE}/api/academie/fiche?module=plan-21-jours&lecon=statuts-du-marche`,
  )
})

test("l'id posé dans la page part avec les slugs ; un id mal formé est ignoré", () => {
  const id = '0b5f3c2e-1d2a-4c3b-9e8f-1234567890ab'
  assert.match(adresseFiche(BASE, 'https://www.aoknowledge.com/academie/m/l', id)!, /leconId=0b5f3c2e-/)
  assert.doesNotMatch(adresseFiche(BASE, 'https://aoknowledge.com/academie/m/l', 'pas-un-id')!, /leconId/)
})

test("hors leçon : pas d'adresse (lives, module seul, autre site)", () => {
  assert.equal(adresseFiche(BASE, 'https://aoknowledge.com/academie/lives/x'), null)
  assert.equal(adresseFiche(BASE, 'https://aoknowledge.com/academie/plan-21-jours'), null)
  assert.equal(adresseFiche(BASE, 'https://www.youtube.com/watch?v=abcdefghijk'), null)
})

test('la réponse est lue ; statut inconnu = brouillon ; images non https écartées', () => {
  const f = lireFiche({ fiche: { id: 'f1', titre: 'Statuts', contenu: '# T', statut: 'autre', images: [
    { url: 'https://j/img/1', alt: 'graphique' }, { url: 'http://j/img/2' }, { url: 'data:image/png;base64,xx' }, null,
  ] } })
  assert.ok(f)
  assert.equal(f.statut, 'brouillon')
  assert.deepEqual(f.images, [{ url: 'https://j/img/1', alt: 'graphique' }])
  assert.equal(lireFiche({ fiche: { id: 'f2', contenu: 'x', statut: 'relue' } })!.statut, 'relue')
})

test('une réponse sans fiche, sans id ou sans contenu ne donne rien', () => {
  assert.equal(lireFiche(null), null)
  assert.equal(lireFiche({}), null)
  assert.equal(lireFiche({ fiche: { contenu: 'x' } }), null)
  assert.equal(lireFiche({ fiche: { id: 'a', contenu: '   ' } }), null)
})

test('Markdown : titres, puces, liste numérotée, gras, italique, paragraphes', () => {
  const html = markdownVersHtml('# Statuts\n\nLa zone **casse** 8 fois sur 10, *souvent*.\n\n- un\n- deux\n\n1. a\n2. b')
  assert.equal(html, '<h3>Statuts</h3><p>La zone <strong>casse</strong> 8 fois sur 10, <em>souvent</em>.</p><ul><li>un</li><li>deux</li></ul><ol><li>a</li><li>b</li></ol>')
})

test('Markdown : les images sont retirées du texte (elles arrivent en blocs à part)', () => {
  const html = markdownVersHtml('Avant ![graphique](https://j/api/academie/fiche/image?id=a&cle=b) après\n\n![seule](https://j/x)')
  assert.equal(html, '<p>Avant  après</p>')
})

test('Markdown : une citation devient un blockquote', () => {
  assert.equal(markdownVersHtml("## Ce que le test a montré\n> Verdict de l'épisode : **validé**\n> sur 20 jours\nSuite"),
    "<h4>Ce que le test a montré</h4><blockquote><p>Verdict de l'épisode : <strong>validé</strong> sur 20 jours</p></blockquote><p>Suite</p>")
})

test('le premier titre égal au titre de la fiche n\'est pas répété', () => {
  const html = htmlFiche({ id: 'a', titre: 'Épisode 1', contenu: '# Épisode 1\n\nTexte', images: [], statut: 'brouillon' }, d => d)
  assert.equal(html, '<p><strong>Épisode 1</strong></p><p>Texte</p>')
  const autre = htmlFiche({ id: 'a', titre: 'Épisode 1', contenu: '# Autre\n\nTexte', images: [], statut: 'brouillon' }, d => d)
  assert.equal(autre, '<p><strong>Épisode 1</strong></p><h3>Autre</h3><p>Texte</p>')
})

test('Markdown : aucune balise ne passe', () => {
  const html = markdownVersHtml('<img src=x onerror=alert(1)> et <script>x</script>')
  assert.doesNotMatch(html, /<img|<script/)
  assert.match(html, /&lt;img/)
})

test('date et pied de fiche', () => {
  assert.equal(dateFiche('2026-12-05T10:00:00'), '05/12/2026')
  assert.equal(dateFiche('n importe quoi'), '')
  const html = htmlFiche({ id: 'a', titre: 'Statuts <b>', contenu: 'Texte', images: [], statut: 'relue', majLe: '2026-12-05T10:00:00' }, d => `Mise à jour le ${d}`)
  assert.equal(html, '<p><strong>Statuts &lt;b&gt;</strong></p><p>Texte</p><p><em>Mise à jour le 05/12/2026</em></p>')
})
