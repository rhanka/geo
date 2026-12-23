# SPEC EVOL — Staging officiel Saint-Amable zones + normes

## Intention

Construire un staging local, déterministe et auditable des 109 zones officielles de Saint-Amable et de leurs 109 grilles PDF liées. Ce staging prépare une future promotion sans jamais modifier S3, le live ou Track.

La source municipale a été vérifiée le 2026-07-15 : 109 géométries, 109 codes uniques, 109 PDF uniques, `H-59` présente et `RX-122` absente. La promotion globale reste interdite tant que les variantes multi-colonnes des grilles ne sont pas représentées fidèlement.

Une incohérence officielle est figée explicitement : l'OID 71, zone `A4-106`, porte `groupe="A3 | Agricole - Industrielle"`. Les 108 autres groupes concordent avec le préfixe de zone; toute autre divergence reste rejetée.

## Décisions

### D1 — Fence de source obligatoire

Le runner lit avant et après le run l'item Feature Service, `editingInfo`, le compteur et les 109 OID. Les OID sont triés localement puis lus par lots explicites. Toute variation entre T0 et T1 invalide le run.

### D2 — Ensemble exact, pas seulement un compteur

L'acceptation exige l'égalité exacte des 109 OID, 109 codes raw/canoniques et 109 URL PDF. Null, doublon, collision de normalisation, ajout ou omission provoquent un `NO_READY`.

### D3 — PDF canonique et intégrité ArcGIS

Le champ `pdf` est la source canonique; `hyperlien` n'est qu'une corroboration dont le href doit être identique. Chaque URL doit viser un item ArcGIS public 32-hex, de type PDF, dont le titre correspond au code attendu. Le runner vérifie métadonnées avant/après, magic PDF, taille bornée, nombre de pages borné (1..4) et SHA-256 des octets. La borne 4 vaut deux fois le maximum mesuré sur la fence (2 pages, HCV-191, relevé 2026-07-16 reproduit au gel) : une grille peut légitimement déborder sur des pages de continuation de la même zone (D5), mais tout dépassement de la borne échoue fermé.

L'autorité du compte de pages est le `/Count` de l'arbre de pages, jamais le nombre d'occurrences `/Type /Page` : une mise à jour incrémentale conserve l'objet page remplacé, donc une grille légitime d'une page peut en porter plusieurs. Un arbre de pages divergent échoue fermé (`PDF_PAGE_TREE_AMBIGUOUS`). Le nombre d'objets page reste exposé (`pageObjectCount`) à côté de `pageCount` pour distinguer un artefact de révision d'un vrai document multi-pages. La protection anti-substitution reste le SHA-256, le titre d'item et la taille.

### D4 — Code observé et code autoritaire

Le code autoritaire vient exclusivement du manifeste FeatureServer. Les deux lectures d'extraction doivent néanmoins observer indépendamment le même header; `expectedZone` ne peut pas masquer un PDF échangé. Les suffixes de note (`H-59 *27`, `H-59 *6`) sont des artefacts interdits.

### D5 — Variantes de colonnes préservées

Une zone peut porter plusieurs colonnes réglementaires. Le staging conserve `variants[]` avec index, bbox, structure, usages, normes et renvois de note. Il ne transforme jamais une variante en nouveau `zone_code` et n'applique aucun keep-best par simple richesse.

### D6 — Projection mono-row conservatrice uniquement

Un aperçu mono-row peut publier localement uniquement une valeur identique dans toutes les variantes applicables. Une divergence reste `null` avec un drapeau explicite et les valeurs sources dans `variants[]`. Cette projection n'autorise aucune promotion; le futur contrat live multi-variantes demeure une décision propriétaire séparée.

### D7 — Vocabulaire fermé des usages

Seules les classes de la section `USAGES AUTORISÉS` (`h1`–`h5`, `c1`–`c6`, `p1`–`p3`, `i1`–`i3`, `a1`) sont admissibles, avec marqueur d'autorisation concordant dans les deux passes. `Isolée`, `Jumelée`, `Contiguë`, les carrés vides et les notes `*N` sont interdits dans `usages`.

### D8 — Extraction native d'abord

Les 109 PDF ont une vraie couche texte. L'extraction primaire doit utiliser les coordonnées/bbox des glyphes. La vision est un fallback désactivé par défaut, borné en coût et en concurrence; tout résultat vision reste `needs_review`.

### D9 — Goldens bloquants

Les fixtures minimales sont : H-59 (3 variantes, hauteur 1–2 imprimée en colonne 0 uniquement — les cases des colonnes 1 et 2 sont vides et bordées, aucune diffusion), CEN-181 (3, hauteur 3–4), HCV-187 (7, variantes 2–2 et 2–3 conservées), PCV-197 (1, hauteur 1–5), TR-184 (6, hauteur 2–3), HCV-191 (10 variantes multi-pages : 6 en page 1 hauteur 2–2 + 4 en page 2 hauteur 2–3). Aucun code synthétique ni libellé structurel dans les usages.

### D10 — Artefacts locaux déterministes

Le runner produit atomiquement dans un nouveau répertoire : manifeste canonique trié, receipt opérationnel, données variantes, projection conservative, parquet candidat, diff contre live et hashes SHA-256. Un rerun avec le même fence, les mêmes PDF et versions doit reproduire le hash du manifeste.

### D11 — Reprise et échecs

Les PDF sont mis en cache CAS par SHA avec fichiers `.part` puis rename. `--resume` exige le même fence et le même config hash. Un échec, 429 épuisé, PDF tronqué, conflit ou source mouvante conserve un diagnostic mais ne crée aucun marqueur `READY`.

### D12 — Séparation stricte staging/promotion

Le runner de staging n'importe pas le client S3 et n'expose aucune option de dépôt. La promotion sera un outil et une décision séparés, avec revalidation du fence, compare-and-swap des ETag live, sauvegardes immuables et rollback testé.

### D13 — Contrat sérialisé Lot 2 → Lot 3 fermé

Le runner ingère directement le JSON `snake_case` du parseur de variantes sans dépendance de package. Il exige l'égalité exacte du code, du SHA-256 PDF et de l'ensemble des zones préparées; il conserve bbox, usages, structures, normes, notes et provenance. Les colonnes doivent être ordonnées, non négatives et sans chevauchement, et les cellules de normes respecter le vocabulaire et le schéma fermés du Lot 2. Toute divergence produit `NO_READY`.

## Gates `READY_STAGING`

- source stable et ensemble exact 109/109;
- 109 items/PDF valides, pages bornées 1..4 avec variantes collectées sur chaque page, titres et headers conformes;
- zéro code synthétique, usage structurel, collision ou PDF manquant;
- variantes et provenance complètes pour 109 zones;
- contrat sérialisé Lot 2 exact, sans colonne ou norme hors schéma;
- goldens H-59/CEN-181/HCV-187/PCV-197/TR-184/HCV-191 verts;
- manifeste déterministe reproductible;
- zéro écriture S3, live ou Track.

`READY_STAGING` ne vaut jamais `GO_PRODUCTION`.

## État d'acceptation au 2026-07-16

Le run live identifie le PDF rejeté : OID 93, zone `HCV-191`, item `1907475766e54cba9eacca6e15950901`, `pageCount=2` et `pageObjectCount=2`. Les deux comptes concordent, donc ce n'est pas un artefact de révision : le document a réellement deux pages. La page 2 est la **continuation de la grille de la même zone** (même en-tête règlement 712-00-2013, quatre colonnes `HCV-191` supplémentaires avec leurs marqueurs d'usage). Le relevé sur les 109 grilles donne `{"1": 108, "2": 1}` : `HCV-191` est la seule grille multi-pages.

**L'invariant une-page de D3 est donc FAUX** ; le document municipal est correct. Une zone à colonnes nombreuses déborde légitimement sur une deuxième page — c'est le cas multi-variantes de D5 poussé au-delà d'une page. La correction porte sur D3 (borne multi-pages) ET D5 (extraction des variantes à travers les pages d'une même zone), plus un golden `HCV-191`. La garde Lot 1 reste fermée tant que le Lot 2 ne lit pas la page 2 : la relâcher seule perdrait silencieusement les quatre variantes de la page 2, ce que D5/D6 interdisent.

Il n'y a jamais eu de quota de lecture externe. La collecte Lot 1 live n'avait simplement aucun point d'entrée committé (`collectZonePdfContentManifest` n'était exercé que par les tests) ; `acquisition/src/saint-amable-lot1-collect.ts` comble ce manque. Aucun `READY_STAGING` n'a été créé et la géométrie officielle n'a pas été publiée.

**Résolution (acceptance Lot 4)** : D3 est corrigée en borne multi-pages 1..4 (`maxPdfPages`, échec fermé au-delà) et D5 est implémentée par lecture page par page (`parseSaintAmableZoneVariantsMultiPage`) : chaque page de continuation est une grille complète de la même zone, ses variantes sont fusionnées avec `column_index` global et `page` ordinal, `page_count` est propagé au contrat sérialisé Lot 2 → Lot 3 et confronté au `pageCount` Lot 1 dans le runner. HCV-191 est golden bloquant (10 variantes). La lecture de vérification indépendante est produite depuis `pdftotext -bbox` (`verificationFromPdftotextBbox`) : headers, marqueurs d'usage par colonne et cellules fusionnées y sont observés indépendamment de la lecture native bbox, et le parseur croise les deux lectures — tout désaccord rejette la zone. Une cellule n'est déclarée fusionnée que si sa valeur unique est centrée sur l'étendue totale des colonnes (preuve géométrique) ; une valeur centrée dans sa propre colonne ne diffuse jamais. Une colonne dont l'en-tête est imprimé vide (C-26, usage `i2`) est restaurée par le pas régulier des en-têtes plutôt que fusionnée à sa voisine ; tout autre espacement irrégulier échoue fermé.

## Revue contradictoire

- Pair correctness : direction approuvée sous réserve des invariants D1–D7 et D10–D13; le canary H-59 actuel est bloquant sans eux.
- Pair opérations/risque : extraction native et variantes obligatoires; pagination par OID, fences, CAS local, reprise stricte et séparation absolue de la promotion.
- Réconciliation : les deux revues convergent. La représentation fidèle `variants[]` est retenue pour le staging; l'évolution du contrat live reste explicitement hors périmètre.
