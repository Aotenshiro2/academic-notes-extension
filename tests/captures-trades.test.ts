// Les captures d'une note changées en trades à noter (1.13.0).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dateEnMs, normaliseTradeLu, normaliseExtraction, routage, noteAImages, capturesALire,
  lotNeuf, suiteDuLot, relancerCaptures, cleTrade, ecarter, reprendre, captureEcartee, tradeEcarte, tradesProposes,
  ligneDe, lirePrix, ligneCorrigee, peutValider, segmentDeLigne, noteAvecTradesDesCaptures,
  tradesANoter, captureDuTrade, noteAvecJugement, DELAI_RELECTURE_MS,
} from '../src/lib/captures-trades.ts'
import type { AcademicNote } from '../src/types/academic.ts'

const note = (extra: Partial<AcademicNote> = {}): AcademicNote => ({
  id: 'n1', title: 'Note', content: '', url: '', timestamp: 0, type: 'webpage', metadata: {}, tags: [], concepts: [],
  messages: [
    { id: 'm1', type: 'text', content: 'bonjour', timestamp: 1 },
    { id: 'i1', type: 'image', content: 'data:image/png;base64,AAA', timestamp: 2 },
    { id: 'i2', type: 'screenshot', content: 'https://x/extension-images/u/images/a.jpg', timestamp: 3 },
    { id: 'i3', type: 'image', content: 'data:image/png;base64,BBB', timestamp: 4, tradeRef: 't0' },
  ],
  ...extra,
} as AcademicNote)

// ── Dates ──
test('dateEnMs : ISO sans fuseau lue comme UTC', () => {
  assert.equal(dateEnMs('2026-11-30T14:35:00'), Date.UTC(2026, 10, 30, 14, 35))
  assert.equal(dateEnMs('2026-11-30T14:35'), Date.UTC(2026, 10, 30, 14, 35))
  assert.equal(dateEnMs('2026-11-30'), Date.UTC(2026, 10, 30))
})
test('dateEnMs : un fuseau donné est gardé', () => {
  assert.equal(dateEnMs('2026-11-30T14:35:00Z'), Date.UTC(2026, 10, 30, 14, 35))
  assert.equal(dateEnMs('2026-11-30T14:35:00+01:00'), Date.UTC(2026, 10, 30, 13, 35))
})
test('dateEnMs : illisible ou hors 2000-2100 = absente', () => {
  assert.equal(dateEnMs(undefined), undefined)
  assert.equal(dateEnMs(''), undefined)
  assert.equal(dateEnMs('hier'), undefined)
  assert.equal(dateEnMs('1999-12-31T23:00:00'), undefined)
  assert.equal(dateEnMs('2100-01-01T00:00:00'), undefined)
  assert.equal(dateEnMs(12), undefined)
})

// ── Réponse ──
test('normaliseTradeLu : garde les champs connus, tolère les absents', () => {
  const t = normaliseTradeLu({ sens: 'vente', entree: 21345.5, stop: 21360, tp: 21300, confiance: 1.4, issue: 'gain', doutes: ['heure', 3], instrument: ' NQ1! ' }, 'i1')
  assert.deepEqual(t, { messageRef: 'i1', sens: 'vente', entree: 21345.5, stop: 21360, tp: 21300, confiance: 1, issue: 'gain', doutes: ['heure'], instrument: 'NQ1!' })
  const u = normaliseTradeLu({ sens: 'achat', entree: 1.08, plateforme: 'MetaTrader 5', semblePasAuTrader: 'lecteur YouTube' }, 'i2')
  assert.equal(u?.plateforme, 'MetaTrader 5')
  assert.equal(u?.semblePasAuTrader, 'lecteur YouTube')
  assert.equal(u?.confiance, 0)
})
test('normaliseTradeLu : sans sens ou sans entrée = rien', () => {
  assert.equal(normaliseTradeLu({ sens: 'long', entree: 1 }, 'i1'), null)
  assert.equal(normaliseTradeLu({ sens: 'achat' }, 'i1'), null)
  assert.equal(normaliseTradeLu({ sens: 'achat', entree: -2 }, 'i1'), null)
  assert.equal(normaliseTradeLu('x', 'i1'), null)
})
test('normaliseExtraction : les trades ne valent que pour un graphique', () => {
  const g = normaliseExtraction({ nature: 'graphique', trades: [{ sens: 'achat', entree: 5 }, { sens: 'x' }], remarque: 'ok' }, 'i1')
  assert.equal(g.nature, 'graphique')
  assert.equal(g.trades.length, 1)
  assert.equal(g.remarque, 'ok')
  const r = normaliseExtraction({ nature: 'releve', trades: [{ sens: 'achat', entree: 5 }] }, 'i1')
  assert.equal(r.trades.length, 0)
  assert.equal(normaliseExtraction({ nature: 'bizarre' }, 'i1').nature, 'autre')
})

// ── Routage ──
test('routage selon la nature', () => {
  assert.equal(routage('graphique'), 'apercu')
  assert.equal(routage('releve'), 'pilotage')
  assert.equal(routage('autre'), 'rien')
})

// ── Lot ──
test('noteAImages et capturesALire', () => {
  assert.equal(noteAImages(note()), true)
  assert.equal(noteAImages(note({ messages: [{ id: 'm', type: 'text', content: 'x', timestamp: 0 }] })), false)
  assert.equal(noteAImages(null), false)
  assert.deepEqual(capturesALire(note()).map(m => m.id), ['i1', 'i2'])
  const ecartee = note({ capturesEcartees: [{ messageRef: 'i1', le: 0 }, { messageRef: 'i2', trade: 'i2|achat|5', le: 0 }] })
  assert.deepEqual(capturesALire(ecartee).map(m => m.id), ['i2'])
})
test('suiteDuLot : lecture, erreurs sans arrêt, arrêt sur 429', () => {
  let lot = lotNeuf(['i1', 'i2', 'i3', 'i4'])
  lot = suiteDuLot(lot, 'i1', { status: 200, data: { nature: 'graphique', trades: [{ sens: 'achat', entree: 5 }], quota: { utilisees: 1 } } })
  assert.equal(lot.faites[0].trades.length, 1)
  assert.deepEqual(lot.reste, ['i2', 'i3', 'i4'])
  assert.deepEqual(lot.quota, { utilisees: 1 })
  lot = suiteDuLot(lot, 'i2', { status: 503, data: {} })
  assert.equal(lot.faites[1].erreur, 'indisponible')
  assert.equal(lot.arret, null)
  lot = suiteDuLot(lot, 'i3', { status: 429, data: { error: 'quota', quota: { utilisees: 10 } } })
  assert.equal(lot.arret, 'quota')
  assert.deepEqual(lot.reste, ['i3', 'i4'])
  assert.equal(lot.faites.length, 2)
  assert.deepEqual(lot.quota, { utilisees: 10 })
})
test('suiteDuLot : 413, 400, réseau et connexion', () => {
  assert.equal(suiteDuLot(lotNeuf(['a']), 'a', { status: 413, data: {} }).faites[0].erreur, 'trop-lourd')
  assert.equal(suiteDuLot(lotNeuf(['a']), 'a', { status: 400, data: {} }).faites[0].erreur, 'refus')
  assert.equal(suiteDuLot(lotNeuf(['a']), 'a', { status: 0, data: {} }).faites[0].erreur, 'reseau')
  assert.equal(suiteDuLot(lotNeuf(['a']), 'a', { status: 504, data: {} }).faites[0].erreur, 'indisponible')
  assert.equal(suiteDuLot(lotNeuf(['a']), 'a', null).arret, 'connexion')
  assert.equal(suiteDuLot(lotNeuf(['a']), 'a', { status: 401, data: {} }).arret, 'connexion')
})
test('relancerCaptures : une capture en erreur repart', () => {
  let lot = suiteDuLot(lotNeuf(['a', 'b']), 'a', { status: 502, data: {} })
  lot = relancerCaptures(lot, ['a'])
  assert.deepEqual(lot.reste, ['b', 'a'])
  assert.equal(lot.faites.length, 0)
})

// ── Pas mon trade ──
test('écarts : capture entière et trade seul, gardés et repris', () => {
  const t = { messageRef: 'i1', sens: 'achat' as const, entree: 5 }
  let e = ecarter(undefined, 'i1', cleTrade(t), 10)
  assert.equal(tradeEcarte(e, t), true)
  assert.equal(tradeEcarte(e, { ...t, entree: 6 }), false)
  assert.equal(captureEcartee(e, 'i1'), false)
  assert.equal(ecarter(e, 'i1', cleTrade(t), 11), e)
  e = ecarter(e, 'i2', null, 12)
  assert.equal(captureEcartee(e, 'i2'), true)
  assert.equal(tradeEcarte(e, { messageRef: 'i2', sens: 'vente', entree: 1 }), true)
  e = reprendre(e, 'i1', cleTrade(t))
  assert.equal(tradeEcarte(e, t), false)
  assert.equal(e.length, 1)
})
test('tradesProposes : sans les écartés', () => {
  const faites = [{ messageRef: 'i1', trades: [
    { messageRef: 'i1', sens: 'achat' as const, entree: 5, confiance: 1 },
    { messageRef: 'i1', sens: 'vente' as const, entree: 6, confiance: 1 },
  ] }]
  const e = ecarter(undefined, 'i1', 'i1|achat|5', 0)
  assert.deepEqual(tradesProposes(faites, e).map(t => t.entree), [6])
})

// ── Aperçu et rangement ──
test('ligneDe : décochée quand la capture semble venir d ailleurs', () => {
  assert.equal(ligneDe({ messageRef: 'a', sens: 'achat', entree: 1, confiance: 1 }).coche, true)
  assert.equal(ligneDe({ messageRef: 'a', sens: 'achat', entree: 1, confiance: 1, semblePasAuTrader: 'YouTube' }).coche, false)
})
test('lirePrix', () => {
  assert.equal(lirePrix('21 345,5'), 21345.5)
  assert.equal(lirePrix('1.0842'), 1.0842)
  assert.equal(lirePrix(''), null)
  assert.equal(lirePrix('abc'), null)
  assert.equal(lirePrix('-3'), null)
})
test('peutValider : démo ou réel obligatoire, sans défaut', () => {
  const l = ligneDe({ messageRef: 'a', sens: 'achat', entree: 1, confiance: 1 })
  assert.equal(peutValider([l], null), false)
  assert.equal(peutValider([l], 'demo'), true)
  assert.equal(peutValider([{ ...l, coche: false }], 'demo'), false)
  assert.equal(peutValider([{ ...l, entree: null }], 'reel'), false)
})
test('segmentDeLigne : TradeLu vers TradeSegment', () => {
  const lu = { messageRef: 'a', sens: 'vente' as const, entree: 100, stop: 110, tp: 80, confiance: 0.8, instrument: 'NQ1!', issue: 'gain' as const, dateEntree: '2026-11-30T14:35:00', dateSortie: 'illisible' }
  const s = segmentDeLigne(ligneDe(lu), 'reel', 't1', 1000)
  assert.deepEqual(s, {
    id: 't1', startedAt: 1000, closedAt: 1000, origine: 'captures', compte: 'reel',
    prix: { sens: 'vente', entree: 100, stop: 110, tp: 80 },
    lecture: { confiance: 0.8, corrige: false },
    instrument: 'NQ1!', outcome: 'gain', dateEntree: Date.UTC(2026, 10, 30, 14, 35),
  })
  const corrigee = { ...ligneDe(lu), stop: 112, compte: 'demo' as const }
  assert.equal(ligneCorrigee(corrigee), true)
  const s2 = segmentDeLigne(corrigee, 'reel', 't2', 1000)
  assert.equal(s2.compte, 'demo')
  assert.equal(s2.lecture?.corrige, true)
  assert.equal(s2.outcome, 'gain')
})
test('noteAvecTradesDesCaptures : ajoute les cochés et rattache la capture', () => {
  const a = ligneDe({ messageRef: 'i1', sens: 'achat', entree: 5, confiance: 1 })
  const b = ligneDe({ messageRef: 'i1', sens: 'vente', entree: 6, confiance: 1 })
  const c = { ...ligneDe({ messageRef: 'i2', sens: 'vente', entree: 7, confiance: 1 }), coche: false }
  let n = 0
  const { note: apres, ajoutes } = noteAvecTradesDesCaptures(note({ trades: [{ id: 't0', startedAt: 0 }] }), [a, b, c], 'demo', () => `x${++n}`, 50)
  assert.deepEqual(ajoutes.map(s => s.id), ['x1', 'x2'])
  assert.equal(apres.trades?.length, 3)
  assert.equal(apres.messages?.find(m => m.id === 'i1')?.tradeRef, 'x1')
  assert.equal(apres.messages?.find(m => m.id === 'i2')?.tradeRef, undefined)
  assert.equal(apres.messages?.find(m => m.id === 'i3')?.tradeRef, 't0')
})

// ── Noter les trades ──
test('tradesANoter, captureDuTrade et noteAvecJugement', () => {
  const n = note({
    trades: [{ id: 't0', startedAt: 0 }, { id: 'x1', startedAt: 1, origine: 'captures' }, { id: 'x2', startedAt: 2, origine: 'captures' }],
    annotations: [{ id: 'a1', tradeRef: 'x1', grade: 'A', phrase: 'propre', createdAt: 0 }],
  })
  assert.deepEqual(tradesANoter(n).map(t => t.id), ['x2', 't0'])
  assert.equal(captureDuTrade(n, 't0'), 'data:image/png;base64,BBB')
  assert.equal(captureDuTrade(n, 'x2'), null)
  const jugee = noteAvecJugement(n, 'x2', { grade: 'B+', phrase: 'entrée tardive', cause: 'emotionnel' }, 'a2', 100)
  const a2 = jugee.annotations?.find(a => a.tradeRef === 'x2')
  assert.equal(a2?.grade, 'B+')
  assert.equal(a2?.reviewDueAt, 100 + DELAI_RELECTURE_MS)
  assert.equal(a2?.noteId, 'n1')
  const rejugee = noteAvecJugement(jugee, 'x1', { grade: 'C-', phrase: 'non', cause: null }, 'zz', 200)
  assert.equal(rejugee.annotations?.find(a => a.tradeRef === 'x1')?.id, 'a1')
  assert.equal(rejugee.annotations?.length, 2)
})
