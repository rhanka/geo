"use strict";

// Entrypoint for the hardened geo-api image (ghcr.io/rhanka/base/node: no shell,
// no coreutils — this file replaces deploy/docker-entrypoint.sh for that image).
//
// Bridges the fixed data path that packages/geo/dist/api/server.js expects
// (/app/data/normalized, resolved relative to the compiled server module) to the
// configurable $GEO_DATA_DIR (default /data/normalized — the mounted PVC), then
// runs the container command. The documented server CMD works unchanged while
// the data location stays env-driven, without modifying source.
//
// For non-server commands (e.g. `node packages/geo/dist/cli/cli.js fetch …
// --out /data/normalized`) the symlink is harmless; those commands target
// $GEO_DATA_DIR explicitly.

const { spawn } = require("node:child_process");
const fs = require("node:fs");

const EXPECTED_DIR = "/app/data/normalized";
const dataDir = process.env.GEO_DATA_DIR || "/data/normalized";

function bridgeDataDir() {
  if (dataDir === EXPECTED_DIR) return;
  try {
    fs.mkdirSync("/app/data", { recursive: true });
    // Replace any stale link/dir, then point the expected path at the real data.
    fs.rmSync(EXPECTED_DIR, { recursive: true, force: true });
    fs.symlinkSync(dataDir, EXPECTED_DIR);
  } catch (error) {
    // A read-only root filesystem (or an unwritable /app) must not fail the
    // container: the bridge is a convenience, not a data dependency.
    console.error(`[entrypoint] data bridge skipped: ${error.message}`);
  }
}

function fail(message) {
  console.error(`[entrypoint] ${message}`);
  process.exit(2);
}

function main() {
  bridgeDataDir();

  const argv = process.argv.slice(2);
  if (argv.length === 0) fail("no command to run (pass one, e.g. packages/geo/dist/api/server.js)");
  // A legacy `node <script>` override (the former CMD form) means this interpreter.
  if (argv[0] === "node") argv[0] = process.execPath;

  // An absolute first argument is the command itself; a relative one is a script
  // for this interpreter (the image CMD), so it is run through node.
  const child = argv[0].startsWith("/")
    ? spawn(argv[0], argv.slice(1), { stdio: "inherit" })
    : spawn(process.execPath, argv, { stdio: "inherit" });

  child.on("error", (error) => {
    console.error(`[entrypoint] cannot run ${argv.join(" ")}: ${error.message}`);
    process.exit(127);
  });

  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) {
    process.on(signal, () => {
      try {
        child.kill(signal);
      } catch {
        // The child is already gone; its exit code drives ours.
      }
    });
  }

  child.on("exit", (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    else process.exit(code === null ? 1 : code);
  });
}

main();
