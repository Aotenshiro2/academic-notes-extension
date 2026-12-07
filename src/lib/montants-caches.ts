// « Cacher les montants » (coupe-circuit, étape 3, 1.14.5) : pour le partage
// d'écran. Un seul réglage, sur la machine, partagé par le panneau et le plein
// écran. Il masque ce que le CARNET affiche (latent, résultat du jour, perte
// max) ; il ne peut rien sur le graphique de la plateforme ni sur une capture.
import { useEffect, useState } from 'react'

const CLE = 'carnet.montantsCaches'
const SIGNAL = 'carnet:montants-caches'

export function montantsCaches(): boolean {
  try {
    return localStorage.getItem(CLE) === '1'
  } catch {
    return false
  }
}

export function basculerMontantsCaches(): void {
  try {
    localStorage.setItem(CLE, montantsCaches() ? '0' : '1')
  } catch {
    // stockage indisponible : rien à retenir
  }
  window.dispatchEvent(new Event(SIGNAL))
}

/** Le réglage, tenu à jour dans toutes les vues ouvertes. */
export function useMontantsCaches(): boolean {
  const [caches, setCaches] = useState(montantsCaches)
  useEffect(() => {
    const relire = () => setCaches(montantsCaches())
    window.addEventListener(SIGNAL, relire)
    window.addEventListener('storage', relire) // l'autre vue (plein écran)
    return () => {
      window.removeEventListener(SIGNAL, relire)
      window.removeEventListener('storage', relire)
    }
  }, [])
  return caches
}

/** Ce qui s'affiche à la place d'un montant caché. */
export const MONTANT_CACHE = '•••'
