# Conditions d'utilisation de TradingView et lecture de la position (1.11.0)

<!-- ontologie: id=doc-tradingview-conditions; statut=actif; concerne=extension,coupe-circuit,juridique -->

> Relues le 28/11/2026 sur https://www.tradingview.com/policies/ (aucune date de mise à jour affichée, seulement « Copyright © 2026 » ; l'adresse /terms-of-use/ renvoie une 404). Ce n'est pas un avis juridique : c'est une lecture du texte pour aider Brice à décider.

## Le cas

Depuis la 1.11.0, le Carnet lit dans la page TradingView ouverte par le trader, pour lui seul, sa position ouverte : `window.TradingViewApi.trading().activeBroker().positions()` et `subscribePL()`. Lecture seule, aucun ordre, rien n'est enregistré ni envoyé, affichage dans le panneau. Aucun cours n'est redistribué.

## Les clauses qui touchent ce cas

| Section | Ce que dit le texte | Lecture |
|---|---|---|
| §12 (a), usages interdits | Interdit robots, scrapers et « other automated means » pour surveiller ou extraire des données, y compris en accédant à des « internal or undocumented endpoints ». Exception : les API et interfaces que TradingView met expressément à disposition. | **Zone grise, plutôt contre nous.** Lire toutes les 2 s un objet interne non documenté colle au libellé. Argument en face : c'est la donnée du trader, pas celle de TradingView. |
| §12 (b), rétro-ingénierie | Interdit de chercher à déduire le code, les structures de données ou les « non-public interfaces ». | **Zone grise.** Lire une valeur exposée n'est pas décompiler, mais `TradingViewApi` est une interface non publique. |
| §12 (e), outils tiers | Interdit de développer ou distribuer un logiciel, une **extension de navigateur** ou un script qui fait ce que (a) à (d) interdisent. | **Le point le plus net.** Vise l'éditeur qui distribue, donc AOK, si (a) ou (b) s'applique. |
| §3, licence d'affichage | Interdit tout usage « non-display » (traitement machine sans affichage lisible) et les produits « based on TradingView content ». | **Zone grise.** On affiche bien à un humain ; le latent vient du cours TradingView. |
| §3, revente et usage commercial | Interdit de redistribuer les données de marché contre rémunération et l'usage commercial des services. | **Ne s'applique pas** aujourd'hui (rien n'est redistribué, la lecture est gratuite). **S'appliquerait** si la fonction devenait payante (Carnet Premium). |
| §12 (a), fin ; §12 (d) | Contourner les limites de débit ou les contrôles d'accès ; concurrencer TradingView. | **Ne s'applique pas.** |
| §2 | TradingView peut changer ou retirer une fonction sans préavis. | Pas une interdiction : un risque de panne. Déjà prévu (lecture du tableau en secours, voile « lecture en panne »). |

Sanctions prévues (§3, §12, §18) : blocage, fermeture du compte TradingView, fin de la licence, sans préavis.

## Ce qu'il faut en retenir

- **Pour le trader** : risque faible en pratique (sa propre position, affichée chez lui), mais le risque concret est la suspension de **son** compte TradingView, pas du nôtre.
- **Pour AOK** : risque plus élevé, parce que §12 (e) vise les extensions distribuées et que `TradingViewApi` est une interface interne. Le Store ne juge pas ces conditions : c'est TradingView qui peut réagir.
- **La lecture du tableau affiché** (`tradingview-positions.ts`) est moins exposée que la lecture interne : elle lit ce qui est à l'écran, comme l'œil du trader. Elle reste un moyen automatisé au sens de §12 (a), mais sans interface non publique.
- **Non lu** : la section 21 « Third-party software » (coupée dans la lecture) et la page « Brokerage integration ». À relire avant l'étape 6 « Couper », qui cliquera dans la page.

## Questions pour Brice

1. Garde-t-on la lecture interne (`TradingViewApi`) publiée, sachant §12 (e) ? Options : la garder ; la mettre derrière un réglage que le trader active lui-même, avec une phrase sur le risque pour son compte ; revenir au tableau seul (avec « Déplie le panneau »).
2. Faut-il une phrase dans le Guide et la politique de confidentialité qui dise au trader que la lecture n'est pas une fonction officielle de TradingView ?
3. Si la fonction passe un jour dans une offre payante, §3 (usage commercial) s'ajoute : à trancher avant.

## Les autres façons de lire, comparées (28/11/2026)

Source : live du 27/11/2026 à 20 h 57 (Meet, transcription Gemini sur le Drive, « Réunion commencée à 2026/11/27 20:57 CET »), où Alex et Christine racontent ce que fait leur Jarvis. Décision de Brice le 28/11 : **on garde la lecture interne telle quelle** ; au pire, elle passera derrière un réglage que le trader active. Cette section sert à choisir le jour où il faudra changer.

Ce qu'ils ont dit :

- **Alex** (00:58 à 01:03) : son Jarvis visait l'appli TradingView du PC ; sur la version web, il lit **« le flux Tradovate de la page internet TradingView »**. C'est Jarvis qui ouvre le navigateur, « le meilleur moyen pour qu'il puisse lire réellement le port par lequel il ouvre la page » : un navigateur lancé avec un port de débogage, dont on écoute le trafic. Pour fermer une position, il trouve plus simple de cliquer dans la page ou d'envoyer l'ordre dans le flux.
- **Christine** (00:54) : quand le panneau est replié, son Jarvis le rouvre tout seul au bout de 2 s.
- **Brice** (01:03) : ne pas se limiter au flux d'un seul hébergeur ; passer par TradingView couvre aussi les autres brokers qui s'y connectent (AMP, les prop firms).

| Piste | Ce qu'on lit | Permission nouvelle | Panneau replié | Plateformes couvertes | Exposition aux conditions |
|---|---|---|---|---|---|
| **Lecture interne `TradingViewApi`** (en ligne depuis la 1.11.0) | Positions et latent, par l'objet de la page | Aucune | Oui | Tous les brokers branchés sur TradingView | §12 (a), (b), (e) : interface non publique |
| **Flux réseau du broker** (Alex) | Les messages entre la page et les serveurs de Tradovate : positions, exécutions, solde | Aucune si on enveloppe le `WebSocket` de la page au chargement (monde `MAIN`) ; `debugger` sinon, avec un avertissement fort et un bandeau jaune permanent dans Chrome | Oui | **Un seul broker par lecteur** (Tradovate d'abord) ; chaque autre est à refaire | §12 (a) pour TradingView, plus les conditions de Tradovate (pas lues) |
| **Rouvrir le panneau** (Christine) | Le tableau affiché, après un clic sur « Open panel » | Aucune | Le rouvre (le trader le voit bouger) | Tous | §12 (a) seulement (moyen automatisé), aucune interface interne |
| **Notifications d'ordre exécuté** | Le petit texte que TradingView affiche à chaque exécution | Aucune | Oui | Tous | §12 (a) seulement |
| **Latent recalculé** | Prix d'entrée et taille (tableau figé) + prix en direct de la page | Aucune | Oui | Tous | §12 (a) ; §3 (traitement du cours) |

### Ce que ça veut dire pour nous

- **Le flux réseau n'est pas plus sûr que la lecture interne, il l'est moins.** Dans ces messages passe aussi la clé de session du trader chez son broker : notre code la verrait. Il faut recharger la page TradingView après l'installation. Il ne couvre qu'un broker à la fois, alors que Brice veut couvrir tous ceux qui passent par TradingView. Il ne vaut le coup que pour un besoin que la lecture interne ne couvre pas, par exemple un trade pris dans l'appli Tradovate elle-même (tradovate.com), hors TradingView : c'est l'étape 5 « Élargir », donc en live.
- **Le port de débogage de Jarvis est un vrai risque pour les élèves.** Un navigateur lancé avec `--remote-debugging-port` laisse n'importe quel programme de la machine lire et piloter tous les onglets, comptes connectés compris, sans mot de passe. Le dire à Alex et Christine s'ils le partagent (Alex le fait déjà tester chez d'autres personnes) : jamais sur le navigateur de tous les jours, jamais avec le port ouvert au réseau.
- **La piste de Christine est le meilleur secours.** Si la lecture interne tombe (mise à jour de TradingView, ou décision de la retirer), rouvrir le panneau et lire le tableau garde le verrou sans interface interne. Elle touche au voile et à l'étape 4 : elle se code en live.
- **Pour « Couper » (étape 6).** Envoyer un ordre de fermeture dans le flux du broker, comme Alex, c'est appeler l'API du broker : c'est ce que la décision 1 (« couper, jamais lancer ») et les conditions rendent le plus risqué. Cliquer le bouton de fermeture dans la page reste la voie prévue.
- **La fiche de retours du live sur le Drive se trompe.** « Retours 2026-11-27 – Carnet du Trader live formation » dit que la lecture des objets internes a été écartée. C'est l'inverse : Brice l'a choisie (piste 3) et elle est en ligne dans la 1.11.0. À corriger dans la fiche si elle sert de source.
