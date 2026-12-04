import React, { useEffect, useState } from 'react'
import { Layers } from 'lucide-react'
import RoutineReglages from './RoutineReglages'
import { t, type CleI18n } from '@/lib/i18n'
import {
  CLE_LISTE_UT, CLE_MODE_UT, LISTE_UT_DEFAUT, MODES_CAPTURES_UT, analyserListeUT, lireListeUT, lireModeUT, texteListeUT,
  type ModeCapturesUT,
} from '@/lib/captures-ut-modes'

// « Comment capturer mes UT » (04/12/2026, lib/captures-ut-modes.ts) : trois
// modes, C par défaut (choix de Brice), et la liste d'UT du mode C. Lu à
// l'ouverture des réglages, écrit au geste. Le bouton « Capturer mes UT » et
// la proposition au lancement d'un trade suivent ce réglage.

const LIBELLES: Record<ModeCapturesUT, { titre: CleI18n; aide: CleI18n }> = {
  C: { titre: 'reglages.utModeC', aide: 'reglages.utModeCDesc' },
  B: { titre: 'reglages.utModeB', aide: 'reglages.utModeBDesc' },
  A: { titre: 'reglages.utModeA', aide: 'reglages.utModeADesc' },
}

export default function CapturesUTReglages() {
  const [mode, setMode] = useState<ModeCapturesUT | null>(null)
  const [texte, setTexte] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let vivant = true
    chrome.storage.local.get([CLE_MODE_UT, CLE_LISTE_UT])
      .then(lu => {
        if (!vivant) return
        setMode(lireModeUT(lu[CLE_MODE_UT]))
        setTexte(texteListeUT(lireListeUT(lu[CLE_LISTE_UT])))
      })
      .catch(() => { if (vivant) { setMode('C'); setTexte(texteListeUT(LISTE_UT_DEFAUT)) } })
    return () => { vivant = false }
  }, [])

  if (!mode) return null

  const choisir = (m: ModeCapturesUT) => {
    setMode(m)
    chrome.storage.local.set({ [CLE_MODE_UT]: m }).catch(error => console.warn('[Réglages] Mode des UT non enregistré :', error))
  }

  const enregistrerListe = () => {
    const { liste, refusees } = analyserListeUT(texte)
    const finale = liste.length ? liste : [...LISTE_UT_DEFAUT]
    setTexte(texteListeUT(finale))
    setMessage(refusees.length ? t('reglages.utListeRefusees', { uts: refusees.join(', ') }) : t('reglages.utListeEnregistree'))
    chrome.storage.local.set({ [CLE_LISTE_UT]: finale }).catch(error => console.warn('[Réglages] Liste des UT non enregistrée :', error))
  }

  return (
    <div className="mb-6" id="reglage-captures-ut">
      <h3 className="text-md font-medium text-foreground mb-3 flex items-center">
        <Layers size={16} className="mr-2" />
        {t('reglages.utMode')}
      </h3>
      <div className="p-3 bg-muted/50 rounded-lg space-y-2" role="radiogroup" aria-label={t('reglages.utMode')}>
        <p className="text-sm text-muted-foreground">{t('reglages.utModeDesc')}</p>
        {MODES_CAPTURES_UT.map(m => (
          <label
            key={m}
            data-mode-ut={m}
            className={`flex items-start gap-2.5 rounded-md px-2.5 py-2 cursor-pointer border ${mode === m ? 'border-blue-500 bg-background' : 'border-transparent bg-background/60 hover:bg-background'}`}
          >
            <input type="radio" name="mode-captures-ut" value={m} checked={mode === m} onChange={() => choisir(m)} className="mt-0.5" />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">{t(LIBELLES[m].titre)}</span>
              <span className="block text-xs text-muted-foreground">{t(LIBELLES[m].aide)}</span>
            </span>
          </label>
        ))}
        {mode === 'C' && (
          <div className="pt-1" data-liste-ut>
            <label className="block text-xs font-medium text-foreground mb-1" htmlFor="liste-ut">{t('reglages.utListe')}</label>
            <div className="flex gap-2">
              <input
                id="liste-ut"
                type="text"
                value={texte}
                onChange={e => { setTexte(e.target.value); setMessage(null) }}
                onBlur={enregistrerListe}
                onKeyDown={e => { if (e.key === 'Enter') enregistrerListe() }}
                className="flex-1 min-w-0 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
                placeholder="D1, H4, H1, M15"
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{message ?? t('reglages.utListeAide')}</p>
          </div>
        )}
      </div>
      {/* « Ma routine top-down » (04/12/2026), juste sous le mode des UT. */}
      <div className="mt-6">
        <RoutineReglages />
      </div>
    </div>
  )
}
