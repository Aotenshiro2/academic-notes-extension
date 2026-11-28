// Écouter la vidéo (1.12) : côté PANNEAU. L'audio arrive de la page en
// morceaux d'environ une seconde (PCM 16 bits, 16 kHz mono, base64). On le
// regroupe en tranches d'au plus 30 s, la fenêtre native de Whisper, coupées
// dans le passage le plus calme des dernières secondes : un mot n'est jamais
// tranché en deux et rien n'est transcrit deux fois (pas de chevauchement).
// Sans API Chrome : testé sous node --test.

export const FREQUENCE_TRANCHES = 16_000

/** Inverse de encoderPcm16 (ecoute-reechantillonnage.ts, côté page) */
export function decoderPcm16(base64: string): Float32Array {
  const binaire = atob(base64)
  const n = Math.floor(binaire.length / 2)
  const sortie = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let v = binaire.charCodeAt(2 * i) | (binaire.charCodeAt(2 * i + 1) << 8)
    if (v >= 0x8000) v -= 0x10000
    sortie[i] = v < 0 ? v / 0x8000 : v / 0x7fff
  }
  return sortie
}

/** Énergie moyenne (RMS) d'un morceau */
export function rms(x: Float32Array, debut = 0, fin = x.length): number {
  if (fin <= debut) return 0
  let s = 0
  for (let i = debut; i < fin; i++) s += x[i] * x[i]
  return Math.sqrt(s / (fin - debut))
}

/** Une tranche muette n'est pas envoyée à Whisper : sur du silence, il
 *  invente (« Sous-titres réalisés par… »). */
export function estSilencieux(x: Float32Array, seuil = 0.004): boolean {
  return rms(x) < seuil
}

/**
 * Où couper entre `debut` et `fin` : le milieu de la fenêtre de `pas`
 * échantillons la plus calme. À énergie égale, la plus tardive l'emporte
 * (tranches plus longues, donc moins nombreuses).
 */
export function indiceCoupure(x: Float32Array, debut: number, fin: number, pas: number): number {
  let meilleur = fin
  let energieMin = Infinity
  for (let i = debut; i + pas <= fin; i += pas) {
    const e = rms(x, i, i + pas)
    if (e <= energieMin) {
      energieMin = e
      meilleur = i + Math.floor(pas / 2)
    }
  }
  return meilleur
}

export interface OptionsTranches {
  frequence?: number
  /** Durée maximale d'une tranche, en secondes (Whisper : 30) */
  dureeMaxS?: number
  /** Fenêtre, avant la durée maximale, où l'on cherche le passage calme */
  fenetreCoupeS?: number
  /** Finesse de la recherche, en secondes */
  pasAnalyseS?: number
  /** En dessous, le reliquat final est jeté (rien d'intelligible) */
  minimumFinalS?: number
}

export class DecoupeurTranches {
  private tampon: Float32Array = new Float32Array(0)
  private readonly max: number
  private readonly fenetre: number
  private readonly pas: number
  private readonly minimum: number
  readonly frequence: number

  constructor(options: OptionsTranches = {}) {
    this.frequence = options.frequence ?? FREQUENCE_TRANCHES
    this.max = Math.round((options.dureeMaxS ?? 30) * this.frequence)
    this.fenetre = Math.round((options.fenetreCoupeS ?? 4) * this.frequence)
    this.pas = Math.max(1, Math.round((options.pasAnalyseS ?? 0.1) * this.frequence))
    this.minimum = Math.round((options.minimumFinalS ?? 0.5) * this.frequence)
  }

  /** Secondes d'audio en attente d'une tranche */
  get enAttenteS(): number {
    return this.tampon.length / this.frequence
  }

  /** Ajoute un morceau ; rend les tranches complètes (souvent aucune) */
  pousser(morceau: Float32Array): Float32Array[] {
    const neuf = new Float32Array(this.tampon.length + morceau.length)
    neuf.set(this.tampon, 0)
    neuf.set(morceau, this.tampon.length)
    this.tampon = neuf

    const pretes: Float32Array[] = []
    while (this.tampon.length >= this.max) {
      const coupe = indiceCoupure(this.tampon, Math.max(1, this.max - this.fenetre), this.max, this.pas)
      pretes.push(this.tampon.slice(0, coupe))
      this.tampon = this.tampon.slice(coupe)
    }
    return pretes
  }

  /** Fin d'écoute : la dernière tranche, ou null s'il ne reste presque rien */
  vider(): Float32Array | null {
    const reste = this.tampon
    this.tampon = new Float32Array(0)
    return reste.length >= this.minimum ? reste : null
  }
}

// Phrases que Whisper produit sur du silence ou de la musique, apprises de
// ses données d'entraînement (sous-titres amateurs). Jamais dites dans une
// vidéo de trading : on les retire.
const HALLUCINATIONS = [
  /sous-titres? (réalisés? )?(par|de) la communauté d'amara\.org\.?/gi,
  /sous-titrage (st'? ?501|société radio-canada)\.?/gi,
  /merci d'avoir regardé (cette vidéo)?\s*[.!]?/gi,
  /thanks? (you )?for watching[.!]?/gi,
]

export function nettoyerTexte(texte: string): string {
  let t = texte
  for (const motif of HALLUCINATIONS) t = t.replace(motif, ' ')
  return t.replace(/\s+/g, ' ').trim()
}

function echapper(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Le bloc posé dans la note : en tête le titre de la page et la mention
 * (« transcrit à l'écoute »), puis un paragraphe par tranche transcrite.
 * Rend '' quand il n'y a aucun texte.
 */
export function blocTranscription(titre: string, mention: string, morceaux: string[]): string {
  const paragraphes = morceaux.map(nettoyerTexte).filter(Boolean)
  if (paragraphes.length === 0) return ''
  const tete = `<p><strong>${echapper(titre.trim() || 'Vidéo')}</strong> (${echapper(mention)})</p>`
  return tete + paragraphes.map(p => `<p>${echapper(p)}</p>`).join('')
}
