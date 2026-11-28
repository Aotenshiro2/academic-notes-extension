// Écouter la vidéo (1.12) : côté PAGE. Le son de la balise <video> arrive au
// rythme de la carte son (44,1 ou 48 kHz, souvent stéréo) ; Whisper veut du
// 16 kHz mono. Ce module fait la conversion au fil de l'eau, sans API Chrome
// ni Web Audio, pour être testé sous node --test.
//
// IMPORTANT : importé par le SEUL content script (qui le fond dans son
// fichier, voir la mise en garde en tête de content-script.ts). Le panneau
// n'en importe rien : il a son pendant dans ecoute-tranches.ts.

export const FREQUENCE_WHISPER = 16_000

/** Moyenne des canaux : stéréo (ou plus) vers mono */
export function versMono(canaux: ArrayLike<number>[]): Float32Array {
  if (canaux.length === 0) return new Float32Array(0)
  const n = canaux[0].length
  const sortie = new Float32Array(n)
  if (canaux.length === 1) {
    for (let i = 0; i < n; i++) sortie[i] = canaux[0][i]
    return sortie
  }
  for (let i = 0; i < n; i++) {
    let s = 0
    for (const c of canaux) s += c[i]
    sortie[i] = s / canaux.length
  }
  return sortie
}

/**
 * Rééchantillonnage en continu par moyenne sur fenêtre (filtre « boîte ») :
 * chaque échantillon de sortie est la moyenne exacte, pondérée aux bords, du
 * signal source sur l'intervalle de temps qu'il couvre. C'est un passe-bas
 * grossier mais suffisant pour de la voix, et il ne perd ni ne duplique rien
 * entre deux morceaux successifs : l'état (reste et position fractionnaire)
 * passe d'un appel à l'autre.
 */
export class Reechantillonneur {
  private readonly pas: number
  private reste: Float32Array = new Float32Array(0)
  // Positions ABSOLUES (depuis le début de l'écoute) : la position de la
  // n-ième sortie vaut n × pas, recalculée et jamais cumulée, donc aucune
  // dérive d'arrondi sur une heure de vidéo, quel que soit le découpage.
  private produits = 0
  private base = 0

  constructor(frequenceSource: number, frequenceCible: number = FREQUENCE_WHISPER) {
    if (!(frequenceSource > 0) || !(frequenceCible > 0)) throw new Error('Fréquence invalide')
    this.pas = frequenceSource / frequenceCible
  }

  pousser(entree: ArrayLike<number>): Float32Array {
    const buf = new Float32Array(this.reste.length + entree.length)
    buf.set(this.reste, 0)
    for (let i = 0; i < entree.length; i++) buf[this.reste.length + i] = entree[i]

    const r = this.pas
    const sortie: number[] = []
    let a = this.produits * r - this.base
    while ((this.produits + 1) * r - this.base <= buf.length) {
      const b = (this.produits + 1) * r - this.base
      const i0 = Math.floor(a)
      const i1 = Math.floor(b)
      let s: number
      if (i0 === i1) {
        s = buf[i0] * (b - a)
      } else {
        s = buf[i0] * (i0 + 1 - a)
        for (let k = i0 + 1; k < i1; k++) s += buf[k]
        if (b > i1) s += buf[i1] * (b - i1)
      }
      sortie.push(s / r)
      this.produits++
      a = b
    }
    const coupe = Math.max(0, Math.min(Math.floor(a), buf.length))
    this.reste = buf.slice(coupe)
    this.base += coupe
    return Float32Array.from(sortie)
  }
}

/** Float32 [-1, 1] vers PCM 16 bits petit-boutiste, en base64 : c'est ce qui
 *  traverse le port vers le panneau (les messages d'extension sont du JSON). */
export function encoderPcm16(echantillons: Float32Array): string {
  const octets = new Uint8Array(echantillons.length * 2)
  const vue = new DataView(octets.buffer)
  for (let i = 0; i < echantillons.length; i++) {
    const v = Math.max(-1, Math.min(1, echantillons[i]))
    vue.setInt16(i * 2, Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), true)
  }
  let binaire = ''
  const BLOC = 0x8000
  for (let i = 0; i < octets.length; i += BLOC) {
    binaire += String.fromCharCode(...octets.subarray(i, i + BLOC))
  }
  return btoa(binaire)
}
