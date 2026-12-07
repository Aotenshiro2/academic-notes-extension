# TODO — Le Carnet du Trader (extension)
<!-- ontologie: id=ch-todo-extension; statut=actif; concerne=extension,mentorat-ia,carnet-premium,ou-anthropic -->

## EN COURS, 1.14.5 : le coupe-circuit, étape 3 « Compter » (live du 07/12/2026)

Branche `feat/coupe-circuit-compter` (dépôt principal, partie de `main`). Codé en live, testé et validé par Brice sur le Paper Trading. Détail : `docs/coupe-circuit-feuille-de-route.md`, « Live du 07/12/2026 ».

- [x] Règles pures et tests : `src/lib/coupe-circuit/compteur-jour.ts`, `tests/compteur-jour.test.ts` (compter la journée, lire une limite, limites en vigueur, limites atteintes, limites actées).
- [x] Limites du jour dans le warmup (`NoteWarmup.limites`) : perte max, trades max, pertes d'affilée ; « J'acte mes limites ».
- [x] Compteur du jour dans la carte « Ma position TradingView », bandeau et message quand une limite est atteinte (mode témoin).
- [x] « Cacher les montants » (`src/lib/montants-caches.ts`) : carte et perte max du warmup.
- [x] Retours du live : suivi qui reprend seul, fiche de position non close en quittant la note, carte sur une ligne, défilement de la note, « Approfondir » sans page, barre de défilement.
- [x] Guide (historique 1.14.5, confidentialité 13) et politique de confidentialité (7 décembre 2026).
- [ ] **À vérifier sur la page** : une position fermée a été notée « 0 USD » et « BE » alors qu'elle perdait juste avant (EURGBP, live du 07/12). Hypothèse non vérifiée : TradingView rend un latent à 0 pendant la fermeture.
- [ ] Une position fermée panneau fermé laisse sa fiche « en cours ».
- [ ] Le compteur et la carte dans le plein écran du Carnet.
- [ ] Pré-remplir les limites avec celles de la veille.
- [ ] Les clôtures partielles dans le résultat clos du jour.
- [ ] Carte réduite : le bandeau « Ton plan dit stop » ne se lit pas, seul le bord rouge le dit.
- [ ] Justification de `scripting` sur la fiche du Store : dire que la lecture reprend seule (Brice, tableau de bord).

## EN COURS, 1.13.7 : « Capturer mes UT » (#294646, la partie UT, option A choisie par Brice, 04/12/2026)

Branche locale `carnet-captures-ut` (worktree `~/Projects/_worktrees/carnet-captures-ut`), partie de `carnet-1.13.6` (`0b0cbb4`). Ni poussée ni fusionnée.

- [x] Menu « + » du panneau : « Capturer mes UT » (note ouverte). Pendant 2 minutes, chaque UT que le membre affiche lui-même sur TradingView est capturée une fois, au changement d'intervalle lu dans la page (port `carnet-suivre-ut`, MutationObserver sur la barre d'intervalles, le symbole et le titre ; aucune minuterie périodique). Une UT doit rester affichée 700 ms (graphique redessiné). Règles pures : `src/lib/captures-ut.ts` (tests `tests/captures-ut.test.ts`) ; câblage : `captures-ut-chrome.ts`, `use-captures-ut.ts`, `content/suivre-ut-page.ts`, `components/CapturesUT.tsx`.
- [x] Captures rangées ensemble et dans l'ordre (chacune insérée après la précédente), rattachées au trade en cours par le stockage, légende « UT H4, NQ1!, 09:40 », champ `captureUT: true` et `uniteTemps` sur le bloc (le champ `auto` n'est pas touché).
- [x] Indicateur au-dessus de la barre de saisie (« H4, H1 capturées », « Arrêter ») ; bilan en message à la fin.
- [x] Proposition au lancement d'un trade (panneau latéral), seulement si un graphique TradingView est à l'écran. Capture automatique du lancement et de la clôture inchangée.
- [x] Le Carnet ne touche jamais au graphique (aucun clic, aucun événement envoyé à la page). Aucune permission nouvelle.
- [ ] Essai réel sur le vrai TradingView (gratuit et payant, avec favoris d'intervalles), plein écran du Carnet (pas branché), fenêtre détachée.
- Reste de #294646 (capture automatique sur une action du trade, mode avancé façon Notion d'Adrien) : pas fait.

## EN COURS, 1.13.6 : « Détacher » le Carnet dans une fenêtre à part (option A validée par Brice, 03/12/2026)

Branche `carnet-detacher` (worktree `~/Projects/_worktrees/carnet-detacher`), partie de `carnet-captures-lot` (1.13.5). La 1.13.6 est prise par la branche de l'écoute : numérotation à refaire à la fusion.

- [x] **#294729 à #294731, apparence du panneau** : par défaut rien ne change (panneau latéral). Bouton « Détacher » dans l'en-tête : le Carnet s'ouvre dans une fenêtre popup (`chrome.windows.create`), qui garde sa taille et sa position (`chrome.storage.local`) ; le panneau latéral se ferme. Dans la fenêtre, « Rattacher » rouvre le panneau latéral (`sidePanel.open` pendant le clic) et ferme la fenêtre. Fait sur la branche `carnet-detacher`.
- [x] Dans la fenêtre détachée, tout ce qui visait « l'onglet actif de la fenêtre courante » vise la dernière fenêtre normale du navigateur et suit ses changements d'onglet et de fenêtre (`lib/fenetre-detachee.ts` : `ongletCible`, `fenetreCible`, `capturerFenetreCible`). Dans le panneau latéral, les appels restent ceux d'avant.
- [x] Tant que la fenêtre détachée est ouverte, l'icône, le raccourci, le menu du clic droit et la bulle la ramènent au premier plan au lieu d'ouvrir un second Carnet.
- [ ] Essai réel dans Chrome (avec tête) : réouverture du panneau latéral par « Rattacher », capture d'une page TradingView depuis la fenêtre détachée sur un second écran.
- Limite assumée : Chrome ne permet pas à une extension de garder sa fenêtre au-dessus de la page.

## EN COURS — 1.13.5 : la lecture des anciens trades sur captures ne perd plus rien (03/12/2026)

Branche `carnet-captures-lot` (worktree `~/Projects/_worktrees/carnet-captures-lot`), partie de la 1.13.4 du live. Diagnostic de départ : notes partagées, `carnet-captures-anciens-trades-diagnostic.md` (test de Brice : 5 captures, 2 lues, 5 trades rendus par le serveur, 2 dans la note).

- [x] Les écritures de la note passent en file (`storage.modifierNote`) pour le lot et la carte « Ajouter à la note » : elles ne repartent plus d'une note lue avant l'autre.
- [x] À la fin du lot, tout le lot est réappliqué sur la note fraîche (sans doublon, sans remettre en attente un trade déjà ajouté) : une écriture faite ailleurs depuis une copie périmée ne perd plus de trades.
- [x] Chaque trade lu garde sa capture (`captureRef`) et la clé de sa lecture (`lecture.cle`). Garder le premier trade d'une image ne cache plus ses autres trades sur la carte.
- [x] Le lot ne se tait plus : bilan « lues N sur M, pas lues : raisons » ; session expirée et lot interrompu le disent aussi. Une session absente un instant est attendue une fois (1,5 s) avant d'arrêter le lot.
- [ ] Journal (aok-base) : « Classer mes trades » et la synthèse doivent retrouver la capture d'un trade par `captureRef` (= `Message.extensionMessageId`), pas seulement par le `tradeRef` de l'image.
- [ ] Pas établi : pourquoi les captures 3 à 5 du test n'ont pas été envoyées (dépôt refusé, session, panneau fermé). Le bilan le dira au prochain essai.
- [x] Essai sans tête (Edge, CDP, réseau simulé) des 1.13.1 à 1.13.3 le 03/12 : tout passe (Mon forfait pour 8 forfaits, Passer au Max avec `retour: '/'`, refus 401/deja/ferme, quota avec bouton Max et captures lues quand même, « J'ai trouvé N trades » et « Pas mon trade », langue de l'écoute, bulle injectée dans un onglet ouvert avant l'installation, clic droit simulé). Rapport : notes partagées `carnet-essais-1131-1133.md`, scripts `D:\8_Developpement\carnet-essais-visuels\carnet-1135\`.
- [x] Suite de l'essai : la langue de l'écoute ne se fie plus qu'à `"videoDetails":{"videoId":"…"` (un `"videoId"` des suggestions pouvait faire prendre la langue d'une autre vidéo).
- [x] Essai sans tête du lot (03/12, `carnet-essais-visuels\carnet-1135\essai-captures-lot.mjs`, 1.13.4 contre 1.13.5) : avec des écritures concurrentes, les deux versions gardent les 11 trades, seule la 1.13.5 pose `captureRef`. Le symptôme du test de Brice (2 captures lues sur 5, sans un mot) se reproduit par des dépôts `upload-image` ratés : la 1.13.4 se tait, la 1.13.5 le dit. Le dépôt raté est maintenant réessayé une fois après 1,5 s (`deposerAvecUnEssaiDePlus`).
- [x] (03/12, accord de Brice relayé par la session du live) Hors lot, code du live : `noterPositionOuverte`, `noterPositionFermee` et `noterTaillePosition` (storage.ts) relisent puis réécrivent la note hors de `modifierNote` ; une écriture du lot entre les deux peut effacer une fiche de position, ou l'inverse. À passer par `storage.modifierNote`.
- [ ] Vu à l'essai, pas corrigé : le toast du quota (12 s, cliquable pour le fermer) recouvre un moment les boutons Démo, Réel et Ajouter de la carte ; un visiteur non connecté, ou un membre dont `/api/capture/acces` échoue, voit la ligne Max.
- [ ] Qualité de lecture : deux entrées presque identiques sur l'image 1 (étiquettes de prix serrées). À mesurer sur d'autres captures.

## EN COURS — 1.13.4 : le coupe-circuit, étape 2 « Noter » (live du 03/12/2026)

Branche `feat/coupe-circuit-noter` (dépôt principal), partie de la 1.13.3. Codée et testée par Brice en live sur le Paper Trading. Détail et journal : `docs/coupe-circuit-feuille-de-route.md`.

- [x] Voir une position s'ouvrir, changer de taille et se fermer (`src/lib/coupe-circuit/suivi-positions.ts`, tests `tests/suivi-positions.test.ts`).
- [x] La fiche s'ouvre dans la note ouverte : actif, sens, taille, prix d'entrée. Une fiche par position.
- [x] Une clôture partielle s'ajoute à la fiche ; un renfort met la taille et l'entrée à jour.
- [x] À la fermeture : la fiche se clôt (sortie, gain ou perte) et le cooldown s'ouvre.
- [x] Guide (1.13.4, confidentialité 13) et politique de confidentialité du 3 décembre 2026.
- [ ] Le même branchement dans le plein écran.
- [ ] Tester un future, un vrai broker, un renfort, un retournement.
- [ ] Justification de `scripting` sur la fiche du Store : dire que la position lue est enregistrée dans la note (Brice, tableau de bord).
- [ ] Hors coupe-circuit, pour la conversation du Carnet : la lecture des anciens trades sur captures perd des trades (5 rendus par le serveur, 2 dans la note sur le test du 03/12). Diagnostic : notes partagées, `carnet-captures-anciens-trades-diagnostic.md`.

## EN COURS — 1.13.2 : retours de Brice du 01/12 au 03/12 (canal Telegram AOK - Sites)

Relayés par Yume le 03/12/2026, captures dans `D:\6_Societe\Pilotage\Data-Performance\automations\aok-sites\` (numéro du message = nom du fichier). Même branche `carnet-captures-approfondir`, commit `d777b5a`, version 1.13.2, `dist/` local en 1.13.2. Contrôles : tsc OK, 251/251, lint 0 erreur, build OK.

Corrigé en 1.13.2 :
- [x] **#294643, défaut** : vidéo en français transcrite en anglais. Cause : la langue venait de `<html lang>`, qui sur YouTube est la langue de l'interface du membre (anglais chez Brice). Maintenant : la piste de sous-titres automatiques (`vssId` « a.xx ») si elle correspond à la vidéo de l'adresse, sinon français. Ailleurs que YouTube, `<html lang>` reste utilisé. Whisper ne détecte pas la langue seul : sans langue, transformers.js 4.2 force l'anglais.
- [x] **#294732, défaut** : pas de bulle sur fr.tradingview.com dans Aside. Cause la plus probable : l'onglet était ouvert avant l'installation du Carnet dans Aside (la capture montre l'onglet « Ao Knowledge - Chrome Web Store » ouvert à côté), et Chrome n'injecte le content script qu'au chargement d'une page. Maintenant : à la première installation, le content script est posé dans les onglets déjà ouverts sur un site de la liste. Pas vérifié dans Aside.
- [x] **#294733** : clic droit « Proposer le Carnet sur ce site » ajoute le site de la page à la liste de la bulle (et rallume la bulle si elle était coupée), sans ouvrir le panneau.
- [ ] Essai réel : écoute d'une vidéo française sur un YouTube en anglais ; installation neuve avec TradingView déjà ouvert (Aside) ; ajout d'un site par le clic droit.

Rangé pour plus tard (rien de codé) :
- ~~**#294642, écoute automatique**~~ **FAIT (1.13.6, branche `carnet-ecoute-bulle`, worktree `~/Projects/_worktrees/carnet-ecoute-bulle`, partie de `carnet-captures-lot` 1.13.5, pas poussée)** : « pourquoi ça ne se propose pas automatique quand je lance une vidéo ? par un pop-up ». Option A validée par Brice : au démarrage d'une vidéo d'au moins 60 s, audible, hors pub YouTube, la bulle propose « Écouter cette vidéo avec le Carnet ? » ; le clic ouvre le panneau sur l'écoute de cette vidéo (avertissement habituel). Une fois par vidéo (videoId sur YouTube, sinon l'adresse), pas si le panneau est ouvert, jamais sur les plateformes de la bulle, « Ne plus proposer ici » par site, réglage « Proposer l'écoute des vidéos » dans les réglages de la bulle. Règles : `src/lib/bulle-ecoute.ts`. La transcription va toujours dans la note ouverte (sinon une note neuve), comme le bouton.
- **#294646, captures des TF et captures automatiques** (Carnet et Aoka) : les captures des unités de temps qui accompagnent le graphique ; une capture automatique quand une action arrive sur un trade (lié à l'étape 2 « Noter » du live) ; un mode avancé façon journal Notion d'Adrien. Le fichier 294646.jpg est une illustration sans rapport : la bonne capture manque. Aussi transmis à la session Aoka.
- **#294726 à #294728, référencement** : sur Google, « le carnet du trader » et « le carnet du trader app » ne montrent pas le Carnet ; « le carnet du trader extension » le montre (Chrome Web Store, fiche éditeur Ao Knowledge, post Skool 1.8.4). Il manque une page à nous qui porte le nom : une page du Carnet sur aoknowledge.com, titre « Le Carnet du Trader », lien vers le Store. Chantier site, pas extension.
- **#294736, confidentialité de la lecture** : pouvoir cacher le total en cours de trade (partage d'écran), et choisir ce qui s'affiche : un compte, un groupe de comptes, tous, ou rien, même après « Lire ma position ». À poser dans l'étape 3 « Compter » du live, avant d'élargir à d'autres sites.

## EN COURS — 1.13.1 : la lecture des captures passe dans « Approfondir » (Brice, 01/12/2026)

Codée le 01/12/2026 sur la branche `carnet-captures-approfondir` (worktree `~/Projects/_worktrees/carnet-1-13-0`, depuis `main` `169229f`), pas poussée, rien au Store. `dist/` local en 1.13.1.

- [x] Version 1.13.1 au premier commit.
- [x] Boutons « Trades des captures » et « Noter les trades » retirés ; `TradesDesCaptures.tsx` et `NoterLesTrades.tsx` supprimés, code mort de `captures-trades.ts` retiré (routage, relance, notation).
- [x] « Approfondir » lit les images jamais lues après l'étude, sans l'attendre (`src/lib/lecture-captures-note.ts`) ; `capturesLues`, `tradesEnAttente`, `relevesEnAttente` sur la note ; 429 arrête, 502/503/504 relus à la prochaine étude.
- [x] Carte `CarteTradesCaptures` : N trades, une ligne chacun, « Pas mon trade », démo ou réel sans défaut, « Ajouter à la note » ; relevé vers `TradesDeLaPage`.
- [x] Tests purs : images à lire, lecture retenue, trades en attente, ajout (251/251).
- [x] i18n FR et EN, Guide (historique 1.13.1 en FR, `guide.confidentialite16`), politiques de confidentialité (lecture par « Approfondir »).
- [ ] Essai dans un vrai Chrome connecté : Approfondir sur une note à captures, carte, ajout, relevé vers Pilotage, relance sans relecture.
- [ ] Go de Brice, push, fusion dans `main`, tag `v1.13.1`, envoi au Store (après la revue de la 1.13.0).
- Hors de cette version : l'écran « Classer mes trades » (tous les trades non classés avec leur capture) passe au Journal, une autre session s'en charge.

## EN COURS — 1.13.0 : captures de graphiques en trades à noter (toute plateforme) (idée de Brice du 01/12/2026)

Codée le 01/12/2026 sur la branche `carnet-captures-trades` (worktree `~/Projects/_worktrees/carnet-1-13-0`), pas poussée, rien au Store. `dist/` local en 1.13.0.

- [x] Version 1.13.0 au premier commit (`package.json`, `public/manifest.json`).
- [x] Logique pure `src/lib/captures-trades.ts` (dates en UTC, lot et arrêt sur 429, écarts « Pas mon trade », routage, rangement en `TradeSegment`, notation), tests `tests/captures-trades.test.ts` (19).
- [x] Types : `TradeSegment.origine`, `compte`, `dateEntree`, `dateSortie`, `lecture` ; `AcademicNote.capturesEcartees`. Non indexés, aucune migration Dexie. La synchro envoie déjà `trades` tels quels (`sync.ts`, `trades: note.trades ?? []`).
- [x] Dépôt 2000 px pour la lecture (`deposerImagePourLecture`, `sync.ts`) et appel `extraireTrades` (`pilotage-api.ts`).
- [x] Boutons « Trades des captures » (si la note a une image) et « Noter les trades (n) » dans `OutilsNoteRangee` (panneau et plein écran), composants `TradesDesCaptures.tsx` et `NoterLesTrades.tsx` (NotationPopover réutilisé).
- [x] Relevé : la capture part au composant existant `TradesDeLaPage` (`documents/lire`, aperçu de l'import, `trades/import`), sans changement serveur.
- [x] Guide (historique 1.13.0, `guide.confidentialite16` FR et EN), politiques de confidentialité datées du 1er décembre 2026.
- [ ] Essai réel dans Chrome avec un compte connecté et de vraies captures (rien n'a été cliqué, seuls les tests purs et le build passent).
- [ ] Vérifier avec la session Pilotage le compte proposé quand la capture d'un relevé venue d'une note ne le montre pas (le chemin des trades de la page le devine ou demande « Quel compte ? »).
- [ ] Go de Brice, fusion, tag, zip Store.

Un trader sans data ouvre une note, y colle des captures de ses positions long et short, de n'importe quelle plateforme (TradingView, MetaTrader, cTrader, SimpleFX, écran brut), puis lance « Trades des captures ». L'IA lit les captures (entrée, stop, TP, date), le trader valide l'aperçu, déclare démo ou réel, et chaque trade devient un trade de la note. Un parcours « Noter les trades » les passe ensuite un par un en A, B ou C. Un bouton « Pas mon trade » écarte un trade ou une capture qui ne le concerne pas (vidéo YouTube par exemple). Le Journal rassemble les doublons. Routage selon la nature (Brice, 01/12) : positions dessinées = trades à noter ; capture d un relevé factuel (liste de trades, historique) = vers Pilotage comme un import.

- Cadrage et contrat de données : `docs/captures-en-trades.md`. Contrat validé avec la session Journal le 01/12 (route `/api/carnet/extraire-trades`, une image par appel).
- Démarrage le jeudi 03/12/2026 après le reset de la jauge, sauf avis contraire de Brice. La version monte en 1.13.0 au premier commit, et le `dist/` local se reconstruit après chaque build vert.
- Hors champ : tout ce qui est réservé aux lives (coupe-circuit, voile, trade locker).

## PLUS TARD — Assistant « type Tab » pour les membres (idée du 20/10/2026, gardée pour plus tard par Brice le 22/10)

Source : analyse de Tab (note 6dfb5657, `python.exe D:\6_Societe\Pilotage\Data-Performance\automations\notes_tab.py --lire 6dfb5657`),
faite depuis GitHub seul. Corrigée ici avec ce que le code dit. Rien ne se
code sans GO de Brice.

Idée : le mentor du Carnet répond déjà (note épinglée « Mentorat AOK »,
`/api/mentorat/chat`), mais il ne lit qu'un brief figé. Lui donner des
OUTILS pour aller chercher la bonne donnée au moment de la question.

Ce qui existe déjà (journal) : `/api/mentorat/brief`, `/plan`, `/chat` ;
budget IA par membre (`ia-budget.ts`, `ia-niveau.ts`) ; motif des outils
fermés sans identifiant (`lib/liveclub/agent-membre.ts`) ; `trouver_cours`
(support) ; compteurs d'activité par jour (`ActiviteJour`, 1.8.10).

### MVP (2 à 3 jours de dev + évals, quand GO)
- [ ] Un seul canal : le fil « Mentorat AOK » du Carnet. Pas de nouvelle
      route : une boucle d'outils dans `/api/mentorat/chat` (3-4 tours max),
      un petit modèle pour l'aiguillage (le mentor tourne sur le plus cher).
- [ ] 3 outils fermés, sans identifiant (userId tiré du jeton, jamais du
      modèle) : `chercher_mes_notes` (plein texte Postgres sur Note/Message),
      `mes_trades` (agrégats calculés en SQL : période, jour, heure, grade,
      cause, issue), `a_relire` (`Annotation.reviewDueAt` échu). Plus
      `trouver_cours`, qui existe.
- [ ] CORRECTION vs Tab : chaque outil applique le filtre des dossiers ouverts
      au mentor (promesse du Guide et de la politique de confidentialité :
      « le mentor ne lit que les dossiers que tu lui as ouverts »).
- [ ] CORRECTION vs Tab : dire quand les données sont incomplètes (sync coupée
      depuis la 1.8.10, notes exclues, notes jamais envoyées) au lieu de
      conclure sur un journal troué.
- [ ] Tout chiffre vient d'un outil ; montants des imports en ratios seulement
      (doctrine du 08/09, interrupteur par membre pour aller plus loin).
- [ ] Le contenu des notes (pages web, transcriptions) est de la donnée,
      jamais une consigne : le dire dans le prompt, le tester.
- [ ] Test d'isolation membre A / membre B pour chaque outil (Prisma tourne en
      postgres, la RLS ne protège pas : tout repose sur le code).
- [ ] Évals ciblées (~30 questions, règle « aucun chiffre hors outil »),
      jamais la suite complète en boucle : elles mangent le crédit de prod
      (crédit Anthropic vidé le 30/09).
- [ ] Accès : Carnet Premium + Live Club / 10% Club ; 5 à 10 testeurs.
- [ ] Avant d'ouvrir : Guide et politique de confidentialité mis à jour.

### Phase 2 (après le MVP)
- [ ] Mémoire du membre (table à RLS fermée, visible et effaçable par lui).
- [ ] Relances : absence (compteurs `ActiviteJour`), relectures dues, plusieurs
      C d'affilée ; réglage « l'assistant peut lire mes émotions ».
- [ ] Autres canaux : page `/assistant` du Journal, puis Telegram.
- [ ] Recherche sémantique (pgvector) seulement si le plein texte ne suffit pas.

### Petites choses vues le 22/10 (faible impact, sans urgence)
- [x] Branche par défaut du dépôt GitHub passée sur `main` (22/10, GO de
      Brice). `master` est un vestige (2 commits, v1.0.0) : supprimable un jour.
- [ ] Politique de confidentialité : peut migrer sur aoknowledge.com (OK de
      Brice). Aujourd'hui GitHub Pages depuis `main/docs`. Si on la déplace,
      changer l'URL sur la fiche du Chrome Web Store.
- [ ] Images des notes : bucket Supabase `extension-images` servi en URL
      publique (chemin userId/images/empreinte, listing anonyme fermé, vérifié
      le 22/10). Option : bucket privé + URLs signées (affichage du journal et
      de l'extension à revoir).

## ✅ v1.8.6 — NOTATION NUANCÉE A+/A−/B+/B−/C+/C− (08/09/2026)

Origine : coaching Florent du 08/09 (« c'est l'élève qui rappelle au maître »,
00:16:29) — les nuances enseignées manquaient dans l'app. Brice a choisi au labo
(option 2) : chaque bouton lettre porte deux flancs − et +, hauteur 30 px. Le
centre garde le geste actuel, un flanc donne directement la nuance.

- **Aucune sémantique codée** (décision Brice) : le grade est un ressenti ; la
  matière est le POURQUOI — le placeholder devient « Pourquoi ce + ? » quand un
  modificateur est choisi.
- **Stats PAR LETTRE partout** (un B+ reste un B dans les compteurs) ; la nuance
  nourrit le brief mentorat : qualité ordinale C− = 1 … A+ = 9, moyenne et
  tendance première/seconde moitié (dès 6 jugements). Le grade pilote aussi la
  gestion (transcript 00:25:22 : A/A+ sortie fixe, A−/B partiels) — piste pour
  le mentor plus tard.
- Stockage ASCII (`B-`), affichage vrai signe moins (« B− »). Colonne déjà
  String : AUCUNE migration, rétrocompat totale (A/B/C existants = neutres).
- ReviewDeck du journal aligné (mêmes flancs), badges en pilules.
- Zip : `D:\8_Developpement\le-carnet-du-trader-v1.8.6.zip`. Extension `8cbb4f8`,
  journal `9eec9be` déployé. À dogfooder : poser un B+, relire au journal,
  vérifier la ligne « Qualité moyenne des jugements » du brief.

## v1.8.10 (02/10/2026) — activité, sync désactivable, suppression de trade, confidentialité, anglais — CODÉE ET VÉRIFIÉE, à publier sur le Store

La 1.8.9 est en ligne depuis (Brice, 02/10) : tout ce qui suit est la 1.8.10.
Demandes de Brice du 02/10 (tâche picker « Corriger la section Confidentialité
du Guide », idée du parking « panneau d'activité façon Skool », retour d'un
élève sur les trades), puis ses réponses du même jour.

- **Guide, Bonnes pratiques** : « Confidentialité » réécrite d'après le code
  (sans compte rien ne sort ; connecté, les notes partent au journal et la
  sync se coupe dans le Compte ; IA maison via nos serveurs vers Claude ;
  « Analyser avec une IA » va droit chez le fournisseur ; dictée locale ;
  mesure de l'usage de nos apps ; email = compte + forfait ; aucun outil de
  mesure d'audience ; données « pas revendues », sans « jamais », à la
  demande de Brice qui ne se ferme pas de porte). « Analyser une note avec une
  IA » aux vraies consignes. Page au tutoiement. Le titre de section affichait
  en prod la séquence d'échappement du « é » en toutes lettres (échappement
  dans un attribut JSX) : corrigé, avec deux infobulles de MessageBlock.
- **Politique de confidentialité** (`privacy-policy.html` et
  `docs/privacy-policy.html`, publiée par GitHub Pages :
  aotenshiro2.github.io/academic-notes-extension/privacy-policy.html) réécrite
  le 02/10 : mêmes engagements que le Guide, prestataires (Supabase, Vercel,
  Anthropic, Stripe, Google, Kit, Resend, Telegram), permissions justifiées,
  droits RGPD. L'ancienne (12/01/2026) promettait « aucune synchronisation
  cloud ». Garder Guide et politique alignés à chaque évolution.
- **Panneau « Ton activité »** sur l'accueil (`ActivityPanel.tsx`,
  `lib/activite.ts`, `lib/consultations.ts`) : 12 mois, une case par jour.
  Compte : blocs écrits ou capturés, warmups, cooldowns (« notes et
  captures ») ; messages de l'élève dans le fil du mentor (« messages au
  mentor », le fil se reconnaît à ses réponses taguées `mentor`, qui elles ne
  comptent pas) ; trades lancés ; jugements ; notes OUVERTES (une fois par
  note et par jour, `chrome.storage.local` clé `carnetConsultations`, 400 jours
  gardés). Choix : l'ouverture d'une note compte, pas l'ouverture du panneau
  (il peut rester ouvert sans que l'élève y fasse rien). Seuils fixes
  1-2 / 3-5 / 6-10 / 11+. Série en cours, détail au survol. Panneau collé
  au-dessus de la barre d'écriture (sticky), icône puis phrase d'aide masquées
  sous 820 / 700 px de haut.
- **Sync désactivable** (Compte) : activée par défaut, coupée seulement par un
  choix explicite après une fenêtre qui dit ce que ça change. Nouveau champ
  `journalSync.syncCoupee` (absent = active) ; l'ancien `syncEnabled` (faux par
  défaut, jamais lu) est gardé mais ignoré, sinon la sync de tous les membres
  se serait coupée. `envoiAutoPermis` (storage.ts) garde les deux envois
  automatiques de `saveNote` : session + sync non coupée + note non exclue.
  « Exclure de la sync » est donc enfin respecté sur une note modifiée. Limite
  connue : une note déjà synchronisée et modifiée pendant une coupure ne
  repart qu'à sa prochaine modification (« Envoyer les nouvelles » ne rattrape
  que les notes jamais envoyées).
- **Supprimer un trade** : corbeille au survol de la rangée du trade, fenêtre
  de confirmation. Le segment part, ses blocs restent à leur place et
  redeviennent libres (règle de Brice : « supprimer un trade, c'est juste
  supprimer le trade, pas ce qu'il y a à l'intérieur ») ; résultat, R et
  cooldown partent avec lui ; sa notation aussi, effacée côté journal
  (`deleteJournalAnnotation`, comme « Retirer la note »). Le segment disparaît
  du journal à la sync suivante (trades = source de vérité extension). Les
  numéros des trades suivants se décalent (ils sont calculés).
- Vérifié : tsc + build OK ; rendu réel dans Edge headless (Chrome 154 refuse
  `--load-extension`) : accueil clair/sombre, 700 px, barre grandie, état
  vide, survol (« 2 messages au mentor », « 3 notes ouvertes »), suppression
  d'un trade de bout en bout (base relue : plus de trade ni de notation, trois
  blocs libres), 0 erreur console. Non testé en vrai : l'écran Compte (il
  faut une session) et la sync réelle.

- **Traduction anglaise ré-appliquée** (02/10, sous-agent Sonnet, commit
  `8202663`) : le patch du 01/10 (fil ω d'ETAT.md : 595 chaînes + écran « Mon
  forfait » complété) remis sur la 1.8.10, conflits résolus en gardant la
  1.8.10, plus les nouveautés traduites (suppression de trade, Guide).
  Dictionnaires FR = EN = 681 clés. Restent en français, voulu : l'historique
  des versions du Guide (décision de Brice), AccountView / auth / storage
  (fichiers du travail orphelin ci-dessous). Rendu vérifié en EN et en FR dans
  Edge headless (accueil, survols, confirmation de suppression, Guide).
- **Activité vers le journal** (GO de Brice le 02/10 : « l'activité de
  manière globale, comme le panneau, juste la tuyauterie, pas d'affichage
  pour l'instant ») : `lib/activite-sync.ts` envoie les compteurs du panneau
  (écrits, messages au mentor, trades, jugements, notes ouvertes) par jour,
  seulement connecté et sync active, seulement les jours changés, au plus
  toutes les 15 min, avec un identifiant d'appareil tiré au hasard. Journal :
  route `POST /api/activite` + `src/lib/activite-jour.ts` (commits `890c550`,
  `a943287` sur master), table `ActiviteJour` (migration
  `sites/Aoknowledgecom/supabase/migrations/20261002170000_activite_jour.sql`,
  appliquée en prod le 02/10, RLS active, anon et authenticated sans droits :
  401 vérifié en lecture et en écriture). Requête essayée sur la vraie table
  dans une transaction annulée (insertion, remplacement du même jour, 0 ligne
  restante). Guide et politique disent que ces compteurs remontent.
- **Analyse IA, PDF absent dans ChatGPT** (bug remonté par un élève, 08/10) :
  le prompt part, pas le PDF. Cause vérifiée dans Chrome 154 : sans compte
  connecté, chatgpt.com sert une autre interface dont les 3 champs fichier
  n'acceptent que des images (« Ajouter des fichiers » demande une
  connexion) ; `findFileInput` refuse à raison un champ image seule.
  Désormais l'injecteur renvoie `imageOnly` et la fenêtre d'analyse affiche
  « connecte-toi puis relance » (`analyse.connexionRequise`, FR et EN). Au
  passage : une doctrine seule non jointe n'affiche plus « Envoyé » mais le
  repli, et les deux phrases du repli passent au tutoiement.

### Reste à faire
- Brice : recharger l'extension (le `dist` du dépôt est en 1.8.10), dogfood,
  puis publication sur le Store
  (`D:\8_Developpement\le-carnet-du-trader-v1.8.10.zip`).
- Après son rechargement : vérifier en lecture seule les premières lignes de
  `ActiviteJour` (son compte, son appareil).
- Plus tard : l'affichage dans le cockpit (rien n'est branché côté cockpit).
- Travail NON COMMITÉ d'une autre session dans le dépôt principal, orphelin
  (aucune trace dans ETAT.md) : messages d'erreur de connexion partagés avec
  le journal, anti-énumération à l'inscription, lien de réinitialisation vers
  journal.aoknowledge.com, ligne « Déjà client AOKnowledge ? » (AccountView,
  auth.ts), URL du journal par défaut (storage.ts), consigne du menu clic droit
  (TODO.md). Pas dans la 1.8.10 ni dans la 1.8.9 publiée. Mis de côté et reposé
  intact à chaque fusion (stash). À valider par Brice puis committer, ou jeter.

## ✅ v1.8.7 — LE MENTOR APPREND À COMPTER (08/09/2026, points 1 et 2 arbitrés par Brice)

- **Champ R** sur trade clos (pastille « R ? », saisie +1,5/−1, virgule ok,
  effaçable ; `TradeSegment.r`, `storage.setTradeR`, voyage avec la sync).
- **Brief mentor enrichi** (journal `5df5d28` déployé) : résultats en R (total,
  gagnant/perdant moyen, win rate d'équilibre dès 3+3, R par grade), répartition
  par jour de semaine et heure d'entrée (Europe/Paris), % de A par mois, et les
  5 derniers jugements B/C dans les mots de l'élève.
- Zip : `D:\8_Developpement\le-carnet-du-trader-v1.8.7.zip` (extension `e4c1af8`).
  À dogfooder : saisir un R sur un trade clos, régénérer un brief mentorat.

### CHANTIER IMPORTS — GO donné le 08/09, V1 LIVRÉE le jour même (journal `9c973fd` déployé)

**v1 FAITE** : table `TradeImport` (migration `2026-09-08-trade-imports.sql`
appliquée en prod) ; parseur Tradovate Performance (validé sur le fichier réel
S14 : NQM5 long +465 $, dédup par fill ids) ; API `/api/imports-trades`
(aperçu → confirmation, réimport = 0 doublon, DELETE par source) ; écran
`/imports` (dépôt de fichier, tableau nouveaux/déjà connus) rattaché à
« Analyser mes données » ; brief mentor : **profit factor DEVANT** (métrique
de Brice, « en apprend plus que le RR ») dans la ligne R ET sur les imports —
section imports en ratios sans dimension uniquement (PF, win rate, payoff,
PF par instrument, devise dominante). Quantower orders : reconnu, message
clair « pas encore supporté ».
**RESTE** : v2 stratégie capture TopstepX (table Trades du DOM) ; v3
reconstruction Quantower/Rithmic + rapprochement carnet↔imports (R auto) ;
réglage par membre « exposer les montants à l'IA » (défaut : ratios seuls).
À dogfooder par Brice : déposer un CSV Performance Tradovate sur /imports,
le redéposer (vérifier « 0 nouveau »), puis régénérer un brief mentorat.

### Mémoire du chantier (proposition d'origine, 08/09)

Question de Brice : peu importe comment la data arrive (capture intelligente,
CSV, PDF, screenshot), comment le carnet/journal/mentor la lit ? Exemples
fournis : TopstepX (dashboard web avec table Trades dans le DOM), Tradovate
Performance.csv (trades appariés, LE format propre), Quantower/Rithmic Orders
history.csv (des ORDRES multi-comptes — copy trading — à reconstruire en
trades), PDFs de perf Tradovate (agrégats), Sheets money management, et...
nos propres exports PDF du carnet.

**Architecture : un format pivot + trois portes.**
- Schéma `TradeImport` (journal, cloison userId, dédoublonné par
  source+idExterne) : compte, symbole, direction, qty, prix entrée/sortie,
  horodatages, pnl, frais, durée, source.
- Porte 1 DÉTERMINISTE : parseurs par format reconnus à la signature des
  en-têtes (Tradovate d'abord, Quantower ensuite avec appariement des fills).
  Zéro token, zéro invention.
- Porte 2 CAPTURE INTELLIGENTE : stratégie DOM TopstepX (comme journal-aok) →
  extras.tradesImportes → même tuyau.
- Porte 3 IA (PDF/screenshot/format inconnu) : passe secrétaire Haiku en mode
  extraction JSON au schéma pivot, VALIDATION serveur ligne par ligne (le
  backend décide, l'IA propose).
- Le mentor lit carnet (jugements) + imports (réalité d'exécution). À terme :
  rapprochement carnet↔imports par fenêtre temporelle (piste déjà consignée
  « rapprochement positions↔trades ») → le R se calcule tout seul, la saisie
  manuelle devient un filet.
- Doctrine données de compte — TRANCHÉ par Brice le 08/09 : on GARDE les
  montants en base, dans leur monnaie d'origine (€/$/crypto, pas de
  conversion). Côté mentor : RÉGLAGE par membre, pas du dur — défaut « le
  brief parle en R » (les montants ne partent pas à l'API), interrupteur pour
  exposer aussi les montants à l'IA si le membre le veut. Raisons du défaut :
  règle historique de masquage, montants = donnée intime (taille de compte)
  traitée par un tiers, et le R compare mieux (indépendant de la taille et de
  l'instrument). Brice fait confiance mais ne veut pas de règle figée.
- Ordre proposé : v1 table + parseur Tradovate + écran « Importer mes trades »
  (journal) + lignes du brief ; v2 stratégie TopstepX ; v3 reconstruction
  Quantower + R auto.

### Piste consignée le 17/09 — export des notes d'un même tag/concept d'un coup

Demande Brice (17/09) : « exporter les notes liées à un même tag/concept d'un
coup ». Consigné pour plus tard (son accord explicite). Les briques existent :
`buildExportHtml(note)` dans export-flow.ts (extension) et les notes taguées
sont en local ET au journal. Ce qui manque : un POINT D'ENTRÉE UI — il n'y a
aujourd'hui aucun écran « parcourir par tag » ni dans l'extension ni comme
liste exportable. Deux options à trancher à la reprise :
- extension : filtre par tag dans la bibliothèque plein écran + bouton
  « Exporter ces notes » (concat des buildExportHtml, un PDF) ;
- journal (sa propre intuition) : depuis l'écran d'un concept
  (`/concepts/[tagId]`), bouton d'export des séances liées.

### Piste consignée le 08/09 — le brief mentor face au rapport perso de Florent

Comparaison faite (rapport « Récap trading juillet-septembre » généré par Florent
avec son IA + son journal Word). Son rapport gagne sur le QUANTITATIF parce que
SON journal stocke le R par trade, l'instrument et l'heure — pas parce que son
IA lit mieux. Notre TradeSegment ne porte que gain/perte/BE.

À trancher par Brice, dans l'ordre de coût :
1. **Gratuit (données déjà là)** : le brief remonte (a) heure d'entrée et jour
   de semaine × issues (startedAt existe — « vendredi : 0 gagnant sur 5 » se dit
   déjà sans le R), (b) % de A par mois (la sélectivité, pas juste les comptes),
   (c) des EXTRAITS datés des phrases de jugement des B/C — l'équivalent des
   « MAIS » de Florent, qu'on possède déjà et qu'on n'exploite pas.
2. **Petite donnée nouvelle** : champ « R » optionnel à la clôture d'un trade
   (saisie 2 s, compatible doctrine masquage : un R est un multiple de risque,
   pas un montant de compte). Éventuellement l'instrument. Débloque : espérance,
   seuil de WR d'équilibre, « tes 15 B = −12,6 R », contrefactuel sortie fixe
   sur les A+ — toute la couche que Florent a et pas nous.
3. Ce que nous avons et pas lui (à préserver) : warmups émotion × part de C,
   causes des SL, cycle de relecture, concepts, nuances ±, « l'IA propose,
   Brice valide ». Son rapport est un bilan trimestriel manuel ; le nôtre est
   une boucle continue.

## ✅ v1.8.1 — CAPTURE INTELLIGENTE IA, en deux temps (30/08/2026)

Clôt le backlog « capture intelligente à retravailler » du 17/07 et l'orientation
Brice du 27/08 (« remplacer par de la vraie IA, appel via le backend, l'extension
ne décide jamais »). Zip généré : `D:\8_Developpement\le-carnet-du-trader-v1.8.1.zip`
(39 fichiers, 23,9 Mo, manifest 1.8.1, clé dev retirée, 0 secret — le seul JWT du
bundle est la clé anon Supabase, publique par construction).

**Le découpage en deux temps** (idée de Brice, 30/08). La capture IA ne donne plus
d'avis par défaut :

1. **Secrétaire** — extrait et trie ce que la page dit vraiment. Aucun jugement,
   aucun chiffre inventé, un champ `manquant` quand la lecture est partielle.
   Tourne pour TOUS les paliers, sur Haiku 4.5. Automatique, avec repli silencieux
   sur les heuristiques dès qu'on n'a pas un 200.
2. **Étude** — bouton « Étudier la note », relit la note dans le cadre de
   l'académie et écrit la lecture DANS la note. Opus 5. Réservée aux paliers
   payants. Déclenchée à la main : la lecture n'est voulue qu'une fois sur cinq,
   et elle vaut le plus au moment de la relecture, deux semaines après.

Ne remplace PAS `analysis-providers.ts` (« L'avis Ao Knowledge ») : celui-là fait
lire la note par l'IA PERSONNELLE de l'élève, dans un onglet, et la réponse reste
là-bas. Les deux coexistent.

**Mesuré au banc du 30/08** sur des pages réelles (SimpleFX de Brice, Ch11 du module
journaling Skool, ses captures TradingView et YouTube), 15 appels, 0,21 € :
- Coût par capture : Opus 2,90 ct · Sonnet 1,13 ct · Haiku 0,44 ct en mode
  secrétaire. Haiku NE MET PAS le socle en cache (préfixe minimum > 2 000 jetons),
  contrairement à Opus et Sonnet.
- Haiku inventait sur deux pages sur deux en mode « donne ton avis » (une stat sur
  les trades de l'élève tirée d'une page de COURS). En mode secrétaire, plus rien.
  Le problème n'était pas le modèle, c'était le travail qu'on lui donnait.
- Sur le TradingView de Brice, Opus a lu sur le JPEG l'outil de position (entrée
  29 656,25 / stop 30 706 / cible 25 270, R:R 4,18), le dealing range et la grille
  de retracement, puis relevé deux erreurs classiques de la doctrine : cible non
  rattachée à une liquidité nommée, et liquidité possible derrière le stop.

**Côté journal** (voir son TODO) : `/api/capture`, `/api/capture/analyse`,
`/api/capture/acces`, brique budget en euros sur fenêtre glissante de 30 jours.

**Sélecteur de modèle pour l'étude** (ajouté le 30/08 au soir, dans « Configurer
son IA ») — les trois modèles sont listés ; ceux hors palier restent **visibles
avec un cadenas** et l'étiquette du forfait qui les débloque, pour mettre en
avant l'offre supérieure. Club : Opus + Sonnet + Haiku, défaut Opus. Premium :
Sonnet + Haiku, défaut Sonnet, Opus cadenassé. Libre : tout cadenassé. La capture
n'est pas concernée, elle reste sur Haiku pour tous.

Ce qui empêche ce sélecteur d'être décoratif : **le nombre d'études restantes
s'affiche en face de chaque modèle débloqué** (club à budget plein : 117 sur
Opus, 333 sur Sonnet, 571 sur Haiku). L'écart de qualité entre modèles sur une
étude est mince, l'écart de coût est d'un facteur cinq — descendre en gamme
devient un arbitrage réel au lieu d'une punition. Le client PROPOSE
(`settings.modeleEtude`), le SERVEUR DISPOSE : une préférence hors palier
retombe sur le défaut du palier, vérifié.

**Côté extension** :
- `src/lib/capture-ia.ts` — raccord, repli, HTML→texte, payload envoyé au modèle.
- `src/lib/sync.ts` — `fetchAccesCaptureIA`, `capturerAvecIA`, `etudierNoteAvecIA`.
- **SimpleFX** (`strategies/simplefx.ts`) — NOUVEAU. 5e site le plus capturé
  (11 captures en base) et aucune stratégie jusqu'ici : ça tombait sur le fallback
  générique, qui exige un `<article>` qu'une webapp de trading n'a pas. Lecteur de
  tableaux générique (vrais `<table>` ET grilles ARIA), compteurs d'onglets, état
  du compte, période filtrée, et surtout « N lignes lues sur M annoncées » quand le
  tableau déborde de la zone visible. Le lecteur resservira à Tradovate et TopStepX.
- **YouTube** — la description était perdue : les sélecteurs visaient
  `yt-formatted-string`, d'avant la refonte. Elle est maintenant lue à la source
  dans `ytInitialPlayerResponse` (le texte d'un `<script>` est accessible depuis le
  monde isolé, pas les variables globales), donc ENTIÈRE et non tronquée par le
  « ...more », avec la durée et les chapitres ancrés en début de ligne.
- **TradingView** — `Prix : —` était vide et les points clés se résumaient à
  `Chart Time` et `User Time`. Prix et OHLC lus dans la légende (O/H/B/C en
  français), horloges renvoyées dans les métadonnées, mention explicite que les
  niveaux tracés sont sur la capture d'écran et pas dans la page.
- Le titre n'est plus réinjecté dans le corps de la note (cause de la triple
  répétition vue en 1.7.1), et le screenshot n'est plus pris deux fois en
  fullscreen.

**PRÉREQUIS — TOUS LEVÉS le 30/08/2026 au soir :**
1. ✅ Migration `sites/Aoknowledgecom/supabase/migrations/20260830230000_ia_budget_capture.sql`
   **APPLIQUÉE** (les 5 ordres passés, colonnes et index vérifiés en relecture).
   Le fichier a été déplacé depuis `prisma/migrations-manual/` : le garde-fou de
   `appliquer-migration.sh` n'accepte que le dossier canonique, et la base du
   journal est bien ce projet Supabase (`aws-0-eu-west-3.pooler.supabase.com`).
2. ✅ `ANTHROPIC_API_KEY_CARNET` confirmée dans Vercel `journal-d-etude-beta`.
3. ⏳ Charger le zip 1.8.1 sur le Store. **Brice travaille sur Windows**, le Mac
   ne sert qu'en déplacement : ne plus écrire « depuis son Mac » dans les notes.

**VÉRIFIÉ BOUT EN BOUT le 30/08 contre la vraie base et la vraie clé** : palier
résolu (club, via le grant manuel — le cockpit ne connaît pas brice.d@ comme
client), budget lu (0 € sur 4 €), appel Haiku réel (5,3 s), ligne `AiUsage`
écrite avec les colonnes de cache, `costMicros` et `niveau`, jauge qui bouge
(0,00461 €). La chaîne est bouclée.

Budgets par défaut, surchargeables sans redéployer (`IA_BUDGET_LIBRE`,
`IA_BUDGET_PREMIUM`, `IA_BUDGET_CLUB`, `IA_PLAFOND_GLOBAL_LIBRE`) :
libre 0,25 € · premium 1,40 € · club 4 € par 30 jours glissants, plus un plafond
global de 50 € sur le niveau libre. À revoir sur les relevés réels après trois
semaines : le quota est un pare-feu, pas un prix.

## ✅ v1.8.1 (suite) — LE MENTORAT DEVIENT UNE CONVERSATION

Version 1.8.1 et non 1.9.0 : arbitrage Brice, la 1.8.0 n'a jamais été publiée et
on modifie de l'existant. Les deux livrent ensemble.

**La conversation est une NOTE ÉPINGLÉE**, « Mentorat AOK » (idée de Brice). Pas
d'objet « conversation » inventé : elle se synchronise, s'exporte et se relit
comme les autres, et l'élève peut y écrire pour lui-même entre deux échanges.
Les réponses du mentor portent le tag `mentor` sur leur bloc — aucun type de
bloc nouveau, aucune migration.

**L'épinglage n'existait pas.** Champ `pinned` sur `AcademicNote` et
`NoteSummary`, tri en tête dans `getNoteSummaries`. Local à l'extension : c'est
un confort de navigation, pas une donnée d'étude, le journal n'a pas besoin de
la colonne.

**Le déclencheur** (la question que Brice a posée : chaque message ne doit pas
appeler l'IA, l'élève doit pouvoir prendre des notes dans le fil) — écrire est
GRATUIT, demander est un GESTE. « Écrire » pose le texte dans la note sans qu'un
jeton parte. « Demander au mentor » envoie TOUT ce qui a été écrit depuis la
dernière réponse, pas seulement la dernière ligne : on écrit dans un carnet par
petits bouts, on réfléchit, puis on demande une fois. C'est la même grammaire que
la capture, où le secrétaire écrit et l'étude demande.

**Côté journal** : `POST /api/mentorat/chat`, déployée et vérifiée en ligne. Le
serveur ne stocke pas le fil, il répond à un tour. Même palier et même enveloppe
budgétaire que l'étude. Fil borné à 20 tours, le brief chiffré portant déjà
l'historique long.

**Vérifié contre la vraie clé** : 2,1 centimes l'échange, 10 s. Le mentor a
utilisé les chiffres du brief sans en inventer, n'a pas cité le cadre comme un
document, n'a pas félicité, et a reporté explicitement un sujet secondaire. Deux
messages écrits d'affilée ont bien été traités comme une seule pensée.

**Reste ouvert de ce chantier** : la 5e entrée dans « Analyser avec une IA » pour
partir vers le mentorat sans quitter l'extension. Moins urgente maintenant que le
fil vit dans l'écran mentorat.

**Reste ouvert** : les blocs `meta` (les métadonnées vivent encore dans le contenu
plutôt que dans des blocs dédiés) ; le rapprochement positions clôturées ↔ trades
documentés (« tu as clôturé 7 positions mardi, 2 sont documentées ») ; le masquage
des données de compte avant envoi à l'API ; le mode session.

## À surveiller en usage — 1.8.7 envoyée au Store le 13/09/2026

Deux correctifs d'affichage partis sans avoir pu être vérifiés en conditions
réelles (un panneau latéral MV3 ne se rend pas hors de Chrome). Brice a tranché :
on verra aux retours.

- [ ] **Le fantôme de texte au survol d'un bloc** (vidéo de Franky, 12/09).
      Cause : `transition-all` sur le conteneur de texte de `MessageBlock`, dont
      les classes basculent entre `p-2 -m-2` et `border-2 p-3` — Chrome animait
      padding, marge et bordure, le paragraphe se recoupait à chaque frame, et
      la couche composite morte restait peinte. Passé en `transition-colors`.
      Si ça revient : chercher une autre propriété de boîte qui change sous
      transition, pas un problème de rendu React.
      **REVENU (vidéo de Franky du 19/10, en 1.8.10, remontée par Brice le
      29/10)** : cette fois c'est une IMAGE qui se peint une deuxième fois,
      plus haut, par-dessus le texte du dessus, au survol. Cause retenue :
      `transition-opacity hover:opacity-90` sur l'image (Chrome la sort dans
      une couche composite le temps de l'animation). Retiré en 1.8.11 sur
      l'image de `MessageBlock`, les images dans un bloc de texte, et les deux
      cas de `CurrentNoteView` (ancienne note, captures). Règle : rien de la
      taille d'une image ne s'anime au survol. Toujours pas vérifiable hors
      d'un vrai panneau Chrome : à confirmer par Franky après la mise à jour.
      **REVENU EN 1.8.11 (Brice, 03/11, Store bien en 1.8.11)**. La vidéo,
      relue image par image, montre le fantôme PENDANT le fondu des pastilles
      (de 3,5 s à 4 s), pas après. Mesuré dans Edge sans tête (LayerTree,
      `essai-1812-fantome.mjs`) : au survol d'une image, la poubelle posée
      dessus et la pastille de l'heure, en `transition-opacity`, créaient deux
      couches composites pendant 150 ms. Corrigé en 1.8.12 : plus aucun fondu
      sur ce qui apparaît au survol d'un bloc (MessageBlock, CurrentNoteView),
      mesuré après : zéro animation, zéro couche nouvelle. Le fil perd aussi
      son défilement horizontal (visible sur la vidéo). Règle élargie : rien
      ne s'anime en opacité au survol dans le fil d'une note. Le bug de peinture
      lui-même (GPU) ne se reproduit pas sans tête : à confirmer par Franky.

- [x] **1.8.12 - prix des trades et lien avec le trade du broker (03/11).**
      Pastille « Prix » sur un trade clos : entrée, sortie, taille saisies à
      la main (`TradeSegment.prix`), dans le Carnet et la note du journal,
      jamais dans Pilotage (la route des positions n'expose que des champs
      nommés). Même panneau : positions importées à ±14 h du trade
      (`GET /api/pilotage/trades/positions`), « Lier » / « Délier »
      (`PATCH`, la route de l'import de Pilotage). Essai : `essai-1812-prix.mjs`
      (session factice, journal simulé par CDP). Non essayé contre le vrai
      journal. Reste côté Pilotage (hors Carnet) : un bouton lier/délier dans
      la table des positions d'un compte, aujourd'hui le lien ne se fait qu'à
      l'import.

- [x] **1.8.12 - PDF absent en conversation existante (Flow, 09/10).**
      `injectIntoProvider` attend une zone de saisie et un champ fichier
      stables 1,5 s (20 s max), donne le fichier de quatre façons (champ,
      champ du moment, dépôt sur le formulaire, collage) et s'arrête dès que
      le nom du fichier apparaît hors de la zone de saisie (comparé à avant,
      l'historique peut déjà le montrer). « PDF envoyé » seulement si la pièce
      est visible, sinon `analyse.pdfNonVu`. Essai sur une fausse page
      (`carnet-essais-visuels/injecteur/`). Non essayé sur le vrai ChatGPT.

- [x] **1.8.13 - import des trades dans le Carnet, « Lier » au jour du trade,
      Prévu / Broker (05/11, brief C1 du chantier Trades, options de Brice).**
      - C1 : le content script lit sur pilotage.aoknowledge.com les comptes
        (`aok-trading-accounts-v1` et `-demo-v1`), forme `compteConnu()` de
        Pilotage, AUCUN montant, dans `chrome.storage.local.pilotageComptes`
        avec l'id du compte AOK lu dans le cookie de @supabase/ssr ; liste
        ignorée si elle vient d'un autre compte AOK que le Carnet.
        `pilotage-comptes.ts` est fondu dans le content script (script
        classique) : le panneau n'en importe que des types. Relu au geste
        (règle de Brice du 05/11, plus de minuterie de 5 s) : au chargement,
        au changement de visibilité de l'onglet, et à la demande du panneau
        (`RELIRE_COMPTES_PILOTAGE`) quand la boîte d'import s'ouvre ou que le
        panneau reprend la main. Garde-fou : `tests/sans-minuterie.test.ts`.
      - C2 : boîte « Importer mes trades » (ligne du menu de la roue, et
        « Importer l'export de ce jour » dans « Lier ») : `documents/lire` (garder), compte
        deviné (`documents-attribution.ts`, porté de Pilotage, plus strict :
        un identifiant inconnu n'est jamais rangé sur un autre compte de la
        même firme), un lot par compte du fichier (copy trading), doublons du
        dépôt (`documents-doublons.ts`, porté tel quel), aperçu puis import par
        lot (`trades/import`, même `compteId`). Hors trades : « se dépose dans
        Pilotage », rien n'est écrit.
      - C3 : « Lier » propose les positions du JOUR du trade (local et « tel
        qu'affiché »), même instrument (famille NQ/MNQ...), copies groupées
        (60 s, comptes différents), « Voir les autres jours » (3 jours, puis
        tout). Lier/délier tout le trade (`positionIds`, `delier` par
        `segmentRef`) ; journal plus ancien (400) : un par un, un seul compte
        lié, dit à l'écran.
      - C4 : `TradeSegment.instrument` (adresse TradingView, puis titres),
        pastille modifiable dans le panneau (`instrument.ts`).
      - C5 : `TradePrix.stop`, `tp`, `partiels` ; colonnes Prévu / Broker.
      - Brief C2 (retours de Brice du 05/11 sur les captures) : la carte
        « Importer mes trades » quitte l'accueil (« trop chargé »), l'import
        devient une ligne du menu de la roue, sous Compte (`menu.importerTrades`).
        « Approfondir » quitte le haut de la note pour la rangée dockée de
        « Poser un DOL » et « Lancer un warmup », en dernier, même gabarit,
        libellé court (`note.approfondirCourt`), texte complet et aide dans le
        title ; trois états gardés (en cours, ouvert avec `aura-ia`,
        verrouillé). On approfondit plusieurs fois pendant l'écriture.
      - Brief C3 : capture automatique du graphique au lancement et à la
        clôture d'un trade (vraie clôture seulement, pas un changement de
        résultat), sans faire attendre le geste. Onglets ACTIFS de
        TradingView des fenêtres non réduites, même famille que l'instrument
        du trade (posé, sinon celui de la note ; rien : la seule famille
        affichée le devient), une capture par fenêtre, 3 au plus, onglet
        relu avant et après la capture. JPEG 1600 px, qualité 0,75. Bloc
        image ordinaire du trade (`tradeRef`), `auto: 'lancement' | 'cloture'`,
        `uniteTemps` normalisée ('5m', '1h', 'D', '3M' ; null si illisible),
        légende sous l'image (« Lancement, NQ1!, 5 min, 09:40 »). Réglage
        `captureGraphiqueTrade` (absent = activé). Pur :
        `capture-graphique.ts` ; Chrome : `capture-graphique-trade.ts` ;
        page TradingView lue au geste par le content script
        (`LIRE_GRAPHIQUE_TV`).
      - Retouches C3 : lecture de TradingView reprise du relevé du vrai site
        (05/11, sans compte, sans favoris) : bouton d'intervalle actif s'il y
        en a plusieurs, sinon le bouton menu (« 5m »), puis son aria-label ou
        data-tooltip (« 5 minutes »), puis `intervalTitle` de la légende
        (« 5 »). Aucun onglet TradingView ouvert : pas de message (le membre
        ne s'en sert pas) ; le message ne sort que si TradingView est ouvert.
      - Reste (C3) : TradingView avec des favoris d'intervalles (bouton actif)
        et compte connecté non relevés ; le journal ne garde pas encore `auto`
        ni `uniteTemps` (pas de colonne sur Message) ; capture d'une fenêtre
        cachée derrière une autre non essayée.
      - Tests : `npm test` (node --test, sans dépendance). Essai visuel :
        `carnet-essais-visuels/carnet-1813/essai-1813.mjs`, journal simulé.
      - Reste : essayer contre le vrai journal une fois la branche
        `trades-carnet-journal` en ligne (lier multiple, `compte` des
        positions, doublon par `compteId`) ; essayer C1 sur le vrai Pilotage
        (cookie de session lisible ou non) ; un CSV aux colonnes inconnues
        renvoie vers Pilotage (pas d'écran de colonnes dans le Carnet).

- [x] **1.8.14 - « Envoyer un diagnostic » et « Affichage de secours » (05/11,
      brief C4).** Pour le fantôme des images chez Franky et le PDF vers
      ChatGPT qui ne passe qu'une fois sur 5 chez Flow : on ne les reproduit
      pas, il faut les infos de LEUR machine. Brice a choisi les options 1 et
      2 ; la télémétrie permanente est écartée.
      - Diagnostic : ligne du menu de la roue (sous Versions), écran
        `DiagnosticView`. Rassemblé à l'ouverture (le geste), jamais en fond :
        version, langue, thème, `prefers-reduced-motion`, quelques réglages
        nommés (jamais une clé, un jeton, une adresse de fil), navigateur
        (`userAgentData`, version complète), carte graphique (WebGL
        `UNMASKED_*`, drapeau rendu logiciel), écran (dpr, zoom ESTIMÉ, taille
        du panneau, de la fenêtre, de l'écran, zoom de l'onglet), compte et
        email, les 30 dernières erreurs, le dernier envoi IA. Liste blanche
        dans `diagnostic-pur.ts` (`construireDiagnostic`) ; résumé puis détail
        dépliable (exactement ce qui part) ; « Envoyer à l'équipe »
        (`POST /api/carnet/diagnostic` du journal, branche `carnet-diagnostic`,
        5 par jour : le Carnet compte aussi les siens) et « Copier ».
      - Anneau d'erreurs (`diagnostic-traces.ts`, chrome.storage.local) :
        `error` et `unhandledrejection` du panneau, du plein écran, du Guide
        et du service worker, erreurs de rendu (ErrorBoundary), toasts
        d'erreur par leur CLÉ (`cleDuTexte` relit le dictionnaire ; un texte
        du serveur devient « hors-dictionnaire »). Message nettoyé : adresses,
        emails, jetons, data URL, longs nombres et textes entre guillemets
        retirés ; source = fichier de l'extension seulement.
      - Déroulé du dernier envoi IA (`provider-injector.ts`) : fournisseur,
        genre de page (nouvelle, conversation existante ; jamais
        l'identifiant), fichiers comptés (jamais leur nom), délai avant
        stabilité, champs fichier vus (id, accept), chaque voie essayée
        (donné, vu, durée), `pdfUploaded`, `pdfNonVu`, `imageOnly`, durées,
        repli après l'échec du fil.
      - Affichage de secours (Paramètres, éteint par défaut) : classe
        `affichage-secours` sur <html> du panneau, du plein écran et du Guide
        (`affichage-secours.ts`, localStorage, posée avant le premier rendu) ;
        `index.css` coupe transitions et animations, flous et
        backdrop-filter, will-change, transformations au survol, et ramène
        les ombres lourdes à une ombre légère. Le diagnostic dit s'il est
        activé.
      - Tests : `tests/diagnostic.test.ts` (node --test). Essai visuel :
        `carnet-essais-visuels/carnet-1814/essai-1814.mjs` (journal simulé,
        fausse conversation ChatGPT, erreurs volontaires).
      - Reste : demander à Franky d'essayer l'affichage de secours puis
        d'envoyer un diagnostic ; demander à Flow un diagnostic juste après
        un envoi raté. La politique de confidentialité est à jour dans
        `privacy-policy.html` (section 5, 05/11, brief C5) : elle sera publiée
        au push. Le zoom du panneau n'est qu'estimé (aucune API ne le donne
        dans un panneau latéral).

- [x] **1.8.14 - La carte de prix enrichie et « Lire une capture » (05/11,
      brief C5).** Brice, 05/11 : « les infos qu'on devrait pouvoir renseigner
      quand on ajoute un prix à un trade, et [...] mettre son screenshot
      directement pour qu'il soit lu par l'IA ». D'après ses captures du
      panneau d'ordre de TradingView et de l'outil « Position courte ».
      - `TradePrix` : `sens` ('achat' | 'vente', CHOISI), `typeOrdre`
        ('marche' | 'limite' | 'stop'), `risque` ({ montant, unite: 'USD' |
        '%' }), tous facultatifs. Le stop et le TP restent des PRIX.
      - `prix-trade.ts` (pur) : contrats connus (pas de cotation et valeur du
        tick : ES/MES, NQ/MNQ, YM/MYM, RTY/M2K, GC/MGC, SI/SIL, HG, CL/MCL,
        NG, 6E/M6E, 6B ; inconnu = pas de ticks), ticks vers prix et retour,
        `sensDuPrix` (choisi, sinon déduit du stop, sinon du TP), `rDuPrix`,
        risque en USD déduit (indice, jamais écrit), lecture du journal
        nettoyée, `fusionnerLecture` (les vides se remplissent, le reste
        n'est remplacé que si le membre accepte), réduction avant l'envoi
        (celle de la capture automatique, `REDUCTION_CAPTURE`).
      - Carte (`TradePrevuBroker`) : pastilles Achat / Vente (le sens déduit
        en pointillés) et Marché / Limite / Stop ; basculeur prix / ticks à
        côté du stop et du TP (le prix converti s'affiche dans le champ) ;
        risque avec son unité (USD / %), le risque déduit en indice ; résumé
        replié avec le sens, l'ordre et le risque.
      - « Lire une capture » (`LireCaptureOrdre`) : dépôt, collage (Ctrl+V),
        « Capture du lancement » quand le trade en a une ; attente ; champs
        remplis surlignés en violet ; « Prendre ses valeurs » pour ce que le
        membre avait tapé autrement ; 429 avec le palier, 413 réduite une
        seconde fois puis message ; non connecté : comment l'obtenir.
        `POST /api/carnet/lire-ordre` du journal (branche
        `carnet-diagnostic`) : même moteur et même compteur que les
        documents de Pilotage.
      - Le sens choisi prime : « Lier » met les trades du broker de ce sens
        devant (l'autre sens est dit, rien n'est masqué) ; la pastille
        « R ? » propose le R calculé (Entrée sur le champ vide pour le
        garder).
      - Tests : `tests/prix-trade.test.ts`. Essai visuel :
        `carnet-essais-visuels/carnet-1814/essai-1814.mjs prix`.
      - Reste : les 4 lectures réelles des captures de Brice (clé du produit
        pilotage absente de l'environnement du journal le 05/11) ; déployer la
        route du journal AVANT de publier la 1.8.14 (sinon le bouton dit
        « ne répond pas » : 404 lu comme indisponible) ; l'instrument lu par
        l'IA n'est pas posé sur le trade (seulement montré).

- [x] **1.8.15 - Le plein écran fait ce que fait le panneau (06/11, briefs
      `D:\7_Agents\briefs\2026-11-06-carnet-plein-ecran-outils.md` puis
      `2026-11-06-carnet-1815-suite.md`).** Une seule version, jamais sortie :
      la rangée d'outils partagée (Sora), le trade, le thème, l'aura et les
      erreurs d'export en plein écran (Sora), la branche `besoins-bouton`
      fusionnée, puis les manques 3, 4, 5, 8 et 9 relevés par Sora et choisis
      par Brice. Règle tenue : les composants du panneau sont PARTAGÉS, pas
      recopiés.
      - Écrans : `EcransCarnet` (Compte, Paramètres, Configurer son IA,
        Mentorat, Support, Mon forfait, Autres outils, Diagnostic), état unique
        `use-ecrans-carnet` (une seule vue à la fois, règles pures dans
        `ecrans-carnet.ts`). Pied et menu de la roue : `PiedCarnet` (langue,
        pastille de sync, thème, Aide et idées, mentorat, menu, import des
        trades, ligne de friction et bulle des besoins). « Me connecter »
        ouvre maintenant l'écran Compte dans la vue même (le détour par le
        panneau de Sora, `ouvrir-compte.ts`, est retiré).
      - Accueil : `EmptyNoteView` dans les deux vues (attente et erreur de la
        capture intelligente rentrées dedans) ; « Capturer cette page » passe
        par `capture-page.ts` + `enregistrerNoteDeLaPage` (le plein écran
        choisit l'onglet).
      - Capture d'écran dans la note : `poserCaptureDansNote` (image puis sa
        ligne) ; la ligne nomme l'onglet choisi (`pageCapturee` de
        `CaptureInput`), plus le plein écran lui-même.
      - Travail de fond (point 9) : rattrapage de la sync, compteurs
        d'activité, note « Mentorat AOK », sortis du panneau dans
        `use-travail-fond.ts`, faits par UNE vue à la fois (verrou
        `navigator.locks`, `travail-fond.ts`). La seconde vue attend sans
        minuterie et prend la relève quand la première se ferme.
      - Dossiers en plein écran (point 7, option A de Brice) : la barre
        latérale du plein écran est l'Historique du panneau,
        `HistoriqueNotes` (recherche, « à trier », tags, arbre des dossiers,
        glisser-déposer), règles pures dans `historique.ts`. Le tiroir du
        panneau (`HistoryDropdown`) n'est plus que son cadre. Les pastilles et
        les aperçus du plein écran disparaissent ; « Nouvelle note » reste
        (le panneau a son + dans l'en-tête). `saveFolder` et `deleteFolder`
        préviennent l'autre vue (`FOLDERS_UPDATED`). Supprimer la note ouverte
        depuis l'Historique ramène à l'accueil, dans les deux vues.
      - Tests : `ecrans-carnet`, `capture-page`, `travail-fond`, `historique`,
        `sans-minuterie` étendu. Essais visuels :
        `carnet-essais-visuels/carnet-1815/essai-1815-c.mjs` (manques 3, 4, 5,
        8), `essai-1815-d.mjs` (deux vues ouvertes, verrou) et
        `essai-1815-e.mjs` (dossiers en plein écran, vus par le panneau).
      - Reste : la capture d'un AUTRE onglet ne s'essaie pas en Edge sans
        tête (réponse du service worker remplacée dans l'essai) ; écrans et
        travail de fond jamais essayés connectés.

- [x] **1.12.0 - Écouter une vidéo et la transcrire sur la machine, la dictée
      sans WebGPU, le cours d'origine de chaque note pour le Journal 0.2.**
      Branche `carnet-sac-1128`, PAS poussée, PAS publiée (mise en ligne :
      go de Brice).
      - Fait : « Écouter la vidéo » dans le menu « + » du panneau
        (`EcouteVideo.tsx`, `use-ecoute-video.ts`, `ecoute-tranches.ts`,
        `ecoute-reechantillonnage.ts`) : avertissement au premier usage,
        `captureStream` dans la page, tranches de 30 s au plus vers le
        Whisper de la dictée, un bloc « transcrit à l'écoute » réécrit au fil
        de l'eau. Dictée sans WebGPU réparée (`whisper-worker.ts` : repli
        wasm, passe QDQ coupée, repli `basic`). Champ optionnel `cours` dans
        `POST /api/notes` (`cours.ts`, `cours-onglet.ts`, `storage.ts`,
        `sync.ts`) : Académie, Skool, YouTube ; posé une fois, jamais réécrit.
        Feuille de route du Guide à jour au 28/11. Lint réparé (0 erreur,
        93 avertissements au plus).
      - Vérifié : l'écoute de bout en bout dans Edge sans tête (29/11) ; le
        champ `cours` sur des URL et DOM d'exemple ; types, tests, lint et
        build au moment de la release. Permissions identiques à la 1.11.0.
      - PAS vérifié : l'essai dans un vrai panneau Chrome ; la dictée au micro
        sur une machine sans WebGPU ; de vraies pages Académie, Skool et
        YouTube pour le champ `cours` (Skool `__NEXT_DATA__` supposé).
      - Limites connues : vidéo dans un iframe (Skool, Vimeo intégrés) non
        écoutée ; pas en plein écran ; vitesse en wasm variable, pas de
        promesse de temps réel sans carte graphique.
      - Version : 1.12.0 parce que ce sont de nouvelles fonctions.

- [x] **1.11.0 - Le coupe-circuit, étape 1 « Lire » : le panneau lit la
      position ouverte dans TradingView (feuille de route
      `docs/coupe-circuit-feuille-de-route.md`, codée en live le 27/11/2026).**
      Branche `feat/coupe-circuit-lire`, PAS poussée, PAS publiée (mise en
      ligne : go de Brice).
      - `PositionsTradingView.tsx`, sous l'en-tête du panneau, visible
        seulement si un onglet TradingView est ouvert. « Lire ma position »
        affiche actif, sens, taille, résultat latent, puis relit toutes les
        2 s tant que le panneau est ouvert.
      - Deux lectures, dans `src/lib/coupe-circuit/` : les données internes
        de la page (`tradingview-interne.ts`, `world: 'MAIN'`, seulement
        `positions()` et `subscribePL()`), qui vivent panneau replié ; en
        repli, le tableau affiché (`tradingview-positions.ts`).
      - Fermé par défaut : plus aucune lecture après une lecture réussie =
        un voile sur TradingView, avec un bouton pour le retirer.
      - Lecture seule, aucun ordre, aucune permission nouvelle. Rien n'est
        enregistré ni envoyé.
      - Testé par Brice sur le Paper Trading (EURUSD) : lecture, suivi du
        latent, panneau replié, voile. PAS testé : un vrai broker, un future
        (valeur du point), plusieurs positions, l'onglet TradingView caché.
      - Version : 1.11.0 parce que c'est une nouvelle fonction ; ses ajouts
        et correctifs suivront en 1.11.x (règle de Brice du 27/11).

- [x] **1.10.1 - La connexion de tout l'écosystème, aussi dans le Carnet
      (brief `D:\7_Agents\briefs\2026-11-16-connexion-ecosysteme.md`, consigne
      de Brice du 16/11 : tous les formulaires de l'écosystème passent au
      parcours de aoknowledge.com/connexion).** Branche
      `carnet-connexion-ecosysteme`, PAS publiée (mise en ligne : go de Brice,
      APRÈS celle du journal).
      - `ConnexionCarnet.tsx` remplace les onglets Connexion / Inscription de
        `AccountView` : un champ email et « Continuer », puis UNE porte selon
        la route du journal `/api/connexion/adresse` (google, connue,
        inconnue, rattachee ; simple = la route ne répond pas, l'email part).
        Voies principales (Brice, 16/11 : le code est « secondaire à la
        limite ») : Google pour un compte Google, le LIEN de l'email pour une
        adresse connue. Le code à 6 chiffres (`verifyOtp` type `email`) est à
        un clic sous le lien ; le mot de passe en lien sous le champ.
      - Le lien connecte le Carnet : la page de retour du journal
        (`https://journal.aoknowledge.com/auth/carnet`, À CODER CÔTÉ JOURNAL)
        lit `#token_hash&type` et le passe à l'extension par
        `chrome.runtime.sendMessage` (manifest : `externally_connectable`,
        la seule origine du journal). Le service worker vérifie le jeton avec
        le client de l'extension (`connexion-lien-extension.ts`), si le Carnet
        attend un lien pour cette adresse depuis moins d'une heure ; l'écran
        voit la session arriver (`chrome.storage.onChanged`).
      - Porte « inconnue » : le Carnet est un produit d'appel, « Créer mon
        compte gratuit » est le geste principal (Google en un clic pour un
        Gmail), le rappel « déjà client avec une autre adresse ? » dessous.
      - Règles pures : `connexion-adresse.ts` (reprise du site) et
        `connexion-lien.ts` ; appels dans `auth.ts` (`reconnaitreAdresse`,
        `envoyerCode`, `verifierCode`, Google avec `login_hint`) ; décompte
        `use-envoi-code.ts`. Textes `connexion.*` en FR et EN.
      - « Mot de passe oublié ? » envoie le lien de connexion (le lien de
        réinitialisation en PKCE ne pouvait pas s'ouvrir sur le journal).
        Repli (route indisponible) : `signInWithOtp`, retour sur la même page
        du journal (`?code=`, à ajouter aux Redirect URLs de Supabase) ;
        l'écran propose aussi Google et le mot de passe.
      - Remplace le travail orphelin de la branche `carnet-1811-connexion`
        (message du mot de passe refusé, « Déjà client AOKnowledge ? ») :
        repris dans le nouveau parcours, la branche peut être retirée.
      - Origine à autoriser par le journal : l'identifiant du Store
        `phajegonlmgnjkkfdooedoddnmgpheic` (et `klggbgjkojkcblgodajdjhhineocchbe`
        pour le dossier de dev avec clé). Sans elle, 403 et repli.
      - Synchronisation, session gardée (`chrome.storage.local`), déconnexion
        locale : inchangées. Tests `connexion-adresse` et `connexion-lien`.

- [x] **1.10.0 - La capture intelligente range les trades d'une page dans
      Pilotage (brief `D:\7_Agents\briefs\2026-11-12-carnet-trades-capture.md`,
      décision de Brice du 11/11 : « une capture intelligente qui récupère les
      trades doit nourrir la base comme Pilotage »).** Branche `carnet-1100`,
      PAS publiée (feature : go de Brice).
      - Après la note, le service worker relève les tableaux de la page
        (`src/lib/smart-capture/trades-page.ts`, exécuté dans la page :
        `<table>` et grilles ARIA, mots qui peuvent être un compte, texte des
        zones compte). Le panneau (`lib/trades-page.ts`, pur) garde un tableau
        de trades FERMÉS (instrument, P&L, quatre familles de colonnes, une
        sortie, deux prix ou deux heures ; pas de positions ouvertes seules).
      - Connecté et avec les comptes Pilotage connus, la capture d'écran part à
        `documents/lire` (mêmes paliers, gardée au coffre, nom
        `capture-trades-AAAA-MM-JJ-HHMM.jpg`). Sinon rien ne s'ouvre : la note
        suffit. Même tableau à l'identique dans les 12 h : pas de seconde
        lecture (`carnet-trades-page-lues`, chrome.storage.local), un message.
      - Boîte « Les trades de cette page » (`TradesDeLaPage.tsx`) : lignes de
        l'aperçu du journal (instrument, sens, quantité, prix, date, P&L,
        « déjà importé » grisé), compte vu sur la page (mot entier, la
        sélection d'abord) sinon deviné par la lecture, « Quel compte ? » au
        doute, « Ranger » = `trades/import` avec `confirmer`, rapport (rangés,
        écartés, liés tout seuls par le journal), puis « Lier » relit ses liens
        (`carnet:trades-ranges`).
      - Source des trades : `capture:<plateforme>` d'après l'adresse
        (`capture:topstepx`, ou l'hôte), jamais d'après la lecture : deux
        captures de la même page se reconnaissent par la clé.
      - Porte ouverte : `SiteStrategy.lireTrades` (lecture sans IA du
        tableau) et `lotsDeLaCapture({ directs })` ; aucune stratégie ne la
        remplit (TopStepX, Tradovate : relever les vrais tableaux d'abord).
      - Liste des sites : `docs/sites-capture-intelligente.md` (plateformes,
        état, ce que le Live Club référence, ce qui manque).
      - Guide (changelog, confidentialité 11) et politique de confidentialité
        (section 2) à jour. Aucune permission nouvelle.
      - Reste : aucun essai sur une vraie page connectée (démo factice
        seulement) ; doublons avec un import CSV du même trade : seulement avec
        le correctif du journal (branche à part, empreinte entre sources sur
        le même compte).

- [x] **1.9.2 - LA nouveauté de la 1.9 : le point d'attention avant la
      séance, et le rappel du warmup (brief
      `D:\7_Agents\briefs\2026-11-11-carnet-191-192.md`, labo
      `D:\6_Societe\Pilotage\carnet-point-attention\labo`, proposition 1).**
      Branche `carnet-192` (par-dessus `carnet-191`), PAS publiée (feature :
      go de Brice à la mise en ligne).
      - En tête de la carte du warmup, avant les questions : s'il y a au
        moins 3 jugements de la même cause (B− et en dessous, avec une cause)
        sur les 14 jours avant le début de la séance. Phrase du jugement le
        plus récent de cette cause + une question par cause (brief
        `D:\7_Agents\briefs\2026-11-11-carnet-192-questions-et-bulle.md`) :
        technique « Qu'est-ce que tu vérifies avant d'entrer aujourd'hui ? »,
        connaissance « Qu'est-ce que tu veux revoir avant ta séance ? »,
        émotionnelle « Qu'est-ce que tu fais différemment aujourd'hui ? ».
        À égalité : les causes à égalité, le membre choisit.
      - Gestes : fermer, ou « Je le garde en tête » (pastille au-dessus de
        l'objectif du jour). La décision vit sur le warmup
        (`NoteWarmup.attention`) : la séance en cours seulement (warmup de
        moins de 12 h), le suivant se recalcule.
      - Rappel : « Un warmup avant de commencer ? » + « Lancer » au-dessus de
        la rangée d'outils, sur une note de moins d'une heure sans warmup ;
        part à la croix ou au lancement, ne revient pas dans la même note
        (localStorage `carnet-rappel-warmup-vu`).
      - Calcul local (`storage.getJugements`, curseur) ; pas d'IA, pas de
        route. Limite : un jugement corrigé dans le journal (relecture)
        n'est pas redescendu dans le Carnet, et une restauration depuis le
        journal ne ramène pas les jugements (sync à sens unique).
      - `src/lib/point-attention.ts` (pur, `tests/point-attention.test.ts`),
        `src/components/PointAttention.tsx`, `WarmupCard.tsx`,
        `OutilsNoteRangee.tsx`, textes `attention.*` et `rappelWarmup.*`
        (fr, en).
      - La bulle « Ouvrir le Carnet » (même brief) : sur les sites de la
        liste (par défaut TopStepX, dashboard.topstep.com, Tradovate,
        SimpleFX, TradingView), une petite bulle en bas à droite, une fois par
        onglet, pas si le panneau est ouvert dans la fenêtre
        (`runtime.getContexts`), effacée sous une fenêtre de la plateforme.
        « Ouvrir le Carnet » = `sidePanel.open` au service worker sur le clic
        (message du content script) ; refusé, la bulle dit de cliquer sur
        l'icône. × ferme pour l'onglet, « Ne plus proposer ici » retire le
        site. Réglages : interrupteur, liste, « Ajouter ce site ». Aucune
        permission nouvelle. `src/lib/bulle-carnet.ts` (pur,
        `tests/bulle-carnet.test.ts`), `src/content/bulle-carnet-ui.ts`
        (Shadow DOM fermé), `src/components/BulleReglages.tsx`, textes
        `bulle.*` et `reglages.bulle*` (fr, en).

- [x] **1.9.1 - Correctif : le menu du clic droit (brief
      `D:\7_Agents\briefs\2026-11-11-carnet-191-192.md`).** Branche
      `carnet-191`, PAS publiée (Yume dépose au Store après la 1.9.0).
      - Cause : les entrées du menu (« Capturer cette page », « Capturer la
        sélection », « Prendre une capture d'écran ») et Alt+Maj+C appelaient
        de vieilles fonctions du service worker qui enregistraient une note à
        l'ancien format (texte brut, sans capture ni blocs), sans ouvrir le
        panneau ni montrer la note : rien de visible.
      - Correction : le service worker ouvre le panneau sur le clic (geste
        qui permet `sidePanel.open`) et lui confie la demande par
        `chrome.storage.session` ; le panneau fait le geste de ses boutons
        (capture intelligente, texte + ligne de source, capture d'écran),
        dans la note ouverte sinon une note neuve. `src/lib/demandes-panneau.ts`
        (pur, `tests/demandes-panneau.test.ts`), `use-demandes-panneau.ts`.
      - Ménage du TODO : DOL (1.6.2), famille maison (1.8.5), dictée vocale
        validée par Brice le 11/11.

- [x] **1.9.0 - « Soutenir le Carnet » dans « Mon forfait » (brief
      `D:\7_Agents\briefs\2026-11-11-soutien-dans-les-apps.md`, labo
      `D:\6_Societe\Pilotage\soutien\labo`, proposition 1 retenue par Brice).**
      Branche `carnet-190-soutien`, PAS publiée (nouvelle fonction : go de
      Brice ; le journal doit être en ligne avant, avec SOUTIEN_APPS_PUBLIC=1).
      - Sous « Tout est déjà ouvert » (niveau `club` seulement) : une ligne
        « Soutenir le Carnet » qui se déplie (prix 5,99 € par mois, « ou 57,50 €
        à l'année » au clic, trois effets, bouton sobre, « Tu arrêtes quand tu
        veux. »). Le bouton demande `POST /api/carnet/soutien` au journal et
        ouvre la page Stripe dans un onglet (abonnement Carnet Premium existant,
        marqué soutien ; aucun produit neuf).
      - Soutien actif : « Tu soutiens le Carnet. Merci. » à la place de la
        ligne, avec « Gérer mon soutien » (portail Stripe) pour arrêter.
      - Rien ne se montre si le journal ne répond pas, si la vente n'est pas
        ouverte, ou si un abonnement Carnet est déjà en cours (jamais deux).
      - `src/lib/soutien-carnet.ts` (pur, `tests/soutien-carnet.test.ts`),
        `src/lib/soutien-api.ts`, `src/components/SoutienCarnet.tsx`, textes
        `soutien.*` (fr, en).

- [x] **1.8.17 - Correctifs des retours de Cédric (Meet du 10/11, brief
      `D:\7_Agents\briefs\2026-11-10-carnet-1817-retours-cedric.md`).**
      Branche `carnet-1817`, PAS publiée (Yume dépose au Store).
      - Pas connecté : statut 401 rendu par les routes du mentor et de
        l'étude (absence de session comprise) ; l'écran mentorat passe sur
        « Tu n'es pas connecté » + « Me connecter » (accès, brief, réponse) ;
        « Approfondir » sans compte ouvre ce même écran.
      - Carnet en retard : aucune version minimale côté journal, aucune route
        qui dise « trop ancienne ». Après un échec du mentor :
        `requestUpdateCheck` + `onUpdateAvailable` (`use-mise-a-jour.ts`),
        bandeau « Une mise à jour du Carnet est disponible », bouton
        (`runtime.reload`) et marche à suivre par chrome://extensions.
      - Rôles : une ligne dans « Analyser », au-dessus du brief, sur le fil du
        mentor et dans l'infobulle du bouton mentorat.
      - « Prix » : sans R, le prix d'entrée (tapé, sinon broker lié) ;
        `complementPastillePrix`, testé.
      - Périmètre du mentor : une phrase sous les dossiers, selon les cases.
      - Reste : la cause exacte de la panne de Cédric n'est pas prouvée (logs
        Vercel gardés 1 h) ; une route `GET /api/carnet/version` (version
        minimale) dirait au Carnet qu'il est trop ancien même quand Chrome ne
        voit pas encore la mise à jour.

- [x] **1.8.16 - Lier un trade de la note à Pilotage en un clic, le R dans
      « Prix » (10/11, demande de Brice en séance avec Cédric, brief
      `D:\7_Agents\briefs\2026-11-10-carnet-lien-trade-pilotage.md`).** Codée
      sur la branche `carnet-1816`, PAS publiée (Yume et Brice décident).
      - Pourquoi c'était compliqué : « Lier » vivait au fond du panneau
        « Prix » (sous « Ma position »), rien sur la rangée ne disait qu'un
        trade pouvait être lié ni qu'il l'était, et le panneau ne lisait les
        liens que du jour du trade.
      - Rangée d'un trade clos : la pastille « R ? » part, une icône lien
        (`Link2`) prend sa place, en pointillés quand le trade est libre,
        pleine quand il est lié (titre : « Lié à : ... »). Au clic,
        `TradeLienPopover` : le mécanisme de la 1.8.13 sorti de « Prix »
        (jour du trade, même instrument, copies sur une ligne, sens choisi
        devant puis heure la plus proche, 5 lignes puis « Voir les N autres
        trades de ce jour », « Voir les autres jours ») ; lié : le trade du
        broker (prix, heure d'entrée, écart, compte) et « Délier » ; rien
        d'importé : « Importer l'export de ce jour » et « Déposer mes
        documents » dans Pilotage (lien `/documents`). Même route
        (`PATCH /api/pilotage/trades/positions`), aucun champ nouveau dans
        la note : les liens se relisent au geste (`use-liens-trades.ts` : UNE
        requête à l'ouverture de la note, jours des trades clos ±3 jours, puis
        après lier ou délier). Pas connecté : aucune requête.
      - « Prix » : le R est une ligne de la carte (« Ratio (R) », signé,
        `lireR`). Champ vide et prix suffisants : le R calculé s'affiche
        (« = +2 ») et « Enregistrer » le garde (`rAEnregistrer`). Colonne
        broker : le R du broker quand l'export donne le stop (`rDuBroker`).
        La pastille devient « Prix · +2 R ». Prix et R s'écrivent ensemble
        (`storage.setTradePrixEtR`, qui remplace setTradePrix et setTradeR).
        La liste « Lier » quitte la carte : une ligne « Lié à » / « Pas
        encore lié » ouvre le lien d'un clic.
      - Partagés : `CadrePopoverTrade` (placement, Échap, clic dehors),
        `PastilleInstrument`, `lien-trade.ts` (pur).
      - Tests : `tests/lien-trade.test.ts`, `sans-minuterie` étendu. Essai
        visuel : `carnet-essais-visuels/carnet-1816/essai-1816.mjs` (avant =
        1.8.15, après = 1.8.16, clair et sombre, journal simulé), captures
        dans `D:\8_Developpement\carnet-captures\2026-11-10-lien-pilotage\`.
      - Reste : essayer contre le vrai journal (lier, délier, relecture à
        l'ouverture) ; un trade lié à plus de 3 jours de lui (« Voir tout »)
        n'allume pas l'icône à la réouverture de la note.

- [x] **La pastille de survol déplacée en `bottom-full`.** Vérifié le 28/11/2026
      (Edge sans tête, `carnet-essais-visuels/essai-pastille-premier-bloc.mjs`) : sur le
      premier bloc, elle n'est pas rognée (22 px de marge sous le haut du fil), elle
      mord sur la ligne du titre de la note. Rien à changer. Elle mordait sur la
      première ligne du bloc ; elle mord maintenant sur la fin du bloc
      précédent, faute d'écart suffisant (`space-y-1.5` = 6 px pour une pastille
      de ~20 px). **Cas non vérifié : le TOUT PREMIER bloc d'une note**, qui n'a
      rien au-dessus — si elle se fait rogner par le haut du conteneur, la
      basculer vers le bas pour ce cas seulement.

## Deux fils rouverts par Brice le 01/09/2026 (relecture de la release note)

Les deux sont sortis de la relecture, pas d'un bug : il a lu ce qu'on annonçait
et a dit « il faudra revenir dessus ». À traiter avant de parler de 1.9 — sa
règle, posée dans la note elle-même : **pas de 1.9 tant que l'IA n'est pas
alignée avec la vision**, les 1.8.x servent à ça.

### La qualité des points clés (précisé par Brice le 01/09)

**Le cadre.** Le carnet est un CAHIER DE COURS : ce qu'on y cherche est de
l'information éducative. Résumé et points clés doivent se lire comme sur un
article de blog — le texte, et sur le côté ce qu'il faut en retenir.

**Un mauvais point clé est une étiquette** recopiée de la page (titre de card,
intitulé, ligne de ticker). **Un bon point clé est ce que la page apprend**,
écrit pour tenir tout seul à la relecture deux semaines plus tard.

Attention à la tension avec la règle du secrétaire (aucun avis, aucune
invention — c'est elle qui a tué les hallucinations au banc du 30/08).
« Apprendre quelque chose » ne veut pas dire interpréter : ça veut dire
**extraire du sens au lieu de recopier des libellés**. Le concept enseigné
plutôt que le titre du chapitre ; la relation entre deux niveaux plutôt que les
deux nombres côte à côte.

**L'exemple de référence, donné par Brice le 01/09.** Page :
`community.thefutur.com`, leçon « Icons and Silhouettes » (cours de style, pas
de trading — c'est justement ce qui rend l'exemple propre, rien ne peut être
sauvé par le vocabulaire métier).

Ce que la capture a produit (4 entrées) :
1. « La silhouette est la fondation du style avant les couleurs et les motifs :
   fitted ou oversized, cropped ou long, straight ou wide, high ou low rise »
2. « Observer les style icons sur quatre axes : silhouette de base, utilisation
   des couleurs, accessoires récurrents, éléments qui mettent en valeur… »
3. « Identifier les zones du corps que tu veux mettre en avant et celles que tu
   préfères ne pas exposer pour construire ta Silhouette Strategy »
4. « Écrire une Silhouette Strategy en une ou deux phrases qui devient le filtre
   pour chaque décision d'achat »

Ce que BRICE aurait noté (6 entrées, en anglais « pour aller plus vite ») :
- Style and body = 1
- Fashion is designing around proportion to create silhouette
- If you want to copy you can't go for a silhouette that's not matching yours
- Learn how clothes behave on your frame
- Great Style is about designing a default silhouette that amplifies the part of
  your body attracting compliment and softens what you don't want to lead with
- Think shape before any other things

**Ce que l'écart dit, précisément :**
1. **Trois des quatre entrées de la machine décrivent les EXERCICES**, pas la
   leçon. Brice n'en garde aucune. C'était notre faute directe : la consigne
   « où regarder » de la famille `cours` demandait explicitement de retenir
   « les exercices proposés ». Corrigé.
2. La machine résume le PLAN de la page (voici le concept, voici les 4 axes,
   voici le livrable). Brice suit l'ARGUMENT du texte, dans son ordre.
3. Ses entrées sont des AFFIRMATIONS, courtes, une idée chacune. Celles de la
   machine sont des procédures avec deux-points et énumération.
4. Il garde la formule de l'auteur quand elle porte (« amplifies… softens »)
   au lieu de la reformuler en tiède (« mettre en avant / ne pas exposer »).
5. Il en met SIX là où la machine en met quatre : il ne compresse pas plus, il
   choisit autre chose.

Ses entrées se relisent comme des cartes de révision. Celles de la machine se
lisaient comme un sommaire.

- [x] ✅ **LIVRÉ en 1.8.5** (stratégie `journal-aok` + `resoudreCanvasJournal`
      côté serveur, cloison par userId ; coché au ménage de la 1.9.1).
      **La famille « maison » doit lire le journal, pas le gratter.** Correction
      de Brice, et j'avais tort dans l'autre sens : j'avais proposé qu'un canvas
      de 111 notes « n'a rien à enseigner et devrait le dire ». Faux. Le canvas
      EST du contenu, et surtout **c'est NOTRE contenu** : le carnet est connecté
      au journal, donc rien n'empêche d'aller chercher la vraie note derrière
      chaque carte affichée, de la lire, et d'en tirer de vrais points clés — ou
      de restituer **les liens entre les éléments** que l'élève a reliés sur le
      canvas. Un canvas VIDE serait une autre histoire, mais ce n'est pas le cas.

      **Faisable tel quel, vérifié le 01/09** : dans `NoteMapCanvas.tsx` (~l.940)
      le nœud React Flow porte `id: note.id`, et React Flow expose cet id en
      `data-id` sur `.react-flow__node`. Mécanisme :
      1. la stratégie « maison » de l'extension relève les `data-id` visibles ;
      2. elle les envoie à `/api/capture`, qui tourne déjà sous l'identité de
         l'élève ;
      3. le serveur résout ces ids en notes DE CE COMPTE (jamais d'un autre) et
         donne leur contenu au modèle au lieu du DOM.
      Les arêtes du canvas se relèvent de la même façon pour les liens.

- [ ] **Une table d'alias pour les concepts.** Sorti de l'échange du 01/09 sur
      la qualité des concepts. Deux besoins que la même chaîne ne peut pas
      servir : l'index veut le terme STABLE (donc jamais traduit, sinon
      `capsule wardrobe` et `garde-robe capsule` font deux fiches qui ne se
      rencontrent jamais), la recherche veut le mot de CELUI QUI CHERCHE. Brice
      s'en est aperçu tout seul en parlant : « il y a de fortes chances que je
      tape styling. Bon, en fait, non, je l'écrirai en français, mode ». Aucun
      prompt ne règle ça — il faut rabattre les variantes (traductions,
      pluriels, `order block` / `orderblock`) sur une fiche. Chantier
      d'indexation côté journal, pas de capture.

- [ ] **Si les captures alimentent un jour `ConceptFiche`, poser la cloison
      D'ABORD.** État au 01/09 confirmé par Brice : la fiche n'est alimentée
      que par la taxonomie, donc rien n'est pollué pour l'instant. Mais
      `ConceptFiche.nomNormalise` est `@unique` et la fiche est PARTAGÉE entre
      tous les membres (« une fiche vaut pour tous ceux qui emploient le mot »,
      schéma l.142). Donc si les captures y écrivent : peuvent remonter les
      signaux agrégés (le concept est employé, sa fréquence, la friction
      observée) ; ne doit JAMAIS remonter le contenu d'une note — extrait,
      bloc, image. Sinon un membre ouvre une fiche et lit la note d'un autre.
      Inquiétude de Brice, fondée, et qui se règle à la conception.

- [~] **La capture intelligente n'est pas satisfaisante — TRAITEMENT EN COURS
      au fil des exemples de Brice** (pas « en attente » : chaque exemple donné
      est traité dans la foulée — recadrage du 02/09, il avait raison).
      ✅ Canvas du journal (screenshots du 02/09) : la famille maison LIT les
      vraies notes + les liens tracés (1.8.5 — stratégie `journal-aok` +
      `resoudreCanvasJournal` côté serveur, cloison par userId).
      ✅ YouTube (question du 02/09 « comment Glasp y arrive ? ») : la capture
      télécharge la transcription à la source (`captionTracks` du JSON du
      lecteur, piste fr sinon en, format json3, 9 000 cars — le serveur coupe
      à 12 000). Étiquetée « automatique » quand la piste est asr.
      ✅ Transcription en BLOC de note façon Glasp (demande du 03/09) : des
      paragraphes ~350 cars ouverts par un horodatage CLIQUABLE (`&t=…s`),
      posés en 5e bloc par `poserBlocsDeCapture` (extras.transcriptionHtml,
      plafond 60 000 cars). Le modèle reçoit le texte aplati à part
      (extras.transcriptionTexte, cousu dans payload()). La tuile repliée et
      le panneau titrent « Transcription (…) » via le premier <strong> —
      c'était le point « mise en forme des cards longs textes pas opti ».
      ⏭️ Piste suivante consignée : SimpleFX — le résumé décrit la page (« deux
      graphiques US100 en 1h et 15m ») au lieu de lire la situation du compte,
      et les points clés remontent du contenu déjà présent dans la note plutôt
      que de la page captée. À traiter au prochain exemple concret.

- [x] **La superposition au survol entre deux blocs.** ✅ **FAIT en 1.8.4** — confirme par Brice le 01/09 : disparait au depart du curseur, image intacte au rechargement. Le glyphe translucide devient une pastille pleine (bg-background) et les traits passent en h-px. Diagnostic conserve ci-dessous. Le correctif 1.8.3 a
      réglé la PERTE (une capture collée dans le ＋ ne s'enregistrait pas) mais
      pas l'affichage : Brice la revoit le 01/09. Repro donné par lui — ajouter
      une capture par la zone de texte du ＋, puis passer le curseur entre deux
      blocs. Écarté : ce n'est PAS un stockage en double, `note.content` n'est
      rendu que s'il n'y a aucun bloc (`CurrentNoteView` ~l.844). Candidat :
      dans `InsertPoint`, la bande de survol fait `h-2.5` (10 px) avec `-my-1`
      et contient un `＋` de 12 px plus deux traits — le contenu déborde et se
      peint sur les blocs voisins. Invisible au-dessus du texte, très visible
      au-dessus d'une image. **Reste à confirmer** : est-ce que ça disparaît
      quand le curseur s'éloigne ? Si oui c'est bien ça.

- [x] **Cadrer le mentorat sur un dossier ou un sous-dossier.** ✅ **FAIT en
      1.8.4 (01/09/2026)**, forme retenue par Brice : des cases à cocher à
      l'initialisation du mode, rien de coché = tout le carnet. Côté journal,
      `buildMentoratBrief(userId, days, dossiers?)` filtre les notes (donc les
      trades et warmups, qui vivent en JSONB dessus) et re-filtre en mémoire
      les annotations et le retard de relecture (`noteId` est nullable, un
      filtre SQL perdrait les jugements de trade). Les trois routes mentorat
      lisent le cadrage. **Sans effet tant que le journal n'est pas déployé.**
      Ancienne formulation du fil, conservée pour mémoire :
      **Cadrer le mentorat sur un dossier ou un sous-dossier.** Idée et
      justification de Brice : les élèves ont des usages très différents dans la
      même extension, des dossiers pour le trading et d'autres pour du perso.
      Aujourd'hui `buildMentoratBrief` balaie tout le compte sur N jours ; il
      faut pouvoir dire au mentor « ne regarde que ce dossier-là ». Annoncé
      publiquement comme une réflexion en cours dans la release note 1.8.3,
      donc attendu, mais sans date promise.
      Touche : `journal-d-etude/src/lib/mentorat-brief.ts` (filtre par dossier),
      la route `/api/mentorat/chat`, et un sélecteur côté `MentoratView`.

## Priorités (ordre validé par Brice le 10 juillet 2026)

0. ~~**Pont Edgyx**~~ ❌ **ANNULÉ le 27/08/2026** (décision Brice) : Geoffrey n'a
   jamais vraiment répondu au dossier d'analyse (`docs/edgyx-bridge/`). On ne le
   mentionne plus ; ne rouvrir que s'il revient de lui-même vers Brice.
1. ~~🐛 Bug content-script~~ ✅ **corrigé le 10/07/2026**
2. ~~Warmup à la demande, multi-séances~~ ✅ **fait le 10/07/2026**
3. *(côté journal : homogénéisation du shell UI — voir TODO du journal)* ← prochaine tâche
4. ~~Fonctionnalité DOL — Draw on Liquidity~~ ✅ **fait le 10/07/2026** (v1.6.2, voir plus bas)
5. *(côté journal : compteur de journalisation des concepts)* — la même donnée sert aussi
   à l'agrégation du mode mentorat (section 8) : moins cosmétique qu'il n'y paraît.

## Reprises de l'ancienne ROADMAP (audit du 27/08/2026)

La `ROADMAP.md` racine (avril 2026) a été archivée. **Arbitrage Brice du
27/08/2026** sur ce qui y restait d'ouvert côté extension :

- [x] **Dictée vocale Whisper** ✅ **FAIT le 28/08/2026 (v1.7.0), VALIDÉE par Brice le 11/11/2026** (« la dictée vocale c'est ok » : plus rien à dogfooder) :
      bouton micro dans la capture bar, Whisper small via @huggingface/transformers
      dans un Web Worker (WebGPU si dispo, wasm sinon), 100 % local. Modèle
      (~170 Mo) téléchargé au 1er usage puis en cache. Runtime onnx embarqué
      dans le zip (conformité CWS : pas de code distant → zip 0,6 → 15 Mo).
      Reste à valider en réel : le prompt micro du sidepanel et la qualité du
      français (si small déçoit : passer à medium, ou base si trop lent).
- [ ] **GARDÉ — Transcription vidéo auto** : codée le 28-29/11 (« Écouter la
      vidéo », branche `carnet-sac-1128`, voir ETAT.md), vérifiée sans tête.
      Reste : essai par Brice dans un vrai panneau latéral, dictée au micro
      sans WebGPU, puis release 1.12.0 sur son go.
- [ ] **GARDÉ (redimensionné) — Éditeur** : pas le gros chantier « éditeur
      enrichi » d'époque, mais quelques **correctifs et ajustements
      esthétiques** sur une partie de l'éditeur (liste précise à collecter
      auprès de Brice).
- ~~Tests Vitest, CI/CD, assets marketing CWS~~ → **classés par Brice le
  27/08** (« tout le reste est déjà fini et classé »). Ne pas les re-proposer ;
  ne rouvrir que sur demande explicite.
- ~~Bugs prod « ❓ Smart Capture » (FullscreenApp, filtres Skool)~~ →
  obsolètes : la capture intelligente sera remplacée par la capture IA
  (cf. backlog ci-dessous), on ne débogue plus l'ancienne.

### ✅ Demande élève — sous-dossiers, 1 niveau — FAIT le 28/08/2026 (v1.6.12)

Créer des dossiers DANS un dossier, un seul niveau de profondeur.
- **Extension** (commit `b36a09a`) : `NoteFolder.parentId`, borne de
  profondeur appliquée à l'ÉCRITURE dans `saveFolder` (parent inexistant,
  non-racine ou cycle → le dossier retombe racine), suppression d'un
  parent = sous-dossiers promus racine (jamais de cascade). Historique :
  bouton sous-dossier au survol d'une racine, rendu imbriqué, drag&drop
  de notes sur les sous-dossiers.
- **Sync** : le payload note porte `folderParentId`/`folderParentName`
  (toujours présents, null = racine — permet aussi de dé-nester) ; le
  pull restaure racines d'abord puis met à jour le parentId des dossiers
  déjà connus (multi-appareils).
- **Journal** (commit `fb2bc52`, déployé ; colonne `Folder.parentId`
  appliquée en base le 28/08) : parent upserté avant l'enfant, profondeur
  bornée côté API aussi (jamais d'enfant sous un dossier qui a un
  parent), parentId intouché si le champ est absent (extensions ≤1.6.11).
  Affichage « Parent / Sous-dossier » dans /notes et /review.

> 📌 Règle de versionnage actée le 17/07 (Brice) : **une version = une livraison
> chargée par Brice**, pas une itération interne. Les correctifs d'une même
> session de travail restent dans la même version tant que le zip n'a pas été
> installé/publié. (Les bumps 1.6.8/1.6.9 de cette session ont été reconsolidés
> en 1.6.7 — entrée unique dans le changelog du guide.)

### ✅ v1.6.7 — contrat de données 0.1.2 + fix popup (17/07/2026, zip généré)

- Nouveau type de bloc **`meta`** (date • titre • URL de capture) : jamais du
  contenu — ligne discrète dans l'extension, masqué par défaut côté journal
  (œil pour afficher), jamais recopié dans `note.content`, exclu du canvas.
- **Screenshot avec note ouverte** : l'image + sa métadonnée partent
  DIRECTEMENT dans la note en blocs image+meta — la capture bar reste propre
  (avant : tout était injecté dans l'éditeur, cf. capture d'écran de Brice).
- **🐛 Popup de suppression réparé** : le `ConfirmDialog` n'était rendu que
  dans la branche texte de `MessageBlock` — supprimer une image ou un long
  texte replié ne montrait RIEN. Dialog ajouté aux trois branches.
- Sync : les blocs texte vides ne partent plus (l'API journal les refuse
  aussi) ; nettoyage one-shot fait en base (59 supprimés).

Inclus aussi dans la v1.6.7 (même livraison) :
- Bouton « Métadonnées » (œil) dans la vue note — visible par défaut dans
  l'extension, masqué par défaut dans le journal. Côté journal : 185 blocs
  meta legacy migrés en base + normalisation à la sync.
- **Rattrapage auto des notes en attente** — l'auto-sync à la sauvegarde
  échouait en silence (session absente/expirée) et rien ne réessayait → les
  notes restaient « à synchroniser » jusqu'au clic manuel. Désormais : à
  l'ouverture du panel connecté, elles partent toutes seules.
- **Cache local des uploads d'images** (hash → URL, chrome.storage.local) —
  avant, CHAQUE sync recompressait et re-téléversait toutes les images même
  déjà en ligne, d'où « Envoyer les nouvelles » aussi lent que « Tout
  renvoyer ». Une image déjà envoyée ne repart plus jamais.

### 📋 Backlog — capture intelligente à retravailler (noté le 17/07/2026)

> 🔄 **Orientation Brice (27/08/2026)** : ne pas rafistoler l'existant — remplacer la
> capture intelligente par de la **vraie IA** (jetons Anthropic, appel via le backend).
> Modèle à deux niveaux : **abonné** (mode mentorat) = bouton capture intelligente
> propulsé par IA ; **non abonné** = le fetch basique actuel, qu'on peut quand même
> améliorer. Cohérent avec l'architecture mentorat (contrôle d'accès par le backend,
> l'extension ne décide jamais). **À faire APRÈS la mise en place du mode mentorat.**

- [ ] La smart capture injecte encore un tas de métadonnées dans le CONTENU
      (préfixe `<strong>pageTitle</strong>`, blocs « Prix : », « RPNL : »,
      résidus « 💬 53 »…). À faire migrer vers des blocs `meta` / champs
      structurés quand on retravaillera la capture intelligente. (Décision
      Brice : pas prioritaire, on s'en fiche un peu pour l'instant.)
- [ ] Pouvoir taguer un bloc `meta` n'a pas de sens — vérifier que l'UI ne le
      propose pas quand on retravaillera la capture.

> ⚠️ AVANT de générer le zip v1.6.2 et AVANT tout push : voir
> `docs/v1.6.2-drive-oauth.md` (Codex). Il reste 3 actions à faire avec Brice :
> créer le client OAuth « Chrome Extension » + renseigner le client_id,
> **roter l'ancien secret Drive** (compromis, embarqué ≥ v1.4.7), et
> **nettoyer l'historique git** (le secret vit dans les commits v1.6.1
> `3d6d872`/`9131321`, non poussés → GitHub Push Protection bloquera sinon).

### 6. Prompts d'analyse IA — chaîne logique (16/07/2026)

Les anciens prompts (« analyse neutre », « mentorat », « orienté action ») étaient
trois variantes parallèles faites par défaut. Remplacés par une **chaîne**.

- ✅ **Prompt libre** — inchangé, remonté en premier.
- ✅ **1. Lancer la conversation** (`init`) — pose le rôle de l.IA + la clé de
      lecture d'une note (A/B/C = qualité de la décision et JAMAIS le résultat,
      warmup/cooldown, DOL). **Part AVEC la note et son PDF** (il cadre l IA ET sert de premier etat des lieux — decision de Brice 16/07) — cf. `isOpener`, qui ne sert plus qu a l encart d aide.
- ✅ **2. Débriefer une séance** (`update`) — l'usage courant dans une conversation
      déjà cadrée : points saillants, **évolutions** depuis les notes précédentes,
      **angles morts**, écarts A/B/C vs résultats, UNE priorité. Sélectionné par défaut.
- ✅ **3. L'avis Ao Knowledge** (`aok`) — LIVRÉ le 17/07 (v1.6.5 / 1.6.6). Joint la
      note ET la doctrine (`public/doctrine-ao-knowledge.md`, embarquée dans le bundle).
      Signale les écarts avec son avis spontané, ne comble pas les trous, et NE CITE
      JAMAIS le document (immersion de l'élève). Testé en réel : la doctrine est bien
      lue par ChatGPT.
- [ ] **4. Plan d'évolution** — ce n'est PAS un 4e prompt : c'est le **mode mentorat**
      payant, voir section 8. L'IA propose, Brice valide.

#### Prérequis du prompt 3 : le document de doctrine

**Corpus cartographié le 16/07/2026** (ne pas repartir de zéro, ne pas s'arrêter
à la première source — c'est l'erreur commise) :
- `D:\1_Ecriture\Systeme\archives-anciens-textes\chatgpt\verbatims-brice\` — 100
  fichiers de dictées brutes, dont **`000-corrections-et-exigences.md`** : 369
  corrections de Brice + une **hiérarchie de fiabilité** des archives. Pièce
  maîtresse (« une correction ne ment jamais »).
- `...\chatgpt\eleves\methode-etm.md` + `D:\3_Pedagogie\ETM - Elite Trader
  Mentorship\Document de Référence Onboarding ETM.docx` — la méthode.
- `D:\3_Pedagogie\PDF - workbook\` (e-books), `Masterclass\` (dont « Perte »),
  `FORMATION Aok\`.
- `D:\1_Ecriture\Systeme\` : `instructions-portables.md` (voix déjà distillée),
  `fiche-de-style.md`, `MANIFESTE.md`, `prompt-reference-brice-v11.md`, `echantillons\`.
- Google Drive : ~20 sessions « … Coaching ETM /w Brice — Notes par Gemini ».
  ⚠️ Le **verbatim complet est DANS ces docs** (sous le résumé), horodaté et avec
  les locuteurs (`**Brice DELANNAY:**`). Les fichiers « Transcription » ne sont
  que le chat texte (inutilisables).
- `apps/.../v3/public/transcripts/` — 352 transcriptions YouTube, déjà publiées
  (`aoknowledge.com/transcripts/*.txt`, HTTP 200).
- Volumineux et à ne PAS charger en contexte principal : `chatgpt\export\` (142 Mo),
  `chatgpt\dumps\` (11,6 Mo).

⚠️ **Contrainte de confidentialité** : les coachings sont des séances privées de
clients nommés (leurs pertes, leur psychologie). La doctrine sera publique → elle
ne doit contenir **aucune donnée d'élève** : pas de noms, pas de cas, pas de
chiffres, pas de citation identifiable. Filtrer sur les tours de parole de Brice
ne suffit pas : ses répliques évoquent leur situation. Réécrire en principes.

**Livraison du doc à l'IA** (décidé avec Brice) : ne PAS compter sur l'IA pour
naviguer vers une URL (toutes ne le font pas, et une page web lue par une IA est
un vecteur d'injection). C'est **l'extension qui récupère le doc et le joint** à
la conversation, comme elle joint déjà le PDF de la note → marche sur n'importe
quelle IA, reste relisible, toujours à jour, et contenu contrôlé de bout en bout.
Piste bonus : joindre les transcriptions correspondant aux `concepts` de la note.

### 8. 💰 Mode mentorat — la première monétisation de l'extension (idée Brice, 17/07/2026)

> 🚧 **AVANCEMENT (28/08/2026)** :
> - ✅ **Étape 1 — le brief compressé** : `GET /api/mentorat/brief?days=N` (journal
>   `1fb8ef4`, déployé). Calcul pur depuis la base : trades, A/B/C, causes,
>   calibration, warmups×émotion, erreurs cooldown, concepts, retard de
>   relecture + rendu texte ~15 lignes. Testé sur les données réelles de Brice.
> - ✅ **Étape 2 — panel mentorat v0 dans l'extension** (`4271b05`, v1.7.0) :
>   bouton 🎓 au footer, cartes chiffrées (trades, jugements, causes,
>   calibration, relectures en retard), période 30/90/180 j, brief texte avec
>   bouton Copier (à coller dans la conversation IA). Pas de gating encore.
> - ✅ **Étape 3 — le plan d'évolution (notre IA), CODÉ le 28/08** (journal
>   `967fd80` déployé + extension `57bff9b`) : `POST /api/mentorat/plan` (brief →
>   proposition, cadre ETM générique v1, table MentoratPlan statut `proposed`),
>   section « Plan d'évolution » dans le panel. AUSSI CODÉ : **support IA**
>   (`/api/support/chat` + `/api/support/escalate`, SupportView bouée dans
>   l'extension, fils SupportThread en base) et **AiUsage** (chaque appel Claude
>   loggé par membre : la source de l'écran cockpit). ⏳ EN ATTENTE pour tester :
>   Brice pose `ANTHROPIC_API_KEY_CARNET` et `ANTHROPIC_API_KEY_SUPPORT` dans
>   Vercel (journal-d-etude-beta) — d'ici là les routes répondent 503 avec un
>   message clair. Modèles par env `AI_MODEL_MENTORAT`/`AI_MODEL_SUPPORT`
>   (défaut claude-opus-5 ; passer le support à claude-haiku-4-5 = ~10× moins
>   cher, décision Brice). La doctrine ETM payante (question 3) remplacera le
>   cadre générique du plan.
> - ✅ **Étape 4a — GATING PAR ABONNEMENT, FAIT le 28/08** (journal `3e9b418` +
>   extension `5e79ba9`) : le 🎓 passe par un portail (pas connecté → se
>   connecter ; sans droits → écran d'upgrade avec CTA Live Club + renvoi
>   support). Droits = Live Club actif OU Skool premium/vip (lus dans les
>   tables cockpit_*, match par TOUS les emails du membre) OU grant manuel
>   (table `MentoratGrant` — anciens formats 3000 €, cas particuliers ; le
>   grant de Brice est posé). Le serveur re-vérifie brief et plan en 403 :
>   l'extension ne décide jamais. Un inscrit newsletter n'a pas accès.
>   Pour accorder un accès à la main : INSERT dans MentoratGrant (email, note).
> - ✅ **Étape 4b — CARNET PREMIUM CRÉÉ ET BRANCHÉ le 28/08** (journal `59d1ec0`
>   + extension `20fa7d4`) : produit Stripe `prod_V9jniZCCbIJsmV` sur le compte
>   AOKNOWLEDGE (décision Brice : à l'inverse du Live Club chez Mélanie — la
>   redistribution s'inverse, Brice encaisse et reverse ; compta Adil), prix
>   5,99 €/mois « Lancement » (`price_1U9QKMEAT4qWdUNVv0OSIusl`), Payment Link
>   https://buy.stripe.com/fZucN51ma7Iz0vP2wp7ok00 branché sur le bouton
>   « Passer en Premium » de l'écran d'upgrade. `checkMentoratAccess` reconnaît
>   les abonnés en DIRECT via l'API Stripe (accès dans la minute après
>   paiement, raison `carnet-premium`). ⏳ UN GESTE BRICE pour activer cette
>   reconnaissance : poser `STRIPE_KEY_CARNET` dans Vercel journal-d-etude-beta
>   (= la clé restreinte « Cockpit AOK » du compte aoknowledge, celle de
>   `credentials.local/stripe-api.local.json`) + Redeploy. Sans elle, le
>   paiement marche mais l'accès n'est reconnu que par le cockpit du lendemain.
>   ⚠️ Piège connu : l'abonné doit payer avec l'email de son compte AOK, sinon
>   grant manuel via le support. Page de vente site : APRÈS, pas bloquant.
>   Créé via la clé Cockpit AOK élargie (Products+Payment Links en écriture).
> - Grants manuels posés le 28/08 : brice.d@ (propriétaire) et
>   melaniesommer93@yahoo.com (équipe — Mélanie).
> - La question 3 (contenu doctrine ETM / interactions) reste la conversation
>   produit à avoir — voir « Les questions encore ouvertes ».

> À mettre en place **prochainement**, pas dans deux ans. C'est toute une conversation à
> avoir : ce qui suit est la capture de l'intention, pas une spec validée.

**L'intention.** C'est la pièce qui manquait pour monétiser l'extension. On a déjà les
comptes (Supabase auth). Si l'élève a souscrit dans notre base, se connecter à son compte
débloque le **mode mentorat**.

**Ce que ça débloque : le plan d'évolution** (le prompt 4, discuté le 17/07). L'IA propose
une grille — où en est l'élève sur les cinq axes d'évaluation ETM, ce qui indiquerait le
passage au palier suivant — à partir de tout l'historique de la conversation.

**Pourquoi ça referme un vrai problème.** On avait identifié le danger d'une IA qui
décrète « tu as atteint le niveau 3 » : elle fabriquerait une autorité qu'elle n'a pas,
alors que chez nous le plan est posé par un mentor humain. Le mode mentorat **est** la
réponse : l'IA propose, **Brice valide**. C'est exactement ce qu'on vend.

**Le deuxième volet, indissociable :** développer un moyen pour que Brice **surveille ce
qui se fait en mode mentorat**. Sans ça il n'y a pas de mentorat, juste une IA en roue
libre.

**Hypothèse de prix (Brice) :** ~5-6 €/mois si payé à l'année, ~9 € en mensuel.

#### Décidé par Brice (17/07/2026)

- **Prix** : 5,99 €/mois ou 8,99 €/mois. Juste l'accès au bouton mode mentorat. Prix
  d'idée de produit, peut monter. **Petit prix volontaire** : ne pas donner l'impression
  d'un truc « ultra quali ».
- **Ça ne donne AUCUN accès au temps personnel de Brice.** L'ETM reste à 4000 €/trimestre,
  et c'est ça qui est « avec lui ». Ne jamais brouiller les deux.
- **Stripe** + une page dédiée sur le site.
- **Contrôle d'accès par le backend** : on appelle la base pour savoir s'il a l'option.
  L'extension ne décide jamais.
- **Pas de surveillance active.** Le besoin réel est du SUPPORT : pouvoir jeter un oeil
  quand un élève ne comprend pas. → **Le partage d'écran suffit** et évite tout le
  problème de consentement. Ne PAS construire un système de surveillance.
- **Le carnet n'est pas amputé** : tout l'existant reste gratuit et continue d'évoluer.
  Le mode mentorat est une surcouche (suivi de progression + plan d'action).
- **Contenu** : une doctrine d'enseignement « Elite Trader Mentorship », à créer pour
  l'occasion (distincte de la doctrine générale déjà livrée).

#### ⚠️ Le problème dur : la résiliation

**On ne peut pas dé-injecter ce qui a été injecté.** Une fois le document dans la
conversation de l'élève, il est à lui : copiable, conservable à vie. Aucune mesure
technique ne le récupère.

Conséquence directe sur l'architecture : **aujourd'hui tout est côté client** (l'extension
pousse un prompt + un fichier dans l'IA de l'élève). Si le mode mentorat n'est QUE ça, il
est **incontrôlable** : on s'abonne un mois, on copie, on résilie, on continue à vie.

**On ne monétise pas un prompt, on monétise un service.** Ce qui reste contrôlable est ce
qui passe par le backend :
- la GÉNÉRATION du plan (vérification d'accès en direct à chaque fois),
- le SUIVI de la progression dans le temps, stocké chez nous,
- la FRAÎCHEUR de la doctrine (le résilié garde une photo qui vieillit).

Un résilié garde donc une vieille copie figée, et perd les nouveaux plans, le suivi et la
doctrine à jour. Ce modèle-là tient — **à condition que la valeur soit dans le plan
récurrent, pas dans le document**.

**Risque stratégique à trancher** : plus la doctrine ETM sera bonne, plus le problème
mord. Distiller ce qui se vend 4000 €/trimestre dans un fichier copiable à 5,99 €/mois est
une décision de business, pas de technique. Piste : que la doctrine mentorat reste le
CADRE, et que la valeur soit le PLAN généré pour cet élève à partir de SON historique —
ça, ça ne se copie pas, ça n'existe pas sans lui.

#### Forme : un panel, pas un 4e prompt

Instinct de Brice, et il est juste. Un 4e prompt dans une liste **a l'air gratuit**, se
copie en trois secondes, et rien ne le distingue des autres. Un mode qui ouvre son propre
espace (options de pilotage, prompts préparés) a une identité et justifie qu'on paye.
C'est aussi plus juste fonctionnellement : un plan n'est pas un one-shot — c'est le créer,
le mettre à jour, constater un palier.

#### L'architecture commerciale — précisée par Brice (17/07)

**Ne pas se tromper de modèle. L'extension et le journal partagent LA MÊME base Supabase.**
L'extension alimente la base ; le métier du journal (SaaS payant, trading journal) est de
prendre ces données et de les **travailler**. Le journal n'est donc pas propriétaire des
données : c'en est un consommateur, parmi d'autres.

**Conséquence : le mentorat ne dépend PAS du journal.** Il lit la même base, directement.
- Le mode mentorat est une **option de l'extension**. Point.
- Le journal est un **SaaS séparé**.
- **Les deux sont indépendants** : on peut prendre l'un sans l'autre, ou les deux. Certains
  ne voudront que le mentorat, et c'est très bien.
- ❌ Ne PAS en faire un palier du journal (erreur d'analyse de Claude, corrigée par Brice).

**La friction de facturation est assumée, et c'est délibéré.** Il y aura plein de petits
modules et d'autres apps à venir. Un gros bundle qui comprendrait le tout (pourquoi pas
jusqu'à l'accès au Live Club) viendra **plus tard**. Aujourd'hui ce n'est pas le sujet :
ne pas sur-concevoir la facturation maintenant.

#### Ce qui rend l'extension nécessaire (le vrai « moat »)

Conclusion de la discussion Brice/Claude du 17/07. **Ne PAS brider le prompt** : un prompt
bridé fait un moins bon produit, se contourne en deux minutes, et l'élève sent la laisse.

**Le prompt est la recette, l'extension a les ingrédients.** La recette peut être publique.
Elle ne vaut rien sans les données, et les données sont chez nous :
- les jugements A/B/C **avec leur cause** (technique / connaissance / émotionnel),
- le champ « erreur » des cooldowns → *combien de fois il répète la même erreur*,
- les jauges d'émotion des warmups, les DOL, les résultats de trades,
- **le nombre de fois qu'un concept a été journalé** — la même donnée nourrit deux choses :
  le compteur affiché dans le journal (priorité 5 du backlog) et l'agrégation du mentorat.
  Attention : ce n'est PAS une dépendance — le mentorat calcule depuis la base, il n'attend
  pas que la feature du journal soit livrée. Simplement, la donnée compte plus qu'on ne le
  croyait quand la priorité 5 a été rangée en bas de pile.

Exemple de ce qu'un prompt copié ne produira jamais : « sur tes 40 derniers trades : 12
notés C, dont 9 de cause émotionnelle, et 8 de ces 9 après une séance où ta jauge de
warmup dépassait 60. »

**Deux arguments, pas un seul :**

1. **La friction (Brice).** L'humain va au moindre effort. Même avec les documents sous la
   main, s'il peut cliquer un bouton, il cliquera. Personne n'exporte religieusement 40
   sessions pour économiser 5,99 €. Corollaire : ce moat se **maintient**, il ne se
   construit pas une fois. Les prompts doivent rester excellents, sinon l'argument tombe.
2. **Le plafond dur (Claude).** Même en voulant tricher, on ne colle pas 40 séances dans
   une conversation : le contexte explose. La seule façon de raisonner sur six mois, c'est
   un brief **compressé** de quinze lignes. Ce n'est pas du confort, c'est la seule chose
   qui marche à l'horizon d'un mentorat. **Le produit se renforce avec l'ancienneté de
   l'élève** au lieu de se dévaluer.

**La règle qui en découle :** le résilié garde la méthode, une photo figée et son
historique passé. Il perd le brief chiffré à jour, le plan qui évolue, la validation des
paliers et la continuité entre conversations. **On ne lui retire rien, on arrête d'ajouter.**

#### Les questions encore ouvertes — mises à jour le 28/08/2026

1. ~~**Le rail technique**~~ **TRANCHÉ par Brice le 28/08 : NOTRE IA.** Le brief
   compressé / plan d'évolution est fabriqué par notre IA (jetons Anthropic, appels côté
   backend — même rail que la future capture IA). Acquis du 17/07 qui ne bougent pas :
   l'élève converse avec SON agent IA, le prompt copiable n'est pas un problème (la
   valeur est dans les données), et son IA ne « pioche » jamais directement dans notre
   base — c'est l'EXTENSION qui récupère auprès du backend et joint à la conversation.
   Les deux moteurs coexistent : notre IA FABRIQUE (backend, contrôlable, validable par
   Brice), son IA CONSOMME (conversation). À prévoir avec : écran cockpit de monitorage
   jetons/coûts par membre + support IA transversal (voir
   `D:\6_Societe\Pilotage\Data-Performance\COCKPIT-ROADMAP.md`, section du 28/08).
2. ~~**Où vit le plan et le suivi ?**~~ **TRANCHÉ par Brice le 28/08** : le plan s'affiche
   dans un **panel dédié de l'extension** (données stockées chez nous). Mentorat seul
   n'ouvre PAS le journal — les deux produits restent indépendants, l'extension est le
   pont naturel vers le journal. Affichage AUSSI dans le journal seulement si l'élève a
   les deux (futur pack premium — cohérent avec « le bundle viendra plus tard »).
3. **Que contient exactement la doctrine ETM** — PRÉCISÉE par Brice le 28/08 : la réponse
   dépend de l'USAGE. Définir d'abord comment les élèves mentorat interagissent avec le
   suivi (recevoir le plan, le questionner, débriefer contre lui, passages de palier
   validés par Brice, questions-réponses), puis écrire la doctrine pour servir exactement
   ces interactions. Cf. le risque stratégique (ne pas cannibaliser l'ETM à 4000 €).
4. ~~Le mentorat est-il un palier du journal ?~~ **TRANCHÉ par Brice le 17/07 : NON.**
   Voir « L'architecture commerciale » ci-dessous.

> 📎 Traçabilité : la conversation d'origine (17/07, commits `3ad4b51`/`e01cc99`/`952d505`
> entre 12h03 et 12h28) n'existe pas dans les transcripts de la machine principale —
> ce TODO, écrit en direct pendant cette conversation, en est le seul enregistrement.

### ✅ 7. Remplacer les `alert()` restants par des notifications in-app — fait le 27/08/2026 (v1.6.12)

Même racine que le bug des `confirm()` : `alert()` est aussi supprimable par
« ne plus afficher ce type de boîte », rendant les messages **silencieux** pour
l'élève concerné. Fait : module `src/lib/toast.ts` (impératif, sans provider —
utilisable du sidepanel ET du fullscreen), les 22 `alert()` de 9 fichiers
remplacés par `toast.error/success/info` (erreurs affichées 7 s, cliquables
pour fermer).

Dans la même v1.6.12 : fix du bouton d'envoi de la capture bar qui se dérobait
au clic (retour élève Franky, Chrome) — le mousedown sur les boutons de la
barre blurait l'éditeur, la ligne d'aide clavier disparaissait et la barre
descendait sous le curseur avant le mouseup. `onMouseDown preventDefault` sur
la rangée de boutons de `CaptureInput.tsx`.

### ✅ 4. DOL — Draw on Liquidity — fait le 10/07/2026 (v1.6.2)

- Nouveau composant `DolBar` épinglé (sticky) en haut de la note : on pose un
  ou plusieurs niveaux (biais haussier/baissier, instrument, prix, commentaire)
  pendant l'analyse HTF ; ils restent visibles pendant toute la séance.
- Statut par niveau : actif → atteint → invalidé (cycle au clic).
- `note.dols[]` (type `DolLevel`) ; sync vers le journal (`Note.dols` JSONB,
  migration `2026-07-10-dols.sql` appliquée) ; présent dans les exports
  PDF/DOCX/Drive (en tête de document).
- [ ] Reste : valider l'UX en réel dans Brave.

### ✅ 1. Bug content script ESM — corrigé le 10/07/2026

Diagnostic Codex confirmé : le content script buildé commençait par un import
ESM alors que Chrome/Brave l'injecte en script classique.

Correctif appliqué (option propre de Codex) :
- Le content script n'importe plus `storage` (l'`await import(...)` est
  supprimé) — il ne fait plus que de l'extraction DOM et du messaging. En
  bonus, ça corrige un second bug latent : Dexie dans un content script
  ouvrait l'IndexedDB de l'ORIGINE DE LA PAGE (notes éparpillées par site),
  pas celle de l'extension.
- Les 3 flux de capture du service worker (page, sélection, screenshot) qui
  déléguaient la sauvegarde au content script (`tabs.sendMessage SAVE_NOTE`)
  sauvegardent maintenant directement via `storage.saveNote()` dans le SW
  (même origine que le sidepanel → même IndexedDB).
- Le SW gère aussi le message `SAVE_NOTE` (sélection de zone du content script).
- `manifest.json` : `"background.type": "module"` (le SW peut charger ses
  chunks ES — supporté Chrome/Brave MV3).
- Vérifié après build : `dist/content/content-script.js` sans aucun `import`
  ni référence `chunks/`.
- [ ] Reste : recharger l'extension dans Brave et vérifier que l'erreur de
      `brave://extensions` a disparu + tester une capture de page (menu
      contextuel) et une sélection de zone (Ctrl+Shift+glisser).

### ✅ 2. Warmup à la demande, multi-séances — fait le 10/07/2026

- Nouveau modèle : `note.warmups[]` (chaque entrée a `id` + `startedAt`) ;
  `note.warmup` legacy toujours lu/éditable (affiché en haut si rempli),
  plus alimenté.
- Le bouton « Lancer mon warmup » (haut de note) crée une entrée ancrée à
  l'instant du clic : la carte apparaît DANS le fil, à sa position
  chronologique (comme un segment de trade), dépliée, avec l'heure de
  lancement dans l'en-tête.
- Plusieurs lancements = plusieurs cartes = plusieurs séances dans la même
  note.
- ✅ Sync journal (10/07/2026) : les warmups remontent via `/api/notes`
      (colonne `Note.warmups` JSONB créée et migration appliquée en base) ;
      le pull les restaure. Les cooldowns remontaient déjà (dans `trades`).
- ✅ Exports (10/07/2026) : PDF/DOCX/Drive reconstruisent le fil complet
      (module `export-flow.ts`) — marqueurs Trade 1/2/3 avec heure + résultat,
      jugement A/B/C, cooldown, warmups à leur position chronologique.
- ✅ Version 1.6.1 (package.json + manifest).
- [ ] Reste : valider l'UX en réel (Brave) puis générer le zip v1.6.1.

### ✅ 4. Fonctionnalité DOL — Draw on Liquidity — LIVRÉE en 1.6.2 (10/07/2026)

Le cahier des charges d'origine, gardé pour l'histoire ; ce qui a été livré :
section « ✅ 4. DOL » plus haut (DolBar, statuts, sync, exports). Cases
cochées au ménage de la 1.9.1.

**Problème à résoudre :** pendant l'analyse HTF (avant la séance), on identifie la
direction et le niveau qui attire le prix. Une fois en séance, absorbé par les
petites unités de temps, on perd cette vision HTF — ou du moins la direction
qu'on s'était fixée.

**Rappel du concept (ICT / Smart Money) :** le DOL est le niveau ou la zone de
liquidité vers lequel le prix est « aspiré » — anciens highs/lows, equal
highs/lows, FVG. Buy-side liquidity au-dessus du prix, sell-side liquidity en
dessous. Définir le DOL avant le trade donne une cible logique et un biais
directionnel à ne pas perdre.

**Comportement voulu dans la note :**
- [x] Définir un ou plusieurs niveaux DOL au moment de l'analyse HTF :
      prix + biais/direction + instrument + commentaire court.
- [x] Le DOL reste visible en permanence pendant la séance (épinglé dans le
      header du sidepanel / en haut de la note) pour ne jamais perdre la
      direction HTF en étant plongé dans les LTF.
- [x] Statut d'un niveau : actif / atteint / invalidé.
- [x] (à discuter) Sync vers le journal, comme les tags et concepts
      (`Note.dols` JSONB, migration `2026-07-10-dols.sql`).

---
**Dernière mise à jour :** 27 août 2026
