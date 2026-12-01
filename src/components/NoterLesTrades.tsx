import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Award, X, ChevronRight } from 'lucide-react'
import storage from '@/lib/storage'
import { t } from '@/lib/i18n'
import { captureDuTrade, noteAvecJugement, tradesANoter } from '@/lib/captures-trades'
import type { AcademicNote, AnnotationCause, AnnotationGrade, TradeSegment } from '@/types/academic'
import NotationPopover from './NotationPopover'

/**
 * « Noter les trades » (1.13.0) : passe d'un trade non noté de la note au
 * suivant, montre sa capture et pose une note A+ à C- avec sa phrase. La
 * notation est celle de la note (NotationPopover, Annotation avec tradeRef),
 * envoyée au Journal par la synchro comme aujourd'hui.
 */

interface Props {
  noteId: string
  onClose: () => void
  onChange: () => void | Promise<void>
}

export default function NoterLesTrades({ noteId, onClose, onChange }: Props) {
  const [note, setNote] = useState<AcademicNote | null>(null)
  const [file, setFile] = useState<TradeSegment[] | null>(null)
  const [index, setIndex] = useState(0)
  const [ancre, setAncre] = useState<{ top: number; bottom: number; left: number } | null>(null)
  const [avecD, setAvecD] = useState(false)
  const bouton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let vivant = true
    void storage.getNote(noteId).then(n => {
      if (!vivant || !n) return
      setNote(n)
      setFile(tradesANoter(n))
    })
    storage.getSettings().then(s => { if (vivant) setAvecD(!!s.notationJusquaD) }).catch(() => { /* sans D */ })
    return () => { vivant = false }
  }, [noteId])

  useEffect(() => {
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape' && !ancre) onClose() }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [onClose, ancre])

  const trade = file?.[index] ?? null
  const capture = note && trade ? captureDuTrade(note, trade.id) : null

  const ouvrirNotation = () => {
    const r = bouton.current?.getBoundingClientRect()
    if (r) setAncre({ top: r.top, bottom: r.bottom, left: r.left + r.width / 2 })
  }

  const enregistrer = async (grade: AnnotationGrade, phrase: string, cause: AnnotationCause | null) => {
    if (!trade) return
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    const suite = noteAvecJugement(fresh, trade.id, { grade, phrase, cause }, crypto.randomUUID(), Date.now())
    await storage.saveNote(suite)
    setNote(suite)
    setAncre(null)
    setIndex(i => i + 1)
    await onChange()
  }

  const prix = trade?.prix
  const ligne = [
    trade?.instrument,
    prix?.sens ? (prix.sens === 'achat' ? 'Long' : 'Short') : null,
    prix?.entree !== undefined ? `${t('captures.entree')} ${prix.entree}` : null,
    prix?.stop !== undefined ? `${t('captures.stop')} ${prix.stop}` : null,
    prix?.tp !== undefined ? `${t('captures.tp')} ${prix.tp}` : null,
    trade?.compte ? t(trade.compte === 'demo' ? 'captures.demo' : 'captures.reel') : null,
  ].filter(Boolean).join(' · ')

  return createPortal(
    <div className="fixed inset-0 z-[9990] bg-black/40 flex items-start justify-center pt-10 px-3" onMouseDown={() => { if (!ancre) onClose() }}>
      <div
        className="w-full max-w-md max-h-[calc(100vh-3.5rem)] overflow-y-auto bg-background border border-border rounded-xl shadow-lg p-4 space-y-3"
        onMouseDown={e => e.stopPropagation()}
        role="dialog"
        aria-label={t('noterTrades.titre')}
      >
        <div className="flex items-center gap-2">
          <Award size={15} className="text-primary flex-shrink-0" />
          <h2 className="text-sm font-semibold flex-1">{t('noterTrades.titre')}</h2>
          {file && trade && <span className="text-[11px] text-muted-foreground">{t('noterTrades.progression', { i: index + 1, n: file.length })}</span>}
          <button onClick={onClose} className="p-1 rounded text-muted-foreground hover:text-foreground" aria-label={t('commun.fermer')} title={t('commun.fermer')}>
            <X size={14} />
          </button>
        </div>

        {file && !trade && <p className="text-xs">{t('noterTrades.fini')}</p>}

        {trade && (
          <>
            {capture
              ? <img src={capture} alt="" className="w-full max-h-[50vh] object-contain rounded border border-border" />
              : <p className="text-[11px] text-muted-foreground">{t('noterTrades.sansCapture')}</p>}
            {ligne && <p className="text-xs">{ligne}</p>}
            <div className="flex gap-2">
              <button
                ref={bouton}
                onClick={ouvrirNotation}
                className="flex-1 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium"
              >
                {t('noterTrades.noter')}
              </button>
              <button
                onClick={() => { setAncre(null); setIndex(i => i + 1) }}
                className="px-3 py-1.5 rounded-md border border-border text-xs inline-flex items-center gap-1 hover:bg-muted"
              >
                {t('noterTrades.passer')} <ChevronRight size={12} />
              </button>
            </div>
          </>
        )}
      </div>
      {ancre && trade && (
        <div onMouseDown={e => e.stopPropagation()}>
          <NotationPopover
            key={trade.id}
            position={ancre}
            existing={note?.annotations?.find(a => a.tradeRef === trade.id)}
            outcome={trade.outcome}
            avecD={avecD}
            onSave={(g, p, c) => { void enregistrer(g, p, c) }}
            onClose={() => setAncre(null)}
          />
        </div>
      )}
    </div>,
    document.body
  )
}
