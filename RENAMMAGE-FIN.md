# Renommage graphify -> engram — Phase 1 (repo geo)

Branche `feat/rename-graphify-engram`, worktree
`/home/antoinefa/src/geo/.h2a/worktrees/graphify-out`, 28/12/2026.
Ordre appliqué : `/home/antoinefa/src/ubuntu/docs/graphify-out/ORDER.md`
(Phase 1 uniquement : renommage pur, une PR, aucun alias, aucune
réécriture d'historique).

Ligne swarm : `graphify : geo | PR feat/rename-graphify-engram (non
poussée, à pousser par le conducteur) | files left on main:
.track/events.jsonl (3 lignes, signalées non éditées) + ce rapport
RENAMMAGE-FIN.md | live data concerned: yes borné acquisition (archives
committées + ancres d'événements à réémettre), no production servie ni
S3 | temps: environ 1 h`

## Résultat

Zéro occurrence de l'ancien nom (toute casse) dans les fichiers suivis,
hors `.track/` et ce rapport. 725 fichiers au contenu permuté
(56 828 occurrences : `graphify` 55 823, `Graphify` 375, `GRAPHIFY`
630, `graphify-out` 0) et 681 fichiers renommés (`git mv`, historique
préservé par Git).

## Méthode — cartographie par catégorie

Permutation mécanique des trois formes (`graphify->engram`,
`Graphify->Engram`, `GRAPHIFY->ENGRAM`), précédée du cas spécial
ORDER `graphify-out->.engram` (0 occurrence dans geo, vérifié avant et
après), appliquée aux contenus puis aux noms de fichiers suivis par
Git. `.track/**` exclu dès le départ. Aucun alias ni couche de
compatibilité ajoutée.

| Catégorie | Traitement | Exemples |
|---|---|---|
| Code acquisition (`acquisition/src/**`, lib + tests) | Identifiants, imports, chemins, contrats, énum, CLI | `pv-engram-run.ts`, `runEngram`, `ENGRAM_BIN`, `pv-engram-semantic-control/v1`, `ENGRAM_FAILED`, champ `engram{exit_code,nodes,edges}` |
| Code packages/apps (`packages/**`, `apps/**`) | Commentaires uniquement (5 fichiers vérifiés au diff) | « graphify-style » -> « engram-style », wrapper Mistral, chemin `/src/engram` |
| Configuration | `.dockerignore` (`.graphify`->`.engram`) ; YAML d'ontologie renommés et permutés (`acquisition/engram/ontology-profile.yaml`, `ontology-profile.proposed.yaml`, `acquisition/engram-proposed.yaml`, chemins `.engram/ontology/*.jsonl`) | — |
| Docs (`docs/**`, `studies/**`) | Prose permutée ; `SPEC_GRAPHIFY_TYPED_LINKING_CAPABILITY.md` -> `SPEC_ENGRAM_TYPED_LINKING_CAPABILITY.md` ; `@sentropic/graphify` -> `@sentropic/engram` (1 occurrence) | ADR, specs, backlog |
| Archives committées (`work/coverage/**`) | Noms de fichiers + contenus : clés, contrats `pv-engram-*/v1` (mêmes versions), `ENGRAM_FAILED`, ancres `pv-engram:<storage_key>:...`, textes stdout/stderr embarqués (texte de log permuté ; champs `storage_key`/sha256 des octets intacts) | `pv-engram-semantic-20260728T214915Z.json` |
| CLI externe | Bin `node_modules/.bin/graphify` -> `.bin/engram` (racine et `acquisition/`), repli PATH `graphify`->`engram`, flag `--graphify-bin`->`--engram-bin`, lecture `.graphify/graph.json` -> `.engram/...`, workspace `work/graphify` -> `work/engram` | Sous-commande `extract` et ses flags inchangés |

Formes exactes ORDER vérifiées absentes de geo (grep à zéro avant
permutation) : tables `graphify_nodes|edges|meta`, `GraphifyMeta`,
formats `graphify_<n>_vN` / `graphify.<n>/vN` / `graphify-memory/<n>/vN`,
`graphify_source_*`, driver git `graphify-json` (`.gitattributes` sans
driver), `.graphifyignore`, `rhanka/graphify`, variables d'environnement
`GRAPHIFY_*` (hors la constante interne `GRAPHIFY_BIN` et l'énum
`GRAPHIFY_FAILED`, permutées).

## Collisions (vérifiées avant tout renommage, script avec assertion)

- Chemins cibles : **aucune**. Aucun fichier suivi ne contenait déjà
  le nom cible (0 fichier `*engram*` avant permutation) ; chaque cible
  `git mv` a été assertée absente du disque et de l'index. Rien n'a
  été fusionné ni écrasé.
- Clés de settings : **aucune**. Aucune occurrence dans
  `.claude/settings.json`, `.github/**`, `scripts/**`, `deploy/**`.
- Exports/identifiants : **aucune collision**. Aucun identifiant
  `engram` préexistant dans le code TS/Svelte ; les exports renommés
  (`Graphify*` -> `Engram*`, `summarizePvGraphifySemantic` ->
  `summarizePvEngramSemantic`, etc.) sont permutés de façon cohérente
  producteurs et consommateurs (typecheck vert, cf. Tests).
- Seul recoupement : la prose `Engram` déjà présente dans les docs
  ADR-0035 (ex. « Engram 0.24.0 ») — même mot cible, pas une collision.

## Fichiers renommés — comptes par catégorie

Contenu modifié : **725** fichiers — `work/coverage` 668,
`acquisition` 30, `docs` 19, `packages` 4, `studies` 2, `apps` 1,
`.dockerignore` 1.
Renommés (`git mv`) : **681** fichiers — `work/coverage` 664,
`acquisition` 16 (dont `acquisition/src` : 9 code et 4 tests ; plus
les 3 YAML d'ontologie), `docs` 1 (la spec ci-dessus).
Garde-fou binaire du script (octet NUL) : 5 fichiers sautés par excès
de prudence, vérifiés à 0 occurrence (`_reglement-homonym-collision-scan.ts`,
`scripts/md-study-export.ts`, 3 PDF sous `work/zonage-norms/`).

## Dépendance npm

- `@sentropic/engram@0.36.0` **existe** sur npm (vérifié par
  `npm view` le 28/12, cache npm local au worktree) ; ses bins sont
  `engram` (principal) et `graphify` (compat déprécié).
- **Aucun `package.json` de geo ne déclarait `@sentropic/graphify`** :
  grep vide dans tous les `package.json` et lockfiles, et
  `git log -S "@sentropic/graphify" -- '*package.json'` vide (jamais
  déclaré). La règle « passer la dépendance à 0.36.0 » est donc sans
  objet ici : **aucun bump, lockfiles NON régénérés car inchangés**
  (diff vide confirmé sur `package.json`/`package-lock.json`).
- Le CLI était résolu par chemin `node_modules/.bin/...` avec repli
  PATH (installation opérateur, globale ou ad-hoc, non déclarée) ;
  les chaînes sont renommées en `engram`. Les opérateurs PV doivent
  installer `@sentropic/engram@0.36.0` avant tout run. Proposition non
  appliquée (hors renommage pur) : déclarer la dépendance dans
  `acquisition/package.json` pour la reproductibilité — décision du
  conducteur.

## Données live — verdict argumenté

**Compatible en lecture en 0.36.0 : oui** (preuve sur la dépendance).
Le tarball `@sentropic/engram@0.36.0` téléchargé et inspecté dans le
worktree contient, dans `dist` : `DEFAULT_ENGRAM_STATE_DIR = ".engram"`
(nouvelle écriture), `LEGACY_GRAPHIFY_STATE_DIR = "graphify-out"`,
`ALL_KNOWN_STATE_DIRS` couvrant `.engram`, `.graphify`, `graphify-out`,
`LEGACY_SPANNER_NODE_TABLE = "graphify_nodes"`, un bin `graphify`
renvoyant à `cli.js` avec avis de dépréciation, et la commande
`extract --semantic --out` conservée (les flags utilisés par geo
persistent). Conforme à ORDER : 0.36.0 écrit les nouveaux noms et lit
encore les anciens ; l'arrêt des anciens est en 0.37.0.

Côté geo, ce que le code **lit** sous l'ancien nom, et son sort :

- **Production servie : rien.** `packages/**` (geo-api, libs),
  `deploy/**`, `.github/**` ne lisent aucun format de l'ancien nom
  (commentaires seulement, permutés). Aucune coupure de production.
- **S3 / tables / secrets : rien sous l'ancien nom.** Aucun préfixe
  S3, aucune table, aucun secret au nom ancien dans le code geo (grep
  vérifié) ; seuls un workspace local (`work/graphify`, régénérable)
  et son dossier `.graphify/` de sortie CLI étaient concernés.
- **Formats internes d'acquisition : renommés atomiquement.**
  Contrats `pv-graphify-*/v1` -> `pv-engram-*/v1` (mêmes versions),
  champ `graphify` -> `engram`, `GRAPHIFY_FAILED` -> `ENGRAM_FAILED`,
  glob/regex des rapports, ancres `pv-graphify:` -> `pv-engram:` —
  producteurs, lecteurs **et archives committées** permutés dans
  cette même PR, donc cohérents entre eux. Point cassé borné et
  documenté : des copies locales d'archives antérieures à cette PR,
  hors repo, ne seront plus relues telles quelles (re-tirer le repo
  ou réémettre) ; les identifiants d'événements zoning dérivés de
  l'ancre sont régénérés déterministiquement au prochain emit depuis
  les mêmes archives (aucun préfixe S3 renommé). Aucune migration de
  données live effectuée.
- **Parse de la sortie CLI : neutre.** `runEngram` extrait les comptes
  par regex sur « — N nodes, M edges » sans tester le nom du bin ;
  la sortie 0.36.0 (« engram extract ») reste parsée.
- **Hashes épinglés :** `source_inventory_sha256` (partition finale)
  est un hash des listes de chemins de rapports, recalculé à chaque
  run — aucune valeur en dur à régénérer. Les hashes de contenu des
  captures (clés CAS `storage_key`, sha256 des octets PV) sont
  intacts : ils prouvent les octets archivés, inchangés.

## Occurrences volontairement laissées

- `.track/events.jsonl` : **3 lignes** contiennent l'ancien nom
  (signalées ici, **non éditées** — `.track/` n'est écrit que par le
  Track writer) ; `.track/head.json` : 0.
- Ce fichier `RENAMMAGE-FIN.md` : livrable requis, il nomme l'ancien
  nom pour décrire le mapping.
- Hors repo, non touchés conformément à l'ordre : historique Git
  (Phase 2, sur signal swarm seulement), logs de session/conversation,
  code tiers non authored par le dépôt.
- Les archives `work/coverage` ne sont **pas** laissées : renommées
  (noms et contenus structurés). Seuls leurs textes de log
  stdout/stderr embarqués ont été permutés au même titre.

## Tests lancés (local léger, un processus à la fois, aucun docker build)

- `npm ci` acquisition puis racine (cache npm dans le worktree,
  `--ignore-scripts`) : OK (avertissement EBADENGINE node 22 vs
  `engines >=26`, sans effet sur les suites ci-dessous).
- Typecheck `acquisition` (`tsc --noEmit`) : **0 erreur** après
  l'installation racine. Première passe intermédiaire (deps racine
  absentes dans le worktree frais) : 26 erreurs confinées à 3 fichiers
  intouchés par le renommage (`zoning-event-remediation-runner.ts`,
  `display-publish.ts`, `packages/geo/src/tiles/mvt.ts`), 0 dans les
  fichiers renommés aux deux passes.
- Vitest ciblé sur les 4 fichiers de tests renommés
  (`pv-engram-control`, `pv-engram-real-universe`,
  `pv-engram-semantic-summary`, `pv-engram-semantic`) : **30/30 verts**.
- Contrôle archives : `json.load` OK sur les gros rapports renommés
  (contrats `pv-engram-*/v1` lus), grep résiduel hors `.track/` : 0.
- Non lancés : suite acquisition complète et tests `packages`
  (changements limités à des commentaires, diff vérifié) ; la CI de la
  PR reste l'oracle complet.

## Limites restantes pour swarm

- Aucun push ni PR de ma part : le conducteur pousse
  `feat/rename-graphify-engram` et ouvre la PR (3 commits : code/docs/
  config, archives, ce rapport).
- Opérateurs : installer `@sentropic/engram@0.36.0` (bin `engram`),
  re-tirer les copies locales pré-merge, réémettre les événements
  zoning si des ids anciens sont consommés en aval.
- `.track/` : occurrences restantes à traiter par le Track writer
  (jamais à la main ici).
- Phase 2 (historique) : rien réécrit, en attente du signal swarm.
FIN
