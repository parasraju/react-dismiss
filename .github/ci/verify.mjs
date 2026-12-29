// Local and CI entry point. No publish, git writes, or network calls after ci.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../../", import.meta.url));
// GitHub's setup-node ships npm next to node.exe on Windows. Invoke npm's JS
// entry point there rather than relying on shell quoting or spawning npm.cmd.
const win = process.platform === "win32";
const command = win ? process.execPath : "npm";
const prefix = win
  ? [
      path.join(
        path.dirname(process.execPath),
        "node_modules",
        "npm",
        "bin",
        "npm-cli.js",
      ),
    ]
  : [];
for (const args of [
  ["ci", "--no-fund", "--no-audit"],
  ["run", "check"],
  ["run", "build"],
  ["run", "test:exports"],
]) {
  execFileSync(command, [...prefix, ...args], { cwd, stdio: "inherit" });
}
