// Règles pures de la rangée d'outils de la note (« Poser un DOL », « Lancer un
// warmup », « Approfondir »), sorties de sidepanel/App.tsx en 1.8.15 pour que
// le panneau latéral et le plein écran partagent EXACTEMENT les mêmes gestes.
// Aucun accès au stockage ni au réseau ici : le composant OutilsNoteRangee
// relit la note fraîche, applique ces fonctions, puis enregistre.
import type { AcademicNote, DolLevel } from '../types/academic'

/** Les façons d'approfondir une note, proposées par le menu du bouton
 *  « Approfondir » (Brice, 11/12/2026) : le clic ne lance plus rien tout seul.
 *  - `tout` : le comportement d'avant (étude du texte, puis lecture des captures) ;
 *  - `texte` : l'étude du texte seule ;
 *  - `captures` : la lecture des captures jamais lues, seule ;
 *  - `ia` : le panneau « Analyser » de l'en-tête (IA personnelle ou mentor). */
export type ChoixApprofondir = 'tout' | 'texte' | 'captures' | 'ia'

export interface EntreeApprofondir {
  id: ChoixApprofondir
  /** Passe par le droit à l'étude (Carnet Premium) : cadenas quand il est fermé. */
  premium: boolean
}

/** Les choix du menu, dans l'ordre. Le comportement historique d'« Approfondir »
 *  reste le premier ; « Analyser avec une IA » n'apparaît que si la vue sait
 *  ouvrir le panneau d'analyse. */
export function choixApprofondir(iaDisponible: boolean): EntreeApprofondir[] {
  const choix: EntreeApprofondir[] = [
    { id: 'tout', premium: true },
    { id: 'texte', premium: true },
    { id: 'captures', premium: true },
  ]
  if (iaDisponible) choix.push({ id: 'ia', premium: false })
  return choix
}

/** Navigation au clavier dans le menu : flèches en boucle, Début, Fin.
 *  Renvoie l'index à focaliser, ou null si la touche ne déplace pas. */
export function indexMenuApresTouche(courant: number, total: number, touche: string): number | null {
  if (total <= 0) return null
  switch (touche) {
    case 'ArrowDown': return (courant + 1 + total) % total
    case 'ArrowUp': return (courant - 1 + total) % total
    case 'Home': return 0
    case 'End': return total - 1
    default: return null
  }
}

/** Ce que l'étude renvoie et qui finit dans la note (sous-ensemble de SortieCaptureIA). */
export interface SortieEtudeNote {
  resume?: string
  pointsCles?: string[]
  pourToi?: string
  concepts?: string[]
  tags?: string[]
}

/** Ajoute un niveau DOL actif à la note, sans toucher aux autres. */
export function noteAvecDol(
  note: AcademicNote,
  dol: Omit<DolLevel, 'id' | 'createdAt' | 'status'>,
  id: string,
  maintenant: number
): AcademicNote {
  const entree: DolLevel = { ...dol, id, status: 'actif', createdAt: maintenant }
  return { ...note, dols: [...(note.dols ?? []), entree] }
}

/** Ajoute un warmup au fil de la note, au moment du clic. */
export function noteAvecWarmup(note: AcademicNote, id: string, maintenant: number): AcademicNote {
  return { ...note, warmups: [...(note.warmups ?? []), { id, startedAt: maintenant, doneAt: maintenant }] }
}

/** Le bloc « Étude de la note » écrit dans la note (même HTML qu'avant la 1.8.15). */
export function blocEtude(sortie: SortieEtudeNote): string {
  let bloc = '<hr><p><strong>Étude de la note</strong></p>'
  if (sortie.resume) bloc += `<p><em>${sortie.resume}</em></p>`
  if (sortie.pointsCles?.length) {
    bloc += '<p><strong>Ce qu’il faut en retenir :</strong></p><ul>'
    sortie.pointsCles.forEach(p => { bloc += `<li>${p}</li>` })
    bloc += '</ul>'
  }
  if (sortie.pourToi) bloc += `<p><strong>Pour toi :</strong> ${sortie.pourToi}</p>`
  return bloc
}

/**
 * Les concepts et tags trouvés par l'étude enrichissent la note sans écraser
 * ce que l'élève a posé à la main. null : rien à changer.
 */
export function noteEnrichieParEtude(note: AcademicNote, sortie: SortieEtudeNote): AcademicNote | null {
  if (!sortie.concepts?.length && !sortie.tags?.length) return null
  return {
    ...note,
    concepts: [...new Set([...(note.concepts ?? []), ...(sortie.concepts ?? [])])].slice(0, 12),
    tags: [...new Set([...(note.tags ?? []), ...(sortie.tags ?? [])])].slice(0, 10),
  }
}

/** Le texte brut que l'étude relit : le contenu, sinon les blocs texte du fil. */
export function contenuAEtudier(note: AcademicNote): string {
  return note.content || note.messages?.filter(m => m.type === 'text').map(m => m.content).join('\n') || ''
}
