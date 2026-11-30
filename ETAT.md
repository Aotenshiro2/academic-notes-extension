# État du Carnet du trader (extension)

Mis à jour : 28/11/2026 au soir. 1.11.0 publiée au Chrome Web Store ; ESLint réparé et conditions de TradingView relues (dans `main`, poussé) ; feuille de route du Guide rafraîchie sur la branche `carnet-sac-1128`.

## Où on en est

- **Version de `main`** : 1.11.0 (`688e181`, avance rapide depuis `feat/coupe-circuit-lire`), poussée, tag `v1.11.0` posé et poussé.
- **Chrome Web Store** : **1.11.0 publiée** (état `PUBLISHED`, 100 % des utilisateurs, vu le 28/11/2026). Envoyée en examen le 27/11/2026 sur go de Brice. Suivre par `python.exe D:\6_Societe\Pilotage\Data-Performance\automations\publier_carnet_store.py --etat`.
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

- [x] Conditions d'utilisation de TradingView relues le 28/11/2026 : `docs/tradingview-conditions.md`. §12 (e) vise les extensions distribuées qui lisent des interfaces internes : zone grise, plutôt contre nous. **Brice, 28/11 : on garde la lecture interne telle quelle**, au pire derrière un réglage que le trader active. Les autres façons de lire (flux réseau du broker comme le Jarvis d'Alex, panneau rouvert comme celui de Christine, notifications, latent recalculé) sont comparées dans le même document.
- [ ] Tester un future (NQ) et un vrai broker connecté à TradingView : seul EURUSD en Paper Trading a été testé.
- [ ] Voile : Brice, 28/11 : « ça attendra certainement l'étape 4 ». Rien à faire hors live.
- [ ] Fiche du Store (Brice, tableau de bord, onglet « Pratiques de confidentialité », justification de la permission `scripting`) : remplacer le texte par « Extraire le contenu de la page que l'utilisateur capture, joindre sa note dans l'onglet de l'IA qu'il ouvre et, à sa demande, lire sa position ouverte dans la page TradingView (actif, sens, taille, résultat latent) pour l'afficher dans le panneau. Ces informations ne sont ni enregistrées ni envoyées, et l'extension ne passe aucun ordre. » L'API v2 ne lit ni n'écrit ces textes : leur contenu actuel n'a pas été vu.
- [x] Branche fusionnée dans `main`, tag `v1.11.0`, zip envoyé au Chrome Web Store (27/11/2026).
- [x] Revue du Store : 1.11.0 `PUBLISHED` (vu le 28/11/2026).
- [x] Outillage : `npm run lint` tourne de nouveau (28/11/2026, branche `carnet-outillage-lint`, commit `1ed1712`) : préfixe `plugin:` manquant et `plugin:react` jamais installé, corrigés sans dépendance nouvelle ; imports et fonctions mortes retirés. 0 erreur, 93 avertissements (surtout `any` et dépendances de hooks), plafonnés à 93 dans le script : aucun nouveau ne passe. Types, 210 tests et build passent (Node 22 par nvm).

## Ensuite

- **Branche `carnet-sac-1128`** (worktree `~/Projects/_worktrees/carnet-outillage-lint`, locale, pas poussée) : la feuille de route du Guide à jour au 28/11 (le coupe-circuit en live, les vidéos sans sous-titres, les trades des plateformes, le Journal, tes retours ; FR et EN) et l'analyse des façons de lire. Partira avec la prochaine version. Le worktree a un lien `node_modules` vers celui du dépôt principal, non suivi.
- **« Écouter la vidéo » (pour 1.12.0, sur `carnet-sac-1128`)** : option choisie par Brice le 28/11 (écouter pendant que la vidéo joue, en prévenant l'utilisateur). Menu « + » du panneau ; avertissement au premier usage (« transcrit sur ta machine, rien n'est envoyé ») ; `captureStream` dans la page, aucune permission nouvelle ; tranches de 30 s au plus vers le Whisper de la dictée ; un seul bloc « transcrit à l'écoute » posé dès la première tranche puis réécrit (fermer le panneau ne perd que la tranche en cours). Vérifié le 29/11 de bout en bout dans Edge sans tête (captures `carnet-essais-visuels/captures/ecoute-v8-4-note.png`, `ecoute-v12-*`). Limites : vidéo dans un iframe (Skool, Vimeo intégrés) non écoutée ; langue déduite de `<html lang>` ; pas en plein écran ; vitesse en wasm variable (17 s pour 17 s d'audio, mais 34 à 51 s par tranche dans un autre essai) : ne pas promettre le temps réel sans carte graphique. Détail : rapport `side-session-notes/.../carnet-ecoute-video-rapport.md`.
- **Cours d'origine des notes (pour 1.12.0, même branche, commit `fa91192`)** : demandé par Brice le 30/11 via la conversation Journal, pour le Journal 0.2 (cahier de cours). Au premier bloc d'une note, le Carnet reconnaît une leçon de l'Académie (`aoknowledge.com/academie/<module>/<leçon>`, sans uuid : la page ne l'expose pas, le Journal rapproche par les deux slugs), une classe Skool ou une vidéo YouTube, et envoie un champ optionnel `cours` dans `POST /api/notes`. Posé une fois, jamais réécrit ; absent hors cours (corps de synchro inchangé). Code : `src/lib/cours.ts`, `src/lib/cours-onglet.ts`, `src/lib/storage.ts`, `src/lib/sync.ts`. Testé sur des URL et DOM d'exemple seulement : pas encore essayé sur de vraies pages (Skool `__NEXT_DATA__` supposé), ni le panneau sur les leçons de l'Académie.
- **Dictée sans WebGPU réparée (même branche)** : sur une machine sans WebGPU utilisable, Whisper ne se chargeait pas (WebGPU sans adaptateur, puis passe onnxruntime `QDQSelectorActionTransformer` qui casse le décodeur q8 en wasm). Défaut présent depuis la 1.7.0. Correctif dans `src/workers/whisper-worker.ts` : repli wasm, passe coupée, repli `basic`. Pas encore essayé au micro.
- **Réservé aux lives, on n'y touche pas en coulisse** (décision 5 de la feuille de route) : tout le coupe-circuit, donc les mises à jour 1.11.x de l'étape 1 (préfixe de l'actif, choix de l'onglet, « Ouvre l'onglet Positions »), les étapes 2 à 7, et chaque plateforme de l'étape 5 (Tradovate, TopstepX, MT5 web, TradeLocker, SimpleFX, cTrader web).

- Mises à jour 1.11.x de l'étape 1 : voir « Reste pour l'étape 1 » dans `docs/coupe-circuit-feuille-de-route.md`.
- Prochain live : étape 2 « Noter » (la fiche du trade s'ouvre quand une position apparaît).

## Où lire la suite

- Feuille de route du coupe-circuit : `docs/coupe-circuit-feuille-de-route.md` (plan, décisions, journal des lives).
- Historique des versions et chantiers : `TODO.md`.
