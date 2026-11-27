# État du Carnet du trader (extension)

Mis à jour : 27/11/2026, fin du live « IA Dev » sur le coupe-circuit.

## Où on en est

- **Version de `main`** : 1.10.1. La version réellement en ligne sur le Chrome Web Store est à vérifier dans le tableau de bord du Store.
- **Version prête, pas en ligne** : **1.11.0**, sur la branche `feat/coupe-circuit-lire`. Rien n'est poussé, rien n'est publié. Mise en ligne : go de Brice.
- Le zip `le-carnet-du-trader-v1.11.0.zip` est à la racine du dépôt.

## Ce que contient la 1.11.0

Le coupe-circuit, étape 1 « Lire » : le panneau du Carnet lit la position ouverte dans TradingView (actif, sens, taille, résultat latent) et la suit toutes les 2 s. Lecture seule, aucun ordre, aucune permission nouvelle.

- Composant : `src/components/PositionsTradingView.tsx`
- Lectures : `src/lib/coupe-circuit/tradingview-interne.ts` (données internes de la page, marche panneau replié) et `tradingview-positions.ts` (tableau affiché, en repli)
- Branchement : `lirePositionsTV()` et `voilePositionsTV()` dans `src/background/service-worker.ts`

## Avant de mettre en ligne

- [ ] Vérifier les conditions d'utilisation de TradingView sur la lecture des données internes de la page.
- [ ] Tester un future (NQ) et un vrai broker connecté à TradingView : seul EURUSD en Paper Trading a été testé.
- [ ] Décider du voile : garder le bouton « Retirer le voile » ou attendre l'étape 4.
- [ ] Pousser la branche, la fusionner dans `main`, poser le tag `v1.11.0`, envoyer le zip au Chrome Web Store.

## Ensuite

- Mises à jour 1.11.x de l'étape 1 : voir « Reste pour l'étape 1 » dans `docs/coupe-circuit-feuille-de-route.md`.
- Prochain live : étape 2 « Noter » (la fiche du trade s'ouvre quand une position apparaît).

## Où lire la suite

- Feuille de route du coupe-circuit : `docs/coupe-circuit-feuille-de-route.md` (plan, décisions, journal des lives).
- Historique des versions et chantiers : `TODO.md`.
