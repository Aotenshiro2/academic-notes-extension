// 1.13.9 : les trois apparences du Carnet (panneau latéral, compact,
// superposé) : ce qui se calcule sans Chrome.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  lireApparence, lireAdresse, adressePage, popupPourApparence, peutSuperposer, PAGE_CARNET,
  optionsMenuApparence, cheminBascule, LARGEUR_SUPERPOSE, MARGE_SUPERPOSE, RAYON_SUPERPOSE,
  lireFenetreSource, geometrieValide, GEOMETRIE_DEFAUT, APPARENCES,
  FLOU_SUPERPOSE, SATURATION_SUPERPOSE,
} from '../src/lib/apparence.ts'


const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8')

test('rien de lisible : le panneau latéral, comme avant', () => {
  assert.equal(lireApparence(undefined), 'panneau')
  assert.equal(lireApparence('flottant'), 'panneau')
  assert.equal(lireApparence(3), 'panneau')
  assert.equal(lireApparence('compact'), 'compact')
  assert.equal(lireApparence('superpose'), 'superpose')
  assert.equal(lireApparence('fenetre'), 'fenetre')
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
  assert.equal(popupPourApparence('fenetre'), '')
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
  assert.match(css, /html\.apparence-compact \.aide-bulle,\s*html\.apparence-superpose \.aide-bulle \{/)
  assert.match(lire('src/components/EmptyNoteView.tsx'), /carte-activite sticky/)
})

test('le bouton « Détacher » reste retiré (la fenêtre revient comme apparence)', () => {
  const app = lire('src/sidepanel/App.tsx')
  const entete = lire('src/components/Header.tsx')
  assert.ok(!/detacher|rattacher|fenetre-detachee/.test(app))
  assert.ok(!/onDetacher|onRattacher|data-carnet="detacher"/.test(entete))
})

// ── 1.13.9, retouche : menu d'apparence dans l'en-tête, superposé en carte flottante

test('menu d\'apparence : quatre choix dans l\'ordre, celui de la page coché', () => {
  assert.deepEqual(optionsMenuApparence('compact'), [
    { apparence: 'panneau', coche: false },
    { apparence: 'compact', coche: true },
    { apparence: 'superpose', coche: false },
    { apparence: 'fenetre', coche: false },
  ])
  for (const a of ['panneau', 'compact', 'superpose', 'fenetre'] as const) {
    assert.equal(optionsMenuApparence(a).filter(o => o.coche).length, 1)
  }
})

test('bascule : les six chemins, et rien pour la même apparence', () => {
  assert.deepEqual(cheminBascule('panneau', 'compact'), { ouvrir: 'popup', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('panneau', 'superpose'), { ouvrir: 'superpose', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('compact', 'panneau'), { ouvrir: 'panneau', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('compact', 'superpose'), { ouvrir: 'superpose', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('superpose', 'panneau'), { ouvrir: 'panneau', fermer: 'superpose' })
  assert.deepEqual(cheminBascule('superpose', 'compact'), { ouvrir: 'popup', fermer: 'superpose' })
  assert.equal(cheminBascule('panneau', 'panneau'), null)
  assert.equal(cheminBascule('superpose', 'superpose'), null)
})

// ── 11/12/2026 : la fenêtre détachée, 4e apparence

test('fenêtre détachée : vers elle et depuis elle, rien vers elle-même', () => {
  assert.deepEqual(cheminBascule('panneau', 'fenetre'), { ouvrir: 'fenetre', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('compact', 'fenetre'), { ouvrir: 'fenetre', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('superpose', 'fenetre'), { ouvrir: 'fenetre', fermer: 'superpose' })
  assert.deepEqual(cheminBascule('fenetre', 'panneau'), { ouvrir: 'panneau', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('fenetre', 'compact'), { ouvrir: 'popup', fermer: 'fenetre' })
  assert.deepEqual(cheminBascule('fenetre', 'superpose'), { ouvrir: 'superpose', fermer: 'fenetre' })
  assert.equal(cheminBascule('fenetre', 'fenetre'), null)
})

test('fenêtre détachée : l\'adresse dit la fenêtre normale d\'origine', () => {
  assert.equal(adressePage('fenetre'), `${PAGE_CARNET}?mode=fenetre`)
  assert.equal(adressePage('fenetre', 7), `${PAGE_CARNET}?mode=fenetre&fenetre=7`)
  assert.deepEqual(lireAdresse('?mode=fenetre&fenetre=7'), { mode: 'fenetre', onglet: null })
  assert.equal(lireFenetreSource('?mode=fenetre&fenetre=7'), 7)
  assert.equal(lireFenetreSource('?mode=fenetre'), null)
  assert.equal(lireFenetreSource('?mode=fenetre&fenetre=abc'), null)
  assert.equal(lireFenetreSource('?mode=fenetre&fenetre=-3'), null)
  // Seulement dans la fenêtre détachée
  assert.equal(lireFenetreSource('?mode=superpose&fenetre=7'), null)
  assert.equal(lireFenetreSource(''), null)
  // L'onglet hôte n'est lu que pour le superposé
  assert.equal(adressePage('superpose', 42), `${PAGE_CARNET}?mode=superpose&onglet=42`)
})

test('fenêtre détachée : la taille et la position gardées sont relues prudemment', () => {
  assert.deepEqual(GEOMETRIE_DEFAUT, { width: 420, height: 760 })
  assert.deepEqual(geometrieValide({ width: 500.4, height: 800, left: 10.6, top: -20 }), { width: 500, height: 800, left: 11, top: -20 })
  // Position incomplète : Chrome place la fenêtre lui-même
  assert.deepEqual(geometrieValide({ width: 500, height: 800, left: 10 }), { width: 500, height: 800 })
  for (const v of [null, undefined, 'x', {}, { width: 100, height: 800 }, { width: 500, height: 100 }, { width: 50000, height: 800 }, { width: NaN, height: 800 }]) {
    assert.equal(geometrieValide(v), null, JSON.stringify(v))
  }
})

test('fenêtre détachée : le service worker l\'ouvre en popup ou ramène celle qui est ouverte', () => {
  const sw = lire('src/background/service-worker.ts')
  const corps = sw.slice(sw.indexOf('async function ouvrirFenetreDetachee'))
  // Déjà ouverte : ramenée au premier plan, avant toute création
  assert.ok(corps.indexOf('chrome.windows.update(fenetreDetachee, { focused: true })') < corps.indexOf('chrome.windows.create('))
  assert.match(corps, /adressePage\('fenetre', source\)/)
  assert.match(corps, /type: 'popup'/)
  assert.match(corps, /geometrieValide\(/)
  assert.match(sw, /chrome\.windows\.onRemoved\.addListener/)
  // L'icône, le raccourci, le clic droit et la bulle passent par ouvrirSelonApparence
  assert.match(sw, /if \(apparence === 'fenetre'\) \{\s*return ouvrirFenetreDetachee\(tab\.windowId\)/)
  // Le menu d'apparence la demande au service worker
  assert.match(sw, /case 'CARNET_APPARENCE_FENETRE':/)
  assert.match(lire('src/lib/bascule-apparence.ts'), /type: 'CARNET_APPARENCE_FENETRE'/)
  // L'icône ne doit ouvrir ni popup ni panneau : action.onClicked reçoit le clic
  assert.match(sw, /openPanelOnActionClick: apparence === 'panneau'/)
})

test('fenêtre détachée : elle vise la fenêtre du navigateur, pas la sienne', () => {
  const cible = lire('src/lib/onglet-cible.ts')
  assert.match(cible, /export function estFenetre\(\)/)
  assert.match(cible, /getLastFocused\(\{ windowTypes: \['normal'\] \}\)/)
  assert.match(cible, /chrome\.windows\.onBoundsChanged\?\.addListener/)
  const app = lire('src/sidepanel/App.tsx')
  assert.match(app, /suivreFenetreNormale\(/)
  assert.match(app, /garderGeometrie\(\)/)
  assert.match(app, /if \(estSuperpose\(\) \|\| estFenetre\(\)\) return await capturerFenetreCible/)
  // Elle prend les demandes du clic droit de toutes les fenêtres
  assert.match(lire('src/lib/use-demandes-panneau.ts'), /fenetre = estFenetre\(\) \? null :/)
})

test('chaque apparence a son libellé dans le menu, les réglages, en français et en anglais', () => {
  const menu = lire('src/components/MenuApparence.tsx')
  const reglages = lire('src/components/ApparenceReglages.tsx')
  const i18n = lire('src/lib/i18n.ts')
  for (const a of APPARENCES) {
    assert.match(menu, new RegExp(`\\b${a}: 'reglages\\.apparence`), a)
    assert.match(reglages, new RegExp(`\\b${a}: \\{ titre: 'reglages\\.apparence`), a)
  }
  assert.equal(i18n.split("'reglages.apparenceFenetre':").length - 1, 2)
  assert.equal(i18n.split("'reglages.apparenceFenetreDesc':").length - 1, 2)
  assert.ok(!/\u2014/.test(i18n.slice(i18n.indexOf("'reglages.apparenceFenetre'"), i18n.indexOf("'reglages.apparenceFenetre'") + 400)))
})

test('bascule : la nouvelle apparence s\'ouvre pendant le geste, avant toute attente', () => {
  const src = lire('src/lib/bascule-apparence.ts')
  const corps = src.slice(src.indexOf('export async function basculerApparence'))
  assert.ok(corps.indexOf('ouvrir(chemin.ouvrir, ctx)') < corps.indexOf('await'), 'ouvrir avant le premier await')
  assert.ok(corps.indexOf('ouvrir(chemin.ouvrir, ctx)') < corps.indexOf('chrome.storage.local.set'), 'ouvrir avant l\'enregistrement')
  // Le choix s'enregistre sous la clé du réglage, qui suit
  assert.match(src, /chrome\.storage\.local\.set\(\{ \[CLE_APPARENCE\]: vers \}\)/)
  assert.match(lire('src/components/ApparenceReglages.tsx'), /chrome\.storage\.onChanged\.addListener\(suivre\)/)
  // Le service worker pose le superposé demandé par le menu
  assert.match(lire('src/background/service-worker.ts'), /case 'CARNET_APPARENCE_SUPERPOSER':/)
})

test('le bouton d\'apparence est dans l\'en-tête, à côté de l\'agrandissement', () => {
  const entete = lire('src/components/Header.tsx')
  assert.match(entete, /<MenuApparence \/>\s*<button\s+onClick=\{onFullscreen\}/)
  const menu = lire('src/components/MenuApparence.tsx')
  assert.match(menu, /data-carnet="menu-apparence"/)
  assert.match(menu, /role="menuitemradio"/)
})

test('superposé : une carte flottante (marges, coins arrondis, ombre), pas une bande bord à bord', () => {
  assert.equal(LARGEUR_SUPERPOSE, 340)
  const page = lire('src/content/carnet-superpose.ts')
  assert.match(page, new RegExp(`const LARGEUR = ${LARGEUR_SUPERPOSE}\\n`))
  assert.match(page, new RegExp(`const MARGE = ${MARGE_SUPERPOSE}\\n`))
  assert.match(page, new RegExp(`const RAYON = ${RAYON_SUPERPOSE}\\n`))
  assert.match(page, /`top: \$\{MARGE\}px`, `right: \$\{MARGE\}px`, `bottom: \$\{MARGE\}px`/)
  assert.match(page, /border-radius: \$\{RAYON\}px/)
  assert.match(page, /box-shadow/)
  assert.ok(!/height: 100vh|'top: 0'|'right: 0'/.test(page))
})

test('superposé : effet vitre (flou posé dans la page hôte, page du Carnet transparente et teintée)', () => {
  const page = lire('src/content/carnet-superpose.ts')
  assert.match(page, new RegExp(`const FLOU = ${FLOU_SUPERPOSE}\\n`))
  assert.match(page, new RegExp(`const SATURATION = ${SATURATION_SUPERPOSE}\\n`))
  assert.match(page, /`backdrop-filter: \$\{VITRE\}`, `-webkit-backdrop-filter: \$\{VITRE\}`/)
  assert.match(page, /'background: transparent'/)
  assert.ok(!/'background: #fff'/.test(page))
  assert.match(page, /allowtransparency/)
  const css = lire('src/sidepanel/index.css')
  assert.match(css, /html\.apparence-superpose,\s*html\.apparence-superpose body \{\s*background: transparent;/)
  assert.match(css, /html\.apparence-superpose \.sidebar-container \{\s*background-color: hsl\(var\(--background\) \/ 0\.85\);/)
  assert.match(css, /html\.apparence-superpose\.dark \.sidebar-container \{\s*background-color: hsl\(var\(--background\) \/ 0\.84\);/)
})

test('#294768 : un nouveau clic sur l\'icône referme le Carnet (panneau suivi par un port, superposé basculé)', () => {
  const sw = lire('src/background/service-worker.ts')
  assert.match(sw, /openPanelOnActionClick: apparence === 'panneau' && panneauxOuverts\.size === 0/)
  assert.match(sw, /panneauxOuverts\.has\(tab\.windowId\)\) \{\s*fermerPanneau\(tab\.windowId\)/)
  assert.match(sw, /typeof sp\?\.close === 'function'/)
  assert.match(sw, /await ouvrirCarnet\(tab, 'basculer'\)/)
  const presence = lire('src/lib/presence-panneau.ts')
  assert.match(presence, /chrome\.tabs\.getCurrent\(\)/)
  assert.match(presence, /window\.close\(\)/)
  assert.match(lire('src/sidepanel/main.tsx'), /if \(modePage\(\) === 'panneau'\) void signalerPanneauOuvert\(\)/)
})
