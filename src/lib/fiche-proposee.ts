// La fiche de cours proposée en tête de note (Brice, 11/12/2026).
//
// La fiche cachée d'une leçon n'arrivait que par la capture intelligente. Une
// note prise autrement sur la leçon (capture de page, texte, collage) ne la
// montrait jamais. Toute note dont l'adresse est une leçon de l'Académie, et
// qui n'a pas encore sa fiche, la demande une fois : si elle existe, une carte
// dorée la propose en haut de la note, et un clic la pose EN TÊTE.
// Ce module ne touche ni au réseau ni à chrome : testé par
// tests/fiche-proposee.test.ts (node --test).
import { cheminLeconAcademie } from './cours.ts'

/** La leçon d'une adresse (« module/lecon »), null hors leçon. */
export function cleLecon(url: string | undefined): string | null {
  const c = url ? cheminLeconAcademie(url) : null
  return c ? `${c.module}/${c.lecon}` : null
}

type BlocLeger = { id: string; metadata?: { bloc?: string } }

/** La note porte-t-elle déjà une fiche de leçon ? */
export function noteAFiche(messages: BlocLeger[] | undefined): boolean {
  return (messages ?? []).some(m => m.metadata?.bloc === 'fiche-lecon')
}

/** Une fiche absente n'est redemandée qu'après ce délai (une fiche s'écrit
 *  rarement, et chaque demande servie compte dans le forfait). */
export const ABSENTE_PENDANT_MS = 6 * 60 * 60 * 1000

export function absenteEncore(le: number | undefined, maintenant: number): boolean {
  return typeof le === 'number' && maintenant - le < ABSENTE_PENDANT_MS
}

/** Les blocs `ids` passent en tête, dans leur ordre ; les autres gardent le leur. */
export function blocsEnTete<T extends { id: string }>(messages: T[], ids: string[]): T[] {
  const tete = ids.map(id => messages.find(m => m.id === id)).filter((m): m is T => Boolean(m))
  return [...tete, ...messages.filter(m => !ids.includes(m.id))]
}
