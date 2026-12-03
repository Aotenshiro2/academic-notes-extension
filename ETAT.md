# État du Carnet du trader (extension)

Mis à jour : 03/12/2026 au soir, après le live « IA Dev ». 1.13.4 sur `main`, taguée, poussée ; PAS envoyée au Chrome Web Store.

> **03/12/2026 au soir : 1.13.4 sur `main`** sur go de Brice (« Oui, livre tout »). `main` = `7dda729` (avance rapide depuis `feat/coupe-circuit-noter`), tag `v1.13.4`, branche, `main` et tag poussés. `main` reçoit d'un coup les 1.13.1, 1.13.2, 1.13.3 (branche `carnet-captures-approfondir`, jusque-là locale) et la 1.13.4 du live. Zip Store `le-carnet-du-trader-v1.13.4.zip` à la racine du dépôt (sans `key`, 41 fichiers, ignoré par git) ; pas de copie `avec-cle` ni dans `D:\8_Developpement\` cette fois. **Rien n'est envoyé au Chrome Web Store** : la 1.13.0 y reste la dernière envoyée. Avant l'envoi : compléter la justification de `scripting` sur la fiche (la position lue est enregistrée dans la note), et savoir que les 1.13.1 à 1.13.3 n'ont été essayées dans un vrai Chrome que par l'usage de Brice pendant le live.

> **03/12/2026 : 1.13.6, la bulle propose « Écouter » au démarrage d'une vidéo (#294642)** sur la branche `carnet-ecoute-bulle` (worktree `~/Projects/_worktrees/carnet-ecoute-bulle`, partie de `carnet-captures-lot` `e8aa6c8`, la 1.13.5). Pas poussée, pas fusionnée, rien au Store. Numéro provisoire : la branche « Détacher » prend la 1.13.7, numérotation à refaire à la fusion. Aucune permission nouvelle. Essai sans tête : `D:\8_Developpement\carnet-essais-visuels\carnet-1135\essai-ecoute-bulle.mjs` (dist `dist-ecoute` par `prep-ecoute.mjs`), journal `essai-ecoute-bulle.log`, captures `captures\ecoute-bulle-*`.

> **03/12/2026, live : 1.13.4, coupe-circuit étape 2 « Noter »** sur la branche `feat/coupe-circuit-noter` (dépôt principal, partie de `carnet-captures-approfondir` `975c579`, la 1.13.3, dont elle contient donc les commits). Une position apparaît dans TradingView : sa fiche s'ouvre dans la note ouverte (actif, sens, taille, entrée) ; une fiche par position ; une clôture partielle s'ajoute à la fiche ; à la fermeture la fiche se clôt (sortie, gain ou perte) et le cooldown s'ouvre. Détail : `docs/coupe-circuit-feuille-de-route.md`, « Live du 03/12/2026 ». Contrôles (Node 22) : `type-check` OK, `npm test` 281/281, `lint` 0 erreur et 93 avertissements, `build` OK. `dist/` du dépôt principal en 1.13.4 avec sa `key`. **Testé par Brice** sur le Paper Trading (EURUSD et or) : « tout est bon ». **Pas vérifié** : future, vrai broker, renfort, retournement, plein écran (pas branché). **Confidentialité** : la position lue est maintenant enregistrée dans la note et part au Journal avec elle ; Guide et politique mis à jour (3 décembre 2026) ; la justification de `scripting` sur la fiche du Store (texte donné plus bas pour la 1.11.0) ne dit pas encore que la position est enregistrée dans la note : à compléter par Brice avant publication. Permissions du manifeste inchangées. **Signalé pendant le live, hors coupe-circuit** : la lecture des anciens trades sur captures perd des trades (diagnostic dans les notes partagées, `carnet-captures-anciens-trades-diagnostic.md`).

> **01/12/2026, plus tard : 1.13.1 codée** sur la branche `carnet-captures-approfondir` (worktree `~/Projects/_worktrees/carnet-1-13-0`, partie de `main` `169229f`). Rien de poussé, rien au Store. La lecture des captures passe dans « Approfondir » : plus de boutons « Trades des captures » ni « Noter les trades » ; après l'étude, les images jamais lues sont lues (`capturesLues` sur la note, jamais deux lectures payées) ; une carte dans la note pose démo ou réel et « Pas mon trade », rien n'entre sans « Ajouter à la note » ; un relevé y propose l'import de Pilotage. Détail : `docs/captures-en-trades.md`. Contrôles (Node 22) : `type-check` OK, `npm test` 251/251, `lint` 0 erreur et 93 avertissements, `build` OK. `dist/` du dépôt principal en 1.13.1 avec sa `key`. **Pas vérifié** : aucun essai dans un vrai Chrome connecté (lecture réelle, carte, import d'un relevé). « Classer mes trades » passe au Journal (autre session).

> **03/12/2026 : « porte vers le Max » préparée (numérotée 1.13.1 sur sa branche, reprise en **1.13.3** sur `carnet-captures-approfondir` le 03/12), PAS publiée** (brief `D:\7_Agents\briefs\2026-12-03-porte-vers-le-max.md`). Branche locale `carnet-porte-max` (worktree `~/Projects/_worktrees/carnet-porte-max`, partie de `main` `169229f`), commitée, ni poussée ni fusionnée, rien au Chrome Web Store (la 1.13.0 y est en examen). Contenu : « Mon forfait » lit le forfait rendu par le journal (`forfait` de `/api/capture/acces`, aok-base `202497f`) : Libre, Premium payé ou compris, Duo, Carnet Max, Duo Max, équipe ; ligne « Passer au Max » avec le prix (POST `/api/max/achat` avec le jeton) pour tous sauf un Max ; liste des forfaits ; ligne « Soutenir » rendue aux membres passés au Premium ; au quota d'études atteint (Approfondir, mentor), le message porte le bouton « Passer au Max ». Contrôles (Node 22) : type-check OK, 255/255 tests, lint 0 erreur 93 avertissements, build OK. Pas essayé dans un vrai Chrome connecté. Permissions inchangées (seule `version` change). **Tranché par Brice le 03/12** : un paiement abandonné revient sur l'accueil d'aoknowledge.com (`retour: '/'`, accepté par `retourMax` d'aok-base) ; un Libre voit aussi la ligne « Passer au Max ». Le code faisait déjà les deux, rien à changer. Avant de mettre en ligne : go de Brice, fusion dans `main`, tag `v1.13.1`, zip, envoi au Store.

> **01/12/2026 au soir : 1.13.0 envoyée au Chrome Web Store** sur go de Brice (« post la 1.13 sur le store »), état `PENDING_REVIEW`. `main` = `e921881` (avance rapide depuis `carnet-captures-trades`), tag `v1.13.0`, les deux poussés. Permissions identiques à la 1.12.0 (seule `version` change). Zips dans `D:\8_Developpement\` (`le-carnet-du-trader-v1.13.0.zip`, sans `key`, et `.avec-cle.zip`). `dist/` local en 1.13.0. Pas essayé dans un vrai Chrome avant l'envoi.


> **01/12/2026 : 1.13.0 « captures en trades à noter » codée** sur la branche `carnet-captures-trades` (worktree `~/Projects/_worktrees/carnet-1-13-0`, partie de `main` `af2a999`, lien `node_modules` non suivi). Rien de poussé, rien au Store. Contrôles au 01/12 (Node 22) : `type-check` OK, `npm test` 250/250, `lint` 0 erreur et 93 avertissements, `build` OK. Le `dist/` du dépôt principal est en 1.13.0 avec sa `key`. **Pas vérifié** : aucun essai dans un vrai Chrome connecté (lecture réelle par `extraire-trades`, dépôt 2000 px, aperçu, rangement, notation, passage d'un relevé à `TradesDeLaPage`). Les écarts « Pas mon trade » vivent sur la note locale et ne partent pas au Journal. Détail et cases restantes : entrée 1.13.0 de `TODO.md`.

> **30/11/2026 au soir : 1.12.0 envoyée au Chrome Web Store** sur go de Brice (état `PENDING_REVIEW`). `main` = `61243c3` (avance rapide depuis `carnet-sac-1128`), tag `v1.12.0`, les deux poussés. Le `dist/` du dépôt principal (celui que Brice charge en local) est en 1.12.0. Règle de Brice du 30/11 : la version monte dès le début d'un chantier, et ce `dist/` se reconstruit à chaque avancée.


## Version prête, pas en ligne : 1.12.0

Sur la branche `carnet-sac-1128` (worktree `~/Projects/_worktrees/carnet-outillage-lint`), commit `chore(release): 1.12.0`. Rien n'est poussé, rien n'est envoyé au Store.

- Contenu : « Écouter la vidéo » (transcription sur la machine, avertissement au premier usage), dictée réparée sans WebGPU, champ `cours` envoyé au Journal avec la note (Académie, Skool, YouTube), feuille de route du Guide à jour au 28/11, lint réparé. Détail dans `TODO.md` (entrée 1.12.0) et dans « Ensuite » plus bas.
- Version 1.12.0 dans `package.json` et `public/manifest.json`. Guide : entrée 1.12.0 de l'historique (en français, comme tout l'historique) et deux lignes de confidentialité nouvelles, FR et EN (`guide.confidentialite14` et `15`).
- Politique de confidentialité (`docs/privacy-policy.html` et `privacy-policy.html`, identiques) datée du 30 novembre 2026 : écoute vidéo (section 7) et cours d'une note (section 2). À publier sur GitHub Pages avec la fusion.
- **Permissions : identiques à la 1.11.0.** Manifeste du zip Store comparé à celui de `le-carnet-du-trader-v1.11.0.zip` champ par champ (permissions, optionnelles, hôtes, content scripts, ressources web, CSP, oauth2, fond, panneau, commandes) : seule `version` diffère.
- Contrôles au 30/11 (Node 22 par nvm) : `type-check` OK, `npm test` 231/231, `lint` 0 erreur et 93 avertissements, `build` OK (runtime onnx copié dans `dist/ort/`, 8 fichiers).
- Zips dans `D:\8_Developpement\` et à la racine du worktree (ignorés par git) : `le-carnet-du-trader-v1.12.0.zip` (Store, sans `key`, 41 fichiers, `ort/` présent) et `le-carnet-du-trader-v1.12.0.avec-cle.zip`.

Avant de mettre en ligne :

- [ ] Go de Brice.
- [ ] Pousser la branche `carnet-sac-1128`, la fusionner dans `main`.
- [ ] Poser et pousser le tag `v1.12.0`.
- [ ] Envoyer `le-carnet-du-trader-v1.12.0.zip` au Chrome Web Store.
- Pas vérifié (à savoir avant le go, pas bloquant d'office) : l'écoute dans un vrai panneau Chrome, la dictée au micro sur une machine sans WebGPU, le champ `cours` sur de vraies pages Académie, Skool et YouTube.

## Où on en est

- **Version de `main`** : 1.11.0 (`688e181`, avance rapide depuis `feat/coupe-circuit-lire`), poussée, tag `v1.11.0` posé et poussé.
- **1.13.5 sur `main`** (03/12/2026, go de Brice « go all ») : fusion de `carnet-captures-lot`, taguée `v1.13.5` et poussée. Lot de captures en file d'écritures, réconciliation, `captureRef` par trade, bilan des échecs, dépôt d'image réessayé une fois. Dossier de dépôt : `~/Projects/_worktrees/carnet-captures-lot/store/1.13.5/` (LISEZMOI-depot.md).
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

- **Prochain chantier, 1.13.0 : captures de graphiques en trades à noter (toute plateforme)** (idée de Brice du 01/12, relayée par Yume). Cadrage et contrat : `docs/captures-en-trades.md` ; entrée dans `TODO.md`. Démarrage jeudi 03/12 après le reset de la jauge. Version montée au premier commit, `dist/` local à jour après chaque build vert.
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
