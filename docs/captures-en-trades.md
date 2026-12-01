# Captures de graphiques en trades à noter (cadrage du 01/12/2026)

> **Portée élargie par Brice le 01/12** : TradingView n'était que l'exemple donné à un élève. La brique vaut pour **toute capture où l'on peut lire ou déduire des positions** : capture d'écran brute, MetaTrader 4/5, cTrader, SimpleFX, NinjaTrader, TradingView, ou tout autre graphique ou plateforme. Brice : « à partir du moment où il t'envoie de la data où tu peux lire ou déterminer des positions, il faut les aspirer ». Seule exception : une capture qui ne concerne pas le trader, par exemple une image tirée d'une vidéo YouTube. D'où le geste **« Pas mon trade »**, décrit plus bas.

Idée de Brice du 01/12/2026, née d'un échange avec un élève qui n'avait pas de data, mais dont les positions short et long étaient encore tracées sur son TradingView. Le geste qu'il lui a donné (valable sur n'importe quelle plateforme) : ouvrir une note, y mettre des captures de ces positions, puis faire analyser la note par l'IA. Le Carnet en extrait les trades (entrée, stop loss, TP, date), les range comme des trades à noter, et le trader les passe un par un pour leur donner une note A, B ou C.

Version visée : **1.13.0**, montée dès le premier commit. Développement à partir du jeudi 03/12/2026, après le reset de la jauge, sauf si Brice dit de partir avant.

## Ce qui existe déjà (vérifié dans le code le 01/12)

- `TradeSegment` (`src/types/academic.ts`) : un trade dans une note, avec `prix` (entrée, sortie, stop, tp, partiels, sens), `instrument`, `outcome`, `r`. Les blocs d'une note se rattachent à un trade par `tradeRef`.
- Notation A/B/C par trade : `Annotation` avec `tradeRef`, envoyée à `POST /api/annotations`.
- La note part au Journal avec ses `trades` (`POST /api/notes`).
- Une lecture par l'IA côté serveur existe déjà pour les documents du broker (`/api/pilotage/documents/lire`, paliers par rang). Elle alimente Pilotage : **elle n'est pas le bon chemin ici.**

La brique ajoute donc une étape : l'IA lit les captures d'une note et crée des `TradeSegment`. Le reste (notation, envoi au Journal) existe.

## Ce que fait le Carnet depuis la 1.13.1 (Brice, 01/12)

Brice, le 01/12 : « J'aurais pas fait un nouveau bouton Trades des captures. J'aurais juste fait en sorte que l'analyse IA de la note qui existe déjà, quand elle fait l'analyse, elle lit les images. » Et : « il faut toujours que ça reste le plus simple possible d'usage, même si on rajoute de la complexité, nous, dans notre tuyauterie. »

1. **Plus de bouton à part.** « Trades des captures » et « Noter les trades » quittent la rangée d'outils (panneau et plein écran). `TradesDesCaptures.tsx` et `NoterLesTrades.tsx` sont supprimés. Le trader note un trade comme avant, en cliquant sur trade 1, trade 2 dans la note.
2. **« Approfondir » lit les images.** Après l'étude du texte (bloc « Étude de la note » écrit), `OutilsNoteRangee` lance `lireCapturesDeLaNote` (`src/lib/lecture-captures-note.ts`) sans l'attendre. Pas de lecture si l'étude est refusée (forfait ou pas de session). Une ligne « Lecture des captures : x/y » s'affiche sous la rangée pendant la lecture.
3. **Seulement les images jamais lues** (`capturesALire`) : ni rattachées à un trade (`tradeRef`), ni écartées entières, ni dans `capturesLues`. La note garde `capturesLues` (par `messageRef`), réenregistrée après CHAQUE capture : une capture n'est jamais lue ni payée deux fois, même si le panneau se ferme au milieu du lot.
   - 429 : le lot s'arrête, un toast le dit, le reste sera lu à la prochaine étude.
   - 502, 503, 504, réseau, image pas préparée : la capture n'est pas retenue comme lue, elle repart à la prochaine étude.
   - 413 et autres refus : retenus comme lus (la relecture échouerait pareil).
4. **Les trades lus attendent sur la note** (`tradesEnAttente`, sans doublon ni trade déjà écarté). La carte `CarteTradesCaptures` apparaît dans la note : « J'ai trouvé N trades dans tes captures ». Une ligne par trade : miniature, instrument, sens, entrée, SL, TP, et « Pas mon trade ». Les trades signalés par `semblePasAuTrader` arrivent déjà marqués, avec la raison en petit ; un clic les reprend. Aucun prix ne se corrige sur la carte : ensuite, dans l'éditeur du trade.
5. **Une seule question**, démo ou réel, pour tout le lot, sans réponse par défaut, puis « Ajouter à la note ». Si tous sont « Pas mon trade », le bouton devient « Aucun n'est à moi » et n'exige pas de réponse.
6. **Fermer la carte sans répondre** ne range rien : les trades restent en attente, et la carte revient à la prochaine ouverture de la note, sans relire les images.
7. **Le rangement** ne change pas : chaque trade gardé devient un `TradeSegment` (`origine: 'captures'`, compte, dates, lecture), sa capture s'y rattache par `tradeRef`, et la note part au Journal par la synchronisation habituelle. Les « Pas mon trade » vont dans `capturesEcartees` (`noteApresAjout`).
8. **Les relevés.** Une capture lue comme `releve` va dans `relevesEnAttente` et a sa ligne sur la carte : « Relevé de trades détecté : l'importer dans Pilotage ». Le clic ouvre l'import existant (`TradesDeLaPage`), où le membre voit le compte avant que rien n'entre ; le relevé quitte alors la carte. `trades/import` n'est jamais appelé sans ce passage.
9. **« Classer mes trades »** (tous les trades non classés avec leur capture) passe au Journal : une autre session s'en charge.

`capturesLues`, `tradesEnAttente` et `relevesEnAttente` vivent sur la note locale : ils ne partent pas au Journal (comme `capturesEcartees`) et une restauration depuis le Journal les perd.

## Ce que faisait la 1.13.0 (remplacé par la 1.13.1)

1. **Le bouton.** Il s'appelle « Trades des captures » et se place dans la rangée d'outils de la note, à côté d'« Approfondir ». Il n'apparaît que si la note a au moins une image.
2. **La lecture.** Les images de la note (déjà sur le Journal par `upload-image`) partent à une route de lecture du Journal (contrat plus bas). Elle compte dans les mêmes lectures sur 30 jours que celles de Pilotage.
3. **L'aperçu.** La liste des trades lus, chacun avec sa capture. Le trader corrige un prix, décoche un trade mal lu ou en retire un. Rien n'entre sans son clic.
   - **« Pas mon trade »** est un bouton sur chaque trade proposé, et un autre sur la capture entière (« Cette capture ne me concerne pas »). Le trade ou la capture est écarté et ne sera plus proposé dans cette note, même si l'on relance l'extraction : l'écart est gardé sur la note par `messageRef`.
   - Quand l'IA voit des signes qu'une capture n'appartient pas au trader (lecteur vidéo, YouTube, filigrane ou pseudo d'un autre trader, diapositive de cours), elle le signale par `semblePasAuTrader`. L'aperçu affiche alors ces trades décochés, avec la raison, et le trader peut les reprendre d'un clic.
4. **Démo ou réel.** Une question unique pour tout le lot, sans réponse par défaut, à laquelle il faut répondre pour valider. Une réponse par trade reste possible dans l'aperçu.
5. **Le rangement.** Chaque trade validé devient un `TradeSegment` de la note. Les captures se rattachent à leur trade par `tradeRef`.
6. **La notation.** Un parcours « Noter les trades » passe d'un trade non noté au suivant, montre la capture et pose une note A/B/C (A+ à C−) avec sa phrase, grâce à l'`Annotation` existante. La notation se fait dans le Carnet : Brice penche pour ça, et les trades y sont déjà.

**Le routage suit la nature de la donnée, pas l'outil** (précision de Brice du 01/12, relayée par Yume). Il y a deux cas :

- **Positions dessinées sur un graphique.** Ce sont des niveaux choisis par le trader, qu'il peut modifier. Elles deviennent des trades à noter : dans la note, puis dans le Journal. Pilotage ne reçoit rien.
- **Relevé factuel de la plateforme.** C'est une liste de trades, un historique, un journal de trading d'un web trader, un CSV ou un document. Ce sont des données écrites et factuelles : elles peuvent remonter vers Pilotage, comme un import. Brice : « des données écrites et factuelles, pas des données choisies et modifiables par l'utilisateur ».

Pour un relevé, le chemin existe déjà depuis la 1.10.0 (« trades de la page », `src/lib/trades-page.ts`). L'image passe par la lecture de Pilotage (`/api/pilotage/documents/lire`), puis par l'aperçu de l'import : compte deviné, nouveaux trades ou déjà importés, rien n'entre sans le clic du membre. Elle se range ensuite par `trades/import`, et « Lier » la rattache aux trades des notes. La 1.13.0 réutilise ce chemin pour une capture collée dans une note, au lieu d'en écrire un deuxième.

**Comment reconnaître l'un de l'autre.** L'extraction classe chaque image avant de lire les trades (champ `nature` de la sortie, plus bas) :

- `graphique` : un graphique de n'importe quelle plateforme (TradingView, MetaTrader, cTrader, SimpleFX, NinjaTrader, écran brut) où l'on lit ou déduit une position : outil long ou short, lignes d'entrée, de stop et de TP, flèches d'exécution, ordre en attente. La route rend les `TradeLu`.
- `releve` : un tableau de trades, avec des colonnes du type date, symbole, sens, quantité, prix, P&L. La route ne rend pas de `TradeLu`. Le Carnet envoie l'image à la lecture de Pilotage, comme un relevé de page, et montre l'aperçu de l'import.
- `autre` : rien à lire, la route le dit.

Le trader peut corriger le classement dans l'aperçu (« c'est un relevé » ou « c'est un graphique »), parce qu'une capture peut tromper. Une capture qui contient à la fois un graphique et un tableau de positions est traitée comme `releve` pour le tableau : le factuel prime. Les niveaux dessinés restent proposés comme trades à noter, et « Lier » rapproche les deux.

Le contrat d'arrivée côté Pilotage se voit avec la session Pilotage (`local_662e64f0-cd43-4a51-87bc-32ea01577313`) au moment de coder, le jeudi 03/12. Il faut vérifier que `documents/lire` accepte une capture venue d'une note (et pas seulement de la page), et quel compte proposer quand la capture ne le montre pas.

## Ce qui revient au Journal

- La lecture des captures : une route serveur, parce que la clé de l'IA et les paliers vivent là.
- **Le rassemblement et les doublons.** Quand un trade venu des captures arrive, le Journal cherche le même trade ailleurs : un trade d'une autre note, ou un trade de Pilotage du même compte. Il compare l'instrument (même famille, NQ = MNQ), le sens, la date d'entrée et le prix d'entrée, avec une tolérance. Il propose de rassembler, jamais d'office. Critères de départ : même membre, même famille d'instrument (NQ = MNQ, ES = MES), même sens, entrée à 30 min près et prix d'entrée à 0,05 % près. Le Journal les ajustera sur de vrais cas.
- L'étude : relire, comparer, synthétiser, comme pour tout trade.

## Contrat de données (validé avec la session Journal le 01/12, contrat final dans le TODO.md du Journal)

### Lecture : `POST /api/carnet/extraire-trades`

> **Route en ligne sur le Journal depuis le 01/12** (`master`, commit `0043878`). Ce qui prime sur le détail plus bas :
> - **Taille des images.** Au-delà d'environ 3,7 Mo, la route répond 413. Compresser sous ce seuil.
> - **Sortie.** `{ nature, trades, remarque, quota }`. Le champ `remarque` est nouveau.
> - **Lectures non comptées.** `releve` et `autre` vont sur le poste `capture_classement`, hors compteur.
> - **Dates.** `dateEntree` et `dateSortie` arrivent en ISO sans fuseau. Le Carnet ajoute `Z` avant `Date.parse` (UTC, comme l'affichage du Journal). Le vrai fuseau reste inconnu : c'est une limite à montrer dans l'aperçu.
> - **Contrôles du Journal.** Dans `POST /api/notes`, les dates doivent être des ms finies entre 2000 et 2100. Sinon, le champ est retiré.
> - **Doublons.** Ils sont proposés par le Journal seul (`GET /api/carnet/doublons?noteId`), et rien n'est à faire côté Carnet. Un trade venu d'une capture n'est jamais lié d'office à Pilotage.

C'est la sœur de `/api/carnet/lire-ordre` (1.8.14). Elle a le même CORS, le même Bearer et le même moteur (`lire-ordre-serveur`). Elle compte au même compteur que `documents/lire` : `quotaDuMembre`, poste `document`. Elle n'écrit jamais dans Pilotage.

**Une image par appel.** La fonction Vercel s'arrête à 60 s, et une lecture prend jusqu'à 45 s : c'est le Carnet qui boucle sur les images.

Entrée : `{ extensionNoteId, messageRef, url }`. L'url doit être dans le bucket `extension-images`, sous `<userId>/images/` du membre connecté. Sinon, la route répond 400.

**Compresser avant l'envoi.** L'IA plafonne vers 5 Mo par image : JPEG ou WebP, 2000 px de large au plus. Sinon, la route répond 413.

Sortie : `{ nature: 'graphique' | 'releve' | 'autre', trades: TradeLu[], quota }`. `trades` est vide si la nature n'est pas `graphique`. Seule une lecture `graphique` compte au quota du membre (poste `document`). Une lecture qui s'arrête au classement (`releve` ou `autre`) ne compte pas : elle est suivie à part, sur le poste `classement`, hors compteur (Journal, `da27ff8`). Un relevé ne compte donc qu'une fois, à `documents/lire`, qui garde ses lecteurs sans IA et son rapprochement. `quota` a la même forme que dans `lire-ordre`.

Erreurs :
- 429 `{ error, quota }` quand le palier est épuisé : le Carnet s'arrête proprement au milieu du lot et garde ce qui est déjà lu ;
- 502, 503 ou 504 : rien n'est compté.

Chaque `TradeLu` vaut :

```
{
  messageRef: string,            // la capture d'où vient le trade
  instrument?: string,           // tel que lu (« NQ1! », « EURUSD »)
  sens: 'achat' | 'vente',       // position long ou short de TradingView
  entree: number,
  stop?: number,
  tp?: number,
  dateEntree?: string,           // ISO, lue sur l'axe du temps ; absente si illisible
  dateSortie?: string,
  issue?: 'gain' | 'perte' | 'be',  // seulement si la capture le montre
  confiance: number,             // de 0 à 1
  doutes?: string[],             // ce que l'IA n'a pas pu lire
  plateforme?: string,           // reconnue sur la capture (« MetaTrader 5 », « cTrader »…)
  semblePasAuTrader?: string     // raison, si la capture semble venir d'ailleurs (vidéo, autre trader)
}
```

Une capture peut porter plusieurs positions, donc plusieurs trades.

### Ce qui s'ajoute à `TradeSegment` (tous facultatifs, les anciennes notes restent valables)

```
origine?: 'seance' | 'captures'   // absent = 'seance'
compte?: 'demo' | 'reel'          // déclaré par le trader, jamais deviné
dateEntree?: number               // heure du marché (ms) ; startedAt reste l'heure de création
dateSortie?: number
lecture?: { confiance: number; corrige: boolean }  // trace de la lecture IA
```

Ces champs partent avec la note dans `POST /api/notes`, dans `trades`, sans changer la route. `nettoyerTradesCarnet` les garde déjà. Le Journal ajoute un contrôle par champ : une valeur hors liste ou hors bornes est retirée. Les notes A/B/C partent par `POST /api/annotations`, comme aujourd'hui.

### Rassemblement côté Journal

C'est le Journal qui décide et qui affiche. Le Carnet ne fusionne rien. Si le trader rassemble deux trades dans le Journal, le Journal le note de son côté. Le Carnet n'a pas besoin de le savoir pour la 1.13.0.

## Points tranchés (réversibles)

- Notation dans le Carnet : les trades y sont, et `Annotation` sait déjà noter un trade.
- Démo ou réel demandé une fois par lot, sans réponse par défaut.
- Une route du Carnet, `/api/carnet/extraire-trades`, et pas `documents/lire` : cette dernière écrit vers Pilotage.
- Les lectures comptent dans le même quota que Pilotage, au lieu d'un quota neuf.

## Hors champ

- Les features réservées aux lives : coupe-circuit, lecture de TradingView en direct, voile, trade locker. Cette brique lit des images déjà dans la note, pas la page en direct, quelle que soit la plateforme.
- Aucune permission nouvelle au manifeste.
