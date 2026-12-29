#!/usr/bin/env node
/* Genere le SHP temoin du sondage GDAL, en stdlib pure (aucun GDAL requis).

L'anneau temoin cumule les deux defauts cherches :
- un sommet consecutif duplique exact ;
- une auto-intersection simple (anneau en 8 simplifie, noeud papillon).

Sortie dans le repertoire donne (defaut .) :
- temoin.shp / temoin.shx / temoin.dbf : le shapefile (DBF minimal, 1 champ) ;
- temoin-attendu.json : les comptes VERBATIM du fichier source (anneaux,
  sommets) qui servent de reference a scripts/gdal-sondage-compare.mjs.

Deterministe : coordonnees fixees, date DBF figee, aucun horodatage — deux
executions produisent des octets identiques (sha256 imprimes en sortie).

Usage : node scripts/gdal-sondage-temoin.mjs [repertoire-sortie]
*/

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';

const SHAPE_TYPE_POLYGON = 5;

// Anneau en 8 simplifie (noeud papillon : les deux diagonales se croisent en
// (1, 1)) avec un sommet consecutif duplique exact. Le dernier point repete le
// premier : fermeture d'anneau imposee par le format SHP.
const RING = [
  [0.0, 0.0],
  [2.0, 2.0],
  [2.0, 2.0], // duplicata consecutif exact
  [0.0, 2.0],
  [2.0, 0.0],
  [0.0, 0.0], // fermeture (= premier point)
];
const PARTS = [0]; // un seul anneau

function bbox(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Contenu de l'enregistrement polygone (type 5), little-endian. */
function polygonContent(ring) {
  const head = Buffer.alloc(4 + 32 + 4 + 4);
  head.writeInt32LE(SHAPE_TYPE_POLYGON, 0);
  bbox(ring).forEach((v, i) => head.writeDoubleLE(v, 4 + i * 8));
  head.writeInt32LE(PARTS.length, 36);
  head.writeInt32LE(ring.length, 40);
  const parts = Buffer.alloc(4 * PARTS.length);
  PARTS.forEach((p, i) => parts.writeInt32LE(p, i * 4));
  const points = Buffer.alloc(16 * ring.length);
  ring.forEach((pt, i) => {
    points.writeDoubleLE(pt[0], i * 16);
    points.writeDoubleLE(pt[1], i * 16 + 8);
  });
  return Buffer.concat([head, parts, points]);
}

/** En-tete de 100 octets, commun au .shp et au .shx. */
function header(fileLengthWords, box) {
  const head = Buffer.alloc(100);
  head.writeInt32BE(9994, 0); // file code
  // 5 mots inutilises (4..24) laisses a zero
  head.writeInt32BE(fileLengthWords, 24); // longueur en mots de 16 bits
  head.writeInt32LE(1000, 28); // version
  head.writeInt32LE(SHAPE_TYPE_POLYGON, 32); // shape type
  box.forEach((v, i) => head.writeDoubleLE(v, 36 + i * 8)); // Xmin Ymin Xmax Ymax
  // Zmin Zmax Mmin Mmax (68..100) laisses a zero
  return head;
}

function writeShp(shpPath, contents) {
  const box = bbox(RING);
  const recordParts = [];
  const shxParts = [];
  let offsetWords = 50; // en-tete de 100 octets = 50 mots de 16 bits
  contents.forEach((content, index) => {
    const contentWords = content.length / 2;
    const recordHead = Buffer.alloc(8);
    recordHead.writeInt32BE(index + 1, 0);
    recordHead.writeInt32BE(contentWords, 4);
    recordParts.push(recordHead, content);
    const shxEntry = Buffer.alloc(8);
    shxEntry.writeInt32BE(offsetWords, 0);
    shxEntry.writeInt32BE(contentWords, 4);
    shxParts.push(shxEntry);
    offsetWords += 4 + contentWords; // + en-tete d'enregistrement (8 octets)
  });
  const records = Buffer.concat(recordParts);
  const shxEntries = Buffer.concat(shxParts);
  writeFileSync(shpPath, Buffer.concat([header((100 + records.length) / 2, box), records]));
  const parsed = parse(shpPath);
  const shxPath = join(parsed.dir, `${parsed.name}.shx`);
  writeFileSync(shxPath, Buffer.concat([header((100 + shxEntries.length) / 2, box), shxEntries]));
}

/** DBF dBASE III minimal : un champ texte `id`, enregistrements actifs. */
function writeDbf(dbfPath, nbRecords) {
  const fieldName = Buffer.from('id', 'ascii');
  const fieldLen = 8;
  const head = Buffer.alloc(32 + 32 + 1);
  head[0] = 0x03; // version dBASE III
  // date figee (octets 1..3) laissee a zero (determinisme)
  head.writeUInt32LE(nbRecords, 4);
  head.writeUInt16LE(32 + 32 + 1, 8); // taille d'en-tete
  head.writeUInt16LE(1 + fieldLen, 10); // taille d'enregistrement
  // reserve (12..32) laisse a zero
  const field = Buffer.alloc(32);
  fieldName.copy(field, 0);
  field[11] = 0x43; // 'C' : type caractere
  field[16] = fieldLen;
  field.copy(head, 32);
  head[64] = 0x0d; // terminateur de descripteurs
  const record = Buffer.alloc(1 + fieldLen, 0x20); // 0x20 = non supprime
  record.write('1', 1, 'ascii');
  const parts = [head];
  for (let i = 0; i < nbRecords; i += 1) parts.push(record);
  parts.push(Buffer.from([0x1a])); // fin de fichier
  writeFileSync(dbfPath, Buffer.concat(parts));
}

/** Relit le .shp ecrit et verifie les comptes verbatim (preuve par construction). */
function selfcheck(shpPath) {
  const data = readFileSync(shpPath);
  if (data.readInt32BE(0) !== 9994) throw new Error('file code');
  if (data.readInt32BE(24) !== data.length / 2) throw new Error('longueur du fichier');
  if (data.readInt32LE(32) !== SHAPE_TYPE_POLYGON) throw new Error('shape type');
  const contentWords = data.readInt32BE(104);
  const content = data.subarray(108, 108 + contentWords * 2);
  if (content.readInt32LE(0) !== SHAPE_TYPE_POLYGON) throw new Error('type record');
  const numParts = content.readInt32LE(36);
  const numPoints = content.readInt32LE(40);
  if (numParts !== PARTS.length || numPoints !== RING.length) throw new Error('comptes relus');
  return [numParts, numPoints];
}

function main() {
  const outdir = process.argv[2] ?? '.';
  mkdirSync(outdir, { recursive: true });
  const shpPath = join(outdir, 'temoin.shp');
  writeShp(shpPath, [polygonContent(RING)]);
  writeDbf(join(outdir, 'temoin.dbf'), 1);

  const [rings, vertices] = selfcheck(shpPath);
  writeFileSync(
    join(outdir, 'temoin-attendu.json'),
    `${JSON.stringify({ rings, vertices }, null, 2)}\n`,
  );

  for (const name of ['temoin.shp', 'temoin.shx', 'temoin.dbf', 'temoin-attendu.json']) {
    const digest = createHash('sha256').update(readFileSync(join(outdir, name))).digest('hex');
    console.log(`${name} sha256=${digest}`);
  }
  console.log('temoin : 1 polygone, anneau invalide (duplicata consecutif + auto-intersection)');
  console.log(`comptes verbatim source : anneaux=${rings} sommets=${vertices}`);
}

main();
