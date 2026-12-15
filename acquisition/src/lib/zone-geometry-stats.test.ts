/**
 * Tests des primitives partagées des runners de zones : parcours de géométrie,
 * distance haversine et statistiques de codes-zone.
 *
 * Les cas sont RÉELS : codes de zonage québécois observés (FA-2, 100-A, A-II,
 * 21703Mc), coordonnées WGS84 de municipalités, et codes techniques (OBJECTID,
 * entiers séquentiels) que le gate anti-invention doit refuser.
 */
import { describe, expect, it } from "vitest";

import {
  CODE_PATTERN_RE,
  haversineKm,
  positionsOf,
  zoneCodeStats,
  type ZoneCodeFeature,
} from "./zone-geometry-stats.js";

const zone = (properties: Record<string, unknown>): ZoneCodeFeature => ({ properties });

describe("positionsOf", () => {
  it("should yield the single position of a Point", () => {
    expect([...positionsOf([-73.5674, 45.5019])]).toEqual([[-73.5674, 45.5019]]);
  });

  it("should walk every ring position of a Polygon", () => {
    const ring = [
      [-73.1, 45.1],
      [-73.2, 45.1],
      [-73.2, 45.2],
      [-73.1, 45.1],
    ];

    expect([...positionsOf([ring])]).toEqual(ring);
  });

  it("should walk a MultiPolygon down to every position", () => {
    const coords = [
      [[[-73.1, 45.1], [-73.2, 45.1], [-73.2, 45.2], [-73.1, 45.1]]],
      [[[-72.9, 45.4], [-72.8, 45.4], [-72.8, 45.5], [-72.9, 45.4]]],
    ];

    const positions = [...positionsOf(coords)];

    expect(positions).toHaveLength(8);
    expect(positions[0]).toEqual([-73.1, 45.1]);
    expect(positions[7]).toEqual([-72.9, 45.4]);
  });

  it("should yield nothing for a null/missing geometry", () => {
    expect([...positionsOf(null)]).toEqual([]);
    expect([...positionsOf(undefined)]).toEqual([]);
    expect([...positionsOf([])]).toEqual([]);
    expect([...positionsOf({ type: "Point" })]).toEqual([]);
  });

  it("should skip non-numeric members instead of emitting a bogus position", () => {
    expect([...positionsOf(["pas une coordonnée", [-73.4, 45.6]])]).toEqual([[-73.4, 45.6]]);
  });
});

describe("haversineKm", () => {
  it("should be zero for the same point", () => {
    expect(haversineKm(45.5019, -73.5674, 45.5019, -73.5674)).toBe(0);
  });

  it("should measure one degree of latitude at ~111.195 km", () => {
    expect(haversineKm(0, 0, 1, 0)).toBeCloseTo(111.195, 3);
  });

  it("should measure Montréal → Québec at ~233 km", () => {
    expect(haversineKm(45.5019, -73.5674, 46.8139, -71.208)).toBeCloseTo(233.02, 1);
  });

  it("should be symmetric", () => {
    const forward = haversineKm(48.4284, -71.0684, 45.5019, -73.5674);
    const backward = haversineKm(45.5019, -73.5674, 48.4284, -71.0684);

    expect(forward).toBeCloseTo(backward, 9);
  });
});

describe("CODE_PATTERN_RE", () => {
  it("should accept every documented zoning-code signature", () => {
    for (const code of ["FA-2", "C-15", "100-A", "A-II", "CAM-VII", "21703Mc", "53091Hb"]) {
      expect(CODE_PATTERN_RE.test(code), `${code} est un code de zonage réel`).toBe(true);
    }
  });

  it("should reject bare integers, addresses and plain words", () => {
    for (const code of ["21703", "1234", "12", "Habitation", "Villa", "", "A-"]) {
      expect(CODE_PATTERN_RE.test(code), `${code} n'est pas un code de zonage`).toBe(false);
    }
  });
});

describe("zoneCodeStats", () => {
  const REAL_ZONES: readonly ZoneCodeFeature[] = [
    zone({ zone_code: "FA-2" }),
    zone({ zone_code: "C-15" }),
    zone({ zone_code: "100-A" }),
    zone({ zone_code: "A-II" }),
    zone({ zone_code: "21703Mc" }),
    zone({ zone_code: null }),
    zone({ zone_code: "" }),
    zone({ zone_code: "null" }),
    zone({ autre: "x" }),
  ];

  it("should describe a real zoning layer", () => {
    const stats = zoneCodeStats(REAL_ZONES, "zone_code");

    expect(stats).toMatchObject({
      total: 9,
      nonNull: 5,
      distinct: 5,
      maxLen: 7,
      pureIntRatio: 0,
      codeLikeRatio: 1,
      sequentialIdLike: false,
      fieldExcluded: false,
      realFieldName: true,
      explicitZoneFieldName: true,
      sample: ["FA-2", "C-15", "100-A", "A-II", "21703Mc"],
    });
    expect(stats.nullRatio).toBeCloseTo(1 - 5 / 9, 10);
  });

  it("should cap the sample at ten distinct codes", () => {
    const many = Array.from({ length: 12 }, (_, i) => zone({ zone_code: `C-${i + 1}` }));

    expect(zoneCodeStats(many, "zone_code").sample).toHaveLength(10);
  });

  it("should flag sequential integers as a technical id, not zone codes", () => {
    const ids = ["1", "2", "3", "4", "5"].map((v) => zone({ zone_code: v }));
    const stats = zoneCodeStats(ids, "zone_code");

    expect(stats).toMatchObject({ pureIntRatio: 1, codeLikeRatio: 0, sequentialIdLike: true });
  });

  it("should NOT flag sparse integers as sequential", () => {
    const sparse = ["10", "20", "30", "40", "50"].map((v) => zone({ zone_code: v }));

    expect(zoneCodeStats(sparse, "zone_code").sequentialIdLike).toBe(false);
  });

  it("should exclude a technical field name and prefer an explicit one", () => {
    expect(zoneCodeStats(REAL_ZONES, "shape_area")).toMatchObject({
      fieldExcluded: true,
      realFieldName: false,
      explicitZoneFieldName: false,
    });
    expect(zoneCodeStats(REAL_ZONES, "no_zonage_municipal")).toMatchObject({
      fieldExcluded: false,
      realFieldName: true,
      explicitZoneFieldName: true,
    });
  });

  it("should treat a generic `zone` field as real but not explicit", () => {
    expect(zoneCodeStats(REAL_ZONES, "zone")).toMatchObject({
      realFieldName: true,
      explicitZoneFieldName: false,
    });
  });

  it("should report a fully null field as an absence", () => {
    const empty = [zone({ zone_code: null }), zone({})];
    const stats = zoneCodeStats(empty, "zone_code");

    expect(stats).toMatchObject({
      total: 2,
      nonNull: 0,
      distinct: 0,
      nullRatio: 1,
      maxLen: 0,
      pureIntRatio: 1,
      codeLikeRatio: 0,
      sequentialIdLike: false,
      sample: [],
    });
  });

  it("should treat an empty feature set as fully absent (ratio 1, never NaN)", () => {
    expect(zoneCodeStats([], "zone_code")).toMatchObject({
      total: 0,
      nonNull: 0,
      distinct: 0,
      nullRatio: 1,
      codeLikeRatio: 0,
      sample: [],
    });
  });
});
