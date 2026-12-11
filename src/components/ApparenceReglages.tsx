import React, { useEffect, useState } from 'react'
import { LayoutPanelLeft } from 'lucide-react'
import { t, type CleI18n } from '@/lib/i18n'
import { APPARENCES, CLE_APPARENCE, lireApparence, type Apparence } from '@/lib/apparence'

// 1.13.9 : « Apparence du Carnet » (lib/apparence.ts). Lu à l'ouverture des
// réglages, écrit au geste ; le service worker suit le changement et pose ce
// que fait l'icône (panneau, popup compact, superposé, fenêtre détachée).

const LIBELLES: Record<Apparence, { titre: CleI18n; aide: CleI18n }> = {
  panneau: { titre: 'reglages.apparencePanneau', aide: 'reglages.apparencePanneauDesc' },
  compact: { titre: 'reglages.apparenceCompact', aide: 'reglages.apparenceCompactDesc' },
  superpose: { titre: 'reglages.apparenceSuperpose', aide: 'reglages.apparenceSuperposeDesc' },
  fenetre: { titre: 'reglages.apparenceFenetre', aide: 'reglages.apparenceFenetreDesc' },
}

export default function ApparenceReglages() {
  const [apparence, setApparence] = useState<Apparence | null>(null)

  useEffect(() => {
    let vivant = true
    chrome.storage.local.get(CLE_APPARENCE)
      .then(lu => { if (vivant) setApparence(lireApparence(lu[CLE_APPARENCE])) })
      .catch(() => { if (vivant) setApparence('panneau') })
    // 1.13.9, retouche : le menu de l'en-tête écrit la même clé ; le réglage suit
    const suivre = (changes: Record<string, chrome.storage.StorageChange>, zone: string) => {
      if (vivant && zone === 'local' && CLE_APPARENCE in changes) setApparence(lireApparence(changes[CLE_APPARENCE].newValue))
    }
    chrome.storage.onChanged.addListener(suivre)
    return () => { vivant = false; chrome.storage.onChanged.removeListener(suivre) }
  }, [])

  if (!apparence) return null

  const choisir = (a: Apparence) => {
    setApparence(a)
    chrome.storage.local.set({ [CLE_APPARENCE]: a }).catch(error => console.warn('[Réglages] Apparence non enregistrée :', error))
  }

  return (
    <div className="mb-6" id="reglage-apparence">
      <h3 className="text-md font-medium text-foreground mb-3 flex items-center">
        <LayoutPanelLeft size={16} className="mr-2" />
        {t('reglages.apparence')}
      </h3>
      <div className="p-3 bg-muted/50 rounded-lg space-y-2" role="radiogroup" aria-label={t('reglages.apparence')}>
        <p className="text-sm text-muted-foreground">{t('reglages.apparenceDesc')}</p>
        {APPARENCES.map(a => (
          <label
            key={a}
            data-apparence={a}
            className={`flex items-start gap-2.5 rounded-md px-2.5 py-2 cursor-pointer border ${apparence === a ? 'border-blue-500 bg-background' : 'border-transparent bg-background/60 hover:bg-background'}`}
          >
            <input
              type="radio"
              name="apparence-carnet"
              value={a}
              checked={apparence === a}
              onChange={() => choisir(a)}
              className="mt-0.5"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">{t(LIBELLES[a].titre)}</span>
              <span className="block text-xs text-muted-foreground">{t(LIBELLES[a].aide)}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
