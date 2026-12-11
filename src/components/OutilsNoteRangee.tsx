import { toast } from '../lib/toast'
import React, { useEffect, useRef, useState } from 'react'
import { Loader2, Sunrise, Sparkles, Lock, X, ChevronDown, FileText, ImageIcon, Bot } from 'lucide-react'
import DolBar from '@/components/DolBar'
import CarteTradesCaptures from '@/components/CarteTradesCaptures'
import { lireCapturesDeLaNote } from '@/lib/lecture-captures-note'
import storage from '@/lib/storage'
import { etudierNote } from '@/lib/capture-ia'
import { direQuotaEtude } from '@/lib/max-api'
import { blocEtude, choixApprofondir, contenuAEtudier, indexMenuApresTouche, noteAvecDol, noteAvecWarmup, noteEnrichieParEtude, type ChoixApprofondir } from '@/lib/outils-note'
import { rappelWarmupAMontrer, ajouterNoteVue } from '@/lib/point-attention'
import { t, type CleI18n } from '@/lib/i18n'
import type { DolLevel } from '@/types/academic'

// La rangée d'outils de la note : « Poser un DOL », « Lancer un warmup »,
// « Approfondir ». Un seul composant pour le panneau latéral ET le plein écran
// (1.8.15) : Brice, le 06/11, ne trouvait aucun de ces boutons en plein écran,
// parce que la rangée vivait dans sidepanel/App.tsx. Un ajout ici vaut pour les
// deux vues.
//
// Tout part d'un clic, rien ne tourne en fond. Chaque geste relit la note
// fraîche avant d'écrire, pour ne rien écraser de ce qu'une autre vue vient
// d'enregistrer.

interface OutilsNoteRangeeProps {
  noteId: string
  /** Le compte a droit à l'étude. Sert SEULEMENT à l'affichage (aura ou cadenas) :
   *  le serveur re-vérifie le droit et le budget à chaque appel. */
  etudeOuverte: boolean
  /** Modèle d'étude préféré (Paramètres), transmis tel quel au serveur. */
  modeleEtude?: string | null
  /** Après chaque écriture : relire les notes et rafraîchir la vue de la note. */
  onChange: () => void | Promise<void>
  /** Étude refusée parce que réservée au forfait, ou parce que personne n'est
   *  connecté (1.8.17) : la vue ouvre l'écran mentorat, qui montre l'offre ou
   *  « Me connecter ». Le message part en toast dans tous les cas. */
  onEtudeReservee?: () => void
  /** Monte quand la note change (bloc ajouté, trade rangé) : la carte des
   *  trades lus sur les captures se relit alors (1.13.1). */
  version?: number
  /** Ouvre le panneau « Analyser » de l'en-tête (le même), proposé dans le
   *  menu d'« Approfondir » (11/12/2026). Absent : le choix n'apparaît pas. */
  onAnalyze?: () => void
  className?: string
}

const BOUTON = 'inline-flex items-center gap-1.5 px-2.5 py-1 [@media(max-width:400px)]:px-1.5 [@media(max-width:400px)]:gap-1 rounded-md text-[11px] font-medium transition-colors'

export default function OutilsNoteRangee({ noteId, etudeOuverte, modeleEtude, onChange, onEtudeReservee, version, onAnalyze, className }: OutilsNoteRangeeProps) {
  const [etudeEnCours, setEtudeEnCours] = useState(false)

  // La lecture des captures (1.13.1) : lancée par « Approfondir », à côté de
  // l'étude du texte, sans la faire attendre. Plus de bouton à part (Brice,
  // 01/12 : « le plus simple possible d'usage »). Ce qu'elle trouve arrive sur
  // la carte de la note (CarteTradesCaptures).
  const [lectureCaptures, setLectureCaptures] = useState<{ fait: number; total: number } | null>(null)
  const lectureEnCours = useRef(false)
  const [relu, setRelu] = useState(0)
  const apresChangement = async () => { await onChange(); setRelu(Date.now()) }

  const lireCaptures = async (signalerVide = false) => {
    if (lectureEnCours.current) return
    lectureEnCours.current = true
    try {
      const bilan = await lireCapturesDeLaNote(noteId, (fait, total) => setLectureCaptures({ fait, total }))
      // Choix « Lire les captures » seul : un clic sans effet visible ferait
      // croire à une panne, on dit qu'il n'y avait rien à lire.
      if (signalerVide && bilan && bilan.total === 0) toast.info(t('note.choixCapturesRien'))
      if (bilan?.arret === 'quota') toast.info(t('captures.arretQuota'))
      // 1.13.5 : le lot ne se tait plus. Les captures non lues le disent, et
      // seront relues à la prochaine étude (sauf trop lourde ou refusée).
      const enEchec = bilan ? Object.values(bilan.echecs).reduce((a, b) => a + (b ?? 0), 0) : 0
      if (bilan && bilan.arret === 'connexion') toast.info(t('captures.arretConnexion', { lues: bilan.lues, total: bilan.total }))
      else if (bilan && bilan.arret === 'exception') toast.error(t('captures.arretException', { lues: bilan.lues, total: bilan.total }))
      else if (bilan && enEchec > 0) {
        const raisons = (Object.keys(bilan.echecs) as Array<keyof typeof bilan.echecs>)
          .map(r => t(`captures.raison.${r}` as CleI18n, { n: bilan.echecs[r] ?? 0 })).join(', ')
        toast.info(t('captures.bilanEchecs', { lues: bilan.lues, total: bilan.total, raisons }))
      }
      if (bilan && (bilan.lues > 0 || bilan.arret === 'exception')) await apresChangement()
    } catch (e) {
      console.error('[captures]', e)
    } finally {
      lectureEnCours.current = false
      setLectureCaptures(null)
    }
  }

  // « Poser un DOL » : ajoute le niveau à la note ouverte
  const poserDol = async (dol: Omit<DolLevel, 'id' | 'createdAt' | 'status'>) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    await storage.saveNote(noteAvecDol(fresh, dol, crypto.randomUUID(), Date.now()))
    await onChange()
  }

  // Le rappel du warmup (1.9.2) : une ligne discrète à l'ouverture d'une
  // nouvelle note. Elle part quand on la ferme ou qu'on lance le warmup, et ne
  // revient pas dans la même note (lib/point-attention). Lu à l'ouverture de
  // la note, jamais en fond.
  const [rappel, setRappel] = useState(false)
  useEffect(() => {
    let vivant = true
    setRappel(false)
    storage.getNote(noteId).then(note => {
      if (vivant) setRappel(rappelWarmupAMontrer(note, Date.now(), lireNotesVues()))
    }).catch(() => { /* pas de rappel */ })
    return () => { vivant = false }
  }, [noteId])
  const ecarterRappel = () => {
    setRappel(false)
    ecrireNotesVues(ajouterNoteVue(lireNotesVues(), noteId))
  }

  // « Lancer un warmup » : il s'ajoute au fil au moment du clic
  const lancerWarmup = async () => {
    ecarterRappel()
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    await storage.saveNote(noteAvecWarmup(fresh, crypto.randomUUID(), Date.now()))
    await onChange()
  }

  // « Approfondir » (1.8.0) : l'étude. Relit la note dans le cadre de
  // l'académie et écrit la lecture DANS la note, contrairement à « Analyser »
  // qui envoie la note vers l'IA personnelle de l'élève. Volontairement à la
  // main : la lecture vaut le plus à la relecture, pas dans la seconde qui suit.
  // `avecCaptures` à false : le choix « Étudier le texte » du menu (11/12/2026),
  // l'étude seule, sans la lecture des images qui suit d'habitude.
  const approfondir = async (avecCaptures = true) => {
    if (etudeEnCours) return
    const full = await storage.getNote(noteId)
    if (!full) return

    // Une note sans page d'origine (la « Séance du jj/mm » créée par le
    // coupe-circuit) n'a rien à étudier côté texte : on lit ses captures, sans
    // le message « pas de source » qui faisait croire à une panne (07/12/2026).
    if (avecCaptures && !full.url && full.messages?.some(m => m.type === 'image')) {
      toast.info(t('captures.sansPage'))
      void lireCaptures()
      return
    }

    // Les images de la note (1.13.1) : lues APRÈS l'écriture du bloc d'étude,
    // pour que leurs enregistrements ne se croisent pas avec le sien, et sans
    // être attendues : l'étude du texte se termine quoi qu'il arrive aux images.
    // Pas de lecture quand l'étude est refusée (forfait, pas de session).
    let lireLesImages = false
    setEtudeEnCours(true)
    try {
      // Le contenu BRUT de la note, pas un résumé : au banc, la meilleure
      // trouvaille venait de la lecture du tableau brut.
      const image = full.messages?.find(m => m.type === 'image')?.content ?? null
      const { sortie, refus, message } = await etudierNote(
        {
          url: full.url,
          pageTitle: full.title,
          content: contenuAEtudier(full),
          summary: full.summary,
          keyPoints: full.keyPoints,
          concepts: full.concepts,
          tags: full.tags,
        },
        image,
        noteId,
        modeleEtude ?? null
      )

      if (refus === 'reservee') {
        toast.info(message || t('note.approfondirRefus'))
        onEtudeReservee?.()
        return
      }
      if (refus === 'connexion') {
        toast.info(t('premium.connecteToi'))
        onEtudeReservee?.()
        return
      }

      // Les images de la note seront lues juste après (voir finally).
      lireLesImages = true
      if (refus === 'quota') {
        // 1.13.3 : un Premium au bout de son quota lit la porte vers le Max.
        void direQuotaEtude(message || t('note.etudeIndisponible'))
        return
      }
      if (refus || !sortie) {
        toast.error(message || t('note.etudeIndisponible'))
        return
      }

      await storage.addMessageToNote(noteId, { type: 'text', content: blocEtude(sortie) })

      // Relire après l'ajout du bloc : saveNote réécrit tout l'enregistrement,
      // repartir de `full` effacerait le bloc qu'on vient de poser.
      const apresBloc = await storage.getNote(noteId)
      const enrichie = apresBloc ? noteEnrichieParEtude(apresBloc, sortie) : null
      if (enrichie) await storage.saveNote(enrichie)

      await onChange()
      toast.success(t('note.etudeAjoutee'))
    } catch (e) {
      console.error('[etude]', e)
      toast.error(t('note.etudeIndisponible'))
    } finally {
      setEtudeEnCours(false)
      if (lireLesImages && avecCaptures) void lireCaptures()
    }
  }

  // Le menu d'« Approfondir » (Brice, 11/12/2026) : le clic propose les façons
  // d'approfondir au lieu d'en lancer une. Se ferme au clic dehors, à Échap et
  // après un choix ; flèches, Début et Fin pour s'y déplacer au clavier.
  const [menuOuvert, setMenuOuvert] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const boutonRef = useRef<HTMLButtonElement>(null)
  const itemsRef = useRef<Array<HTMLButtonElement | null>>([])
  const choix = choixApprofondir(Boolean(onAnalyze))
  const fermerMenu = (rendreFocus: boolean) => {
    setMenuOuvert(false)
    if (rendreFocus) boutonRef.current?.focus()
  }
  useEffect(() => {
    if (!menuOuvert) return
    itemsRef.current[0]?.focus()
    const dehors = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOuvert(false)
    }
    const echap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); setMenuOuvert(false); boutonRef.current?.focus() }
    }
    document.addEventListener('mousedown', dehors)
    document.addEventListener('keydown', echap)
    return () => {
      document.removeEventListener('mousedown', dehors)
      document.removeEventListener('keydown', echap)
    }
  }, [menuOuvert])
  const toucheMenu = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') { setMenuOuvert(false); return }
    const courant = itemsRef.current.findIndex(el => el === document.activeElement)
    const suivant = indexMenuApresTouche(courant, choix.length, e.key)
    if (suivant === null) return
    e.preventDefault()
    itemsRef.current[suivant]?.focus()
  }

  // Chaque choix garde les gardes de son geste : l'étude passe par le serveur
  // (droit et budget re-vérifiés), la lecture des captures seule est refusée ici
  // quand le droit à l'étude est fermé, comme elle l'est derrière une étude refusée.
  const choisir = (id: ChoixApprofondir) => {
    fermerMenu(false)
    if (id === 'tout') void approfondir(true)
    else if (id === 'texte') void approfondir(false)
    else if (id === 'captures') {
      if (!etudeOuverte) {
        toast.info(t('note.approfondirRefus'))
        onEtudeReservee?.()
        return
      }
      void lireCaptures(true)
    } else onAnalyze?.()
  }
  const LIBELLES: Record<ChoixApprofondir, { titre: CleI18n; aide: CleI18n; icone: typeof Sparkles }> = {
    tout: { titre: 'note.choixTout', aide: 'note.choixToutAide', icone: Sparkles },
    texte: { titre: 'note.choixTexte', aide: 'note.choixTexteAide', icone: FileText },
    captures: { titre: 'note.choixCaptures', aide: 'note.choixCapturesAide', icone: ImageIcon },
    ia: { titre: 'note.choixIa', aide: 'note.choixIaAide', icone: Bot },
  }

  return (
    <div className={className}>
      {rappel && (
        <div data-rappel-warmup className="flex items-center gap-2 mb-1 px-1 text-[12px] text-muted-foreground">
          <Sunrise size={13} className="flex-shrink-0 text-blue-600/80 dark:text-blue-400/80" />
          <span className="min-w-0">{t('rappelWarmup.texte')}</span>
          <button
            onClick={() => { void lancerWarmup() }}
            className="px-2 py-0.5 rounded-md font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
          >
            {t('rappelWarmup.lancer')}
          </button>
          <button
            onClick={ecarterRappel}
            className="ml-auto p-0.5 rounded text-muted-foreground/70 hover:text-foreground"
            aria-label={t('commun.fermer')}
            title={t('commun.fermer')}
          >
            <X size={13} />
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <DolBar
          dols={[]}
          onAdd={(dol) => { void poserDol(dol) }}
          onCycleStatus={() => {}}
          onDelete={() => {}}
        />
        <button
          onClick={() => { void lancerWarmup() }}
          className={`${BOUTON} text-blue-600/80 dark:text-blue-400/80 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10`}
          title={t('panneau.warmupAide')}
        >
          <Sunrise size={13} className="flex-shrink-0" />
          {t('capture.warmup')}
        </button>
        {/* « Approfondir » : l'action d'étude en dernier. Libellé court pour tenir
            sur la ligne à 360 px ; le texte complet et l'aide sont dans le title.
            Verrouillé, il reste visible (voir la fonction convertit mieux qu'un
            bouton absent) : le clic passe quand même, le serveur refuse et la vue
            montre l'explication du forfait. Depuis le 11/12/2026, le clic ouvre
            le menu des choix (au-dessus : la rangée est collée à la saisie). */}
        <div ref={menuRef} className="relative">
        <button
          ref={boutonRef}
          onClick={() => { if (!etudeEnCours) setMenuOuvert(o => !o) }}
          disabled={etudeEnCours}
          aria-haspopup="menu"
          aria-expanded={menuOuvert}
          className={`${BOUTON} ${
            etudeEnCours
              ? 'text-muted-foreground cursor-wait'
              : etudeOuverte
                ? 'aura-ia aura-ia-discrete text-foreground/80 hover:text-foreground hover:bg-muted'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
          }`}
          title={etudeEnCours
            ? t('note.approfondirEnCours')
            : etudeOuverte
              ? `${t('note.approfondir')}\n${t('note.approfondirAide')}`
              : `${t('note.approfondirVerrouille')}\n${t('note.approfondirRefus')}`}
          aria-label={etudeOuverte || etudeEnCours ? t('note.approfondir') : t('note.approfondirVerrouille')}
          aria-busy={etudeEnCours}
        >
          {etudeEnCours
            ? <Loader2 size={13} className="animate-spin flex-shrink-0" />
            : etudeOuverte
              ? <Sparkles size={13} className="flex-shrink-0" />
              : <Lock size={13} className="flex-shrink-0" />}
          {t('note.approfondirCourt')}
          {!etudeEnCours && <ChevronDown size={11} className={`flex-shrink-0 opacity-60 transition-transform ${menuOuvert ? 'rotate-180' : ''}`} />}
        </button>
        {menuOuvert && (
          <div
            role="menu"
            aria-label={t('note.choixMenu')}
            onKeyDown={toucheMenu}
            className="absolute bottom-full right-0 mb-1 z-50 w-56 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-popover text-popover-foreground shadow-lg p-1"
          >
            {choix.map((c, i) => {
              const { titre, aide, icone: Icone } = LIBELLES[c.id]
              const verrou = c.premium && !etudeOuverte
              return (
                <button
                  key={c.id}
                  ref={el => { itemsRef.current[i] = el }}
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => choisir(c.id)}
                  className="w-full flex items-start gap-2 px-2 py-1.5 rounded-md text-left hover:bg-muted focus:bg-muted focus:outline-none"
                >
                  {verrou
                    ? <Lock size={13} className="mt-0.5 flex-shrink-0 text-muted-foreground" />
                    : <Icone size={13} className="mt-0.5 flex-shrink-0 text-foreground/70" />}
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium leading-tight">{t(titre)}</span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">{t(aide)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
        </div>
      </div>
      {lectureCaptures && lectureCaptures.total > 0 && (
        <p className="mt-1 px-1 text-[11px] text-muted-foreground flex items-center gap-1.5" aria-live="polite">
          <Loader2 size={11} className="animate-spin flex-shrink-0" />
          {t('captures.lecture', { fait: lectureCaptures.fait, total: lectureCaptures.total })}
        </p>
      )}
      <CarteTradesCaptures key={noteId} noteId={noteId} version={(version ?? 0) + relu} onChange={apresChangement} />
    </div>
  )
}

// Les notes où le rappel est parti (fermé ou warmup lancé). localStorage :
// partagé par le panneau et le plein écran (même origine), propre à la machine.
const CLE_RAPPEL = 'carnet-rappel-warmup-vu'
function lireNotesVues(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_RAPPEL) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}
function ecrireNotesVues(ids: string[]): void {
  try { localStorage.setItem(CLE_RAPPEL, JSON.stringify(ids)) } catch { /* best-effort */ }
}
