/**
 * zone-geometry-stats.ts — primitives géométriques WGS84 et statistiques de
 * codes-zone, partagées par les runners de zones (`zones-geocentriq-run.ts`,
 * `zones-jmap-run.ts`, `zones-sigale-run.ts`, `zones-obscura-run.ts`).
 *
 * POURQUOI une lib : les mêmes primitives servaient quatre runners — parcours
 * des positions d'une géométrie GeoJSON, distance haversine pour le gate
 * spatial, et distribution des codes-zone d'un jeu de features pour le gate
 * anti-invention. Une règle qui sert deux fois se capitalise dans la lib avec
 * son test : un runner ne re-déclare pas sa copie.
 *
 * Aucune I/O, aucun réseau : uniquement des fonctions pures.
 */

/** Forme minimale de feature GeoJSON lue par les statistiques de codes-zone. */
export interface ZoneCodeFeature {
  properties?: Record<string, unknown> | null;
}

export interface ZoneCodeStats {
  total: number;
  nonNull: number;
  distinct: number;
  nullRatio: number;
  maxLen: number;
  pureIntRatio: number;
  codeLikeRatio: number;
  sequentialIdLike: boolean;
  fieldExcluded: boolean;
  realFieldName: boolean;
  explicitZoneFieldName: boolean;
  sample: string[];
}

const FIELD_EXCLUDE_RE = /objectid|^fid$|globalid|shape|superfic|^area$|longueur|length|perimet|date|^modif$|matricule|adresse|propri[eé]t|code_?postal|municipalit|id_?municip|code_?mun|mamh|cadastre|no_?lot|\blot\b/i;
const REAL_ZONE_FIELD_RE = /^(zone_?code|zonage|zoning|zone|num_?zone|no_?zone|code_?zone|codezonage|no_?zonage|no_?zonage_?municipal|zonage_?id|zonagemunicipalid|regzone|etiquette_?\d*|[eé]tiquette_?\d*|identifiant)$/i;
const EXPLICIT_ZONE_FIELD_RE = /^(zone_?code|num_?zone|no_?zone|code_?zone|codezonage|no_?zonage|no_?zonage_?municipal|zonage_?id|zonagemunicipalid|regzone|etiquette_?\d*|[eé]tiquette_?\d*|identifiant)$/i;
// Signature d'un VRAI code de zonage : soit préfixe lettre(s)+chiffre(s) (FA-2, C-15),
// soit format QC chiffre-d'abord <n°zone>-<usage> (100-A, 101 C) — séparateur OBLIGATOIRE
// dans l'alternance chiffre-d'abord pour ne PAS admettre entiers/adresses nus,
// soit préfixe lettre(s) + séparateur + CHIFFRE ROMAIN (A-II, CAM-VII, VIL-XIII) —
// grille de zonage à indices romains (ex. L'Ascension/Antoine-Labelle) : séparateur
// ET ancrage de fin OBLIGATOIRES pour ne PAS admettre un mot nu (Habitation, Villa),
// soit format Ville-de-Québec <n°zone><usage> COLLÉ sans séparateur (21703Mc, 53091Hb,
// 22230Pa) — ancrage de fin + suffixe-lettres(1-3) OBLIGATOIRES pour n'admettre QUE des
// codes se terminant par une classe d'usage, jamais un entier/adresse nu (21703 rejeté).
export const CODE_PATTERN_RE = /^[A-Za-z]{1,5}[-_. ]?\d|^\d{1,4}[-_. ][A-Za-z]|^[A-Za-z]{1,5}[-_. ][IVXLCDM]{1,6}$|^\d{2,5}[A-Za-z]{1,3}$/;

/** Recursively yield every [lon,lat] position of a GeoJSON coordinate tree. */
export function* positionsOf(coords: unknown): Generator<[number, number]> {
  if (!Array.isArray(coords)) return;
  if (coords.length >= 2 && typeof coords[0] === "number" && typeof coords[1] === "number") {
    yield [coords[0] as number, coords[1] as number];
    return;
  }
  for (const c of coords) yield* positionsOf(c);
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371, dLat = ((lat2 - lat1) * Math.PI) / 180, dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function looksSequentialIds(codes: string[]): boolean {
  const ints = codes.filter((s) => /^\d+$/.test(s)).map((s) => Number(s));
  if (codes.length === 0 || ints.length / codes.length <= 0.8) return false;
  const distinct = [...new Set(ints)].sort((a, b) => a - b);
  if (distinct.length < 3) return false;
  const range = distinct[distinct.length - 1]! - distinct[0]! + 1;
  return range <= distinct.length * 1.2;
}

export function zoneCodeStats(features: readonly ZoneCodeFeature[], zoneField: string): ZoneCodeStats {
  const codes = features
    .map((f) => f.properties?.[zoneField])
    .map((v) => (v === null || v === undefined ? "" : String(v).trim()))
    .filter((s) => s !== "" && s.toLowerCase() !== "null");
  const distinct = [...new Set(codes)];
  const maxLen = codes.length ? Math.max(...codes.map((s) => s.length)) : 0;
  const pureInt = codes.filter((s) => /^\d+$/.test(s)).length;
  const codeLike = codes.filter((s) => CODE_PATTERN_RE.test(s)).length;
  return {
    total: features.length,
    nonNull: codes.length,
    distinct: distinct.length,
    nullRatio: features.length ? 1 - codes.length / features.length : 1,
    maxLen,
    pureIntRatio: codes.length ? pureInt / codes.length : 1,
    codeLikeRatio: codes.length ? codeLike / codes.length : 0,
    sequentialIdLike: looksSequentialIds(codes),
    fieldExcluded: FIELD_EXCLUDE_RE.test(zoneField),
    realFieldName: REAL_ZONE_FIELD_RE.test(zoneField),
    explicitZoneFieldName: EXPLICIT_ZONE_FIELD_RE.test(zoneField),
    sample: distinct.slice(0, 10),
  };
}
