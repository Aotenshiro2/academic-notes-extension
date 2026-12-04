import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  LISTE_UT_DEFAUT, analyserListeUT, analyserUT, cadresDisposition, etiquettesDisposition, executerSequenceC,
  legendeDisposition, lireListeUT, lireModeUT, resumeSequenceC, sauteesSequenceC, texteListeUT, valeurTradingView,
  type OutilsSequenceC,
} from '../src/lib/captures-ut-modes.ts'

test('mode par défaut : C (choix de Brice) ; une valeur inconnue revient à C', () => {
  assert.equal(lireModeUT(undefined), 'C')
  assert.equal(lireModeUT('Z'), 'C')
  assert.equal(lireModeUT('A'), 'A')
  assert.equal(lireModeUT('B'), 'B')
})

test('liste par défaut : D1, H4, H1, M15', () => {
  assert.deepEqual(LISTE_UT_DEFAUT, ['D', '4h', '1h', '15m'])
  assert.equal(texteListeUT(lireListeUT(undefined)), 'D1, H4, H1, M15')
  assert.deepEqual(lireListeUT([]), LISTE_UT_DEFAUT)
  assert.deepEqual(lireListeUT(['n importe quoi', 3]), LISTE_UT_DEFAUT)
  assert.deepEqual(lireListeUT(['1h', '1h', '5m']), ['1h', '5m'])
})

test('une UT écrite par le membre : noms des traders et formes de TradingView', () => {
  assert.equal(analyserUT('H4'), '4h')
  assert.equal(analyserUT('h1'), '1h')
  assert.equal(analyserUT('M15'), '15m')
  assert.equal(analyserUT('M60'), '1h')
  assert.equal(analyserUT('D1'), 'D')
  assert.equal(analyserUT('W1'), 'W')
  assert.equal(analyserUT('MN1'), 'M')
  assert.equal(analyserUT('S30'), '30s')
  assert.equal(analyserUT('240'), '4h')
  assert.equal(analyserUT('15'), '15m')
  assert.equal(analyserUT('1D'), 'D')
  assert.equal(analyserUT('1W'), 'W')
  assert.equal(analyserUT('1M'), 'M', '1M chez TradingView : un mois')
  assert.equal(analyserUT('15m'), '15m')
  assert.equal(analyserUT('H0'), null)
  assert.equal(analyserUT('bonjour'), null)
  assert.equal(analyserUT(''), null)
})

test('la liste tapée : ordre gardé, doublons retirés, inconnues dites', () => {
  assert.deepEqual(analyserListeUT('1D, H4, H1, M15'), { liste: ['D', '4h', '1h', '15m'], refusees: [] })
  assert.deepEqual(analyserListeUT('240 ; 60 ; H4 ; xx'), { liste: ['4h', '1h'], refusees: ['xx'] })
  assert.equal(analyserListeUT('M1 M2 M3 M5 M10 M15 M30 H1 H4 D1').liste.length, 8)
})

test('valeur du menu de TradingView pour chaque UT (240 -> H4, 1D...)', () => {
  assert.equal(valeurTradingView('4h'), '240')
  assert.equal(valeurTradingView('1h'), '60')
  assert.equal(valeurTradingView('15m'), '15')
  assert.equal(valeurTradingView('D'), '1D')
  assert.equal(valeurTradingView('2D'), '2D')
  assert.equal(valeurTradingView('W'), '1W')
  assert.equal(valeurTradingView('M'), '1M')
  assert.equal(valeurTradingView('3M'), '3M')
  assert.equal(valeurTradingView('30s'), '30S')
  assert.equal(valeurTradingView('x'), null)
  // L'aller-retour : la valeur du menu se relit comme l'UT de départ
  for (const n of ['1m', '5m', '15m', '1h', '4h', 'D', 'W', 'M']) assert.equal(analyserUT(valeurTradingView(n)), n)
})

/** Un faux graphique : l'UT affichée, le journal des gestes, des UT qui refusent de s'afficher ou de se capturer. */
function fauxGraphique(depart: string, o: { refuse?: string[]; rateCapture?: string[]; arretApres?: number; retourRate?: boolean } = {}) {
  const journal: string[] = []
  let affichee = depart
  let captures = 0
  const outils: OutilsSequenceC = {
    changer: async n => {
      journal.push(`changer ${n}`)
      if (o.refuse?.includes(n)) return false
      if (o.retourRate && n === depart) return false
      affichee = n
      return true
    },
    capturer: async n => {
      journal.push(`capturer ${n} (affichée ${affichee})`)
      captures++
      return !o.rateCapture?.includes(n)
    },
    arretee: () => o.arretApres !== undefined && captures >= o.arretApres,
  }
  return { outils, journal, affichee: () => affichee }
}

test('séquence C : chaque UT dans l\'ordre, puis retour à l\'UT de départ', async () => {
  const g = fauxGraphique('5m')
  const r = await executerSequenceC(['D', '4h', '1h', '15m'], '5m', g.outils)
  assert.deepEqual(r.prises, ['D', '4h', '1h', '15m'])
  assert.deepEqual(r.sautees, [])
  assert.equal(r.retour, 'fait')
  assert.equal(g.affichee(), '5m')
  assert.deepEqual(g.journal, [
    'changer D', 'capturer D (affichée D)', 'changer 4h', 'capturer 4h (affichée 4h)',
    'changer 1h', 'capturer 1h (affichée 1h)', 'changer 15m', 'capturer 15m (affichée 15m)', 'changer 5m',
  ])
  assert.equal(resumeSequenceC(r), 'D1, H4, H1, M15')
})

test('séquence C : l\'UT de départ dans la liste se capture sans changement ; finir dessus évite le retour', async () => {
  const g = fauxGraphique('1h')
  const r = await executerSequenceC(['1h', '15m'], '1h', g.outils)
  assert.deepEqual(g.journal, ['capturer 1h (affichée 1h)', 'changer 15m', 'capturer 15m (affichée 15m)', 'changer 1h'])
  assert.equal(r.retour, 'fait')
  const g2 = fauxGraphique('15m')
  const r2 = await executerSequenceC(['4h', '15m'], '15m', g2.outils)
  assert.deepEqual(g2.journal, ['changer 4h', 'capturer 4h (affichée 4h)', 'changer 15m', 'capturer 15m (affichée 15m)'])
  assert.equal(r2.retour, 'fait', 'le graphique a quitté le départ puis y est revenu par la liste')
  const g3 = fauxGraphique('4h')
  const r3 = await executerSequenceC(['4h'], '4h', g3.outils)
  assert.equal(r3.retour, 'inutile')
  assert.deepEqual(g3.journal, ['capturer 4h (affichée 4h)'])
})

test('séquence C : une UT que le graphique ne prend pas est sautée, dite, et le retour se fait quand même', async () => {
  const g = fauxGraphique('5m', { refuse: ['1h'] })
  const r = await executerSequenceC(['4h', '1h', '15m'], '5m', g.outils)
  assert.deepEqual(r.prises, ['4h', '15m'])
  assert.deepEqual(r.sautees, [{ norme: '1h', raison: 'changement' }])
  assert.equal(sauteesSequenceC(r), 'H1')
  assert.equal(r.retour, 'fait')
  assert.equal(g.affichee(), '5m')
})

test('séquence C : une capture ratée est sautée sans arrêter la suite', async () => {
  const g = fauxGraphique('5m', { rateCapture: ['4h'] })
  const r = await executerSequenceC(['4h', '1h'], '5m', g.outils)
  assert.deepEqual(r.prises, ['1h'])
  assert.deepEqual(r.sautees, [{ norme: '4h', raison: 'capture' }])
  assert.equal(r.retour, 'fait')
})

test('séquence C : après un changement raté sur la dernière UT, le retour est tenté (on ne sait plus ce qui est affiché)', async () => {
  const g = fauxGraphique('1h', { refuse: ['15m'] })
  const r = await executerSequenceC(['15m'], '1h', g.outils)
  assert.deepEqual(g.journal, ['changer 15m', 'changer 1h'])
  assert.equal(r.retour, 'fait')
})

test('séquence C : « Arrêter » coupe la suite et ramène l\'UT de départ', async () => {
  const g = fauxGraphique('5m', { arretApres: 2 })
  const r = await executerSequenceC(['D', '4h', '1h', '15m'], '5m', g.outils)
  assert.equal(r.arretee, true)
  assert.deepEqual(r.prises, ['D', '4h'])
  assert.equal(r.retour, 'fait')
  assert.equal(g.affichee(), '5m')
  assert.equal(g.journal.at(-1), 'changer 5m')
})

test('séquence C : un retour raté est dit (le membre remet son UT lui-même)', async () => {
  const g = fauxGraphique('5m', { retourRate: true })
  const r = await executerSequenceC(['4h'], '5m', g.outils)
  assert.equal(r.retour, 'echec')
})

test('séquence C : une exception pendant un changement ne casse ni la suite ni le retour', async () => {
  const journal: string[] = []
  const r = await executerSequenceC(['4h', '1h'], '5m', {
    changer: async n => { journal.push(n); if (n === '4h') throw new Error('page rechargée'); return true },
    capturer: async () => true,
    arretee: () => false,
  })
  assert.deepEqual(r.prises, ['1h'])
  assert.deepEqual(journal, ['4h', '1h', '5m'])
  assert.equal(r.retour, 'fait')
})

test('séquence C depuis le lancement d\'un trade : l\'UT déjà capturée n\'est pas reprise', async () => {
  const g = fauxGraphique('4h')
  const r = await executerSequenceC(['D', '4h', '1h'], '4h', g.outils, '4h')
  assert.equal(r.lancement, '4h')
  assert.deepEqual(r.prises, ['D', '1h'])
  assert.equal(resumeSequenceC(r), 'H4 (lancement), D1, H1')
  assert.equal(g.affichee(), '4h')
})

test('mode B : cadres dans l\'ordre de lecture, étiquetés par leur UT', () => {
  const cadres = cadresDisposition([
    { x: 700, y: 400, largeur: 690, hauteur: 390, intervalle: '15' },
    { x: 10, y: 52, largeur: 690, hauteur: 340, intervalle: '1D' },
    { x: 700, y: 50, largeur: 690, hauteur: 340, intervalle: '4h' },
    { x: 10, y: 401, largeur: 690, hauteur: 390, intervalle: '60' },
    { x: 0, y: 0, largeur: 0, hauteur: 0, intervalle: '5' },
  ])
  assert.deepEqual(cadres.map(c => c.nom), ['D1', 'H4', 'H1', 'M15'])
  assert.equal(legendeDisposition('UT', cadres, 'NQ1!', '09:40'), 'UT D1 | H4 | H1 | M15, NQ1!, 09:40')
  const e = etiquettesDisposition(cadres, 1400, 2800)
  assert.deepEqual(e[0], { x: 32, y: 116, texte: 'D1' })
  assert.equal(cadresDisposition([{ x: 0, y: 0, largeur: 10, hauteur: 10, intervalle: null }])[0].nom, '?')
})

test('le content script reste sans minuterie périodique ni import, et le mode C ne change que l\'intervalle', () => {
  const page = readFileSync(new URL('../src/content/changer-ut-page.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /\bsetInterval\s*\(/)
  assert.doesNotMatch(page, /^import\s(?!type)/m)
  // Le seul geste : le menu d'intervalle (ou un favori d'intervalle) de la barre du haut.
  assert.match(page, /#header-toolbar-intervals/)
  assert.doesNotMatch(page, /symbol-search|KeyboardEvent|dispatchEvent/)
})
