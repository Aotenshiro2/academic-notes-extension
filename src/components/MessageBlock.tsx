import { toast } from '../lib/toast'
import React, { useState, useRef, useCallback, useMemo, useEffect, useLayoutEffect } from 'react'
import { srcImage } from '@/lib/src-image'
import { Save, X, Trash2, GripVertical, ChevronUp, FileText, Tag, Pencil, CheckSquare, Check, Crosshair, GraduationCap, Maximize2, Minimize2, Copy, BookOpen, Sparkles } from 'lucide-react'
import { sanitizeHtml } from '@/lib/sanitize'
import { presentationBloc, titreEnTete, texteBrut, estTexteDuCarnet } from '@/lib/presentation-bloc'
import { formatSmartDate } from '@/lib/date-utils'
import storage from '@/lib/storage'
import TagPickerPopup from './TagPickerPopup'
import ConfirmDialog from './ConfirmDialog'
import { t } from '@/lib/i18n'
import type { NoteMessage } from '@/types/academic'

/** Hauteur de la carte repliée (environ 7 lignes de texte), en pixels */
const HAUTEUR_CARTE = 176

interface MessageBlockProps {
  message: NoteMessage
  noteId: string
  onUpdate: (messageId: string, content: string) => Promise<void>
  onDelete: (messageId: string) => Promise<void>
  onTagsUpdate?: () => void
  onImageClick?: (src: string) => void
  onOpenPanel?: () => void
  isReadOnly?: boolean
  /** Sélection multiple façon chat (24/09/2026) : la vue est en mode sélection */
  selectionMode?: boolean
  selected?: boolean
  /** false = bloc déjà rattaché à un trade : coche grisée, le clic ne coche rien */
  selectable?: boolean
  onToggleSelect?: () => void
  /** Absent = pas d'entrée « Sélectionner des blocs » dans la pastille */
  onEnterSelection?: () => void
  /** Premier texte d'une note de cours : affiché en carte (lib/presentation-bloc.ts) */
  enTeteDeCours?: boolean
}

function MessageBlock({
  message,
  noteId,
  onUpdate,
  onDelete,
  onTagsUpdate,
  onImageClick,
  onOpenPanel,
  isReadOnly = false,
  selectionMode = false,
  selected = false,
  selectable = true,
  onToggleSelect,
  onEnterSelection,
  enTeteDeCours = false
}: MessageBlockProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(true)
  const [originalContent, setOriginalContent] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerPosition, setPickerPosition] = useState({ top: 0, bottom: 0, left: 0 })
  // Bouton « tag » flottant proposé sur une sélection (n'ouvre PAS le picker tout seul :
  // sinon la sélection est perdue et souligner / copier / clic droit devient impossible)
  const [tagHint, setTagHint] = useState<{ top: number; bottom: number; left: number } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  // Carte à la ChatGPT : dépliée en entier, contenu plus haut que la carte
  // repliée (fondu + « Agrandir »), texte copié il y a un instant
  const [deplie, setDeplie] = useState(false)
  const [deborde, setDeborde] = useState(false)
  const [copie, setCopie] = useState(false)
  const carteRef = useRef<HTMLDivElement>(null)
  const finEnCours = useRef(false)

  // Comment s'affiche ce texte (11/12/2026, lib/presentation-bloc.ts) :
  // - tuile compacte (à la Claude) pour un long texte collé par l'élève ;
  // - carte pleine largeur (à la ChatGPT) pour un long texte produit par le
  //   Carnet ou en tête d'une note de cours ;
  // - la fiche de cours d'une leçon ne se replie jamais : c'est la
  //   découverte, elle doit se voir d'emblée (retour Brice, 05/12/2026).
  const { presentation, plainText, estimatedLines } = useMemo(() => {
    if (message.type !== 'text') return { presentation: 'normal' as const, plainText: '', estimatedLines: 0 }
    // Decode HTML entities + strip tags via a temporary element
    const tmp = document.createElement('div')
    tmp.innerHTML = message.content
    const plain = (tmp.textContent || tmp.innerText || '').trim()
    return {
      presentation: presentationBloc(message, plain.length, enTeteDeCours),
      plainText: plain,
      estimatedLines: Math.ceil(plain.length / 80)
    }
  }, [message, enTeteDeCours])
  const isLongText = presentation === 'tuile'
  const enCarte = presentation === 'carte'
  const titreCarte = enCarte ? titreEnTete(message.content) : null

  // La carte repliée ne montre le fondu et « Agrandir » que si le texte
  // dépasse vraiment sa hauteur (mesuré, la largeur du panneau varie).
  useLayoutEffect(() => {
    if (!enCarte) return
    const el = contentRef.current
    if (!el) return
    const mesurer = () => setDeborde(el.scrollHeight > HAUTEUR_CARTE + 8)
    mesurer()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(mesurer)
    ro.observe(el)
    return () => ro.disconnect()
  }, [enCarte, message.content])

  const startEditing = useCallback(() => {
    if (message.type !== 'text') return
    setIsCollapsed(false) // Always expand before editing
    setOriginalContent(message.content)
    setIsEditing(true)
    setTimeout(() => {
      contentRef.current?.focus()
    }, 0)
  }, [message])

  const saveChanges = useCallback(async () => {
    if (!contentRef.current) return

    try {
      setIsSaving(true)
      const newContent = sanitizeHtml(contentRef.current.innerHTML)
      await onUpdate(message.id, newContent)
      setIsEditing(false)
      // Re-collapse if still long after edit
      setIsCollapsed(true)
    } catch (error) {
      console.error('Error saving message:', error)
      toast.error(t('bloc.erreurSauvegarde'))
    } finally {
      setIsSaving(false)
    }
  }, [message.id, onUpdate])

  const cancelEditing = useCallback(() => {
    if (contentRef.current) {
      contentRef.current.innerHTML = originalContent
    }
    setIsEditing(false)
    setIsCollapsed(true)
  }, [originalContent])

  // Carte : l'édition sur place se termine par Échap ou un clic en dehors,
  // et ENREGISTRE (comme ChatGPT, pas de bouton Sauver). Rien n'est écrit si
  // le texte n'a pas changé ; le verrou évite la double écriture Échap + blur.
  const terminerEdition = useCallback(async () => {
    if (finEnCours.current || !contentRef.current) return
    if (sanitizeHtml(contentRef.current.innerHTML) === sanitizeHtml(originalContent)) {
      setIsEditing(false)
      return
    }
    finEnCours.current = true
    try {
      await saveChanges()
    } finally {
      finEnCours.current = false
    }
  }, [originalContent, saveChanges])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (pickerOpen) return
      e.preventDefault()
      if (enCarte) void terminerEdition()
      else cancelEditing()
    }
    if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      saveChanges()
    }
  }, [cancelEditing, saveChanges, enCarte, terminerEdition, pickerOpen])

  // Confirmation via une vraie boîte de l'app (jamais `confirm()` natif : le
  // navigateur laisse l'utilisateur cocher « ne plus afficher », ce qui rendait
  // la suppression définitivement impossible sans aller dans les réglages Chrome)
  const handleDelete = useCallback(() => setConfirmDelete(true), [])

  const confirmDeleteNow = useCallback(async () => {
    setConfirmDelete(false)
    await onDelete(message.id)
  }, [message.id, onDelete])

  // Sur une sélection, on propose seulement un petit bouton « tag » : la sélection
  // reste intacte, donc souligner (Ctrl+U), copier/coller et le clic droit marchent.
  const handleMouseUp = useCallback(() => {
    if (!isEditing) return
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) return setTagHint(null)
    if (!contentRef.current) return
    const range = selection.getRangeAt(0)
    if (!contentRef.current.contains(range.commonAncestorContainer)) return setTagHint(null)
    const rect = range.getBoundingClientRect()
    setTagHint({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
  }, [isEditing])

  // Ouvre le picker depuis le bouton flottant (mousedown neutralisé en amont pour
  // que le clic ne détruise pas la sélection en cours)
  const openTagPicker = useCallback(() => {
    if (tagHint) setPickerPosition(tagHint)
    setTagHint(null)
    setPickerOpen(true)
  }, [tagHint])

  // Le bouton disparaît dès que la sélection est vidée (clic ailleurs, Échap…)
  useEffect(() => {
    if (!tagHint) return
    const onSelectionChange = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) setTagHint(null)
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [tagHint])

  useEffect(() => {
    if (!isEditing) setTagHint(null)
  }, [isEditing])

  const handleAddTag = useCallback(async (tagName: string) => {
    const current = message.tags ?? []
    if (current.includes(tagName)) return
    await storage.updateMessageTags(noteId, message.id, [...current, tagName])
    onTagsUpdate?.()
  }, [noteId, message.id, message.tags, onTagsUpdate])

  const handleRemoveTag = useCallback(async (tagName: string) => {
    const current = message.tags ?? []
    await storage.updateMessageTags(noteId, message.id, current.filter(t => t !== tagName))
    onTagsUpdate?.()
  }, [noteId, message.id, message.tags, onTagsUpdate])

  const handleClick = useCallback((e: React.MouseEvent) => {
    // For standalone image messages, open lightbox
    if (message.type !== 'text' && message.type !== 'meta' && onImageClick) {
      e.stopPropagation()
      onImageClick(srcImage(message.content))
      return
    }

    // For images embedded inside text content (<img> in HTML), open lightbox
    const target = e.target as HTMLElement
    if (target.tagName === 'IMG' && onImageClick && !isEditing) {
      e.stopPropagation()
      const src = (target as HTMLImageElement).src
      if (src) {
        onImageClick(src)
        return
      }
    }

    // Le clic simple sur du texte n'édite PLUS rien (retour Brice 24/09/2026,
    // qui revient sur son choix d'origine) : chaque clic pour sélectionner,
    // relire ou poser le curseur ailleurs faisait basculer le bloc en édition.
    // L'édition passe par le double-clic (handleDoubleClick) ou le crayon de
    // la pastille ; le clic simple sert désormais à la sélection multiple.
  }, [message, isEditing, onImageClick])

  // Double-clic = édition. Mêmes gardes que l'ancien clic : pas en lecture
  // seule, pas sur une tuile longue repliée (son clic ouvre le panneau), pas
  // sur une image intégrée (son clic ouvre déjà la visionneuse).
  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).tagName === 'IMG') return
    if (!isReadOnly && !isEditing && (!isLongText || !isCollapsed)) {
      startEditing()
    }
  }, [isReadOnly, isEditing, isLongText, isCollapsed, startEditing])

  // Mode sélection : le bloc en cours d'édition n'y participe pas (sinon
  // chaque clic pour placer le curseur cocherait/décocherait le bloc).
  const enSelection = selectionMode && !isEditing

  // En mode sélection, TOUT clic sur le bloc bascule la coche : on l'arrête
  // en phase de CAPTURE, avant qu'il n'atteigne la visionneuse, le panneau
  // d'une tuile longue ou un bouton de la pastille. Le double-clic est
  // neutralisé de la même façon (il n'ouvre pas l'édition au passage).
  const interceptSelection = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'click' && selectable) onToggleSelect?.()
  }, [selectable, onToggleSelect])

  const selectionProps = enSelection
    ? { onClickCapture: interceptSelection, onDoubleClickCapture: interceptSelection }
    : {}

  // Sans la classe `group`, aucune révélation au survol ne se déclenche dans
  // le bloc (pastille, poubelles, poignée) : en mode sélection, elles
  // proposeraient des gestes que le clic ne peut plus atteindre. Retirer une
  // classe ne change rien à la mise en page. Le fond et l'anneau d'un bloc
  // coché passent par background et box-shadow : zéro décalage non plus.
  const groupe = enSelection ? '' : 'group'
  const selectionClass = enSelection
    ? `cursor-pointer rounded-lg ${selected ? 'bg-primary/5 ring-1 ring-primary/30' : ''}`
    : ''

  // Coche en SURIMPRESSION (absolute) au coin haut gauche : elle n'occupe
  // aucune place dans le flux, rien ne bouge quand le mode s'ouvre.
  const caseSelection = enSelection ? (
    <span
      className={`absolute -top-1.5 -left-1.5 z-20 flex items-center justify-center w-[18px] h-[18px] rounded-full border shadow-sm transition-colors ${
        !selectable
          ? 'bg-muted border-border text-muted-foreground/50'
          : selected
            ? 'bg-primary border-primary text-primary-foreground'
            : 'bg-popover border-border'
      }`}
      title={!selectable ? t('bloc.dejaDansTrade') : selected ? t('bloc.retirerSelection') : t('bloc.ajouterSelection')}
      aria-hidden="true"
    >
      {!selectable ? <Crosshair size={9} /> : selected ? <Check size={11} strokeWidth={3} /> : null}
    </span>
  ) : null

  // Render meta message — métadonnée de capture (date, titre, URL) : ligne
  // discrète, pas de tags, pas d'édition ; suppression possible
  // Rôle du bloc dans une capture : décide du titre et de l'accent.
  const roleBloc = message.metadata?.bloc

  if (message.type === 'meta') {
    return (
      <div className="group relative flex items-start gap-1.5">
        <p className="flex-1 text-[11px] italic text-muted-foreground/60 leading-relaxed break-all">
          {message.content}
        </p>
        {!isReadOnly && (
          <button
            onClick={handleDelete}
            className="p-1 text-muted-foreground/40 hover:text-red-500 rounded opacity-0 group-hover:opacity-100 flex-shrink-0"
            title={t('bloc.supprimerMeta')}
            aria-label={t('bloc.supprimerMeta')}
          >
            <Trash2 size={11} />
          </button>
        )}
        <ConfirmDialog
          isOpen={confirmDelete}
          title={t('bloc.supprimerMetaTitre')}
          message={t('bloc.supprimerMetaMessage')}
          onConfirm={confirmDeleteNow}
          onCancel={() => setConfirmDelete(false)}
        />
      </div>
    )
  }

  // Render image message
  if (message.type !== 'text') {
    return (
      <div className={`${groupe} relative ${selectionClass}`} {...selectionProps}>
        {caseSelection}
        {/* Aucun effet d'opacité au survol de l'image (retiré le 29/10/2026,
            même vidéo de Franky, la 3e fois que ce fantôme revient). Avec
            `transition-opacity hover:opacity-90`, Chrome sortait la capture
            dans une couche composite le temps de l'animation, et cette couche
            restait peinte une deuxième fois, plus haut, par-dessus le texte du
            dessus. Même mécanisme qu'en 1.7.1 (display) et en 1.8.7
            (transition-all) : rien de ce qui a la taille d'une image ne doit
            s'animer au survol. Le curseur loupe suffit à dire qu'elle
            s'agrandit au clic.
            1.8.12 (03/11/2026, le fantôme revenait en 1.8.11) : la vidéo de
            Franky montre le fantôme pendant le fondu des pastilles, pas
            après. Mesuré dans Edge : au survol d'une image, la poubelle posée
            dessus et la pastille de l'heure, en `transition-opacity`, créaient
            DEUX couches composites le temps du fondu (150 ms), détruites
            ensuite. Plus AUCUN fondu sur ce qui apparaît au survol d'un bloc
            (poubelles, pastille, poignée, « + tag », bande d'insertion) :
            elles apparaissent d'un coup, sans couche. */}
        <img
          src={srcImage(message.content)}
          alt={message.metadata?.alt || 'Image'}
          loading="lazy"
          decoding="async"
          className={`max-w-full rounded-lg ${enSelection ? '' : 'cursor-zoom-in'}`}
          onClick={handleClick}
        />
        {/* Capture prise par le Carnet au lancement ou à la clôture du trade
            (1.8.13) : le moment, le symbole, l'unité de temps et l'heure,
            sous l'image. Texte simple, rien qui s'anime. */}
        {(message.auto || message.captureUT) && message.metadata?.alt && (
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{message.metadata.alt}</p>
        )}

        {/* Delete button for images */}
        {!isReadOnly && (
          <button
            onClick={handleDelete}
            className="absolute top-2 right-2 p-1.5 bg-red-500/80 hover:bg-red-600 text-white rounded-full opacity-0 group-hover:opacity-100"
            title={t('bloc.supprimerImage')}
            aria-label={t('bloc.supprimerImage')}
          >
            <Trash2 size={14} />
          </button>
        )}

        {/* Pied de bloc : heure + tags sur une seule ligne */}
        <MessageFooter
          timestamp={message.timestamp}
          tags={message.tags}
          isReadOnly={isReadOnly}
          onRemoveTag={handleRemoveTag}
          onOpenPicker={(rect) => {
            setPickerPosition({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
            setPickerOpen(true)
          }}
          onEnterSelection={onEnterSelection}
        />

        {pickerOpen && (
          <TagPickerPopup
            position={pickerPosition}
            currentTags={message.tags ?? []}
            onAdd={handleAddTag}
            onRemove={handleRemoveTag}
            onClose={() => setPickerOpen(false)}
          />
        )}

        {/* BUG FIX 1.6.7 : le dialog n'était rendu que dans la branche texte —
            cliquer la poubelle d'une image ne montrait RIEN (suppression impossible) */}
        <ConfirmDialog
          isOpen={confirmDelete}
          title={t('bloc.supprimerImageTitre')}
          message={t('bloc.supprimerImageMessage')}
          onConfirm={confirmDeleteNow}
          onCancel={() => setConfirmDelete(false)}
        />
      </div>
    )
  }

  // Carte pleine largeur à la ChatGPT (11/12/2026, retour Brice) : pour un
  // long texte que le Carnet a produit (capture, transcription, étude) ou en
  // tête d'une note de cours. On lit d'emblée ~7 lignes puis un fondu ;
  // « Agrandir » déplie sur place ; un clic dans le texte le modifie là où
  // on a cliqué ; Échap ou un clic en dehors enregistre.
  if (enCarte) {
    const plie = !deplie && !isEditing
    const libelle = titreCarte || (estTexteDuCarnet(message) ? t('bloc.texteDuCarnet') : '')

    const ouvrirEditionIci = (e: React.MouseEvent) => {
      const cible = e.target as HTMLElement
      // Une image ouvre la visionneuse, un lien (horodatage d'une
      // transcription) garde son geste
      if (cible.tagName === 'IMG') return handleClick(e)
      if (isReadOnly || isEditing || cible.closest('a')) return
      // Une sélection en cours (pour copier un passage) n'ouvre pas l'édition
      const sel = window.getSelection()
      if (sel && !sel.isCollapsed) return
      const { clientX, clientY } = e
      setOriginalContent(message.content)
      setIsEditing(true)
      setTimeout(() => {
        const el = contentRef.current
        if (!el) return
        el.focus()
        // Curseur posé là où l'élève a cliqué, pas au début du texte
        const range = document.caretRangeFromPoint?.(clientX, clientY)
        if (range && el.contains(range.startContainer)) {
          const s = window.getSelection()
          s?.removeAllRanges()
          s?.addRange(range)
        }
      }, 0)
    }

    const surSortie = (e: React.FocusEvent) => {
      if (!isEditing || pickerOpen) return
      const vers = e.relatedTarget as Node | null
      if (vers && carteRef.current?.contains(vers)) return
      void terminerEdition()
    }

    const copier = async (e: React.MouseEvent) => {
      e.stopPropagation()
      try {
        await navigator.clipboard.writeText(texteBrut(message.content))
        setCopie(true)
        setTimeout(() => setCopie(false), 1500)
      } catch {
        toast.error(t('bloc.copieImpossible'))
      }
    }

    const boutonEntete = 'p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors'

    return (
      <div className={`${groupe} relative ${selectionClass}`} {...selectionProps}>
        {caseSelection}
        <div ref={carteRef} className={`rounded-xl border bg-background ${isEditing ? 'border-primary/50' : 'border-border/60'}`}>
          {/* En-tête : titre en léger, copier, agrandir. Collant quand la carte
              est dépliée, pour que « Réduire » reste à portée en lisant. */}
          <div className={`flex items-center gap-1.5 px-3 py-1.5 border-b border-border/40 rounded-t-xl bg-background/95 ${deplie ? 'sticky top-0 z-10' : ''}`}>
            <Sparkles size={11} className="flex-shrink-0 text-muted-foreground/60" />
            <span className="flex-1 min-w-0 truncate text-[11px] text-muted-foreground">{libelle}</span>
            <button
              onClick={copier}
              className={boutonEntete}
              title={copie ? t('bloc.copie') : t('bloc.copier')}
              aria-label={copie ? t('bloc.copie') : t('bloc.copier')}
            >
              {copie ? <Check size={12} /> : <Copy size={12} />}
            </button>
            {(deborde || deplie) && !isEditing && (
              <button
                onClick={e => { e.stopPropagation(); setDeplie(d => !d) }}
                className={boutonEntete}
                title={deplie ? t('bloc.reduire') : t('bloc.agrandir')}
                aria-label={deplie ? t('bloc.reduire') : t('bloc.agrandir')}
              >
                {deplie ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              </button>
            )}
          </div>

          <div className="relative px-3 py-2">
            {/* Même contenu éditable que les autres blocs (contentRef,
                sauvegarde, tag sur une sélection). Le titre repris dans
                l'en-tête est masqué hors édition, pas supprimé. Aucune
                transition sur la hauteur : rien de ce qui a la taille d'un
                bloc ne s'anime (voir les fantômes de l'image plus haut). */}
            <div
              ref={contentRef}
              contentEditable={isEditing}
              suppressContentEditableWarning={true}
              onClick={ouvrirEditionIci}
              onMouseUp={!isReadOnly ? handleMouseUp : undefined}
              onKeyDown={isEditing ? handleKeyDown : undefined}
              onBlur={surSortie}
              title={!isReadOnly && !isEditing && !enSelection ? t('bloc.cliquerPourModifier') : undefined}
              style={plie ? { maxHeight: HAUTEUR_CARTE } : undefined}
              className={[
                'prose prose-sm max-w-none text-foreground/90 leading-relaxed outline-none overflow-hidden',
                '[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1',
                '[&_img]:max-w-full [&_img]:cursor-zoom-in [&_*]:max-w-full [&_hr]:my-3 [&_hr]:border-border/40',
                titreCarte && !isEditing ? '[&>hr:first-child]:hidden [&>p:first-of-type]:hidden' : '',
                !isReadOnly && !isEditing ? 'cursor-text' : '',
              ].filter(Boolean).join(' ')}
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(message.content) }}
            />
            {plie && deborde && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 rounded-b-xl bg-gradient-to-t from-background to-transparent" />
            )}
          </div>

          {isEditing && (
            <p className="px-3 pb-1.5 text-[10px] text-muted-foreground">
              {isSaving ? '...' : t('bloc.editionEnCours')}
            </p>
          )}
        </div>

        {tagHint && !pickerOpen && (
          <button
            onMouseDown={e => e.preventDefault()}
            onClick={openTagPicker}
            className="fixed z-50 flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-border bg-popover text-foreground shadow-lg hover:bg-muted transition-colors -translate-x-1/2"
            style={{ top: Math.max(tagHint.top - 34, 4), left: tagHint.left }}
            title={t('bloc.taguerSelection')}
          >
            <Tag size={11} />
            {t('bloc.taguer')}
          </button>
        )}

        {pickerOpen && (
          <TagPickerPopup
            position={pickerPosition}
            currentTags={message.tags ?? []}
            onAdd={handleAddTag}
            onRemove={handleRemoveTag}
            onClose={() => setPickerOpen(false)}
          />
        )}

        <ConfirmDialog
          isOpen={confirmDelete}
          title={t('bloc.supprimerBlocTitre')}
          message={t('bloc.supprimerBlocMessage')}
          onConfirm={confirmDeleteNow}
          onCancel={() => setConfirmDelete(false)}
        />

        {!isEditing && (
          <MessageFooter
            timestamp={message.timestamp}
            tags={message.tags}
            isReadOnly={isReadOnly}
            onRemoveTag={handleRemoveTag}
            onOpenPicker={(rect) => {
              setPickerPosition({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
              setPickerOpen(true)
            }}
            onDelete={handleDelete}
            onStartEdit={startEditing}
            onEnterSelection={onEnterSelection}
          />
        )}
      </div>
    )
  }

  // Render collapsed long text — tuile portrait 3:4 façon chip « PASTED » de
  // Claude Desktop (inspiration Brice 28/08) : petite carte, texte brut
  // minuscule qui remplit la tuile, badge en bas à gauche.
  if (isLongText && isCollapsed && !isEditing) {
    return (
      <div className={`${groupe} relative block w-fit ${selectionClass}`} {...selectionProps}>
        {caseSelection}
        <div
          onClick={() => onOpenPanel ? onOpenPanel() : setIsCollapsed(false)}
          className="cursor-pointer rounded-xl border border-border/50 bg-muted/30 hover:bg-muted/50 transition-colors overflow-hidden w-[132px] h-[140px] flex flex-col p-2.5"
        >
          <p className="flex-1 overflow-hidden text-[9px] text-foreground/50 leading-snug break-words">
            {plainText.slice(0, 320)}
          </p>
          <div className="mt-1.5 flex-shrink-0">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-border/60 bg-background/70 text-[8px] font-semibold uppercase tracking-wide text-muted-foreground/70">
              <FileText size={8} className="flex-shrink-0" />
              {t('bloc.lignes', { n: estimatedLines })}
            </span>
          </div>
        </div>

        {/* Deux gestes visibles sous la tuile (11/12/2026) : modifier sur
            place, ou lire le texte entier dans le panneau de lecture. Toujours
            rendus : rien ne bouge à l'entrée du mode sélection. */}
        <div className="mt-1 flex items-center gap-1">
          {!isReadOnly && (
            <button
              onClick={e => { e.stopPropagation(); startEditing() }}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-border/60 bg-background text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              title={t('bloc.modifierTexteAide')}
            >
              <Pencil size={10} className="flex-shrink-0" />
              {t('bloc.modifierCourt')}
            </button>
          )}
          <button
            onClick={e => { e.stopPropagation(); if (onOpenPanel) onOpenPanel(); else setIsCollapsed(false) }}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-border/60 bg-background text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title={t('bloc.lireAide')}
          >
            <BookOpen size={10} className="flex-shrink-0" />
            {t('bloc.lire')}
          </button>
        </div>

        {/* Delete button */}
        {!isReadOnly && (
          <button
            onClick={(e) => { e.stopPropagation(); handleDelete() }}
            className="absolute -top-1.5 -right-1.5 p-1 bg-red-500/80 hover:bg-red-600 text-white rounded-full opacity-0 group-hover:opacity-100"
            aria-label={t('bloc.supprimerMessage')}
          >
            <Trash2 size={11} />
          </button>
        )}

        {/* BUG FIX 1.6.7 : même manque que la branche image — sans dialog ici,
            supprimer un long texte replié était silencieusement impossible */}
        <ConfirmDialog
          isOpen={confirmDelete}
          title={t('bloc.supprimerBlocTitre')}
          message={t('bloc.supprimerBlocMessage')}
          onConfirm={confirmDeleteNow}
          onCancel={() => setConfirmDelete(false)}
        />
      </div>
    )
  }

  // Render text message (normal or expanded long text)
  return (
    <div className={`${groupe} relative ${selectionClass}`} {...selectionProps}>
      {caseSelection}
      {/* Edit controls */}
      {!isReadOnly && (
        <div className="absolute -left-8 top-0 opacity-0 group-hover:opacity-100 flex flex-col gap-1">
          <button
            className="p-1 text-muted-foreground hover:text-foreground rounded"
            title={t('bloc.reorganiserAide')}
            aria-label={t('bloc.reorganiser')}
          >
            <GripVertical size={14} />
          </button>
        </div>
      )}

      {/* Collapse header for expanded long text — sticky so it stays visible while scrolling */}
      {isLongText && !isEditing && (
        <div className="sticky top-0 z-10 flex items-center justify-between mb-2 py-1 bg-background/90 backdrop-blur-sm rounded border-b border-border/20">
          <button
            onClick={() => setIsCollapsed(true)}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <FileText size={12} />
            <span className="font-medium">{t('bloc.contenuColle')}</span>
            <ChevronUp size={12} />
          </button>
          <span className="text-[10px] text-muted-foreground/50 pr-1">{t('bloc.environLignes', { n: estimatedLines })}</span>
        </div>
      )}

      {/* Contenu. Un bloc de capture (points clés, résumé) porte son titre et
          son accent : passés de carte à bloc, ils se noyaient dans le fil
          (retour Brice, 01/09). Même palette que les anciennes cartes. */}
      <div
        className={[
          isLongText && !isEditing ? 'border-l-2 border-border/40 pl-3 overflow-hidden' : '',
          roleBloc === 'points-cles' ? 'p-3 bg-amber-500/5 border border-amber-500/20 rounded-lg' : '',
          roleBloc === 'resume' ? 'p-3 bg-primary/5 border border-primary/20 rounded-lg' : '',
          roleBloc === 'fiche-lecon' ? [
            'p-4 bg-yellow-400/10 border-2 border-yellow-500/60 rounded-xl shadow-sm',
            '[&_h3]:text-[15px] [&_h3]:font-bold [&_h3]:mt-3 [&_h3]:mb-1',
            '[&_h4]:text-sm [&_h4]:font-semibold [&_h4]:mt-4 [&_h4]:mb-1 [&_h4]:text-yellow-800 dark:[&_h4]:text-yellow-300',
            '[&_blockquote]:border-l-4 [&_blockquote]:border-yellow-500/70 [&_blockquote]:bg-yellow-500/10 [&_blockquote]:pl-3 [&_blockquote]:py-1 [&_blockquote]:not-italic [&_blockquote]:rounded-r',
          ].join(' ') : '',
        ].filter(Boolean).join(' ')}
      >
        {roleBloc && (
          <h3 className={`font-semibold mb-2 ${
            roleBloc === 'points-cles' ? 'text-sm text-amber-600 dark:text-amber-400'
              : roleBloc === 'fiche-lecon' ? 'flex items-center gap-1.5 text-[15px] text-yellow-700 dark:text-yellow-300' : 'text-sm text-primary'
          }`}>
            {roleBloc === 'fiche-lecon' && <GraduationCap size={17} className="flex-shrink-0" />}
            {roleBloc === 'points-cles' ? t('note.pointsCles') : roleBloc === 'fiche-lecon' ? t('fiche.titre') : t('note.resume')}
            {roleBloc === 'fiche-lecon' && message.metadata?.ficheLecon?.statut !== 'relue' && (
              <span className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase bg-yellow-500/20 text-yellow-800 dark:text-yellow-200">
                {t('fiche.brouillon')}
              </span>
            )}
          </h3>
        )}
        {/* `transition-colors` et SURTOUT PAS `transition-all` (corrigé le
            13/09/2026, bug d'affichage remonté par Franky). Les classes de ce
            bloc basculent entre `p-2 -m-2` au survol et `border-2 p-3` en
            édition : avec `transition-all`, Chrome animait le padding, la
            marge ET la bordure, donc la largeur du texte changeait image par
            image et le paragraphe se recoupait à chaque frame. Il promeut en
            plus l'élément en couche composite le temps de l'animation, et
            laissait derrière lui une couche morte — le texte peint une
            deuxième fois, plus haut et coupé plus étroit, par-dessus l'image
            du dessus. Seule la couleur de fond a besoin d'être animée ici.
            Plus de `cursor-pointer` hors sélection (24/09/2026) : le clic
            simple n'édite plus, une main promettrait un geste qui n'existe
            pas. `p-2 -m-2` reste identique dans tous les modes (pas de reflow). */}
        <div
          ref={contentRef}
          contentEditable={isEditing}
          suppressContentEditableWarning={true}
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
          onMouseUp={!isReadOnly ? handleMouseUp : undefined}
          onKeyDown={isEditing ? handleKeyDown : undefined}
          className={`
            prose prose-sm max-w-none text-foreground/90 leading-relaxed rounded-lg transition-colors outline-none
            [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1
            [&_img]:max-w-full [&_img]:cursor-zoom-in
            [&_*]:max-w-full
            ${isEditing
              ? 'border-2 border-primary/40 bg-background p-3 focus:border-primary'
              : `${enSelection ? 'cursor-pointer' : ''} hover:bg-muted/30 p-2 -m-2`
            }
          `}
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(message.content) }}
        />
      </div>

      {/* Bouton « tag » flottant sur la sélection — onMouseDown neutralisé pour ne pas
          casser la sélection ; il n'apparaît que si l'utilisateur sélectionne du texte */}
      {tagHint && !pickerOpen && (
        <button
          onMouseDown={e => e.preventDefault()}
          onClick={openTagPicker}
          className="fixed z-50 flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-border bg-popover text-foreground shadow-lg hover:bg-muted transition-colors -translate-x-1/2"
          style={{ top: Math.max(tagHint.top - 34, 4), left: tagHint.left }}
          title={t('bloc.taguerSelection')}
        >
          <Tag size={11} />
          {t('bloc.taguer')}
        </button>
      )}

      {pickerOpen && (
        <TagPickerPopup
          position={pickerPosition}
          currentTags={message.tags ?? []}
          onAdd={handleAddTag}
          onRemove={handleRemoveTag}
          onClose={() => setPickerOpen(false)}
        />
      )}

      <ConfirmDialog
        isOpen={confirmDelete}
        title={t('bloc.supprimerBlocTitre')}
        message={t('bloc.supprimerBlocMessage')}
        onConfirm={confirmDeleteNow}
        onCancel={() => setConfirmDelete(false)}
      />

      {/* Editing controls */}
      {isEditing && (
        <div className="flex items-center gap-2 mt-2">
          <button
            onClick={saveChanges}
            disabled={isSaving}
            className="flex items-center gap-1 px-2 py-1 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
          >
            <Save size={12} />
            <span>{isSaving ? '...' : t('bloc.sauver')}</span>
          </button>
          <button
            onClick={cancelEditing}
            disabled={isSaving}
            className="flex items-center gap-1 px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded disabled:opacity-50"
          >
            <X size={12} />
            <span>{t('commun.annuler')}</span>
          </button>
          <button
            onClick={handleDelete}
            disabled={isSaving}
            className="flex items-center gap-1 px-2 py-1 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 rounded disabled:opacity-50 ml-auto"
          >
            <Trash2 size={12} />
            <span>{t('commun.supprimer')}</span>
          </button>
        </div>
      )}

      {/* Pied de bloc : heure + tags + suppression, sur une seule ligne */}
      {!isEditing && (
        <MessageFooter
          timestamp={message.timestamp}
          tags={message.tags}
          isReadOnly={isReadOnly}
          onRemoveTag={handleRemoveTag}
          onOpenPicker={(rect) => {
            setPickerPosition({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
            setPickerOpen(true)
          }}
          onDelete={handleDelete}
          onStartEdit={startEditing}
          onEnterSelection={onEnterSelection}
        />
      )}
    </div>
  )
}

interface MessageFooterProps {
  timestamp: number
  tags?: string[]
  isReadOnly: boolean
  onRemoveTag: (tag: string) => void
  onOpenPicker: (rect: DOMRect) => void
  /** Absent = pas de suppression depuis le pied (l'image a sa poubelle en surimpression) */
  onDelete?: () => void
  /** Crayon « Modifier ce bloc » : le geste explicite qui remplace le clic
   *  direct (24/09/2026). Absent = bloc non éditable (image) */
  onStartEdit?: () => void
  /** Entrée dans la sélection multiple, ce bloc déjà coché. Absent = bloc
   *  non sélectionnable (déjà rattaché à un trade) */
  onEnterSelection?: () => void
}

/**
 * Pied de bloc unique : heure + tags + « + tag » + suppression sur UNE ligne,
 * toujours SOUS le bloc, quel que soit son type.
 *
 * Avant : les tags étaient au-dessus d'un bloc texte mais en dessous d'un bloc
 * image (les deux rangées se télescopaient quand les deux blocs se suivaient),
 * et la rangée de tags était rendue même vide pour réserver sa place — ce qui
 * empilait rangée de tags + ligne d'heure + marges et cassait la lecture
 * suivie du texte (retour Brice 04/08). Deuxième passe (28/08) : même la
 * ligne unique de 16 px doublait la hauteur des messages courts — sans tags,
 * le pied sort du flux et devient une pastille en surimpression au survol ;
 * la rangée en flux ne subsiste que quand des tags existent.
 */
function MessageFooter({ timestamp, tags, isReadOnly, onRemoveTag, onOpenPicker, onDelete, onStartEdit, onEnterSelection }: MessageFooterProps) {
  if (isReadOnly && (!tags || tags.length === 0)) return null

  // Sélectionner / modifier : mêmes boutons dans les deux variantes, posés
  // juste avant la poubelle. Rendus même hors survol (l'opacité du parent les
  // cache) : l'espace est réservé, le survol ne déplace rien.
  const boutonsActions = !isReadOnly && (
    <>
      {onEnterSelection && (
        // blur() : sans lui, le bouton garde le focus et le `focus-within` de
        // la pastille la laisse affichée pendant tout le mode sélection.
        <button
          onClick={e => { e.stopPropagation(); e.currentTarget.blur(); onEnterSelection() }}
          className="p-0.5 text-muted-foreground/50 hover:text-primary rounded transition-colors"
          title={t('bloc.selectionner')}
          aria-label={t('bloc.selectionner')}
        >
          <CheckSquare size={11} />
        </button>
      )}
      {onStartEdit && (
        <button
          onClick={e => { e.stopPropagation(); onStartEdit() }}
          className="p-0.5 text-muted-foreground/50 hover:text-primary rounded transition-colors"
          title={t('bloc.modifierAide')}
          aria-label={t('bloc.modifier')}
        >
          <Pencil size={11} />
        </button>
      )}
    </>
  )

  // Sans tags, le pied ne prend AUCUNE place dans le flux : chaque bloc
  // réservait 16 px + l'espacement pour une ligne vide la plupart du temps,
  // ce qui doublait la hauteur des messages d'une ligne et donnait un rendu
  // « chat aéré » au lieu d'un document (retour Brice 28/08). Les commandes
  // (date, + tag, poubelle) deviennent une pastille en surimpression au
  // survol — zéro décalage de mise en page (même leçon que le bouton d'envoi
  // de la capture bar).
  // ⚠️ Révélation par OPACITÉ, jamais par display : basculer le display au
  // survol laissait des artefacts de peinture (zone basse fantôme en
  // surimpression du texte, vidéo Brice du 29/08). L'opacité se compose sur
  // le GPU sans re-peindre la zone.
  //
  // ⚠️ `bottom-full` et pas `-top-2.5` (corrigé le 13/09/2026). La pastille
  // fait une vingtaine de pixels ; posée à −10 px, elle était à cheval sur le
  // bord du bloc et masquait la moitié de sa PREMIÈRE LIGNE — on ne voyait
  // plus les mots qu'on était en train de lire. L'écart entre blocs
  // (`space-y-1.5`, 6 px) ne peut pas l'accueillir, il faut donc mordre
  // quelque part : on mord au-dessus, sur la fin du bloc précédent, qu'on
  // n'est pas en train de lire. C'est le compromis des barres flottantes des
  // éditeurs. Le fond opaque (`bg-popover` + bordure + ombre) reste
  // indispensable pour qu'elle occulte proprement au lieu de se mélanger.
  // ⚠️ Pas de MARGE entre la pastille et le bloc (corrigé le 17/09/2026, bug
  // remonté par Brice) : le `mb-0.5` créait 2 px de vide — en allant du bloc
  // vers « + tag », le curseur traversait ce vide, le :hover du groupe tombait,
  // pointer-events-none retombait, et la pastille mourait avant d'être
  // atteinte. Le conteneur touche maintenant le bloc (bottom-full, marge
  // zéro) et l'écart visuel est un PADDING intérieur (pb-0.5) : tout le
  // rectangle est survolable, le hover ne se perd jamais en route.
  if (!tags || tags.length === 0) {
    return (
      <div className="absolute bottom-full right-0 z-20 pb-0.5 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto">
      <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-border bg-popover shadow-sm text-[10px] text-muted-foreground">
        <span>{formatSmartDate(timestamp)}</span>
        <button
          onClick={e => { e.stopPropagation(); onOpenPicker(e.currentTarget.getBoundingClientRect()) }}
          className="inline-flex items-center px-1.5 py-0.5 text-[10px] rounded-full border border-dashed border-muted-foreground/30 text-muted-foreground/60 hover:border-primary/40 hover:text-primary transition-colors"
          aria-label={t('note.ajouterTag')}
        >
          {t('bloc.plusTag')}
        </button>
        {boutonsActions}
        {onDelete && (
          <button
            onClick={e => { e.stopPropagation(); onDelete() }}
            className="p-0.5 text-muted-foreground/50 hover:text-red-500 rounded transition-colors"
            title={t('bloc.supprimerBloc')}
            aria-label={t('bloc.supprimerBloc')}
          >
            <Trash2 size={11} />
          </button>
        )}
      </div>
      </div>
    )
  }

  // Avec tags : l'horodatage ne réserve PLUS de place dans la ligne (l'espace
  // vide avant les tags était incohérent, retour Brice 29/08) — il rejoint la
  // pastille en surimpression, comme pour les blocs sans tag.
  return (
    <>
      <span className="absolute bottom-full right-0 mb-0.5 z-20 px-2 py-0.5 rounded-md border border-border bg-popover shadow-sm text-[10px] text-muted-foreground opacity-0 pointer-events-none group-hover:opacity-100">
        {formatSmartDate(timestamp)}
      </span>
      <div className="flex flex-wrap items-center gap-1.5 min-h-[16px] text-[10px] text-muted-foreground">
      {(tags ?? []).map(tag => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-full border"
          style={{
            background: 'rgba(59,130,246,0.12)',
            borderColor: 'rgba(59,130,246,0.35)',
            color: '#3b82f6',
          }}
        >
          {tag}
          {!isReadOnly && (
            <button
              onClick={e => { e.stopPropagation(); onRemoveTag(tag) }}
              className="hover:text-red-400 transition-colors leading-none"
              aria-label={t('note.retirerTagNomme', { tag })}
            >
              ×
            </button>
          )}
        </span>
      ))}
      {!isReadOnly && (
        // « + tag » seulement au survol du bloc : une pastille sur chaque bloc
        // cassait la lecture (retour Brice 17/07)
        <button
          onClick={e => { e.stopPropagation(); onOpenPicker(e.currentTarget.getBoundingClientRect()) }}
          className="inline-flex items-center px-1.5 py-0.5 text-[10px] rounded-full border border-dashed border-muted-foreground/30 text-muted-foreground/50 hover:border-primary/40 hover:text-primary transition-colors opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={t('note.ajouterTag')}
        >
          {t('bloc.plusTag')}
        </button>
      )}
      {!isReadOnly && (onDelete || onStartEdit || onEnterSelection) && (
        // Sélectionner, modifier et supprimer forment UN groupe calé à droite
        // (le `ml-auto` porté jadis par la seule poubelle passe au groupe),
        // révélé par opacité au survol comme le reste de la rangée (24/09/2026).
        <span className="ml-auto inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
          {boutonsActions}
          {onDelete && (
            // Filet de sécurité : sans cette poubelle, un bloc texte ne contenant
            // qu'une image était indéboulonnable (le clic ouvre la lightbox, jamais
            // l'édition — et « Supprimer » n'existe qu'en mode édition)
            <button
              onClick={e => { e.stopPropagation(); onDelete() }}
              className="p-0.5 text-muted-foreground/50 hover:text-red-500 rounded transition-colors"
              title={t('bloc.supprimerBloc')}
              aria-label={t('bloc.supprimerBloc')}
            >
              <Trash2 size={11} />
            </button>
          )}
        </span>
      )}
      </div>
    </>
  )
}

export default MessageBlock
