// Récupérer les notes du compte depuis le Journal : les règles, sans chrome ni réseau.

/** Au-delà, le Carnet n'est plus « presque vide » : on ne propose rien. */
export const SEUIL_CARNET_PRESQUE_VIDE = 10

export type NoteReperee = { id: string; url?: string | null }
/** Les notes du Journal absentes d'ici (même id, ou même adresse : déjà là). */
export function notesARecuperer<T extends NoteReperee>(locales: NoteReperee[], journal: T[]): T[] {
  const ids = new Set(locales.map(n => n.id))
  const urls = new Set(locales.map(n => n.url).filter(Boolean))
  return journal.filter(n => !ids.has(n.id) && !(n.url && urls.has(n.url)))
}

/** Faut-il chercher s'il y a quelque chose à proposer ? */
export function chercherAProposer(o: { connecte: boolean | null; notesChargees: boolean; nbLocales: number; dejaRepondu: boolean }): boolean {
  return o.connecte === true && o.notesChargees && o.nbLocales <= SEUIL_CARNET_PRESQUE_VIDE && !o.dejaRepondu
}
