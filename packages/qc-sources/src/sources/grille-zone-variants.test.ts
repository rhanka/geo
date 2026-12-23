import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  SAINT_AMABLE_USAGE_CODES,
  ZoneVariantExtractionError,
  nativeTextPageFromPdftohtmlXml,
  nativeTextPagesFromPdftohtmlXml,
  parseSaintAmableZoneVariants,
  parseSaintAmableZoneVariantsMultiPage,
  verificationFromPdftotextBbox,
  type NativePageVerification,
  type ZoneVariantExtraction,
} from "./grille-zone-variants.js";

const FIXTURE_META = {
  sourceUrl:
    "https://saintamable-site.s3.ca-central-1.amazonaws.com/wp-content/uploads/2026/06/saint-amable-712-47-2026-codification-zonage.pdf",
  sourceSha256: "d1879faf883383c259ef5c28ff4a2ee83db3e24fa3c6de6ea8ec2862c53181e2",
  snapshot: "2026-07-15",
};

interface Golden {
  fixture: string;
  expectedZone: string;
  variantCount: number;
  /** Printed height range per variant; null where the grid prints no value in that column. */
  heights: ReadonlyArray<readonly [number | null, number | null]>;
  usages: ReadonlyArray<ReadonlyArray<string>>;
}

const GOLDENS: Record<string, Golden> = {
  "H-59": {
    fixture: "h-59.xml",
    expectedZone: "H-59",
    variantCount: 3,
    // The grid prints every norm once, centered on column 0; columns 1-2 are
    // empty bordered cells. No spreading: only column 0 carries the values.
    heights: [[1, 2], [null, null], [null, null]],
    usages: [["h1", "p2"], ["h1", "p2"], ["h4", "p2"]],
  },
  "CEN-181": {
    fixture: "cen-181.xml",
    expectedZone: "CEN-181",
    variantCount: 3,
    heights: [[3, 4], [3, 4], [3, 4]],
    usages: [
      ["h3", "h4", "p2"],
      ["h3", "h4", "p2"],
      ["h3", "h4", "p2"],
    ],
  },
  "HCV-187": {
    fixture: "hcv-187.xml",
    expectedZone: "HCV-187",
    variantCount: 7,
    heights: [[2, 2], [2, 2], [2, 2], [2, 2], [2, 3], [2, 3], [2, 3]],
    usages: [
      ["h1", "p2"],
      ["h2", "p2"],
      ["h2", "p2"],
      ["h2", "p2"],
      ["h2", "h3", "c2", "c4", "p2"],
      ["h2", "h3", "c2", "c4", "p2"],
      ["h2", "h3", "c2", "c4", "p2"],
    ],
  },
  "PCV-197": {
    fixture: "pcv-197.xml",
    expectedZone: "PCV-197",
    variantCount: 1,
    heights: [[1, 5]],
    usages: [["h5", "p1", "p2", "p3"]],
  },
  "TR-184": {
    fixture: "tr-184.xml",
    expectedZone: "TR-184",
    variantCount: 6,
    heights: [[2, 3], [2, 3], [2, 3], [2, 3], [2, 3], [2, 3]],
    usages: [
      ["h3", "h4", "p2"],
      ["h3", "h4", "p2"],
      ["h3", "h4", "p2"],
      ["h3", "h4", "c1", "c2", "c3", "c4", "p2"],
      ["h3", "h4", "c1", "c2", "c3", "c4", "p2"],
      ["h3", "h4", "c1", "c2", "c3", "c4", "p2"],
    ],
  },
};

function fixtureXml(name: string): string {
  return readFileSync(new URL(`./fixtures/saint-amable/${name}`, import.meta.url), "utf8");
}

function verification(golden: Golden): NativePageVerification {
  return {
    method: "pdftotext-bbox/independent",
    rawZoneCodes: Array.from({ length: golden.variantCount }, () => golden.expectedZone),
    authorizedUsagesByColumn: golden.usages,
    mergedNormKeys: [],
  };
}

function parseGolden(golden: Golden): ZoneVariantExtraction {
  return parseSaintAmableZoneVariants({
    expectedZone: golden.expectedZone,
    primary: nativeTextPageFromPdftohtmlXml(
      fixtureXml(golden.fixture),
      "pdftohtml-xml/native-bbox",
    ),
    verification: verification(golden),
    ...FIXTURE_META,
  });
}

describe("parseSaintAmableZoneVariants — official native-text goldens", () => {
  it.each(Object.values(GOLDENS))(
    "preserves the exact variant count and height ranges for $expectedZone",
    (golden) => {
      const result = parseGolden(golden);

      expect(result.zone_code).toBe(golden.expectedZone);
      expect(result.variants).toHaveLength(golden.variantCount);
      expect(
        result.variants.map((variant) => [
          variant.norms.hauteur_etages?.min ?? null,
          variant.norms.hauteur_etages?.max ?? null,
        ]),
      ).toEqual(golden.heights);
      expect(result.variants.map((variant) => variant.usages)).toEqual(golden.usages);
    },
  );

  it("keeps H-59 as three ordered bbox-keyed variants", () => {
    const result = parseGolden(GOLDENS["H-59"]!);

    expect(result.variants.map((variant) => variant.column_index)).toEqual([0, 1, 2]);
    expect(result.variants[0]!.bbox.x1).toBeLessThanOrEqual(result.variants[1]!.bbox.x0);
    expect(result.variants[1]!.bbox.x1).toBeLessThanOrEqual(result.variants[2]!.bbox.x0);
    expect(result.variants.every((variant) => variant.bbox.y1 > variant.bbox.y0)).toBe(true);
  });

  it("keeps structure labels and note references outside the closed usage vocabulary", () => {
    const result = parseGolden(GOLDENS["H-59"]!);
    const usages = result.variants.flatMap((variant) => variant.usages);

    expect(result.variants.map((variant) => variant.structures)).toEqual([
      ["Contiguë"],
      ["Isolée", "Jumelée", "Contiguë"],
      ["Isolée"],
    ]);
    expect(result.variants[1]!.footnotes).toContain("*27");
    expect(result.variants[2]!.footnotes).toContain("*6");
    expect(usages).not.toContain("Isolée");
    expect(usages.some((usage) => /^\*\d+$/.test(usage))).toBe(false);
    expect(usages.every((usage) => SAINT_AMABLE_USAGE_CODES.has(usage))).toBe(true);
  });

  it("preserves HCV-187's per-column norm conflict instead of keeping one rich row", () => {
    const result = parseGolden(GOLDENS["HCV-187"]!);

    expect(result.variants.slice(0, 4).map((variant) => variant.norms.hauteur_etages?.raw)).toEqual([
      "2\\2",
      "2\\2",
      "2\\2",
      "2\\2",
    ]);
    expect(result.variants.slice(4).map((variant) => variant.norms.hauteur_etages?.raw)).toEqual([
      "2\\3",
      "2\\3",
      "2\\3",
    ]);
  });

  it("does not spread a lone cell across columns without independent merged-cell evidence", () => {
    const h59 = GOLDENS["H-59"]!;
    const result = parseSaintAmableZoneVariants({
      expectedZone: h59.expectedZone,
      primary: nativeTextPageFromPdftohtmlXml(
        fixtureXml(h59.fixture),
        "pdftohtml-xml/native-bbox",
      ),
      verification: { ...verification(h59), mergedNormKeys: [] },
      ...FIXTURE_META,
    });

    expect(result.variants[0]!.norms.hauteur_etages).toMatchObject({ min: 1, max: 2 });
    expect(result.variants[1]!.norms.hauteur_etages).toBeUndefined();
    expect(result.variants[2]!.norms.hauteur_etages).toBeUndefined();
  });

  it("fails closed when a verification declares a merge without centered-span proof (H-59)", () => {
    const h59 = GOLDENS["H-59"]!;
    expect(() =>
      parseSaintAmableZoneVariants({
        expectedZone: h59.expectedZone,
        primary: nativeTextPageFromPdftohtmlXml(
          fixtureXml(h59.fixture),
          "pdftohtml-xml/native-bbox",
        ),
        verification: { ...verification(h59), mergedNormKeys: ["hauteur_etages"] },
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "norm-merge-mismatch",
      }),
    );
  });

  it("handles a mono-variant page without synthesizing extra columns", () => {
    const result = parseGolden(GOLDENS["PCV-197"]!);

    expect(result.variants).toHaveLength(1);
    expect(result.variants[0]).toMatchObject({
      column_index: 0,
      usages: ["h5", "p1", "p2", "p3"],
      norms: { hauteur_etages: { min: 1, max: 5, unit: "etages" } },
    });
  });

  it("accepts an official alphanumeric Saint-Amable prefix without changing it", () => {
    const h59 = GOLDENS["H-59"]!;
    const xml = fixtureXml(h59.fixture).replaceAll("H-59", "A1-105");
    const result = parseSaintAmableZoneVariants({
      expectedZone: "A1-105",
      primary: nativeTextPageFromPdftohtmlXml(xml, "pdftohtml-xml/native-bbox"),
      verification: {
        ...verification(h59),
        rawZoneCodes: ["A1-105", "A1-105", "A1-105"],
      },
      ...FIXTURE_META,
    });

    expect(result.zone_code).toBe("A1-105");
    expect(result.variants).toHaveLength(3);
  });

  it("ignores a parenthetical usage-looking row outside the bounded usage-class section", () => {
    const h59 = GOLDENS["H-59"]!;
    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(h59.fixture),
      "pdftohtml-xml/native-bbox",
    );
    primary.items.push(
      { text: "annotation hors section (h1)", bbox: { x0: 700, y0: 862, x1: 1000, y1: 880 } },
      { text: "●", bbox: { x0: 1310, y0: 862, x1: 1320, y1: 880 } },
    );

    const result = parseSaintAmableZoneVariants({
      expectedZone: h59.expectedZone,
      primary,
      verification: verification(h59),
      ...FIXTURE_META,
    });

    expect(result.variants.map((variant) => variant.usages)).toEqual(h59.usages);
  });

  it("rejects a second physical row for a merged norm instead of overwriting it", () => {
    const h59 = GOLDENS["H-59"]!;
    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(h59.fixture),
      "pdftohtml-xml/native-bbox",
    );
    primary.items.push(
      { text: "Avant (m)", bbox: { x0: 863, y0: 1320, x1: 935, y1: 1338 } },
      { text: "99", bbox: { x0: 1308, y0: 1320, x1: 1331, y1: 1338 } },
    );

    expect(() =>
      parseSaintAmableZoneVariants({
        expectedZone: h59.expectedZone,
        primary,
        verification: verification(h59),
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({ code: "norm-conflict" }),
    );
  });

  it("rejects a second physical row for a column norm instead of overwriting it", () => {
    const cen = GOLDENS["CEN-181"]!;
    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(cen.fixture),
      "pdftohtml-xml/native-bbox",
    );
    primary.items.push(
      { text: "Avant (m)", bbox: { x0: 825, y0: 1348, x1: 900, y1: 1366 } },
      { text: "99", bbox: { x0: 1110, y0: 1348, x1: 1130, y1: 1366 } },
    );

    expect(() =>
      parseSaintAmableZoneVariants({
        expectedZone: cen.expectedZone,
        primary,
        verification: verification(cen),
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({ code: "norm-conflict" }),
    );
  });
});

describe("parseSaintAmableZoneVariants — strict evidence gates", () => {
  const h59 = GOLDENS["H-59"]!;
  const primary = nativeTextPageFromPdftohtmlXml(
    fixtureXml(h59.fixture),
    "pdftohtml-xml/native-bbox",
  );

  function parseWith(overrides: {
    expectedZone?: string;
    verification?: NativePageVerification;
  }): ZoneVariantExtraction {
    return parseSaintAmableZoneVariants({
      expectedZone: overrides.expectedZone ?? h59.expectedZone,
      primary,
      verification: overrides.verification ?? verification(h59),
      ...FIXTURE_META,
    });
  }

  it.each(["h-59", "H59", "H-59 *27"])(
    "rejects a non-canonical authoritative expected code: %s",
    (expectedZone) => {
      expect(() => parseWith({ expectedZone })).toThrowError(
        expect.objectContaining<Partial<ZoneVariantExtractionError>>({
          code: "invalid-expected-zone",
        }),
      );
    },
  );

  it("rejects a swapped PDF whose independently observed header does not match the manifest", () => {
    expect(() =>
      parseWith({
        verification: {
          ...verification(h59),
          rawZoneCodes: ["H-60", "H-60", "H-60"],
        },
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "header-mismatch",
      }),
    );
  });

  it.each(["H-59 *27", "A1-105 *27"])(
    "rejects a footnote suffix masquerading as a zone header: %s",
    (pseudoZone) => {
      expect(() =>
        parseWith({
          verification: {
            ...verification(h59),
            rawZoneCodes: ["H-59", pseudoZone, "H-59"],
          },
        }),
      ).toThrowError(
        expect.objectContaining<Partial<ZoneVariantExtractionError>>({
          code: "pseudo-zone-suffix",
        }),
      );
    },
  );

  it("rejects two raw spellings that normalize to the same zone", () => {
    expect(() =>
      parseWith({
        verification: {
          ...verification(h59),
          rawZoneCodes: ["H-59", "H – 59", "H-59"],
        },
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "normalization-collision",
      }),
    );
  });

  it("rejects authorization markers that are not concordant across the two reads", () => {
    expect(() =>
      parseWith({
        verification: {
          ...verification(h59),
          authorizedUsagesByColumn: [["h1", "p2"], ["h1"], ["h4", "p2"]],
        },
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "usage-marker-mismatch",
      }),
    );
  });

  it("requires independent reader method labels", () => {
    expect(() =>
      parseWith({
        verification: {
          ...verification(h59),
          method: primary.method,
        },
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "non-independent-read",
      }),
    );
  });

  it("rejects a pdftohtml document containing more than one page", () => {
    const secondPage = [
      '<page number="999" position="absolute" top="0" left="0" height="3286" width="1995">',
      '<text top="1000" left="863" width="72" height="18" font="1">Avant (m)</text>',
      '<text top="1000" left="1308" width="23" height="18" font="1">99</text>',
      "</page>",
    ].join("\n");
    const xml = fixtureXml(h59.fixture).replace("</pdf2xml>", `${secondPage}\n</pdf2xml>`);

    expect(() => nativeTextPageFromPdftohtmlXml(xml, "pdftohtml-xml/native-bbox")).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "invalid-native-page",
      }),
    );
  });

  it("rejects degenerate or out-of-page native bboxes", () => {
    const xml = fixtureXml(h59.fixture).replace(/width="\d+" height="/, 'width="0" height="');
    expect(() => nativeTextPageFromPdftohtmlXml(xml, "pdftohtml-xml/native-bbox")).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "invalid-native-page",
      }),
    );

    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(h59.fixture),
      "pdftohtml-xml/native-bbox",
    );
    primary.items[0]!.bbox.x1 = primary.items[0]!.bbox.x0;
    expect(() =>
      parseSaintAmableZoneVariants({
        expectedZone: h59.expectedZone,
        primary,
        verification: verification(h59),
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "invalid-native-page",
      }),
    );
  });

  it("rejects overlapping zone headers with non-increasing centers", () => {
    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(h59.fixture),
      "pdftohtml-xml/native-bbox",
    );
    const headers = primary.items.filter((item) => item.text === h59.expectedZone);
    headers[1]!.bbox = { ...headers[0]!.bbox };

    expect(() =>
      parseSaintAmableZoneVariants({
        expectedZone: h59.expectedZone,
        primary,
        verification: verification(h59),
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "invalid-native-page",
      }),
    );
  });

  it("rejects derived variant columns extending beyond the native page", () => {
    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(h59.fixture),
      "pdftohtml-xml/native-bbox",
    );
    const headers = primary.items.filter((item) => item.text === h59.expectedZone);
    headers.forEach((header, index) => {
      header.bbox = { ...header.bbox, x0: index * 1.1, x1: index * 1.1 + 1 };
    });

    expect(() =>
      parseSaintAmableZoneVariants({
        expectedZone: h59.expectedZone,
        primary,
        verification: verification(h59),
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "invalid-native-page",
      }),
    );
  });

  it("rejects a note boundary preceding the zone headers", () => {
    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(h59.fixture),
      "pdftohtml-xml/native-bbox",
    );
    primary.items.push({
      text: "*999 : note déplacée",
      bbox: { x0: 10, y0: 300, x1: 150, y1: 318 },
    });

    expect(() =>
      parseSaintAmableZoneVariants({
        expectedZone: h59.expectedZone,
        primary,
        verification: verification(h59),
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "invalid-native-page",
      }),
    );
  });

  it("still reads the first margin row when a section header prefixes its label", () => {
    const primary = nativeTextPageFromPdftohtmlXml(
      fixtureXml(h59.fixture),
      "pdftohtml-xml/native-bbox",
    );
    const avant = primary.items.find((item) => item.text.startsWith("Avant"))!;
    primary.items.push({
      text: "BÂTIMENT",
      bbox: { x0: 10, y0: avant.bbox.y0 + 4, x1: 200, y1: avant.bbox.y1 + 4 },
    });

    const result = parseSaintAmableZoneVariants({
      expectedZone: h59.expectedZone,
      primary,
      verification: verification(h59),
      ...FIXTURE_META,
    });

    const raws = result.variants.map((variant) => variant.norms.marge_avant_min?.raw);
    expect(raws[0]).toBe("7.5");
    expect(raws.slice(1)).toEqual([undefined, undefined]);
  });
});

describe("parseSaintAmableZoneVariantsMultiPage — HCV-191 continuation golden", () => {
  const page1Usages = [
    ["h1", "p2"],
    ["h1", "p2"],
    ["h2", "p2"],
    ["h2", "p2"],
    ["h2", "p2"],
    ["h2", "p2"],
  ];
  const page2Usages = [
    ["h2", "h3", "c2", "c4", "p2"],
    ["h2", "h3", "c2", "c4", "p2"],
    ["h2", "h3", "c2", "c4", "p2"],
    ["h2", "h3", "p2"],
  ];

  function multiVerification(usages: string[][]): NativePageVerification {
    return {
      method: "pdftotext-bbox/independent",
      rawZoneCodes: usages.map(() => "HCV-191"),
      authorizedUsagesByColumn: usages,
      mergedNormKeys: [],
    };
  }

  function parseHcv191(): ZoneVariantExtraction {
    return parseSaintAmableZoneVariantsMultiPage({
      expectedZone: "HCV-191",
      primaryPages: nativeTextPagesFromPdftohtmlXml(
        fixtureXml("hcv-191.xml"),
        "pdftohtml-xml/native-bbox",
      ),
      verifications: [multiVerification(page1Usages), multiVerification(page2Usages)],
      ...FIXTURE_META,
    });
  }

  it("collects 6 + 4 variants across both pages with global column indexes", () => {
    const result = parseHcv191();

    expect(result.zone_code).toBe("HCV-191");
    expect(result.page).toBe(1);
    expect(result.page_count).toBe(2);
    expect(result.variants).toHaveLength(10);
    expect(result.variants.map((variant) => variant.column_index)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(result.variants.map((variant) => variant.page)).toEqual([
      1, 1, 1, 1, 1, 1, 2, 2, 2, 2,
    ]);
    expect(
      result.header_observations.map((observation) => observation.raw_zone_codes.length),
    ).toEqual([10, 10]);
  });

  it("preserves per-page height ranges and usage columns", () => {
    const result = parseHcv191();

    expect(
      result.variants.map((variant) => [
        variant.norms.hauteur_etages?.min,
        variant.norms.hauteur_etages?.max,
      ]),
    ).toEqual([
      [2, 2], [2, 2], [2, 2], [2, 2], [2, 2], [2, 2],
      [2, 3], [2, 3], [2, 3], [2, 3],
    ]);
    expect(result.variants.map((variant) => variant.usages)).toEqual([
      ...page1Usages,
      ...page2Usages,
    ]);
  });

  it("rejects a verification set that does not cover every page", () => {
    expect(() =>
      parseSaintAmableZoneVariantsMultiPage({
        expectedZone: "HCV-191",
        primaryPages: nativeTextPagesFromPdftohtmlXml(
          fixtureXml("hcv-191.xml"),
          "pdftohtml-xml/native-bbox",
        ),
        verifications: [multiVerification(page1Usages)],
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "invalid-native-page",
      }),
    );
  });

  it("rejects mixed reader methods across pages", () => {
    const verifications = [multiVerification(page1Usages), multiVerification(page2Usages)];
    verifications[1] = { ...verifications[1]!, method: "another-reader" };
    expect(() =>
      parseSaintAmableZoneVariantsMultiPage({
        expectedZone: "HCV-191",
        primaryPages: nativeTextPagesFromPdftohtmlXml(
          fixtureXml("hcv-191.xml"),
          "pdftohtml-xml/native-bbox",
        ),
        verifications,
        ...FIXTURE_META,
      }),
    ).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "non-independent-read",
      }),
    );
  });
});
describe("verificationFromPdftotextBbox — independent bbox read", () => {
  function word(x: number, y: number, text: string, width = 20, height = 6): string {
    return `<word xMin="${x}" yMin="${y}" xMax="${x + width}" yMax="${y + height}">${text}</word>`;
  }
  function bboxPage(words: string[]): string {
    return `<doc><page width="612" height="792">${words.join("")}</page></doc>`;
  }
  const METHOD = "pdftotext-bbox/independent";

  it("reads header repetitions and usage markers by column without spreading a lone column value", () => {
    const page = bboxPage([
      word(400, 100, "H-59", 12),
      word(440, 100, "H-59", 12),
      word(480, 100, "H-59", 12),
      word(100, 120, "Hab.", 30),
      word(135, 120, "unifamiliale", 60),
      word(200, 120, "(h1)", 20),
      word(402, 120, "●", 4),
      word(482, 120, "●", 4),
      word(100, 135, "Hab.", 30),
      word(200, 135, "(h2)", 20),
      word(442, 135, "●", 4),
      word(100, 150, "Usages", 35),
      word(140, 150, "spécifiquement", 70),
      word(215, 150, "permis", 30),
      word(100, 170, "Avant", 30),
      word(135, 170, "(m)", 15),
      word(402, 170, "7,5", 12),
      word(100, 185, "Latérale", 40),
      word(145, 185, "(m)", 15),
      word(402, 185, "2", 6),
      word(442, 185, "2", 6),
      word(100, 200, "*27", 18),
      word(122, 200, ":", 4),
    ]);

    const verification = verificationFromPdftotextBbox(page, METHOD);

    expect(verification.rawZoneCodes).toEqual(["H-59", "H-59", "H-59"]);
    expect(verification.authorizedUsagesByColumn).toEqual([["h1"], ["h2"], ["h1"]]);
    // The single Avant value is centered on column 0, not on the span: no merge.
    expect(verification.mergedNormKeys).toEqual([]);
  });

  it("declares a merged row only when the single value is centered on the whole span", () => {
    const page = bboxPage([
      word(400, 100, "H-59", 12),
      word(440, 100, "H-59", 12),
      word(100, 120, "(h1)", 20),
      word(402, 120, "●", 4),
      word(442, 120, "●", 4),
      word(100, 135, "Usages", 35),
      word(140, 135, "spécifiquement", 70),
      word(215, 135, "permis", 30),
      word(100, 170, "Avant", 30),
      word(135, 170, "(m)", 15),
      // Header centers 406/446, span midpoint 426: value centered on the span.
      word(420, 170, "7,5", 12),
      word(100, 200, "*27", 18),
      word(122, 200, ":", 4),
    ]);

    const verification = verificationFromPdftotextBbox(page, METHOD);

    expect(verification.mergedNormKeys).toEqual(["marge_avant_min"]);
  });

  it("does not declare a merged cell when a footnote sits in another column (H-67)", () => {
    const page = bboxPage([
      word(400, 100, "H-67", 12),
      word(440, 100, "H-67", 12),
      word(100, 120, "(h1)", 20),
      word(402, 120, "●", 4),
      word(442, 120, "●", 4),
      word(100, 135, "Usages", 35),
      word(140, 135, "spécifiquement", 70),
      word(215, 135, "permis", 30),
      word(100, 170, "Latérale", 40),
      word(145, 170, "(m)", 15),
      word(402, 170, "1,5", 12),
      word(442, 170, "*10", 14),
      word(100, 200, "*10", 18),
      word(122, 200, ":", 4),
    ]);

    const verification = verificationFromPdftotextBbox(page, METHOD);

    expect(verification.mergedNormKeys).toEqual([]);
  });

  it("restores the unheaded column from the regular pitch instead of widening its neighbour (C-26 i2)", () => {
    const page = bboxPage([
      word(400, 100, "C-26", 12),
      word(440, 100, "C-26", 12),
      word(480, 100, "C-26", 12),
      word(520, 100, "C-26", 12),
      word(560, 100, "C-26", 12),
      word(640, 100, "C-26", 12),
      word(100, 120, "(i2)", 20),
      word(604, 120, "●", 4),
      word(603, 135, "(i1)", 20),
      word(100, 150, "Usages", 35),
      word(140, 150, "spécifiquement", 70),
      word(215, 150, "permis", 30),
    ]);

    const verification = verificationFromPdftotextBbox(page, METHOD);

    // 6 printed headers, one double-pitch gap: 7 columns, i2 on the restored one.
    expect(verification.rawZoneCodes).toHaveLength(6);
    expect(verification.authorizedUsagesByColumn).toEqual([[], [], [], [], [], ["i2"], []]);
  });

  it("fails closed when header spacing is irregular without matching a missing column", () => {
    const page = bboxPage([
      word(400, 100, "C-26", 12),
      word(440, 100, "C-26", 12),
      word(504, 100, "C-26", 12),
      word(544, 100, "C-26", 12),
      word(100, 120, "(h1)", 20),
      word(100, 150, "Usages", 35),
      word(140, 150, "spécifiquement", 70),
      word(215, 150, "permis", 30),
    ]);
    expect(() => verificationFromPdftotextBbox(page, METHOD)).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "irregular-header-spacing",
      }),
    );
  });

  it("rejects a page without a zone header", () => {
    expect(() => verificationFromPdftotextBbox(bboxPage([word(100, 100, "rien")]), METHOD)).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({ code: "header-missing" }),
    );
  });

  it("rejects a page without a usage-section boundary", () => {
    const page = bboxPage([
      word(400, 100, "H-59", 12),
      word(100, 120, "(h1)", 20),
    ]);
    expect(() => verificationFromPdftotextBbox(page, METHOD)).toThrowError(
      expect.objectContaining<Partial<ZoneVariantExtractionError>>({
        code: "usage-section-missing",
      }),
    );
  });
});

describe("real municipal pages — no invented merged norms, no fused variants (F1/F2)", () => {
  const METHOD = "pdftotext-bbox/independent";

  function realBboxVerification(fixture: string): NativePageVerification {
    return verificationFromPdftotextBbox(fixtureXml(fixture), METHOD);
  }

  it.each([
    ["h-67-bbox.xml", "H-67"],
    ["p-14-bbox.xml", "P-14"],
    ["a1-108-bbox.xml", "A1-108"],
    ["h-59-bbox.xml", "H-59"],
  ])("declares no merged norm on the real %s page", (fixture, zone) => {
    const verification = realBboxVerification(fixture);
    expect(verification.rawZoneCodes.every((code) => code === zone)).toBe(true);
    expect(verification.mergedNormKeys).toEqual([]);
  });

  it("keeps H-67's latérale totale in column 0 only (c6 cell is empty)", () => {
    const result = parseSaintAmableZoneVariantsMultiPage({
      expectedZone: "H-67",
      primaryPages: [
        nativeTextPageFromPdftohtmlXml(fixtureXml("h-67.xml"), "pdftohtml-xml/native-bbox"),
      ],
      verifications: [realBboxVerification("h-67-bbox.xml")],
      ...FIXTURE_META,
    });
    expect(result.variants[0]!.norms.marge_laterale_totale_min?.raw).toBe("3,5");
    expect(result.variants[1]!.norms.marge_laterale_totale_min).toBeUndefined();
  });

  it("crosses the two real reads on H-59: norms live in column 0 only", () => {
    const result = parseSaintAmableZoneVariants({
      expectedZone: "H-59",
      primary: nativeTextPageFromPdftohtmlXml(fixtureXml("h-59.xml"), "pdftohtml-xml/native-bbox"),
      verification: realBboxVerification("h-59-bbox.xml"),
      ...FIXTURE_META,
    });

    expect(result.variants).toHaveLength(3);
    expect(result.variants[0]!.norms.hauteur_etages).toMatchObject({ min: 1, max: 2 });
    expect(result.variants[0]!.norms.cos_max).toMatchObject({ value: 0.5 });
    for (const variant of result.variants.slice(1)) {
      expect(variant.norms.hauteur_etages).toBeUndefined();
      expect(variant.norms.cos_max).toBeUndefined();
      expect(variant.norms.marge_avant_min).toBeUndefined();
    }
    expect(result.variants.map((variant) => variant.usages)).toEqual(GOLDENS["H-59"]!.usages);
  });

  it("restores C-26 as 8 variants: i2 alone in column 5, no concatenated values", () => {
    const bboxVerification = realBboxVerification("c-26-bbox.xml");
    expect(bboxVerification.rawZoneCodes).toHaveLength(7);
    expect(bboxVerification.authorizedUsagesByColumn).toHaveLength(8);
    expect(bboxVerification.authorizedUsagesByColumn[5]).toContain("i2");
    expect(bboxVerification.authorizedUsagesByColumn[5]).not.toContain("h1");

    const result = parseSaintAmableZoneVariants({
      expectedZone: "C-26",
      primary: nativeTextPageFromPdftohtmlXml(fixtureXml("c-26.xml"), "pdftohtml-xml/native-bbox"),
      verification: bboxVerification,
      ...FIXTURE_META,
    });

    expect(result.variants).toHaveLength(8);
    const i2 = result.variants[5]!;
    expect(i2.usages).toEqual(["i2"]);
    expect(i2.norms.marge_avant_min?.raw).toBe("10,5");
    expect(i2.norms.marge_laterale_totale_min?.raw).toBe("7,5");
    expect(i2.norms.cos_max?.raw).toBe("0,5");
    const h1 = result.variants[6]!;
    expect(h1.usages).toEqual(["h1"]);
    expect(h1.norms.marge_avant_min?.raw).toBe("7,5");
    expect(h1.norms.marge_laterale_totale_min?.raw).toBe("3,5");
    expect(h1.norms.cos_max).toBeUndefined();
    for (const variant of result.variants) {
      for (const cell of Object.values(variant.norms)) {
        expect(cell?.raw).not.toMatch(/\d\s+\d/);
      }
    }
  });
});
