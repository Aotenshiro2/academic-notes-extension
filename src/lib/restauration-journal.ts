import storage from './storage'
import { pullFromJournal } from './sync'
import { notesARecuperer, type NoteReperee } from './restauration-regles.ts'
import type { AcademicNote, NoteFolder } from '@/types/academic'

// Récupérer les notes du compte depuis le Journal (07/12/2026, demande de
// Brice après le live : passé de Brave à Aside, il a cru ses notes perdues).
// Le geste existait dans l'écran Compte ; il est maintenant aussi proposé tout
// seul, après connexion, sur un Carnet vide ou presque. Une proposition, jamais
// une restauration silencieuse ; refusée, elle ne revient pas.

const CLE_REPONDUE = 'carnetRestaurationRepondue'

type Tirage = Awaited<ReturnType<typeof pullFromJournal>>

/** Le compte a-t-il déjà répondu (accepté, refusé, ou rien à reprendre) ? */
export async function dejaRepondu(userId: string): Promise<boolean> {
  try {
    const r = await chrome.storage.local.get(CLE_REPONDUE)
    return !!(r[CLE_REPONDUE] as Record<string, number> | undefined)?.[userId]
  } catch {
    return false
  }
}

export async function noterRepondu(userId: string): Promise<void> {
  try {
    const r = await chrome.storage.local.get(CLE_REPONDUE)
    const deja = (r[CLE_REPONDUE] as Record<string, number> | undefined) ?? {}
    await chrome.storage.local.set({ [CLE_REPONDUE]: { ...deja, [userId]: Date.now() } })
  } catch { /* rien */ }
}

/**
 * Ramène les dossiers puis les notes absentes d'ici, sans doublon.
 * `tirage` : ce que le Journal a déjà renvoyé (la proposition l'a lu), sinon on le relit.
 */
export async function restaurerDepuisJournal(
  notes: NoteReperee[], folders: NoteFolder[], tirage?: Tirage,
): Promise<{ imported: number; skipped: number; error?: string }> {
  const { notes: journalNotes, folders: journalFolders, error } = tirage ?? await pullFromJournal()
  if (error) return { imported: 0, skipped: 0, error }
  // Racines AVANT sous-dossiers : saveFolder refuse un parentId dont le parent
  // n'existe pas encore localement.
  const knownFolders = new Map(folders.map(f => [f.id, f]))
  const sortedFolders = [...(journalFolders ?? [])].sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0))
  for (const folder of sortedFolders) {
    const known = knownFolders.get(folder.id)
    if (!known) {
      await storage.saveFolder(folder)
    } else if ((known.parentId ?? null) !== (folder.parentId ?? null)) {
      // Hiérarchie changée côté journal (autre appareil) → répercuter
      await storage.saveFolder({ ...known, parentId: folder.parentId, ...(folder.formation ? { formation: true } : {}) })
    } else if (folder.formation && !known.formation) {
      // Réglé en formation sur un autre appareil : on le reprend, sans
      // jamais l'éteindre ici (le Journal peut ne pas le savoir encore)
      await storage.saveFolder({ ...known, formation: true })
    }
  }
  const nouvelles: AcademicNote[] = notesARecuperer(notes, journalNotes)
  for (const note of nouvelles) await storage.saveNote(note)
  return { imported: nouvelles.length, skipped: journalNotes.length - nouvelles.length }
}
