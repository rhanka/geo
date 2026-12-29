#!/usr/bin/env node
/* Compare la sortie GeoJSON d'ogr2ogr au temoin verbatim du SHP source.

Compte les anneaux et les sommets du PREMIER polygone du GeoJSON et les
compare aux comptes attendus (temoin-attendu.json ecrit par
scripts/gdal-sondage-temoin.mjs) :

- comptes identiques -> lecture verbatim, exit 0 ;
- tout ecart -> reparation detectee par le lecteur, exit 1 avec le detail
  (c'est le signal cherche par le workflow gdal-sondage : le job echoue).

Usage : node scripts/gdal-sondage-compare.mjs <sortie.geojson> <temoin-attendu.json>
*/

import { readFileSync } from 'node:fs';

class ValueError extends Error {}

/** Falsite a la Python pour les valeurs issues du JSON (None, {}, [], "", 0, false). */
function pyFalsy(value) {
  if (value === null || value === undefined || value === false) return true;
  if (value === 0 || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

/** Repr Python sommaire d'une valeur JSON, pour les messages d'erreur. */
function pyRepr(value) {
  if (value === null || value === undefined) return 'None';
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (typeof value === 'string') {
    if (!value.includes("'")) return `'${value}'`;
    if (!value.includes('"')) return `"${value}"`;
    return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  }
  if (typeof value === 'number') return String(value);
  return JSON.stringify(value);
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Anneaux (listes de positions) du premier polygone du document GeoJSON. */
function firstPolygonRings(document) {
  let geometry;
  const type = isPlainObject(document) ? document.type : undefined;
  if (type === 'FeatureCollection') {
    const features = pyFalsy(document.features) ? [] : document.features;
    if (pyFalsy(features)) {
      throw new ValueError('FeatureCollection vide : aucun polygone a compter');
    }
    geometry = isPlainObject(features[0]) ? features[0].geometry : undefined;
  } else if (type === 'Feature') {
    geometry = document.geometry;
  } else {
    geometry = document;
  }
  if (pyFalsy(geometry)) {
    throw new ValueError('aucune geometrie trouvee');
  }
  if (!isPlainObject(geometry)) {
    // Python lèverait AttributeError sur .get : crash, exit 1.
    throw new TypeError('geometrie non objet');
  }
  const kind = geometry.type;
  const coordinates = geometry.coordinates;
  if (kind === 'Polygon') {
    return coordinates;
  }
  if (kind === 'MultiPolygon') {
    if (pyFalsy(coordinates)) {
      throw new ValueError('MultiPolygon vide');
    }
    return coordinates[0];
  }
  throw new ValueError(
    `type de geometrie inattendu : ${pyRepr(kind)} (Polygon/MultiPolygon attendu)`,
  );
}

function main() {
  if (process.argv.length !== 4) {
    console.error('usage: gdal-sondage-compare.mjs <sortie.geojson> <temoin-attendu.json>');
    return 1;
  }
  const geojsonPath = process.argv[2];
  const attenduPath = process.argv[3];
  const document = JSON.parse(readFileSync(geojsonPath, 'utf8'));
  const attendu = JSON.parse(readFileSync(attenduPath, 'utf8'));

  let rings;
  try {
    rings = firstPolygonRings(document);
  } catch (error) {
    if (error instanceof ValueError) {
      console.log(`ERREUR de lecture du GeoJSON : ${error.message}`);
      return 1;
    }
    throw error;
  }
  const nbRings = rings.length;
  const nbVertices = rings.reduce((sum, ring) => sum + ring.length, 0);

  console.log(`fichier compare : ${geojsonPath}`);
  console.log(`anneaux : ${nbRings} (attendu verbatim ${attendu.rings})`);
  console.log(`sommets : ${nbVertices} (attendu verbatim ${attendu.vertices})`);

  if (nbRings === attendu.rings && nbVertices === attendu.vertices) {
    console.log("RESULTAT : lecture verbatim - aucun ecart, le lecteur n'a pas repare l'anneau");
    return 0;
  }
  console.log('RESULTAT : REPARATION DETECTEE - ecart sur les comptes (obtenu/attendu) :');
  console.log(`  anneaux ${nbRings}/${attendu.rings}, sommets ${nbVertices}/${attendu.vertices}`);
  return 1;
}

process.exitCode = main();
