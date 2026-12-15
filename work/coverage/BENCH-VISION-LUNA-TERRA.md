# BENCH VISION — gpt-5.6-luna vs gpt-5.6-terra (qualité seulement)

_Généré 2026-09-06T18:41:05.342Z. Corpus GOLD `work/bench/sample-20.json` (+ `windows.json`), fenêtre ≤ 2 pages/ville, dpi 150. Transport = **codex CLI** (`codex exec -m <model>`, effort xhigh, comptes CLI-enrôlés — PAS le gateway `:3002`). Vérité-terrain = couche SIG par muni (lecture S3 seule, aucun dépôt). Garde anti-invention `buildVisionField` (verbatim-ou-null) partagée avec tous les moteurs._

**Axe = QUALITÉ uniquement.** La vision CLI-enrôlée est gratuite au quota du compte : aucun axe coût, aucun budget-gate ; les tokens sont notés à titre indicatif.

## Totaux par modèle

| modèle | villes (zones/SIG) | zones | champs pub ≥0.85 | %≥0.85 | <0.85 | **fausses** | recoupE | recoupSig | overlap/SIG | unknown-on-fail | usage-lim |
|---|--:|--:|--:|--:|--:|:--:|--:|--:|--:|--:|--:|
| gpt-5.6-luna | 16/20 de 20 | 333 | 1083/2331 | 46.5% | 1248 | 0 ✅ | 0.952 | 0.216 | 313/5451 | 4 | 0 |
| gpt-5.6-terra | 16/20 de 20 | 329 | 747/2303 | 32.4% | 1556 | 0 ✅ | 0.966 | 0.216 | 314/5451 | 4 | 0 |

## Baseline mistral-ocr (référence repo)

- `work/coverage/BENCH-OCR.md` (Chemin B `mistral-ocr` Document-AI, 8 villes bornées — **jeu de villes DIFFÉRENT** du sample-20) : **128/469 champs publiés (27.3 %), fausses=0**. C'est la seule table mistral-ocr agrégée du repo ; elle n'est PAS same-corpus, donc à comparer avec prudence (recall par type de grille, pas 1:1 par ville).
- Référence same-corpus par ville : colonne `dépôt (codes/pub%/méth)` de `work/bench/luna-terra-normes-bench.md` (manifeste des normes) — indique la méthode du dépôt existant de chaque ville du sample-20.

## Verdict

- **Anti-invention** : aucune valeur fabriquée sur aucun modèle (0 breach) — PASS.
- **Classement qualité** (champs publiés ≥0.85, puis rappel SIG, puis overlap) : **gpt-5.6-luna** en tête (pub 1083, recoupSig 0.216, overlap 313/5451) · puis gpt-5.6-terra (pub 747, recoupSig 0.216).
- Le classement final est dérivé mécaniquement des totaux ci-dessus ; il ne préjuge pas d'une ratification geo-archi (ADR-0024) — c'est une mesure, pas une décision de promotion.
