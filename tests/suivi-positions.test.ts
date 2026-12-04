// Coupe-circuit, étape 2 « Noter » : voir une position s'ouvrir et se fermer en
// comparant deux lectures. Règles pures de lib/coupe-circuit/suivi-positions.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clePosition, comparerPositions, creerSuiviPositions, instrumentDepuisSymbole, issueDepuisResultat,
  noterFermeture, noterOuverture, noterTaille, sensNormalise,
} from '../src/lib/coupe-circuit/suivi-positions.ts'

const RIEN = { ouvertes: [], fermees: [], tailles: [], niveaux: [] }

const eur = (resultat: number | null = 0, taille = 22862) =>
  ({ symbole: 'FX:EURUSD', sens: 'long', taille, resultat, devise: 'USD' })
const nq = { symbole: 'NQ1!', sens: 'short', taille: 1, resultat: -40, devise: 'USD' }

test('une position de plus est une ouverture', () => {
  const m = comparerPositions([], [eur()])
  assert.deepEqual(m.ouvertes.map(p => p.symbole), ['FX:EURUSD'])
  assert.deepEqual(m.fermees, [])
})

test('une position de moins est une fermeture, avec son dernier résultat lu', () => {
  const m = comparerPositions([eur(-12.5)], [])
  assert.deepEqual(m.ouvertes, [])
  assert.equal(m.fermees.length, 1)
  assert.equal(m.fermees[0].resultat, -12.5)
})

test('le résultat latent qui bouge ne déclenche rien', () => {
  assert.deepEqual(comparerPositions([eur(1)], [eur(-3)]), RIEN)
})

test('la taille qui change est vue, sans ouverture ni fermeture', () => {
  // Clôture partielle : c'est toujours la même position, plus petite.
  const m = comparerPositions([eur(1, 1059053)], [eur(-3, 559053)])
  assert.deepEqual(m.ouvertes, [])
  assert.deepEqual(m.fermees, [])
  assert.equal(m.tailles.length, 1)
  assert.equal(m.tailles[0].avant.taille, 1059053)
  assert.equal(m.tailles[0].maintenant.taille, 559053)
})

test('retourner sa position ferme l une et ouvre l autre', () => {
  const m = comparerPositions([eur()], [{ ...eur(), sens: 'short' }])
  assert.equal(m.ouvertes.length, 1)
  assert.equal(m.fermees.length, 1)
  assert.equal(m.ouvertes[0].sens, 'short')
})

test('deux actifs se suivent chacun de leur côté', () => {
  const m = comparerPositions([eur(), nq], [nq])
  assert.deepEqual(m.fermees.map(p => p.symbole), ['FX:EURUSD'])
  assert.deepEqual(m.ouvertes, [])
})

test('long et buy sont le même sens, la casse ne compte pas', () => {
  assert.equal(sensNormalise('Long'), 'achat')
  assert.equal(sensNormalise('buy'), 'achat')
  assert.equal(sensNormalise(' SELL '), 'vente')
  assert.equal(sensNormalise('?'), 'inconnu')
  assert.equal(clePosition({ ...eur(), sens: 'Buy' }), clePosition(eur()))
})

test('première lecture : une position déjà là est découverte', () => {
  const suivi = creerSuiviPositions()
  const m = suivi.observer({ ok: true, positions: [eur()] })
  assert.equal(m.ouvertes.length, 1)
  // La lecture suivante, identique, ne redit rien.
  assert.deepEqual(suivi.observer({ ok: true, positions: [eur(4)] }), RIEN)
})

test('une lecture en panne ne ferme jamais une position', () => {
  const suivi = creerSuiviPositions()
  suivi.observer({ ok: true, positions: [eur()] })
  for (const raison of ['onglet', 'panneau', 'format'] as const) {
    assert.deepEqual(suivi.observer({ ok: false, raison }), RIEN)
  }
  // La lecture revient, la position est toujours là : rien ne s'est passé.
  assert.deepEqual(suivi.observer({ ok: true, positions: [eur(2)] }), RIEN)
  // Elle disparaît pour de bon : c'est une fermeture.
  assert.equal(suivi.observer({ ok: true, positions: [] }).fermees.length, 1)
})

test('oublier remet le suivi à zéro', () => {
  const suivi = creerSuiviPositions()
  suivi.observer({ ok: true, positions: [eur()] })
  suivi.oublier()
  assert.equal(suivi.observer({ ok: true, positions: [eur()] }).ouvertes.length, 1)
})

test('ouverture : une fiche neuve, remplie avec ce qui est lu', () => {
  const r = noterOuverture([], eur(), 1000, 't1')
  assert.equal(r.cree, true)
  assert.equal(r.tradeId, 't1')
  assert.equal(r.trades.length, 1)
  const fiche = r.trades[0]
  assert.equal(fiche.startedAt, 1000)
  assert.equal(fiche.closedAt, undefined)
  assert.equal(fiche.instrument, 'EURUSD')
  assert.deepEqual(fiche.prix, { sens: 'achat', taille: 22862 })
  assert.equal(fiche.positionLue?.symbole, 'FX:EURUSD')
})

test('ouverture : la même position ne crée pas deux fiches', () => {
  const une = noterOuverture([], eur(), 1000, 't1')
  const deux = noterOuverture(une.trades, eur(5), 3000, 't2')
  assert.equal(deux.cree, false)
  assert.equal(deux.tradeId, 't1')
  assert.equal(deux.trades.length, 1)
})

test('ouverture : un trade lancé à la main est complété, sans écraser la saisie', () => {
  const aLaMain = [{ id: 'm1', startedAt: 500, prix: { taille: 2, stop: 1.05 } }]
  const r = noterOuverture(aLaMain, eur(), 1000, 't1')
  assert.equal(r.tradeId, 'm1')
  assert.equal(r.trades.length, 1)
  // La taille et le stop saisis restent ; le sens et l'actif manquants sont posés.
  assert.deepEqual(r.trades[0].prix, { taille: 2, stop: 1.05, sens: 'achat' })
  assert.equal(r.trades[0].instrument, 'EURUSD')
  assert.equal(r.trades[0].startedAt, 500)
})

test('ouverture : deux positions en même temps, deux fiches ouvertes', () => {
  // Retour de Brice au live du 03/12 : EURUSD et l'or ouverts, une seule fiche.
  const une = noterOuverture([], eur(), 1000, 't1')
  const r = noterOuverture(une.trades, nq, 5000, 't2')
  assert.equal(r.tradeId, 't2')
  assert.equal(r.trades.length, 2)
  assert.equal(r.trades[0].closedAt, undefined)
  assert.equal(r.trades[1].closedAt, undefined)
  assert.equal(r.trades[1].instrument, 'NQ1!')
  assert.equal(r.trades[1].prix?.sens, 'vente')
  // Fermer l'une ne touche pas l'autre.
  const f = noterFermeture(r.trades, nq, 8000)
  assert.equal(f.tradeId, 't2')
  assert.equal(f.trades[0].closedAt, undefined)
  assert.equal(f.trades[1].closedAt, 8000)
})

test('ouverture : le prix d entrée lu est posé dans la fiche', () => {
  const r = noterOuverture([], { ...eur(), prixEntree: 1.08169 }, 1000, 't1')
  assert.equal(r.trades[0].prix?.entree, 1.08169)
  // Une entrée déjà saisie à la main reste.
  const aLaMain = [{ id: 'm1', startedAt: 500, prix: { entree: 1.08 } }]
  assert.equal(noterOuverture(aLaMain, { ...eur(), prixEntree: 1.08169 }, 1000, 't1').trades[0].prix?.entree, 1.08)
})

test('clôture partielle : elle s ajoute à la fiche, au dernier prix lu', () => {
  const avant = { ...eur(-392, 1059053), prixEntree: 1.08169, prixActuel: 1.08132 }
  const apres = { ...eur(-246, 559053), prixEntree: 1.08169, prixActuel: 1.08124 }
  const ouverte = noterOuverture([], avant, 1000, 't1')
  const r = noterTaille(ouverte.trades, avant, apres)
  assert.equal(r.tradeId, 't1')
  assert.deepEqual(r.trades[0].prix?.partiels, [{ prix: 1.08124, taille: 500000 }])
  // La taille de départ reste celle de l'ouverture, la fiche reste ouverte.
  assert.equal(r.trades[0].prix?.taille, 1059053)
  assert.equal(r.trades[0].closedAt, undefined)
})

test('clôture partielle sans prix lu : rien n est inventé', () => {
  const ouverte = noterOuverture([], eur(0, 2), 1000, 't1')
  const r = noterTaille(ouverte.trades, eur(0, 2), eur(0, 1))
  assert.equal(r.tradeId, null)
  assert.equal(r.trades, ouverte.trades)
})

test('renfort : la taille et l entrée de la fiche suivent', () => {
  const avant = { ...eur(0, 1), prixEntree: 1.08, prixActuel: 1.081 }
  const apres = { ...eur(0, 3), prixEntree: 1.0806, prixActuel: 1.081 }
  const ouverte = noterOuverture([], avant, 1000, 't1')
  const r = noterTaille(ouverte.trades, avant, apres)
  assert.equal(r.trades[0].prix?.taille, 3)
  assert.equal(r.trades[0].prix?.entree, 1.0806)
  assert.equal(r.trades[0].prix?.partiels, undefined)
})

test('fermeture : le dernier prix lu est posé en sortie', () => {
  const p = { ...eur(-251, 559053), prixEntree: 1.08169, prixActuel: 1.08119 }
  const ouverte = noterOuverture([], p, 1000, 't1')
  const r = noterFermeture(ouverte.trades, p, 9000)
  assert.equal(r.trades[0].prix?.sortie, 1.08119)
  assert.equal(r.trades[0].prix?.entree, 1.08169)
  assert.equal(r.trades[0].outcome, 'perte')
})

test('fermeture : la fiche se clôt avec le dernier résultat lu', () => {
  const ouverte = noterOuverture([], eur(), 1000, 't1')
  const r = noterFermeture(ouverte.trades, eur(-12.5), 9000)
  assert.equal(r.tradeId, 't1')
  assert.equal(r.trades[0].closedAt, 9000)
  assert.equal(r.trades[0].outcome, 'perte')
  assert.equal(r.trades[0].positionLue?.fermeeA, 9000)
  assert.equal(r.trades[0].positionLue?.resultat, -12.5)
  assert.equal(r.trades[0].positionLue?.devise, 'USD')
})

test('fermeture : le résultat choisi par le membre n est pas écrasé', () => {
  const ouverte = noterOuverture([], eur(), 1000, 't1')
  const dejaClose = ouverte.trades.map(t => ({ ...t, closedAt: 4000, outcome: 'gain' as const }))
  const r = noterFermeture(dejaClose, eur(-3), 9000)
  assert.equal(r.trades[0].closedAt, 4000)
  assert.equal(r.trades[0].outcome, 'gain')
  assert.equal(r.trades[0].positionLue?.resultat, -3)
})

test('fermeture : résultat illisible, la fiche se clôt sans gain ni perte', () => {
  const ouverte = noterOuverture([], eur(), 1000, 't1')
  const r = noterFermeture(ouverte.trades, eur(null), 9000)
  assert.equal(r.trades[0].closedAt, 9000)
  assert.equal(r.trades[0].outcome, undefined)
})

test('fermeture : aucune fiche pour cette position, rien ne change', () => {
  const trades = [{ id: 'm1', startedAt: 500 }]
  const r = noterFermeture(trades, eur(), 9000)
  assert.equal(r.tradeId, null)
  assert.equal(r.trades, trades)
  // Une fiche déjà fermée par une position n'est pas refermée une seconde fois.
  const ouverte = noterOuverture([], eur(), 1000, 't1')
  const une = noterFermeture(ouverte.trades, eur(1), 2000)
  assert.equal(noterFermeture(une.trades, eur(2), 3000).tradeId, null)
})

test('le préfixe de la place de cotation est retiré de l actif', () => {
  assert.equal(instrumentDepuisSymbole('FX:EURUSD'), 'EURUSD')
  assert.equal(instrumentDepuisSymbole('CME_MINI:NQ1!'), 'NQ1!')
  assert.equal(instrumentDepuisSymbole(' ES1! '), 'ES1!')
})

test('gain, perte ou neutre d après le dernier résultat lu', () => {
  assert.equal(issueDepuisResultat(12), 'gain')
  assert.equal(issueDepuisResultat(-0.46), 'perte')
  assert.equal(issueDepuisResultat(0), 'be')
  assert.equal(issueDepuisResultat(null), null)
})
