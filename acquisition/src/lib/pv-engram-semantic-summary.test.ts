import { describe, expect, it } from "vitest";

import { summarizePvEngramSemantic } from "./pv-engram-semantic-summary.js";

describe("summarizePvEngramSemantic", () => {
  it("deduplicates the classification universe by CAS key before measuring its indexed remainder", () => {
    const summary = summarizePvEngramSemantic([
      {
        path: "classification-a.json",
        value: {
          lines: [
            { classification: "PV_LISIBLE_PROPRIETAIRE_CONFIRME", storage_key: "cas/a" },
            { classification: "PV_LISIBLE_PROPRIETAIRE_CONFIRME", storage_key: "cas/b" },
            { classification: "PDF_SANS_COUCHE_TEXTE", storage_key: "cas/ignored" },
          ],
        },
      },
      {
        path: "classification-b.json",
        value: {
          lines: [
            { classification: "PV_LISIBLE_PROPRIETAIRE_CONFIRME", storage_key: "cas/b" },
            { classification: "PV_LISIBLE_PROPRIETAIRE_CONFIRME", storage_key: "cas/c" },
          ],
        },
      },
    ], [
      {
        path: "engram-a.json",
        value: {
          documents: [
            { storage_key: "cas/a", entity_counts: { Document: 1, Zone: 1 }, engram: { exit_code: 0, nodes: 2, edges: 1 } },
            { storage_key: "cas/b", entity_counts: { Document: 1 }, engram: { exit_code: 0, nodes: 0, edges: 0 } },
          ],
        },
      },
      {
        path: "engram-b.json",
        value: {
          documents: [
            { storage_key: "cas/c", entity_counts: { Document: 1 }, engram: { exit_code: 1, nodes: 0, edges: 0 } },
          ],
        },
      },
    ]);

    expect(summary).toMatchObject({
      eligible_records: 4,
      unique_captured_pvs: 3,
      duplicate_eligible_records: 1,
      processed_pvs: 3,
      indexed_pvs: 1,
      unindexed_pvs: 2,
      engram_failures: 1,
      zero_node_pvs: 1,
      graph: { nodes: 2, edges: 1 },
      entity_counts: { Document: 1, Zone: 1 },
    });
  });

  it("rejects a Engram document outside the classified universe", () => {
    expect(() => summarizePvEngramSemantic([
      { path: "classification.json", value: { lines: [] } },
    ], [
      {
        path: "engram.json",
        value: {
          documents: [
            { storage_key: "cas/unclassified", entity_counts: {}, engram: { exit_code: 0, nodes: 0, edges: 0 } },
          ],
        },
      },
    ])).toThrow("absent de l'univers de classification");
  });

  it("replaces an explicitly superseded zero-node document without double-counting it", () => {
    const summary = summarizePvEngramSemantic([
      { path: "classification.json", value: { lines: [
        { classification: "PV_LISIBLE_PROPRIETAIRE_CONFIRME", storage_key: "cas/a" },
      ] } },
    ], [
      { path: "engram-original.json", value: { documents: [
        { storage_key: "cas/a", entity_counts: {}, engram: { exit_code: 0, nodes: 0, edges: 0 } },
      ] } },
      { path: "engram-reindex.json", value: {
        supersedes_storage_keys: ["cas/a"],
        documents: [
          { storage_key: "cas/a", entity_counts: { Document: 1 }, engram: { exit_code: 0, nodes: 1, edges: 0 } },
        ],
      } },
    ]);

    expect(summary).toMatchObject({
      processed_pvs: 1,
      indexed_pvs: 1,
      unindexed_pvs: 0,
      zero_node_pvs: 0,
      graph: { nodes: 1, edges: 0 },
      entity_counts: { Document: 1 },
    });
  });

  it("excludes a document refused by the owner guard even when Engram emitted nodes", () => {
    const summary = summarizePvEngramSemantic([
      { path: "classification.json", value: { lines: [
        { classification: "PV_LISIBLE_PROPRIETAIRE_CONFIRME", storage_key: "cas/foreign-owner" },
      ] } },
    ], [
      { path: "engram.json", value: { documents: [
        {
          storage_key: "cas/foreign-owner",
          outcome: "CONTAMINATION_OWNER_MISMATCH",
          entity_counts: { Document: 1, Regulation: 1 },
          engram: { exit_code: 0, nodes: 2, edges: 1 },
        },
      ] } },
    ]);

    expect(summary).toMatchObject({
      processed_pvs: 1,
      indexed_pvs: 0,
      unindexed_pvs: 1,
      zero_node_pvs: 0,
      graph: { nodes: 0, edges: 0 },
      entity_counts: {},
    });
  });
});
