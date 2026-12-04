// Coupe-circuit, étape 1 « Lire » : affiche la position ouverte dans TradingView.
// Actif, sens, taille, résultat latent. Rien d'autre : pas de règle, pas d'ordre.
import { useEffect, useRef, useState } from 'react'
import { t } from '@/lib/i18n'
import storage from '@/lib/storage'
import type { LecturePositions } from '@/lib/coupe-circuit/tradingview-positions'
import { clePosition, creerSuiviPositions } from '@/lib/coupe-circuit/suivi-positions'
import { actionNiveau, actionTaille, creerAntiRafale, type ActionPosition } from '@/lib/coupe-circuit/actions-position'
import { capturerActionPosition } from '@/lib/capture-graphique-trade'

/** Chrome refuse plus de 2 captures d'onglet par seconde. */
const ECART_CAPTURES_MS = 600
const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms))

// Le message affiché pour chaque raison d'échec de lecture.
const MESSAGES = {
  onglet: 'positionsTV.onglet',
  panneau: 'positionsTV.panneau',
  format: 'positionsTV.format',
} as const

interface PositionsTradingViewProps {
  /** La note ouverte dans le panneau : c'est là que la fiche du trade s'ouvre. */
  noteId?: string | null
  /** La note a changé (fiche ouverte) : la vue se recharge. */
  onNoteChange?: () => void
  /** La position s'est fermée et sa fiche est close : la note propose le cooldown. */
  onPositionFermee?: (tradeId: string) => void
  /** Aucune note ouverte : le Carnet a pris (ou créé) la note « Séance du
   *  jj/mm » d'aujourd'hui pour y ouvrir la fiche ; le panneau l'ouvre. */
  onNoteDuJour?: (noteId: string) => void
}

export default function PositionsTradingView({ noteId = null, onNoteChange, onPositionFermee, onNoteDuJour }: PositionsTradingViewProps) {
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

  // Étape 2 « Noter » : une position apparaît, sa fiche s'ouvre dans la note ;
  // elle disparaît, la fiche se clôt et le cooldown est proposé.
  // `fiches` retient, pour chaque position suivie (actif + sens), la note qui
  // porte sa fiche : une fiche supprimée à la main n'est pas recréée tant que
  // la position reste la même, et la fermeture retrouve la bonne note.
  const suiviPositions = useRef(creerSuiviPositions())
  const fiches = useRef(new Map<string, string>())
  const [ficheOuverte, setFicheOuverte] = useState(false)
  // Les rappels du parent, lus au moment de l'appel (ils changent à chaque rendu).
  const rappels = useRef({ onNoteChange, onPositionFermee, onNoteDuJour })
  rappels.current = { onNoteChange, onPositionFermee, onNoteDuJour }

  // Les écritures dans la note passent une par une : deux positions lues en
  // même temps ne doivent pas s'écraser l'une l'autre. Comme elles passent
  // dans l'ordre, chaque écriture lit `fiches` au moment où elle s'exécute.
  const file = useRef<Promise<unknown>>(Promise.resolve())
  const enFile = (ecriture: () => Promise<void>) => {
    file.current = file.current.then(ecriture).catch(() => {})
  }

  // Une capture du graphique à chaque action sur la position (04/12/2026),
  // dans leur propre file : une à la fois, 600 ms d'écart, sans retarder les
  // écritures de la fiche. Le réglage est lu par capturerActionPosition.
  const fileCaptures = useRef<Promise<unknown>>(Promise.resolve())
  const capturerAction = (note: string, tradeId: string | null, action: ActionPosition) => {
    if (!tradeId) return
    const quand = Date.now()
    fileCaptures.current = fileCaptures.current
      .then(async () => {
        const r = await capturerActionPosition(note, tradeId, action, quand)
        if (r?.faites) rappels.current.onNoteChange?.()
        await pause(ECART_CAPTURES_MS)
      })
      .catch(() => {})
  }

  // Stop et TP : une rafale (stop glissé sur le graphique) ne donne qu'une
  // capture, une fois la valeur stable.
  const antiRafale = useRef(creerAntiRafale())

  // Aucune note ouverte : la fiche va dans la note « Séance du jj/mm » du jour,
  // reprise si elle existe, créée sinon.
  const noteDuJour = useRef<string | null>(null)
  const noteDeLaSeance = async (): Promise<string> => {
    if (noteDuJour.current && (await storage.getNote(noteDuJour.current))) return noteDuJour.current
    const id = await storage.noteDeSeanceDuJour()
    noteDuJour.current = id
    rappels.current.onNoteDuJour?.(id)
    return id
  }

  useEffect(() => {
    if (!lecture || !lecture.ok) return
    const instant = Date.now()
    const { fermees, tailles, niveaux } = suiviPositions.current.observer(lecture)
    for (const c of niveaux) antiRafale.current.signaler(c, instant)

    // Clôture partielle ou renfort : la fiche suit, le graphique est capturé.
    for (const { avant, maintenant } of tailles) {
      const cle = clePosition(maintenant)
      enFile(async () => {
        const noteDeLaFiche = fiches.current.get(cle)
        if (!noteDeLaFiche) return
        const tradeId = await storage.noterTaillePosition(noteDeLaFiche, avant, maintenant)
        if (tradeId) rappels.current.onNoteChange?.()
        capturerAction(
          noteDeLaFiche,
          tradeId ?? (await storage.tradeDeLaPosition(noteDeLaFiche, maintenant)),
          actionTaille(avant, maintenant),
        )
      })
    }

    // Stop ou TP stables depuis 1,5 s : une capture chacun.
    for (const c of antiRafale.current.mures(instant)) {
      enFile(async () => {
        const noteDeLaFiche = fiches.current.get(c.cle)
        if (!noteDeLaFiche) return
        capturerAction(noteDeLaFiche, await storage.tradeDeLaPosition(noteDeLaFiche, c.position), actionNiveau(c))
      })
    }

    for (const p of fermees) {
      const cle = clePosition(p)
      const restes = antiRafale.current.vider(cle) // un stop bougé juste avant la clôture
      enFile(async () => {
        const noteDeLaFiche = fiches.current.get(cle)
        fiches.current.delete(cle) // elle peut se rouvrir plus tard
        if (!noteDeLaFiche) return
        if (restes.length) {
          const ouverte = await storage.tradeDeLaPosition(noteDeLaFiche, p)
          for (const c of restes) capturerAction(noteDeLaFiche, ouverte, actionNiveau(c))
        }
        const tradeId = await storage.noterPositionFermee(noteDeLaFiche, p)
        if (!tradeId) return
        rappels.current.onNoteChange?.()
        capturerAction(noteDeLaFiche, tradeId, { genre: 'cloture', resultat: p.resultat, devise: p.devise })
        // Le cooldown ne s'ouvre que si la note de la fiche est encore à l'écran.
        if (noteDeLaFiche === noteId) rappels.current.onPositionFermee?.(tradeId)
      })
    }
    if (lecture.positions.length === 0) setFicheOuverte(false)

    // Une fiche par position ouverte : deux positions, deux fiches. Sans note
    // ouverte, la note de la séance du jour.
    for (const position of lecture.positions) {
      const cle = clePosition(position)
      if (fiches.current.has(cle)) continue
      fiches.current.set(cle, '') // réservée : la note est choisie dans la file
      enFile(async () => {
        try {
          const note = noteId ?? (await noteDeLaSeance())
          fiches.current.set(cle, note)
          const r = await storage.noterPositionOuverte(note, position)
          if (!r) return
          setFicheOuverte(true)
          if (r.cree) {
            rappels.current.onNoteChange?.()
            capturerAction(note, r.tradeId, { genre: 'ouverture' })
          }
        } catch {
          fiches.current.delete(cle) // on réessaiera à la prochaine lecture
        }
      })
    }
  }, [lecture, noteId])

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

      {lecture?.ok && lecture.positions.length > 0 && !noteId && (
        <p className="mt-2 text-xs text-amber-600">{t('positionsTV.ouvreNote')}</p>
      )}
      {lecture?.ok && lecture.positions.length > 0 && noteId && ficheOuverte && (
        <p className="mt-2 text-xs text-muted-foreground">{t('positionsTV.ficheOuverte')}</p>
      )}
    </section>
  )
}
