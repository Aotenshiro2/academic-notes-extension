import storage from './storage'
import { getBearerToken } from './auth'
import { deposerImagePourLecture } from './sync'
import { extraireTrades } from './pilotage-api'
import {
  capturesALire, enAttente, lotNeuf, noteApresLecture, suiteDuLot,
  type EtatLot, type ErreurCapture, type ReponseRoute,
} from './captures-trades'

// La lecture des captures d'une note, lancée par « Approfondir » (1.13.1).
// Elle tourne à côté de l'étude du texte, sans la faire attendre ni échouer :
// l'appelant ne l'attend pas et elle ne jette jamais.
//
// Une image par appel (la fonction Vercel s'arrête à 60 s). Après CHAQUE
// capture, la note fraîche est relue et réenregistrée avec ce qui vient d'être
// lu : fermer le panneau au milieu du lot ne perd aucune lecture payée.
//
// 1.13.5 (test de Brice du 03/12 : 5 captures, 2 lues, 2 trades gardés sur 5
// rendus par le serveur) :
// - les écritures passent par storage.modifierNote, une à la fois, avec la
//   carte « Ajouter à la note » ;
// - à la fin, tout le lot est réappliqué sur la note fraîche : une écriture
//   faite ailleurs depuis une copie périmée de la note ne perd plus rien ;
// - le lot ne se tait plus : le bilan dit les captures en échec et pourquoi ;
// - une session absente un instant (jeton en cours de renouvellement) est
//   attendue une fois avant d'arrêter le lot.

export interface BilanLectureCaptures {
  /** Captures à lire au départ. */
  total: number
  /** Captures lues pendant ce lot. */
  lues: number
  /** Le lot s'est arrêté avant la fin : quota épuisé (429), pas de session, ou exception. */
  arret: EtatLot['arret'] | 'exception'
  /** Les captures en échec pendant ce lot, par raison. */
  echecs: Partial<Record<ErreurCapture, number>>
  /** Trades et relevés en attente sur la note après ce lot. */
  trades: number
  releves: number
}

const pause = (ms: number) => new Promise(r => setTimeout(r, ms))

/**
 * 1.13.5 : le dépôt de l'image, avec un essai de plus après 1,5 s. L'essai
 * sans tête du 03/12 a montré qu'un dépôt raté suffit à reproduire le test
 * de Brice (2 captures lues sur 5) : on ne laisse plus filer une capture sur
 * un raté passager.
 */
async function deposerAvecUnEssaiDePlus(ref: string, image: string): Promise<string | null> {
  for (let essai = 0; essai < 2; essai++) {
    if (essai) await new Promise(r => setTimeout(r, 1500))
    try {
      const url = await deposerImagePourLecture(image)
      if (url) return url
    } catch (e) {
      console.warn('[captures] dépôt de l image refusé', ref, e)
    }
  }
  return null
}

async function lireUneCapture(noteId: string, ref: string, url: string): Promise<ReponseRoute> {
  const demande = { extensionNoteId: noteId, messageRef: ref, url }
  try {
    const premiere = await extraireTrades(demande)
    if (premiere && premiere.status !== 401) return premiere
    // Pas de session ou jeton refusé : on attend une fois que le jeton se renouvelle.
    await pause(1500)
    return await extraireTrades(demande)
  } catch {
    return { status: 0, data: {} }
  }
}

export async function lireCapturesDeLaNote(
  noteId: string,
  surProgres?: (fait: number, total: number) => void
): Promise<BilanLectureCaptures | null> {
  let etat: EtatLot | null = null
  let total = 0
  let lues = 0
  let arret: BilanLectureCaptures['arret'] = null
  try {
    const note = await storage.getNote(noteId)
    if (!note) return null
    const aLire = capturesALire(note)
    if (!aLire.length) return null
    total = aLire.length
    if (!(await getBearerToken())) return { total, lues: 0, arret: 'connexion', echecs: {}, trades: 0, releves: 0 }

    const parRef = new Map(aLire.map(m => [m.id, m]))
    etat = lotNeuf(aLire.map(m => m.id))
    surProgres?.(0, total)
    while (!etat.arret && etat.reste.length) {
      const ref = etat.reste[0]
      const avant = etat.faites.length
      const url = await deposerAvecUnEssaiDePlus(ref, parRef.get(ref)?.content ?? '')
      if (!url) {
        etat = { ...etat, reste: etat.reste.slice(1), faites: [...etat.faites, { messageRef: ref, trades: [], erreur: 'illisible' }] }
      } else {
        etat = suiteDuLot(etat, ref, await lireUneCapture(noteId, ref, url))
      }
      const nouvelles = etat.faites.slice(avant)
      if (nouvelles.length) {
        if (nouvelles[0].erreur) console.warn('[captures] capture en échec', ref, nouvelles[0].erreur)
        else lues += 1
        await storage.modifierNote(noteId, fraiche => noteApresLecture(fraiche, nouvelles))
      }
      surProgres?.(etat.faites.length, total)
    }
    arret = etat.arret
  } catch (e) {
    console.error('[captures] lot interrompu', e)
    arret = 'exception'
  }

  // La réconciliation : tout le lot réappliqué sur la note fraîche (sans doublon).
  const faites = etat?.faites ?? []
  try {
    if (faites.length) await storage.modifierNote(noteId, fraiche => noteApresLecture(fraiche, faites))
  } catch (e) {
    console.error('[captures] réconciliation impossible', e)
  }

  const echecs: BilanLectureCaptures['echecs'] = {}
  for (const f of faites) if (f.erreur) echecs[f.erreur] = (echecs[f.erreur] ?? 0) + 1
  let finale = { trades: [] as unknown[], releves: [] as unknown[] }
  try { finale = enAttente(await storage.getNote(noteId)) } catch { /* bilan sans l attente */ }
  return { total, lues, arret, echecs, trades: finale.trades.length, releves: finale.releves.length }
}
