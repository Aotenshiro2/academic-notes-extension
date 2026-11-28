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
