// Une capture à chaque action sur la position (04/12/2026) : stop et TP lus,
// comparés, l'anti-rafale, les légendes, la note du jour, la lecture des ordres.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comparerPositions } from '../src/lib/coupe-circuit/suivi-positions.ts'
import {
  actionTaille, autoDeLAction, creerAntiRafale, legendeActionPosition, nombreLisible, texteAction,
} from '../src/lib/coupe-circuit/actions-position.ts'
import { noteDeSeanceDuJour, titreSeance } from '../src/lib/trade-note.ts'
import { lirePositionsInternesTradingView } from '../src/lib/coupe-circuit/tradingview-interne.ts'

const nq = (niveaux: { stop?: number; tp?: number } = {}, taille = 1, lus = true) =>
  ({ symbole: 'CME_MINI:NQ1!', sens: 'long', taille, resultat: 10, devise: 'USD', ...niveaux, ...(lus ? { niveauxLus: true } : {}) })

// ---- comparaison ----

test('stop déplacé : ancienne et nouvelle valeur', () => {
  const m = comparerPositions([nq({ stop: 27150 })], [nq({ stop: 27180 })])
  assert.equal(m.niveaux.length, 1)
  assert.equal(m.niveaux[0].genre, 'stop')
  assert.equal(m.niveaux[0].avant, 27150)
  assert.equal(m.niveaux[0].apres, 27180)
  assert.equal(m.niveaux[0].cle, 'CME_MINI:NQ1!|achat')
})

test('TP posé puis retiré', () => {
  const pose = comparerPositions([nq()], [nq({ tp: 27400 })])
  assert.deepEqual(pose.niveaux.map(c => [c.genre, c.avant, c.apres]), [['tp', undefined, 27400]])
  const retire = comparerPositions([nq({ tp: 27400 })], [nq()])
  assert.deepEqual(retire.niveaux.map(c => [c.genre, c.avant, c.apres]), [['tp', 27400, undefined]])
})

test('stop et TP inchangés : rien', () => {
  assert.deepEqual(comparerPositions([nq({ stop: 1, tp: 2 })], [nq({ stop: 1, tp: 2 })]).niveaux, [])
})

test('ordres non lus d un côté (repli sur le tableau) : aucune comparaison', () => {
  assert.deepEqual(comparerPositions([nq({ stop: 27150 })], [nq({}, 1, false)]).niveaux, [])
  assert.deepEqual(comparerPositions([nq({}, 1, false)], [nq({ stop: 27150 })]).niveaux, [])
})

test('une ouverture ne compte pas comme un stop posé', () => {
  assert.deepEqual(comparerPositions([], [nq({ stop: 27150 })]).niveaux, [])
})

// ---- anti-rafale ----

const chg = (avant: number | undefined, apres: number | undefined, genre: 'stop' | 'tp' = 'stop') =>
  ({ cle: 'NQ|achat', genre, avant, apres, position: nq({ stop: apres }) })

test('rafale de 3 valeurs en 1 s : une seule action, de la valeur de départ à la finale', () => {
  const r = creerAntiRafale(1500)
  r.signaler(chg(27150, 27160), 0)
  r.signaler(chg(27160, 27170), 400)
  r.signaler(chg(27170, 27180), 900)
  assert.deepEqual(r.mures(2000), []) // 1,1 s seulement depuis la dernière valeur
  const prets = r.mures(2400)
  assert.equal(prets.length, 1)
  assert.equal(prets[0].avant, 27150)
  assert.equal(prets[0].apres, 27180)
  assert.deepEqual(r.mures(9000), []) // une seule fois
})

test('aller-retour : la valeur revient à son départ, rien à capturer', () => {
  const r = creerAntiRafale(1500)
  r.signaler(chg(27150, 27180), 0)
  r.signaler(chg(27180, 27150), 500)
  assert.deepEqual(r.mures(5000), [])
  assert.equal(r.enAttente, 0)
})

test('stop et TP se suivent séparément', () => {
  const r = creerAntiRafale(1500)
  r.signaler(chg(27150, 27180, 'stop'), 0)
  r.signaler(chg(undefined, 27400, 'tp'), 1000)
  assert.deepEqual(r.mures(1600).map(c => c.genre), ['stop'])
  assert.deepEqual(r.mures(2600).map(c => c.genre), ['tp'])
})

test('fermeture : ce qui attendait pour la position sort tout de suite', () => {
  const r = creerAntiRafale(1500)
  r.signaler(chg(27150, 27180), 0)
  r.signaler({ ...chg(1, 2), cle: 'ES|vente' }, 0)
  assert.deepEqual(r.vider('NQ|achat').map(c => c.apres), [27180])
  assert.equal(r.enAttente, 1)
})

// ---- légendes ----

test('légendes en français', () => {
  assert.equal(legendeActionPosition({ genre: 'stop', avant: 27150, apres: 27180 }, '15:32'), 'Stop déplacé : 27 150 → 27 180, 15:32')
  assert.equal(texteAction({ genre: 'tp', apres: 27400 }), 'TP posé : 27 400')
  assert.equal(texteAction({ genre: 'tp', avant: 27400 }), 'TP retiré : 27 400')
  assert.equal(texteAction({ genre: 'tp', avant: 27400, apres: 27450.25 }), 'TP modifié : 27 400 → 27 450,25')
  assert.equal(texteAction({ genre: 'stop', apres: 1.0845 }), 'Stop posé : 1,0845')
  assert.equal(texteAction({ genre: 'stop', avant: 1.0845 }), 'Stop retiré : 1,0845')
  assert.equal(texteAction({ genre: 'renfort', avant: 1, apres: 2 }), 'Position ajoutée : 1 → 2')
  assert.equal(texteAction({ genre: 'partielle', avant: 2, apres: 1 }), 'Clôture partielle : 2 → 1')
  assert.equal(texteAction({ genre: 'ouverture' }), 'Position ouverte')
  assert.equal(texteAction({ genre: 'cloture', resultat: 120, devise: 'USD' }), 'Position clôturée : +120 USD')
  assert.equal(texteAction({ genre: 'cloture', resultat: -35.5, devise: 'USD' }), 'Position clôturée : -35,5 USD')
  assert.equal(texteAction({ genre: 'cloture', resultat: null, devise: 'USD' }), 'Position clôturée')
})

test('légendes en anglais', () => {
  assert.equal(legendeActionPosition({ genre: 'stop', avant: 27150, apres: 27180 }, '3:32 PM', 'en'), 'Stop moved: 27,150 → 27,180, 3:32 PM')
  assert.equal(texteAction({ genre: 'cloture', resultat: 1234.5, devise: 'USD' }, 'en'), 'Position closed: +1,234.5 USD')
})

test('nombres lisibles, sans espace insécable', () => {
  assert.equal(nombreLisible(1234567.891), '1 234 567,891')
})

test('renfort ou clôture partielle selon la taille', () => {
  assert.deepEqual(actionTaille(nq({}, 1), nq({}, 2)), { genre: 'renfort', avant: 1, apres: 2 })
  assert.deepEqual(actionTaille(nq({}, 2), nq({}, 1)), { genre: 'partielle', avant: 2, apres: 1 })
})

test('ouverture et clôture gardent le champ auto des captures de trade', () => {
  assert.equal(autoDeLAction({ genre: 'ouverture' }), 'lancement')
  assert.equal(autoDeLAction({ genre: 'cloture', resultat: 1, devise: '' }), 'cloture')
  assert.equal(autoDeLAction({ genre: 'stop', apres: 1 }), undefined)
})

// ---- note du jour ----

test('note de séance du jour : reprise si elle existe, sinon null', () => {
  const maintenant = new Date(2026, 11, 4, 15, 30).getTime()
  assert.equal(titreSeance(maintenant), 'Séance du 04/12')
  const hier = new Date(2026, 11, 3, 23, 0).getTime()
  const aujourdhui = new Date(2026, 11, 4, 9, 0).getTime()
  assert.equal(noteDeSeanceDuJour([{ id: 'a', title: 'Séance du 04/12', timestamp: aujourdhui }], maintenant), 'a')
  assert.equal(noteDeSeanceDuJour([{ id: 'b', title: 'Séance du 04/12', timestamp: hier }], maintenant), null)
  assert.equal(noteDeSeanceDuJour([{ id: 'c', title: 'Autre', timestamp: aujourdhui }], maintenant), null)
})

// ---- lecture des ordres (fonction injectée, page simulée) ----

function pageSimulee(broker: any) {
  const g = globalThis as any
  g.window = { TradingViewApi: { trading: () => ({ activeBroker: () => broker }) } }
  g.document = { querySelector: () => null }
}

const brokerDe = (positions: any[], ordres?: any[] | (() => Promise<any>)) => ({
  positions: async () => positions,
  ...(ordres === undefined ? {} : { orders: typeof ordres === 'function' ? ordres : async () => ordres }),
  subscribePL: (id: string, f: (id: string, r: number) => void) => f(id, 12),
  unsubscribePL: () => {},
})

const POS = { id: 'p1', symbol: 'CME_MINI:NQ1!', side: 1, qty: 1, avgPrice: 27200, lastPrice: 27210 }

test('ordres liés à la position (bracket) : stop et TP lus', async () => {
  pageSimulee(brokerDe([POS], [
    { id: 'o1', parentId: 'p1', parentType: 2, type: 3, side: -1, stopPrice: 27150, status: 6, symbol: POS.symbol },
    { id: 'o2', parentId: 'p1', parentType: 2, type: 1, side: -1, limitPrice: 27400, status: 6, symbol: POS.symbol },
    { id: 'o3', parentId: 'p1', parentType: 2, type: 3, side: -1, stopPrice: 27000, status: 1, symbol: POS.symbol }, // annulé
  ]))
  const r = await lirePositionsInternesTradingView()
  assert.ok(r && r.ok)
  assert.equal(r.positions[0].stop, 27150)
  assert.equal(r.positions[0].tp, 27400)
  assert.equal(r.positions[0].niveauxLus, true)
})

test('sans parentId : ordres en attente du même actif, de sens opposé', async () => {
  pageSimulee(brokerDe([POS], [
    { id: 'o1', type: 3, side: -1, stopPrice: 27100, status: 6, symbol: POS.symbol },
    { id: 'o2', type: 1, side: 1, limitPrice: 27000, status: 6, symbol: POS.symbol }, // même sens : un ordre d entrée
    { id: 'o3', type: 1, side: -1, limitPrice: 27500, status: 6, symbol: 'CME_MINI:ES1!' }, // autre actif
  ]))
  const r = await lirePositionsInternesTradingView()
  assert.ok(r && r.ok)
  assert.equal(r.positions[0].stop, 27100)
  assert.equal(r.positions[0].tp, undefined)
  assert.equal(r.positions[0].niveauxLus, true)
})

test('broker sans orders() : positions lues, sans niveaux ni drapeau', async () => {
  pageSimulee(brokerDe([POS]))
  const r = await lirePositionsInternesTradingView()
  assert.ok(r && r.ok)
  assert.equal(r.positions[0].stop, undefined)
  assert.equal(r.positions[0].niveauxLus, undefined)
})

test('orders() qui ne répond pas : 1,5 s au plus, sans drapeau', async () => {
  pageSimulee(brokerDe([POS], () => new Promise(() => {})))
  const debut = Date.now()
  const r = await lirePositionsInternesTradingView()
  assert.ok(Date.now() - debut < 2500)
  assert.ok(r && r.ok)
  assert.equal(r.positions[0].niveauxLus, undefined)
})
