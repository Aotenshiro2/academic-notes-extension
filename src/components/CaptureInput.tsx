import React, { useRef, useState, useCallback, useEffect, useMemo, forwardRef, useImperativeHandle } from 'react'
import { Plus, ArrowUp, ImageIcon, Camera, Monitor, Sparkles, Loader2, Crosshair, Mic, Square, RotateCcw, X, Headphones, Layers, ListChecks } from 'lucide-react'
import { estimateImageSize, formatFileSize, prepareImageForStorage } from '@/lib/image-utils'
import { startRecording, transcribe, micPermissionState, openMicPermissionPage, type Recorder, type DictationProgress } from '@/lib/dictation'
import { toast } from '@/lib/toast'
import { t, getLangueAnalyse, setLangueAnalyse, subscribeLangueAnalyse,
  langueAnalyseSuivante, libelleLangueAnalyse, type LangueAnalyse } from '@/lib/i18n'

export interface CaptureInputHandle {
  focus: () => void
  scrollIntoView: (options?: ScrollIntoViewOptions) => void
  getContent: () => string
}

interface CaptureInputProps {
  value: string
  onChange: (content: string) => void
  /** absent = « Écrivez ou capturez… » dans la langue courante */
  placeholder?: string
  onInsertScreenshot?: () => Promise<string | null>
  onInsertExternalScreenshot?: () => Promise<string | null>
  /** Note ouverte : l'image (+ sa métadonnée date/titre/URL) part DIRECTEMENT
   *  dans la note en blocs image+meta — plus rien ne transite par l'éditeur.
   *  Retourne false si aucune note n'est ouverte → fallback insertion éditeur. */
  onScreenshotToNote?: (dataUrl: string, metaText: string) => Promise<boolean>
  onSubmit?: (content: string) => void
  onSmartCapture?: () => void
  isSmartCapturing?: boolean
  /** la capture intelligente passe-t-elle par l'IA pour ce compte ? allume l'aura */
  captureIaActive?: boolean
  onStartTrade?: () => void
  hasActiveTrade?: boolean
  className?: string
  currentPageInfo?: {
    url: string
    title: string
  }
  /** La page de la capture d'écran, lue APRÈS la capture (1.8.15) : le plein
   *  écran choisit l'onglet dans son sélecteur pendant `onInsertScreenshot`,
   *  et la ligne sous l'image doit nommer cet onglet, pas le plein écran.
   *  Absent ou vide : `currentPageInfo`. */
  pageCapturee?: () => { url: string; title: string } | null
  /** 1.12 : appelé à chaque ouverture du menu « + » (doit être stable) */
  onMenuOpen?: () => void
  /** 1.12 : présent quand l'onglet actif a une vidéo : le geste « Écouter la vidéo » */
  onListenVideo?: () => void
  isListeningVideo?: boolean
  /** 1.13.7 : présent quand une note est ouverte : le geste « Capturer mes UT » */
  onCaptureUT?: () => void
  isCapturingUT?: boolean
  /** Le sous-titre du geste, selon le mode choisi dans les réglages (A, B ou C). */
  captureUTSous?: string
  /** 04/12/2026 : « Lancer ma routine », le top-down guidé étape par étape. */
  onLancerRoutine?: () => void
  routineEnCours?: boolean
}

const CaptureInput = forwardRef<CaptureInputHandle, CaptureInputProps>(function CaptureInput({
  value,
  onChange,
  placeholder,
  onInsertScreenshot,
  onInsertExternalScreenshot,
  onScreenshotToNote,
  onSubmit,
  onSmartCapture,
  isSmartCapturing = false,
  captureIaActive = false,
  onStartTrade,
  hasActiveTrade = false,
  currentPageInfo,
  pageCapturee,
  onMenuOpen,
  onListenVideo,
  isListeningVideo = false,
  onCaptureUT,
  isCapturingUT = false,
  captureUTSous,
  onLancerRoutine,
  routineEnCours = false,
  className = ''
}, ref) {
  const editorRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [isFocused, setIsFocused] = useState(false)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  // Langue de la LECTURE IA. Elle ne suit pas l'interface : on veut pouvoir
  // garder l'app en français et lire une page anglaise en anglais.
  const [langueLecture, setLangueLectureLocale] = useState<LangueAnalyse>(getLangueAnalyse)
  useEffect(() => subscribeLangueAnalyse(setLangueLectureLocale), [])
  const setLangueLecture = (v: LangueAnalyse) => { setLangueAnalyse(v); setLangueLectureLocale(v) }
  const [isCapturingScreenshot, setIsCapturingScreenshot] = useState(false)
  const [isCapturingExternal, setIsCapturingExternal] = useState(false)
  // Dictée vocale (Whisper local). Règle anti-perte (crainte Brice 28/08,
  // vécue sur ChatGPT : 8 min de parole perdues sur un bug en fin de chaîne) :
  // l'audio enregistré est CONSERVÉ tant que la transcription n'a pas réussi —
  // un échec passe en état « retry », jamais à la poubelle.
  const [dictationState, setDictationState] = useState<'idle' | 'recording' | 'processing' | 'retry'>('idle')
  const [downloadPct, setDownloadPct] = useState<number | null>(null)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const recorderRef = useRef<Recorder | null>(null)
  const pendingAudioRef = useRef<Blob | null>(null)
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useImperativeHandle(ref, () => ({
    focus: () => {
      const el = editorRef.current
      if (!el) return
      el.focus()
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      let attempts = 0
      const interval = setInterval(() => {
        attempts++
        if (document.activeElement === el || attempts > 10) {
          clearInterval(interval)
          return
        }
        el.focus()
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }, 50)
    },
    scrollIntoView: (options?: ScrollIntoViewOptions) => {
      editorRef.current?.scrollIntoView(options || { behavior: 'smooth', block: 'nearest' })
    },
    getContent: () => {
      return editorRef.current?.innerHTML || ''
    }
  }))

  // Sync content with value prop
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value || ''
    }
  }, [value])

  // Close menu on click outside
  useEffect(() => {
    if (!isMenuOpen) return
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [isMenuOpen])

  // 1.12 : à l'ouverture du menu, le parent regarde si l'onglet a une vidéo
  // (le geste « Écouter la vidéo » n'apparaît que dans ce cas)
  useEffect(() => {
    if (isMenuOpen) onMenuOpen?.()
  }, [isMenuOpen, onMenuOpen])

  const handleInput = useCallback(() => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML
      if (html !== value) {
        onChange(html)
      }
    }
  }, [value, onChange])

  const stopRecordTimer = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current)
      recordTimerRef.current = null
    }
  }

  const insertTranscription = useCallback((text: string) => {
    const el = editorRef.current
    if (!el) return
    const needsSpace = !!el.textContent && !/\s$/.test(el.textContent)
    el.appendChild(document.createTextNode((needsSpace ? ' ' : '') + text))
    handleInput()
  }, [handleInput])

  // L'audio (pendingAudioRef) n'est vidé QUE sur transcription réussie
  const runTranscription = useCallback(async (blob: Blob) => {
    setDictationState('processing')
    pendingAudioRef.current = blob
    try {
      const text = await transcribe(blob, (p: DictationProgress) => {
        setDownloadPct(p.phase === 'downloading' ? p.progress : null)
      })
      pendingAudioRef.current = null
      if (text) insertTranscription(text)
      else toast.info(t('dictee.rien'))
      setDictationState('idle')
    } catch (error) {
      console.error('[CaptureInput] Transcription impossible:', error)
      toast.error(t('dictee.echec'))
      setDictationState('retry')
    } finally {
      setDownloadPct(null)
    }
  }, [insertTranscription])

  const finishDictation = useCallback(async () => {
    const recorder = recorderRef.current
    recorderRef.current = null
    stopRecordTimer()
    if (!recorder) return
    const blob = await recorder.stop()
    await runTranscription(blob)
  }, [runTranscription])

  // Dictée vocale : clic = enregistrer, re-clic = transcrire (Whisper local).
  // Premier usage : le modèle (~170 Mo) se télécharge une fois, % sur le bouton.
  const toggleDictation = useCallback(async () => {
    if (dictationState === 'processing') return

    // Échec précédent : on retente la transcription sur l'audio conservé
    if (dictationState === 'retry') {
      const blob = pendingAudioRef.current
      if (blob) await runTranscription(blob)
      else setDictationState('idle')
      return
    }

    if (dictationState === 'idle') {
      try {
        recorderRef.current = await startRecording({
          onAutoStop: () => {
            toast.info(t('dictee.limite'))
            void finishDictation()
          },
        })
        setRecordSeconds(0)
        recordTimerRef.current = setInterval(() => setRecordSeconds(s => s + 1), 1000)
        setDictationState('recording')
      } catch (error) {
        console.error('[CaptureInput] Micro inaccessible:', error)
        // Chrome n'affiche jamais le prompt micro dans le side panel : tant
        // que la permission n'est pas accordée, on l'obtient via un onglet
        const state = await micPermissionState()
        if (state !== 'granted') {
          openMicPermissionPage()
          toast.info(t('dictee.autoriser'))
        } else {
          toast.error(t('dictee.inaccessible'))
        }
      }
      return
    }

    await finishDictation()
  }, [dictationState, finishDictation, runTranscription])

  const discardDictation = useCallback(() => {
    pendingAudioRef.current = null
    setDictationState('idle')
  }, [])

  const hasContent = useMemo(() => {
    const stripped = value.replace(/<[^>]*>/g, '').trim()
    const hasImages = value.includes('<img')
    return stripped.length > 0 || hasImages
  }, [value])

  // Image insertion at cursor
  const insertImageAtCursor = useCallback(async (dataUrl: string) => {
    try {
      const originalSize = estimateImageSize(dataUrl)
      const processedDataUrl = await prepareImageForStorage(dataUrl)
      if (processedDataUrl !== dataUrl) {
        console.log(`Image compressée: ${formatFileSize(originalSize)} → ${formatFileSize(estimateImageSize(processedDataUrl))}`)
      }

      const imgHtml = `<img src="${processedDataUrl}" alt="Image" style="max-width: 100%; height: auto; margin: 8px 0; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);" />`

      if (editorRef.current?.isContentEditable) {
        const selection = window.getSelection()
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0)
          range.deleteContents()
          const tempDiv = document.createElement('div')
          tempDiv.innerHTML = imgHtml
          const imgNode = tempDiv.firstChild
          if (imgNode) {
            range.insertNode(imgNode)
            range.collapse(false)
            selection.removeAllRanges()
            selection.addRange(range)
          }
        } else {
          editorRef.current.insertAdjacentHTML('beforeend', imgHtml)
        }
      }

      handleInput()
    } catch (error) {
      console.error('Erreur insertion image:', error)
      const imgHtml = `<img src="${dataUrl}" alt="Image" style="max-width: 100%; height: auto; margin: 8px 0; border-radius: 8px;" />`
      if (editorRef.current?.isContentEditable) {
        editorRef.current.insertAdjacentHTML('beforeend', imgHtml)
        handleInput()
      }
    }
  }, [handleInput])

  // File picker for images
  const handleImageInsert = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (file) {
        const reader = new FileReader()
        reader.onload = async () => {
          if (reader.result) {
            await insertImageAtCursor(reader.result as string)
          }
        }
        reader.readAsDataURL(file)
      }
    }
    input.click()
  }, [insertImageAtCursor])

  // Capture écran externe (Zoom, app desktop, etc.) via getDisplayMedia
  const handleExternalScreenshotInsert = useCallback(async () => {
    if (!onInsertExternalScreenshot) return
    setIsCapturingExternal(true)
    try {
      const dataUrl = await onInsertExternalScreenshot()
      if (dataUrl) {
        try {
          const processedDataUrl = await prepareImageForStorage(dataUrl)
          const currentDate = new Date().toLocaleString('fr-FR')
          // Note ouverte → blocs image+meta directement dans la note, éditeur intact
          if (onScreenshotToNote && await onScreenshotToNote(processedDataUrl, `📅 ${currentDate} • 🖥️ Capture externe`)) {
            return
          }
          const screenshotHtml = `
            <img src="${processedDataUrl}" alt="Capture externe" style="max-width: 100%; height: auto; margin: 8px 0; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);" />
            <p style="font-size: 12px; color: #666; margin-top: 4px; margin-bottom: 12px; font-style: italic;">
              📅 ${currentDate} • 🖥️ Capture externe
            </p>
          `
          if (editorRef.current?.isContentEditable) {
            editorRef.current.focus()
            const selection = window.getSelection()
            if (selection && selection.rangeCount > 0) {
              const range = selection.getRangeAt(0)
              if (editorRef.current.contains(range.commonAncestorContainer)) {
                range.deleteContents()
                const tempDiv = document.createElement('div')
                tempDiv.innerHTML = screenshotHtml
                while (tempDiv.firstChild) range.insertNode(tempDiv.firstChild)
                range.collapse(false)
                selection.removeAllRanges()
                selection.addRange(range)
              } else {
                editorRef.current.insertAdjacentHTML('beforeend', screenshotHtml)
              }
            } else {
              editorRef.current.insertAdjacentHTML('beforeend', screenshotHtml)
            }
          }
          handleInput()
        } catch (error) {
          console.error('Erreur insertion capture externe:', error)
          await insertImageAtCursor(dataUrl)
        }
      }
    } finally {
      setIsCapturingExternal(false)
    }
  }, [onInsertExternalScreenshot, handleInput, insertImageAtCursor])

  // Screenshot with metadata
  const handleScreenshotInsert = useCallback(async () => {
    if (onInsertScreenshot) {
      setIsCapturingScreenshot(true)
      try {
      const screenshotDataUrl = await onInsertScreenshot()
      if (screenshotDataUrl) {
        try {
          const processedDataUrl = await prepareImageForStorage(screenshotDataUrl)

          const currentDate = new Date().toLocaleString('fr-FR')
          const page = pageCapturee?.() ?? currentPageInfo
          const pageUrl = page?.url || 'Page inconnue'
          const pageTitle = page?.title || 'Titre inconnu'

          // Note ouverte → blocs image+meta directement dans la note, éditeur intact
          if (onScreenshotToNote && await onScreenshotToNote(processedDataUrl, `📅 ${currentDate} • 🌐 ${pageTitle} (${pageUrl})`)) {
            return
          }

          const screenshotHtml = `
            <img src="${processedDataUrl}" alt="Capture d'écran" style="max-width: 100%; height: auto; margin: 8px 0; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);" />
            <p style="font-size: 12px; color: #666; margin-top: 4px; margin-bottom: 12px; font-style: italic;">
              📅 ${currentDate} • 🌐 ${pageTitle} (${pageUrl})
            </p>
          `

          if (editorRef.current?.isContentEditable) {
            editorRef.current.focus()
            const selection = window.getSelection()
            if (selection && selection.rangeCount > 0) {
              const range = selection.getRangeAt(0)
              if (editorRef.current.contains(range.commonAncestorContainer)) {
                range.deleteContents()
                const tempDiv = document.createElement('div')
                tempDiv.innerHTML = screenshotHtml
                while (tempDiv.firstChild) {
                  range.insertNode(tempDiv.firstChild)
                }
                range.collapse(false)
                selection.removeAllRanges()
                selection.addRange(range)
              } else {
                editorRef.current.insertAdjacentHTML('beforeend', screenshotHtml)
              }
            } else {
              editorRef.current.insertAdjacentHTML('beforeend', screenshotHtml)
            }
          }

          handleInput()
        } catch (error) {
          console.error('Erreur insertion screenshot:', error)
          await insertImageAtCursor(screenshotDataUrl)
        }
      }
      } finally {
        setIsCapturingScreenshot(false)
      }
    }
  }, [onInsertScreenshot, onScreenshotToNote, pageCapturee, currentPageInfo, handleInput, insertImageAtCursor])

  // Paste images
  const handlePaste = useCallback(async (event: React.ClipboardEvent) => {
    const items = event.clipboardData?.items
    if (!items) return
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.type.startsWith('image/')) {
        event.preventDefault()
        const file = item.getAsFile()
        if (file) {
          const reader = new FileReader()
          reader.onload = async () => {
            if (reader.result) {
              await insertImageAtCursor(reader.result as string)
            }
          }
          reader.readAsDataURL(file)
        }
        break
      }
    }
  }, [insertImageAtCursor])

  // Drag & drop images
  const handleDrop = useCallback(async (event: React.DragEvent) => {
    event.preventDefault()
    const files = event.dataTransfer?.files
    if (files) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        if (file.type.startsWith('image/')) {
          const reader = new FileReader()
          reader.onload = async () => {
            if (reader.result) {
              await insertImageAtCursor(reader.result as string)
            }
          }
          reader.readAsDataURL(file)
        }
      }
    }
  }, [insertImageAtCursor])

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault()
  }, [])

  // Submit handler
  const handleSubmitClick = useCallback(() => {
    const currentContent = editorRef.current?.innerHTML || ''
    if (onSubmit && currentContent.replace(/<[^>]*>/g, '').trim().length > 0 || currentContent.includes('<img')) {
      onChange(currentContent)
      onSubmit(currentContent)
    }
  }, [onSubmit, onChange])

  // Keyboard shortcuts
  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      const currentContent = editorRef.current?.innerHTML || ''
      if (onSubmit && currentContent.trim()) {
        onChange(currentContent)
        onSubmit(currentContent)
      }
    } else if ((event.ctrlKey || event.metaKey) && event.key === 'b') {
      event.preventDefault()
      document.execCommand('bold')
      handleInput()
    } else if ((event.ctrlKey || event.metaKey) && event.key === 'i') {
      event.preventDefault()
      document.execCommand('italic')
      handleInput()
    } else if ((event.ctrlKey || event.metaKey) && event.key === 'u') {
      event.preventDefault()
      document.execCommand('underline')
      handleInput()
    } else if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'I') {
      event.preventDefault()
      handleImageInsert()
    } else if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'S') {
      event.preventDefault()
      handleScreenshotInsert()
    }
  }, [handleImageInsert, handleScreenshotInsert, onSubmit, onChange, handleInput])

  return (
    <div className={`capture-input relative ${className}`}>
      {/* Capsule container */}
      <div className={`
        flex items-end
        border rounded-2xl
        bg-card
        transition-all duration-200
        ${isFocused ? 'border-primary/40 ring-2 ring-primary/10' : 'border-border hover:border-muted-foreground/30'}
      `}>
        {/* ContentEditable area */}
        <div className="flex-1 min-w-0">
          <div
            ref={editorRef}
            contentEditable
            onInput={handleInput}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onPaste={handlePaste}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onKeyDown={handleKeyDown}
            className="min-h-[44px] max-h-[160px] overflow-y-auto pl-4 pr-1 py-3 focus:outline-none text-foreground text-sm leading-relaxed"
            data-placeholder={placeholder ?? t('capture.placeholder')}
          />
        </div>

        {/* Right buttons: trade, + and send.
            onMouseDown preventDefault : sans ça, presser un bouton blur l'éditeur,
            la ligne d'aide clavier disparaît et la barre descend SOUS le curseur
            avant le mouseup — le clic se perd (bug vu chez un élève sur Chrome). */}
        <div
          className="flex-shrink-0 flex items-center gap-1 self-end pb-2.5 pr-2.5"
          onMouseDown={(e) => e.preventDefault()}
        >
          {/* Dictée vocale — Whisper 100 % local */}
          <button
            type="button"
            onClick={toggleDictation}
            disabled={dictationState === 'processing'}
            className={`
              relative w-8 h-8 rounded-full flex items-center justify-center
              transition-all duration-200
              ${dictationState === 'recording'
                ? 'bg-red-500/15 text-red-500 animate-pulse'
                : dictationState === 'processing'
                  ? 'text-muted-foreground'
                  : dictationState === 'retry'
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'text-muted-foreground hover:text-red-500 hover:bg-red-500/10'
              }
            `}
            title={
              dictationState === 'recording'
                ? t('dictee.arreterTranscrire')
                : dictationState === 'processing'
                  ? (downloadPct !== null ? t('dictee.telechargement', { pct: downloadPct }) : t('dictee.transcription'))
                  : dictationState === 'retry'
                    ? t('dictee.reessayerAide')
                    : t('dictee.dicterAide')
            }
            aria-label={dictationState === 'recording' ? t('dictee.arreter') : dictationState === 'retry' ? t('dictee.reessayer') : t('dictee.dicter')}
          >
            {dictationState === 'recording'
              ? <Square size={13} fill="currentColor" />
              : dictationState === 'processing'
                ? <Loader2 size={16} className="animate-spin" />
                : dictationState === 'retry'
                  ? <RotateCcw size={15} />
                  : <Mic size={16} />
            }
            {/* Badge : chrono pendant l'enregistrement (ambre près de la
                limite de 5 min), % pendant le téléchargement du modèle */}
            {dictationState === 'recording' && (
              <span className={`absolute -top-2 left-1/2 -translate-x-1/2 text-[8px] font-semibold tabular-nums bg-background border border-border px-1 rounded ${recordSeconds >= 270 ? 'text-amber-500' : 'text-red-500'}`}>
                {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
              </span>
            )}
            {downloadPct !== null && (
              <span className="absolute -top-1.5 -right-1.5 text-[8px] font-semibold text-primary bg-background border border-border px-0.5 rounded">
                {downloadPct}%
              </span>
            )}
          </button>
          {/* Abandonner un audio conservé après échec (choix explicite, jamais automatique) */}
          {dictationState === 'retry' && (
            <button
              type="button"
              onClick={discardDictation}
              className="w-5 h-8 flex items-center justify-center text-muted-foreground/50 hover:text-red-500 transition-colors"
              title={t('dictee.abandonner')}
              aria-label={t('dictee.abandonnerAria')}
            >
              <X size={12} />
            </button>
          )}
          {/* Trade button — démarre un segment (clôt l'actif s'il y en a un) */}
          {onStartTrade && (
            <button
              type="button"
              onClick={onStartTrade}
              className={`
                w-8 h-8 rounded-full flex items-center justify-center
                transition-all duration-200
                ${hasActiveTrade
                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                  : 'text-muted-foreground hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10'
                }
              `}
              title={hasActiveTrade ? t('trade.enCoursSuivant') : t('trade.jePrends')}
              aria-label={t('trade.demarrer')}
            >
              <Crosshair size={16} />
            </button>
          )}

          {/* Plus button */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className={`
                w-8 h-8 rounded-full flex items-center justify-center
                transition-all duration-200
                ${isMenuOpen
                  ? 'bg-muted text-foreground rotate-45'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }
              `}
              title={t('capture.ajouter')}
              aria-label={t('capture.ajouter')}
            >
              <Plus size={18} />
            </button>

            {/* Popover menu */}
            {isMenuOpen && (
              <div className="absolute bottom-full right-0 mb-2 z-50 animate-scale-in">
                <div className="bg-popover border border-border rounded-xl shadow-lg p-1.5 min-w-[220px]">
                  <button
                    onClick={() => { handleImageInsert(); setIsMenuOpen(false) }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    <ImageIcon size={18} className="text-blue-500 flex-shrink-0" />
                    <div className="text-left">
                      <div className="font-medium">{t('capture.image')}</div>
                      <div className="text-xs text-muted-foreground">{t('capture.imageSous')}</div>
                    </div>
                  </button>

                  {onInsertScreenshot && (
                    <button
                      onClick={() => { handleScreenshotInsert(); setIsMenuOpen(false) }}
                      disabled={isCapturingScreenshot}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      {isCapturingScreenshot
                        ? <Loader2 size={18} className="text-emerald-500 flex-shrink-0 animate-spin" />
                        : <Camera size={18} className="text-emerald-500 flex-shrink-0" />
                      }
                      <div className="text-left">
                        <div className="font-medium">{isCapturingScreenshot ? t('capture.enCours') : t('capture.ecran')}</div>
                        <div className="text-xs text-muted-foreground">{t('capture.ecranSous')}</div>
                      </div>
                    </button>
                  )}

                  {onInsertExternalScreenshot && (
                    <button
                      onClick={() => { handleExternalScreenshotInsert(); setIsMenuOpen(false) }}
                      disabled={isCapturingExternal}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      {isCapturingExternal
                        ? <Loader2 size={18} className="text-orange-500 flex-shrink-0 animate-spin" />
                        : <Monitor size={18} className="text-orange-500 flex-shrink-0" />
                      }
                      <div className="text-left">
                        <div className="font-medium">{isCapturingExternal ? t('capture.enCours') : t('capture.externe')}</div>
                        <div className="text-xs text-muted-foreground">{t('capture.externeSous')}</div>
                      </div>
                    </button>
                  )}

                  {onListenVideo && (
                    <button
                      onClick={() => { onListenVideo(); setIsMenuOpen(false) }}
                      disabled={isListeningVideo}
                      data-ecouter-video
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      <Headphones size={18} className="text-violet-500 flex-shrink-0" />
                      <div className="text-left">
                        <div className="font-medium">{t('ecoute.geste')}</div>
                        <div className="text-xs text-muted-foreground">{t('ecoute.gesteSous')}</div>
                      </div>
                    </button>
                  )}

                  {onCaptureUT && (
                    <button
                      onClick={() => { onCaptureUT(); setIsMenuOpen(false) }}
                      disabled={isCapturingUT}
                      data-capturer-ut
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      <Layers size={18} className="text-sky-500 flex-shrink-0" />
                      <div className="text-left">
                        <div className="font-medium">{t('capturesUT.geste')}</div>
                        <div className="text-xs text-muted-foreground">{captureUTSous ?? t('capturesUT.gesteSous')}</div>
                      </div>
                    </button>
                  )}

                  {onLancerRoutine && (
                    <button
                      onClick={() => { onLancerRoutine(); setIsMenuOpen(false) }}
                      disabled={routineEnCours || isCapturingUT}
                      data-lancer-routine
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                    >
                      <ListChecks size={18} className="text-violet-500 flex-shrink-0" />
                      <div className="text-left">
                        <div className="font-medium">{t('routine.geste')}</div>
                        <div className="text-xs text-muted-foreground">{t('routine.gesteSous')}</div>
                      </div>
                    </button>
                  )}

                  {onSmartCapture && (
                    // L'aura arc-en-ciel ne s'allume que si le compte a
                    // réellement droit à la capture IA. Sinon le bouton reste
                    // ce qu'il a toujours été : la capture par heuristiques,
                    // qui marche et qui ne promet rien qu'elle ne tient pas.
                    <div className={`w-full flex items-center rounded-lg hover:bg-muted transition-colors ${captureIaActive ? 'aura-ia' : ''}`}>
                      <button
                        onClick={() => { onSmartCapture(); setIsMenuOpen(false) }}
                        disabled={isSmartCapturing}
                        className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-foreground disabled:opacity-50"
                      >
                        {isSmartCapturing
                          ? <Loader2 size={18} className="flex-shrink-0 animate-spin" />
                          : <Sparkles size={18} className="flex-shrink-0" />
                        }
                        <div className="text-left min-w-0">
                          <div className="font-medium">{isSmartCapturing ? t('capture.enCours') : t('capture.intelligente')}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {captureIaActive ? t('capture.intelligenteSousIA') : t('capture.intelligenteSous')}
                          </div>
                        </div>
                      </button>

                      {/* La langue de la LECTURE, pas celle de l'app. « Page »
                          = la langue dans laquelle la page est écrite, et
                          c'est le défaut : on ne traduit pas sans qu'on le
                          demande, les bons mots se perdent au passage. */}
                      {captureIaActive && (
                        <button
                          onClick={e => { e.stopPropagation(); setLangueLecture(langueAnalyseSuivante()) }}
                          className="flex-shrink-0 mr-2 px-2 py-1 rounded-md text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-background/80 border border-border/60 transition-colors"
                          title={langueLecture === 'contenu'
                            ? t('capture.langueLecturePage')
                            : t('capture.langueLectureImposee', { langue: libelleLangueAnalyse(langueLecture) })}
                        >
                          {libelleLangueAnalyse(langueLecture)}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Send button */}
          <button
            type="button"
            onClick={handleSubmitClick}
            disabled={!hasContent}
            className={`
              w-8 h-8 rounded-full flex items-center justify-center
              transition-all duration-200
              ${hasContent
                ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm'
                : 'text-muted-foreground/40 cursor-not-allowed'
              }
            `}
            title={t('capture.envoyerAide')}
            aria-label={t('commun.envoyer')}
          >
            <ArrowUp size={18} />
          </button>
        </div>
      </div>

      {/* Raccourcis clavier — la ligne réserve sa place EN PERMANENCE et ne
          joue que sur l'opacité : montée/démontée au focus, elle déplaçait
          toute la barre de haut en bas (retour Brice 28/08 : « qu'elle
          s'agrandisse pour le confort, oui ; qu'elle se déplace, non »). */}
      <div
        aria-hidden={!isFocused}
        className={`flex items-center justify-end px-3 pt-1.5 h-[26px] pointer-events-none transition-opacity duration-150 ${isFocused ? 'opacity-100' : 'opacity-0'}`}
      >
        <div className="text-[11px] text-muted-foreground/60">
          <kbd className="bg-muted/50 px-1 py-0.5 rounded text-[10px]">⏎</kbd> {t('capture.raccourciEnvoyer')}
          <span className="mx-1.5">·</span>
          <kbd className="bg-muted/50 px-1 py-0.5 rounded text-[10px]">⇧⏎</kbd> {t('capture.raccourciLigne')}
        </div>
      </div>
    </div>
  )
})

export default CaptureInput
