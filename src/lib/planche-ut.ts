// Les captures d'UT rangées dans la note (04/12/2026, modèle : le journal
// Notion d'Adrien, une page par étape du top-down, un bandeau de couleur par
// UT et deux ou trois captures dessous). Pur, sans chrome ni React : testé par
// tests/planche-ut.test.ts (node --test).
//
// Rien n'est migré : une note garde ses blocs à plat, dans l'ordre où ils sont
// arrivés, et c'est l'affichage qui les range. Une suite de blocs `captureUT`
// qui se suivent dans le fil forme une « planche » ; dans la planche, les
// blocs se rangent par étape de routine (s'ils en portent une), puis par UT,
// de la plus grande à la plus petite. La ligne de texte écrite sous un bandeau
// est un bloc `text` ordinaire (marqué `metadata.ligneUT`) : il part au Journal
// et à l'export comme n'importe quel texte, rien ne casse la synchronisation.

import type { NoteMessage } from '../types/academic'
import { nomUT } from './captures-ut.ts'

/** La famille d'une UT : elle donne la couleur du bandeau. */
export type FamilleUT = 'mois' | 'semaine' | 'jour' | 'heures' | 'minutes' | 'secondes' | 'autre'

const SECONDES = { s: 1, m: 60, h: 3600, D: 86_400, W: 604_800, M: 2_592_000 } as const

/** La durée d'une UT en secondes, pour les ranger : '4h' -> 14400. null si la forme n'est pas reconnue. */
export function dureeUT(norme: string | null | undefined): number | null {
  const m = /^(\d*)([smhDWM])$/.exec(norme ?? '')
  if (!m) return null
  const n = m[1] ? Number(m[1]) : 1
  if (!Number.isFinite(n) || n <= 0) return null
  return n * SECONDES[m[2] as keyof typeof SECONDES]
}

export function familleUT(norme: string | null | undefined): FamilleUT {
  const m = /^(\d*)([smhDWM])$/.exec(norme ?? '')
  if (!m || !dureeUT(norme)) return 'autre'
  switch (m[2]) {
    case 'M': return 'mois'
    case 'W': return 'semaine'
    case 'D': return 'jour'
    case 'h': return 'heures'
    case 'm': return 'minutes'
    default: return 'secondes'
  }
}

/**
 * Ordre du top-down : la plus grande UT d'abord (MN, W, D, H4, H2, H1, M30,
 * M15, M5, M1...). Une UT illisible (capture de disposition, page ouverte)
 * va après les autres. Comparateur pour `sort`.
 */
export function comparerUT(a: string | null | undefined, b: string | null | undefined): number {
  const da = dureeUT(a)
  const db = dureeUT(b)
  if (da === null && db === null) return 0
  if (da === null) return 1
  if (db === null) return -1
  return db - da
}

/** Le bloc fait-il partie d'une planche d'UT (capture ou ligne sous un bandeau) ? */
export function estDeLaPlanche(m: Pick<NoteMessage, 'captureUT' | 'type'>): boolean {
  return m.captureUT === true && m.type !== 'meta'
}

/** Le bloc est-il la ligne de texte écrite sous un bandeau ? */
export function estLigneUT(m: Pick<NoteMessage, 'type' | 'metadata'>): boolean {
  return m.type === 'text' && m.metadata?.ligneUT === true
}

export type MorceauFil<M> = { type: 'bloc'; message: M } | { type: 'planche'; messages: M[] }

/**
 * Le fil découpé : les blocs ordinaires un à un, et chaque suite de blocs de
 * planche qui se suivent en une seule planche. Une planche faite seulement de
 * lignes (captures supprimées) reste une planche : la ligne garde son bandeau.
 */
export function decouperFil<M extends Pick<NoteMessage, 'captureUT' | 'type'>>(messages: M[]): MorceauFil<M>[] {
  const morceaux: MorceauFil<M>[] = []
  for (const m of messages) {
    if (!estDeLaPlanche(m)) { morceaux.push({ type: 'bloc', message: m }); continue }
    const dernier = morceaux[morceaux.length - 1]
    if (dernier?.type === 'planche') dernier.messages.push(m)
    else morceaux.push({ type: 'planche', messages: [m] })
  }
  return morceaux
}

export interface GroupeUT<M> {
  /** La clé du bandeau dans sa section : l'UT normalisée, ou '' si elle n'est pas lisible. */
  cle: string
  uniteTemps: string | null
  /** « H4 », ou null (le composant dit « Disposition » ou « Page »). */
  nom: string | null
  famille: FamilleUT
  /** Les captures sous le bandeau, dans l'ordre où elles sont arrivées. */
  images: M[]
  /** La ligne de texte sous le bandeau, s'il y en a une. */
  ligne: M | null
}

export interface SectionPlanche<M> {
  /** Le nom de l'étape de routine (« Structure »), ou null pour des captures hors routine. */
  etape: string | null
  groupes: GroupeUT<M>[]
}

type BlocPlanche = Pick<NoteMessage, 'type' | 'uniteTemps' | 'etapeRoutine' | 'metadata' | 'captureUT'>

/**
 * La planche rangée : une section par étape (dans l'ordre où les étapes sont
 * arrivées dans la note ; les captures hors routine forment une section sans
 * titre), et dans chaque section un groupe par UT, de la plus grande à la plus
 * petite. Une seconde capture de la même UT va sous le même bandeau.
 */
export function rangerPlanche<M extends BlocPlanche>(messages: M[]): SectionPlanche<M>[] {
  const sections: SectionPlanche<M>[] = []
  for (const m of messages) {
    if (!estDeLaPlanche(m)) continue
    const etape = m.etapeRoutine?.trim() || null
    let section = sections.find(s => s.etape === etape)
    if (!section) { section = { etape, groupes: [] }; sections.push(section) }
    const uniteTemps = m.uniteTemps ?? null
    const cle = uniteTemps && dureeUT(uniteTemps) ? uniteTemps : ''
    let groupe = section.groupes.find(g => g.cle === cle)
    if (!groupe) {
      groupe = { cle, uniteTemps: cle || null, nom: cle ? nomUT(cle) : null, famille: familleUT(cle), images: [], ligne: null }
      section.groupes.push(groupe)
    }
    if (estLigneUT(m)) { if (!groupe.ligne) groupe.ligne = m }
    else groupe.images.push(m)
  }
  for (const s of sections) s.groupes.sort((a, b) => comparerUT(a.uniteTemps, b.uniteTemps))
  return sections
}

/**
 * La ligne sous un bandeau : écrite en texte simple par le membre, rangée
 * comme du HTML (les blocs texte du Carnet le sont). Échappée à l'écriture,
 * relue en texte simple.
 */
export function ligneVersHtml(texte: string): string {
  return texte.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function ligneDepuisHtml(html: string | null | undefined): string {
  return (html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .trim()
}
