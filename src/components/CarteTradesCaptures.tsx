import React, { useEffect, useMemo, useState } from 'react'
import { Image as Images, X, FileSpreadsheet } from 'lucide-react'
import storage from '@/lib/storage'
import { toast } from '@/lib/toast'
import { t } from '@/lib/i18n'
import { imagePourLecture, type DemandeTradesPage } from '@/lib/use-trades-page'
import { cleTrade, enAttente, ligneDe, noteApresAjout, noteSansReleve, peutAjouter, type LigneApercuCapture } from '@/lib/captures-trades'
import type { CompteTrade, NoteMessage } from '@/types/academic'
import TradesDeLaPage from './TradesDeLaPage'

/**
 * La carte « J'ai trouvé N trades dans tes captures » (1.13.1,
 * docs/captures-en-trades.md). Elle apparaît dans la note quand « Approfondir »
 * a lu des trades sur les captures, et pose UNE question : démo ou réel, pour
 * tout le lot, sans réponse par défaut. « Pas mon trade » écarte un trade (ceux
 * que l'IA signale arrivent déjà écartés, avec la raison ; un clic les
 * reprend). Les prix ne se corrigent pas ici : ensuite, dans l'éditeur du
 * trade. Fermer la carte sans répondre ne range rien : les trades restent en
 * attente et la carte revient à la prochaine ouverture de la note.
 *
 * Un relevé de trades lu sur une capture a sa ligne : le clic ouvre l'import de
 * Pilotage (`TradesDeLaPage`), où le membre voit le compte avant que rien
 * n'entre.
 */

interface Props {
  noteId: string
  /** Monte quand la note change (étude finie, lecture des captures finie). */
  version?: number
  onChange: () => void | Promise<void>
}

const enDataUrl = async (image: string): Promise<string | null> => {
  if (image.startsWith('data:')) return image
  try {
    const blob = await (await fetch(image)).blob()
    return await new Promise<string | null>(resoudre => {
      const lecteur = new FileReader()
      lecteur.onload = () => resoudre(typeof lecteur.result === 'string' ? lecteur.result : null)
      lecteur.onerror = () => resoudre(null)
      lecteur.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

const prix = (n: number | null) => (n === null ? '-' : String(n))

export default function CarteTradesCaptures({ noteId, version, onChange }: Props) {
  const [lignes, setLignes] = useState<LigneApercuCapture[]>([])
  const [releves, setReleves] = useState<string[]>([])
  const [images, setImages] = useState<Record<string, NoteMessage>>({})
  const [noteUrl, setNoteUrl] = useState('')
  const [compte, setCompte] = useState<CompteTrade | null>(null)
  const [fermee, setFermee] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const [pilotage, setPilotage] = useState<DemandeTradesPage | null>(null)

  useEffect(() => {
    let vivant = true
    storage.getNote(noteId).then(note => {
      if (!vivant) return
      const attente = enAttente(note)
      setImages(Object.fromEntries((note?.messages ?? []).map(m => [m.id, m])))
      setNoteUrl(note?.url ?? '')
      setReleves(attente.releves)
      // Garder les choix déjà faits sur la carte quand la note est relue.
      setLignes(avant => {
        const faits = new Map(avant.map(l => [cleTrade(l.lu), l]))
        return attente.trades.map(tr => faits.get(cleTrade(tr)) ?? ligneDe(tr))
      })
    }).catch(() => { /* carte masquée */ })
    return () => { vivant = false }
  }, [noteId, version])

  const gardees = useMemo(() => lignes.filter(l => l.coche).length, [lignes])

  if (pilotage) return <TradesDeLaPage key={pilotage.id} demande={pilotage} onClose={() => setPilotage(null)} />
  if (fermee || (!lignes.length && !releves.length)) return null

  const basculer = (cle: string) =>
    setLignes(avant => avant.map(l => (cleTrade(l.lu) === cle ? { ...l, coche: !l.coche } : l)))

  const ajouter = async () => {
    if (enCours || !peutAjouter(lignes, compte)) return
    setEnCours(true)
    try {
      // En file avec la lecture des captures qui écrit peut-être au même moment (1.13.5).
      let ajoutes: ReturnType<typeof noteApresAjout>['ajoutes'] = []
      await storage.modifierNote(noteId, fresh => {
        const suite = noteApresAjout(fresh, lignes, compte, () => crypto.randomUUID(), Date.now())
        ajoutes = suite.ajoutes
        return suite.note
      })
      setLignes([])
      await onChange()
      if (ajoutes.length) toast.success(t('captures.ajoutes', { n: ajoutes.length }))
    } finally {
      setEnCours(false)
    }
  }

  const versPilotage = async (messageRef: string) => {
    const image = images[messageRef]?.content
    const data = image ? await enDataUrl(image) : null
    if (!data) { toast.error(t('captures.erreurIllisible')); return }
    await storage.modifierNote(noteId, fresh => noteSansReleve(fresh, messageRef))
    setReleves(avant => avant.filter(r => r !== messageRef))
    setPilotage({
      id: Date.now(),
      image: await imagePourLecture(data),
      url: noteUrl,
      releve: { tableaux: [], jetons: [], jetonsSelection: [], texteCompte: '' },
      lignesVues: 0,
      empreinte: `note:${noteId}:${messageRef}`,
      directs: null,
    })
  }

  const boutonCompte = (actif: boolean) =>
    `px-2 py-0.5 rounded-md border text-[11px] ${actif ? 'border-primary bg-primary/10 text-foreground font-medium' : 'border-border text-muted-foreground hover:text-foreground'}`

  const titre = lignes.length === 0
    ? t('captures.titreReleve')
    : lignes.length === 1 ? t('captures.titreUn') : t('captures.titre', { n: lignes.length })

  return (
    <section data-carte-captures className="mt-2 rounded-lg border border-border bg-muted/30 p-2.5 space-y-2" aria-label={titre}>
      <div className="flex items-center gap-2">
        <Images size={14} className="text-primary flex-shrink-0" />
        <p className="text-xs font-semibold flex-1 min-w-0">{titre}</p>
        <button
          onClick={() => setFermee(true)}
          className="p-0.5 rounded text-muted-foreground/70 hover:text-foreground"
          aria-label={t('commun.fermer')}
          title={t('captures.plusTard')}
        >
          <X size={13} />
        </button>
      </div>

      {lignes.map(l => {
        const cle = cleTrade(l.lu)
        const capture = images[l.lu.messageRef]?.content
        return (
          <div key={cle} className={`flex items-start gap-2 text-xs ${l.coche ? '' : 'opacity-60'}`}>
            {capture
              ? <img src={capture} alt="" className="w-12 h-8 object-cover rounded border border-border flex-shrink-0" />
              : <span className="w-12 h-8 rounded border border-dashed border-border flex-shrink-0" />}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`px-1.5 rounded text-[11px] font-medium ${l.sens === 'achat' ? 'bg-green-500/15 text-green-700 dark:text-green-400' : 'bg-red-500/15 text-red-700 dark:text-red-400'}`}>
                  {l.sens === 'achat' ? 'Long' : 'Short'}
                </span>
                <span className={`font-medium truncate ${l.coche ? '' : 'line-through'}`}>{l.lu.instrument ?? ''}</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t('captures.entree')} {prix(l.entree)} · {t('captures.stop')} {prix(l.stop)} · {t('captures.tp')} {prix(l.tp)}
              </p>
              {l.lu.semblePasAuTrader && (
                <p className="text-[10px] text-muted-foreground">{t('captures.semblePas', { raison: l.lu.semblePasAuTrader })}</p>
              )}
            </div>
            <button
              onClick={() => basculer(cle)}
              className="text-[10px] text-muted-foreground hover:text-foreground whitespace-nowrap"
            >
              {l.coche ? t('captures.pasMonTrade') : t('captures.reprendre')}
            </button>
          </div>
        )
      })}

      {releves.map(ref => {
        const capture = images[ref]?.content
        return (
          <div key={ref} className="flex items-center gap-2 text-xs">
            {capture
              ? <img src={capture} alt="" className="w-12 h-8 object-cover rounded border border-border flex-shrink-0" />
              : <FileSpreadsheet size={14} className="flex-shrink-0 text-muted-foreground" />}
            <button onClick={() => { void versPilotage(ref) }} className="text-left text-[11px] text-primary hover:underline">
              {t('captures.releve')}
            </button>
          </div>
        )
      })}

      {lignes.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {gardees > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
              <span className="font-medium">{t('captures.compteQuestion')}</span>
              <button className={boutonCompte(compte === 'demo')} onClick={() => setCompte('demo')}>{t('captures.demo')}</button>
              <button className={boutonCompte(compte === 'reel')} onClick={() => setCompte('reel')}>{t('captures.reel')}</button>
            </div>
          )}
          <button
            onClick={() => { void ajouter() }}
            disabled={enCours || !peutAjouter(lignes, compte)}
            className="w-full px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50"
          >
            {gardees > 0 ? t('captures.ajouter', { n: gardees }) : t('captures.aucunAMoi')}
          </button>
          {gardees > 0 && !compte && <p className="text-[10px] text-muted-foreground">{t('captures.compteObligatoire')}</p>}
        </div>
      )}
    </section>
  )
}
