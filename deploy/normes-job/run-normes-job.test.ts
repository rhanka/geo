import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const entrypoint = readFileSync(new URL("./run-normes-job.cjs", import.meta.url), "utf8");

describe("normes captured job entrypoint", () => {
  it("treats a durable bridge refusal as a successful Kubernetes completion", () => {
    expect(entrypoint).toContain("if (bridgeStatus === 2)");
    expect(entrypoint).toContain("captured extraction refused with durable S3 receipt");
  });
});
