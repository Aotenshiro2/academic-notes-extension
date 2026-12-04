import React, { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ListChecks, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { t } from '@/lib/i18n'
import { texteListeUT } from '@/lib/captures-ut-modes'
import {
  CLE_ROUTINE, ETAPES_MAX, deplacerEtape, etapeDepuisSaisie, lireRoutine, routineDefaut, type EtapeRoutine,
} from '@/lib/routine-topdown'

// « Ma routine top-down » (04/12/2026, lib/routine-topdown.ts), sous « Comment
// capturer mes UT » : les étapes de « Lancer ma routine », chacune un nom et
// ses UT. Lu à l'ouverture des réglages, écrit au geste.

interface Ligne { id: string; nom: string; uts: string }

const versLignes = (etapes: EtapeRoutine[]): Ligne[] => etapes.map(e => ({ id: e.id, nom: e.nom, uts: texteListeUT(e.uts) }))

export default function RoutineReglages() {
  const [lignes, setLignes] = useState<Ligne[] | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let vivant = true
    chrome.storage.local.get(CLE_ROUTINE)
      .then(lu => { if (vivant) setLignes(versLignes(lireRoutine(lu[CLE_ROUTINE]))) })
      .catch(() => { if (vivant) setLignes(versLignes(routineDefaut())) })
    return () => { vivant = false }
  }, [])

  if (!lignes) return null

  /** Enregistre les lignes : UT relues, étapes sans nom laissées de côté. */
  const enregistrer = (suivantes: Ligne[]) => {
    const refusees: string[] = []
    const etapes = suivantes
      .filter(l => l.nom.trim())
      .map(l => {
        const r = etapeDepuisSaisie(l.id, l.nom, l.uts)
        refusees.push(...r.refusees)
        return r.etape
      })
    const finales = lireRoutine(etapes)
    setLignes(versLignes(finales))
    setMessage(refusees.length ? t('reglages.utListeRefusees', { uts: refusees.join(', ') }) : null)
    chrome.storage.local.set({ [CLE_ROUTINE]: finales }).catch(error => console.warn('[Réglages] Routine non enregistrée :', error))
  }

  const modifier = (i: number, champ: 'nom' | 'uts', valeur: string) => {
    setLignes(lignes.map((l, j) => (j === i ? { ...l, [champ]: valeur } : l)))
  }

  const versEtapes = (ls: Ligne[]): EtapeRoutine[] => ls.map(l => ({ id: l.id, nom: l.nom, uts: [] }))

  const deplacer = (i: number, sens: -1 | 1) => {
    const ordre = deplacerEtape(versEtapes(lignes), i, sens).map(e => lignes.find(l => l.id === e.id)!)
    enregistrer(ordre)
  }

  return (
    <div className="mb-6" id="reglage-routine">
      <h3 className="text-md font-medium text-foreground mb-3 flex items-center">
        <ListChecks size={16} className="mr-2" />
        {t('reglages.routine')}
      </h3>
      <div className="p-3 bg-muted/50 rounded-lg space-y-2" data-reglage-routine>
        <p className="text-sm text-muted-foreground">{t('reglages.routineDesc')}</p>
        {lignes.map((l, i) => (
          <div key={l.id} className="flex items-center gap-1.5 rounded-md bg-background/60 px-2 py-1.5" data-etape-routine={l.id}>
            <span className="w-4 text-xs text-muted-foreground">{i + 1}</span>
            <input
              type="text"
              value={l.nom}
              onChange={e => modifier(i, 'nom', e.target.value)}
              onBlur={() => enregistrer(lignes)}
              aria-label={t('reglages.routineNom')}
              placeholder={t('reglages.routineNom')}
              className="w-28 min-w-0 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
            />
            <input
              type="text"
              value={l.uts}
              onChange={e => modifier(i, 'uts', e.target.value)}
              onBlur={() => enregistrer(lignes)}
              onKeyDown={e => { if (e.key === 'Enter') enregistrer(lignes) }}
              aria-label={t('reglages.routineUts')}
              placeholder={t('reglages.routineUts')}
              className="flex-1 min-w-0 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
            />
            <button type="button" onClick={() => deplacer(i, -1)} disabled={i === 0} title={t('reglages.routineMonter')} aria-label={t('reglages.routineMonter')} className="p-1 rounded hover:bg-muted disabled:opacity-30"><ArrowUp size={12} /></button>
            <button type="button" onClick={() => deplacer(i, 1)} disabled={i === lignes.length - 1} title={t('reglages.routineDescendre')} aria-label={t('reglages.routineDescendre')} className="p-1 rounded hover:bg-muted disabled:opacity-30"><ArrowDown size={12} /></button>
            <button type="button" onClick={() => enregistrer(lignes.filter((_, j) => j !== i))} disabled={lignes.length <= 1} title={t('reglages.routineSupprimer')} aria-label={t('reglages.routineSupprimer')} className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-30"><Trash2 size={12} /></button>
          </div>
        ))}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={lignes.length >= ETAPES_MAX}
            onClick={() => setLignes([...lignes, { id: `etape-${Date.now()}`, nom: t('reglages.routineNouvelle'), uts: '' }])}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-foreground hover:bg-background disabled:opacity-40"
            data-routine-ajouter
          >
            <Plus size={12} /> {t('reglages.routineAjouter')}
          </button>
          <button
            type="button"
            onClick={() => enregistrer(versLignes(routineDefaut()))}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-background"
          >
            <RotateCcw size={12} /> {t('reglages.routineDefaut')}
          </button>
        </div>
        {message && <p className="text-xs text-muted-foreground">{message}</p>}
      </div>
    </div>
  )
}
