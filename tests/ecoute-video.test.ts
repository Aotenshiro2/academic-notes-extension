// Écouter la vidéo (1.12) : la partie pure. Rééchantillonnage vers 16 kHz
// mono (côté page), transport PCM 16 bits base64, découpe en tranches de 30 s
// au passage calme et bloc posé dans la note (côté panneau).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Reechantillonneur, encoderPcm16, versMono, FREQUENCE_WHISPER } from '../src/lib/ecoute-reechantillonnage.ts'
import {
  DecoupeurTranches, blocTranscription, decoderPcm16, estSilencieux, indiceCoupure, nettoyerTexte, rms,
} from '../src/lib/ecoute-tranches.ts'

function sinus(freq: number, duree: number, fe: number, amp = 0.5): Float32Array {
  const n = Math.round(duree * fe)
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin((2 * Math.PI * freq * i) / fe)
  return x
}

test('48 kHz vers 16 kHz : un tiers des échantillons, la forme est gardée', () => {
  const r = new Reechantillonneur(48_000)
  const sortie = r.pousser(sinus(440, 1, 48_000))
  assert.equal(sortie.length, 16_000)
  const attendu = sinus(440, 1, 16_000)
  // Le filtre boîte décale d'un demi-pas et atténue un peu : on compare l'énergie
  assert.ok(Math.abs(rms(sortie) - rms(attendu)) < 0.01)
})

test('44,1 kHz : le rapport fractionnaire ne perd ni ne duplique rien entre les morceaux', () => {
  const entree = sinus(300, 2, 44_100)
  const enUneFois = new Reechantillonneur(44_100).pousser(entree)
  const r = new Reechantillonneur(44_100)
  const morceaux: Float32Array[] = []
  for (let i = 0; i < entree.length; i += 4096) morceaux.push(r.pousser(entree.subarray(i, i + 4096)))
  const total = morceaux.reduce((s, m) => s + m.length, 0)
  assert.equal(total, enUneFois.length)
  assert.ok(Math.abs(total - 2 * FREQUENCE_WHISPER) <= 1)
  const recolle = new Float32Array(total)
  let o = 0
  for (const m of morceaux) { recolle.set(m, o); o += m.length }
  for (let i = 0; i < total; i++) assert.ok(Math.abs(recolle[i] - enUneFois[i]) < 1e-5, `écart à ${i}`)
})

test('une constante reste la même constante (moyenne exacte)', () => {
  const r = new Reechantillonneur(44_100)
  const sortie = r.pousser(new Float32Array(44_100).fill(0.25))
  assert.ok(sortie.every(v => Math.abs(v - 0.25) < 1e-6))
})

test('stéréo vers mono : moyenne des canaux', () => {
  const m = versMono([Float32Array.from([1, 0, -1]), Float32Array.from([0, 0, 1])])
  assert.deepEqual(Array.from(m), [0.5, 0, 0])
  assert.equal(versMono([]).length, 0)
})

test('PCM 16 bits base64 : aller-retour fidèle à 1/32768 près, bornes tenues', () => {
  const x = Float32Array.from([0, 0.5, -0.5, 1, -1, 1.7, -3, 0.123456])
  const y = decoderPcm16(encoderPcm16(x))
  assert.equal(y.length, x.length)
  const borne = (v: number) => Math.max(-1, Math.min(1, v))
  x.forEach((v, i) => assert.ok(Math.abs(y[i] - borne(v)) < 1 / 16_000, `échantillon ${i}`))
})

test('découpe : rien avant 30 s, puis une tranche coupée dans le silence', () => {
  const fe = 16_000
  // 27,5 s de son, 0,5 s de silence, puis encore du son
  const son1 = sinus(200, 27.5, fe)
  const blanc = new Float32Array(0.5 * fe)
  const son2 = sinus(200, 10, fe)
  const d = new DecoupeurTranches()
  assert.deepEqual(d.pousser(son1), [])
  assert.deepEqual(d.pousser(blanc), [])
  const tranches = d.pousser(son2)
  assert.equal(tranches.length, 1)
  const duree = tranches[0].length / fe
  assert.ok(duree > 27.5 && duree < 28, `coupé à ${duree} s, attendu dans le silence`)
  // Le reste attend la suite, sans perte
  assert.ok(Math.abs(d.enAttenteS - (38 - duree)) < 1e-6)
  const fin = d.vider()
  assert.ok(fin)
  assert.equal(tranches[0].length + fin.length, son1.length + blanc.length + son2.length)
})

test('découpe : jamais plus de 30 s, même sans aucun silence', () => {
  const d = new DecoupeurTranches()
  const tranches = d.pousser(sinus(150, 95, 16_000))
  assert.equal(tranches.length, 3)
  for (const t of tranches) assert.ok(t.length <= 30 * 16_000 && t.length >= 26 * 16_000)
})

test('vider : un reliquat de moins d\'une demi-seconde est jeté', () => {
  const d = new DecoupeurTranches()
  d.pousser(new Float32Array(4000))
  assert.equal(d.vider(), null)
  assert.equal(d.enAttenteS, 0)
})

test('indiceCoupure : le milieu de la fenêtre la plus calme', () => {
  const x = new Float32Array(1000).fill(0.5)
  x.fill(0, 600, 700)
  assert.equal(indiceCoupure(x, 0, 1000, 100), 650)
})

test('silence et hallucinations de Whisper', () => {
  assert.ok(estSilencieux(new Float32Array(16_000)))
  assert.ok(!estSilencieux(sinus(200, 1, 16_000, 0.1)))
  assert.equal(nettoyerTexte(" Le prix revient au FVG.  Sous-titres réalisés par la communauté d'Amara.org "), 'Le prix revient au FVG.')
})

test('bloc de la note : titre et mention en tête, un paragraphe par tranche, HTML échappé', () => {
  const html = blocTranscription('Replay <live> & co', "transcrit à l'écoute", ['Premier passage.', '  ', 'Second <b>'])
  assert.equal(html,
    "<p><strong>Replay &lt;live&gt; &amp; co</strong> (transcrit à l'écoute)</p><p>Premier passage.</p><p>Second &lt;b&gt;</p>")
  assert.equal(blocTranscription('x', 'y', ['', ' ']), '')
})
