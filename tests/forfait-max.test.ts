// La porte vers le Max (1.13.3) : le forfait lu dans la réponse du journal, qui
// voit la porte, et ce que dit un refus. Règles pures de lib/forfait-max.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleRefusMax, forfaitDe, OFFRES_MAX, porteMaxDe, urlCheckoutMax } from '../src/lib/forfait-max.ts'

test('le forfait rendu par le journal fait foi', () => {
  assert.equal(forfaitDe({ niveau: 'club', raison: 'liveclub', forfait: 'duo-max' }), 'duo-max')
  assert.equal(forfaitDe({ niveau: 'premium', raison: 'liveclub', forfait: 'premium-inclus' }), 'premium-inclus')
  // Une valeur inconnue retombe sur la lecture du niveau.
  assert.equal(forfaitDe({ niveau: 'premium', raison: 'carnet-premium', forfait: 'autre' }), 'premium')
})

test("un journal d'avant le 03/12 : le niveau et la raison suffisent", () => {
  assert.equal(forfaitDe(null), 'aucun')
  assert.equal(forfaitDe({ niveau: 'aucun' }), 'aucun')
  assert.equal(forfaitDe({ niveau: 'libre', raison: null }), 'libre')
  assert.equal(forfaitDe({ niveau: 'premium', raison: 'carnet-premium' }), 'premium')
  assert.equal(forfaitDe({ niveau: 'premium', raison: 'duo' }), 'duo')
  for (const raison of ['liveclub', 'etm', 'manuel', 'skool-vip', 'skool-premium', 'formation']) {
    assert.equal(forfaitDe({ niveau: 'premium', raison }), 'premium-inclus', raison)
  }
  assert.equal(forfaitDe({ niveau: 'club', raison: 'equipe' }), 'equipe')
  assert.equal(forfaitDe({ niveau: 'club', raison: 'duo-max' }), 'duo-max')
  assert.equal(forfaitDe({ niveau: 'club', raison: 'carnet-max' }), 'carnet-max')
  assert.equal(forfaitDe({ niveau: 'club', raison: 'liveclub' }), 'carnet-max')
})

test("la porte : jamais pour un Max ni pour l'équipe ; un Duo passe au Duo Max", () => {
  assert.equal(porteMaxDe('carnet-max'), null)
  assert.equal(porteMaxDe('duo-max'), null)
  assert.equal(porteMaxDe('equipe'), null)
  assert.equal(porteMaxDe('duo'), 'duo-max')
  for (const f of ['premium', 'premium-inclus', 'libre', 'aucun'] as const) assert.equal(porteMaxDe(f), 'carnet-max', f)
})

test('les prix et les offres du Max', () => {
  assert.deepEqual(OFFRES_MAX['carnet-max'], { mois: 11.99, an: 114, slugMois: 'carnet-max-mensuel', slugAn: 'carnet-max-annuel' })
  assert.deepEqual(OFFRES_MAX['duo-max'], { mois: 14.99, an: 129, slugMois: 'duo-max-mensuel', slugAn: 'duo-max-annuel' })
})

test('les refus et la page de paiement', () => {
  assert.equal(cleRefusMax(409, 'deja'), 'max.deja')
  assert.equal(cleRefusMax(403, 'ferme'), 'max.ferme')
  assert.equal(cleRefusMax(401, null), 'max.compte')
  assert.equal(cleRefusMax(502, 'stripe'), 'max.erreur')
  assert.equal(urlCheckoutMax('https://checkout.stripe.com/c/pay/cs_live_x'), 'https://checkout.stripe.com/c/pay/cs_live_x')
  assert.equal(urlCheckoutMax('https://evil.example/checkout.stripe.com/'), null)
  assert.equal(urlCheckoutMax(undefined), null)
})
