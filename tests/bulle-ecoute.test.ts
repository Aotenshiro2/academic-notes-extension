// La bulle propose « Écouter » au démarrage d'une vidéo (1.13.6, #294642).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  DUREE_MIN_S, reglagesEcouteDefaut, lireReglagesEcoute, retirerSiteEcoute, remettreSiteEcoute,
  dureeSuffisante, surUnePlateforme, cleVideo, videoDejaProposee, marquerVideo, decisionEcoute,
} from '../src/lib/bulle-ecoute.ts'
import { demandeValide } from '../src/lib/demandes-panneau.ts'
import { dureeAssezLongue, videoAProposer } from '../src/content/bulle-carnet-ui.ts'

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8')

test('par défaut : allumée, aucun site retiré ; relue prudemment', () => {
  assert.deepEqual(reglagesEcouteDefaut(), { actif: true, retires: [] })
  assert.deepEqual(lireReglagesEcoute(undefined), reglagesEcouteDefaut())
  assert.deepEqual(lireReglagesEcoute('n importe quoi'), reglagesEcouteDefaut())
  assert.deepEqual(lireReglagesEcoute({ actif: false }), { actif: false, retires: [] })
  assert.deepEqual(
    lireReglagesEcoute({ retires: ['WWW.Exemple.com', 'exemple.com', 42, 'pas un hôte !'] }),
    { actif: true, retires: ['exemple.com'] },
  )
})

test('« Ne plus proposer ici » retire le site, les réglages le remettent', () => {
  const r = retirerSiteEcoute(reglagesEcouteDefaut(), 'www.cours-trading.fr')
  assert.deepEqual(r.retires, ['cours-trading.fr'])
  assert.equal(retirerSiteEcoute(r, 'cours-trading.fr'), r, 'déjà retiré : rien ne change')
  assert.equal(retirerSiteEcoute(r, 'videos.cours-trading.fr'), r, 'un sous-domaine est déjà couvert')
  assert.deepEqual(remettreSiteEcoute(r, 'cours-trading.fr').retires, [])
})

test('durée : une minute au moins, un direct passe, une durée inconnue non', () => {
  assert.equal(DUREE_MIN_S, 60)
  for (const [d, attendu] of [[10, false], [59.9, false], [60, true], [3600, true], [Infinity, true], [NaN, false], [undefined, false], ['120', false]] as const) {
    assert.equal(dureeSuffisante(d), attendu, String(d))
    assert.equal(dureeAssezLongue(d), attendu, `copie du content script : ${String(d)}`)
  }
})

test('content script : la vidéo qui joue, longue, audible, hors pub YouTube', () => {
  const base = { paused: false, ended: false, duration: 600, muted: false, volume: 1, pub: false }
  assert.equal(videoAProposer(base), true)
  assert.equal(videoAProposer({ ...base, duration: 10 }), false, 'trop courte')
  assert.equal(videoAProposer({ ...base, muted: true }), false, 'muette (gif vidéo)')
  assert.equal(videoAProposer({ ...base, volume: 0 }), false, 'volume à zéro')
  assert.equal(videoAProposer({ ...base, pub: true }), false, 'publicité YouTube')
  assert.equal(videoAProposer({ ...base, paused: true }), false)
  assert.equal(videoAProposer({ ...base, ended: true }), false)
})

test('jamais sur une plateforme de trading : liste de départ et liste du membre', () => {
  assert.equal(surUnePlateforme('fr.tradingview.com', []), true, 'liste de départ, même retirée de la bulle')
  assert.equal(surUnePlateforme('topstepx.com', []), true)
  assert.equal(surUnePlateforme('app.ma-plateforme.com', ['ma-plateforme.com']), true)
  assert.equal(surUnePlateforme('www.youtube.com', ['ma-plateforme.com']), false)
})

test('une fois par vidéo : videoId sur YouTube, sinon l adresse', () => {
  assert.equal(cleVideo('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&list=PL1'), 'yt:dQw4w9WgXcQ')
  assert.equal(cleVideo('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), 'yt:dQw4w9WgXcQ')
  assert.equal(cleVideo('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'yt:dQw4w9WgXcQ')
  assert.equal(cleVideo('https://www.youtube.com/live/dQw4w9WgXcQ'), 'yt:dQw4w9WgXcQ')
  assert.equal(cleVideo('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'yt:dQw4w9WgXcQ')
  // Ailleurs : l'adresse, sans ancre ni suivi
  assert.equal(cleVideo('https://www.academie.fr/cours/12?lecon=3#video'), 'academie.fr/cours/12?lecon=3')
  assert.equal(cleVideo('https://academie.fr/cours/12?utm_source=mail&lecon=3'), 'academie.fr/cours/12?lecon=3')
  assert.equal(cleVideo('https://www.youtube.com/'), 'youtube.com/', 'accueil YouTube : pas de videoId, l adresse')
  assert.equal(cleVideo('file:///C:/video.mp4'), null)
  assert.equal(cleVideo('pas une adresse'), null)
})

test('vidéos vues : marquées, gardées les plus récentes', () => {
  assert.equal(videoDejaProposee(undefined, 'yt:a'), false)
  const vues = marquerVideo(['yt:a', 'yt:b'], 'yt:a')
  assert.deepEqual(vues, ['yt:b', 'yt:a'])
  assert.equal(videoDejaProposee(vues, 'yt:a'), true)
  assert.deepEqual(marquerVideo(['1', '2', '3'], '4', 3), ['2', '3', '4'])
})

test('la décision du service worker', () => {
  const base = {
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', duree: 900,
    reglages: reglagesEcouteDefaut(), sitesBulle: ['tradingview.com'], vues: [] as unknown,
  }
  assert.equal(decisionEcoute(base), 'yt:dQw4w9WgXcQ')
  assert.equal(decisionEcoute({ ...base, duree: 10 }), null, 'vidéo de 10 s')
  assert.equal(decisionEcoute({ ...base, vues: ['yt:dQw4w9WgXcQ'] }), null, 'deuxième démarrage')
  assert.equal(decisionEcoute({ ...base, reglages: { actif: false, retires: [] } }), null, 'réglage coupé')
  assert.equal(decisionEcoute({ ...base, reglages: { actif: true, retires: ['youtube.com'] } }), null, 'site retiré')
  assert.equal(decisionEcoute({ ...base, url: 'https://fr.tradingview.com/chart/' }), null, 'plateforme')
  assert.equal(decisionEcoute({ ...base, url: 'chrome://newtab/' }), null)
})

test('la demande « ecoute » passe par le panneau comme celles du clic droit', () => {
  const at = 1_000_000
  assert.deepEqual(demandeValide({ type: 'ecoute', tabId: 4, windowId: 2, at }, at + 10, 2), { type: 'ecoute', tabId: 4, windowId: 2, at })
  assert.equal(demandeValide({ type: 'ecoute', tabId: 4, windowId: 2, at }, at + 10, 3), null, 'autre fenêtre')
})

test('câblage : service worker, content script, panneau, réglages, guide', () => {
  const sw = lire('src/background/service-worker.ts')
  // L'ouverture part avant toute attente, pendant le geste
  const ouvrir = sw.slice(sw.indexOf("case 'BULLE_ECOUTE_OUVRIR'"), sw.indexOf("case 'BULLE_ECOUTE_DEMANDE'"))
  // ouvrirCarnet : la fenêtre détachée si elle est ouverte, sinon le panneau
  assert.ok(ouvrir.indexOf('ouvrirCarnet(') > 0 && ouvrir.indexOf('ouvrirCarnet(') < ouvrir.indexOf('await'), 'ouvrirCarnet avant le premier await')
  assert.doesNotMatch(ouvrir, /openSidePanel\(/, 'pas de panneau latéral en plus de la fenêtre détachée')
  assert.match(ouvrir, /confierAuPanneau\(\{ type: 'ecoute'/)
  const ui = lire('src/content/bulle-carnet-ui.ts')
  assert.doesNotMatch(ui, /^import (?!type )/m, 'content script : seulement des import type')
  assert.match(ui, /'BULLE_ECOUTE_DEMANDE'/)
  assert.match(lire('src/content/content-script.ts'), /surveillerLesVideos\(\)/)
  assert.match(lire('src/sidepanel/App.tsx'), /demande\.type === 'ecoute'[\s\S]{0,200}ecoute\.demander\(demande\.tabId\)/)
  assert.match(lire('src/components/BulleReglages.tsx'), /CLE_BULLE_ECOUTE/)
  assert.match(lire('src/guide/GuideApp.tsx'), /version: '1\.13\.6'/)
})

test('YouTube : la vidéo se lit sur l adresse actuelle de l onglet, pas celle du chargement', () => {
  const sw = lire('src/background/service-worker.ts')
  const decision = sw.slice(sw.indexOf('async function decisionBulleEcoute('), sw.indexOf('async function retirerSiteBulleEcoute('))
  // Après une navigation interne (pushState), sender.url garde la vidéo d'avant
  assert.match(decision, /url: tab\.url \|\| sender\.url/)
  // Deux vidéos d'une même page YouTube donnent deux clés
  assert.notEqual(cleVideo('https://www.youtube.com/watch?v=aaaaaaaaaaa'), cleVideo('https://www.youtube.com/watch?v=F_GUEIn3ONc'))
})

test('YouTube : une bulle « Écouter » restée ouverte est retirée quand la vidéo change', () => {
  const ui = lire('src/content/bulle-carnet-ui.ts')
  const examiner = ui.slice(ui.indexOf('const examiner'), ui.indexOf("'BULLE_ECOUTE_DEMANDE'"))
  // Le retrait passe avant le filtre des pubs : une pub de la nouvelle vidéo suffit
  assert.ok(examiner.indexOf('perimee.remove()') > 0 && examiner.indexOf('perimee.remove()') < examiner.indexOf('const pub'))
  assert.match(ui, /setAttribute\('data-carnet-ecoute', adresse\)/)
})
