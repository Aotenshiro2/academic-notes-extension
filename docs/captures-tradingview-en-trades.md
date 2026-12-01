# Captures TradingView en trades à noter (cadrage du 01/12/2026)

Idée de Brice du 01/12/2026, née d'un échange avec un élève qui n'avait pas de data, mais dont les positions short et long étaient encore tracées sur son TradingView. Le geste qu'il lui a donné : ouvrir une note, y mettre des captures de ces positions, puis faire analyser la note par l'IA. Le Carnet en extrait les trades (entrée, stop loss, TP, date), les range comme des trades à noter, et le trader les passe un par un pour leur donner une note A, B ou C.

Version visée : **1.13.0**, montée dès le premier commit. Développement à partir du jeudi 03/12/2026, après le reset de la jauge, sauf si Brice dit de partir avant.

## Ce qui existe déjà (vérifié dans le code le 01/12)

- `TradeSegment` (`src/types/academic.ts`) : un trade dans une note, avec `prix` (entrée, sortie, stop, tp, partiels, sens), `instrument`, `outcome`, `r`. Les blocs d'une note se rattachent à un trade par `tradeRef`.
- Notation A/B/C par trade : `Annotation` avec `tradeRef`, envoyée à `POST /api/annotations`.
- La note part au Journal avec ses `trades` (`POST /api/notes`).
- Une lecture par l'IA côté serveur existe déjà pour les documents du broker (`/api/pilotage/documents/lire`, paliers par rang). Elle alimente Pilotage : **elle n'est pas le bon chemin ici.**

La brique ajoute donc une étape : l'IA lit les captures d'une note et crée des `TradeSegment`. Le reste (notation, envoi au Journal) existe.

## Ce que fait le Carnet

1. **Le bouton.** Il s'appelle « Trades des captures » et se place dans la rangée d'outils de la note, à côté d'« Approfondir ». Il n'apparaît que si la note a au moins une image.
2. **La lecture.** Les images de la note (déjà sur le Journal par `upload-image`) partent à une route de lecture du Journal (contrat plus bas). Elle compte dans les mêmes lectures sur 30 jours que celles de Pilotage.
3. **L'aperçu.** La liste des trades lus, chacun avec sa capture. Le trader corrige un prix, décoche un trade mal lu ou en retire un. Rien n'entre sans son clic.
4. **Démo ou réel.** Une question unique pour tout le lot, sans réponse par défaut, à laquelle il faut répondre pour valider. Une réponse par trade reste possible dans l'aperçu.
5. **Le rangement.** Chaque trade validé devient un `TradeSegment` de la note. Les captures se rattachent à leur trade par `tradeRef`.
6. **La notation.** Un parcours « Noter les trades » passe d'un trade non noté au suivant, montre la capture et pose une note A/B/C (A+ à C−) avec sa phrase, grâce à l'`Annotation` existante. La notation se fait dans le Carnet : Brice penche pour ça, et les trades y sont déjà.

**Pilotage ne reçoit rien.** Pilotage ne prend que les trades arrivés par CSV ou par document du broker. Ces trades restent dans la note, puis dans le Journal.

## Ce qui revient au Journal

- La lecture des captures : une route serveur, parce que la clé de l'IA et les paliers vivent là.
- **Le rassemblement et les doublons.** Quand un trade venu des captures arrive, le Journal cherche le même trade ailleurs : un trade d'une autre note, ou un trade de Pilotage du même compte. Il compare l'instrument (même famille, NQ = MNQ), le sens, la date d'entrée et le prix d'entrée, avec une tolérance. Il propose de rassembler, jamais d'office. Critères de départ : même membre, même famille d'instrument (NQ = MNQ, ES = MES), même sens, entrée à 30 min près et prix d'entrée à 0,05 % près. Le Journal les ajustera sur de vrais cas.
- L'étude : relire, comparer, synthétiser, comme pour tout trade.

## Contrat de données (validé avec la session Journal le 01/12, contrat final dans le TODO.md du Journal)

### Lecture : `POST /api/carnet/extraire-trades`

C'est la sœur de `/api/carnet/lire-ordre` (1.8.14). Elle a le même CORS, le même Bearer et le même moteur (`lire-ordre-serveur`). Elle compte au même compteur que `documents/lire` : `quotaDuMembre`, poste `document`. Elle n'écrit jamais dans Pilotage.

**Une image par appel.** La fonction Vercel s'arrête à 60 s, et une lecture prend jusqu'à 45 s : c'est le Carnet qui boucle sur les images.

Entrée : `{ extensionNoteId, messageRef, url }`. L'url doit être dans le bucket `extension-images`, sous `<userId>/images/` du membre connecté. Sinon, la route répond 400.

**Compresser avant l'envoi.** L'IA plafonne vers 5 Mo par image : JPEG ou WebP, 2000 px de large au plus. Sinon, la route répond 413.

Sortie : `{ trades: TradeLu[], quota }`. `quota` a la même forme que dans `lire-ordre`.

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
  doutes?: string[]              // ce que l'IA n'a pas pu lire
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

- Les features réservées aux lives : coupe-circuit, lecture de TradingView en direct, voile, trade locker. Cette brique lit des images déjà dans la note, pas la page.
- Aucune permission nouvelle au manifeste.
