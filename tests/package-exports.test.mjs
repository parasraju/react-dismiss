import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
let dir;

before(() => {
  // Outside the checkout: a missing tarball file cannot be satisfied by a
  // package self-reference, workspace symlink, or the checked-out dist/.
  dir = mkdtempSync(path.join(tmpdir(), "react-dismiss-consumer-"));
  const npm = process.env.npm_execpath;
  assert.ok(npm, "Run with npm run test:exports so the selected npm CLI is used");
  const packed = execFileSync(
    process.execPath,
    [npm, "pack", "--ignore-scripts", "--json", "--pack-destination", dir],
    { cwd: root, encoding: "utf8" },
  );
  const [{ filename }] = JSON.parse(packed);
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ private: true }));
  execFileSync(
    process.execPath,
    [
      npm,
      "install",
      "--offline",
      "--ignore-scripts",
      "--legacy-peer-deps",
      "--no-package-lock",
      "--no-audit",
      "--no-fund",
      path.join(dir, filename),
    ],
    { cwd: dir, stdio: "inherit" },
  );
  // The artifact has no runtime dependencies, only a React peer. Supply the
  // lockfile-installed peer and type declarations without any registry fetch.
  mkdirSync(path.join(dir, "node_modules", "@types"), { recursive: true });
  for (const name of ["react", "@types/react"]) {
    symlinkSync(
      path.join(root, "node_modules", name),
      path.join(dir, "node_modules", name),
      "junction",
    );
  }
});

after(() => {
  if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

test("all advertised entry points exist inside the installed package", () => {
  const installed = path.join(dir, "node_modules", "react-dismiss");
  const manifest = JSON.parse(readFileSync(path.join(installed, "package.json"), "utf8"));
  for (const branch of ["import", "require"]) {
    for (const kind of ["types", "default"]) {
      const target = manifest.exports["."][branch][kind];
      assert.match(target, /^\.\//);
      const file = path.resolve(installed, target);
      assert.ok(file.startsWith(installed + path.sep), "entry point escaped the package");
      assert.ok(statSync(file).isFile(), branch + "." + kind + ": " + target);
    }
  }
});

test("installed tarball exposes typed hooks to both commonjs and esm consumers", () => {
  const source = [
    'import { useDismiss, useDismissAll, type UseDismissOptions } from "react-dismiss";',
    'import type { RefObject } from "react";',
    "declare const panel: RefObject<HTMLDivElement>;",
    'const options: UseDismissOptions = { event: "click", portal: panel };',
    "useDismiss(panel, () => {}, options);",
    "const dismissAll: () => void = useDismissAll();",
    "// @ts-expect-error unknown dismissal events must not become valid",
    'useDismiss(panel, dismissAll, { event: "invalid" });',
  ].join("\n");
  const consumers = ["consumer.cts", "consumer.mts"];
  for (const name of consumers) writeFileSync(path.join(dir, name), source);
  // Node16 catches assigning an ESM declaration to a CommonJS consumer even
  // when newer NodeNext versions would permit require(esm).
  for (const module of ["node16", "nodenext"]) {
    execFileSync(
      process.execPath,
      [
        require.resolve("typescript/bin/tsc"),
        "--noEmit",
        "--strict",
        "--types",
        "react",
        "--module",
        module,
        ...consumers,
      ],
      { cwd: dir, stdio: "inherit" },
    );
  }
});

test("installed tarball loads both runtime entry points without a DOM", () => {
  const assertions = [
    'assert.equal(typeof hooks.useDismiss, "function");',
    'assert.equal(typeof hooks.useDismissAll, "function");',
  ].join("\n");
  for (const [name, prelude] of [
    [
      "runtime.cjs",
      'const assert = require("node:assert/strict"); const hooks = require("react-dismiss");',
    ],
    [
      "runtime.mjs",
      'import assert from "node:assert/strict"; import * as hooks from "react-dismiss";',
    ],
  ]) {
    writeFileSync(path.join(dir, name), prelude + "\n" + assertions);
    execFileSync(process.execPath, [name], { cwd: dir, stdio: "inherit" });
  }
});
