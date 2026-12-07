# Coupe-circuit dans le Carnet : feuille de route

<!-- ontologie: id=doc-coupe-circuit-feuille-de-route; statut=actif; concerne=extension,produit,mental-game -->

> Posée le 20/11/2026 après la démo du live. Brice développe cette fonction en live, devant les élèves, une étape par live. Ce document sert de fil : on le met à jour à la fin de chaque live.
>
> **Où on en est (07/12/2026) : étape 3 « Compter » faite**, codée, testée et validée par Brice en live sur le Paper Trading, en 1.14.5 sur la branche `feat/coupe-circuit-compter` (partie de `main`). Le Carnet compte la journée et prévient, il ne bloque rien. Prochaine : étape 4 « Bloquer ». Détail dans « Journal des lives », en bas ; les idées du live sont dans « Idées notées pendant les lives ».
>
> **Avant (03/12/2026) : étape 2 « Noter » faite**, codée et testée par Brice en live sur le Paper Trading, en 1.13.4 sur la branche `feat/coupe-circuit-noter` (partie de la 1.13.3 de `carnet-captures-approfondir`). Prochaine : étape 3 « Compter ». Détail dans « Journal des lives », en bas ; l'état de la livraison est dans `ETAT.md`.
>
> **Avant (27/11/2026) : étape 1 « Lire » faite**, livrée en 1.11.0 : fusionnée dans `main`, tag `v1.11.0`, envoyée au Chrome Web Store le 27/11/2026 (en examen, `PENDING_REVIEW` ; la 1.10.1 reste en ligne jusqu'à l'accord). Prochaine : étape 2 « Noter ». Détail dans « Journal des lives », en bas.

## L'idée en une phrase

Le Carnet lit les positions du trader dans sa plateforme, compte ses trades du jour, et quand une de SES règles saute, il **coupe** : il ferme les positions et bloque la plateforme jusqu'à la reprise.

## Décisions de Brice (20/11/2026)

1. **Couper, jamais lancer.** L'outil ferme des positions. Il n'ouvre jamais de trade et ne passe aucun ordre d'entrée.
2. **Dans le Carnet**, pas une extension à part. Le Carnet est le produit d'appel : la fonction doit marcher sans compte et sans réglage compliqué.
3. **Aucune API, aucun Composio, aucune IA.** Tout se lit dans la page ouverte par l'élève. Coût nul pour lui et pour nous.
4. **Jarvis maison à venir.** AOK bâtira son propre agent de bureau, qui surveillera aussi ce qui se passe sur la machine (applis hors navigateur) et alimentera la base AOK. Le coupe-circuit du Carnet couvre le navigateur ; ses événements doivent être écrits dans un format que la base pourra recevoir plus tard (voir « Données »).
5. **Développement en live seulement.** Pas de code d'avance en coulisse, sauf accord de Brice.

## Comment ça s'intègre au Carnet

| Besoin | Ce qui existe déjà | Ce qu'on ajoute |
|---|---|---|
| Poser ses règles | `NoteWarmup` (warmup de séance), `WarmupCard.tsx` | Un bloc « Mes limites du jour » dans le warmup : perte max, nombre de trades, pause après une perte |
| Voir où j'en suis | Panneau latéral | Une ligne d'état : trades du jour, résultat, prochaine limite |
| Lire la plateforme | `src/lib/smart-capture/strategies/` (tradingview, tradovate, topstep, topstepx, simplefx) et le lecteur de tableaux générique de `simplefx.ts` | Une fonction « lire les positions » par plateforme, sur le même modèle |
| Garder la trace du trade | Fiche de trade dans la note | La fiche s'ouvre toute seule dans la note quand une position apparaît (c'est une fiche, pas un ordre) |
| Reprendre après une coupure | `TradeCooldown` (émotion, erreur, leçon), `CooldownPopover.tsx` | La reprise passe par le cooldown rempli, après la minuterie |
| Bloquer | Content script déjà présent sur toutes les pages | Un voile posé sur la plateforme par le content script |
| Décider | rien | Le moteur de règles de la démo (`core.js`, sans API du navigateur), porté en TypeScript |

**Pourquoi un voile et pas `declarativeNetRequest` :** ajouter une permission au manifeste désactive l'extension chez tous les utilisateurs jusqu'à ce qu'ils l'acceptent. Le voile ne demande aucune permission nouvelle. À vérifier le jour venu : `declarativeNetRequestWithHostAccess` serait sans avertissement.

**Ce qu'on reprend de la démo** (`D:\8_Developpement\coupe-circuit\`, hors dépôt) : le moteur de règles, les sélecteurs TradingView vérifiés sur le Paper Trading (`table[data-name$="positions-table"]`, `tr[data-row-id]`, `button[data-name="close-settings-cell-button"]`, dialogue `[data-name="trading-partial-closing-dialog"]`, compte `[data-qa-id="account-selector"]`), la règle « durcir tout de suite, assouplir demain », les règles qui valent pour la personne et pas pour un compte.

## Plateformes : ce que les élèves utilisent vraiment

Relevé du 20/11/2026 dans le Live Club (Telegram, lecture seule, messages de 05/2026 à 11/2026). Le chiffre est le nombre de personnes différentes qui citent le nom, hors Brice.

### Prop firms

| Nom | Personnes | Où le trader passe ses ordres |
|---|---|---|
| Apex | 31 | Tradovate, TradingView, Rithmic, NinjaTrader |
| Topstep | 21 | TopstepX (web), TradingView |
| MFFU / MyFundedFutures | 17 et 4 | Tradovate, TradingView |
| Lucid | 16 | Tradovate, TradingView |
| FTMO | 6 | MT5, cTrader, DXtrade |
| Darwinex | 3 | MT5 |
| RaiseFX | 2 | à vérifier |
| Phidias | 2 | à vérifier |
| Bulenox | 2 | Rithmic, NinjaTrader |
| Take Profit Trader, FundedNext, TradeDay, MyForexFunds, WGF | 1 chacun | à vérifier au cas par cas |

La colonne de droite vient de la connaissance générale des prop firms, pas du relevé : à confirmer avec les élèves avant de coder une plateforme.

### Brokers

| Nom | Personnes |
|---|---|
| Tradovate | 20 |
| NinjaTrader | 2 |
| MEXC, Pepperstone, Oanda, Binance, Fortuneo, Revolut | 1 chacun |
| SimpleFX, AMP, XTB, IG, Degiro | cités par Brice seulement |

### Plateformes de passage d'ordres

| Nom | Personnes | Dans le navigateur ? |
|---|---|---|
| TradingView | 18 | oui |
| Edgyx | 15 | oui (partenariat en retrait, plus cité après 10/2026) |
| MT5 | 5 | version web oui, appli de bureau non |
| TradeLocker | 3 | oui |
| Rithmic | 2 | non |
| TopstepX | 1 (Topstep : 21) | oui |
| Tradesea, MT4, cTrader, Quantower | 1 chacun | cTrader web oui, le reste à vérifier |

### Ordre de travail qui en découle

1. **TradingView** : c'est par là que passent Apex, MFFU, Lucid, Topstep et Tradovate pour la plupart des élèves. Une seule lecture couvre l'essentiel.
2. **Tradovate web** (20 personnes).
3. **TopstepX** (Topstep : 21 personnes).
4. **MT5 web, TradeLocker, SimpleFX, cTrader web** : à faire avec le lecteur de tableaux générique.
5. **Hors navigateur** (NinjaTrader, Rithmic, Quantower, MT4 et MT5 de bureau) : pas pour le Carnet, c'est le terrain du futur Jarvis maison. En attendant : saisie manuelle du trade.

### Limites du relevé

- Seul le Live Club a été fouillé (97 membres). « Pot De Trader - AoK » a été regardé aussi : rien d'utile.
- La recherche part d'une liste d'environ 200 noms connus, plus une passe sur les mots à majuscule. Un nom inconnu écrit en minuscules a pu passer à côté.
- Citer un nom ne veut pas dire l'utiliser. Les noms courts (Apex, Raise, IG) peuvent être comptés à tort.
- « Rise » et « Plane » ressortent : ce sont les services de paiement des payouts, pas des plateformes de trading.
- Brice, 20/11 : compté à tort ou pas, peu importe. La liste sert à reconnaître la plateforme pour ouvrir la note au bon moment ou suivre les trades. Pas de sondage, la liste suffit. Pour une plateforme absente, l'élève passe par les fonctions du Carnet prévues pour le backlog (saisie après coup).

## Onglet TradingView pas au premier plan

Question de Brice (20/11) : un trade est pris sur TradingView mais l'onglet n'est pas actif, on fait comment ?

Trois cas, du plus simple au plus gênant :

1. **TradingView dans sa propre fenêtre, visible** (cas courant en trading, même si on clique ailleurs) : rien ne change, la lecture tourne à pleine vitesse.
2. **Onglet caché derrière un autre onglet.** Le script du Carnet continue de tourner dans la page. Chrome ralentit seulement les minuteries (une par seconde, puis une par minute après quelques minutes). Parade : ne pas lire par minuterie mais par `MutationObserver` sur le tableau des positions, qui se déclenche dès que la page change, onglet caché ou non. À VÉRIFIER en live : que TradingView met bien son tableau à jour quand l'onglet est caché (s'il attend le retour à l'écran pour redessiner, on ne verra le trade qu'au retour).
3. **Onglet endormi ou déchargé par Chrome** (économiseur de mémoire) : plus rien ne tourne. Parades : le Carnet demande à Chrome de ne pas décharger cet onglet (`chrome.tabs.update(id, { autoDiscardable: false })`, permission `tabs` déjà présente), et le service worker réveille la lecture par `chrome.alarms` (toutes les 30 s au mieux).

Dans tous les cas, un filet : **au retour sur l'onglet, le Carnet relit le tableau et rattrape** (position apparue, disparue, taille changée depuis la dernière lecture). Le trade est alors noté avec retard, et son résultat peut manquer s'il s'est ouvert et fermé entièrement pendant l'absence : la fiche le dit (« lu au retour ») et l'élève complète.

Ce qui reste hors de portée du navigateur (trade pris sur le téléphone, sur l'appli de bureau, navigateur fermé) : saisie après coup aujourd'hui, Jarvis maison demain.

Conséquence pour le blocage : une coupure décidée pendant que l'onglet est caché s'applique quand même (le voile se pose sans que l'onglet soit visible) ; la fermeture des positions par clic dans la page est à vérifier onglet caché.

## Le plan, un live par étape

Chaque étape se montre à l'écran et sert seule, même si la suivante n'arrive jamais.

1. **Lire.** ✅ Fait le 27/11/2026 (1.11.0). Le panneau du Carnet affiche la position ouverte dans TradingView (actif, sens, taille, résultat latent). Rien d'autre.
2. **Noter.** ✅ Fait le 03/12/2026 (1.13.4). Une position apparaît : sa fiche s'ouvre dans la note. Elle disparaît : la fiche se clôt et le cooldown est proposé. Une fiche par position, clôtures partielles notées.
3. **Compter.** ✅ Fait le 07/12/2026 (1.14.5). Les limites du jour se posent dans le warmup (perte max, trades max, pertes d'affilée) et peuvent être actées. Le panneau compte les trades et le résultat du jour, trades clos et position en cours. Mode témoin : il prévient, il ne bloque pas. « Cacher les montants » pour le partage d'écran.
4. **Bloquer.** Une limite saute : voile sur la plateforme, minuterie, reprise par le cooldown rempli. À régler avant : la lecture en tâche de fond (panneau fermé), et les limites actées qui deviennent un vrai verrou.
5. **Élargir.** Une plateforme par live, dans l'ordre ci-dessus.
6. **Couper.** Fermeture des positions quand une règle saute, puis les détections fines (taille augmentée après une perte, changement de compte après une perte).
7. **Relier.** Règles attachées au compte AOK, chiffres de discipline vers le Journal et la base.

## Données

- Un trade lu à l'écran reste dans le Carnet (et le Journal pour l'étude). **Il ne va pas dans Pilotage**, qui ne prend que les documents du broker.
- Chaque événement (position vue, trade clos, règle sautée, coupure, reprise) s'écrit avec : date, plateforme, compte affiché, actif, sens, taille, résultat lu, source (`carnet-navigateur`). Le champ source laissera le Jarvis maison écrire les mêmes événements depuis la machine sans doublon.

## Limites connues (vues sur la démo)

- Le résultat lu est le dernier P&L latent avant la fermeture, pas le P&L réalisé exact.
- Il faut l'onglet de la plateforme ouvert. Sur TradingView, le panneau des positions peut rester replié depuis le 27/11 (lecture interne) ; ailleurs, il faudra le tableau visible. Onglet en arrière-plan : voir « Onglet TradingView pas au premier plan ».
- La lecture ne tourne que si le panneau du Carnet est ouvert. Carnet fermé : ni lecture, ni voile. À régler avant l'étape 4 (lecture en tâche de fond).
- Seules les positions du compte affiché peuvent être fermées. Les ordres en attente ne sont pas annulés.
- La fermeture a été vérifiée sur un faux panneau, pas sur un vrai compte. Tradovate réel non testé. Premier essai réel : sur le Paper Trading, par Brice.
- Si la plateforme change son tableau, la lecture tombe : prévoir le message « lecture en panne » et la saisie manuelle.
- Une extension se désactive en deux clics. Le seul verrou impossible à contourner reste la perte max réglée chez le broker ou la prop firm : le dire aux élèves.

## Questions ouvertes pour Brice

- Fermer les positions : pour tous, ou case décochée par défaut.
- ~~Résultat du jour~~ : tranché le 07/12. Il compte les trades clos et la position en cours.
- ~~Perte max en montant ou en trades~~ : tranché le 07/12 avec les élèves. Le montant revient le plus, certains préfèrent les trades : les trois limites sont proposées, chacun remplit celles qu'il veut.
- Les limites restent dans le Carnet (retirées de la synchro vers le Journal) : choix pris pendant le live du 07/12, pas tranché par Brice. À revoir à l'étape 7 « Relier ».
- Le jour repart à minuit, heure locale. À confirmer : minuit, ou l'heure de la session.
- Numéro de version, précision du 07/12 : tant que les ajouts font partie de la même mission, le chiffre du milieu ne monte pas (l'étape 3 est partie en 1.14.5, pas en 1.15.0).
- ~~Numéro de version~~ : tranché le 27/11. La nouvelle fonction fait monter le chiffre du milieu (1.11.0). Ses ajouts et ses correctifs sont des mises à jour classiques (1.11.1, 1.11.2...). Un numéro de test peut servir pendant un live (1.10.2 ce soir-là), il ne sort jamais.
- Le voile de la lecture en panne : garder le bouton « Retirer le voile », ou le remplacer par le vrai blocage de l'étape 4.

## Idées notées pendant les lives (à ne pas coder dans le live où elles arrivent)

- **Panneau des positions replié** (live du 27/11) : replié, TradingView garde le tableau caché et figé. L'étape 1 affiche alors « Déplie le panneau ». L'étiquette de la position sur le graphique (taille, P&L) est dessinée dans le graphique, pas écrite en texte : illisible.
  - Pistes étudiées : (1) garder la dernière lecture en gris avec son heure ; (2) un bouton « Déplier pour moi » qui clique « Open panel » ; (3) lire les données internes de TradingView (objets JavaScript de la page ou messages avec son serveur), qui marchent panneau replié.
  - **Choix de Brice (27/11) : la piste 3.** Raison : c'est un verrou. Si l'élève replie le panneau et que le Carnet perd ses données, le verrou ne protège plus rien. Ça reste « tout se lit dans la page ouverte » : aucune API externe, coût nul.
  - **Codée le 27/11, en fin de live, sur décision de Brice**, avec une piste 4 : « fermé par défaut ». Si plus aucune lecture ne passe après une lecture réussie, un voile se pose sur TradingView. Il garde un bouton pour le retirer : une panne chez nous ne doit pas empêcher de gérer une position ouverte. C'est un morceau de l'étape 4 pris en avance ; le vrai blocage (minuterie, reprise par le cooldown) reste à faire.
  - Autres pistes notées, pas retenues pour l'instant : écouter les notifications d'ordre exécuté de TradingView (ouvertures et fermetures, sans latent) ; recalculer le latent à partir du prix d'entrée et du prix en direct (il faut la valeur du point) ; un onglet sentinelle qui ne sert qu'à lire.
  - Points à garder en tête sur la lecture interne :
    - Lecture seule. On lit l'état interne, on n'appelle jamais une fonction de trading de TradingView.
    - Rien n'est documenté : ça peut casser à chaque mise à jour de TradingView. Garder la lecture du tableau en secours, et le message « lecture en panne ».
    - Il faudra lire dans le monde de la page (`world: 'MAIN'` de `executeScript`), pas dans le monde isolé de l'extension.
    - Vérifier les conditions d'utilisation de TradingView avant de publier.
  - Cas voisin : panneau déplié mais onglet « Orders » ouvert au lieu de « Positions ». Tableau caché aussi : prévoir le message « Ouvre l'onglet Positions » tant que la piste 3 n'est pas là.

- **Captures automatiques** (idée de Brice, rangée avec l'étape 2, pas codée le 03/12) : une capture du graphique à chaque action sur le trade (ouverture, partielle, fermeture), plus les unités de temps qui l'accompagnent. Le lancement à la main d'un trade capture déjà le graphique (`capturerGraphiqueDuTrade`) : la fiche automatique ne le fait pas encore.
- **Hors coupe-circuit, signalé pendant le live du 03/12** : la lecture des anciens trades sur captures par « Approfondir » (1.13.0, 1.13.1) ne ressort pas tout. Sur le test de Brice : 5 captures, environ 11 positions, 5 trades rendus par le serveur, 2 dans la note. Ce n'est pas une idée mais un défaut d'une fonction livrée : il se traite dans la conversation dédiée au Carnet, pas en live. Diagnostic écrit dans les notes partagées des sessions (`carnet-captures-anciens-trades-diagnostic.md`).

### Idées du live du 07/12/2026 (rien de codé)

Brice l'a dit en live : ces idées vont au plan de construction. Aucune n'est décidée dans son détail.

**Autres limites à poser dans le warmup** (aujourd'hui : perte max, trades max, pertes d'affilée)

- **Limite horaire** (Brice) : pas de trade après une heure donnée. Deux variantes à trancher : la position en cours est coupée à l'heure dite, ou seuls les nouveaux trades sont interdits et celui qui est lancé continue. Et son miroir : pas de trade avant mon horaire.
- **Pas de trade avant ma zone** (Brice) : bloqué tant que le prix n'est pas entré dans la zone d'action préparée. Question ouverte : comment la zone se déclare à l'avance, un rectangle sur le graphique ou un prix annoncé.
- **Limites par session** (Brice) : tant de trades pour Londres, tant pour New York, au lieu d'un seul compte pour la journée.
- **Protection des gains** (Alex, déjà dans son Jarvis) : ne pas rendre plus de la moitié des gains encaissés. Exemple donné : +500 puis -250, la journée est bloquée. But : ne pas finir à zéro une journée gagnante, et ne pas tilter ensuite.
- **Objectif de gain du jour** : s'arrêter une fois le gain atteint. Il sort du même compteur.
- **Un trade de plus après un gain** (règle d'Alex) : sa perte max vaut deux trades perdants, mais un stop suivi d'un gain lui rouvre une troisième position. À garder en tête : « trades max » et « pertes d'affilée » ne disent pas la même chose.
- Lisibles avec ce que le Carnet lit déjà : taille max par position, nombre de positions en même temps, actifs autorisés, pause après une perte (le cooldown avec une minuterie ; Brice, en live : le cooldown après chaque trade, « oui, pourquoi pas »).
- Demandent plus : perte max par trade et « pas de position sans stop » (le stop est lu depuis la 1.13.9, il faut la valeur du point), recul depuis le plus haut du jour, limites à la semaine, pas de trade autour d'une annonce (il faut un calendrier).

**Retrouver le bon graphique**

- **Un clic sur un trade ramène à son graphique** (Brice) : le Carnet garde en mémoire le graphique de chaque position, pour naviguer entre ses positions en un clic. « Reste à voir si c'est possible. »
- **La bonne capture à la clôture depuis le panneau** (Brice, test du live) : une position fermée depuis le tableau des positions, alors que le graphique affiche un autre actif, est capturée sur le mauvais graphique. Le Carnet devrait aller chercher le graphique de la position avant de capturer. Écran gardé : notes partagées des sessions, `live-2026-12-07-ecran-fin-de-test.png`.
- Les deux demandent que le Carnet change l'actif affiché dans TradingView. Il change déjà l'unité de temps pour « Capturer mes UT » (mode C). À vérifier avant : ce que disent le Guide, la politique et la fiche du Store sur ce que le Carnet touche dans la page.

**Idées venues du Jarvis d'Alex** (pour le Carnet, et pour le Jarvis maison d'AOK)

- **Analyse HTF obligatoire avant les petites UT** (demande d'un élève, livrée par Alex dans sa bêta le soir même) : sans une capture en journalier et une en H4, impossible de descendre sous le M15, le graphique revient en M15. Seules les captures prises par l'outil comptent, avec une zone de texte pour dire ce qu'on surveille ; le tout va en tête du compte rendu de la position. Le Carnet a déjà les briques : « Capturer mes UT », la routine top-down, la ligne de texte sous chaque UT.
- **Objection de Brice** : l'analyse HTF se fait parfois ailleurs et plus tôt (sur le téléphone, dans les transports). Un blocage strict punit celui qui a fait le travail hors de l'outil.
- **Le téléphone contourne tout** (Alex) : ouvrir TradingView sur le téléphone, passer en M1, prendre la position, l'outil du PC n'y peut rien. Étape future : une appli mobile synchronisée avec le PC, qui bloque les accès en même temps (griser les applis, comme un mode concentration). C'est le terrain du Jarvis maison, pas du Carnet.
- **Jarvis maison** (Brice, en test sur des comptes démo) : il détecte les brokers et les plateformes installés sur la machine. À terme, tout se pilote en parlant au bot, dans une seule fenêtre de conversation.
- **D'autres plateformes** : une élève a demandé TopstepX. C'est déjà l'étape 5 « Élargir ».
- **Rappel du cadre** : un élève aimerait un outil qui documente et trade à sa place. Hors décision 1 : le Carnet peut couper, il ne lance jamais.

**Le panneau**

- **Moins verbeux** (Brice) : « rajouter des fonctionnalités et qu'elles soient un peu invisibles », « faire passer les mêmes messages avec beaucoup moins de mots ». Vaut pour toute la suite du coupe-circuit. Pas de sous-dossiers ni de lignes en plus.
- **Le nom des choses** : le bloc « Ma position TradingView » est une carte.
- **Note de séance panneau fermé** (Brice) : aujourd'hui le Carnet ne capture rien si le panneau est fermé. « Ça pourrait être intéressant de le développer. » Même sujet que la lecture en tâche de fond de l'étape 4.

**Hors coupe-circuit, pour la conversation dédiée au Carnet**

- Le code couleur des UT : reprendre celui que Brice a transmis à ses élèves (monthly, weekly, daily, H4, H1, M15, M5, M3, M1), avec des tons plus doux sur graphique sombre.
- La routine top-down : Brice hésite sur le changement d'UT automatique, qui ne laisse pas le temps d'annoter.
- « Sortir du trade » sur une capture collée pendant qu'une fiche est ouverte, pour qu'« Approfondir » la lise.

## Journal des lives

### Live du 07/12/2026 : étape 3 « Compter »

**Fait**

- Les règles pures dans `src/lib/coupe-circuit/compteur-jour.ts`, avec leurs tests (`tests/compteur-jour.test.ts`, 25 tests) : compter la journée, lire une limite tapée, limites en vigueur, limites atteintes, limites actées, part de la perte max.
- Les limites du jour sur le warmup (`NoteWarmup.limites`) : perte max en montant, trades max, pertes d'affilée. Trois champs dans `WarmupCard`, sous la jauge. « J'acte mes limites » les fige pour la journée.
- Le compteur dans la carte `PositionsTradingView` : trades et résultat du jour, toutes notes confondues (les notes du jour sont relues quand les résumés du panneau changent), face aux limites. Bandeau, bord rouge et un message par jour et par limite.
- « Cacher les montants » (`src/lib/montants-caches.ts`) : un œil dans la carte ; la perte se lit en pourcentage de la perte max ; la perte max du warmup passe en points.
- Les limites sont retirées de la synchro (`collectWarmups` dans `sync.ts`).
- Guide (historique 1.14.5, confidentialité 13) et politique de confidentialité (7 décembre 2026).

**Retours de Brice pendant le live, corrigés et validés**

- A : la note descend jusqu'à la fiche ou la capture ajoutée automatiquement.
- B : la carte se réduit sur une ligne.
- C : la barre de défilement prend les couleurs du Carnet.
- D : « Approfondir » sur une note sans page d'origine (la note de séance) lit directement les captures, sans « pas de source ».
- E : le suivi des positions reprend seul à l'ouverture du panneau, une fois lancé par un clic. Une position déjà suivie retrouve sa fiche dans sa note d'origine.
- F : une fiche ouverte par une position ne se clôt plus quand on quitte la note (`closeActiveTrade`).
- G : la carte tient sur une ligne par défaut.
- H : acter ses limites. Les premières actées tiennent toute la journée, un warmup relancé ne les desserre pas, le warmup acté ne se supprime plus ce jour-là.

**Testé par Brice sur le Paper Trading (EURUSD, USDJPY, EURGBP)** : limites posées et actées, trois positions suivies, « Trades max atteints 3 sur 3 », bandeau rouge, montants cachés, clôtures. Les points 1 à 8 et les retours A à H sont validés.

**Pas testé** : un vrai broker, un future, le plein écran (la carte n'y est pas), le passage de minuit, deux devises, une journée sur plusieurs notes avec des limites actées dans l'une d'elles.

**Défauts vus, pas corrigés**

- **Une position fermée notée « 0 USD » et « BE » alors qu'elle perdait** (EURGBP, environ -168 juste avant). La fiche prend le dernier résultat lu avant la disparition de la position. Hypothèse non vérifiée : TradingView rend un latent à 0 pendant la fermeture. À regarder sur la page avant de corriger. Tant que c'est là, l'issue et le compteur du jour peuvent être faux.
- **Un stop posé n'a pas déclenché de capture**, alors que le TP posé juste après en a déclenché une (début du live). La lecture du stop par les ordres n'avait été essayée que sur un broker simulé.
- **Clôture depuis le tableau des positions** : capture prise sur le graphique affiché, pas sur celui de la position (voir les idées).
- **« Capturer mes UT » refusait de démarrer** après un rechargement de l'extension. Traité hors live par la conversation dédiée (commit `92037e4` sur `main`), pas vérifié sur le TradingView de Brice.
- La fiche EURUSD close à tort avant le retour F est restée close : le compteur du live comptait un trade de trop.

**Ce qu'on a appris**

- Après un rechargement de l'extension, rien ne lisait plus : deux positions sont passées sans fiche. Un suivi qui dépend d'un clic à refaire ne protège pas. Il repart seul maintenant.
- « Quitter la note clôt le trade en cours » est une bonne règle pour un trade lancé à la main, une mauvaise pour une fiche qui suit une position.
- Des limites qu'on peut retoucher à tout moment ne sont pas des limites. Brice a demandé un moment où le réglage est acté, avant même le blocage.
- Montant ou trades : les élèves répondent « montant », mais la limite d'Alex en montant vaut en fait deux trades perdants. Proposer les trois champs évite de choisir à leur place.
- Chaque fonction ajoutée charge le panneau. Brice : moins de mots, des fonctions presque invisibles. La carte tient sur une ligne par défaut.
- Demander « qu'est-ce que tu me proposes » plutôt que dicter la solution : Brice le fait exprès, pour obtenir la bonne pratique.
- La note de séance créée par le Carnet n'a pas de page d'origine : toute fonction qui suppose une page (l'étude) doit prévoir ce cas.
- La version : même mission, même chiffre du milieu.

**Reste pour l'étape 3 (mises à jour suivantes)**

- Corriger le résultat à la fermeture, une fois la cause vue sur la page.
- Une position fermée panneau fermé laisse sa fiche « en cours ».
- Le compteur et la carte dans le plein écran.
- Pré-remplir les limites avec celles de la veille.
- Les clôtures partielles dans le résultat clos.
- Carte réduite : dire la limite atteinte autrement que par le seul bord rouge, sans rallonger le texte.
- « Cacher les montants » ne couvre que la carte et le warmup : les légendes des captures et la fiche dans la note montrent encore les montants.
- La justification de `scripting` sur la fiche du Store : la lecture reprend seule.

### Live du 03/12/2026 : étape 2 « Noter »

**Fait**

- Les règles pures dans `src/lib/coupe-circuit/suivi-positions.ts`, avec leurs tests (`tests/suivi-positions.test.ts`) : comparer deux lectures (ouvertes, fermées, tailles changées), ouvrir la fiche, suivre la taille, clore la fiche.
- `storage.noterPositionOuverte()`, `noterTaillePosition()` et `noterPositionFermee()`. La fiche est un `TradeSegment` de la note, avec un champ `positionLue` (actif, heure vue, heure fermée, dernier résultat lu).
- Le branchement dans `PositionsTradingView.tsx` (panneau latéral seulement) : une file d'écritures, une fiche par position, la note de chaque fiche retenue.
- `CurrentNoteView` reçoit `cooldownDemande` : le cooldown du trade s'ouvre à la fermeture de la position.
- La lecture interne rend aussi le prix moyen d'entrée et le dernier prix (`prixEntree`, `prixActuel`).
- Guide (historique 1.13.4, confidentialité 13) et politique de confidentialité (3 décembre 2026) : la position lue est maintenant enregistrée dans la note, et part au Journal avec elle.

**Testé par Brice sur le Paper Trading (EURUSD et or)** : fiche à l'ouverture, deux positions, clôture partielle, fermeture, cooldown. « Tout est bon » après la correction des trois retours du premier essai (une seule fiche pour deux positions, partielle ignorée, fiche pas complétée à la fermeture).

**Pas testé** : un future, un vrai broker, le renfort d'une position, le retournement long vers short, le repli sur le tableau (sans prix), une fiche lancée à la main puis complétée, le changement de note position ouverte.

**Ce qu'on a appris**

- La fiche de trade et le cooldown existaient : l'étape 2 est surtout un branchement.
- Une lecture en panne ne doit jamais fermer une fiche : seules deux lectures réussies se comparent.
- « Une position à la fois » était un mauvais choix : Brice a ouvert deux positions dès le premier essai.
- Deux fiches ouvertes en même temps : la note n'en prévoyait qu'une. Les blocs ajoutés vont sous la première fiche ouverte, et quitter la note ne clôt que celle-là.
- Le suivi ne démarre qu'au clic sur « Lire ma position » : après un rechargement de l'extension, sans ce clic, rien n'est noté.
- Deux sessions sur le même dépôt : la branche du live est repartie de la 1.13.3 de l'autre session, pour ne pas écraser le `dist` que Brice charge.

**Reste pour l'étape 2 (mises à jour suivantes)**

- Le même branchement dans le plein écran du Carnet.
- Le prix de sortie est le dernier prix lu (2 s au plus), pas le prix d'exécution.
- Le résultat lu est stocké dans la note (`positionLue.resultat`) et part au Journal : à revoir avec « Cacher les montants » de l'étape 3.
- Démarrer le suivi tout seul quand le panneau s'ouvre sur un onglet TradingView.
- Les captures automatiques (voir les idées plus haut).

### Live du 27/11/2026 : étape 1 « Lire »

**Fait**

- Le bloc « Ma position TradingView » dans le panneau du Carnet (`src/components/PositionsTradingView.tsx`), visible seulement si un onglet TradingView est ouvert.
- Deux lectures dans `src/lib/coupe-circuit/` : le tableau affiché (`tradingview-positions.ts`, repris de la démo) et les données internes de la page (`tradingview-interne.ts`).
- Le suivi : après le premier clic, relecture toutes les 2 s tant que le panneau du Carnet est ouvert.
- Le voile « le Carnet ne voit plus tes positions », avec son bouton de retrait.
- Livraison en 1.11.0 : Guide, politique de confidentialité, TODO. Envoyée au Chrome Web Store le 27/11/2026 sur go de Brice, en examen. Permissions du manifeste identiques à la 1.10.1.

**Testé par Brice sur le Paper Trading (EURUSD)** : lecture, suivi du latent, panneau replié, voile.

**Pas testé** : un vrai broker, un future (NQ, valeur du point), plusieurs positions à la fois, l'onglet TradingView caché derrière un autre, la position fermée pendant le suivi.

**Ce qu'on a appris**

- Les sélecteurs de la démo tiennent toujours (`table[data-name$="positions-table"]`, colonnes `symbol`, `side`, `qty`, `pl` parmi 15).
- Panneau replié, TradingView garde le tableau dans la page, caché et figé : on y lisait un latent faux. Un tableau caché compte maintenant comme absent.
- L'étiquette de la position sur le graphique est dessinée, pas écrite : illisible.
- La page expose `TradingViewApi.trading().activeBroker()`. `positions()` donne actif, sens (1 = long), taille, prix d'entrée. `subscribePL(id, fn)` envoie le vrai résultat latent. Les deux vivent panneau replié. Les abonnements s'empilent : le nôtre ne remplace pas celui de TradingView.
- Le même objet sait fermer, retourner, remettre le compte à zéro : notre code n'appelle que `positions()`, `subscribePL()` et `unsubscribePL()`.
- `positions()` garde un moment les positions fermées, avec une taille à 0 : on les filtre.
- L'actif arrive avec le préfixe de sa source (`FX_IDC:EURUSD`), et la taille forex est en unités, pas en lots.
- Aucune permission nouvelle : `<all_urls>` et `scripting` étaient déjà là.
- Côté outillage : commitlint refuse les lignes de corps de plus de 100 caractères ; les types Chrome du projet ne connaissent pas `lastAccessed` ; le Chrome de Brice chargeait une vieille copie 1.8.15, il charge maintenant `dist/`.

**Reste pour l'étape 1 (mises à jour 1.11.x)**

- Enlever le préfixe de l'actif à l'affichage.
- Mieux choisir l'onglet quand plusieurs TradingView sont ouverts.
- Le message « Ouvre l'onglet Positions » pour le repli sur le tableau.
- Vérifier les conditions d'utilisation de TradingView sur la lecture de `window.TradingViewApi` : pas relues avant l'envoi de la 1.11.0, à faire.
- Tester un future et un vrai broker : la 1.11.0 est partie testée sur EURUSD en Paper Trading seulement.
- Décider du voile : garder le bouton « Retirer le voile » ou attendre l'étape 4. Pas décidé.
- Justification de `scripting` sur la fiche du Store : texte à coller par Brice, donné dans `ETAT.md`.
