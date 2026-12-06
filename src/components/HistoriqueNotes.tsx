import { toast } from '../lib/toast'
import React, { useRef, useState } from 'react'
import { FileText, Edit3, Check, XCircle, Trash2, FolderOpen, Folder, FolderPlus, ChevronRight, ChevronDown, GripVertical, CloudOff, Search, GraduationCap, BookOpen, ExternalLink } from 'lucide-react'
import { TITRE_NOTE_MENTORAT } from '@/lib/note-mentorat'
import ConfirmDialog from './ConfirmDialog'
import SearchBar from './SearchBar'
import storage from '@/lib/storage'
import { formatCompactDate } from '@/lib/date-utils'
import { t as tr, tp } from '@/lib/i18n'
import {
  TAGS_VISIBLES, dossiersRacines, episodesDansLOrdre, estATrier, filtrerNotes, filtresActifs, formationDe, nouveauDossier, sousDossiers, tagsParUsage,
} from '@/lib/historique'
import { coursDepuisLien } from '@/lib/cours'
import type { NoteSummary, NoteFolder } from '@/types/academic'

// L'Historique des notes : recherche, « à trier » et tags, arbre des dossiers
// (créer, renommer, supprimer, sous-dossier), glisser-déposer d'une note dans
// un dossier, et les gestes sur une note (renommer, exclure de la sync,
// supprimer). Le même dans le tiroir du panneau latéral (HistoryDropdown) et la
// barre latérale du plein écran (1.8.15, choix de Brice : option A). Sorti de
// HistoryDropdown.tsx ; les règles pures sont dans lib/historique.ts.
//
// Les gestes sur les dossiers écrivent ici même dans le stockage, puis la vue
// relit ses notes (onNotesUpdate) : avant la 1.8.15, chaque vue les recodait.
//
// `tr` et pas `t` : ce composant nomme déjà `t` ses tags dans plusieurs
// boucles, et l'ombre ferait traduire un tag.

type Etat<T> = [T, React.Dispatch<React.SetStateAction<T>>]

interface HistoriqueNotesProps {
  notes: NoteSummary[]
  folders: NoteFolder[]
  currentNoteId: string | null
  onSelectNote: (noteId: string) => void
  /** Relire notes et dossiers après un geste. */
  onNotesUpdate?: () => void | Promise<void>
  /** Une note vient d'être supprimée : la vue la referme si c'était celle ouverte. */
  onNoteSupprimee?: (noteId: string) => void
  /** Dossiers et tags dépliés, gardés par le tiroir du panneau d'une ouverture à l'autre. */
  souvenirs?: { dossiersOuverts: Etat<Set<string>>; tousLesTags: Etat<boolean> }
}

export default function HistoriqueNotes({
  notes,
  folders,
  currentNoteId,
  onSelectNote,
  onNotesUpdate,
  onNoteSupprimee,
  souvenirs,
}: HistoriqueNotesProps) {
  // Note editing / deletion
  const savingTitle = useRef(false)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  // Formation (1.14.0) : en renommant une note rangée dans une formation, on
  // peut aussi coller le lien de son cours. null = champ absent (note hors formation).
  const [editLien, setEditLien] = useState<string | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Folder states
  const dossiersOuvertsInterne = useState<Set<string>>(new Set())
  const [expandedFolders, setExpandedFolders] = souvenirs?.dossiersOuverts ?? dossiersOuvertsInterne
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null)
  const [renameFolderName, setRenameFolderName] = useState('')
  const [deleteFolderConfirmId, setDeleteFolderConfirmId] = useState<string | null>(null)
  const [isDeletingFolder, setIsDeletingFolder] = useState(false)
  // Sous-dossiers (1 niveau max) : création inline dans un dossier racine
  const [creatingSubfolderIn, setCreatingSubfolderIn] = useState<string | null>(null)
  const [newSubfolderName, setNewSubfolderName] = useState('')

  // Search + filtres de tri
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [untriagedOnly, setUntriagedOnly] = useState(false)
  // Les tags s'accumulent avec le temps : on n'en montre que quelques-uns (les plus
  // utilisés), le reste se déplie à la demande. Sinon la barre bouffe l'écran.
  const tousLesTagsInterne = useState(false)
  const [showAllTags, setShowAllTags] = souvenirs?.tousLesTags ?? tousLesTagsInterne
  // Idem pour les dossiers : repliables, l'état survit à la fermeture du panneau.
  const [foldersCollapsed, setFoldersCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('aok-folders-collapsed') === '1' } catch { return false }
  })

  const toggleFoldersCollapsed = () => {
    setFoldersCollapsed(v => {
      const next = !v
      try { localStorage.setItem('aok-folders-collapsed', next ? '1' : '0') } catch { /* pas bloquant */ }
      return next
    })
  }

  // Drag-and-drop
  const [draggingNoteId, setDraggingNoteId] = useState<string | null>(null)
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)

  const relire = async () => { await onNotesUpdate?.() }

  const truncateTitle = (title: string, maxLength = 50) =>
    title.length > maxLength ? title.slice(0, maxLength) + '…' : title

  // ---- Note CRUD ----
  const startEditingTitle = (note: NoteSummary, event: React.MouseEvent) => {
    event.stopPropagation()
    setEditingNoteId(note.id)
    setEditTitle(note.title)
    setEditLien(formationDe(folders, note.folderId) ? (note.cours?.url ?? '') : null)
  }

  const saveTitle = async (noteId: string) => {
    if (!editTitle.trim()) return
    // Validation sur blur ET sur clic du bouton : verrou anti double-écriture
    if (savingTitle.current) return
    savingTitle.current = true
    try {
      // Note fraîche obligatoire : `notes` est un instantané passé en prop, et
      // saveNote réécrit l'enregistrement entier
      const note = await storage.getNote(noteId)
      if (!note) return
      const titre = editTitle.trim()
      let cours = note.cours
      if (editLien !== null) {
        const lien = editLien.trim()
        if (!lien) {
          // Vider le champ retire un cours rattaché à la main, jamais un cours lu dans la page
          if (cours?.manuel) cours = undefined
        } else if (lien !== note.cours?.url) {
          const nouveau = coursDepuisLien(lien, titre)
          if (!nouveau) { toast.error(tr('historique.lienInvalide')); return }
          cours = nouveau
        }
      }
      const maj = { ...note, title: titre }
      if (cours) maj.cours = cours
      else delete maj.cours
      await storage.saveNote(maj)
      await relire()
    } catch (error) {
      console.error('[Historique] Renommage impossible:', error)
      toast.error(error instanceof Error ? error.message : tr('historique.renommageImpossible'))
    } finally {
      setEditingNoteId(null)
      setEditTitle('')
      setEditLien(null)
      savingTitle.current = false
    }
  }

  const cancelEditing = () => { setEditingNoteId(null); setEditTitle(''); setEditLien(null) }

  const handleTitleKeyDown = (e: React.KeyboardEvent, noteId: string) => {
    if (e.key === 'Enter') { e.preventDefault(); saveTitle(noteId) }
    else if (e.key === 'Escape') cancelEditing()
  }

  const confirmDeleteNote = async () => {
    if (!deleteConfirmId) return
    const id = deleteConfirmId
    setIsDeleting(true)
    try {
      await storage.deleteNote(id)
      onNoteSupprimee?.(id)
      await relire()
    } finally {
      setIsDeleting(false)
      setDeleteConfirmId(null)
    }
  }

  // ---- Folder CRUD ----
  const toggleFolder = (id: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const creerDossier = async (nom: string, parentId?: string) => {
    const dossier = nouveauDossier(nom, crypto.randomUUID(), Date.now(), parentId)
    if (!dossier) return
    await storage.saveFolder(dossier)
    await relire()
  }

  const submitNewFolder = async () => {
    await creerDossier(newFolderName)
    setCreatingFolder(false)
    setNewFolderName('')
  }

  const submitNewSubfolder = async (parentId: string) => {
    await creerDossier(newSubfolderName, parentId)
    setCreatingSubfolderIn(null)
    setNewSubfolderName('')
  }

  const startRenameFolder = (folder: NoteFolder, e: React.MouseEvent) => {
    e.stopPropagation()
    setRenamingFolderId(folder.id)
    setRenameFolderName(folder.name)
  }

  const submitRenameFolder = async (id: string) => {
    const name = renameFolderName.trim()
    // Relu dans le stockage : le réglage « formation » a pu changer pendant le renommage
    const existant = (await storage.getFolders()).find(f => f.id === id)
    if (name && existant) {
      await storage.saveFolder({ ...existant, name })
      await relire()
    }
    setRenamingFolderId(null)
    setRenameFolderName('')
  }

  /** Le réglage « formation », posé pendant le renommage d'un dossier racine. */
  const basculerFormation = async (id: string) => {
    const existant = (await storage.getFolders()).find(f => f.id === id)
    if (!existant || existant.parentId) return
    const maj = { ...existant }
    if (maj.formation) delete maj.formation
    else maj.formation = true
    await storage.saveFolder(maj)
    await relire()
  }

  const confirmDeleteFolder = async () => {
    if (!deleteFolderConfirmId) return
    setIsDeletingFolder(true)
    try {
      await storage.deleteFolder(deleteFolderConfirmId)
      await relire()
    } finally { setIsDeletingFolder(false); setDeleteFolderConfirmId(null) }
  }

  const deplacerNote = async (noteId: string, folderId: string | null) => {
    await storage.moveNoteToFolder(noteId, folderId)
    await relire()
  }

  // ---- Drag-and-drop ----
  const handleDragStart = (e: React.DragEvent, noteId: string) => {
    setDraggingNoteId(noteId)
    e.dataTransfer.setData('noteId', noteId) // usage interne (déplacer vers un dossier)
    // Pont vers le journal (journal.aoknowledge.com) : porté sur text/plain, le seul format
    // qui traverse la frontière panneau d'extension ↔ page web. Résolu par extensionNoteId.
    e.dataTransfer.setData('text/plain', `carnet-note:${noteId}`)
    try { e.dataTransfer.setData('application/x-carnet-note', noteId) } catch { /* type custom parfois refusé */ }
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragEnd = () => { setDraggingNoteId(null); setDragOverFolderId(null) }

  const handleDragOver = (e: React.DragEvent, folderId: string) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverFolderId(folderId)
  }

  const handleDrop = async (e: React.DragEvent, folderId: string) => {
    e.preventDefault()
    const noteId = e.dataTransfer.getData('noteId') || draggingNoteId
    if (noteId) {
      await deplacerNote(noteId, folderId)
      setExpandedFolders(prev => new Set([...prev, folderId]))
    }
    setDragOverFolderId(null)
    setDraggingNoteId(null)
  }

  const handleDropOnFree = async (e: React.DragEvent) => {
    e.preventDefault()
    const noteId = e.dataTransfer.getData('noteId') || draggingNoteId
    if (noteId) await deplacerNote(noteId, null)
    setDragOverFolderId(null)
    setDraggingNoteId(null)
  }

  // ---- Search + filtres ----
  const filtres = { recherche: searchQuery, tag: activeTag, aTrierSeulement: untriagedOnly }
  const hasFilters = filtresActifs(filtres)
  const filteredNotes = filtrerNotes(notes, filtres)

  const untriagedCount = notes.filter(estATrier).length
  // Tous les tags, du plus utilisé au moins utilisé. On n'en affiche que TAGS_VISIBLES
  // par défaut ; les rares restent atteignables en dépliant (ou par la recherche).
  const allTagsByUse = tagsParUsage(notes)
  const topTags = showAllTags ? allTagsByUse : allTagsByUse.slice(0, TAGS_VISIBLES)
  const hiddenTagCount = allTagsByUse.length - TAGS_VISIBLES

  // ---- Computed groups ----
  const notesByFolder = (folderId: string) => filteredNotes.filter(n => n.folderId === folderId)
  const freeNotes = filteredNotes.filter(n => !n.folderId)

  // ---- Note item renderer ----
  const renderNoteItem = (note: NoteSummary, numero?: number) => (
    <button
      key={note.id}
      draggable
      onDragStart={e => handleDragStart(e, note.id)}
      onDragEnd={handleDragEnd}
      onClick={() => {
        if (editingNoteId !== note.id) onSelectNote(note.id)
      }}
      className={`group w-full p-3 text-left rounded-lg transition-colors ${
        note.id === currentNoteId
          ? 'bg-primary/10 border border-primary/20'
          : 'hover:bg-muted/50 border border-transparent'
      } ${draggingNoteId === note.id ? 'opacity-40' : ''}`}
    >
      <div className="flex items-start space-x-2">
        <GripVertical size={12} className="text-muted-foreground/30 mt-1 flex-shrink-0 cursor-grab" />
        {/* La note du mentorat porte le chapeau, pas la feuille : elle est
            épinglée en tête et on doit la reconnaître sans lire le titre. */}
        {numero !== undefined ? (
          <div className="w-7 h-7 bg-amber-500/10 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
            {numero}
          </div>
        ) : note.title === TITRE_NOTE_MENTORAT ? (
          <div className="w-7 h-7 bg-amber-500/15 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
            <GraduationCap size={13} className="text-amber-600 dark:text-amber-400" />
          </div>
        ) : (
          <div className="w-7 h-7 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
            <FileText size={12} className="text-primary" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center space-x-1">
            {editingNoteId === note.id ? (
              <>
                <input
                  type="text"
                  data-titre-note
                  value={editTitle}
                  onChange={e => setEditTitle(e.target.value)}
                  onKeyDown={e => handleTitleKeyDown(e, note.id)}
                  onBlur={e => { if (!(e.relatedTarget as HTMLElement | null)?.hasAttribute?.('data-lien-cours')) saveTitle(note.id) }}
                  className="flex-1 text-sm font-medium bg-background border border-border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  autoFocus
                />
                <button onClick={e => { e.stopPropagation(); saveTitle(note.id) }} className="p-1 text-green-600 hover:text-green-700 rounded" title={tr('commun.sauvegarder')} aria-label={tr('commun.sauvegarder')}><Check size={12} /></button>
                <button onClick={e => { e.stopPropagation(); cancelEditing() }} className="p-1 text-muted-foreground hover:text-foreground rounded" title={tr('commun.annuler')} aria-label={tr('commun.annuler')}><XCircle size={12} /></button>
              </>
            ) : (
              <>
                <h3 className="flex-1 font-medium text-foreground text-sm truncate">{truncateTitle(note.title)}</h3>
                <button onClick={e => startEditingTitle(note, e)} className="p-1 text-muted-foreground hover:text-primary rounded opacity-0 group-hover:opacity-100" title={tr('historique.modifierTitre')} aria-label={tr('historique.modifierTitre')}><Edit3 size={12} /></button>
                <button
                  onClick={e => {
                    e.stopPropagation()
                    storage.updateNote(note.id, { syncExcluded: !note.syncExcluded }).then(() => relire())
                  }}
                  className={`p-1 rounded opacity-0 group-hover:opacity-100 ${note.syncExcluded ? 'text-orange-500 !opacity-100' : 'text-muted-foreground hover:text-orange-500'}`}
                  title={note.syncExcluded ? tr('historique.reactiverSync') : tr('historique.exclureSync')}
                  aria-label={note.syncExcluded ? tr('historique.reactiverSync') : tr('historique.exclureSync')}
                >
                  <CloudOff size={12} />
                </button>
                <button onClick={e => { e.stopPropagation(); setDeleteConfirmId(note.id) }} className="p-1 text-muted-foreground hover:text-destructive rounded opacity-0 group-hover:opacity-100" title={tr('commun.supprimer')} aria-label={tr('historique.supprimerNote')}><Trash2 size={12} /></button>
              </>
            )}
          </div>
          {editingNoteId === note.id && editLien !== null && (
            <input
              type="url"
              data-lien-cours
              value={editLien}
              onChange={e => setEditLien(e.target.value)}
              onKeyDown={e => handleTitleKeyDown(e, note.id)}
              onBlur={e => { if (!(e.relatedTarget as HTMLElement | null)?.hasAttribute?.('data-titre-note')) saveTitle(note.id) }}
              onClick={e => e.stopPropagation()}
              placeholder={tr('historique.lienCours')}
              aria-label={tr('historique.lienCours')}
              className="mt-1.5 w-full text-xs bg-background border border-border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          )}
          {numero !== undefined && note.cours && editingNoteId !== note.id && (
            <span
              role="link"
              tabIndex={0}
              onClick={e => { e.stopPropagation(); window.open(note.cours!.url, '_blank', 'noopener') }}
              onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); window.open(note.cours!.url, '_blank', 'noopener') } }}
              className="mt-1 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400 hover:underline truncate"
              title={tr('historique.ouvrirCours')}
            >
              <ExternalLink size={10} className="flex-shrink-0" />
              <span className="truncate">{note.cours.lecon}</span>
            </span>
          )}
          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
            {formatCompactDate(note.timestamp)} • {note.metadata.domain}
            {note.syncExcluded && (
              <span className="inline-flex items-center gap-0.5 text-orange-500">
                <CloudOff size={10} />{tr('historique.exclue')}
              </span>
            )}
          </p>
          {note.tags.length > 0 && (
            <div className="flex space-x-1 mt-1.5">
              {note.tags.slice(0, 2).map((tag, i) => (
                <span key={i} className="px-1.5 py-0.5 text-xs bg-muted text-muted-foreground rounded">{tag}</span>
              ))}
              {note.tags.length > 2 && <span className="text-xs text-muted-foreground">+{note.tags.length - 2}</span>}
            </div>
          )}
        </div>
      </div>
    </button>
  )

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Search */}
      <div className="px-3 py-2 border-b border-border">
        <SearchBar value={searchQuery} onChange={setSearchQuery} placeholder={tr('historique.recherche')} />
      </div>

      {/* Filtres de tri — file « à trier » + tags les plus utilisés */}
      {(untriagedCount > 0 || topTags.length > 0) && (
        <div className="flex flex-wrap gap-1 px-3 py-2 border-b border-border">
          {untriagedCount > 0 && (
            <button
              onClick={() => setUntriagedOnly(v => !v)}
              className={`px-2 py-0.5 text-[11px] font-medium rounded-full border transition-colors ${
                untriagedOnly
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  : 'border-amber-500/30 text-amber-600/80 dark:text-amber-400/80 hover:bg-amber-500/10'
              }`}
              title={tr('historique.aTrierAide')}
            >
              {tr('historique.aTrier', { n: untriagedCount })}
            </button>
          )}
          {topTags.map(tag => (
            <button
              key={tag}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
              className={`px-2 py-0.5 text-[11px] rounded-full border transition-colors ${
                activeTag === tag
                  ? 'border-primary/40 bg-primary/10 text-foreground font-medium'
                  : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
            >
              #{tag}
            </button>
          ))}
          {hiddenTagCount > 0 && (
            <button
              onClick={() => setShowAllTags(v => !v)}
              className="px-2 py-0.5 text-[11px] rounded-full border border-dashed border-border text-muted-foreground/70 hover:text-foreground hover:bg-muted/50 transition-colors"
              title={showAllTags ? tr('historique.moinsDeTags') : tr('historique.tousLesTags')}
            >
              {showAllTags ? tr('historique.moins') : `+${hiddenTagCount}`}
            </button>
          )}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {notes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-4">
            <FileText size={48} className="text-muted-foreground/40 mb-4" />
            <p className="text-muted-foreground">{tr('historique.aucuneNote')}</p>
            <p className="text-sm text-muted-foreground/80 mt-1">{tr('historique.premiereNote')}</p>
          </div>
        ) : hasFilters ? (
          // ── Mode recherche/filtre — liste plate ──
          <div className="p-2 space-y-1">
            {filteredNotes.length === 0 ? (
              <div className="flex flex-col items-center py-10 text-center px-4">
                <Search size={32} className="text-muted-foreground/30 mb-3" />
                <p className="text-sm text-muted-foreground">{tr('historique.aucunResultat')}</p>
                {searchQuery.trim() && (
                  <p className="text-xs text-muted-foreground/60 mt-1">{tr('historique.pour', { q: searchQuery })}</p>
                )}
              </div>
            ) : (
              <>
                <p className="text-[11px] text-muted-foreground px-2 py-1">
                  {untriagedOnly
                    ? tp('historique.aTrierUn', 'historique.aTrierPlur', filteredNotes.length)
                    : tp('historique.resultatUn', 'historique.resultatsPlur', filteredNotes.length)}
                </p>
                {filteredNotes.map(n => renderNoteItem(n))}
              </>
            )}
          </div>
        ) : (
          <div className="p-2 space-y-1">

            {/* ── Section Dossiers ── */}
            {(folders.length > 0 || creatingFolder) && (
              <div className="mb-1">
                <div className="flex items-center justify-between px-2 py-1.5">
                  <button
                    onClick={toggleFoldersCollapsed}
                    className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors"
                    title={foldersCollapsed ? tr('historique.afficherDossiers') : tr('historique.replierDossiers')}
                    aria-expanded={!foldersCollapsed}
                  >
                    {foldersCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                    {tr('historique.dossiers')}
                    {folders.length > 0 && (
                      <span className="font-normal normal-case tracking-normal text-muted-foreground/60">
                        · {folders.length}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => { setCreatingFolder(true); setNewFolderName(''); setFoldersCollapsed(false) }}
                    className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors"
                    title={tr('historique.nouveauDossier')}
                    aria-label={tr('historique.nouveauDossier')}
                  >
                    <FolderPlus size={14} />
                  </button>
                </div>

                {!foldersCollapsed && (() => {
                  // Sous-dossiers, 1 niveau max : racines au premier niveau,
                  // enfants rendus dans la section dépliée de leur parent
                  const renderFolder = (folder: NoteFolder, depth: number): React.ReactNode => {
                  const folderNotes = notesByFolder(folder.id)
                  const subfolders = depth === 0 ? sousDossiers(folders, folder.id) : []
                  // Formation (1.14.0) : la racine porte le chapeau, ses sous-dossiers
                  // sont des cours, ses notes des épisodes numérotés du premier au dernier
                  const enFormation = !!formationDe(folders, folder.id)
                  const isExpanded = expandedFolders.has(folder.id)
                  const isDragOver = dragOverFolderId === folder.id

                  return (
                    <div key={folder.id}>
                      {/* Folder header */}
                      <div
                        className={`group flex items-center gap-1 px-2 py-2 rounded-lg cursor-pointer transition-colors ${
                          isDragOver
                            ? 'ring-2 ring-primary/50 bg-primary/5'
                            : 'hover:bg-muted/50'
                        }`}
                        onClick={() => toggleFolder(folder.id)}
                        onDragOver={e => handleDragOver(e, folder.id)}
                        onDragLeave={() => setDragOverFolderId(null)}
                        onDrop={e => handleDrop(e, folder.id)}
                      >
                        <span className="text-muted-foreground flex-shrink-0">
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </span>
                        {enFormation && depth === 0
                          ? <GraduationCap size={14} className="text-amber-500 flex-shrink-0" />
                          : enFormation
                            ? <BookOpen size={14} className="text-amber-500 flex-shrink-0" />
                            : isExpanded
                              ? <FolderOpen size={14} className="text-yellow-500 flex-shrink-0" />
                              : <Folder size={14} className="text-yellow-500 flex-shrink-0" />
                        }

                        {renamingFolderId === folder.id ? (
                          <>
                            <input
                              type="text"
                              value={renameFolderName}
                              onChange={e => setRenameFolderName(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') { e.preventDefault(); submitRenameFolder(folder.id) }
                                else if (e.key === 'Escape') { setRenamingFolderId(null) }
                              }}
                              onBlur={() => submitRenameFolder(folder.id)}
                              className="flex-1 text-sm font-medium bg-background border border-border rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary min-w-0"
                              autoFocus
                              onClick={e => e.stopPropagation()}
                            />
                            {depth === 0 && (
                              <button
                                onMouseDown={e => e.preventDefault()}
                                onClick={e => { e.stopPropagation(); basculerFormation(folder.id) }}
                                className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-xs flex-shrink-0 border transition-colors ${
                                  folder.formation
                                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-400'
                                    : 'border-border text-muted-foreground hover:text-amber-600 hover:border-amber-500/50'
                                }`}
                                title={folder.formation ? tr('historique.formationRetirer') : tr('historique.formationActiver')}
                                aria-pressed={!!folder.formation}
                              >
                                <GraduationCap size={11} />{tr('historique.formation')}
                              </button>
                            )}
                            <button onClick={e => { e.stopPropagation(); submitRenameFolder(folder.id) }} className="p-1 text-green-600 hover:text-green-700 rounded flex-shrink-0" aria-label={tr('commun.valider')}><Check size={12} /></button>
                          </>
                        ) : (
                          <>
                            <span className="flex-1 text-sm font-medium text-foreground truncate">{folder.name}</span>
                            <span className="text-xs text-muted-foreground flex-shrink-0">{folderNotes.length}</span>
                            {depth === 0 && (
                              <button
                                onClick={e => {
                                  e.stopPropagation()
                                  setCreatingSubfolderIn(folder.id)
                                  setNewSubfolderName('')
                                  setExpandedFolders(prev => new Set(prev).add(folder.id))
                                }}
                                className="p-1 text-muted-foreground hover:text-primary rounded opacity-0 group-hover:opacity-100 flex-shrink-0 transition-opacity"
                                title={tr('historique.nouveauSousDossier')}
                                aria-label={tr('historique.nouveauSousDossier')}
                              >
                                <FolderPlus size={12} />
                              </button>
                            )}
                            <button
                              onClick={e => startRenameFolder(folder, e)}
                              className="p-1 text-muted-foreground hover:text-primary rounded opacity-0 group-hover:opacity-100 flex-shrink-0 transition-opacity"
                              title={tr('historique.renommer')}
                              aria-label={tr('historique.renommerDossier')}
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              onClick={e => { e.stopPropagation(); setDeleteFolderConfirmId(folder.id) }}
                              className="p-1 text-muted-foreground hover:text-destructive rounded opacity-0 group-hover:opacity-100 flex-shrink-0 transition-opacity"
                              title={tr('historique.supprimerDossier')}
                              aria-label={tr('historique.supprimerDossier')}
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>

                      {/* Sous-dossiers + notes du dossier */}
                      {isExpanded && (
                        <div className={enFormation ? 'ml-3 pl-2 border-l border-amber-500/30 space-y-0.5 mt-0.5' : 'ml-4 space-y-0.5 mt-0.5'}>
                          {subfolders.map(sf => renderFolder(sf, 1))}
                          {creatingSubfolderIn === folder.id && (
                            <div className="flex items-center gap-2 px-2 py-1.5">
                              <Folder size={13} className="text-yellow-500/80 flex-shrink-0" />
                              <input
                                type="text"
                                value={newSubfolderName}
                                onChange={e => setNewSubfolderName(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') { e.preventDefault(); submitNewSubfolder(folder.id) }
                                  else if (e.key === 'Escape') { setCreatingSubfolderIn(null); setNewSubfolderName('') }
                                }}
                                onBlur={() => submitNewSubfolder(folder.id)}
                                placeholder={tr('historique.nomSousDossier')}
                                className="flex-1 text-sm bg-background border border-border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                autoFocus
                              />
                            </div>
                          )}
                          {folderNotes.length === 0 && subfolders.length === 0 && creatingSubfolderIn !== folder.id ? (
                            <p className="text-xs text-muted-foreground/60 px-3 py-2 italic">{tr('historique.dossierVide')}</p>
                          ) : (
                            enFormation
                              ? episodesDansLOrdre(folderNotes).map((n, i) => renderNoteItem(n, i + 1))
                              : folderNotes.map(n => renderNoteItem(n))
                          )}
                        </div>
                      )}
                    </div>
                  )
                  }

                  return dossiersRacines(folders).map(f => renderFolder(f, 0))
                })()}

                {/* Création inline dossier */}
                {creatingFolder && (
                  <div className="flex items-center gap-2 px-2 py-1.5">
                    <Folder size={14} className="text-yellow-500 flex-shrink-0" />
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={e => setNewFolderName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') { e.preventDefault(); submitNewFolder() }
                        else if (e.key === 'Escape') { setCreatingFolder(false); setNewFolderName('') }
                      }}
                      onBlur={submitNewFolder}
                      placeholder={tr('historique.nomDossier')}
                      className="flex-1 text-sm bg-background border border-border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      autoFocus
                    />
                  </div>
                )}
              </div>
            )}

            {/* Bouton créer dossier (quand aucun dossier et pas en train de créer) */}
            {folders.length === 0 && !creatingFolder && (
              <button
                onClick={() => { setCreatingFolder(true); setNewFolderName('') }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors border border-dashed border-border/50 mb-1"
              >
                <FolderPlus size={14} />
                {tr('historique.nouveauDossier')}
              </button>
            )}

            {/* ── Section Notes libres ── */}
            {freeNotes.length > 0 && (
              <div>
                {folders.length > 0 && (
                  <div
                    className="flex items-center justify-between px-2 py-1.5 mt-1"
                    onDragOver={e => { e.preventDefault(); setDragOverFolderId('__free__') }}
                    onDragLeave={() => setDragOverFolderId(null)}
                    onDrop={handleDropOnFree}
                  >
                    <span className={`text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                      dragOverFolderId === '__free__' ? 'text-primary' : 'text-muted-foreground'
                    }`}>
                      {tr('historique.notes')}
                    </span>
                  </div>
                )}
                <div className="space-y-0.5">
                  {freeNotes.map(n => renderNoteItem(n))}
                </div>
              </div>
            )}

          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border p-3 text-center">
        <p className="text-xs text-muted-foreground">
          {hasFilters
            ? tp('historique.filtreUn', 'historique.filtrePlur', notes.length, { filtre: filteredNotes.length })
            : `${tp('historique.totalUn', 'historique.totalPlur', notes.length)}${folders.length > 0 ? ` · ${tp('historique.dossierUn', 'historique.dossiersPlur', folders.length)}` : ''}`
          }
        </p>
      </div>

      {/* Confirm delete note */}
      <ConfirmDialog
        isOpen={!!deleteConfirmId}
        onConfirm={confirmDeleteNote}
        onCancel={() => setDeleteConfirmId(null)}
        title={tr('historique.supprimerNoteTitre')}
        message={tr('confirmer.irreversible')}
        isLoading={isDeleting}
      />

      {/* Confirm delete folder */}
      <ConfirmDialog
        isOpen={!!deleteFolderConfirmId}
        onConfirm={confirmDeleteFolder}
        onCancel={() => setDeleteFolderConfirmId(null)}
        title={tr('historique.supprimerDossierTitre')}
        message={tr('historique.supprimerDossierMessage')}
        isLoading={isDeletingFolder}
      />
    </div>
  )
}
