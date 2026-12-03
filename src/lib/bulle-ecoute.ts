// La bulle propose « Écouter » au démarrage d'une vidéo (1.14.0, #294642).
//
// Retour d'un membre : « pourquoi ça ne se propose pas automatiquement quand
// je lance une vidéo ? ». Option A validée par Brice : quand la lecture d'une
// vidéo commence, la bulle du Carnet (la même que « Ouvrir le Carnet », en bas
// à droite) propose « Écouter cette vidéo avec le Carnet ? ». Un clic ouvre
// le panneau et lance l'écoute habituelle (avertissement compris) pour CETTE
// vidéo : le service worker ouvre le panneau pendant le geste et lui confie
// la demande (lib/demandes-panneau, type « ecoute »).
// - Une fois par vidéo : par videoId sur YouTube, sinon par adresse.
// - Pas si le panneau est déjà ouvert dans la fenêtre (le bouton y est).
// - Pas sur une vidéo courte ou muette (publicité, gif vidéo) : DUREE_MIN_S.
// - Partout, sauf les sites retirés par « Ne plus proposer ici » et les
//   plateformes de trading de la bulle (liste de départ et liste du membre).
// - Le cadre du haut seulement : l'écoute refuse les vidéos dans un cadre.
// - Aucune permission nouvelle : le content script tourne déjà partout.
//
// Qui fait quoi :
// - le content script (content/bulle-carnet-ui.ts) écoute les « playing »
//   de la page, lit les réglages dans chrome.storage.local et ne réveille le
//   service worker que pour une vidéo qui peut convenir. Script classique, il
//   garde une copie de `dureeSuffisante`, comparée dans tests/bulle-ecoute.test.ts ;
// - le service worker décide (réglages, plateformes, une fois par vidéo,
//   panneau fermé), traduit, ouvre le panneau sur le clic, retire un site ;
// - les réglages (components/BulleReglages.tsx) lisent et écrivent CLE_BULLE_ECOUTE.

import { SITES_BULLE_DEFAUT, hoteDansListe, normaliserHote } from './bulle-carnet.ts'

/** chrome.storage.local : { actif, retires } */
export const CLE_BULLE_ECOUTE = 'bulleEcoute'
/** chrome.storage.local : les vidéos déjà proposées (clés de `cleVideo`) */
export const CLE_BULLE_ECOUTE_VUES = 'bulleEcouteVues'

/**
 * Durée minimale, en secondes. Une minute : les publicités (pré-roll YouTube
 * de 6 à 30 s, la plupart des formats sociaux sous 60 s), les gifs vidéo et
 * les aperçus au survol restent dessous ; un cours, une analyse de marché ou
 * un replay sont au-dessus. Un direct (durée infinie) passe.
 */
export const DUREE_MIN_S = 60

/** Au-delà, les plus anciennes vidéos vues sont oubliées. */
export const MAX_VUES = 500

export interface ReglagesEcoute {
  actif: boolean
  /** Sites retirés par « Ne plus proposer ici » ; un site couvre ses sous-domaines. */
  retires: string[]
}

export function reglagesEcouteDefaut(): ReglagesEcoute {
  return { actif: true, retires: [] }
}

/** Ce qui est stocké, relu prudemment. Rien de stocké : allumé, aucun site retiré. */
export function lireReglagesEcoute(brut: unknown): ReglagesEcoute {
  if (!brut || typeof brut !== 'object') return reglagesEcouteDefaut()
  const r = brut as { actif?: unknown; retires?: unknown }
  const retires = Array.isArray(r.retires)
    ? [...new Set(r.retires.map(s => (typeof s === 'string' ? normaliserHote(s) : null)).filter((s): s is string => !!s))]
    : []
  return { actif: r.actif !== false, retires }
}

/** « Ne plus proposer ici » : le site de la page rejoint les retirés. */
export function retirerSiteEcoute(r: ReglagesEcoute, hostname: string): ReglagesEcoute {
  const h = normaliserHote(hostname)
  if (!h || hoteDansListe(h, r.retires)) return r
  return { ...r, retires: [...r.retires, h] }
}

/** Depuis les réglages : le site revient. */
export function remettreSiteEcoute(r: ReglagesEcoute, hote: string): ReglagesEcoute {
  return { ...r, retires: r.retires.filter(s => s !== hote) }
}

/** Assez longue pour être proposée ? NaN (durée pas encore connue) : non. */
export function dureeSuffisante(duree: unknown): boolean {
  if (typeof duree !== 'number' || Number.isNaN(duree)) return false
  return duree === Infinity || duree >= DUREE_MIN_S
}

/** Une plateforme de trading : celles de départ de la bulle, et celles que le membre y a mises. */
export function surUnePlateforme(hostname: string, sitesBulle: string[]): boolean {
  return hoteDansListe(hostname, SITES_BULLE_DEFAUT.map(s => s.hote)) || hoteDansListe(hostname, sitesBulle)
}

const ID_YOUTUBE = /^[A-Za-z0-9_-]{6,}$/
const SUIVI = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|si|feature)$/i

/**
 * La vidéo, pour « une fois par vidéo » : « yt:<videoId> » sur YouTube
 * (watch, shorts, live, embed, youtu.be), sinon l'adresse sans ancre ni
 * paramètres de suivi. null : adresse illisible ou pas http(s).
 */
export function cleVideo(url: string): string | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  const hote = normaliserHote(u.hostname)
  if (!hote) return null
  let id: string | null = null
  if (hote === 'youtu.be') id = u.pathname.split('/')[1] ?? null
  else if (hote === 'youtube.com' || hote.endsWith('.youtube.com') || hote === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v')
    else id = /^\/(shorts|live|embed)\/([^/?#]+)/.exec(u.pathname)?.[2] ?? null
  }
  if (id && ID_YOUTUBE.test(id)) return `yt:${id}`
  const params = [...u.searchParams.entries()].filter(([k]) => !SUIVI.test(k))
  const recherche = params.length ? '?' + new URLSearchParams(params).toString() : ''
  return `${hote}${u.pathname}${recherche}`
}

function lireVues(brut: unknown): string[] {
  return Array.isArray(brut) ? brut.filter((s): s is string => typeof s === 'string') : []
}

export function videoDejaProposee(brut: unknown, cle: string): boolean {
  return lireVues(brut).includes(cle)
}

/** Ajoute la vidéo, en gardant les plus récentes. */
export function marquerVideo(brut: unknown, cle: string, max = MAX_VUES): string[] {
  return [...lireVues(brut).filter(s => s !== cle), cle].slice(-max)
}

export interface EntreeDecisionEcoute {
  url: string
  duree: unknown
  reglages: ReglagesEcoute
  /** La liste de la bulle « Ouvrir le Carnet » : ses sites sont des plateformes */
  sitesBulle: string[]
  vues: unknown
}

/**
 * La décision du service worker, hors panneau (vérifié à part) : la clé de
 * la vidéo à marquer, ou null pour ne rien proposer.
 */
export function decisionEcoute(d: EntreeDecisionEcoute): string | null {
  if (!d.reglages.actif || !dureeSuffisante(d.duree)) return null
  let hote = ''
  try { hote = new URL(d.url).hostname } catch { return null }
  if (surUnePlateforme(hote, d.sitesBulle) || hoteDansListe(hote, d.reglages.retires)) return null
  const cle = cleVideo(d.url)
  if (!cle || videoDejaProposee(d.vues, cle)) return null
  return cle
}
