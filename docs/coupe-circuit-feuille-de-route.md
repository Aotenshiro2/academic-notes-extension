# Coupe-circuit dans le Carnet : feuille de route

<!-- ontologie: id=doc-coupe-circuit-feuille-de-route; statut=actif; concerne=extension,produit,mental-game -->

> Posée le 20/11/2026 après la démo du live. **Rien n'est codé ici.** Brice développe cette fonction en live, devant les élèves, une étape par live. Ce document sert de fil : on le met à jour à la fin de chaque live.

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

1. **Lire.** Le panneau du Carnet affiche la position ouverte dans TradingView (actif, sens, taille, résultat latent). Rien d'autre.
2. **Noter.** Une position apparaît : sa fiche s'ouvre dans la note. Elle disparaît : le cooldown est proposé.
3. **Compter.** Les limites du jour se posent dans le warmup. Le panneau compte les trades et le résultat du jour. Mode témoin : il prévient, il ne bloque pas.
4. **Bloquer.** Une limite saute : voile sur la plateforme, minuterie, reprise par le cooldown rempli.
5. **Élargir.** Une plateforme par live, dans l'ordre ci-dessus.
6. **Couper.** Fermeture des positions quand une règle saute, puis les détections fines (taille augmentée après une perte, changement de compte après une perte).
7. **Relier.** Règles attachées au compte AOK, chiffres de discipline vers le Journal et la base.

## Données

- Un trade lu à l'écran reste dans le Carnet (et le Journal pour l'étude). **Il ne va pas dans Pilotage**, qui ne prend que les documents du broker.
- Chaque événement (position vue, trade clos, règle sautée, coupure, reprise) s'écrit avec : date, plateforme, compte affiché, actif, sens, taille, résultat lu, source (`carnet-navigateur`). Le champ source laissera le Jarvis maison écrire les mêmes événements depuis la machine sans doublon.

## Limites connues (vues sur la démo)

- Le résultat lu est le dernier P&L latent avant la fermeture, pas le P&L réalisé exact.
- Il faut l'onglet de la plateforme ouvert et le panneau des positions déplié. Onglet en arrière-plan : voir « Onglet TradingView pas au premier plan ».
- Seules les positions du compte affiché peuvent être fermées. Les ordres en attente ne sont pas annulés.
- La fermeture a été vérifiée sur un faux panneau, pas sur un vrai compte. Tradovate réel non testé. Premier essai réel : sur le Paper Trading, par Brice.
- Si la plateforme change son tableau, la lecture tombe : prévoir le message « lecture en panne » et la saisie manuelle.
- Une extension se désactive en deux clics. Le seul verrou impossible à contourner reste la perte max réglée chez le broker ou la prop firm : le dire aux élèves.

## Questions ouvertes pour Brice

- Fermer les positions : pour tous, ou case décochée par défaut.
- Numéro de version : une étape en ligne = une version de fonction, sur son go.
