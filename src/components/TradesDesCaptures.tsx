import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Image as Images, X, Loader2, AlertCircle, RotateCcw, Plus, EyeOff } from 'lucide-react'
import storage from '@/lib/storage'
import { toast } from '@/lib/toast'
import { t, locale } from '@/lib/i18n'
import { getBearerToken } from '@/lib/auth'
import { deposerImagePourLecture } from '@/lib/sync'
import { extraireTrades } from '@/lib/pilotage-api'
import { normaliseQuota } from '@/lib/documents-lecture'
import { imagePourLecture, type DemandeTradesPage } from '@/lib/use-trades-page'
import {
  NATURES, capturesALire, captureEcartee, cleTrade, dateEnMs, ecarter, ligneDe, lirePrix, lotNeuf,
  noteAvecTradesDesCaptures, peutValider, relancerCaptures, reprendre, routage, suiteDuLot, tradeEcarte,
  type EtatLot, type LigneApercuCapture, type NatureCapture, type ResultatCapture, type TradeLu,
} from '@/lib/captures-trades'
import type { CaptureEcartee, CompteTrade, NoteMessage } from '@/types/academic'
import TradesDeLaPage from './TradesDeLaPage'
import { phraseQuota } from './ImportTradesDialog'

/**
 * « Trades des captures » (1.13.0, docs/captures-en-trades.md).
 *
 * 1. Les captures de la note partent une par une à la lecture du Journal
 *    (`extraire-trades`), après un dépôt par `upload-image` (2000 px au plus).
 * 2. Selon leur nature : un graphique donne des trades à noter, un relevé
 *    part à Pilotage par le chemin des trades de la page (lecture, aperçu de
 *    l'import, rien n'entre sans le clic), le reste est dit. Le trader peut
 *    corriger la nature.
 * 3. L'aperçu : prix corrigeables, une case par trade, « Pas mon trade » et
 *    « Cette capture ne me concerne pas » (gardés sur la note), démo ou réel
 *    obligatoire pour le lot.
 * 4. « Ranger » : chaque trade coché devient un TradeSegment de la note.
 */

interface Props {
  noteId: string
  onClose: () => void
  onChange: () => void | Promise<void>
  /** Après le rangement : ouvrir « Noter les trades ». */
  onNoter?: () => void
}

const LOT_VIDE: CaptureEcartee[] = []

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

const prixTexte = (n: number | null) => (n === null ? '' : String(n))

export default function TradesDesCaptures({ noteId, onClose, onChange, onNoter }: Props) {
  const [captures, setCaptures] = useState<Record<string, NoteMessage>>({})
  const [lot, setLot] = useState<EtatLot | null>(null)
  const [total, setTotal] = useState(0)
  const [enCours, setEnCours] = useState(false)
  const [ecarts, setEcarts] = useState<CaptureEcartee[]>(LOT_VIDE)
  const [natures, setNatures] = useState<Record<string, NatureCapture>>({})
  const [lignes, setLignes] = useState<Record<string, LigneApercuCapture>>({})
  const [saisies, setSaisies] = useState<Record<string, string>>({})
  const [compteLot, setCompteLot] = useState<CompteTrade | null>(null)
  const [ranges, setRanges] = useState<number | null>(null)
  const [pilotage, setPilotage] = useState<DemandeTradesPage | null>(null)
  const [noteUrl, setNoteUrl] = useState('')
  const manuels = useRef(0)
  const vivant = useRef(true)

  useEffect(() => {
    vivant.current = true
    return () => { vivant.current = false }
  }, [])

  // La lecture du lot : séquentielle, une image par appel.
  const lire = useCallback(async (depart: EtatLot, refs: Record<string, NoteMessage>) => {
    setEnCours(true)
    let etat = depart
    if (!(await getBearerToken())) {
      etat = { ...etat, arret: 'connexion' }
      setLot(etat)
      setEnCours(false)
      return
    }
    while (vivant.current && !etat.arret && etat.reste.length) {
      const ref = etat.reste[0]
      const message = refs[ref]
      const url = message ? await deposerImagePourLecture(message.content) : null
      if (!url) {
        etat = { ...etat, reste: etat.reste.slice(1), faites: [...etat.faites, { messageRef: ref, trades: [], erreur: 'illisible' }] }
      } else {
        etat = suiteDuLot(etat, ref, await extraireTrades({ extensionNoteId: noteId, messageRef: ref, url }))
      }
      const fait = etat.faites[etat.faites.length - 1]
      if (fait?.messageRef === ref) {
        setLignes(avant => {
          const suite = { ...avant }
          for (const tr of fait.trades) suite[cleTrade(tr)] ??= ligneDe(tr)
          return suite
        })
      }
      if (vivant.current) setLot(etat)
    }
    if (vivant.current) setEnCours(false)
  }, [noteId])

  useEffect(() => {
    let annule = false
    void storage.getNote(noteId).then(note => {
      if (annule || !note) return
      const aLire = capturesALire(note)
      setCaptures(Object.fromEntries(aLire.map(m => [m.id, m])))
      setEcarts(note.capturesEcartees ?? LOT_VIDE)
      setNoteUrl(note.url ?? '')
      setTotal(aLire.length)
      const depart = lotNeuf(aLire.map(m => m.id))
      setLot(depart)
      if (aLire.length) void lire(depart, Object.fromEntries(aLire.map(m => [m.id, m])))
    })
    return () => { annule = true }
  }, [noteId, lire])

  useEffect(() => {
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape' && !pilotage) onClose() }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [onClose, pilotage])

  // « Pas mon trade » et « Cette capture ne me concerne pas » : gardés sur la note.
  const changerEcarts = async (calcul: (e: CaptureEcartee[] | undefined) => CaptureEcartee[]) => {
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    const suite = calcul(fresh.capturesEcartees)
    await storage.saveNote({ ...fresh, capturesEcartees: suite })
    setEcarts(suite)
    await onChange()
  }

  const natureDe = (f: ResultatCapture): NatureCapture | undefined => natures[f.messageRef] ?? f.nature

  // Les lignes visibles : capture lue comme graphique, ni elle ni le trade écartés.
  const lignesVisibles = useMemo(() => {
    if (!lot) return []
    const graphiques = new Set(lot.faites.filter(f => (natures[f.messageRef] ?? f.nature) === 'graphique' && !captureEcartee(ecarts, f.messageRef)).map(f => f.messageRef))
    return Object.values(lignes).filter(l => graphiques.has(l.lu.messageRef) && !tradeEcarte(ecarts, l.lu))
  }, [lot, lignes, natures, ecarts])

  const majLigne = (cle: string, changement: Partial<LigneApercuCapture>) =>
    setLignes(avant => (avant[cle] ? { ...avant, [cle]: { ...avant[cle], ...changement } } : avant))

  const saisirPrix = (cle: string, champ: 'entree' | 'stop' | 'tp', valeur: string) => {
    setSaisies(avant => ({ ...avant, [`${cle}#${champ}`]: valeur }))
    majLigne(cle, { [champ]: lirePrix(valeur) })
  }

  const ajouterManuel = (messageRef: string) => {
    manuels.current += 1
    const lu: TradeLu = { messageRef, sens: 'achat', entree: -manuels.current, confiance: 0 }
    setLignes(avant => ({ ...avant, [cleTrade(lu)]: { ...ligneDe(lu), entree: null } }))
  }

  const reessayer = (refs: string[]) => {
    if (!lot || enCours) return
    const suite = relancerCaptures(lot, refs)
    setLot(suite)
    void lire(suite, captures)
  }

  const versPilotage = async (messageRef: string) => {
    const image = captures[messageRef]?.content
    const data = image ? await enDataUrl(image) : null
    if (!data) { toast.error(t('captures.erreurIllisible')); return }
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

  const ranger = async () => {
    if (!compteLot || !peutValider(lignesVisibles, compteLot)) return
    const fresh = await storage.getNote(noteId)
    if (!fresh) return
    const { note, ajoutes } = noteAvecTradesDesCaptures(fresh, lignesVisibles, compteLot, () => crypto.randomUUID(), Date.now())
    if (!ajoutes.length) return
    await storage.saveNote(note)
    await onChange()
    setRanges(ajoutes.length)
    toast.success(t('captures.ranges', { n: ajoutes.length }))
  }

  if (pilotage) return <TradesDeLaPage key={pilotage.id} demande={pilotage} onClose={() => setPilotage(null)} />

  const quota = lot ? normaliseQuota(lot.quota) : null
  const fait = lot ? lot.faites.length : 0
  const cochees = lignesVisibles.filter(l => l.coche).length
  const aDesDates = lignesVisibles.some(l => l.lu.dateEntree || l.lu.dateSortie)
  const ecartesParCapture = (ref: string) => Object.values(lignes).filter(l => l.lu.messageRef === ref && tradeEcarte(ecarts, l.lu) && !captureEcartee(ecarts, ref))

  const boutonCompte = (actif: boolean) =>
    `px-2 py-0.5 rounded-md border text-[11px] ${actif ? 'border-primary bg-primary/10 text-foreground font-medium' : 'border-border text-muted-foreground hover:text-foreground'}`

  return createPortal(
    <div className="fixed inset-0 z-[9990] bg-black/40 flex items-start justify-center pt-10 px-3" onMouseDown={() => { if (!enCours) onClose() }}>
      <div
        className="w-full max-w-md max-h-[calc(100vh-3.5rem)] overflow-y-auto bg-background border border-border rounded-xl shadow-lg p-4 space-y-3"
        onMouseDown={e => e.stopPropagation()}
        role="dialog"
        aria-label={t('captures.bouton')}
      >
        <div className="flex items-center gap-2">
          <Images size={15} className="text-primary flex-shrink-0" />
          <h2 className="text-sm font-semibold flex-1">{t('captures.bouton')}</h2>
          <button onClick={onClose} className="p-1 rounded text-muted-foreground hover:text-foreground" aria-label={t('commun.fermer')} title={t('commun.fermer')}>
            <X size={14} />
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">{t('captures.aide')}</p>

        {lot && total === 0 && <p className="text-xs">{t('captures.aucune')}</p>}
        {enCours && (
          <p className="text-xs flex items-center gap-1.5" aria-live="polite">
            <Loader2 size={12} className="animate-spin" /> {t('captures.lecture', { fait, total })}
          </p>
        )}
        {lot?.arret === 'connexion' && <p className="text-xs text-amber-600 dark:text-amber-400">{t('captures.connexion')}</p>}
        {lot?.arret === 'quota' && <p className="text-xs text-amber-600 dark:text-amber-400">{t('captures.arretQuota')}</p>}
        {quota && <p className="text-[11px] text-muted-foreground">{phraseQuota(quota)}</p>}

        {lot?.faites.map(f => {
          const message = captures[f.messageRef]
          const nature = natureDe(f)
          const ecartee = captureEcartee(ecarts, f.messageRef)
          const lignesCapture = lignesVisibles.filter(l => l.lu.messageRef === f.messageRef)
          return (
            <section key={f.messageRef} className="border border-border rounded-lg p-2 space-y-2">
              <div className="flex gap-2 items-start">
                {message && <img src={message.content} alt="" className="w-20 h-14 object-cover rounded border border-border flex-shrink-0" />}
                <div className="flex-1 min-w-0 space-y-1">
                  {f.erreur ? (
                    <p className="text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1">
                      <AlertCircle size={12} />
                      {t(f.erreur === 'indisponible' ? 'captures.erreurIndisponible'
                        : f.erreur === 'trop-lourd' ? 'captures.erreurTropLourd'
                        : f.erreur === 'reseau' ? 'captures.erreurReseau'
                        : f.erreur === 'illisible' ? 'captures.erreurIllisible'
                        : 'captures.erreurRefus')}
                    </p>
                  ) : (
                    <label className="text-[11px] text-muted-foreground flex items-center gap-1">
                      {t('captures.nature')}
                      <select
                        value={nature}
                        disabled={ecartee}
                        onChange={e => setNatures(avant => ({ ...avant, [f.messageRef]: e.target.value as NatureCapture }))}
                        className="text-[11px] bg-background border border-border rounded px-1 py-0.5"
                      >
                        {NATURES.map(n => (
                          <option key={n} value={n}>{t(n === 'graphique' ? 'captures.natureGraphique' : n === 'releve' ? 'captures.natureReleve' : 'captures.natureAutre')}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {f.remarque && !ecartee && <p className="text-[11px] text-muted-foreground">{f.remarque}</p>}
                  {(f.erreur === 'indisponible' || f.erreur === 'reseau') && (
                    <button onClick={() => reessayer([f.messageRef])} disabled={enCours} className="text-[11px] inline-flex items-center gap-1 text-primary hover:underline disabled:opacity-50">
                      <RotateCcw size={11} /> {t('captures.reessayer')}
                    </button>
                  )}
                </div>
              </div>

              {ecartee ? (
                <p className="text-[11px] text-muted-foreground flex items-center gap-2">
                  {t('captures.captureEcartee')}
                  <button className="text-primary hover:underline" onClick={() => { void changerEcarts(e => reprendre(e, f.messageRef, null)) }}>{t('captures.reprendre')}</button>
                </p>
              ) : !f.erreur && nature && (
                <>
                  {routage(nature) === 'rien' && <p className="text-[11px] text-muted-foreground">{t('captures.autreTexte')}</p>}
                  {routage(nature) === 'pilotage' && (
                    <div className="space-y-1">
                      <p className="text-[11px]">{t('captures.releveTexte')}</p>
                      <button onClick={() => { void versPilotage(f.messageRef) }} className="text-[11px] px-2 py-0.5 rounded-md border border-border hover:bg-muted">
                        {t('captures.releveEnvoyer')}
                      </button>
                    </div>
                  )}
                  {routage(nature) === 'apercu' && (
                    <div className="space-y-2">
                      {!lignesCapture.length && <p className="text-[11px] text-muted-foreground">{t('captures.graphiqueSansTrade')}</p>}
                      {lignesCapture.map(l => {
                        const cle = cleTrade(l.lu)
                        const champ = (nom: 'entree' | 'stop' | 'tp', libelle: string) => (
                          <label className="flex flex-col text-[10px] text-muted-foreground min-w-0">
                            {libelle}
                            <input
                              inputMode="decimal"
                              value={saisies[`${cle}#${nom}`] ?? prixTexte(l[nom])}
                              onChange={e => saisirPrix(cle, nom, e.target.value)}
                              className="w-full text-xs text-foreground bg-background border border-border rounded px-1 py-0.5"
                            />
                          </label>
                        )
                        const date = dateEnMs(l.lu.dateEntree)
                        return (
                          <div key={cle} className={`rounded-md border p-2 space-y-1.5 ${l.coche ? 'border-border' : 'border-dashed border-border/70 opacity-80'}`}>
                            <div className="flex items-center gap-2 text-xs">
                              <input type="checkbox" checked={l.coche} onChange={e => majLigne(cle, { coche: e.target.checked })} aria-label={l.lu.instrument ?? t('captures.entree')} />
                              <button
                                onClick={() => majLigne(cle, { sens: l.sens === 'achat' ? 'vente' : 'achat' })}
                                className={`px-1.5 rounded text-[11px] font-medium ${l.sens === 'achat' ? 'bg-green-500/15 text-green-700 dark:text-green-400' : 'bg-red-500/15 text-red-700 dark:text-red-400'}`}
                              >
                                {l.sens === 'achat' ? 'Long' : 'Short'}
                              </button>
                              <span className="font-medium truncate">{l.lu.instrument ?? ''}</span>
                              {l.lu.plateforme && <span className="text-[10px] text-muted-foreground truncate">{l.lu.plateforme}</span>}
                              <button
                                onClick={() => { void changerEcarts(e => ecarter(e, l.lu.messageRef, cle, Date.now())) }}
                                className="ml-auto text-[10px] text-muted-foreground hover:text-foreground whitespace-nowrap"
                              >
                                {t('captures.pasMonTrade')}
                              </button>
                            </div>
                            {l.lu.semblePasAuTrader && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-400">{t('captures.semblePas', { raison: l.lu.semblePasAuTrader })}</p>
                            )}
                            <div className="grid grid-cols-3 gap-1.5">
                              {champ('entree', t('captures.entree'))}
                              {champ('stop', t('captures.stop'))}
                              {champ('tp', t('captures.tp'))}
                            </div>
                            <div className="text-[10px] text-muted-foreground flex flex-wrap gap-x-2">
                              {l.lu.confiance > 0 && <span>{t('captures.confiance', { pct: Math.round(l.lu.confiance * 100) })}</span>}
                              {date !== undefined && <span>{t('captures.dateEntree', { date: new Date(date).toLocaleString(locale(), { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) })}</span>}
                              {l.lu.issue && <span>{t('captures.issue', { issue: l.lu.issue === 'be' ? 'BE' : l.lu.issue === 'gain' ? 'TP' : 'SL' })}</span>}
                              {l.lu.doutes?.length ? <span>{t('captures.doutes', { liste: l.lu.doutes.join(', ') })}</span> : null}
                            </div>
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              {t('captures.compteTrade')}
                              <button className={boutonCompte(l.compte === null)} onClick={() => majLigne(cle, { compte: null })}>{t('captures.commeLeLot')}</button>
                              <button className={boutonCompte(l.compte === 'demo')} onClick={() => majLigne(cle, { compte: 'demo' })}>{t('captures.demo')}</button>
                              <button className={boutonCompte(l.compte === 'reel')} onClick={() => majLigne(cle, { compte: 'reel' })}>{t('captures.reel')}</button>
                            </div>
                          </div>
                        )
                      })}
                      {ecartesParCapture(f.messageRef).map(l => (
                        <p key={cleTrade(l.lu)} className="text-[10px] text-muted-foreground flex items-center gap-2">
                          <EyeOff size={11} /> {l.sens === 'achat' ? 'Long' : 'Short'} {l.lu.instrument ?? ''} {l.lu.entree > 0 ? l.lu.entree : ''}
                          <button className="text-primary hover:underline" onClick={() => { void changerEcarts(e => reprendre(e, l.lu.messageRef, cleTrade(l.lu))) }}>{t('captures.reprendre')}</button>
                        </p>
                      ))}
                      <button onClick={() => ajouterManuel(f.messageRef)} className="text-[11px] inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                        <Plus size={11} /> {t('captures.ajouterTrade')}
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() => { void changerEcarts(e => ecarter(e, f.messageRef, null, Date.now())) }}
                    className="text-[10px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    <EyeOff size={11} /> {t('captures.pasMaCapture')}
                  </button>
                </>
              )}
            </section>
          )
        })}

        {lot && lot.faites.length > 0 && !enCours && ranges === null && (
          <div className="space-y-2 border-t border-border pt-3">
            {lignesVisibles.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('captures.rienAProposer')}</p>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-xs flex-wrap">
                  <span className="font-medium">{t('captures.compteQuestion')}</span>
                  <button className={boutonCompte(compteLot === 'demo')} onClick={() => setCompteLot('demo')}>{t('captures.demo')}</button>
                  <button className={boutonCompte(compteLot === 'reel')} onClick={() => setCompteLot('reel')}>{t('captures.reel')}</button>
                </div>
                {aDesDates && <p className="text-[10px] text-muted-foreground">{t('captures.heureGraphique')}</p>}
                {!compteLot && <p className="text-[10px] text-amber-700 dark:text-amber-400">{t('captures.compteObligatoire')}</p>}
                <button
                  onClick={() => { void ranger() }}
                  disabled={!peutValider(lignesVisibles, compteLot)}
                  className="w-full px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50"
                >
                  {t('captures.ranger', { n: cochees })}
                </button>
              </>
            )}
          </div>
        )}

        {ranges !== null && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs">{t('captures.ranges', { n: ranges })}</p>
            {onNoter && (
              <button onClick={onNoter} className="w-full px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium">
                {t('noterTrades.titre')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
