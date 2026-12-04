// 1.13.9 : les trois apparences du Carnet (panneau latéral, compact,
// superposé) : ce qui se calcule sans Chrome.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  lireApparence, lireAdresse, adressePage, popupPourApparence, peutSuperposer, PAGE_CARNET,
} from '../src/lib/apparence.ts'


const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8')

test('rien de lisible : le panneau latéral, comme avant', () => {
  assert.equal(lireApparence(undefined), 'panneau')
  assert.equal(lireApparence('flottant'), 'panneau')
  assert.equal(lireApparence(3), 'panneau')
  assert.equal(lireApparence('compact'), 'compact')
  assert.equal(lireApparence('superpose'), 'superpose')
})

test('l\'adresse de la page dit l\'apparence et l\'onglet hôte', () => {
  assert.equal(adressePage('panneau'), PAGE_CARNET)
  assert.equal(adressePage('compact'), `${PAGE_CARNET}?mode=compact`)
  assert.equal(adressePage('superpose', 42), `${PAGE_CARNET}?mode=superpose&onglet=42`)
  assert.deepEqual(lireAdresse('?mode=superpose&onglet=42'), { mode: 'superpose', onglet: 42 })
  assert.deepEqual(lireAdresse('?mode=compact'), { mode: 'compact', onglet: null })
  assert.deepEqual(lireAdresse(''), { mode: 'panneau', onglet: null })
  // Un onglet n'est lu que pour le superposé, et seulement s'il est lisible
  assert.deepEqual(lireAdresse('?mode=compact&onglet=4'), { mode: 'compact', onglet: null })
  assert.deepEqual(lireAdresse('?mode=superpose&onglet=abc'), { mode: 'superpose', onglet: null })
  assert.deepEqual(lireAdresse('?mode=superpose&onglet=-2'), { mode: 'superpose', onglet: null })

})

test('seul le compact pose un popup d\'action ; les autres le retirent', () => {
  assert.equal(popupPourApparence('compact'), `${PAGE_CARNET}?mode=compact`)
  assert.equal(popupPourApparence('panneau'), '')
  assert.equal(popupPourApparence('superpose'), '')
})

test('superposé : seulement sur une page web, hors boutiques d\'extensions', () => {
  for (const u of ['https://fr.tradingview.com/chart/zKTiu30w/', 'http://localhost:3000/', 'https://www.youtube.com/watch?v=x']) {
    assert.ok(peutSuperposer(u), u)
  }
  for (const u of [
    'chrome://extensions/', 'edge://settings', 'about:blank', 'chrome-extension://abc/index.html', 'file:///C:/a.html',
    'https://chromewebstore.google.com/detail/x', 'https://chrome.google.com/webstore/detail/x',
    'https://microsoftedge.microsoft.com/addons/detail/x', '', undefined,
  ]) {
    assert.ok(!peutSuperposer(u), String(u))
  }
})

test('la page du Carnet est déclarée accessible au web (pour l\'iframe superposée), sans permission nouvelle', () => {
  const manifeste = JSON.parse(lire('public/manifest.json'))
  const war = manifeste.web_accessible_resources as { resources: string[] }[]
  assert.ok(war.some(r => r.resources.includes(PAGE_CARNET)))
  assert.deepEqual(manifeste.permissions, [
    'sidePanel', 'storage', 'unlimitedStorage', 'activeTab', 'tabs', 'contextMenus', 'scripting', 'identity', 'notifications', 'alarms',
  ])
  assert.deepEqual(manifeste.host_permissions, ['<all_urls>'])
})

test('superposé : la croix est dans l\'en-tête du Carnet, plus de barre dans la page', () => {
  const entete = lire('src/components/Header.tsx')
  assert.match(entete, /onFermer && \(/)
  assert.match(lire('src/sidepanel/App.tsx'), /onFermer=\{estSuperpose\(\) \?/)
  assert.match(lire('src/lib/onglet-cible.ts'), /type: 'CARNET_SUPERPOSE', action: 'fermer'/)
  const page = lire('src/content/carnet-superpose.ts')
  assert.ok(!/className = 'barre'|className = 'fermer'/.test(page))
})

test('compact : la carte d\'activité n\'est plus collée en bas, la bulle d\'aide monte', () => {
  const css = lire('src/sidepanel/index.css')
  assert.match(css, /html\.apparence-compact \.carte-activite \{\s*position: static;/)
  assert.match(css, /html\.apparence-compact \.aide-bulle \{/)
  assert.match(lire('src/components/EmptyNoteView.tsx'), /carte-activite sticky/)
})

test('le bouton « Détacher » et sa fenêtre sont retirés', () => {
  const app = lire('src/sidepanel/App.tsx')
  const entete = lire('src/components/Header.tsx')
  assert.ok(!/detacher|rattacher|fenetre-detachee/.test(app))
  assert.ok(!/onDetacher|onRattacher|data-carnet="detacher"/.test(entete))
})
