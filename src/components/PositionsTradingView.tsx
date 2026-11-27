// Coupe-circuit, étape 1 « Lire » : affiche la position ouverte dans TradingView.
// Actif, sens, taille, résultat latent. Rien d'autre : pas de règle, pas d'ordre.
import { useEffect, useRef, useState } from 'react'
import { t } from '@/lib/i18n'
import type { LecturePositions } from '@/lib/coupe-circuit/tradingview-positions'

// Le message affiché pour chaque raison d'échec de lecture.
const MESSAGES = {
  onglet: 'positionsTV.onglet',
  panneau: 'positionsTV.panneau',
  format: 'positionsTV.format',
} as const

export default function PositionsTradingView() {
  const [visible, setVisible] = useState(false)
  const [lecture, setLecture] = useState<LecturePositions | null>(null)
  const [enCours, setEnCours] = useState(false)

  // Le bloc n'apparaît que si un onglet TradingView est ouvert.
  useEffect(() => {
    const verifier = () =>
      chrome.tabs.query({ url: '*://*.tradingview.com/*' }).then((o) => setVisible(o.length > 0)).catch(() => {})
    verifier()
    chrome.tabs.onUpdated.addListener(verifier)
    chrome.tabs.onRemoved.addListener(verifier)
    return () => {
      chrome.tabs.onUpdated.removeListener(verifier)
      chrome.tabs.onRemoved.removeListener(verifier)
    }
  }, [])

  // Après le premier clic, le panneau relit toutes les 2 s tant qu'il est ouvert.
  const [suivi, setSuivi] = useState(false)
  const lectureEnVol = useRef(false)

  const lire = async (discret = false) => {
    if (lectureEnVol.current) return // une lecture à la fois
    lectureEnVol.current = true
    if (!discret) setEnCours(true)
    try {
      const r = (await chrome.runtime.sendMessage({ type: 'LIRE_POSITIONS_TV' })) as LecturePositions | { error: string }
      setLecture('ok' in r ? r : { ok: false, raison: 'format' })
    } catch {
      setLecture({ ok: false, raison: 'format' })
    } finally {
      lectureEnVol.current = false
      if (!discret) setEnCours(false)
    }
  }

  useEffect(() => {
    if (!suivi || !visible) return
    const minuterie = setInterval(() => void lire(true), 2000)
    return () => clearInterval(minuterie)
  }, [suivi, visible])

  // Verrou « fermé par défaut » : si le Carnet ne voit plus les positions après
  // les avoir vues, il pose un voile sur TradingView. Il le retire dès que la
  // lecture revient. Jamais de voile avant une première lecture réussie.
  const aDejaLu = useRef(false)
  const voilePose = useRef(false)
  const voile = (poser: boolean) => {
    if (voilePose.current === poser) return
    voilePose.current = poser
    chrome.runtime
      .sendMessage({
        type: 'VOILE_POSITIONS_TV',
        payload: {
          poser,
          titre: t('positionsTV.voileTitre'),
          texte: t('positionsTV.voileTexte'),
          bouton: t('positionsTV.voileBouton'),
        },
      })
      .catch(() => {})
  }

  useEffect(() => {
    if (!lecture) return
    if (lecture.ok) {
      aDejaLu.current = true
      voile(false)
    } else if (lecture.ok === false && aDejaLu.current && lecture.raison !== 'onglet') {
      voile(true)
    }
  }, [lecture])

  // Panneau du Carnet fermé : plus de lecture, donc on ne laisse pas un voile orphelin.
  useEffect(() => () => voile(false), [])

  if (!visible) return null

  const montant = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <section className="mx-4 mt-3 rounded-lg border border-border bg-card p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">{t('positionsTV.titre')}</h2>
        <button
          type="button"
          onClick={() => {
            setSuivi(true)
            void lire()
          }}
          disabled={enCours}
          className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent disabled:opacity-60"
        >
          {enCours ? t('positionsTV.lecture') : t('positionsTV.lire')}
        </button>
      </div>

      {lecture && lecture.ok === false && (
        <p className="mt-2 text-muted-foreground">{t(MESSAGES[lecture.raison])}</p>
      )}

      {lecture?.ok && lecture.positions.length === 0 && (
        <p className="mt-2 text-muted-foreground">{t('positionsTV.aucune')}</p>
      )}

      {lecture?.ok && lecture.positions.length > 0 && (
        <ul className="mt-2 grid gap-1.5">
          {lecture.positions.map((p, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 tabular-nums">
              <span className="font-medium">
                {p.symbole} <span className="text-muted-foreground">{p.sens}</span>
              </span>
              <span className="text-muted-foreground">
                {t('positionsTV.taille')} {p.taille}
              </span>
              <span
                className={
                  p.resultat == null ? 'text-muted-foreground' : p.resultat >= 0 ? 'text-green-600' : 'text-red-600'
                }
              >
                {t('positionsTV.resultat')} {p.resultat == null ? '?' : `${montant(p.resultat)} ${p.devise}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
