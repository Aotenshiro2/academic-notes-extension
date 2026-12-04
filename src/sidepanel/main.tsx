import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary, { installUnhandledRejectionLogger } from '@/components/ErrorBoundary'
import { appliquerAffichageSecours } from '@/lib/affichage-secours'
import { installerCaptureErreurs } from '@/lib/diagnostic-traces'
import { modePage } from '@/lib/onglet-cible'
import { signalerPanneauOuvert } from '@/lib/presence-panneau'
import './index.css'

// 1.13.9 : l'apparence se lit dans l'adresse ; le compact (popup d'action)
// fixe sa taille, le superposé remplit son cadre (lib/apparence.ts).
document.documentElement.classList.add(`apparence-${modePage()}`)
// 1.13.9, retouche (#294768) : le panneau latéral se déclare ouvert, l'icône pourra le refermer
if (modePage() === 'panneau') void signalerPanneauOuvert()

installUnhandledRejectionLogger()
// 1.8.14 : l'anneau des erreurs du diagnostic, et l'affichage de secours posé avant le premier rendu.
installerCaptureErreurs('panneau')
appliquerAffichageSecours()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)
