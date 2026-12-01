import storage from './storage'
import { getBearerToken } from './auth'
import { deposerImagePourLecture } from './sync'
import { extraireTrades } from './pilotage-api'
import { capturesALire, enAttente, lotNeuf, noteApresLecture, suiteDuLot, type EtatLot } from './captures-trades'

// La lecture des captures d'une note, lancée par « Approfondir » (1.13.1).
// Elle tourne à côté de l'étude du texte, sans la faire attendre ni échouer :
// l'appelant ne l'attend pas et elle ne jette jamais.
//
// Une image par appel (la fonction Vercel s'arrête à 60 s). Après CHAQUE
// capture, la note fraîche est relue et réenregistrée avec ce qui vient d'être
// lu : fermer le panneau au milieu du lot ne perd aucune lecture payée.

export interface BilanLectureCaptures {
  /** Captures lues pendant ce lot. */
  lues: number
  /** Le lot s'est arrêté avant la fin : quota épuisé (429) ou pas de session. */
  arret: EtatLot['arret']
  /** Trades et relevés en attente sur la note après ce lot. */
  trades: number
  releves: number
}

export async function lireCapturesDeLaNote(
  noteId: string,
  surProgres?: (fait: number, total: number) => void
): Promise<BilanLectureCaptures | null> {
  try {
    const note = await storage.getNote(noteId)
    if (!note) return null
    const aLire = capturesALire(note)
    if (!aLire.length) return null
    if (!(await getBearerToken())) return { lues: 0, arret: 'connexion', trades: 0, releves: 0 }

    const parRef = new Map(aLire.map(m => [m.id, m]))
    let etat = lotNeuf(aLire.map(m => m.id))
    let lues = 0
    surProgres?.(0, aLire.length)
    while (!etat.arret && etat.reste.length) {
      const ref = etat.reste[0]
      const avant = etat.faites.length
      let url: string | null = null
      try { url = await deposerImagePourLecture(parRef.get(ref)?.content ?? '') } catch { url = null }
      if (!url) {
        etat = { ...etat, reste: etat.reste.slice(1), faites: [...etat.faites, { messageRef: ref, trades: [], erreur: 'illisible' }] }
      } else {
        let reponse
        try { reponse = await extraireTrades({ extensionNoteId: noteId, messageRef: ref, url }) } catch { reponse = { status: 0, data: {} } }
        etat = suiteDuLot(etat, ref, reponse)
      }
      const nouvelles = etat.faites.slice(avant)
      if (nouvelles.length) {
        if (!nouvelles[0].erreur) lues += 1
        const fraiche = await storage.getNote(noteId)
        if (fraiche) await storage.saveNote(noteApresLecture(fraiche, nouvelles))
      }
      surProgres?.(etat.faites.length, aLire.length)
    }

    const finale = enAttente(await storage.getNote(noteId))
    return { lues, arret: etat.arret, trades: finale.trades.length, releves: finale.releves.length }
  } catch (e) {
    console.error('[captures]', e)
    return null
  }
}
