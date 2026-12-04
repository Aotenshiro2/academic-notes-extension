// Une capture à chaque action sur la position lue dans TradingView (04/12/2026) :
// quelle action, quelle légende sous l'image, et l'anti-rafale du stop et du TP.
// Règles pures : aucune API du navigateur, rien n'est écrit ici.
import type { ChangementNiveau } from './suivi-positions'
import type { PositionLue } from './tradingview-positions'

export type ActionPosition =
  | { genre: 'ouverture' }
  | { genre: 'renfort' | 'partielle'; avant: number; apres: number }
  | { genre: 'stop' | 'tp'; avant?: number; apres?: number }
  | { genre: 'cloture'; resultat: number | null; devise: string }

export type GenreAction = ActionPosition['genre']

/** Glisser un stop sur le graphique donne plusieurs valeurs de suite : on
 *  attend 1,5 s sans changement avant de capturer. */
export const STABILITE_NIVEAU_MS = 1500

/** La taille a changé : renfort si elle monte, clôture partielle si elle baisse. */
export function actionTaille(avant: PositionLue, maintenant: PositionLue): ActionPosition {
  return {
    genre: maintenant.taille > avant.taille ? 'renfort' : 'partielle',
    avant: avant.taille,
    apres: maintenant.taille,
  }
}

export function actionNiveau(c: ChangementNiveau): ActionPosition {
  return { genre: c.genre, avant: c.avant, apres: c.apres }
}

/** Ouverture et clôture gardent le champ `auto` des captures de trade (1.8.13). */
export function autoDeLAction(a: ActionPosition): 'lancement' | 'cloture' | undefined {
  if (a.genre === 'ouverture') return 'lancement'
  if (a.genre === 'cloture') return 'cloture'
  return undefined
}

/**
 * L'anti-rafale : un stop (ou un TP) qui bouge plusieurs fois de suite ne
 * donne qu'UNE action, de la valeur d'avant la rafale à la valeur finale,
 * rendue une fois la valeur stable depuis `stabiliteMs`. Un aller-retour
 * (valeur finale = valeur de départ) ne rend rien.
 */
export function creerAntiRafale(stabiliteMs: number = STABILITE_NIVEAU_MS) {
  const enAttente = new Map<string, { changement: ChangementNiveau; depuis: number }>()
  const utile = (c: ChangementNiveau) => c.avant !== c.apres
  return {
    signaler(c: ChangementNiveau, maintenant: number): void {
      const k = `${c.cle}|${c.genre}`
      const deja = enAttente.get(k)
      enAttente.set(k, { changement: { ...c, avant: deja ? deja.changement.avant : c.avant }, depuis: maintenant })
    },
    /** Les changements stables, retirés de l'attente. */
    mures(maintenant: number): ChangementNiveau[] {
      const prets: ChangementNiveau[] = []
      for (const [k, v] of enAttente) {
        if (maintenant - v.depuis < stabiliteMs) continue
        enAttente.delete(k)
        if (utile(v.changement)) prets.push(v.changement)
      }
      return prets
    },
    /** La position s'est fermée : tout ce qui attendait pour elle sort tout de suite. */
    vider(cle: string): ChangementNiveau[] {
      const prets: ChangementNiveau[] = []
      for (const [k, v] of enAttente) {
        if (v.changement.cle !== cle) continue
        enAttente.delete(k)
        if (utile(v.changement)) prets.push(v.changement)
      }
      return prets
    },
    get enAttente(): number {
      return enAttente.size
    },
  }
}

type Langue = 'fr' | 'en'

const MOTS = {
  fr: {
    ouverture: 'Position ouverte', renfort: 'Position ajoutée', partielle: 'Clôture partielle', cloture: 'Position clôturée',
    stopPose: 'Stop posé', stopRetire: 'Stop retiré', stopDeplace: 'Stop déplacé',
    tpPose: 'TP posé', tpRetire: 'TP retiré', tpModifie: 'TP modifié', sep: ' : ',
  },
  en: {
    ouverture: 'Position opened', renfort: 'Position added', partielle: 'Partial close', cloture: 'Position closed',
    stopPose: 'Stop set', stopRetire: 'Stop removed', stopDeplace: 'Stop moved',
    tpPose: 'TP set', tpRetire: 'TP removed', tpModifie: 'TP changed', sep: ': ',
  },
} as const

/** 27150 devient « 27 150 » (espace simple), 1.0845 « 1,0845 » en français. */
export function nombreLisible(n: number, langue: Langue = 'fr', decimalesMax = 8): string {
  return n
    .toLocaleString(langue === 'en' ? 'en-US' : 'fr-FR', { maximumFractionDigits: decimalesMax })
    .replace(/[  ]/g, ' ')
}

/** « Stop déplacé : 27 150 → 27 180 », « Position clôturée : +120 USD »… */
export function texteAction(a: ActionPosition, langue: Langue = 'fr'): string {
  const m = MOTS[langue]
  const n = (x: number) => nombreLisible(x, langue)
  switch (a.genre) {
    case 'ouverture':
      return m.ouverture
    case 'renfort':
    case 'partielle':
      return `${m[a.genre]}${m.sep}${n(a.avant)} → ${n(a.apres)}`
    case 'stop':
    case 'tp': {
      const [pose, retire, change] = a.genre === 'stop'
        ? [m.stopPose, m.stopRetire, m.stopDeplace]
        : [m.tpPose, m.tpRetire, m.tpModifie]
      if (a.avant == null && a.apres != null) return `${pose}${m.sep}${n(a.apres)}`
      if (a.avant != null && a.apres == null) return `${retire}${m.sep}${n(a.avant)}`
      if (a.avant != null && a.apres != null) return `${change}${m.sep}${n(a.avant)} → ${n(a.apres)}`
      return change
    }
    case 'cloture': {
      if (a.resultat == null || !Number.isFinite(a.resultat)) return m.cloture
      const signe = a.resultat > 0 ? '+' : a.resultat < 0 ? '-' : ''
      const devise = a.devise ? ` ${a.devise}` : ''
      return `${m.cloture}${m.sep}${signe}${nombreLisible(Math.abs(a.resultat), langue, 2)}${devise}`
    }
  }
}

/** Le texte sous l'image : l'action, puis l'heure (« Stop déplacé : 27 150 → 27 180, 15:32 »). */
export function legendeActionPosition(a: ActionPosition, heure: string, langue: Langue = 'fr'): string {
  return heure ? `${texteAction(a, langue)}, ${heure}` : texteAction(a, langue)
}
