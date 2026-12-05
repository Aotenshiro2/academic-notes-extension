// Les fiches de cours cachées (05/12/2026, idée de Brice) : la partie pure.
//
// Une leçon de l'Académie peut avoir une fiche écrite par l'Orchestre Testeur,
// rangée à côté de la leçon (table academie_fiches du Journal), que rien ne
// montre sur la page. Quand l'élève lance sa capture intelligente sur la
// leçon, le Carnet demande la fiche et la pose EN TÊTE de la capture, dans un
// bloc doré « Fiche de la leçon · AOKnowledge ». Choix de Brice, page
// « Carnet : fiches de cours cachées » :
//   - la fiche en tête, puis la capture habituelle (1 A) ;
//   - reconnue par l'adresse ET par l'id posé dans la page (2 A+B) ;
//   - le serveur ne la donne qu'à qui peut ouvrir la leçon (3 A) ;
//   - elle compte comme une capture dans le forfait (4 B, décompté au serveur) ;
//   - pas de fiche = la capture habituelle, sans un mot (5 A) ;
//   - une fiche non relue sort marquée « Brouillon » (6 B) ;
//   - la note garde la version reçue ; une nouvelle capture apporte la
//     nouvelle, datée (7 A).
// Ce module ne touche ni au réseau ni à chrome : testé par
// tests/fiche-lecon.test.ts (node --test).
import { cheminLeconAcademie } from './cours.ts'

export type StatutFiche = 'brouillon' | 'relue'

/** Une fiche telle que GET /api/academie/fiche la rend (contrat du 05/12). */
export interface FicheLecon {
  id: string
  leconId?: string
  titre: string
  /** Markdown */
  contenu: string
  images: { url: string; alt: string }[]
  statut: StatutFiche
  /** ISO */
  majLe?: string
}

/** L'adresse de la fiche d'une page, ou null si la page n'est pas une leçon. */
export function adresseFiche(base: string, urlPage: string, leconId?: string): string | null {
  const chemin = cheminLeconAcademie(urlPage)
  if (!chemin) return null
  const q = new URLSearchParams({ module: chemin.module, lecon: chemin.lecon })
  if (leconId && /^[0-9a-f-]{36}$/i.test(leconId)) q.set('leconId', leconId)
  return `${base}/api/academie/fiche?${q.toString()}`
}

/** Lit la réponse du serveur ; tout ce qui n'a pas la forme attendue = null. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lireFiche(corps: any): FicheLecon | null {
  const f = corps?.fiche
  if (!f || typeof f !== 'object') return null
  if (typeof f.id !== 'string' || !f.id) return null
  if (typeof f.contenu !== 'string' || !f.contenu.trim()) return null
  const statut: StatutFiche = f.statut === 'relue' ? 'relue' : 'brouillon'
  const images = Array.isArray(f.images)
    ? f.images
      .filter((i: unknown) => i && typeof (i as { url?: unknown }).url === 'string' && /^https:\/\//.test((i as { url: string }).url))
      .map((i: { url: string; alt?: unknown }) => ({ url: i.url, alt: typeof i.alt === 'string' ? i.alt : '' }))
    : []
  return {
    id: f.id,
    leconId: typeof f.leconId === 'string' ? f.leconId : undefined,
    titre: typeof f.titre === 'string' ? f.titre : '',
    contenu: f.contenu,
    images,
    statut,
    majLe: typeof f.majLe === 'string' ? f.majLe : undefined,
  }
}

function echapper(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Gras, italique et code en ligne, sur un texte DÉJÀ échappé. */
function enLigne(s: string): string {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
}

/**
 * Le Markdown d'une fiche en HTML simple : titres, listes à puces ou
 * numérotées, paragraphes, gras, italique. Tout est échappé avant : une fiche
 * ne peut pas glisser de balise dans la note. Le rendu passe en plus par
 * l'assainissement habituel du Carnet.
 */
export function markdownVersHtml(md: string): string {
  const lignes = md.replace(/\r\n?/g, '\n').split('\n')
  const sortie: string[] = []
  let liste: 'ul' | 'ol' | null = null
  let para: string[] = []
  let citation: string[] = []
  const fermerCitation = () => { if (citation.length) { sortie.push(`<blockquote><p>${enLigne(citation.join(' '))}</p></blockquote>`); citation = [] } }
  const fermerPara = () => { fermerCitation(); if (para.length) { sortie.push(`<p>${enLigne(para.join(' '))}</p>`); para = [] } }
  const fermerListe = () => { if (liste) { sortie.push(`</${liste}>`); liste = null } }
  for (const brute of lignes) {
    // Les images du Markdown (![alt](url)) arrivent à part, en blocs image
    // de la note (le Journal les sert aussi dans fiche.images) : on les
    // retire du texte plutôt que d'afficher leur syntaxe brute.
    const l = echapper(brute.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim())
    if (!l) { fermerPara(); fermerListe(); continue }
    // Citation (« > Verdict de l'épisode : ... ») : le « > » est déjà échappé.
    const cite = l.match(/^&gt;\s?(.*)$/)
    if (cite) {
      if (para.length) { sortie.push(`<p>${enLigne(para.join(' '))}</p>`); para = [] }
      fermerListe()
      if (cite[1]) citation.push(cite[1])
      continue
    }
    fermerCitation()
    const titre = l.match(/^(#{1,6})\s+(.*)$/)
    if (titre) {
      fermerPara(); fermerListe()
      const niveau = Math.min(6, titre[1].length + 2)
      sortie.push(`<h${niveau}>${enLigne(titre[2])}</h${niveau}>`)
      continue
    }
    const puce = l.match(/^[-*+]\s+(.*)$/)
    const num = l.match(/^\d+[.)]\s+(.*)$/)
    if (puce || num) {
      fermerPara()
      const genre = puce ? 'ul' : 'ol'
      if (liste !== genre) { fermerListe(); sortie.push(`<${genre}>`); liste = genre }
      sortie.push(`<li>${enLigne((puce ?? num)![1])}</li>`)
      continue
    }
    fermerListe()
    para.push(l)
  }
  fermerPara(); fermerListe()
  return sortie.join('')
}

/** « 05/12/2026 » depuis un ISO, '' si illisible. */
export function dateFiche(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Le HTML du bloc doré : titre de la fiche, son texte, sa date en pied. */
export function htmlFiche(fiche: FicheLecon, libelleDate: (date: string) => string): string {
  const titre = fiche.titre.trim() ? `<p><strong>${echapper(fiche.titre.trim())}</strong></p>` : ''
  // Le contenu commence souvent par « # <titre> » : déjà dit au-dessus.
  const contenu = fiche.contenu.replace(/^\s*#\s+(.*)\n?/, (ligne, t: string) => (t.trim() === fiche.titre.trim() ? '' : ligne))
  const date = dateFiche(fiche.majLe)
  const pied = date ? `<p><em>${echapper(libelleDate(date))}</em></p>` : ''
  return titre + markdownVersHtml(contenu) + pied
}
