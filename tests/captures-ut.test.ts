import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  DUREE_CAPTURES_UT_MS, STABILITE_UT_MS, nouvelleSession, sessionOuverte, arreterSession, cleUT, changementUT,
  noterLecture, deciderUT, reserverUT, confirmerUT, libererUT, nomUT, resumeUT, legendeUT, marquerPriseAuLancement,
  type LectureUT, type SessionUT,
} from '../src/lib/captures-ut.ts'

const H4: LectureUT = { symbole: 'NQ1!', uniteTemps: '4h' }
const H1: LectureUT = { symbole: 'NQ1!', uniteTemps: '1h' }
const M15: LectureUT = { symbole: 'NQ1!', uniteTemps: '15m' }

/** Lit une UT, attend qu'elle soit stable, et la capture si la règle le dit. */
function afficher(s: SessionUT, l: LectureUT, t: number): { s: SessionUT; capturee: boolean } {
  s = noterLecture(s, l, t)
  const quand = t + STABILITE_UT_MS
  if (deciderUT(s, l, quand) !== 'capturer') return { s, capturee: false }
  s = reserverUT(s, cleUT(l)!)
  return { s: confirmerUT(s, l), capturee: true }
}

test('la fenêtre dure 2 minutes en production', () => {
  assert.equal(DUREE_CAPTURES_UT_MS, 120_000)
  const s = nouvelleSession(1000)
  assert.equal(s.fin, 121_000)
  assert.equal(sessionOuverte(s, 120_999), true)
  assert.equal(sessionOuverte(s, 121_000), false)
  assert.equal(sessionOuverte(null, 0), false)
})

test('changement d\'UT : une autre unité ou un autre symbole est un changement, la même lecture non', () => {
  let s = nouvelleSession(0)
  assert.equal(changementUT(s, H4), true)
  s = noterLecture(s, H4, 10)
  assert.equal(changementUT(s, H4), false)
  assert.equal(changementUT(s, H1), true)
  assert.equal(changementUT(s, { symbole: 'ES1!', uniteTemps: '4h' }), true)
  // La même UT relue garde son instant d'arrivée (la stabilité ne repart pas).
  assert.equal(noterLecture(s, H4, 500).derniere?.depuis, 10)
  // Unité illisible : un changement vers « rien ».
  assert.equal(noterLecture(s, { symbole: 'NQ1!', uniteTemps: null }, 20).derniere, null)
})

test('une UT se capture une fois stable, pas pendant que le graphique se redessine', () => {
  let s = noterLecture(nouvelleSession(0), H4, 100)
  assert.equal(deciderUT(s, H4, 100 + STABILITE_UT_MS - 1), 'attendre')
  assert.equal(deciderUT(s, H4, 100 + STABILITE_UT_MS), 'capturer')
  // Passée trop vite : H1 n'est plus affichée quand le délai tombe.
  s = noterLecture(s, H1, 200)
  assert.equal(deciderUT(s, H4, 200 + STABILITE_UT_MS), 'attendre')
})

test('une seule capture par UT : revenir sur H4 ne la reprend pas', () => {
  let s = nouvelleSession(0)
  const prises: boolean[] = []
  for (const [l, t] of [[H4, 1000], [H1, 5000], [M15, 9000], [H4, 13000], [H1, 17000]] as const) {
    const r = afficher(s, l, t)
    s = r.s
    prises.push(r.capturee)
  }
  assert.deepEqual(prises, [true, true, true, false, false])
  assert.deepEqual(s.prises.map(p => p.nom), ['H4', 'H1', 'M15'])
  assert.equal(resumeUT(s), 'H4, H1, M15')
})

test('une capture en cours n\'est pas relancée ; échouée, l\'UT redevient libre', () => {
  let s = noterLecture(nouvelleSession(0), H4, 0)
  s = reserverUT(s, cleUT(H4)!)
  assert.equal(deciderUT(s, H4, 5000), 'deja-prise')
  s = libererUT(s, cleUT(H4)!)
  assert.equal(deciderUT(s, H4, 5000), 'capturer')
})

test('le même intervalle sur un autre symbole est une autre UT', () => {
  let s = afficher(nouvelleSession(0), H4, 0).s
  const r = afficher(s, { symbole: 'ES1!', uniteTemps: '4h' }, 2000)
  assert.equal(r.capturee, true)
  assert.equal(r.s.prises.length, 2)
})

test('après 2 minutes ou après « Arrêter », plus rien n\'est capturé', () => {
  let s = afficher(nouvelleSession(0), H4, 0).s
  assert.equal(afficher(s, H1, DUREE_CAPTURES_UT_MS).capturee, false)
  assert.equal(deciderUT(noterLecture(s, H1, 0), H1, DUREE_CAPTURES_UT_MS), 'fermee')
  s = arreterSession(s)
  assert.equal(afficher(s, M15, 10_000).capturee, false)
  assert.equal(sessionOuverte(s, 10_000), false)
})

test('unité illisible : rien n\'est capturé', () => {
  const s = noterLecture(nouvelleSession(0), { symbole: 'NQ1!', uniteTemps: null }, 0)
  assert.equal(deciderUT(s, { symbole: 'NQ1!', uniteTemps: null }, 5000), 'illisible')
  assert.equal(cleUT(null), null)
})

test('nom des UT : H4, M15, D1, W1, MN1', () => {
  assert.equal(nomUT('4h'), 'H4')
  assert.equal(nomUT('1h'), 'H1')
  assert.equal(nomUT('15m'), 'M15')
  assert.equal(nomUT('1m'), 'M1')
  assert.equal(nomUT('30s'), 'S30')
  assert.equal(nomUT('D'), 'D1')
  assert.equal(nomUT('2D'), 'D2')
  assert.equal(nomUT('W'), 'W1')
  assert.equal(nomUT('M'), 'MN1')
  assert.equal(nomUT('3M'), 'MN3')
  assert.equal(nomUT('x'), null)
  assert.equal(nomUT(null), null)
})

test('légende : « UT H4, NQ1!, 09:40 »', () => {
  assert.equal(legendeUT('UT', 'H4', 'NQ1!', '09:40'), 'UT H4, NQ1!, 09:40')
  assert.equal(legendeUT('TF', 'M15', 'EURUSD', '14:05'), 'TF M15, EURUSD, 14:05')
})

test('le suivi de l\'UT ne touche jamais au graphique ni ne lance de minuterie périodique', () => {
  for (const chemin of ['src/lib/captures-ut.ts', 'src/lib/captures-ut-chrome.ts', 'src/lib/use-captures-ut.ts', 'src/components/CapturesUT.tsx']) {
    const source = readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /\bsetInterval\s*\(/, `${chemin} relance une minuterie`)
    assert.doesNotMatch(source, /\.click\s*\(|dispatchEvent\s*\(|executeScript/, `${chemin} agit sur la page`)
  }
})

test('depuis la proposition au lancement : l UT du lancement compte comme prise, pas de seconde capture', () => {
  let s = marquerPriseAuLancement(nouvelleSession(0), H4)
  assert.equal(deciderUT(noterLecture(s, H4, 0), H4, 5000), 'deja-prise')
  const prises: boolean[] = []
  for (const [l, t] of [[H4, 1000], [H1, 5000], [M15, 9000]] as const) {
    const r = afficher(s, l, t)
    s = r.s
    prises.push(r.capturee)
  }
  assert.deepEqual(prises, [false, true, true])
  assert.equal(resumeUT(s), 'H4 (lancement), H1, M15')
  assert.equal(resumeUT(s, 'start'), 'H4 (start), H1, M15')
  // Sans UT lisible au lancement : rien n est marque.
  assert.equal(marquerPriseAuLancement(nouvelleSession(0), { symbole: 'NQ1!', uniteTemps: null }).prises.length, 0)
  // Le bouton du menu ne marque rien : l UT de depart se capture.
  assert.equal(afficher(nouvelleSession(0), H4, 0).capturee, true)
})
