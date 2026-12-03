// Les captures d'une note changées en trades à noter (1.13.0).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dateEnMs, normaliseTradeLu, normaliseExtraction, capturesALire,
  lotNeuf, suiteDuLot, cleTrade, ecarter, reprendre, captureEcartee, tradeEcarte,
  ligneDe, ligneCorrigee, peutAjouter, segmentDeLigne, noteAvecTradesDesCaptures,
  noteApresLecture, enAttente, noteSansReleve, noteApresAjout,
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

// ── Images à lire ──
test('capturesALire : ni rattachées à un trade, ni écartées, ni déjà lues', () => {
  assert.deepEqual(capturesALire(note()).map(m => m.id), ['i1', 'i2'])
  const ecartee = note({ capturesEcartees: [{ messageRef: 'i1', le: 0 }, { messageRef: 'i2', trade: 'i2|achat|5', le: 0 }] })
  assert.deepEqual(capturesALire(ecartee).map(m => m.id), ['i2'])
  assert.deepEqual(capturesALire(note({ capturesLues: ['i1'] })).map(m => m.id), ['i2'])
  assert.deepEqual(capturesALire(note({ capturesLues: ['i1', 'i2'] })), [])
  assert.deepEqual(capturesALire(note({ messages: [{ id: 'm', type: 'text', content: 'x', timestamp: 0 }] })), [])
  assert.deepEqual(capturesALire(note({ messages: [{ id: 'v', type: 'image', content: '', timestamp: 0 }] })), [])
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
// ── Trades en attente ──
const lu = (messageRef: string, entree: number, extra = {}) => ({ messageRef, sens: 'achat' as const, entree, confiance: 1, ...extra })
test('noteApresLecture : lues retenues, trades et relevés en attente, sans doublon', () => {
  const n = note({ capturesEcartees: [{ messageRef: 'i1', trade: 'i1|achat|6', le: 0 }] })
  const apres = noteApresLecture(n, [
    { messageRef: 'i1', nature: 'graphique', trades: [lu('i1', 5), lu('i1', 6)] },
    { messageRef: 'i2', nature: 'releve', trades: [] },
  ])
  assert.deepEqual(apres.capturesLues, ['i1', 'i2'])
  assert.deepEqual(apres.tradesEnAttente?.map(t => t.entree), [5])
  assert.deepEqual(apres.relevesEnAttente, ['i2'])
  // Relire la même chose n'ajoute rien.
  const encore = noteApresLecture(apres, [{ messageRef: 'i1', nature: 'graphique', trades: [lu('i1', 5)] }])
  assert.equal(encore.tradesEnAttente?.length, 1)
  assert.deepEqual(encore.capturesLues, ['i1', 'i2'])
})
test('noteApresLecture : 502/503/504 et réseau à relire, 413 et refus retenus comme lus', () => {
  const apres = noteApresLecture(note(), [
    { messageRef: 'a', trades: [], erreur: 'indisponible' },
    { messageRef: 'b', trades: [], erreur: 'reseau' },
    { messageRef: 'c', trades: [], erreur: 'illisible' },
    { messageRef: 'd', trades: [], erreur: 'trop-lourd' },
    { messageRef: 'e', trades: [], erreur: 'refus' },
  ])
  assert.deepEqual(apres.capturesLues, ['d', 'e'])
  assert.deepEqual(apres.tradesEnAttente, [])
})
test('lot arrêté sur 429 : seules les captures lues sont retenues', () => {
  let lot = lotNeuf(['i1', 'i2'])
  lot = suiteDuLot(lot, 'i1', { status: 200, data: { nature: 'graphique', trades: [{ sens: 'achat', entree: 5 }] } })
  lot = suiteDuLot(lot, 'i2', { status: 429, data: {} })
  const apres = noteApresLecture(note(), lot.faites)
  assert.deepEqual(capturesALire(apres).map(m => m.id), ['i2'])
})
test('enAttente : seulement les captures encore dans la note et libres', () => {
  const n = note({
    tradesEnAttente: [lu('i1', 5), lu('i3', 7), lu('disparue', 8)],
    relevesEnAttente: ['i2', 'disparue'],
  })
  const a = enAttente(n)
  assert.deepEqual(a.trades.map(t => t.entree), [5])
  assert.deepEqual(a.releves, ['i2'])
  assert.deepEqual(enAttente(null), { trades: [], releves: [] })
  assert.deepEqual(noteSansReleve(n, 'i2').relevesEnAttente, ['disparue'])
})
test('noteApresAjout : gardés en segments, « Pas mon trade » écartés, attente vidée', () => {
  const n = note({ tradesEnAttente: [lu('i1', 5), lu('i2', 6, { semblePasAuTrader: 'YouTube' }), lu('i2', 9)] })
  const lignes = enAttente(n).trades.slice(0, 2).map(ligneDe)
  assert.equal(lignes[1].coche, false)
  // Sans réponse démo ou réel : rien ne change.
  assert.equal(noteApresAjout(n, lignes, null, () => 'x', 1).note, n)
  const { note: apres, ajoutes } = noteApresAjout(n, lignes, 'reel', () => 'x1', 10)
  assert.deepEqual(ajoutes.map(s => [s.id, s.compte, s.origine]), [['x1', 'reel', 'captures']])
  assert.equal(apres.messages?.find(m => m.id === 'i1')?.tradeRef, 'x1')
  assert.equal(tradeEcarte(apres.capturesEcartees, lu('i2', 6)), true)
  assert.deepEqual(apres.tradesEnAttente?.map(t => t.entree), [9])
})
test('noteApresAjout : tous « Pas mon trade », sans question', () => {
  const n = note({ tradesEnAttente: [lu('i1', 5)] })
  const lignes = [{ ...ligneDe(lu('i1', 5)), coche: false }]
  assert.equal(peutAjouter(lignes, null), true)
  const { note: apres, ajoutes } = noteApresAjout(n, lignes, null, () => 'x', 1)
  assert.equal(ajoutes.length, 0)
  assert.deepEqual(apres.tradesEnAttente, [])
  assert.equal(apres.trades, undefined)
  assert.equal(tradeEcarte(apres.capturesEcartees, lu('i1', 5)), true)
})

// ── Carte et rangement ──
test('ligneDe : marquée « Pas mon trade » quand la capture semble venir d ailleurs', () => {
  assert.equal(ligneDe({ messageRef: 'a', sens: 'achat', entree: 1, confiance: 1 }).coche, true)
  assert.equal(ligneDe({ messageRef: 'a', sens: 'achat', entree: 1, confiance: 1, semblePasAuTrader: 'YouTube' }).coche, false)
})
test('peutAjouter : démo ou réel obligatoire dès qu un trade est gardé, sans défaut', () => {
  const l = ligneDe({ messageRef: 'a', sens: 'achat', entree: 1, confiance: 1 })
  assert.equal(peutAjouter([], 'demo'), false)
  assert.equal(peutAjouter([l], null), false)
  assert.equal(peutAjouter([l], 'demo'), true)
  assert.equal(peutAjouter([{ ...l, coche: false }], null), true)
  assert.equal(peutAjouter([{ ...l, entree: null }], 'reel'), false)
})
test('segmentDeLigne : TradeLu vers TradeSegment', () => {
  const lu = { messageRef: 'a', sens: 'vente' as const, entree: 100, stop: 110, tp: 80, confiance: 0.8, instrument: 'NQ1!', issue: 'gain' as const, dateEntree: '2026-11-30T14:35:00', dateSortie: 'illisible' }
  const s = segmentDeLigne(ligneDe(lu), 'reel', 't1', 1000)
  assert.deepEqual(s, {
    id: 't1', startedAt: 1000, closedAt: 1000, origine: 'captures', compte: 'reel',
    prix: { sens: 'vente', entree: 100, stop: 110, tp: 80 },
    lecture: { confiance: 0.8, corrige: false, cle: 'a|vente|100' }, captureRef: 'a',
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

// ── 1.13.5 : plusieurs trades par capture, rien ne se perd ──
test('1.13.5 : chaque trade garde sa capture et la clé de sa lecture', () => {
  const s1 = segmentDeLigne(ligneDe(lu('i1', 5)), 'demo', 's1', 1)
  assert.equal(s1.captureRef, 'i1')
  assert.equal(s1.lecture?.cle, cleTrade(lu('i1', 5)))
})
test('1.13.5 : les autres trades d une capture restent en attente après l ajout du premier', () => {
  const n = note({ tradesEnAttente: [lu('i1', 5), lu('i1', 6), lu('i1', 7)] })
  const premier = enAttente(n).trades.slice(0, 1).map(ligneDe)
  const { note: apres } = noteApresAjout(n, premier, 'reel', () => 'x1', 10)
  assert.equal(apres.messages?.find(m => m.id === 'i1')?.tradeRef, 'x1')
  assert.deepEqual(enAttente(apres).trades.map(t => t.entree), [6, 7])
  // Une capture de séance (tradeRef vers un trade qui n en vient pas) reste fermée.
  assert.deepEqual(enAttente(note({ tradesEnAttente: [lu('i3', 1)] })).trades, [])
})
test('1.13.5 : réappliquer le lot ne remet pas en attente un trade déjà ajouté', () => {
  const lot = [{ messageRef: 'i1', nature: 'graphique' as const, trades: [lu('i1', 5), lu('i1', 6)] }]
  const lue = noteApresLecture(note(), lot)
  const { note: ajoutee } = noteApresAjout(lue, enAttente(lue).trades.slice(0, 1).map(ligneDe), 'demo', () => 'x1', 10)
  const rejouee = noteApresLecture(ajoutee, lot)
  assert.deepEqual(rejouee.tradesEnAttente?.map(t => t.entree), [6])
  assert.deepEqual(enAttente(rejouee).trades.map(t => t.entree), [6])
})
test('1.13.5 : réappliquer le lot rend les trades effacés par une écriture périmée', () => {
  const lot = [
    { messageRef: 'i1', nature: 'graphique' as const, trades: [lu('i1', 5)] },
    { messageRef: 'i2', nature: 'graphique' as const, trades: [lu('i2', 8), lu('i2', 9)] },
  ]
  // La note perd la deuxième capture (une écriture repartie d une copie d avant).
  const perimee = noteApresLecture(note(), lot.slice(0, 1))
  const reparee = noteApresLecture(perimee, lot)
  assert.deepEqual(enAttente(reparee).trades.map(t => t.entree), [5, 8, 9])
  assert.deepEqual(reparee.capturesLues, ['i1', 'i2'])
})
