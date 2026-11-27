# État du Carnet du trader (extension)

Mis à jour : 27/11/2026, 1.11.0 envoyée au Chrome Web Store.

## Où on en est

- **Version de `main`** : 1.11.0 (`688e181`, avance rapide depuis `feat/coupe-circuit-lire`), poussée, tag `v1.11.0` posé et poussé.
- **Chrome Web Store** : 1.10.1 en ligne ; **1.11.0 déposée et envoyée en examen le 27/11/2026, état `PENDING_REVIEW`** (go de Brice). Suivre par `python.exe D:\6_Societe\Pilotage\Data-Performance\automations\publier_carnet_store.py --etat`.
- Permissions du manifeste 1.11.0 identiques à celles de la 1.10.1 (comparées champ par champ sur les deux zips).
- Zips : `le-carnet-du-trader-v1.11.0.zip` (Store, sans `key`) à la racine du dépôt et dans `D:\8_Developpement\`, plus `le-carnet-du-trader-v1.11.0.avec-cle.zip` dans `D:\8_Developpement\`.
- Politique de confidentialité en ligne (GitHub Pages) à jour au 27/11/2026, avec le paragraphe sur la lecture de la position.
- Fiche du Store : la justification de `scripting` dans l'onglet « Pratiques de confidentialité » du tableau de bord n'est pas modifiable par l'API ; texte à coller par Brice, voir plus bas.

## Ce que contient la 1.11.0

Le coupe-circuit, étape 1 « Lire » : le panneau du Carnet lit la position ouverte dans TradingView (actif, sens, taille, résultat latent) et la suit toutes les 2 s. Lecture seule, aucun ordre, aucune permission nouvelle.

- Composant : `src/components/PositionsTradingView.tsx`
- Lectures : `src/lib/coupe-circuit/tradingview-interne.ts` (données internes de la page, marche panneau replié) et `tradingview-positions.ts` (tableau affiché, en repli)
- Branchement : `lirePositionsTV()` et `voilePositionsTV()` dans `src/background/service-worker.ts`

## Restés ouverts à la mise en ligne de la 1.11.0 (envoyée sur go de Brice malgré eux)

- [ ] Vérifier les conditions d'utilisation de TradingView sur la lecture de `window.TradingViewApi` (données internes de la page) : pas relues.
- [ ] Tester un future (NQ) et un vrai broker connecté à TradingView : seul EURUSD en Paper Trading a été testé.
- [ ] Décider du voile : garder le bouton « Retirer le voile » ou attendre l'étape 4. Décision pas prise.
- [ ] Fiche du Store (Brice, tableau de bord, onglet « Pratiques de confidentialité », justification de la permission `scripting`) : remplacer le texte par « Extraire le contenu de la page que l'utilisateur capture, joindre sa note dans l'onglet de l'IA qu'il ouvre et, à sa demande, lire sa position ouverte dans la page TradingView (actif, sens, taille, résultat latent) pour l'afficher dans le panneau. Ces informations ne sont ni enregistrées ni envoyées, et l'extension ne passe aucun ordre. » L'API v2 ne lit ni n'écrit ces textes : leur contenu actuel n'a pas été vu.
- [x] Branche fusionnée dans `main`, tag `v1.11.0`, zip envoyé au Chrome Web Store (27/11/2026).
- [ ] Suivre la revue du Store jusqu'à `PUBLISHED` (ou lire le motif d'un refus).
- Outillage : `npm run lint` ne tourne pas (ESLint ne trouve pas la config `@typescript-eslint/recommended`), problème de configuration antérieur à la 1.11.0. Types et 210 tests passent.

## Ensuite

- Mises à jour 1.11.x de l'étape 1 : voir « Reste pour l'étape 1 » dans `docs/coupe-circuit-feuille-de-route.md`.
- Prochain live : étape 2 « Noter » (la fiche du trade s'ouvre quand une position apparaît).

## Où lire la suite

- Feuille de route du coupe-circuit : `docs/coupe-circuit-feuille-de-route.md` (plan, décisions, journal des lives).
- Historique des versions et chantiers : `TODO.md`.
