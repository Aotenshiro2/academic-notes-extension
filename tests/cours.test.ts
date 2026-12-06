// De quel cours vient une note (Journal 0.2) : Académie AOK, Skool, YouTube,
// rien, et le nettoyage des adresses. Les pages sont simulées par un faux
// document qui ne répond qu'aux sélecteurs que lit `lireIndicesCours`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  coursDepuisIndices, lireIndicesCours, nettoyerUrlCours, plateformeDuCours,
} from '../src/lib/cours.ts'

interface FauxElement { textContent?: string; attrs?: Record<string, string> }
interface FausseVideo { currentTime: number; clientWidth: number; clientHeight: number }

function fauxDocument(href: string, title: string, elements: Record<string, FauxElement> = {}, videos: FausseVideo[] = []): Document {
  const el = (e: FauxElement) => ({
    textContent: e.textContent ?? '',
    getAttribute: (a: string) => e.attrs?.[a] ?? null,
  })
  return {
    title,
    location: { href },
    querySelector: (sel: string) => (elements[sel] ? el(elements[sel]) : null),
    querySelectorAll: (sel: string) => (sel === 'video' ? videos : []),
  } as unknown as Document
}

const UUID = '3f6c1a52-9b1e-4c7d-8a2f-0e5d4b3c2a10'

// ── Académie AOK ────────────────────────────────────────────────────────────

test('Académie : leçon reconnue, module en formation, adresse sans suivi ni ancre', () => {
  const doc = fauxDocument(
    'https://aoknowledge.com/academie/smart-money-technique/la-liquidite?utm_source=mail&ref=x#plan',
    'La liquidité | Smart Money Technique | AOKnowledge',
    { h1: { textContent: '  La   liquidité ' } },
  )
  const cours = coursDepuisIndices(lireIndicesCours(doc))
  assert.deepEqual(cours, {
    plateforme: 'academie',
    formation: 'Smart Money Technique',
    lecon: 'La liquidité',
    url: 'https://aoknowledge.com/academie/smart-money-technique/la-liquidite',
  })
})

test('Académie : uuid de la leçon pris seulement s’il est exposé et valide', () => {
  const href = 'https://www.aoknowledge.com/academie/smart-money-technique/la-liquidite'
  const avec = fauxDocument(href, 'La liquidité | Smart Money Technique | AOKnowledge', {
    h1: { textContent: 'La liquidité' },
    '[data-lecon-id]': { attrs: { 'data-lecon-id': UUID.toUpperCase() } },
  })
  assert.equal(coursDepuisIndices(lireIndicesCours(avec))?.leconId, UUID)
  const faux = fauxDocument(href, 'x', { '[data-lecon-id]': { attrs: { 'data-lecon-id': 'pas-un-uuid' } } })
  assert.equal(coursDepuisIndices(lireIndicesCours(faux))?.leconId, undefined)
})

test('Académie : page encore en chargement ou illisible, le slug donne la leçon', () => {
  const href = 'https://aoknowledge.com/academie/serenite-financiere/le-budget-du-trader'
  const chargement = coursDepuisIndices(lireIndicesCours(fauxDocument(href, 'Leçon | Académie | AOKnowledge')))
  assert.equal(chargement?.lecon, 'Le budget du trader')
  assert.equal(chargement?.formation, undefined)
  assert.equal(coursDepuisIndices({ url: href })?.lecon, 'Le budget du trader')
})

test('Académie : les pages qui ne sont pas des leçons ne donnent rien', () => {
  for (const href of [
    'https://aoknowledge.com/academie',
    'https://aoknowledge.com/academie/smart-money-technique',
    'https://aoknowledge.com/academie/smart-money-technique/fin',
    'https://aoknowledge.com/academie/labo/chat',
    'https://aoknowledge.com/academie/replays-live-club/une-lecon',
    'https://aoknowledge.com/formation/smart-money-technique',
    'https://autre-site.com/academie/module/lecon',
  ]) {
    assert.equal(plateformeDuCours(href), null, href)
    assert.equal(coursDepuisIndices({ url: href, titreDoc: 'x' }), null, href)
  }
})

// ── Skool ───────────────────────────────────────────────────────────────────

test('Skool : cours et leçon lus dans __NEXT_DATA__, md gardé, suivi retiré', () => {
  const md = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
  const donnees = {
    props: { pageProps: { course: {
      course: { id: 'c0ffee', name: '9f3e2a1b', metadata: { title: 'Les bases du price action' } },
      children: [
        { course: { id: 'set1', metadata: { title: 'Partie 1' } }, children: [
          { course: { id: md, metadata: { title: 'Lire une bougie' } } },
        ] },
      ],
    } } },
  }
  const doc = fauxDocument(
    `https://www.skool.com/trading-club/classroom/9f3e2a1b?md=${md}&utm_campaign=x&fbclid=y`,
    'Trading Club',
    { '#__NEXT_DATA__': { textContent: JSON.stringify(donnees) }, h1: { textContent: 'Trading Club' } },
    [{ currentTime: 42.9, clientWidth: 800, clientHeight: 450 }],
  )
  assert.deepEqual(coursDepuisIndices(lireIndicesCours(doc)), {
    plateforme: 'skool',
    formation: 'Les bases du price action',
    lecon: 'Lire une bougie',
    url: `https://www.skool.com/trading-club/classroom/9f3e2a1b?md=${md}`,
    positionSec: 42,
  })
})

test('Skool : sans données lisibles, le titre de la page sert de leçon', () => {
  const doc = fauxDocument('https://www.skool.com/trading-club/classroom/9f3e2a1b', 'Module 1 · Trading Club')
  const cours = coursDepuisIndices(lireIndicesCours(doc))
  assert.equal(cours?.plateforme, 'skool')
  assert.equal(cours?.lecon, 'Module 1 · Trading Club')
  assert.equal(cours?.formation, undefined)
  assert.equal(plateformeDuCours('https://www.skool.com/trading-club/community'), null)
})

// ── YouTube ─────────────────────────────────────────────────────────────────

test('YouTube : titre, chaîne en formation, instant de la plus grande vidéo, v= seul gardé', () => {
  const doc = fauxDocument(
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=95s&si=abc&list=PL123&utm_source=x',
    '(3) Le vrai titre - YouTube',
    {
      'h1.ytd-watch-metadata yt-formatted-string': { textContent: 'Le vrai titre' },
      'ytd-watch-metadata #channel-name a': { textContent: 'Chaîne de trading' },
    },
    [
      { currentTime: 3, clientWidth: 160, clientHeight: 90 }, // aperçu au survol
      { currentTime: 95.8, clientWidth: 1280, clientHeight: 720 },
      { currentTime: 0, clientWidth: 1920, clientHeight: 1080 }, // pas commencée
    ],
  )
  assert.deepEqual(coursDepuisIndices(lireIndicesCours(doc)), {
    plateforme: 'youtube',
    formation: 'Chaîne de trading',
    lecon: 'Le vrai titre',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    positionSec: 95,
  })
})

test('YouTube : adresse courte et titre d’onglet seul', () => {
  const cours = coursDepuisIndices({ url: 'https://youtu.be/dQw4w9WgXcQ?si=xyz&t=12', titreDoc: '(12+) Une vidéo - YouTube' })
  assert.deepEqual(cours, { plateforme: 'youtube', lecon: 'Une vidéo', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })
  assert.equal(plateformeDuCours('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'youtube')
  assert.equal(plateformeDuCours('https://www.youtube.com/'), null)
  assert.equal(plateformeDuCours('https://www.youtube.com/@chaine/videos'), null)
})

// ── Rien ────────────────────────────────────────────────────────────────────

test('Rien : une page qui n’est pas un cours ne donne aucun champ', () => {
  for (const href of ['https://www.tradingview.com/chart/abc/', 'chrome://newtab/', 'pas une adresse', '']) {
    assert.equal(plateformeDuCours(href), null, href)
    assert.equal(coursDepuisIndices({ url: href, titreDoc: 'Un titre', h1: 'Un titre' }), null, href)
  }
  // Même avec une vidéo en cours : pas de plateforme reconnue, pas de cours
  const doc = fauxDocument('https://exemple.com/video', 'Vidéo', {}, [{ currentTime: 10, clientWidth: 1, clientHeight: 1 }])
  assert.equal(coursDepuisIndices(lireIndicesCours(doc)), null)
})

// ── Nettoyage des adresses ──────────────────────────────────────────────────

test('Nettoyage : utm_*, identifiants de clic et ancre retirés, le reste gardé', () => {
  assert.equal(
    nettoyerUrlCours('https://exemple.com/cours?id=4&utm_source=a&UTM_Medium=b&fbclid=c&gclid=d&si=e&t=30#chapitre'),
    'https://exemple.com/cours?id=4&t=30',
  )
  assert.equal(nettoyerUrlCours('https://exemple.com/cours'), 'https://exemple.com/cours')
  assert.equal(nettoyerUrlCours('https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=1m2s'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  assert.equal(nettoyerUrlCours('https://aoknowledge.com/academie/m/l?essai=1'), 'https://aoknowledge.com/academie/m/l')
  assert.equal(nettoyerUrlCours('pas une adresse'), 'pas une adresse')
})

// ── Rattacher une note à un cours à la main (1.14.0) ──
import { coursDepuisLien } from '../src/lib/cours.ts'

test('lien collé : YouTube reconnu, nettoyé, marqué manuel', () => {
  const c = coursDepuisLien('https://youtu.be/abcDEF12345?si=xyz&t=40', 'Episode 01')
  assert.equal(c?.plateforme, 'youtube')
  assert.equal(c?.url, 'https://www.youtube.com/watch?v=abcDEF12345')
  assert.equal(c?.lecon, 'Episode 01')
  assert.equal(c?.manuel, true)
})

test('lien collé : leçon de l Académie', () => {
  const c = coursDepuisLien('https://aoknowledge.com/academie/fondations/le-fvg?x=1', 'Ma note')
  assert.equal(c?.plateforme, 'academie')
  assert.equal(c?.url, 'https://aoknowledge.com/academie/fondations/le-fvg')
  assert.equal(c?.manuel, true)
})

test('lien collé : autre site, sans schéma', () => {
  const c = coursDepuisLien('mon-academie.fr/cours/3?utm_source=x', 'Cours 3')
  assert.equal(c?.plateforme, 'autre')
  assert.equal(c?.url, 'https://mon-academie.fr/cours/3')
  assert.equal(c?.lecon, 'Cours 3')
})

test('lien collé : pas une adresse web', () => {
  assert.equal(coursDepuisLien('', 'x'), null)
  assert.equal(coursDepuisLien('bonjour', 'x'), null)
  assert.equal(coursDepuisLien('javascript:alert(1)', 'x'), null)
})
