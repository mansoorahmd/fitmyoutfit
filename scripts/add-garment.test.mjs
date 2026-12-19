// `npm run add-garment`: the arguments, the two steps in order, a failed step stopping the command
// with a non-zero exit that names the step, --no-seed, and the admin password hidden in the seed's
// output. runAddGarment runs with a fake npm in a throwaway checkout; one test runs the real file as
// a child process with a wrong command line (it stops before running npm).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { npmInvocation, parseAddGarmentArgs, runAddGarment, USAGE } from "./add-garment.mjs";
import { REDACTED } from "./lib/redact.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const PASSWORD = "Known-Test-Pass-4711";

/** A checkout with a garment sheet and a backend/.env holding the admin password. */
function makeCheckout({ sheet = true } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), "fmo-add-garment-test-"));
  mkdirSync(path.join(root, "packages", "editor"), { recursive: true });
  mkdirSync(path.join(root, "backend"));
  mkdirSync(path.join(root, "garments", "team-shorts"), { recursive: true });
  if (sheet) writeFileSync(path.join(root, "garments", "team-shorts", "garment.json"), "{}\n");
  writeFileSync(path.join(root, "backend", ".env"), `MEDUSA_ADMIN_PASSWORD=${PASSWORD}\n`);
  return root;
}

/** Runs the command with a fake npm that answers each call with the next exit code. */
async function run(argv, { codes = [0, 0], seedOutput = "", root = makeCheckout() } = {}) {
  const calls = [];
  let stdout = "";
  let stderr = "";
  try {
    const code = await runAddGarment({
      argv,
      root,
      env: {},
      out: (text) => (stdout += text),
      err: (text) => (stderr += text),
      runCommand: async (args, { cwd, onStdout, onStderr }) => {
        calls.push({ args, cwd: path.relative(root, cwd).split(path.sep).join("/") });
        if (args[1] === "seed" && seedOutput) {
          // Split the password across two chunks: it must still be hidden.
          const half = Math.floor(seedOutput.length / 2);
          onStdout(seedOutput.slice(0, half));
          onStdout(seedOutput.slice(half));
          onStderr(seedOutput);
        }
        return codes[calls.length - 1] ?? 0;
      },
    });
    return { code, calls, stdout, stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("parseAddGarmentArgs passes every editor argument on, in order, and takes --no-seed out", () => {
  assert.deepEqual(parseAddGarmentArgs(["wide-leg-trousers"]), {
    handle: "wide-leg-trousers",
    editorArgs: ["wide-leg-trousers"],
    seed: true,
  });
  assert.deepEqual(
    parseAddGarmentArgs(["--fresh", "team-shorts", "--export", "C:\\exports\\my shorts.glb", "--pictures", "--no-seed"]),
    {
      handle: "team-shorts",
      editorArgs: ["--fresh", "team-shorts", "--export", "C:\\exports\\my shorts.glb", "--pictures"],
      seed: false,
    },
  );
});

test("parseAddGarmentArgs refuses a missing or wrong handle, two handles, an unknown option and --export without a file", () => {
  assert.throws(() => parseAddGarmentArgs([]), /no garment named/);
  assert.throws(() => parseAddGarmentArgs(["--fresh"]), /no garment named/);
  assert.throws(() => parseAddGarmentArgs(["Team Shorts"]), /is not a garment handle/);
  assert.throws(() => parseAddGarmentArgs(["a", "b"]), /one garment at a time: "a" and "b"/);
  assert.throws(() => parseAddGarmentArgs(["a", "--seed"]), /unknown option --seed/);
  assert.throws(() => parseAddGarmentArgs(["a", "--export"]), /--export needs a file/);
  assert.throws(() => parseAddGarmentArgs(["a", "--export", "--fresh"]), /--export needs a file/);
});

test("runs the editor's add:garment with the same arguments, then the backend's seed, and exits 0", async () => {
  const result = await run(["team-shorts", "--export", "C:\\exports\\shorts.glb", "--fresh"]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(result.calls, [
    { args: ["run", "add:garment", "--", "team-shorts", "--export", "C:\\exports\\shorts.glb", "--fresh"], cwd: "packages/editor" },
    { args: ["run", "seed"], cwd: "backend" },
  ]);
  assert.match(result.stdout, /step 1 of 2: the editor/);
  assert.match(result.stdout, /step 2 of 2: the store/);
  assert.match(result.stdout, /done: team-shorts is in the designer and the store/);
  assert.equal(result.stderr, "");
});

test("--no-seed runs only the editor's step", async () => {
  const result = await run(["team-shorts", "--no-seed"]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(result.calls.map((c) => c.args[1]), ["add:garment"]);
  assert.match(result.stdout, /step 1 of 1: the editor/);
  assert.match(result.stdout, /--no-seed: the store was not seeded/);
});

test("a failed editor step stops the command with exit 1, names the step, and does not seed", async () => {
  const result = await run(["team-shorts"], { codes: [3, 0] });
  assert.equal(result.code, 1);
  assert.deepEqual(result.calls.map((c) => c.args[1]), ["add:garment"]);
  assert.match(result.stderr, /\[add-garment\] ERROR: step 1, the editor's add:garment, failed \(exit code 3\); the store was not seeded\./);
});

test("a failed seed exits 1 and names the step", async () => {
  const result = await run(["team-shorts"], { codes: [0, 1] });
  assert.equal(result.code, 1);
  assert.equal(result.calls.length, 2);
  assert.match(result.stderr, /\[add-garment\] ERROR: step 2, the backend seed, failed \(exit code 1\)/);
  assert.doesNotMatch(result.stdout, /done:/);
});

test("hides the admin password from backend/.env in the seed's output, even split across chunks", async () => {
  const result = await run(["team-shorts"], { seedOutput: `login with ${PASSWORD} please\n` });
  assert.equal(result.code, 0, result.stderr);
  assert.ok(!result.stdout.includes(PASSWORD), result.stdout);
  assert.ok(!result.stderr.includes(PASSWORD), result.stderr);
  assert.ok(result.stdout.includes(`login with ${REDACTED} please`), result.stdout);
  assert.ok(result.stderr.includes(`login with ${REDACTED} please`), result.stderr);
});

test("refuses a garment without a sheet before running anything, and a wrong command line with the usage", async () => {
  const noSheet = await run(["team-shorts"], { root: makeCheckout({ sheet: false }) });
  assert.equal(noSheet.code, 1);
  assert.deepEqual(noSheet.calls, []);
  assert.match(noSheet.stderr, /garments\/team-shorts\/garment\.json is missing/);

  const wrong = await run(["team-shorts", "--colour"]);
  assert.equal(wrong.code, 1);
  assert.deepEqual(wrong.calls, []);
  assert.ok(wrong.stderr.includes(USAGE), wrong.stderr);
});

test("npm is run through the Node that runs npm when npm_execpath names its script, else through the shell", () => {
  assert.deepEqual(npmInvocation({ npm_execpath: "C:\\npm\\bin\\npm-cli.js" }, "node.exe"), {
    program: "node.exe",
    prefix: ["C:\\npm\\bin\\npm-cli.js"],
    shell: false,
  });
  assert.deepEqual(npmInvocation({}, "node.exe"), { program: "npm", prefix: [], shell: true });
});

test("the real script exits 1 with the usage on a wrong command line, without running npm", () => {
  const result = spawnSync(process.execPath, [path.join(here, "add-garment.mjs")], { encoding: "utf8" });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /\[add-garment\] ERROR: no garment named/);
  assert.ok(result.stderr.includes(USAGE));
  assert.equal(result.stdout, "");
});
