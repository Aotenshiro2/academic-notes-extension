// Coupe-circuit : lit les positions dans les données internes de TradingView.
// Pourquoi : panneau des positions replié, le tableau reste dans la page mais
// caché et figé. Ces données-là continuent de vivre (vérifié en live le 27/11/2026).
//
// LECTURE SEULE. Le même objet de TradingView sait aussi fermer une position,
// la retourner, modifier un ordre ou remettre le compte à zéro. On n'appelle ici
// que trois lectures : positions(), orders() (04/12/2026, pour lire le stop et le
// TP de la position) et subscribePL() (avec son unsubscribePL). Aucune fonction
// qui modifie quoi que ce soit, jamais.
//
// Rien de tout cela n'est documenté par TradingView : une mise à jour peut le
// casser. La fonction rend alors null, et le Carnet retombe sur le tableau.

import type { LecturePositions, PositionLue } from './tradingview-positions'

/**
 * Injectée dans l'onglet TradingView, dans le monde de la page (world: 'MAIN').
 * Elle doit rester AUTONOME : aucune variable ni fonction venue de l'extérieur.
 * Rend null si les données internes ne sont pas disponibles.
 */
export async function lirePositionsInternesTradingView(): Promise<LecturePositions | null> {
  try {
    const page = window as any
    const trading = page.TradingViewApi?.trading?.()
    const broker = typeof trading?.activeBroker === 'function' ? trading.activeBroker() : trading?.activeBroker
    if (!broker || typeof broker.positions !== 'function') return null

    const attendre = (ms: number) => new Promise<void>((fin) => setTimeout(fin, ms))

    // positions() peut rester sans réponse si le broker est déconnecté : 1,5 s au plus.
    const brutes = await Promise.race([broker.positions(), attendre(1500).then(() => null)])
    if (!Array.isArray(brutes)) return null
    // TradingView garde un moment les positions fermées, avec une taille à 0.
    const ouvertes = brutes.filter((p: any) => p && typeof p.qty === 'number' && p.qty !== 0)

    // Stop et TP (04/12/2026) : les ordres en attente liés à la position. LECTURE
    // SEULE, 1,5 s au plus comme positions(). Ordres illisibles : on rend les
    // positions sans stop ni TP (et sans `niveauxLus`), jamais une erreur.
    let ordres: any[] | null = null
    if (ouvertes.length && typeof broker.orders === 'function') {
      try {
        const lus = await Promise.race([broker.orders(), attendre(1500).then(() => null)])
        if (Array.isArray(lus)) ordres = lus
      } catch {
        ordres = null
      }
    }
    const unPrix = (n: unknown): number | undefined =>
      typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : undefined
    // Statuts TradingView : 1 annulé, 2 exécuté, 5 rejeté. Les autres attendent encore.
    const enAttente = (ordres ?? []).filter((o: any) => o && ![1, 2, 5].includes(o.status))
    const niveaux = (p: any): { stop?: number; tp?: number } => {
      // D'abord les ordres rattachés à la position (bracket : parentId = id de la
      // position). Sinon, les ordres en attente du même actif, de sens opposé.
      const lies = enAttente.filter((o: any) => o.parentId != null && String(o.parentId) === String(p.id))
      const sensOppose = p.side === 1 ? -1 : 1
      const candidats = lies.length
        ? lies
        : enAttente.filter((o: any) => o.parentId == null && o.symbol === p.symbol && o.side === sensOppose)
      let stop: number | undefined
      let tp: number | undefined
      for (const o of candidats) {
        // Types TradingView : 1 limite, 2 marché, 3 stop, 4 stop limite, 5 stop suiveur.
        if ((o.type === 3 || o.type === 4 || o.type === 5) && stop === undefined) stop = unPrix(o.stopPrice)
        else if (o.type === 1 && tp === undefined) tp = unPrix(o.limitPrice)
      }
      return { ...(stop !== undefined ? { stop } : {}), ...(tp !== undefined ? { tp } : {}) }
    }

    // Le résultat latent arrive par abonnement. On garde le dernier reçu dans la
    // page, pour ne pas se réabonner à chaque lecture.
    if (!page.__carnetCoupeCircuit || page.__carnetCoupeCircuit.broker !== broker) {
      page.__carnetCoupeCircuit = { broker, resultats: {}, ecoutes: {} }
    }
    const etat = page.__carnetCoupeCircuit as {
      resultats: Record<string, number>
      ecoutes: Record<string, (id: string, resultat: number) => void>
    }
    const canAbonner = typeof broker.subscribePL === 'function' && typeof broker.unsubscribePL === 'function'

    if (canAbonner) {
      const ids = ouvertes.map((p: any) => String(p.id))
      for (const id of Object.keys(etat.ecoutes)) {
        if (ids.includes(id)) continue
        broker.unsubscribePL(id, etat.ecoutes[id]) // position fermée : on arrête d'écouter
        delete etat.ecoutes[id]
        delete etat.resultats[id]
      }
      let nouvelle = false
      for (const id of ids) {
        if (etat.ecoutes[id]) continue
        etat.ecoutes[id] = (_id, resultat) => {
          if (typeof resultat === 'number') etat.resultats[id] = resultat
        }
        broker.subscribePL(id, etat.ecoutes[id])
        nouvelle = true
      }
      // Première lecture d'une position : on laisse jusqu'à 0,8 s au premier résultat.
      for (let i = 0; nouvelle && i < 8 && ids.some((id: string) => etat.resultats[id] === undefined); i++) {
        await attendre(100)
      }
    }

    // La devise n'est pas dans ces données : on la reprend du tableau, même caché.
    const cellule = document.querySelector('table[data-name$="positions-table"] tbody')?.textContent || ''
    const devise = (cellule.match(/\d\s?([A-Z]{3})\b/) || ['', ''])[1]

    const positions: PositionLue[] = ouvertes.map((p: any) => {
      const resultat = etat.resultats[String(p.id)]
      return {
        symbole: String(p.symbol || '').slice(0, 60),
        sens: p.side === 1 ? 'long' : 'short',
        taille: Math.abs(p.qty),
        resultat: typeof resultat === 'number' ? Math.round(resultat * 100) / 100 : null,
        devise,
        ...(typeof p.avgPrice === 'number' && p.avgPrice > 0 ? { prixEntree: p.avgPrice } : {}),
        ...(typeof p.lastPrice === 'number' && p.lastPrice > 0 ? { prixActuel: p.lastPrice } : {}),
        ...(ordres ? { ...niveaux(p), niveauxLus: true } : {}),
      }
    })
    return { ok: true, positions }
  } catch {
    return null
  }
}

/**
 * Le voile du verrou « fermé par défaut » : si le Carnet ne voit plus les
 * positions, il le dit en grand sur TradingView. Injectée dans l'onglet.
 * AUTONOME elle aussi.
 */
export function voileTradingView(v: { poser: boolean; titre: string; texte: string; bouton: string }): void {
  const ID = 'carnet-coupe-circuit-voile'
  const page = window as any
  const actuel = document.getElementById(ID)
  if (!v.poser) {
    actuel?.remove()
    page.__carnetVoileRetire = false // la lecture est revenue : le voile pourra se reposer
    return
  }
  if (actuel || page.__carnetVoileRetire) return
  const voile = document.createElement('div')
  voile.id = ID
  voile.setAttribute('role', 'alertdialog')
  voile.style.cssText =
    'position:fixed;inset:0;z-index:2147483647;background:rgba(10,12,16,.86);display:flex;' +
    'align-items:center;justify-content:center;font-family:system-ui,sans-serif'
  const carte = document.createElement('div')
  carte.style.cssText =
    'max-width:420px;margin:16px;padding:24px;border-radius:12px;background:#171a21;color:#f2f4f7;' +
    'border:1px solid #f0a83a;text-align:center;line-height:1.5'
  const titre = document.createElement('div')
  titre.textContent = v.titre
  titre.style.cssText = 'font-size:18px;font-weight:700;margin-bottom:8px'
  const texte = document.createElement('div')
  texte.textContent = v.texte
  texte.style.cssText = 'font-size:14px;opacity:.85;margin-bottom:16px'
  // Issue de secours : un voile ne doit jamais empêcher de gérer une position ouverte.
  const bouton = document.createElement('button')
  bouton.type = 'button'
  bouton.textContent = v.bouton
  bouton.style.cssText =
    'padding:8px 14px;border-radius:8px;border:1px solid #5d6763;background:transparent;color:#f2f4f7;' +
    'font-size:13px;cursor:pointer'
  bouton.addEventListener('click', () => {
    page.__carnetVoileRetire = true
    voile.remove()
  })
  carte.append(titre, texte, bouton)
  voile.append(carte)
  document.documentElement.append(voile)
}
