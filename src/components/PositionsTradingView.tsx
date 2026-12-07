// Coupe-circuit, étape 1 « Lire » : affiche la position ouverte dans TradingView.
// Actif, sens, taille, résultat latent. Rien d'autre : pas de règle, pas d'ordre.
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react'
import { t } from '@/lib/i18n'
import storage from '@/lib/storage'
import { toast } from '@/lib/toast'
import type { NoteSummary, NoteWarmup, TradeSegment } from '@/types/academic'
import type { LecturePositions, PositionLue } from '@/lib/coupe-circuit/tradingview-positions'
import {
  compterJour, debutDuJour, limitesAtteintes, limitesEnVigueur, notesDuJour, partDeLaPerteMax,
  type LimiteAtteinte,
} from '@/lib/coupe-circuit/compteur-jour'
import { MONTANT_CACHE, basculerMontantsCaches, useMontantsCaches } from '@/lib/montants-caches'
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
  /** Les résumés des notes, tels que le panneau les tient : quand ils changent
   *  (fiche ouverte, warmup rempli), le compteur du jour se recalcule. */
  resumes?: NoteSummary[]
}

const AUCUN_RESUME: NoteSummary[] = []

export default function PositionsTradingView({ noteId = null, onNoteChange, onPositionFermee, onNoteDuJour, resumes = AUCUN_RESUME }: PositionsTradingViewProps) {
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
  // Une fois lancé par ce clic, le suivi reprend seul à chaque ouverture du
  // panneau (07/12/2026 : après un rechargement, Brice a ouvert deux positions
  // que le Carnet n'a pas vues, faute d'avoir recliqué).
  const CLE_SUIVI = 'carnet.positionsTV.suivi'
  const [suivi, setSuivi] = useState(() => {
    try {
      return localStorage.getItem(CLE_SUIVI) === '1'
    } catch {
      return false
    }
  })
  const lancerSuivi = () => {
    try {
      localStorage.setItem(CLE_SUIVI, '1')
    } catch {
      // stockage indisponible : le suivi vaut pour cette session
    }
    setSuivi(true)
  }
  const lectureEnVol = useRef(false)

  // La carte tient sur une ligne par défaut, pour laisser la place à la note et
  // à l'accueil. Réduite, elle continue de lire. Le choix est retenu.
  const CLE_REDUIT = 'carnet.positionsTV.reduit'
  const [reduit, setReduit] = useState(() => {
    try {
      return localStorage.getItem(CLE_REDUIT) !== '0'
    } catch {
      return true
    }
  })
  const basculerReduit = () => {
    setReduit((avant) => {
      try {
        localStorage.setItem(CLE_REDUIT, avant ? '0' : '1')
      } catch {
        // stockage indisponible : le choix vaut pour cette session
      }
      return !avant
    })
  }

  // Étape 3 « Compter » : les trades et le résultat du jour, toutes notes
  // confondues, face aux limites posées au warmup. Le Carnet prévient, il ne
  // bloque rien. Les fiches et les warmups sont relus quand les notes changent ;
  // le latent vient de la dernière lecture réussie des positions.
  const caches = useMontantsCaches()
  const fichesDejaOuvertes = useRef(new Map<string, string>())
  const [journee, setJournee] = useState<{ trades: TradeSegment[]; warmups: NoteWarmup[] }>({ trades: [], warmups: [] })
  useEffect(() => {
    let vivant = true
    storage
      .getNotesByIds(notesDuJour(resumes, Date.now()))
      .then((notes) => {
        if (!vivant) return
        setJournee({
          trades: notes.flatMap((n) => n.trades ?? []),
          warmups: notes.flatMap((n) => n.warmups ?? []),
        })
        // Les fiches déjà ouvertes pour une position : à la reprise du suivi,
        // la position retrouve SA note au lieu d'une seconde fiche ailleurs.
        const ouvertes = new Map<string, string>()
        for (const n of notes) {
          for (const tr of n.trades ?? []) {
            if (!tr.closedAt && tr.positionLue && !tr.positionLue.fermeeA) ouvertes.set(tr.positionLue.cle, n.id)
          }
        }
        fichesDejaOuvertes.current = ouvertes
      })
      .catch(() => {})
    return () => {
      vivant = false
    }
  }, [resumes])
  const positionsLues = useRef<PositionLue[] | null>(null)
  if (lecture?.ok) positionsLues.current = lecture.positions
  const compteur = compterJour(journee.trades, positionsLues.current, Date.now())
  const limites = limitesEnVigueur(journee.warmups, Date.now())
  const atteintes = limitesAtteintes(compteur, limites)
  const texteLimite = (l: LimiteAtteinte) =>
    l.genre === 'perte'
      ? t('compteur.atteintePerte')
      : l.genre === 'trades'
        ? t('compteur.atteinteTrades', { n: l.valeur, max: l.limite })
        : t('compteur.atteinteAffilee', { n: l.valeur })

  // Une limite vient de sauter : un message, une seule fois par jour et par
  // limite (le latent peut repasser dix fois le seuil). Le bandeau, lui, reste.
  const prevenues = useRef(new Set<string>())
  const genresAtteints = atteintes.map((l) => l.genre).join(',')
  useEffect(() => {
    for (const l of atteintes) {
      const cle = `${debutDuJour(Date.now())}-${l.genre}`
      if (prevenues.current.has(cle)) continue
      prevenues.current.add(cle)
      toast.info(texteLimite(l))
    }
    // `atteintes` est recalculé à chaque rendu : on ne réagit qu'au changement de la liste.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genresAtteints])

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
          const note = fichesDejaOuvertes.current.get(cle) ?? noteId ?? (await noteDeLaSeance())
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

  // Le compteur du jour : montré dès qu'il y a un trade ou une limite.
  const afficherCompteur = compteur.trades > 0 || !!limites
  const limiteAtteinte = (genre: LimiteAtteinte['genre']) => atteintes.some((l) => l.genre === genre)
  const part = partDeLaPerteMax(compteur, limites)
  // Montants cachés : la perte se lit en pourcentage de la limite, jamais en
  // montant, et la couleur ne trahit pas le signe.
  const resultatDuJour = caches
    ? part != null
      ? t('compteur.partPerte', { p: part })
      : MONTANT_CACHE
    : `${montant(compteur.resultat)}${compteur.devise ? ` ${compteur.devise}` : ''}`
  const couleurResultat = limiteAtteinte('perte')
    ? 'text-red-600'
    : caches
      ? 'text-muted-foreground'
      : compteur.resultat >= 0
        ? 'text-green-600'
        : 'text-red-600'

  // Réduite : une ligne, avec l'essentiel de la lecture en cours.
  if (suivi && reduit) {
    const resume = !lecture
      ? t('positionsTV.lecture')
      : lecture.ok === false
        ? t(MESSAGES[lecture.raison])
        : lecture.positions.length === 0
          ? t('positionsTV.aucune')
          : lecture.positions.map((p) => `${p.symbole} ${p.sens}`).join(' · ')
    return (
      <section
        className={`mx-4 mt-3 rounded-lg border bg-card px-3 py-1.5 text-xs ${
          atteintes.length ? 'border-red-500/60' : 'border-border'
        }`}
      >
        <button
          type="button"
          onClick={basculerReduit}
          aria-expanded={false}
          title={t('positionsTV.deplier')}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <span className="min-w-0 truncate text-muted-foreground">{resume}</span>
          <span className="flex shrink-0 items-center gap-2 tabular-nums">
            {afficherCompteur && (
              <>
                <span className={limiteAtteinte('trades') ? 'text-red-600' : 'text-muted-foreground'}>
                  {compteur.trades}
                  {limites?.tradesMax != null ? `/${limites.tradesMax}` : ''}
                </span>
                <span className={couleurResultat}>{resultatDuJour}</span>
              </>
            )}
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </span>
        </button>
      </section>
    )
  }

  return (
    <section
      className={`mx-4 mt-3 rounded-lg border bg-card p-3 text-sm ${atteintes.length ? 'border-red-500/60' : 'border-border'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">{t('positionsTV.titre')}</h2>
        <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={basculerMontantsCaches}
          aria-pressed={caches}
          title={caches ? t('compteur.montrer') : t('compteur.cacher')}
          aria-label={caches ? t('compteur.montrer') : t('compteur.cacher')}
          className="rounded-md p-1 text-muted-foreground hover:bg-accent"
        >
          {caches ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
        {suivi && (
          <button
            type="button"
            onClick={basculerReduit}
            aria-expanded={true}
            title={t('positionsTV.reduire')}
            aria-label={t('positionsTV.reduire')}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent"
          >
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            lancerSuivi()
            void lire()
          }}
          disabled={enCours}
          className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent disabled:opacity-60"
        >
          {enCours ? t('positionsTV.lecture') : t('positionsTV.lire')}
        </button>
        </div>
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
                  p.resultat == null || caches ? 'text-muted-foreground' : p.resultat >= 0 ? 'text-green-600' : 'text-red-600'
                }
              >
                {t('positionsTV.resultat')}{' '}
                {p.resultat == null ? '?' : caches ? MONTANT_CACHE : `${montant(p.resultat)} ${p.devise}`}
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

      {afficherCompteur && (
        <div className="mt-2 border-t border-border pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 tabular-nums">
            <span className="font-medium">{t('compteur.titre')}</span>
            <span className={limiteAtteinte('trades') ? 'text-red-600' : 'text-muted-foreground'}>
              {t('compteur.trades')} {compteur.trades}
              {limites?.tradesMax != null ? ` / ${limites.tradesMax}` : ''}
            </span>
            <span className={couleurResultat}>
              {t('compteur.resultat')} {resultatDuJour}
              {!caches && limites?.perteMax != null ? ` / -${montant(limites.perteMax)}` : ''}
            </span>
          </div>
          {limites?.pertesDaffileeMax != null && (
            <p className={`mt-1 text-xs tabular-nums ${limiteAtteinte('affilee') ? 'text-red-600' : 'text-muted-foreground'}`}>
              {t('compteur.affilee')} {compteur.pertesDaffilee} / {limites.pertesDaffileeMax}
            </p>
          )}
          {!limites && <p className="mt-1 text-xs text-muted-foreground">{t('compteur.sansLimite')}</p>}
          {compteur.closSansResultat > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">{t('compteur.incomplet', { n: compteur.closSansResultat })}</p>
          )}
          {compteur.devisesMelangees && <p className="mt-1 text-xs text-muted-foreground">{t('compteur.devises')}</p>}
          {atteintes.map((l) => (
            <p
              key={l.genre}
              role="alert"
              className="mt-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-2 py-1 text-xs font-medium text-red-600"
            >
              {texteLimite(l)}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}
