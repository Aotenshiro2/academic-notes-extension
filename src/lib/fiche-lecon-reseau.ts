// Les fiches de cours cachées : la partie qui demande la fiche au Journal
// (voir fiche-lecon.ts). Ne bloque jamais la capture : pas une leçon, pas
// connecté, pas de fiche, pas d'accès, limite atteinte, réseau lent = null, et
// la capture se fait comme avant, sans un mot (choix 5 A de Brice).
// Aucune permission nouvelle : le Journal est déjà appelé par la synchro.
import { getBearerToken } from './auth'
import { JOURNAL_API } from './sync'
import { detecterCours } from './cours-onglet'
import { prepareImageForStorage } from './image-utils'
import { adresseFiche, lireFiche, type FicheLecon } from './fiche-lecon'
import { cheminLeconAcademie } from './cours'

const DELAI_MS = 4000

async function avecDelai(url: string, init: RequestInit): Promise<Response | null> {
  const ctrl = new AbortController()
  const minuterie = setTimeout(() => ctrl.abort(), DELAI_MS)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } catch {
    return null
  } finally {
    clearTimeout(minuterie)
  }
}

function enDataUrl(blob: Blob): Promise<string | null> {
  return new Promise(resolve => {
    const r = new FileReader()
    r.onload = () => resolve(typeof r.result === 'string' ? r.result : null)
    r.onerror = () => resolve(null)
    r.readAsDataURL(blob)
  })
}

export interface FicheRecue extends FicheLecon {
  /** Les images de la fiche, déjà en data: pour la note (une note vit hors ligne). */
  imagesPretes: { content: string; alt: string }[]
}

/** La fiche de la leçon montrée à `urlPage`, ou null. */
export async function ficheDeLaPage(urlPage: string | undefined): Promise<FicheRecue | null> {
  if (!urlPage || !cheminLeconAcademie(urlPage)) return null
  const jeton = await getBearerToken().catch(() => null)
  if (!jeton) return null
  // L'id posé dans la page (meta aok:lecon-id) passe avant les slugs : une
  // leçon renommée garde sa fiche (choix 2 A+B).
  const cours = await detecterCours(urlPage).catch(() => undefined)
  const adresse = adresseFiche(JOURNAL_API, urlPage, cours?.leconId)
  if (!adresse) return null
  const entetes = { Authorization: `Bearer ${jeton}`, 'X-Extension-Source': 'trading-notes-extension' }
  const rep = await avecDelai(adresse, { headers: entetes })
  if (!rep || rep.status !== 200) return null
  const fiche = lireFiche(await rep.json().catch(() => null))
  if (!fiche) return null
  const imagesPretes: { content: string; alt: string }[] = []
  for (const img of fiche.images) {
    const r = await avecDelai(img.url, { headers: entetes })
    if (!r?.ok) continue
    const brut = await enDataUrl(await r.blob())
    if (!brut || !brut.startsWith('data:image/')) continue
    imagesPretes.push({ content: await prepareImageForStorage(brut), alt: img.alt })
  }
  return { ...fiche, imagesPretes }
}
