// Comment un bloc texte s'affiche dans la note (11/12/2026, retour Brice).
//
// Deux affichages cohabitent, chacun selon l'usage :
// - la TUILE compacte (à la Claude) pour le texte que l'élève colle lui-même :
//   il sait ce qu'elle contient, une petite carte repliée ne le gêne pas ;
// - la CARTE pleine largeur (à la ChatGPT) pour ce que le Carnet produit
//   (capture intelligente, capture de page ou de sélection, transcription,
//   étude de la note, réponse du mentor) et pour le texte en tête d'une note
//   de cours : on voit le contenu tout de suite, quelques lignes puis un
//   fondu, « Agrandir » le déplie, un clic dans le texte le modifie.
//
// Partie pure (aucun DOM) : testée dans tests/presentation-bloc.test.ts.

import type { NoteMessage } from '../types/academic'

/** Au-delà de ce nombre de caractères de texte brut, un bloc est « long ». */
export const SEUIL_TEXTE_LONG = 800

/** L'en-tête du bloc écrit par « Étude de la note » (lib/outils-note.ts). */
export const TITRE_ETUDE = 'Étude de la note'

/** Tag des réponses du mentor (lib/note-mentorat.ts). */
const TAG_MENTOR = 'mentor'

type BlocLu = Pick<NoteMessage, 'type' | 'content' | 'tags' | 'metadata'>

export type PresentationBloc =
  /** Bloc court : affiché tel quel, en entier */
  | 'normal'
  /** Fiche de cours d'une leçon : jamais repliée, son propre habillage */
  | 'fiche'
  /** Long texte produit par le Carnet ou en tête d'un cours : carte à la ChatGPT */
  | 'carte'
  /** Long texte collé par l'élève : tuile compacte à la Claude */
  | 'tuile'

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' }

/** Texte brut d'un HTML de bloc, sans DOM (balises retirées, entités courantes décodées). */
export function texteBrut(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/h\d|hr)[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => ENTITES[e] ?? '')
    .replace(/[ \t]+\n/g, '\n')
    .trim()
}

/**
 * Le titre posé en tête du HTML (premier paragraphe fait d'un seul <strong>,
 * éventuellement précédé d'un trait <hr>), ou null. C'est la forme de
 * « Étude de la note » et du séparateur « Capture : … ». La carte l'affiche
 * dans son en-tête et masque ce premier paragraphe hors édition.
 */
export function titreEnTete(html: string): string | null {
  const m = /^\s*(?:<hr\s*\/?>\s*)?<p>\s*<strong>([^<]{1,160})<\/strong>\s*<\/p>/i.exec(html)
  if (!m) return null
  const titre = texteBrut(m[1]).trim()
  return titre || null
}

/**
 * Vrai si le bloc a été produit par le Carnet, pas collé ni tapé par l'élève.
 *
 * Depuis le 11/12/2026, le Carnet le dit lui-même : `metadata.origine`
 * vaut 'carnet' sur les blocs de capture. Pour les notes plus anciennes, on
 * reconnaît ce qui se reconnaît sans ambiguïté : les rôles de capture
 * intelligente, l'en-tête « Étude de la note », la transcription d'une vidéo
 * et les réponses du mentor. Une ancienne capture de page sans marque reste
 * indiscernable d'un collage : elle garde la tuile.
 */
export function estTexteDuCarnet(message: BlocLu): boolean {
  if (message.type !== 'text') return false
  const meta = message.metadata
  if (meta?.origine === 'carnet') return true
  if (meta?.bloc === 'points-cles' || meta?.bloc === 'resume' || meta?.bloc === 'fiche-lecon') return true
  if (message.tags?.includes(TAG_MENTOR)) return true
  if (titreEnTete(message.content) === TITRE_ETUDE) return true
  // La transcription YouTube s'ouvre sur « Transcription (…) » en gras.
  if (/^\s*(?:<[^>]+>\s*)*<strong>\s*Transcription\b/i.test(message.content)) return true
  return false
}

/**
 * L'affichage d'un bloc texte.
 * @param longueur nombre de caractères du texte brut
 * @param enTeteDeCours le bloc est le premier texte d'une note de cours
 */
export function presentationBloc(message: BlocLu, longueur: number, enTeteDeCours = false): PresentationBloc {
  if (message.metadata?.bloc === 'fiche-lecon') return 'fiche'
  if (message.type !== 'text' || longueur <= SEUIL_TEXTE_LONG) return 'normal'
  if (enTeteDeCours || estTexteDuCarnet(message)) return 'carte'
  return 'tuile'
}

/**
 * L'id du texte principal en tête d'une note de cours (note qui porte
 * `cours`, posé à la première capture par lib/cours.ts) : le premier bloc
 * texte du fil. Null hors note de cours, ou si ce premier texte est la fiche
 * de la leçon (qui a déjà son propre habillage).
 */
export function idTexteEnTeteDeCours(
  note: { cours?: unknown; messages?: Pick<NoteMessage, 'id' | 'type' | 'metadata'>[] } | null | undefined,
): string | null {
  if (!note?.cours) return null
  const premier = (note.messages ?? []).find(m => m.type === 'text')
  if (!premier || premier.metadata?.bloc === 'fiche-lecon') return null
  return premier.id
}
