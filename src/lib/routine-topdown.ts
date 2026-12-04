// « Ma routine top-down » (04/12/2026, modèle : le journal Notion d'Adrien,
// quatre pages « 3M to 1D », « H4 to H1 », « M30 to M1 », « Snapshot News »).
// Pur, sans chrome : testé par tests/routine-topdown.test.ts (node --test).
//
// Une routine est une liste d'étapes, chacune un nom et ses UT. Une étape sans
// UT capture la page ouverte (le calendrier économique, par exemple). Le
// Carnet guide étape par étape ; chaque capture porte le nom de son étape
// (`etapeRoutine`), et la note range les captures en sections (planche-ut.ts).

import { analyserListeUT, texteListeUT } from './captures-ut-modes.ts'
import { nomUT } from './captures-ut.ts'

export interface EtapeRoutine {
  id: string
  nom: string
  /** Les UT de l'étape, formes normalisées, dans l'ordre. Vide : une capture de la page ouverte. */
  uts: string[]
}

/** chrome.storage.local : la routine du membre. */
export const CLE_ROUTINE = 'carnet-routine-topdown'
/** Au plus 8 étapes, et 8 UT par étape. */
export const ETAPES_MAX = 8
export const UT_PAR_ETAPE_MAX = 8

/** Le modèle de journal de Brice (2023) : 3M to 1D, Market Structure (H4 to H1), Intraday Session (M30 to M1), Snapshot News. */
export const ROUTINE_DEFAUT: EtapeRoutine[] = [
  { id: 'macro', nom: '3M to 1D', uts: ['3M', 'M', 'W', 'D'] },
  { id: 'structure', nom: 'Market Structure', uts: ['4h', '2h', '1h'] },
  { id: 'intraday', nom: 'Intraday Session', uts: ['30m', '15m', '5m', '1m'] },
  { id: 'news', nom: 'Snapshot News', uts: [] },
]

export function routineDefaut(): EtapeRoutine[] {
  return ROUTINE_DEFAUT.map(e => ({ ...e, uts: [...e.uts] }))
}

/** La routine stockée, relue prudemment : étapes nommées, UT reconnues ; rien de lisible, la routine par défaut. */
export function lireRoutine(v: unknown): EtapeRoutine[] {
  if (!Array.isArray(v)) return routineDefaut()
  const etapes: EtapeRoutine[] = []
  for (const brut of v) {
    if (!brut || typeof brut !== 'object') continue
    const e = brut as Partial<EtapeRoutine>
    const nom = typeof e.nom === 'string' ? e.nom.trim().slice(0, 60) : ''
    if (!nom) continue
    // Formes normalisées déjà (« 4h », « M ») : vérifiées une à une, sans doublon.
    const uts = Array.isArray(e.uts)
      ? e.uts.filter((x, i, l): x is string => typeof x === 'string' && !!nomUT(x) && l.indexOf(x) === i)
      : []
    const id = typeof e.id === 'string' && e.id && !etapes.some(x => x.id === e.id) ? e.id : `etape-${etapes.length + 1}`
    etapes.push({ id, nom, uts: uts.slice(0, UT_PAR_ETAPE_MAX) })
    if (etapes.length >= ETAPES_MAX) break
  }
  return etapes.length ? etapes : routineDefaut()
}

/** Une étape écrite par le membre : son nom et ses UT tapées (« H4, H1 »). */
export function etapeDepuisSaisie(id: string, nom: string, texteUts: string): { etape: EtapeRoutine; refusees: string[] } {
  const { liste, refusees } = analyserListeUT(texteUts)
  return { etape: { id, nom: nom.trim().slice(0, 60), uts: liste.slice(0, UT_PAR_ETAPE_MAX) }, refusees }
}

/** Ce que dit le bandeau : « Structure (H4, H1) », ou le nom seul pour une étape sans UT. */
export function libelleEtape(e: EtapeRoutine): string {
  return e.uts.length ? `${e.nom} (${texteListeUT(e.uts)})` : e.nom
}

/** Déplace l'étape `i` d'un cran vers le haut (-1) ou le bas (+1). */
export function deplacerEtape(etapes: EtapeRoutine[], i: number, sens: -1 | 1): EtapeRoutine[] {
  const j = i + sens
  if (i < 0 || i >= etapes.length || j < 0 || j >= etapes.length) return etapes
  const copie = [...etapes]
  ;[copie[i], copie[j]] = [copie[j], copie[i]]
  return copie
}

// ── La progression pendant la routine ───────────────────────────────────────

export type StatutEtape = 'a-faire' | 'faite' | 'passee'

export interface ProgressionRoutine {
  noteId: string
  etapes: EtapeRoutine[]
  statuts: StatutEtape[]
  /** L'étape proposée ; etapes.length quand tout est fait ou passé. */
  courante: number
  /** « Terminer » touché, ou la dernière étape faite ou passée. */
  finie: boolean
}

export function demarrerRoutine(noteId: string, etapes: EtapeRoutine[]): ProgressionRoutine {
  return { noteId, etapes, statuts: etapes.map(() => 'a-faire'), courante: 0, finie: etapes.length === 0 }
}

/** La prochaine étape encore à faire après `depuis` (incluse), ou etapes.length. */
function prochaine(p: ProgressionRoutine, statuts: StatutEtape[], depuis: number): number {
  for (let i = depuis; i < p.etapes.length; i++) if (statuts[i] === 'a-faire') return i
  return p.etapes.length
}

function avancer(p: ProgressionRoutine, statut: StatutEtape): ProgressionRoutine {
  if (p.finie || p.courante >= p.etapes.length) return p
  const statuts = [...p.statuts]
  statuts[p.courante] = statut
  const courante = prochaine(p, statuts, p.courante + 1)
  return { ...p, statuts, courante, finie: courante >= p.etapes.length }
}

/** L'étape courante est capturée : cochée, on passe à la suivante. */
export function etapeFaite(p: ProgressionRoutine): ProgressionRoutine {
  return avancer(p, 'faite')
}

/** « Passer » : l'étape n'est pas capturée, on passe à la suivante. */
export function passerEtape(p: ProgressionRoutine): ProgressionRoutine {
  return avancer(p, 'passee')
}

/** « Terminer » : la routine s'arrête, ce qui est fait reste dans la note. */
export function terminerRoutine(p: ProgressionRoutine): ProgressionRoutine {
  return { ...p, finie: true }
}

export function etapeCourante(p: ProgressionRoutine | null | undefined): EtapeRoutine | null {
  if (!p || p.finie) return null
  return p.etapes[p.courante] ?? null
}

/** Le bilan : « 3 étapes sur 4 faites ». */
export function bilanRoutine(p: ProgressionRoutine): { faites: number; total: number } {
  return { faites: p.statuts.filter(s => s === 'faite').length, total: p.etapes.length }
}

/** Le titre de la note du jour : « Top-down NQ1!, 04/12 ». */
export function titreNoteRoutine(symbole: string | null, jour: string): string {
  return symbole ? `Top-down ${symbole}, ${jour}` : `Top-down, ${jour}`
}
