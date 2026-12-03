// « Détacher » le Carnet dans une fenêtre à part (1.14.0) : ce qui se calcule
// sans Chrome (adresse de la fenêtre, géométrie gardée).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  adresseDetachee, lireAdresse, geometrieValide, GEOMETRIE_DEFAUT, estDetache,
} from '../src/lib/fenetre-detachee.ts'

test('l\'adresse de la fenêtre détachée porte le drapeau et la fenêtre d\'origine', () => {
  const a = adresseDetachee('chrome-extension://x/src/sidepanel/index.html', 12)
  assert.equal(a, 'chrome-extension://x/src/sidepanel/index.html?detache=1&fenetre=12')
  assert.deepEqual(lireAdresse(a.slice(a.indexOf('?'))), { detache: true, fenetre: 12 })
  assert.deepEqual(lireAdresse('?detache=1'), { detache: true, fenetre: null })
})

test('sans le drapeau, le panneau latéral reste le panneau latéral', () => {
  assert.deepEqual(lireAdresse(''), { detache: false, fenetre: null })
  assert.deepEqual(lireAdresse('?noteId=5'), { detache: false, fenetre: null })
  // Une fenêtre sans le drapeau est ignorée
  assert.deepEqual(lireAdresse('?fenetre=12'), { detache: false, fenetre: null })
  assert.deepEqual(lireAdresse('?detache=1&fenetre=abc'), { detache: true, fenetre: null })
  assert.deepEqual(lireAdresse('?detache=1&fenetre=-3'), { detache: true, fenetre: null })
  // Hors d'une page (tests) : jamais détaché
  assert.equal(estDetache(), false)
})

test('une géométrie lisible est gardée, arrondie', () => {
  assert.deepEqual(
    geometrieValide({ left: 1920.4, top: 40, width: 430.6, height: 800, id: 9, type: 'popup' }),
    { left: 1920, top: 40, width: 431, height: 800 },
  )
  // Écran à gauche du principal : coordonnées négatives acceptées
  assert.deepEqual(geometrieValide({ left: -1500, top: -20, width: 400, height: 700 }), { left: -1500, top: -20, width: 400, height: 700 })
})

test('sans position lisible, seule la taille est gardée', () => {
  assert.deepEqual(geometrieValide({ width: 420, height: 760, left: 10 }), { width: 420, height: 760 })
  assert.deepEqual(geometrieValide({ width: 420, height: 760, left: 'x', top: 2 }), { width: 420, height: 760 })
})

test('une géométrie illisible ou absurde est refusée', () => {
  assert.equal(geometrieValide(null), null)
  assert.equal(geometrieValide('420x760'), null)
  assert.equal(geometrieValide({ width: 100, height: 760 }), null)
  assert.equal(geometrieValide({ width: 420, height: 50 }), null)
  assert.equal(geometrieValide({ width: 420, height: Number.NaN }), null)
  assert.equal(geometrieValide({ width: 99999, height: 760 }), null)
  assert.ok(geometrieValide(GEOMETRIE_DEFAUT))
})
