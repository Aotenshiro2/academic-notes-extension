// De quel cours vient une note (Journal d'Études 0.2, le cahier de cours).
//
// La partie pure : reconnaître une leçon de l'Académie AOK, une leçon d'un
// classroom Skool ou une vidéo YouTube à partir de l'adresse de l'onglet et de
// quelques indices lus dans la page, et nettoyer l'adresse des paramètres de
// suivi. Le Journal marche avec n'importe quelle formation ; un élève de
// l'Académie a juste plus d'infos. Rien de reconnu = pas de champ `cours`, et
// la note part exactement comme avant.

export type PlateformeCours = 'academie' | 'skool' | 'youtube' | 'autre'

/** Le cours d'où vient une note, posé à la première capture, jamais réécrit. */
export interface CoursNote {
  plateforme: PlateformeCours
  /** Module de l'Académie, cours Skool, chaîne YouTube */
  formation?: string
  /** Titre de la leçon ou de la vidéo */
  lecon: string
  /** Adresse de la leçon sans paramètres de suivi */
  url: string
  /** uuid de `academie_lecons`, seulement si la page l'expose */
  leconId?: string
  /** Instant de la vidéo à la capture, en secondes entières */
  positionSec?: number
  /** Rattaché à la main par le membre (1.14.0), pas lu dans la page : seul
   *  ce cours-là peut être remplacé ou retiré ensuite. */
  manuel?: boolean
}

/** Ce que la page dit d'elle-même, lu par `lireIndicesCours` dans l'onglet. */
export interface IndicesPage {
  url: string
  titreDoc: string
  h1: string
  ytTitre: string
  ytChaine: string
  leconId: string
  skoolFormation: string
  skoolLecon: string
  positionSec?: number
}

// ── Adresses ────────────────────────────────────────────────────────────────

const HOTES_ACADEMIE = new Set(['aoknowledge.com', 'www.aoknowledge.com'])

/** Pages de l'Académie à deux segments qui ne sont PAS des leçons
 *  (routes de `v3/src/App.tsx` du site, et `/academie/:module/fin`). */
const ACADEMIE_HORS_LECON = new Set([
  'a-propos', 'lives', 'membres', 'labo', 'classement', 'chat', 'annonces',
  'recherche', 'billets', 'essai', 'replays-live-club',
])

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function lireUrl(url: string): URL | null {
  try { return new URL(url) } catch { return null }
}

function estYoutube(h: string): boolean {
  return h === 'youtu.be' || h === 'youtube.com' || h.endsWith('.youtube.com')
}

function estSkool(h: string): boolean {
  return h === 'skool.com' || h.endsWith('.skool.com')
}

/** Identifiant de la vidéo YouTube (watch?v=, youtu.be/, /shorts/, /live/) */
export function idVideoYoutube(url: string): string | null {
  const u = lireUrl(url)
  if (!u || !estYoutube(u.hostname)) return null
  const valide = (id: string | null | undefined) => (id && /^[\w-]{6,20}$/.test(id) ? id : null)
  if (u.hostname === 'youtu.be') return valide(u.pathname.split('/')[1])
  if (u.pathname === '/watch') return valide(u.searchParams.get('v'))
  const m = u.pathname.match(/^\/(?:shorts|live|embed)\/([^/?#]+)/)
  return valide(m?.[1])
}

/** Module et leçon d'une adresse de leçon de l'Académie, null sinon */
export function cheminLeconAcademie(url: string): { module: string; lecon: string } | null {
  const u = lireUrl(url)
  if (!u || !HOTES_ACADEMIE.has(u.hostname)) return null
  const m = u.pathname.match(/^\/academie\/([^/]+)\/([^/]+)\/?$/)
  if (!m) return null
  const [, module, lecon] = m
  if (ACADEMIE_HORS_LECON.has(module) || lecon === 'fin') return null
  if (!SLUG.test(module) || !SLUG.test(lecon)) return null
  return { module, lecon }
}

/** Communauté, cours et leçon (md) d'une adresse de classroom Skool, null sinon */
export function cheminSkool(url: string): { communaute: string; cours: string; md: string | null } | null {
  const u = lireUrl(url)
  if (!u || !estSkool(u.hostname)) return null
  const m = u.pathname.match(/^\/([^/]+)\/classroom\/([^/]+)\/?$/)
  if (!m) return null
  return { communaute: m[1], cours: m[2], md: u.searchParams.get('md') }
}

/** La plateforme de cours que l'adresse désigne, sans lire la page */
export function plateformeDuCours(url: string): Exclude<PlateformeCours, 'autre'> | null {
  if (cheminLeconAcademie(url)) return 'academie'
  if (cheminSkool(url)) return 'skool'
  if (idVideoYoutube(url)) return 'youtube'
  return null
}

const PARAMS_SUIVI = new Set([
  'si', 'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid',
  'igshid', 'mc_cid', 'mc_eid', '_hsenc', '_hsmi', 'ref_src', 'mkt_tok',
])

/**
 * L'adresse sans ce qui sert à pister le clic. YouTube : seul `v=` reste (le
 * `t=` est retiré, l'instant part dans `positionSec`). Académie : ni requête
 * ni ancre. Skool et le reste : les `utm_*` et identifiants de clic partent,
 * le reste (le `md=` de la leçon Skool) est gardé ; l'ancre part.
 */
export function nettoyerUrlCours(url: string): string {
  const u = lireUrl(url)
  if (!u) return url
  const idYt = idVideoYoutube(url)
  if (idYt) return `https://www.youtube.com/watch?v=${idYt}`
  u.hash = ''
  if (HOTES_ACADEMIE.has(u.hostname)) {
    u.search = ''
    return u.toString()
  }
  for (const cle of [...u.searchParams.keys()]) {
    if (/^utm_/i.test(cle) || PARAMS_SUIVI.has(cle.toLowerCase())) u.searchParams.delete(cle)
  }
  return u.toString()
}

// ── Lecture de la page ──────────────────────────────────────────────────────

/**
 * Lue DANS l'onglet par `chrome.scripting.executeScript` : la fonction est
 * sérialisée, elle ne doit rien utiliser hors d'elle-même (aucun import, aucune
 * constante du module). `d` n'est passé que par les tests.
 */
export function lireIndicesCours(d?: Document): IndicesPage {
  const doc = d ?? document
  const propre = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim()
  const texte = (sel: string) => propre(doc.querySelector(sel)?.textContent)
  const attr = (sel: string, a: string) => propre(doc.querySelector(sel)?.getAttribute(a))
  const url = doc.location?.href ?? ''

  // L'instant de la vidéo principale : la plus grande qui a commencé
  let positionSec: number | undefined
  let surface = -1
  for (const v of Array.from(doc.querySelectorAll('video')) as HTMLVideoElement[]) {
    const t = Number(v.currentTime)
    if (!Number.isFinite(t) || t <= 0) continue
    const s = (v.clientWidth || 0) * (v.clientHeight || 0)
    if (s > surface) { surface = s; positionSec = Math.floor(t) }
  }

  // Skool : les titres du cours et de la leçon (md) sont dans __NEXT_DATA__
  let skoolFormation = ''
  let skoolLecon = ''
  let hote = ''
  try { hote = new URL(url).hostname } catch { /* adresse illisible */ }
  if (hote === 'skool.com' || hote.endsWith('.skool.com')) {
    try {
      const u = new URL(url)
      const morceaux = u.pathname.split('/').filter(Boolean)
      const coursSlug = morceaux[1] === 'classroom' ? morceaux[2] ?? '' : ''
      const md = u.searchParams.get('md') ?? ''
      const brut = doc.querySelector('#__NEXT_DATA__')?.textContent
      if (brut) {
        const titreDe = (o: Record<string, unknown>): string => {
          const meta = o.metadata as Record<string, unknown> | undefined
          const t = (meta && typeof meta.title === 'string' ? meta.title : '') || (typeof o.title === 'string' ? o.title : '')
          return propre(t)
        }
        const pile: unknown[] = [JSON.parse(brut)]
        let vus = 0
        while (pile.length && vus < 200_000 && !(skoolLecon && skoolFormation)) {
          const n = pile.pop()
          vus++
          if (!n || typeof n !== 'object') continue
          if (Array.isArray(n)) { for (const x of n) pile.push(x); continue }
          const o = n as Record<string, unknown>
          if (md && !skoolLecon && o.id === md) skoolLecon = titreDe(o)
          if (coursSlug && !skoolFormation && (o.name === coursSlug || o.id === coursSlug)) skoolFormation = titreDe(o)
          for (const k in o) pile.push(o[k])
        }
      }
    } catch { /* données Skool illisibles : le titre de la page servira */ }
  }

  return {
    url,
    titreDoc: propre(doc.title),
    h1: texte('h1'),
    ytTitre: texte('h1.ytd-watch-metadata yt-formatted-string') || texte('h1.ytd-watch-metadata'),
    ytChaine: texte('ytd-watch-metadata #channel-name a') || texte('#owner #channel-name a')
      || attr('span[itemprop="author"] link[itemprop="name"]', 'content'),
    leconId: attr('[data-lecon-id]', 'data-lecon-id') || attr('meta[name="aok:lecon-id"]', 'content'),
    skoolFormation,
    skoolLecon,
    positionSec,
  }
}

// ── Assemblage ──────────────────────────────────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function slugEnTitre(slug: string): string {
  const t = slug.replace(/-/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Titre d'onglet YouTube sans « (3) » de notifications ni « - YouTube » */
function titreYoutube(t: string): string {
  return t.replace(/^\(\d+\+?\)\s*/, '').replace(/\s*-\s*YouTube\s*$/i, '').trim()
}

/**
 * Le cours d'après l'adresse et les indices de la page. `indices` peut être
 * réduit à l'adresse et au titre de l'onglet (page illisible) : on rend alors
 * ce que l'adresse seule permet. null = pas un cours.
 */
export function coursDepuisIndices(indices: Partial<IndicesPage> & { url: string }): CoursNote | null {
  const url = indices.url
  const plateforme = plateformeDuCours(url)
  if (!plateforme) return null
  const titreDoc = (indices.titreDoc ?? '').trim()
  const h1 = (indices.h1 ?? '').trim()
  const pos = indices.positionSec
  const positionSec = typeof pos === 'number' && Number.isFinite(pos) && pos > 0 ? Math.floor(pos) : undefined
  const base = { url: nettoyerUrlCours(url), ...(positionSec !== undefined ? { positionSec } : {}) }

  if (plateforme === 'academie') {
    const chemin = cheminLeconAcademie(url)!
    // Titre de la page de leçon : « Leçon | Module | AOKnowledge »
    const parts = titreDoc.split(' | ').map(s => s.trim())
    const parTitre = parts.length >= 3 && parts[0] !== 'Leçon' ? parts[0] : ''
    const formation = parts.length >= 3 && parts[1] !== 'Académie' ? parts[1] : ''
    const leconId = (indices.leconId ?? '').trim()
    return {
      plateforme,
      ...(formation ? { formation } : {}),
      lecon: h1 || parTitre || slugEnTitre(chemin.lecon),
      ...base,
      ...(UUID.test(leconId) ? { leconId: leconId.toLowerCase() } : {}),
    }
  }

  if (plateforme === 'skool') {
    const formation = (indices.skoolFormation ?? '').trim()
    const lecon = (indices.skoolLecon ?? '').trim() || h1 || titreDoc
    if (!lecon) return null
    return { plateforme, ...(formation ? { formation } : {}), lecon, ...base }
  }

  // YouTube
  const lecon = (indices.ytTitre ?? '').trim() || titreYoutube(titreDoc)
  if (!lecon) return null
  const chaine = (indices.ytChaine ?? '').trim()
  return { plateforme, ...(chaine ? { formation: chaine } : {}), lecon, ...base }
}

/**
 * Le cours d'un lien collé par le membre pour rattacher une note (1.14.0) :
 * une leçon de l'Académie, une vidéo YouTube, une leçon Skool, ou n'importe
 * quelle adresse web (« autre »). `titre` sert de leçon quand l'adresse seule
 * ne la donne pas. null = ce n'est pas une adresse web.
 */
export function coursDepuisLien(lien: string, titre: string): CoursNote | null {
  const brut = lien.trim()
  if (!brut) return null
  const avecSchema = /^https?:\/\//i.test(brut) ? brut : `https://${brut}`
  const u = lireUrl(avecSchema)
  if (!u || !/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null
  const reconnu = coursDepuisIndices({ url: u.toString(), titreDoc: titre })
  if (reconnu) return { ...reconnu, manuel: true }
  return { plateforme: 'autre', lecon: titre.trim() || u.hostname, url: nettoyerUrlCours(u.toString()), manuel: true }
}
