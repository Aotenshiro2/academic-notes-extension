import { toast } from '../lib/toast'
import { t, tp, locale, type CleI18n } from '@/lib/i18n'
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Edit3, Check, X, Plus, Crosshair, Moon, Sparkles, Loader2, Trash2, Link2 } from 'lucide-react'
import storage from '@/lib/storage'
import { sanitizeHtml } from '@/lib/sanitize'
import ImageLightbox from './ImageLightbox'
import MessageBlock from './MessageBlock'
import MessageDetailPanel from './MessageDetailPanel'
import { idTexteEnTeteDeCours } from '@/lib/presentation-bloc'
import TagPickerPopup from './TagPickerPopup'
import NotationPopover from './NotationPopover'
import CooldownPopover from './CooldownPopover'
import TradePrixPopover from './TradePrixPopover'
import TradeLienPopover, { texteDuLien } from './TradeLienPopover'
import { texteR, nombreAffiche } from './TradePrevuBroker'
import { complementPastillePrix } from '@/lib/lien-trade'
import WarmupCard from './WarmupCard'
import CarteFicheProposee from './CarteFicheProposee'
import ConfirmDialog from './ConfirmDialog'
import DolBar from './DolBar'
import PlancheUT from './PlancheUT'
import { decouperFil } from '@/lib/planche-ut'
import type { AcademicNote, NoteMessage, Annotation, AnnotationGrade, AnnotationLettre, AnnotationCause, TradeSegment, TradeOutcome, TradeCooldown, TradePrix, NoteWarmup, DolLevel } from '@/types/academic'
import { getShowMeta, subscribeShowMeta } from '@/lib/show-meta'
import { deleteJournalAnnotation } from '@/lib/sync'
import { suggererTagsNote } from '@/lib/capture-ia'
import { collectNoteImages } from '@/lib/note-images'
import { instrumentDuTrade } from '@/lib/instrument'
import { capturerGraphiqueDuTrade } from '@/lib/capture-graphique-trade'
import { useLiensTrades } from '@/lib/use-liens-trades'
import { useComptesPilotage } from '@/lib/use-comptes-pilotage'

const REVIEW_DELAY_MS = 14 * 24 * 60 * 60 * 1000

// Couleurs par LETTRE : un B+ et un B− restent ambrés, la nuance se lit dans
// le texte du badge. Affichage avec le vrai signe moins (« B− »), stockage
// ASCII ('B-').
// D (24/09/2026) : un rouge plus sombre que le C, même teinte que dans le
// popover. Couleur par défaut, à faire valider par Brice.
const GRADE_BADGE_CLASS: Record<AnnotationLettre, string> = {
  A: 'bg-green-500/15 text-green-600 dark:text-green-400',
  B: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  C: 'bg-red-500/15 text-red-600 dark:text-red-400',
  D: 'bg-red-800/15 text-red-800 dark:text-red-300',
}

const GRADE_TEXT_CLASS: Record<AnnotationLettre, string> = {
  A: 'text-green-600 dark:text-green-400',
  B: 'text-amber-600 dark:text-amber-400',
  C: 'text-red-600 dark:text-red-400',
  D: 'text-red-800 dark:text-red-300',
}

const badgeClassDe = (g: AnnotationGrade): string => GRADE_BADGE_CLASS[g[0] as AnnotationLettre]
const texteClassDe = (g: AnnotationGrade): string => GRADE_TEXT_CLASS[g[0] as AnnotationLettre]
const afficherGrade = (g: AnnotationGrade): string => g.replace('-', '−')

// Des clés : l'étiquette se traduit au rendu (`t(OUTCOME_LABEL[o])`).
const OUTCOME_LABEL: Record<TradeOutcome, CleI18n> = { gain: 'trade.gain', perte: 'trade.perte', be: 'trade.be' }
const OUTCOME_CLASS: Record<TradeOutcome, string> = {
  gain: 'text-green-600 dark:text-green-400',
  perte: 'text-red-600 dark:text-red-400',
  be: 'text-muted-foreground',
}

// Le R d'un trade (1.8.16) : il se tape dans « Prix » (TradePrevuBroker) et
// se lit sur la pastille « Prix · +1,5 R » ; sa pastille « R ? » a laissé sa
// place à l'icône lien (TradeLienPopover).
const R_CLASS = (r: number) => (r > 0 ? 'text-green-600 dark:text-green-400' : r < 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground')

function formatTradeTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
}

interface CurrentNoteViewProps {
  noteId: string
  onNoteUpdate?: () => void
  refreshTrigger?: number
  initialLightboxIndex?: number
  /** Coupe-circuit, étape 2 : la position d'un trade vient de se fermer dans la
   *  plateforme, le cooldown de ce trade est proposé (`le` distingue deux demandes). */
  cooldownDemande?: { tradeId: string; le: number } | null
  /** Le « + » d'un bandeau d'UT (04/12/2026) : une capture de plus sous ce
   *  bandeau. Absent (plein écran) : pas de « + ». */
  onAjouterCaptureUT?: (uniteTemps: string | null, etape: string | null, apres: string) => void
  /** Une capture d'UT est en cours : les « + » attendent. */
  captureUTOccupee?: boolean
}

function CurrentNoteView({ noteId, onNoteUpdate, refreshTrigger, initialLightboxIndex, cooldownDemande, onAjouterCaptureUT, captureUTOccupee }: CurrentNoteViewProps) {
  const [note, setNote] = useState<AcademicNote | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(initialLightboxIndex ?? null)
  const [panelMessage, setPanelMessage] = useState<NoteMessage | null>(null)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [tagPickerOpen, setTagPickerOpen] = useState(false)
  const [tagPickerPos, setTagPickerPos] = useState({ top: 0, bottom: 0, left: 0 })
  // Cible de notation : {} = note entière, { tradeRef } = un segment de trade
  const [notationTarget, setNotationTarget] = useState<{ tradeRef?: string } | null>(null)
  const [notationPos, setNotationPos] = useState({ top: 0, bottom: 0, left: 0 })
  const [closingTradeId, setClosingTradeId] = useState<string | null>(null)
  const [tradeASupprimer, setTradeASupprimer] = useState<string | null>(null)
  const [cooldownTradeId, setCooldownTradeId] = useState<string | null>(null)
  const [cooldownPos, setCooldownPos] = useState({ top: 0, bottom: 0, left: 0 })
  const [prixTradeId, setPrixTradeId] = useState<string | null>(null)
  const [prixPos, setPrixPos] = useState({ top: 0, bottom: 0, left: 0 })
  // Le lien d'un trade avec un trade importé de Pilotage (1.8.16, icône de la rangée)
  const [lienTradeId, setLienTradeId] = useState<string | null>(null)
  const [lienPos, setLienPos] = useState({ top: 0, bottom: 0, left: 0 })
  const [addingConcept, setAddingConcept] = useState(false)
  const [conceptDraft, setConceptDraft] = useState('')
  const [remoteUpdatePending, setRemoteUpdatePending] = useState(false)
  // Dernier warmup lancé dans cette session d'affichage → sa carte s'ouvre dépliée
  const [freshWarmupId] = useState<string | null>(null)
  // Blocs 'meta' (date/titre/URL de capture) : masqués par défaut, le réglage
  // vit dans les PARAMÈTRES GLOBAUX de l'extension (décision Brice 17/07)
  const [showMeta, setShowMetaState] = useState(getShowMeta)
  useEffect(() => subscribeShowMeta(setShowMetaState), [])
  const isFirstLoad = useRef(true)

  // Les liens des trades clos avec Pilotage (1.8.16) : lus à l'ouverture de la
  // note et après chaque lien posé ou retiré, jamais en fond.
  const liens = useLiensTrades(note?.trades)
  const etatComptesPilotage = useComptesPilotage()
  const comptesPilotage = etatComptesPilotage.etat === 'pret' ? etatComptesPilotage.comptes : []

  // Grade D proposé ou non (réglage opt-in, 24/09/2026). Lu depuis le
  // stockage et suivi en direct : le basculer dans les Paramètres doit valoir
  // tout de suite, sans rouvrir la note.
  const [notationJusquaD, setNotationJusquaD] = useState(false)
  useEffect(() => {
    let vivant = true
    storage.getSettings().then(s => { if (vivant) setNotationJusquaD(!!s.notationJusquaD) })
    const onChanged = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area === 'local' && changes.settings) setNotationJusquaD(!!changes.settings.newValue?.notationJusquaD)
    }
    chrome.storage?.onChanged?.addListener(onChanged)
    return () => { vivant = false; chrome.storage?.onChanged?.removeListener(onChanged) }
  }, [])

  // Sélection multiple façon chat (24/09/2026) : null = hors mode sélection.
  // Raison d'être : grouper sous un trade des blocs capturés sans avoir pensé
  // à lancer le trade au moment de la position (retour Brice).
  const [selection, setSelection] = useState<Set<string> | null>(null)
  const [groupementEnCours, setGroupementEnCours] = useState(false)

  // Recharger la note quand noteId change
  useEffect(() => {
    isFirstLoad.current = true
    setRemoteUpdatePending(false)
    // Une sélection ne survit pas à un changement de note : ses ids
    // désigneraient des blocs d'une autre note.
    setSelection(null)
    loadNote()
  }, [noteId])

  // Quand un refresh distant arrive, vérifier si une édition est en cours.
  // Le mode sélection compte comme une édition : recharger sous les doigts
  // pourrait faire disparaître ou déplacer un bloc déjà coché.
  const enEdition = editingTitle || panelMessage !== null || tagPickerOpen || notationTarget !== null || cooldownTradeId !== null || prixTradeId !== null || lienTradeId !== null || selection !== null
  // Heure de la dernière ouverture automatique du cooldown (coupe-circuit).
  const cooldownAutoA = useRef(0)
  useEffect(() => {
    if (!refreshTrigger) return
    // Le rafraîchissement qui suit la clôture automatique d'une fiche arrive
    // juste après l'ouverture du cooldown : relire en silence, sans bandeau.
    const suiteDeCloture = Date.now() - cooldownAutoA.current < 3000
    if (enEdition && !suiteDeCloture) {
      setRemoteUpdatePending(true)
    } else {
      loadNote()
    }
  }, [refreshTrigger])

  // Coupe-circuit, étape 2 : la position s'est fermée, le cooldown du trade est
  // proposé. La note est relue d'abord (la fiche vient d'être close), puis le
  // popover s'ouvre en haut du panneau. Il se ferme comme d'habitude (Échap,
  // clic à côté) : c'est une proposition, jamais une obligation.
  useEffect(() => {
    if (!cooldownDemande) return
    let vivant = true
    void loadNote().then(() => {
      if (!vivant) return
      cooldownAutoA.current = Date.now()
      setCooldownPos({ top: 96, bottom: 96, left: window.innerWidth / 2 })
      setCooldownTradeId(cooldownDemande.tradeId)
    })
    return () => { vivant = false }
    // Une demande = un `le` nouveau : relire à chaque rendu rouvrirait le popover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooldownDemande?.le])

  // La capture automatique du graphique arrive après la clôture (1.8.13) :
  // même règle qu'un rafraîchissement distant, et seulement si la note est
  // toujours celle qu'on regarde.
  const [captureArrivee, setCaptureArrivee] = useState<{ noteId: string; le: number } | null>(null)
  useEffect(() => {
    if (!captureArrivee || captureArrivee.noteId !== noteId) return
    if (enEdition) setRemoteUpdatePending(true)
    else loadNote()
  }, [captureArrivee])


  const loadNote = async () => {
    try {
      // Spinner uniquement au premier chargement — les refreshes suivants
      // mettent à jour silencieusement pour ne pas réinitialiser le scroll
      if (isFirstLoad.current) setIsLoading(true)
      const noteWithMessages = await storage.ensureNoteHasMessages(noteId)
      setNote(noteWithMessages)
      isFirstLoad.current = false
    } catch (error) {
      console.error('Error loading note:', error)
      // Relire uniquement CETTE note : le repli chargeait 1000 notes complètes
      const foundNote = await storage.getNote(noteId)
      setNote(foundNote || null)
      isFirstLoad.current = false
    } finally {
      setIsLoading(false)
    }
  }

  // Images de la note pour la visionneuse (helper partagé avec le plein écran)
  const noteImages = useMemo(() => (note ? collectNoteImages(note) : []), [note])

  const handleImageClick = useCallback((src: string) => {
    const idx = noteImages.indexOf(src)
    const index = idx >= 0 ? idx : 0

    if (window.innerWidth < 500 && note) {
      // Contexte sidepanel — ouvrir dans un onglet plein écran
      // On ne transmet QUE l'identifiant : recopier tous les base64 dans
      // chrome.storage.session (plafonné à 10 Mo) saturait le stockage
      chrome.storage.session.set({
        pendingImageView: { noteId, currentIndex: index }
      })
      chrome.tabs.create({
        url: chrome.runtime.getURL('src/fullscreen/index.html') + '?imageView=1'
      })
    } else {
      setLightboxIndex(index)
    }
  }, [noteImages, note, noteId])

  // Handlers for MessageBlock
  const handleUpdateMessage = useCallback(async (messageId: string, content: string) => {
    if (!note) return
    await storage.updateMessage(noteId, messageId, { content })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, note, onNoteUpdate])

  // Insertion APRÈS un bloc existant (annotation a posteriori, ex. du texte ou
  // une capture sous une image pendant la relecture).
  //
  // Le contenu collé peut mêler texte et images. On ne l'enregistre PAS en un
  // seul bloc texte : une image dans un bloc texte échappe à la compression et
  // se retrouve recopiée en base64 dans `note.content`, donc stockée deux fois
  // et affichée deux fois (bug remonté par Franky le 31/08). On découpe donc en
  // blocs typés, dans l'ordre où ils apparaissent — une légende écrite sous une
  // image reste sous son image.
  const handleInsertAfter = useCallback(async (afterMessageId: string, html: string) => {
    const doc = new DOMParser().parseFromString(html, 'text/html')

    type Morceau = { type: 'text' | 'image'; contenu: string; alt?: string }
    const morceaux: Morceau[] = []
    let tampon = ''

    const viderTampon = () => {
      const div = document.createElement('div')
      div.innerHTML = tampon
      if (div.textContent?.trim()) morceaux.push({ type: 'text', contenu: tampon })
      tampon = ''
    }

    const parcourir = (noeud: Node) => {
      for (const enfant of Array.from(noeud.childNodes)) {
        if (enfant.nodeType === Node.ELEMENT_NODE && (enfant as Element).tagName === 'IMG') {
          const img = enfant as HTMLImageElement
          viderTampon()
          if (img.src) morceaux.push({ type: 'image', contenu: img.src, alt: img.alt || 'Image collée' })
        } else if (enfant.nodeType === Node.ELEMENT_NODE && (enfant as Element).querySelector('img')) {
          // Un conteneur qui porte une image : on descend dedans plutôt que de
          // l'avaler en bloc, sinon l'image repart dans le texte.
          parcourir(enfant)
        } else {
          tampon += enfant.nodeType === Node.TEXT_NODE
            ? (enfant.textContent ?? '')
            : (enfant as Element).outerHTML
        }
      }
    }
    parcourir(doc.body)
    viderTampon()

    if (morceaux.length === 0) return

    // Chaque bloc s'insère après le précédent : l'ordre visuel est conservé.
    let ancre = afterMessageId
    for (const m of morceaux) {
      const id = await storage.addMessageToNote(
        noteId,
        m.type === 'image'
          ? { type: 'image', content: m.contenu, metadata: { alt: m.alt } }
          : { type: 'text', content: m.contenu },
        { afterMessageId: ancre }
      )
      if (id) ancre = id
    }

    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  // L'input valide à la fois sur blur ET sur clic du bouton : le clic déclenche
  // les deux, d'où le verrou (sinon deux écritures concurrentes de la note)
  const savingTitle = useRef(false)

  const saveTitle = useCallback(async () => {
    if (!note || !titleDraft.trim()) { setEditingTitle(false); return }
    if (savingTitle.current) return
    savingTitle.current = true
    try {
      // Repartir de la note FRAÎCHE : saveNote réécrit l'enregistrement entier,
      // un state périmé écraserait ce qui a été sauvegardé entre-temps
      const fresh = await storage.getNote(noteId)
      if (!fresh) return
      await storage.saveNote({ ...fresh, title: titleDraft.trim() })
      setRemoteUpdatePending(false)
      await loadNote()
      onNoteUpdate?.()
    } catch (error) {
      console.error('[CurrentNoteView] Renommage impossible:', error)
      toast.error(error instanceof Error ? error.message : t('historique.renommageImpossible'))
    } finally {
      // Toujours sortir du mode édition, même en erreur : sinon l'input reste
      // ouvert sans que rien n'indique l'échec
      setEditingTitle(false)
      savingTitle.current = false
    }
  }, [noteId, note, titleDraft, onNoteUpdate])

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    if (!note) return
    await storage.deleteMessage(noteId, messageId)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, note, onNoteUpdate])

  const handleAddTag = useCallback(async (tagName: string) => {
    if (!note) return
    const newTag = tagName.trim().replace(/^#/, '')
    if (!newTag || note.tags.includes(newTag)) return
    await storage.saveNote({ ...note, tags: [...note.tags, newTag] })
    await loadNote()
    onNoteUpdate?.()
  }, [note, onNoteUpdate])

  const handleRemoveTag = useCallback(async (tag: string) => {
    if (!note) return
    await storage.saveNote({ ...note, tags: note.tags.filter(t => t !== tag) })
    await loadNote()
    onNoteUpdate?.()
  }, [note, onNoteUpdate])

  // Tags automatiques sur une note déjà remplie (demande Brice 17/09) : la
  // même IA que la capture, mais sans capturer quoi que ce soit — elle lit
  // les blocs (et la première image) et ne pose QUE des tags.
  const [tagsAutoEnCours, setTagsAutoEnCours] = useState(false)
  const handleTagsAuto = useCallback(async () => {
    if (!note || tagsAutoEnCours) return
    setTagsAutoEnCours(true)
    try {
      const resultat = await suggererTagsNote(note)
      if (resultat) {
        // Tags ET concepts : les concepts nourrissent « Observer les
        // concepts » au journal — c'est là qu'il veut retrouver ses notes.
        await storage.saveNote({ ...note, tags: resultat.tags, concepts: resultat.concepts })
        await loadNote()
        onNoteUpdate?.()
      } else {
        toast.info(t('note.pasDeTags'))
      }
    } finally {
      setTagsAutoEnCours(false)
    }
  }, [note, tagsAutoEnCours, onNoteUpdate])

  // Annotation courante de la note (ni messageRef ni tradeRef = jugement de la note entière)
  const noteAnnotation: Annotation | undefined = useMemo(() => {
    return (note?.annotations ?? [])
      .filter(a => !a.messageRef && !a.tradeRef)
      .sort((a, b) => b.createdAt - a.createdAt)[0]
  }, [note])

  const findTradeAnnotation = useCallback((tradeId: string): Annotation | undefined => {
    return (note?.annotations ?? [])
      .filter(a => a.tradeRef === tradeId)
      .sort((a, b) => b.createdAt - a.createdAt)[0]
  }, [note])

  const handleSaveNotation = useCallback(async (grade: AnnotationGrade, phrase: string, cause: AnnotationCause | null) => {
    if (!note || !notationTarget) return
    const tradeRef = notationTarget.tradeRef
    const existing = tradeRef ? findTradeAnnotation(tradeRef) : noteAnnotation
    const rest = (note.annotations ?? []).filter(a => a !== existing)
    // Re-jugement = même id (upsert idempotent côté journal, pas de doublon en relecture)
    const updated: Annotation = existing
      ? { ...existing, grade, phrase, causeCategory: cause ?? undefined }
      : {
          id: crypto.randomUUID(),
          noteId: note.id,
          tradeRef,
          grade,
          phrase,
          causeCategory: cause ?? undefined,
          createdAt: Date.now(),
          reviewDueAt: Date.now() + REVIEW_DELAY_MS,
        }
    await storage.saveNote({ ...note, annotations: [...rest, updated] })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [note, notationTarget, noteAnnotation, findTradeAnnotation, onNoteUpdate])

  // Retirer un jugement posé (le trade/la note redevient non noté). La sync
  // n'efface jamais d'elle-même côté journal : on supprime explicitement.
  const handleRemoveNotation = useCallback(async () => {
    if (!note || !notationTarget) return
    const tradeRef = notationTarget.tradeRef
    const existing = tradeRef ? findTradeAnnotation(tradeRef) : noteAnnotation
    if (!existing) return
    await storage.saveNote({ ...note, annotations: (note.annotations ?? []).filter(a => a !== existing) })
    void deleteJournalAnnotation(existing.id)
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [note, notationTarget, noteAnnotation, findTradeAnnotation, onNoteUpdate])

  const handleCloseTrade = useCallback(async (tradeId: string, outcome: TradeOutcome) => {
    // Le même geste change aussi le résultat d'un trade déjà clos : la capture
    // du graphique n'est prise qu'à la vraie clôture (1.8.13).
    const etaitOuvert = !(note?.trades ?? []).find(tr => tr.id === tradeId)?.closedAt
    await storage.closeTrade(noteId, tradeId, outcome)
    if (etaitOuvert) {
      // Sans attendre : le trade est clos tout de suite, la capture suit.
      void capturerGraphiqueDuTrade(noteId, tradeId, 'cloture').then(resultat => {
        if (!resultat) return
        if (resultat.message) toast.info(resultat.message)
        if (resultat.faites > 0) {
          setCaptureArrivee({ noteId, le: Date.now() })
          onNoteUpdate?.()
        }
      })
    }
    setClosingTradeId(null)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, note, onNoteUpdate])

  // Supprimer un trade (1.8.10) : le segment seulement, ses blocs restent
  // libres. Les notations qu'il portait sont effacées aussi côté journal.
  const handleSupprimerTrade = useCallback(async (tradeId: string) => {
    setTradeASupprimer(null)
    if (closingTradeId === tradeId) setClosingTradeId(null)
    const notationsRetirees = await storage.supprimerTrade(noteId, tradeId)
    for (const id of notationsRetirees) void deleteJournalAnnotation(id)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, closingTradeId, onNoteUpdate])

  // ---- Sélection multiple → « Grouper sous un trade » ----
  const entrerSelection = useCallback((messageId: string) => {
    setSelection(new Set([messageId]))
  }, [])

  const basculerSelection = useCallback((messageId: string) => {
    setSelection(prev => {
      if (!prev) return prev
      const suivante = new Set(prev)
      if (suivante.has(messageId)) suivante.delete(messageId)
      else suivante.add(messageId)
      return suivante
    })
  }, [])

  const handleGrouperSousTrade = useCallback(async () => {
    if (!selection || selection.size === 0 || groupementEnCours) return
    setGroupementEnCours(true)
    try {
      const tradeId = await storage.grouperSousTrade(noteId, [...selection])
      if (!tradeId) {
        toast.error(t('note.aucunBlocAGrouper'))
        return
      }
      setSelection(null)
      setRemoteUpdatePending(false)
      await loadNote()
      onNoteUpdate?.()
    } catch (error) {
      console.error('[CurrentNoteView] Groupement impossible:', error)
      toast.error(t('note.groupementImpossible'))
    } finally {
      setGroupementEnCours(false)
    }
  }, [selection, groupementEnCours, noteId, onNoteUpdate])

  // Prix saisis à la main d'un trade (1.8.12) : restent dans le Carnet. Le R
  // (1.8.16) s'enregistre avec eux : sa pastille « R ? » est entrée dans « Prix ».
  const handleSaveTradePrix = useCallback(async (tradeId: string, prix: TradePrix | undefined, r: number | undefined) => {
    await storage.setTradePrixEtR(noteId, tradeId, prix, r)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  // Instrument d'un trade (1.8.13) : filtre « Lier » ; undefined = celui de la note
  const handleSaveTradeInstrument = useCallback(async (tradeId: string, instrument: string | undefined) => {
    await storage.setTradeInstrument(noteId, tradeId, instrument)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  // Cooldown par trade : débrief mental rattaché au segment (mental game), persisté avec la note
  const handleSaveCooldown = useCallback(async (tradeId: string, cooldown: TradeCooldown) => {
    if (!note) return
    const trades = (note.trades ?? []).map(t => t.id === tradeId ? { ...t, cooldown: { ...cooldown, doneAt: Date.now() } } : t)
    await storage.saveNote({ ...note, trades })
    setCooldownTradeId(null)
    await loadNote()
    onNoteUpdate?.()
  }, [note, onNoteUpdate])

  // Warmup de séance : le rituel d'avant-séance, lancé depuis la note (le pendant du
  // cooldown-par-trade). Multi-séances : chaque lancement crée une entrée ancrée dans
  // le fil (startedAt) — une journée peut contenir plusieurs séances dans la même note.
  // note.warmup = legacy (unique, affiché en haut) : toujours éditable, plus alimenté.
  // Toujours repartir de la note FRAÎCHE (storage) et non du state : remplir
  // plusieurs champs à la suite déclenche des blurs rapprochés, et un state
  // périmé écraserait le champ sauvegardé juste avant.
  const handleSaveWarmup = useCallback(async (patch: Partial<NoteWarmup>) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    const warmup: NoteWarmup = { ...(fresh.warmup ?? {}), ...patch, doneAt: fresh.warmup?.doneAt ?? Date.now() }
    await storage.saveNote({ ...fresh, warmup })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  const handleSaveWarmupEntry = useCallback(async (warmupId: string, patch: Partial<NoteWarmup>) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    const warmups = (fresh.warmups ?? []).map(w => w.id === warmupId ? { ...w, ...patch } : w)
    await storage.saveNote({ ...fresh, warmups })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  // Un warmup lancé par erreur restait dans la note pour toujours : aucun
  // chemin de suppression n'existait (retour Brice 04/08)
  const handleDeleteWarmupEntry = useCallback(async (warmupId: string) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    await storage.saveNote({ ...fresh, warmups: (fresh.warmups ?? []).filter(w => w.id !== warmupId) })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  // Warmup de l'ancien modèle (un seul, en haut de note, sans identifiant)
  const handleDeleteLegacyWarmup = useCallback(async () => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    await storage.saveNote({ ...fresh, warmup: undefined })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  // ---- DOL (Draw on Liquidity) : niveaux épinglés en haut de la note ----
  // Même règle que les warmups : toujours repartir de la note fraîche du storage.
  const handleAddDol = useCallback(async (dol: Omit<DolLevel, 'id' | 'createdAt' | 'status'>) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    const entry: DolLevel = { ...dol, id: crypto.randomUUID(), status: 'actif', createdAt: Date.now() }
    await storage.saveNote({ ...fresh, dols: [...(fresh.dols ?? []), entry] })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  const handleCycleDolStatus = useCallback(async (dolId: string) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    const NEXT: Record<string, DolLevel['status']> = { actif: 'atteint', atteint: 'invalide', invalide: 'actif' }
    const dols = (fresh.dols ?? []).map(d =>
      d.id === dolId ? { ...d, status: NEXT[d.status] ?? 'actif', updatedAt: Date.now() } : d
    )
    await storage.saveNote({ ...fresh, dols })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  const handleDeleteDol = useCallback(async (dolId: string) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    await storage.saveNote({ ...fresh, dols: (fresh.dols ?? []).filter(d => d.id !== dolId) })
    setRemoteUpdatePending(false)
    await loadNote()
    onNoteUpdate?.()
  }, [noteId, onNoteUpdate])

  // ---- Concepts éditables ----
  const handleAddConcept = useCallback(async () => {
    if (!note) return
    const name = conceptDraft.trim()
    setAddingConcept(false)
    setConceptDraft('')
    if (!name || note.concepts.includes(name)) return
    await storage.saveNote({ ...note, concepts: [...note.concepts, name] })
    await loadNote()
    onNoteUpdate?.()
  }, [note, conceptDraft, onNoteUpdate])

  const handleRemoveConcept = useCallback(async (concept: string) => {
    if (!note) return
    await storage.saveNote({ ...note, concepts: note.concepts.filter(c => c !== concept) })
    await loadNote()
    onNoteUpdate?.()
  }, [note, onNoteUpdate])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    )
  }

  if (!note) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-muted-foreground mb-4">{t('note.introuvable')}</p>
        <button
          onClick={() => window.location.reload()}
          className="btn-secondary"
        >
          {t('note.actualiser')}
        </button>
      </div>
    )
  }

  /** L'instrument d'un trade lu dans la note : les captures du trade d'abord (le graphique où il a été pris), puis la note. */
  const instrumentDeLaNote = (trade: TradeSegment) => {
    const blocsDuTrade = note.messages.filter(m => m.tradeRef === trade.id)
    return instrumentDuTrade({
      adresses: [...blocsDuTrade.map(m => m.metadata?.sourceUrl), note.url],
      titres: [...blocsDuTrade.map(m => m.metadata?.sourceTitle), note.title, note.metadata?.title],
    })
  }

  return (
    <div className="space-y-4">
      {/* Bandeau : mise à jour distante en attente */}
      {remoteUpdatePending && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-700 dark:text-amber-400">
          <span>{t('note.majAilleurs')}</span>
          <button
            onClick={() => { setRemoteUpdatePending(false); loadNote() }}
            className="font-medium underline underline-offset-2 hover:no-underline flex-shrink-0"
          >
            {t('erreur.recharger')}
          </button>
        </div>
      )}

      {/* Titre de la note */}
      <div className="flex items-center gap-2 group pb-1 border-b border-border/40">
        {editingTitle ? (
          <>
            <input
              autoFocus
              value={titleDraft}
              onChange={e => setTitleDraft(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); saveTitle() }
                if (e.key === 'Escape') setEditingTitle(false)
              }}
              className="flex-1 text-sm font-semibold bg-background border border-border rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
            <button onClick={saveTitle} className="p-1 text-green-600 hover:text-green-700 rounded flex-shrink-0" aria-label={t('commun.sauvegarder')}><Check size={13} /></button>
            <button onClick={() => setEditingTitle(false)} className="p-1 text-muted-foreground hover:text-foreground rounded flex-shrink-0" aria-label={t('commun.annuler')}><X size={13} /></button>
          </>
        ) : (
          <>
            <h2 className="flex-1 text-sm font-semibold text-foreground truncate">{note.title}</h2>
            <button
              onClick={() => { setTitleDraft(note.title); setEditingTitle(true) }}
              className="p-1 text-muted-foreground hover:text-primary rounded opacity-0 group-hover:opacity-100 flex-shrink-0"
              title={t('historique.modifierTitre')}
              aria-label={t('historique.modifierTitre')}
            >
              <Edit3 size={13} />
            </button>
            {/* Sans tag posé, le « + tag » vit ICI (au survol du titre) : la
                rangée de tags vide réservait ~40 px de blanc sous l'en-tête
                (retour Brice 28/08) */}
            {note.tags.length === 0 && (
              <button
                onClick={e => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  setTagPickerPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
                  setTagPickerOpen(true)
                }}
                className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] text-muted-foreground/60 hover:text-primary rounded-full hover:bg-muted transition-colors opacity-0 group-hover:opacity-100 focus-visible:opacity-100 flex-shrink-0"
                title={t('note.ajouterTag')}
                aria-label={t('note.ajouterTag')}
              >
                <Plus size={10} />
                <span>{t('note.tag')}</span>
              </button>
            )}
            {note.tags.length === 0 && (
              <button
                onClick={handleTagsAuto}
                disabled={tagsAutoEnCours}
                className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] text-muted-foreground/60 hover:text-primary rounded-full hover:bg-muted transition-colors opacity-0 group-hover:opacity-100 focus-visible:opacity-100 flex-shrink-0 disabled:opacity-100"
                title={t('note.tagsAutoPropose')}
                aria-label={t('note.tagsAuto')}
              >
                {tagsAutoEnCours ? <Loader2 size={10} className="animate-spin" /> : <Sparkles size={10} />}
                <span>{t('note.tagsAutoCourt')}</span>
              </button>
            )}
            <button
              onClick={e => {
                const rect = e.currentTarget.getBoundingClientRect()
                setNotationPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
                setNotationTarget({})
              }}
              className={`flex items-center justify-center min-w-[22px] h-[22px] px-0.5 rounded-full text-[11px] font-semibold flex-shrink-0 transition-colors ${
                noteAnnotation
                  ? badgeClassDe(noteAnnotation.grade)
                  : 'border border-dashed border-muted-foreground/60 text-muted-foreground hover:text-foreground hover:border-foreground/70'
              }`}
              title={noteAnnotation ? `${afficherGrade(noteAnnotation.grade)} - ${noteAnnotation.phrase}` : t('note.noterAide')}
              aria-label={noteAnnotation ? t('note.notationModifier', { grade: afficherGrade(noteAnnotation.grade) }) : t('note.noterNote')}
            >
              {noteAnnotation ? afficherGrade(noteAnnotation.grade) : '±'}
            </button>
          </>
        )}
      </div>

      {/* Tags de note — même taxonomie que les tags de messages (picker journal).
          La rangée n'existe QUE s'il y a des tags : vide, elle réservait ~40 px
          de blanc sous l'en-tête (le « + tag » vit alors dans la ligne de titre) */}
      {note.tags.length > 0 && (
        <div className="group/notetags flex flex-wrap items-center gap-1.5 pb-1">
          {note.tags.map((tag) => (
            <span
              key={tag}
              className="group flex items-center gap-1 px-2 py-0.5 text-xs bg-muted text-muted-foreground rounded-full"
            >
              #{tag}
              <button
                onClick={() => handleRemoveTag(tag)}
                className="opacity-0 group-hover:opacity-100 hover:text-red-500 leading-none"
                title={t('note.retirerTag')}
                aria-label={t('note.retirerTagNomme', { tag })}
              >
                <X size={9} />
              </button>
            </span>
          ))}
          <button
            onClick={e => {
              const rect = e.currentTarget.getBoundingClientRect()
              setTagPickerPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
              setTagPickerOpen(true)
            }}
            className="flex items-center gap-0.5 px-2 py-0.5 text-xs text-muted-foreground/60 hover:text-primary rounded-full hover:bg-muted transition-colors opacity-0 group-hover/notetags:opacity-100 focus-visible:opacity-100"
            title={t('note.ajouterTag')}
          >
            <Plus size={10} />
            <span>{t('note.tag')}</span>
          </button>
          <button
            onClick={handleTagsAuto}
            disabled={tagsAutoEnCours}
            className="flex items-center gap-0.5 px-2 py-0.5 text-xs text-muted-foreground/60 hover:text-primary rounded-full hover:bg-muted transition-colors opacity-0 group-hover/notetags:opacity-100 focus-visible:opacity-100 disabled:opacity-100"
            title={t('note.tagsAutoComplete')}
            aria-label={t('note.tagsAuto')}
          >
            {tagsAutoEnCours ? <Loader2 size={10} className="animate-spin" /> : <Sparkles size={10} />}
            <span>{t('note.auto')}</span>
          </button>
        </div>
      )}
      {/* La fiche de cours de la leçon, proposée en haut (Brice, 11/12/2026) */}
      <CarteFicheProposee note={note} onAjoutee={async () => { await loadNote(); onNoteUpdate?.() }} />

      {tagPickerOpen && (
        <TagPickerPopup
          position={tagPickerPos}
          currentTags={note.tags}
          onAdd={handleAddTag}
          onRemove={handleRemoveTag}
          onClose={() => setTagPickerOpen(false)}
        />
      )}

      {/* Notation visible — le « pourquoi » se relit à chaque passage */}
      {noteAnnotation && (
        <button
          onClick={e => {
            const rect = e.currentTarget.getBoundingClientRect()
            setNotationPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
            setNotationTarget({})
          }}
          className="flex items-baseline gap-1.5 text-left w-full rounded hover:bg-muted/30 px-1 py-0.5 -mx-1 transition-colors"
          title={t('note.modifierNotation')}
        >
          <span className={`text-[11px] font-semibold flex-shrink-0 ${texteClassDe(noteAnnotation.grade)}`}>
            {afficherGrade(noteAnnotation.grade)}
          </span>
          <span className="text-[11px] text-muted-foreground italic leading-snug">
            « {noteAnnotation.phrase} »
          </span>
        </button>
      )}

      {/* Warmup legacy (ancien modèle : un seul, en haut de note) — affiché seulement s'il est rempli */}
      {!!(note.warmup && (note.warmup.physical || note.warmup.emotional || note.warmup.dominantThought || note.warmup.objective || note.warmup.emotionLevel !== undefined)) && (
        <WarmupCard warmup={note.warmup} onSave={handleSaveWarmup} onDelete={handleDeleteLegacyWarmup} />
      )}

      {/* « Approfondir cette note » n'est plus ici : en 1.8.13 il est descendu
          dans la rangée de « Poser un DOL » et « Lancer un warmup », au-dessus
          de la barre d'envoi (App.tsx). On approfondit plusieurs fois pendant
          que la note s'écrit : en tête de note, il cassait la continuité.

          Les cartes Résumé et Points clés ont disparu d'ici : la capture les
          écrit maintenant comme blocs dans le fil, à leur place chronologique
          et modifiables. Les garder en tête aurait fait le doublon que Brice a
          vu (« deux résumés l'un après l'autre »). Les champs `note.summary`
          et `note.keyPoints` continuent d'exister (ils alimentent l'aperçu de
          la liste et du journal), ils ne sont simplement plus affichés deux
          fois. */}

      {/* Contenu de la note — blocs messages, segmentés par trade, warmups ancrés dans le fil */}
      {(note.messages && note.messages.length > 0) || (note.trades && note.trades.length > 0) || (note.warmups && note.warmups.length > 0) ? (
        // Un seul mécanisme d'espacement : le space-y du conteneur. Les blocs
        // portaient en plus leur propre mb-3, les deux s'additionnaient.
        <div className="space-y-1.5">
          {(() => {
            const trades = note.trades ?? []
            const tradesById = new Map(trades.map(t => [t.id, t]))
            const tradeNumber = (id: string) => trades.findIndex(t => t.id === id) + 1
            const seen = new Set<string>()
            const items: React.ReactNode[] = []

            // Warmups ancrés dans le fil : insérés chronologiquement entre les messages,
            // à l'endroit où ils ont été lancés (startedAt)
            const flowWarmups = [...(note.warmups ?? [])].sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0))
            let warmupIdx = 0
            const renderWarmup = (w: NoteWarmup) => (
              <WarmupCard
                key={`warmup-${w.id}`}
                warmup={w}
                timeLabel={w.startedAt ? formatTradeTime(w.startedAt) : undefined}
                defaultOpen={w.id === freshWarmupId || undefined}
                onSave={patch => handleSaveWarmupEntry(w.id!, patch)}
                onDelete={w.id ? () => handleDeleteWarmupEntry(w.id!) : undefined}
              />
            )
            const flushWarmupsBefore = (ts: number) => {
              while (warmupIdx < flowWarmups.length && (flowWarmups[warmupIdx].startedAt ?? 0) <= ts) {
                items.push(renderWarmup(flowWarmups[warmupIdx]))
                warmupIdx++
              }
            }

            const renderMarker = (trade: TradeSegment) => {
              const n = tradeNumber(trade.id)
              const tradeAnnotation = findTradeAnnotation(trade.id)
              return (
                <div key={`trade-${trade.id}`} className="group/trade flex items-center gap-2 pt-1">
                  <span className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Crosshair size={10} />
                    {t('trade.marqueur', { n, heure: formatTradeTime(trade.startedAt) })}
                  </span>
                  <span className="flex-1 border-t border-blue-500/20" />
                  {closingTradeId === trade.id ? (
                    <span className="flex items-center gap-1">
                      {(['gain', 'perte', 'be'] as TradeOutcome[]).map(o => (
                        <button
                          key={o}
                          onClick={() => handleCloseTrade(trade.id, o)}
                          className={`text-[10px] px-2 py-0.5 rounded-full border border-border hover:bg-muted transition-colors ${OUTCOME_CLASS[o]}`}
                        >
                          {t(OUTCOME_LABEL[o])}
                        </button>
                      ))}
                      <button
                        onClick={() => setClosingTradeId(null)}
                        className="p-0.5 text-muted-foreground/60 hover:text-foreground"
                        aria-label={t('commun.annuler')}
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ) : !trade.closedAt ? (
                    <>
                      <span className="text-[10px] text-blue-600/70 dark:text-blue-400/70">{t('trade.enCours')}</span>
                      <button
                        onClick={() => setClosingTradeId(trade.id)}
                        className="text-[10px] px-2 py-0.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        {t('trade.clore')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => setClosingTradeId(trade.id)}
                        /* Retour Brice 25/09 : la rangée des marqueurs de trade
                           était trop pâle — un cran de contraste, teinte neutre
                           gardée (une vraie couleur passerait par un labo). */
                        className={`text-[10px] font-medium hover:underline underline-offset-2 ${trade.outcome ? OUTCOME_CLASS[trade.outcome] : 'text-muted-foreground'}`}
                        title={t('trade.modifierResultat')}
                      >
                        {trade.outcome ? t(OUTCOME_LABEL[trade.outcome]) : t('trade.resultatInconnu')}
                      </button>
                      {/* Le lien avec un trade importé de Pilotage (1.8.16, demande
                          de Brice du 10/11) : à la place de la pastille « R ? ».
                          Pleine quand le trade est lié ; le détail et « Délier » au clic. */}
                      {(() => {
                        const lies = liens.liesDe(trade.id)
                        const lie = lies.length > 0
                        return (
                          <button
                            onClick={e => {
                              const rect = e.currentTarget.getBoundingClientRect()
                              setLienPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
                              setLienTradeId(trade.id)
                            }}
                            className={`flex items-center justify-center w-[18px] h-[18px] rounded-full flex-shrink-0 transition-colors ${
                              lie
                                ? 'bg-blue-500/20 text-blue-600 dark:bg-blue-500/30 dark:text-blue-300'
                                : 'border border-dashed border-muted-foreground/60 text-muted-foreground hover:text-foreground hover:border-foreground/70'
                            }`}
                            title={lie ? t('trade.lienFait', { lien: texteDuLien(lies, comptesPilotage) }) : t('trade.lienAide')}
                            aria-label={lie ? t('trade.lienLabelLie', { n }) : t('trade.lienLabel', { n })}
                            aria-pressed={lie}
                            data-lien-trade={lie ? 'lie' : 'libre'}
                          >
                            <Link2 size={11} strokeWidth={lie ? 2.5 : 2} />
                          </button>
                        )
                      })()}
                      {/* Les prix saisis à la main (1.8.12, demande de Flow) et
                          le ratio (1.8.16) : une pastille, le détail au clic.
                          Sans R, le prix d'entrée s'y lit (1.8.17). */}
                      {(() => {
                      const complement = complementPastillePrix(trade.r, trade.prix?.entree, liens.liesDe(trade.id))
                      return (
                      <button
                        onClick={e => {
                          const rect = e.currentTarget.getBoundingClientRect()
                          setPrixPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
                          setPrixTradeId(trade.id)
                        }}
                        className={`text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 transition-colors whitespace-nowrap ${
                          (trade.prix && Object.keys(trade.prix).length > 0) || complement
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                            : 'border border-dashed border-muted-foreground/60 text-muted-foreground hover:text-foreground hover:border-foreground/70'
                        }`}
                        title={t('trade.prixAide')}
                        aria-label={t('trade.prixLabel', { n })}
                      >
                        {t('trade.prixPastille')}
                        {complement && 'r' in complement && (
                          <> · <span className={`font-medium ${R_CLASS(complement.r)}`} data-r-pastille>{texteR(complement.r)}</span></>
                        )}
                        {complement && 'entree' in complement && (
                          <> · <span className="font-medium" data-entree-pastille>{nombreAffiche(complement.entree)}</span></>
                        )}
                      </button>
                      )
                      })()}
                      <button
                        onClick={e => {
                          const rect = e.currentTarget.getBoundingClientRect()
                          setNotationPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
                          setNotationTarget({ tradeRef: trade.id })
                        }}
                        className={`flex items-center justify-center min-w-[18px] h-[18px] px-0.5 rounded-full text-[10px] font-semibold flex-shrink-0 transition-colors ${
                          tradeAnnotation
                            ? badgeClassDe(tradeAnnotation.grade)
                            : 'border border-dashed border-muted-foreground/60 text-muted-foreground hover:text-foreground hover:border-foreground/70'
                        }`}
                        title={tradeAnnotation ? `${afficherGrade(tradeAnnotation.grade)} - ${tradeAnnotation.phrase}` : t('trade.noter')}
                        aria-label={tradeAnnotation ? t('trade.notationDuTrade', { grade: afficherGrade(tradeAnnotation.grade), n }) : t('trade.noterLeTrade', { n })}
                      >
                        {tradeAnnotation ? afficherGrade(tradeAnnotation.grade) : '±'}
                      </button>
                      <button
                        onClick={e => {
                          const rect = e.currentTarget.getBoundingClientRect()
                          setCooldownPos({ top: rect.top, bottom: rect.bottom, left: rect.left + rect.width / 2 })
                          setCooldownTradeId(trade.id)
                        }}
                        className={`flex items-center justify-center w-[18px] h-[18px] rounded-full flex-shrink-0 transition-colors ${
                          trade.cooldown && (trade.cooldown.emotion || trade.cooldown.error || trade.cooldown.lesson)
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : 'border border-dashed border-muted-foreground/60 text-muted-foreground hover:text-foreground hover:border-foreground/70'
                        }`}
                        title={trade.cooldown && (trade.cooldown.emotion || trade.cooldown.error || trade.cooldown.lesson) ? t('trade.cooldownFait') : t('trade.cooldownAide')}
                        aria-label={t('trade.cooldown')}
                      >
                        <Moon size={11} />
                      </button>
                    </>
                  )}
                  {/* Supprimer le trade : discret, au survol de sa rangée */}
                  {closingTradeId !== trade.id && (
                    <button
                      onClick={() => setTradeASupprimer(trade.id)}
                      className="flex items-center justify-center w-[18px] h-[18px] rounded-full flex-shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover/trade:opacity-100 focus-visible:opacity-100"
                      title={t('trade.supprimerAide')}
                      aria-label={t('trade.supprimerLabel', { n })}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              )
            }

            // Dernier bloc visible : pas de point d'insertion après lui, la
            // capture bar ajoute déjà en fin de fil
            const visibleMessages = (note.messages ?? []).filter(m => !(m.type === 'meta' && !showMeta))
            const lastVisibleId = visibleMessages.length > 0 ? visibleMessages[visibleMessages.length - 1].id : null
            // Note de cours : son texte principal en tête s'affiche en carte (11/12/2026)
            const idTeteDeCours = idTexteEnTeteDeCours(note)

            const blocDuFil = (message: NoteMessage) => {
              const tRef = message.tradeRef
              // Sélectionnable = ni métadonnée, ni déjà dans un trade EXISTANT
              // (un tradeRef orphelin ne regroupe plus rien à l'écran, le bloc
              // se regroupe donc comme un bloc libre).
              const dansUnTrade = Boolean(tRef && tradesById.has(tRef))
              const selectionnable = message.type !== 'meta' && !dansUnTrade
              return (
                <MessageBlock
                  message={message}
                  noteId={noteId}
                  onUpdate={handleUpdateMessage}
                  onDelete={handleDeleteMessage}
                  onTagsUpdate={loadNote}
                  onImageClick={handleImageClick}
                  onOpenPanel={() => setPanelMessage(message)}
                  enTeteDeCours={message.id === idTeteDeCours}
                  selectionMode={selection !== null}
                  selected={selection?.has(message.id) ?? false}
                  selectable={selectionnable}
                  onToggleSelect={() => basculerSelection(message.id)}
                  onEnterSelection={selectionnable ? () => entrerSelection(message.id) : undefined}
                />
              )
            }
            const marquerTrades = (messages: NoteMessage[]) => {
              for (const m of messages) {
                const tRef = m.tradeRef
                if (tRef && !seen.has(tRef) && tradesById.has(tRef)) {
                  seen.add(tRef)
                  items.push(renderMarker(tradesById.get(tRef)!))
                }
              }
            }
            const pointApres = (id: string) => {
              if (id === lastVisibleId) return
              items.push(
                <InsertPoint
                  key={`ins-${id}`}
                  inactif={selection !== null}
                  onInsert={html => handleInsertAfter(id, html)}
                />
              )
            }

            // Les captures d'UT qui se suivent forment une planche, rangée par
            // étape et par UT (04/12/2026, lib/planche-ut.ts) ; le reste du fil
            // est inchangé.
            for (const morceau of decouperFil(visibleMessages)) {
              if (morceau.type === 'planche') {
                const premier = morceau.messages[0]
                const dernier = morceau.messages[morceau.messages.length - 1]
                flushWarmupsBefore(premier.timestamp)
                marquerTrades(morceau.messages)
                const dansUnTrade = Boolean(premier.tradeRef && tradesById.has(premier.tradeRef))
                items.push(
                  <div key={`planche-${premier.id}`} className={dansUnTrade ? 'border-l-2 border-blue-500/25 pl-2.5 ml-1' : undefined}>
                    <PlancheUT
                      noteId={noteId}
                      messages={morceau.messages}
                      renderImage={blocDuFil}
                      onAjouter={onAjouterCaptureUT}
                      occupe={captureUTOccupee}
                      onChange={() => { void loadNote(); onNoteUpdate?.() }}
                    />
                  </div>
                )
                pointApres(dernier.id)
                continue
              }
              const message = morceau.message
              flushWarmupsBefore(message.timestamp)
              marquerTrades([message])
              const dansUnTrade = Boolean(message.tradeRef && tradesById.has(message.tradeRef))
              items.push(
                <div key={message.id} className={dansUnTrade ? 'border-l-2 border-blue-500/25 pl-2.5 ml-1' : undefined}>
                  {blocDuFil(message)}
                </div>
              )
              pointApres(message.id)
            }

            // Trades sans messages (fraîchement démarrés ou vides) — marqueur en fin de fil
            for (const trade of trades) {
              if (!seen.has(trade.id)) {
                seen.add(trade.id)
                items.push(renderMarker(trade))
              }
            }

            // Warmups postérieurs au dernier message (ex. fraîchement lancés) — fin de fil
            while (warmupIdx < flowWarmups.length) {
              items.push(renderWarmup(flowWarmups[warmupIdx]))
              warmupIdx++
            }

            return items
          })()}
        </div>
      ) : note.content ? (
        /* Fallback pour anciennes notes sans messages */
        <div className="prose prose-sm max-w-none">
          <div
            className="text-foreground/90 leading-relaxed p-3 [&_img]:cursor-zoom-in"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(note.content) }}
            onClick={(e) => {
              const target = e.target as HTMLElement
              if (target.tagName === 'IMG') {
                e.stopPropagation()
                const src = (target as HTMLImageElement).src
                if (src) handleImageClick(src)
              }
            }}
          />
        </div>
      ) : null}

      {/* Séance — en bas de note, discret : DOL (cible HTF) puis lanceur de warmup.
          Le DOL reste en bas comme demandé ; les lanceurs sont compacts. */}
      {/* DOLs posés — restent dans le fil. Les LANCEURS (« Poser un DOL »,
          « Lancer un warmup »), eux, vivent désormais au-dessus de la barre
          d'envoi (App) : en flottant au milieu du panneau, ils gênaient la
          lecture (retour Brice 28/08) */}
      {(note.dols?.length ?? 0) > 0 && (
        <div className="pt-1">
          <DolBar
            dols={note.dols ?? []}
            onAdd={handleAddDol}
            onCycleStatus={handleCycleDolStatus}
            onDelete={handleDeleteDol}
          />
        </div>
      )}

      {/* Popover de notation — note entière ou segment de trade */}
      {notationTarget && (
        <NotationPopover
          position={notationPos}
          existing={notationTarget.tradeRef ? findTradeAnnotation(notationTarget.tradeRef) : noteAnnotation}
          outcome={notationTarget.tradeRef ? (note.trades ?? []).find(t => t.id === notationTarget.tradeRef)?.outcome : undefined}
          avecD={notationJusquaD}
          onSave={handleSaveNotation}
          onRemove={handleRemoveNotation}
          onClose={() => setNotationTarget(null)}
        />
      )}

      {/* Popover de cooldown — le débrief mental d'un trade (distinct de la note A/B/C) */}
      {cooldownTradeId && (
        <CooldownPopover
          position={cooldownPos}
          existing={(note.trades ?? []).find(t => t.id === cooldownTradeId)?.cooldown}
          onSave={(cd) => handleSaveCooldown(cooldownTradeId, cd)}
          onClose={() => setCooldownTradeId(null)}
        />
      )}

      {/* Prix du trade et son R (1.8.12, panneau Prévu / Broker en 1.8.13, R en 1.8.16) */}
      {prixTradeId && (() => {
        const trade = (note.trades ?? []).find(tr => tr.id === prixTradeId)
        if (!trade) return null
        const blocsDuTrade = note.messages.filter(m => m.tradeRef === trade.id)
        // « Lire une capture » (1.8.14) : la capture automatique du lancement, en un clic.
        const captureLancement = blocsDuTrade.find(m => m.type === 'image' && m.auto === 'lancement' && m.content)?.content ?? null
        return (
          <TradePrixPopover
            position={prixPos}
            trade={trade}
            numero={(note.trades ?? []).findIndex(tr => tr.id === prixTradeId) + 1}
            instrumentNote={instrumentDeLaNote(trade)}
            captureLancement={captureLancement}
            lies={liens.liesDe(trade.id)}
            onSave={(prix, r) => handleSaveTradePrix(prixTradeId, prix, r)}
            onSaveInstrument={(instrument) => handleSaveTradeInstrument(prixTradeId, instrument)}
            onOuvrirLien={() => {
              // Le lien s'ouvre à la place de « Prix », au même endroit.
              setLienPos(prixPos)
              setPrixTradeId(null)
              setLienTradeId(trade.id)
            }}
            onClose={() => setPrixTradeId(null)}
          />
        )
      })()}

      {/* Le lien avec un trade importé de Pilotage (1.8.16, icône de la rangée) */}
      {lienTradeId && (() => {
        const trade = (note.trades ?? []).find(tr => tr.id === lienTradeId)
        if (!trade) return null
        return (
          <TradeLienPopover
            position={lienPos}
            trade={trade}
            numero={(note.trades ?? []).findIndex(tr => tr.id === lienTradeId) + 1}
            instrumentNote={instrumentDeLaNote(trade)}
            liesNote={liens.liesDe(trade.id)}
            onSaveInstrument={(instrument) => handleSaveTradeInstrument(lienTradeId, instrument)}
            onLiensChange={liens.recharger}
            onClose={() => setLienTradeId(null)}
          />
        )
      })()}

      <ConfirmDialog
        isOpen={tradeASupprimer !== null}
        title={t('trade.supprimerTitre')}
        message={t('trade.supprimerMessage')}
        confirmLabel={t('trade.supprimerConfirme')}
        onConfirm={() => tradeASupprimer && handleSupprimerTrade(tradeASupprimer)}
        onCancel={() => setTradeASupprimer(null)}
      />

      {/* Message Detail Panel overlay */}
      {panelMessage && (
        <MessageDetailPanel
          message={panelMessage}
          onClose={() => setPanelMessage(null)}
          onUpdate={async (id, content) => {
            await handleUpdateMessage(id, content)
            setPanelMessage(null)
          }}
          onDelete={async (id) => {
            await handleDeleteMessage(id)
            setPanelMessage(null)
          }}
        />
      )}

      {/* Image Lightbox with navigation */}
      {lightboxIndex !== null && noteImages.length > 0 && (
        <ImageLightbox
          src={noteImages[lightboxIndex]}
          alt={t('note.imageAlt')}
          onClose={() => setLightboxIndex(null)}
          images={noteImages}
          currentIndex={lightboxIndex}
          onNavigate={setLightboxIndex}
        />
      )}

      {/* Concepts — extraits par la smart capture, corrigeables à la main */}
      {note.concepts.length > 0 && (
        <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-lg">
          <h3 className="text-sm font-semibold text-blue-600 dark:text-blue-400 mb-2">{t('note.concepts')}</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {note.concepts.map((concept) => (
              <span
                key={concept}
                className="group flex items-center gap-1 px-2 py-0.5 text-xs bg-blue-500/10 text-blue-700 dark:text-blue-300 rounded-full"
              >
                {concept}
                <button
                  onClick={() => handleRemoveConcept(concept)}
                  className="opacity-0 group-hover:opacity-100 hover:text-red-500 leading-none"
                  title={t('note.retirerConcept')}
                  aria-label={t('note.retirerConceptNomme', { concept })}
                >
                  <X size={9} />
                </button>
              </span>
            ))}
            {addingConcept ? (
              <input
                autoFocus
                value={conceptDraft}
                onChange={e => setConceptDraft(e.target.value)}
                onBlur={handleAddConcept}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); handleAddConcept() }
                  if (e.key === 'Escape') { setAddingConcept(false); setConceptDraft('') }
                }}
                placeholder={t('note.conceptPlaceholder')}
                className="px-2 py-0.5 text-xs bg-blue-500/10 rounded-full border border-blue-500/30 focus:outline-none focus:ring-1 focus:ring-blue-500/20 w-24 text-blue-700 dark:text-blue-300"
              />
            ) : (
              <button
                onClick={() => setAddingConcept(true)}
                className="flex items-center gap-0.5 px-2 py-0.5 text-xs text-blue-600/50 dark:text-blue-400/50 hover:text-blue-600 dark:hover:text-blue-400 rounded-full hover:bg-blue-500/10 transition-colors"
                title={t('note.ajouterConcept')}
              >
                <Plus size={10} />
              </button>
            )}
          </div>
        </div>
      )}


      {/* Screenshots si présentes */}
      {note.screenshots && note.screenshots.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-foreground mb-3">{t('reglages.captures')}</h3>
          <div className="grid grid-cols-2 gap-3">
            {note.screenshots.map((screenshot, index) => (
              <img
                key={index}
                src={screenshot.dataUrl}
                alt={t('note.captureAlt', { n: index + 1 })}
                // Pas d'opacité animée au survol : voir le commentaire de l'image dans MessageBlock
                className="rounded-lg border border-border cursor-zoom-in"
                onClick={(e) => {
                  e.stopPropagation()
                  handleImageClick(screenshot.dataUrl)
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Barre d'action de la sélection multiple (24/09/2026). `sticky` en
          DERNIER enfant : elle s'ajoute sous tout le contenu (rien au-dessus
          ne bouge) et, dès que la note dépasse la hauteur du panneau, elle
          colle au bas de la zone qui défile, donc juste au-dessus de la
          capture bar. Fond opaque + ombre : elle recouvre proprement le texte
          qui passe dessous. */}
      {selection !== null && (
        <div className="sticky bottom-2 z-30 flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-popover shadow-lg">
          <span className="flex-1 min-w-0 text-xs text-muted-foreground truncate">
            {selection.size === 0
              ? t('note.aucunBlocSelectionne')
              : tp('note.blocSelectionneUn', 'note.blocsSelectionnesPlur', selection.size)}
          </span>
          <button
            onClick={() => setSelection(null)}
            disabled={groupementEnCours}
            className="px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors disabled:opacity-50 flex-shrink-0"
          >
            {t('commun.annuler')}
          </button>
          <button
            onClick={() => void handleGrouperSousTrade()}
            disabled={selection.size === 0 || groupementEnCours}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
          >
            {groupementEnCours ? <Loader2 size={12} className="animate-spin" /> : <Crosshair size={12} />}
            {t('note.grouperSousTrade')}
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Point d'insertion entre deux blocs (façon Notion) : une fine zone qui révèle
 * un ＋ au survol ; le clic ouvre un mini-éditeur en place. Le bloc n'est créé
 * en base qu'à la validation — annuler ne laisse aucun bloc vide orphelin.
 * Raison d'être : ajouter du texte APRÈS coup (une annotation sous une image
 * pendant la relecture) n'avait aucun geste — la capture bar n'ajoute qu'en
 * fin de fil (retour Brice 28/08).
 */
function InsertPoint({ onInsert, inactif = false }: { onInsert: (html: string) => Promise<void>; inactif?: boolean }) {
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const editorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (editing) setTimeout(() => editorRef.current?.focus(), 0)
  }, [editing])

  const submit = useCallback(async () => {
    // Une image collée seule n'a AUCUN textContent : tester le texte seul
    // refermait le champ sans rien enregistrer (bug Franky, 31/08). On accepte
    // dès qu'il y a du texte OU au moins une image.
    const aDuTexte = Boolean(editorRef.current?.textContent?.trim())
    const aUneImage = Boolean(editorRef.current?.querySelector('img'))
    if (!aDuTexte && !aUneImage) {
      setEditing(false)
      return
    }
    try {
      setSaving(true)
      await onInsert(sanitizeHtml(editorRef.current.innerHTML))
      setEditing(false)
    } catch (error) {
      console.error('[InsertPoint] Insertion impossible:', error)
      toast.error(t('note.insertionImpossible'))
    } finally {
      setSaving(false)
    }
  }, [onInsert])

  if (!editing) {
    // Inactif (mode sélection, 24/09/2026) : la bande reste RENDUE, elle
    // participe à l'espacement entre blocs ; la retirer ferait remonter tout
    // le fil. On coupe seulement le pointeur, le clic retombe sur le fil.
    return (
      <div
        className={`group/ins relative z-10 -my-1 h-2.5 flex items-center ${inactif ? 'pointer-events-none' : 'cursor-pointer'}`}
        onClick={() => { if (!inactif) setEditing(true) }}
        title={inactif ? undefined : t('note.insererIci')}
      >
        {/* Révélation par opacité (jamais display : artefacts de peinture).
            Le ＋ est OPAQUE depuis le 01/09 : la bande fait 10 px pour un
            contenu plus haut et porte `-my-1`, elle déborde donc forcément sur
            les blocs voisins. Au-dessus du texte ça ne se voyait pas ; au-dessus
            d'une IMAGE, un glyphe translucide se mélangeait aux pixels et se
            lisait comme une superposition (remonté par Brice). Une pastille
            pleine se lit comme un bouton posé dessus, ce qu'elle est. Les
            traits restent d'un pixel : ils ne cachent rien de l'image. */}
        <div className="w-full items-center gap-1 flex opacity-0 group-hover/ins:opacity-100 pointer-events-none">
          <span className="flex-1 h-px bg-primary/30" />
          <span className="flex items-center justify-center w-4 h-4 rounded-full bg-background border border-primary/30 flex-shrink-0">
            <Plus size={10} className="text-primary/70" />
          </span>
          <span className="flex-1 h-px bg-primary/30" />
        </div>
      </div>
    )
  }

  return (
    <div className="insert-point my-1.5 rounded-lg border-2 border-primary/40 bg-background p-2">
      <div
        ref={editorRef}
        contentEditable={!saving}
        suppressContentEditableWarning
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            void submit()
          }
          if (e.key === 'Escape') setEditing(false)
        }}
        className="min-h-[24px] text-sm text-foreground/90 leading-relaxed focus:outline-none"
        data-placeholder={t('note.insertPlaceholder')}
      />
      <div className="flex items-center gap-2 mt-1.5">
        <button
          onClick={() => void submit()}
          disabled={saving}
          className="flex items-center gap-1 px-2 py-1 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
        >
          <Check size={12} /> {t('note.inserer')}
        </button>
        <button
          onClick={() => setEditing(false)}
          disabled={saving}
          className="flex items-center gap-1 px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted rounded disabled:opacity-50"
        >
          <X size={12} /> {t('commun.annuler')}
        </button>
        <span className="text-[10px] text-muted-foreground/50 ml-auto">{t('note.insertRaccourcis')}</span>
      </div>
    </div>
  )
}

export default CurrentNoteView
