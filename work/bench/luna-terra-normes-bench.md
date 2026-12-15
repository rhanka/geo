# Benchmark vision — gpt-5.6-luna & gpt-5.6-terra — grilles de normes (codex CLI)

_Généré 2026-09-06T18:41:05.342Z · transport codex CLI (`codex exec -m <model>`, effort xhigh, apiKeySource=CLI-enrolled) · fenêtre ≤ 2 pages/ville · dpi 150 · guard anti-invention `buildVisionField` (verbatim-ou-null)._

**Qualité** : `pub≥0.85` = champs `value≠null` ET `confidence≥0.85` · `<0.85` = présent mais refusé/absent (escalade) · **`fausses`** = valeur publiée NON verbatim dans `raw` (violation anti-invention, objectif 0). **Correctness** vs couche SIG (vérité-terrain) : `recoupE`=overlap/codes-lus (précision) · `recoupSig`=overlap/codes-SIG (rappel, borné-fenêtre) · `halluc`=codes lus absents du SIG. `dépôt` = référence connue (manifeste normes).

## gpt-5.6-luna

| ville | layout | pages | fenêtre | SIG | zones | codes | overlap | recoupE | recoupSig | pub≥0.85 | <0.85 | fausses=0 ? | halluc | tok in/out(+r) | s | dépôt (codes/pub%/méth) |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|:--:|--:|--:|--:|--|
| baie-comeau | override | 16 | 9-10 | 237 | 40 | 40 | 40 | 1 | 0.169 | 127 | 153 | oui | 0/40 | 31596/28745(+25756) | 359.3 | 257/45.8/native-text/grille-transposee-colonnes |
| coaticook | zone-header | 128 | 1-2 | 203 | 6 | 6 | 6 | 1 | 0.03 | 0 | 42 | oui | 0/6 | 29881/810(+318) | 21.2 | 30/43.3/native-text/grille-native-first+ocr/mistral-ocr |
| east-broughton | image-scan | 4 | 1-2 | 78 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 30884/177(+145) | 14.1 | 0/0/— |
| ferme-neuve | override | 217 | 188-189 | 112 | 11 | 11 | 11 | 1 | 0.098 | 44 | 33 | oui | 0/11 | 29883/1710(+952) | 31.3 | 96/48.4/native-text/grille-spec+ocr/mistral-ocr |
| girardville | override | 27 | 12-13 | 105 | 16 | 16 | 16 | 1 | 0.152 | 80 | 32 | oui | 0/16 | 29883/2219(+987) | 38.3 | 56/60.7/codex/gpt-5.5-vision |
| la-macaza | zone-header | 11 | 1-2 | 46 | 14 | 14 | 14 | 1 | 0.304 | 45 | 53 | oui | 0/14 | 29883/1645(+689) | 31.2 | 22/38.6/native-text/grille-native-first+ocr/mistral-ocr |
| lac-drolet | zone-header | 175 | 146-146 | 70 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 14942/76(+60) | 6.7 | 59/12.5/native-text/grille-native-first |
| levis | override | 78 | 1-2 | 1716 | 3 | 3 | 2 | 0.667 | 0.001 | 18 | 3 | oui | 1/3 | 31632/1603(+1370) | 32.6 | 30/68.3/codex/gpt-5.5-vision |
| mont-joli | zone-header | 6 | 1-2 | 211 | 90 | 90 | 78 | 0.867 | 0.37 | 288 | 342 | oui | 12/90 | 29881/18081(+12247) | 228.3 | 165/38.2/codex/gpt-5.5-vision |
| otterburn-park | zone-header | 246 | 2-3 | 98 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 29886/136(+104) | 14.3 | 20/10.6/mistral-vision |
| plaisance | image-scan | 1 | 1-1 | 53 | 1 | 1 | 1 | 1 | 0.019 | 5 | 2 | oui | 0/1 | 14939/450(+354) | 11 | 48/47.9/native-text/zoneheader+mistral-vision |
| repentigny | grille-grille | 488 | 2-3 | 469 | 2 | 2 | 2 | 1 | 0.004 | 4 | 10 | oui | 0/2 | 30878/7649(+7478) | 102.3 | 465/57.5/native-text/zoneheader |
| riviere-au-tonnerre | image-scan | 56 | 1-2 | 37 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 30045/129(+97) | 15.8 | 15/76.7/ocr/mistral-schema |
| rouyn-noranda | override | 1060 | 2-3 | 1058 | 2 | 2 | 2 | 1 | 0.002 | 8 | 6 | oui | 0/2 | 30883/1204(+1032) | 27.2 | 35/59.3/mistral-vision |
| saint-fabien | zone-header | 1 | 1-1 | 70 | 71 | 71 | 70 | 0.986 | 1 | 353 | 144 | oui | 1/71 | 15422/17103(+12171) | 211.4 | 56/49.8/native-text/grille-native-first |
| saint-frederic | zone-header | 3 | 1-2 | 42 | 42 | 42 | 42 | 1 | 1 | 60 | 234 | oui | 0/42 | 31599/7883(+4967) | 110.1 | 42/17.9/ocr/mistral-schema |
| saint-gabriel-de-rimouski | override | 231 | 220-221 | 66 | 21 | 21 | 15 | 0.714 | 0.227 | 0 | 147 | oui | 6/21 | 29894/2202(+235) | 36.8 | 37/29.7/ocr/mistral-schema |
| saint-narcisse | override | 180 | 172-173 | 55 | 2 | 2 | 2 | 1 | 0.036 | 10 | 4 | oui | 0/2 | 29885/606(+434) | 19.8 | 3/37.5/gpt-5.5-manual-vision |
| saint-pascal | override | 310 | 298-299 | 58 | 2 | 2 | 2 | 1 | 0.034 | 8 | 6 | oui | 0/2 | 29883/403(+232) | 19 | 59/52.3/mistral-vision |
| sept-iles | override | 138 | 1-2 | 667 | 10 | 10 | 10 | 1 | 0.015 | 33 | 37 | oui | 0/10 | 31635/3477(+2755) | 56.6 | 640/55.4/native-text/grille-transposee-colonnes |

## gpt-5.6-terra

| ville | layout | pages | fenêtre | SIG | zones | codes | overlap | recoupE | recoupSig | pub≥0.85 | <0.85 | fausses=0 ? | halluc | tok in/out(+r) | s | dépôt (codes/pub%/méth) |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|:--:|--:|--:|--:|--|
| baie-comeau | override | 16 | 9-10 | 237 | 40 | 40 | 40 | 1 | 0.169 | 126 | 154 | oui | 0/40 | 39156/8631(+5630) | 188.1 | 257/45.8/native-text/grille-transposee-colonnes |
| coaticook | zone-header | 128 | 1-2 | 203 | 6 | 6 | 6 | 1 | 0.03 | 0 | 42 | oui | 0/6 | 33015/567(+139) | 18.1 | 30/43.3/native-text/grille-native-first+ocr/mistral-ocr |
| east-broughton | image-scan | 4 | 1-2 | 78 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 34015/95(+63) | 13.7 | 0/0/— |
| ferme-neuve | override | 217 | 188-189 | 112 | 11 | 11 | 11 | 1 | 0.098 | 44 | 33 | oui | 0/11 | 33769/941(+183) | 22.6 | 96/48.4/native-text/grille-spec+ocr/mistral-ocr |
| girardville | override | 27 | 12-13 | 105 | 16 | 16 | 16 | 1 | 0.152 | 80 | 32 | oui | 0/16 | 33014/2049(+817) | 36.2 | 56/60.7/codex/gpt-5.5-vision |
| la-macaza | zone-header | 11 | 1-2 | 46 | 14 | 14 | 14 | 1 | 0.304 | 56 | 42 | oui | 0/14 | 33017/1275(+319) | 27 | 22/38.6/native-text/grille-native-first+ocr/mistral-ocr |
| lac-drolet | zone-header | 175 | 146-146 | 70 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 16542/46(+30) | 10.1 | 59/12.5/native-text/grille-native-first |
| levis | override | 78 | 1-2 | 1716 | 5 | 5 | 3 | 0.6 | 0.002 | 28 | 7 | oui | 2/5 | 34769/1088(+720) | 26.9 | 30/68.3/codex/gpt-5.5-vision |
| mont-joli | zone-header | 6 | 1-2 | 211 | 90 | 90 | 78 | 0.867 | 0.37 | 286 | 344 | oui | 12/90 | 33015/11025(+5191) | 144.7 | 165/38.2/codex/gpt-5.5-vision |
| otterburn-park | zone-header | 246 | 2-3 | 98 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 33084/123(+91) | 1172.7 | 20/10.6/mistral-vision |
| plaisance | image-scan | 1 | 1-1 | 53 | 1 | 1 | 1 | 1 | 0.019 | 4 | 3 | oui | 0/1 | 16505/558(+472) | 12.4 | 48/47.9/native-text/zoneheader+mistral-vision |
| repentigny | grille-grille | 488 | 2-3 | 469 | 2 | 2 | 2 | 1 | 0.004 | 3 | 11 | oui | 0/2 | 34013/1260(+1091) | 27.9 | 465/57.5/native-text/zoneheader |
| riviere-au-tonnerre | image-scan | 56 | 1-2 | 37 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | oui | — | 33934/91(+59) | 12.7 | 15/76.7/ocr/mistral-schema |
| rouyn-noranda | override | 1060 | 2-3 | 1058 | 2 | 2 | 2 | 1 | 0.002 | 7 | 7 | oui | 0/2 | 34021/1093(+923) | 25.1 | 35/59.3/mistral-vision |
| saint-fabien | zone-header | 1 | 1-1 | 70 | 71 | 71 | 70 | 0.986 | 1 | 0 | 497 | oui | 1/71 | 17021/10730(+6022) | 137.5 | 56/49.8/native-text/grille-native-first |
| saint-frederic | zone-header | 3 | 1-2 | 42 | 42 | 42 | 42 | 1 | 1 | 62 | 232 | oui | 0/42 | 33979/6279(+3353) | 89.3 | 42/17.9/ocr/mistral-schema |
| saint-gabriel-de-rimouski | override | 231 | 220-221 | 66 | 15 | 15 | 15 | 1 | 0.227 | 0 | 105 | oui | 0/15 | 16547/1028(+52) | 1402.4 | 37/29.7/ocr/mistral-schema |
| saint-narcisse | override | 180 | 172-173 | 55 | 2 | 2 | 2 | 1 | 0.036 | 10 | 4 | oui | 0/2 | 33019/420(+248) | 16.4 | 3/37.5/gpt-5.5-manual-vision |
| saint-pascal | override | 310 | 298-299 | 58 | 2 | 2 | 2 | 1 | 0.034 | 8 | 6 | oui | 0/2 | 33017/352(+181) | 18.7 | 59/52.3/mistral-vision |
| sept-iles | override | 138 | 1-2 | 667 | 10 | 10 | 10 | 1 | 0.015 | 33 | 37 | oui | 0/10 | 34014/1558(+860) | 31 | 640/55.4/native-text/grille-transposee-colonnes |

## Agrégats par modèle

### gpt-5.6-luna
- Villes: 20 · avec SIG: 20 · avec zones lues: 16 · **unknown-on-failure (0 zone)**: 4 · usage-limited: 0
- **Champs** : 1083/2331 publiés ≥0.85 (46.5%) · <0.85 = 1248 (53.5%) · **fausses (anti-invention) = 0** ✅
- **Correctness SIG** : recoupE=0.952 · recoupSig=0.216 · overlap 313/5451 codes-SIG · codes-lus 333 · pub%-moyen 42.419%
- Zones total 333 · temps total 1387.3s · tokens in/out/reason 563414/96308/72383 (indicatif — CLI-enrolled = gratuit)

### gpt-5.6-terra
- Villes: 20 · avec SIG: 20 · avec zones lues: 16 · **unknown-on-failure (0 zone)**: 4 · usage-limited: 0
- **Champs** : 747/2303 publiés ≥0.85 (32.4%) · <0.85 = 1556 (67.6%) · **fausses (anti-invention) = 0** ✅
- **Correctness SIG** : recoupE=0.966 · recoupSig=0.216 · overlap 314/5451 codes-SIG · codes-lus 329 · pub%-moyen 37.281%
- Zones total 329 · temps total 3433.5s · tokens in/out/reason 609466/49209/26444 (indicatif — CLI-enrolled = gratuit)
