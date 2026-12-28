import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);

test("built package resolves declarations for both Node module formats", () => {
  const dir = mkdtempSync(path.join(root, ".package-exports-"));
  try {
    const source =
      'import { useDismiss, useDismissAll, type UseDismissOptions } from "react-dismiss";\n' +
      'const options: UseDismissOptions = {};\nvoid [useDismiss, useDismissAll, options];\n';
    const consumers = ["consumer.cts", "consumer.mts"].map((name) => {
      const file = path.join(dir, name);
      writeFileSync(file, source);
      return file;
    });
    // Node16 detects incorrect CJS declaration selection even on newer Node.
    for (const module of ["node16", "nodenext"]) {
      execFileSync(process.execPath, [
        require.resolve("typescript/bin/tsc"),
        "--noEmit", "--strict", "--skipLibCheck", "--module", module,
        ...consumers,
      ], { cwd: root, stdio: "pipe" });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("built package exports hooks under import and require", async () => {
  const esm = await import("react-dismiss");
  const cjs = require("react-dismiss");
  for (const entry of [esm, cjs]) {
    assert.equal(typeof entry.useDismiss, "function");
    assert.equal(typeof entry.useDismissAll, "function");
  }
});
