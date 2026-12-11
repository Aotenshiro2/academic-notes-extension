import React, { useEffect, useRef, useState } from 'react'
import { MoreHorizontal, Plus, Sparkles, Loader2, X, Edit3, Tag } from 'lucide-react'
import { t } from '@/lib/i18n'

// Le menu de la note (Brice, 11/12/2026) : les tags quittent le haut de la
// note, où ils prenaient la place de la fiche de cours, et vivent ici avec
// les gestes rares (renommer). Ils restent cherchables dans l'Historique.

interface Props {
  tags: string[]
  onRetirerTag: (tag: string) => void
  onAjouterTag: (rect: DOMRect) => void
  onTagsAuto: () => void
  tagsAutoEnCours: boolean
  onRenommer: () => void
}

export default function MenuNote({ tags, onRetirerTag, onAjouterTag, onTagsAuto, tagsAutoEnCours, onRenommer }: Props) {
  const [ouvert, setOuvert] = useState(false)
  const zone = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!ouvert) return
    const dehors = (e: MouseEvent) => { if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(false) }
    const echap = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOuvert(false); bouton.current?.focus() } }
    document.addEventListener('mousedown', dehors)
    document.addEventListener('keydown', echap)
    return () => { document.removeEventListener('mousedown', dehors); document.removeEventListener('keydown', echap) }
  }, [ouvert])

  const ligne = 'w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-left rounded hover:bg-muted transition-colors disabled:opacity-60'

  return (
    <div ref={zone} className="relative flex-shrink-0">
      <button
        ref={bouton}
        onClick={() => setOuvert(o => !o)}
        className={`flex items-center gap-0.5 p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors ${ouvert ? 'bg-muted text-foreground' : ''}`}
        title={t('note.menu')}
        aria-label={t('note.menu')}
        aria-haspopup="menu"
        aria-expanded={ouvert}
      >
        <MoreHorizontal size={15} />
        {tags.length > 0 && <span className="text-[10px] tabular-nums">{tags.length}</span>}
      </button>
      {ouvert && (
        <div role="menu" className="absolute right-0 top-full mt-1 z-50 w-64 rounded-lg border border-border bg-popover text-popover-foreground shadow-lg p-1.5">
          <div className="flex items-center gap-1.5 px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-muted-foreground">
            <Tag size={11} />
            <span>{t('note.menuTags')}</span>
          </div>
          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1 px-2 pb-1.5">
              {tags.map(tag => (
                <span key={tag} className="flex items-center gap-1 px-2 py-0.5 text-xs bg-muted text-muted-foreground rounded-full">
                  #{tag}
                  <button
                    onClick={() => onRetirerTag(tag)}
                    className="hover:text-red-500 leading-none"
                    title={t('note.retirerTag')}
                    aria-label={t('note.retirerTagNomme', { tag })}
                  >
                    <X size={9} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="px-2.5 pb-1.5 text-[11px] text-muted-foreground/80">{t('note.menuSansTag')}</p>
          )}
          <button
            role="menuitem"
            className={ligne}
            onClick={() => { const r = bouton.current?.getBoundingClientRect(); setOuvert(false); if (r) onAjouterTag(r) }}
          >
            <Plus size={13} />
            <span>{t('note.ajouterTag')}</span>
          </button>
          <button role="menuitem" className={ligne} onClick={() => onTagsAuto()} disabled={tagsAutoEnCours}>
            {tagsAutoEnCours ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            <span>{tags.length > 0 ? t('note.tagsAutoComplete') : t('note.tagsAutoPropose')}</span>
          </button>
          <div className="my-1 border-t border-border/60" />
          <button role="menuitem" className={ligne} onClick={() => { setOuvert(false); onRenommer() }}>
            <Edit3 size={13} />
            <span>{t('historique.modifierTitre')}</span>
          </button>
        </div>
      )}
    </div>
  )
}
