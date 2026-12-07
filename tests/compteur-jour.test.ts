// Coupe-circuit, étape 3 « Compter » : les trades et le résultat du jour.
// Règles pures de lib/coupe-circuit/compteur-jour.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  compterJour, debutDuJour, estActeeCeJour, estTradeDuJour, lireLimite, limitesAtteintes, limitesEnVigueur, notesDuJour,
  partDeLaPerteMax, perteDuJour,
} from '../src/lib/coupe-circuit/compteur-jour.ts'

// Lundi 7 décembre 2026, 15 h 30, heure locale.
const MAINTENANT = new Date(2026, 11, 7, 15, 30).getTime()
const a = (h: number, m = 0) => new Date(2026, 11, 7, h, m).getTime()
const HIER = new Date(2026, 11, 6, 22, 0).getTime()

const clos = (id: string, ouvert: number, ferme: number, resultat: number | null, devise = 'USD') => ({
  id,
  startedAt: ouvert,
  closedAt: ferme,
  outcome: resultat == null ? undefined : resultat > 0 ? 'gain' as const : resultat < 0 ? 'perte' as const : 'be' as const,
  positionLue: { cle: `${id}|achat`, symbole: id, vueA: ouvert, fermeeA: ferme, resultat, devise },
})
const ouvert = (id: string, debut: number) => ({
  id,
  startedAt: debut,
  positionLue: { cle: `${id}|achat`, symbole: id, vueA: debut },
})
const position = (resultat: number | null, devise = 'USD') =>
  ({ symbole: 'FX:EURUSD', sens: 'long', taille: 1000, resultat, devise })

test('le jour commence à minuit, heure locale', () => {
  assert.equal(debutDuJour(MAINTENANT), new Date(2026, 11, 7, 0, 0).getTime())
})

test('une journée sans trade compte zéro partout', () => {
  const c = compterJour([], null, MAINTENANT)
  assert.equal(c.trades, 0)
  assert.equal(c.resultat, 0)
  assert.equal(c.pertesDaffilee, 0)
  assert.equal(c.devise, '')
})

test('un trade d hier ne compte pas aujourd hui', () => {
  const c = compterJour([clos('NQ', HIER, HIER + 60_000, -200)], null, MAINTENANT)
  assert.equal(c.trades, 0)
  assert.equal(c.resultat, 0)
})

test('un ancien trade lu sur une capture n est pas un trade du jour', () => {
  const ancien = { ...clos('EUR', a(9), a(10), 300), origine: 'captures' as const }
  assert.equal(estTradeDuJour(ancien, MAINTENANT), false)
  assert.equal(compterJour([ancien], null, MAINTENANT).trades, 0)
})

test('les trades clos du jour s additionnent', () => {
  const c = compterJour([clos('EUR', a(9), a(10), 120.5), clos('XAU', a(11), a(12), -40.25)], null, MAINTENANT)
  assert.equal(c.trades, 2)
  assert.equal(c.clos, 2)
  assert.equal(c.enCours, 0)
  assert.equal(c.resultatClos, 80.25)
  assert.equal(c.resultat, 80.25)
  assert.equal(c.devise, 'USD')
})

test('la position en cours compte dans le résultat du jour', () => {
  const c = compterJour([clos('EUR', a(9), a(10), 100), ouvert('XAU', a(14))], [position(-262.16)], MAINTENANT)
  assert.equal(c.trades, 2)
  assert.equal(c.clos, 1)
  assert.equal(c.enCours, 1)
  assert.equal(c.resultatClos, 100)
  assert.equal(c.resultatEnCours, -262.16)
  assert.equal(c.resultat, -162.16)
})

test('sans lecture en cours, l en cours vaut zéro et le trade ouvert compte quand même', () => {
  const c = compterJour([ouvert('XAU', a(14))], null, MAINTENANT)
  assert.equal(c.trades, 1)
  assert.equal(c.enCours, 1)
  assert.equal(c.resultatEnCours, 0)
})

test('un latent illisible ne casse pas le total', () => {
  const c = compterJour([ouvert('XAU', a(14))], [position(null), position(50)], MAINTENANT)
  assert.equal(c.resultatEnCours, 50)
})

test('un trade clos sans résultat lu est compté, et signalé', () => {
  const aLaMain = { id: 'main', startedAt: a(9), closedAt: a(10), outcome: 'perte' as const }
  const c = compterJour([aLaMain, clos('EUR', a(11), a(12), 30)], null, MAINTENANT)
  assert.equal(c.trades, 2)
  assert.equal(c.closSansResultat, 1)
  assert.equal(c.resultatClos, 30)
})

test('deux devises : le total est signalé comme mélangé, sans devise', () => {
  const c = compterJour([clos('EUR', a(9), a(10), 100, 'USD')], [position(-20, 'EUR')], MAINTENANT)
  assert.equal(c.devisesMelangees, true)
  assert.equal(c.devise, '')
})

test('les pertes d affilée se comptent depuis la dernière clôture', () => {
  const c = compterJour(
    [clos('A', a(9), a(9, 30), 50), clos('B', a(10), a(10, 30), -20), clos('C', a(11), a(11, 30), -30)],
    null,
    MAINTENANT,
  )
  assert.equal(c.pertesDaffilee, 2)
})

test('un gain remet les pertes d affilée à zéro, quel que soit l ordre de la liste', () => {
  const c = compterJour(
    [clos('C', a(11), a(11, 30), 40), clos('A', a(9), a(9, 30), -50), clos('B', a(10), a(10, 30), -20)],
    null,
    MAINTENANT,
  )
  assert.equal(c.pertesDaffilee, 0)
})

test('une limite se lit comme le membre la tape', () => {
  assert.equal(lireLimite('200'), 200)
  assert.equal(lireLimite('1 500,50'), 1500.5)
  assert.equal(lireLimite('-200'), 200) // une perte max tapée avec son signe
  assert.equal(lireLimite('3', true), 3)
  assert.equal(lireLimite('2,6', true), 3)
})

test('un champ vide, zéro ou illisible : la limite n est pas surveillée', () => {
  assert.equal(lireLimite(''), undefined)
  assert.equal(lireLimite('   '), undefined)
  assert.equal(lireLimite('0'), undefined)
  assert.equal(lireLimite('beaucoup'), undefined)
})

test('les limites en vigueur sont celles du dernier warmup du jour qui en porte', () => {
  const warmups = [
    { id: 'hier', startedAt: HIER, limites: { perteMax: 999 } },
    { id: 'matin', startedAt: a(8), limites: { perteMax: 200, tradesMax: 3 } },
    { id: 'aprem', startedAt: a(14), limites: { perteMax: 100 } },
    { id: 'sans', startedAt: a(15) }, // lancé sans limite : ne retire pas celles d avant
  ]
  assert.deepEqual(limitesEnVigueur(warmups, MAINTENANT), { perteMax: 100 })
})

test('des limites actées tiennent toute la journée, même si un warmup suivant en pose d autres', () => {
  const warmups = [
    { id: 'matin', startedAt: a(8), limites: { perteMax: 200, acteesA: a(8, 5) } },
    { id: 'aprem', startedAt: a(14), limites: { perteMax: 900 } },
    { id: 'aprem2', startedAt: a(15), limites: { perteMax: 1500, acteesA: a(15, 10) } },
  ]
  assert.equal(limitesEnVigueur(warmups, MAINTENANT)?.perteMax, 200)
  assert.equal(estActeeCeJour(warmups[0].limites, MAINTENANT), true)
  assert.equal(estActeeCeJour(warmups[1].limites, MAINTENANT), false)
  assert.equal(estActeeCeJour({ perteMax: 200, acteesA: HIER }, MAINTENANT), false)
})

test('pas de warmup avec limites aujourd hui : rien n est surveillé', () => {
  assert.equal(limitesEnVigueur([{ id: 'hier', startedAt: HIER, limites: { perteMax: 999 } }], MAINTENANT), null)
  assert.equal(limitesEnVigueur([{ id: 'vide', startedAt: a(9), limites: {} }], MAINTENANT), null)
})

test('les notes du jour : touchées aujourd hui, actives aujourd hui, ou avec un trade ouvert', () => {
  const resumes = [
    { id: 'seance', timestamp: a(9) },
    { id: 'cours', timestamp: HIER - 86_400_000, activite: { '2026-12-07': { trades: 1 } } },
    { id: 'ouvert', timestamp: HIER, hasOpenTrade: true },
    { id: 'vieille', timestamp: HIER, activite: { '2026-12-06': { trades: 2 } } },
  ]
  assert.deepEqual(notesDuJour(resumes, MAINTENANT), ['seance', 'cours', 'ouvert'])
})

test('sans limite posée, rien n est atteint', () => {
  const c = compterJour([clos('A', a(9), a(10), -5000)], null, MAINTENANT)
  assert.deepEqual(limitesAtteintes(c, null), [])
  assert.deepEqual(limitesAtteintes(c, {}), [])
})

test('la perte max est atteinte avec la position en cours comptée', () => {
  const c = compterJour([clos('A', a(9), a(10), -120), ouvert('B', a(14))], [position(-90)], MAINTENANT)
  assert.deepEqual(limitesAtteintes(c, { perteMax: 200 }), [{ genre: 'perte', valeur: 210, limite: 200 }])
  assert.deepEqual(limitesAtteintes(c, { perteMax: 250 }), [])
})

test('une journée gagnante n atteint jamais la perte max', () => {
  const c = compterJour([clos('A', a(9), a(10), 500)], null, MAINTENANT)
  assert.equal(perteDuJour(c), 0)
  assert.deepEqual(limitesAtteintes(c, { perteMax: 100 }), [])
})

test('le nombre de trades max est atteint dès le dernier trade permis', () => {
  const c = compterJour([clos('A', a(9), a(10), 10), clos('B', a(11), a(12), 10), ouvert('C', a(14))], null, MAINTENANT)
  assert.deepEqual(limitesAtteintes(c, { tradesMax: 3 }), [{ genre: 'trades', valeur: 3, limite: 3 }])
  assert.deepEqual(limitesAtteintes(c, { tradesMax: 4 }), [])
})

test('plusieurs limites peuvent sauter en même temps', () => {
  const c = compterJour([clos('A', a(9), a(10), -100), clos('B', a(11), a(12), -100)], null, MAINTENANT)
  const genres = limitesAtteintes(c, { perteMax: 150, tradesMax: 2, pertesDaffileeMax: 2 }).map(l => l.genre)
  assert.deepEqual(genres, ['perte', 'trades', 'affilee'])
})

test('la part de la perte max se lit sans montrer le montant', () => {
  const c = compterJour([clos('A', a(9), a(10), -124)], null, MAINTENANT)
  assert.equal(partDeLaPerteMax(c, { perteMax: 200 }), 62)
  assert.equal(partDeLaPerteMax(c, { tradesMax: 3 }), null)
  assert.equal(partDeLaPerteMax(c, null), null)
})

test('les centimes ne dérivent pas', () => {
  const c = compterJour([clos('A', a(9), a(10), 0.1), clos('B', a(11), a(12), 0.2)], null, MAINTENANT)
  assert.equal(c.resultat, 0.3)
})
