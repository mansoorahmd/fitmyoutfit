#!/usr/bin/env node
// `npm run add-garment -- <handle> [--export <file>] [--fresh] [--pictures] [--no-seed]`: puts a
// garment made in Style3D into the designer and the store, from its folder garments/<handle>/
// (the Style3D export and the sheet garment.json; docs/contracts/garment-pipeline.md).
//
//   1. the editor: `npm run add:garment -- <handle> [--export <file>] [--fresh] [--pictures]` in
//      packages/editor (the 3D model, the templates, the pictures and the registry)
//   2. the store: `npm run seed` in backend/ (the product, its sizes, prices, chart and pictures),
//      skipped with --no-seed. The seed uses the database in backend/.env.
//
// A step that fails stops the command with a non-zero exit code, and says which step it was.
// Plain Node, no bash. Like setup.mjs it prints only through `out` / `err`, and the seed's output
// goes through the filter that hides the admin password (the seed reads backend/.env, which
// holds it). `runAddGarment` takes its outputs and the command runner as arguments, so
// add-garment.test.mjs runs it with fakes.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "./lib/env-file.mjs";
import { writeStderr, writeStdout } from "./lib/output.mjs";
import { createRedactor } from "./lib/redact.mjs";

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const USAGE = "Usage: npm run add-garment -- <handle> [--export <file>] [--fresh] [--pictures] [--no-seed]";

const HANDLE_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Reads the command line. Returns `{ handle, editorArgs, seed }`: `editorArgs` is what the
 * editor's add:garment gets (every argument but --no-seed, in the order given). Throws an Error
 * with a plain sentence for a wrong one.
 */
export function parseAddGarmentArgs(argv) {
  let handle = null;
  let seed = true;
  const editorArgs = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--no-seed") {
      seed = false;
    } else if (arg === "--fresh" || arg === "--pictures") {
      editorArgs.push(arg);
    } else if (arg === "--export") {
      const file = argv[i + 1];
      if (!file || file.startsWith("--")) throw new Error("--export needs a file: --export <path to the .glb>");
      editorArgs.push(arg, file);
      i++;
    } else if (arg.startsWith("--")) {
      throw new Error(`unknown option ${arg}`);
    } else if (handle !== null) {
      throw new Error(`one garment at a time: "${handle}" and "${arg}" were both given`);
    } else {
      handle = arg;
      editorArgs.push(arg);
    }
  }
  if (handle === null) throw new Error("no garment named");
  if (!HANDLE_RE.test(handle)) {
    throw new Error(`"${handle}" is not a garment handle: lower-case letters, digits and single hyphens ("wide-leg-trousers")`);
  }
  return { handle, editorArgs, seed };
}

/**
 * How to run npm: through the npm that runs this script (`npm_execpath`, a .js file run by this
 * Node, so the arguments reach it as they are, spaces included), else `npm` through the shell.
 */
export function npmInvocation(env = process.env, nodePath = process.execPath) {
  const npmCli = env.npm_execpath;
  if (npmCli && /\.[cm]?js$/i.test(npmCli)) return { program: nodePath, prefix: [npmCli], shell: false };
  return { program: "npm", prefix: [], shell: true };
}

/** Quotes an argument for the shell (only used when npm is not run through Node). */
function shellQuote(arg) {
  if (/^[A-Za-z0-9_\-.:/\\=@]+$/.test(arg)) return arg;
  if (arg.includes('"')) throw new Error(`an argument with a double quote cannot be passed on: ${arg}`);
  return `"${arg}"`;
}

/**
 * Runs `npm <args>` in `cwd`. Its output is piped and handed to `onStdout` / `onStderr`, so the
 * caller decides what is printed. Resolves with the exit code.
 */
export function runNpm(args, { cwd, env = process.env, onStdout, onStderr }) {
  return new Promise((resolve, reject) => {
    const npm = npmInvocation(env);
    const all = [...npm.prefix, ...args];
    const child = npm.shell
      ? spawn([npm.program, ...all.map(shellQuote)].join(" "), { cwd, env, shell: true, stdio: ["inherit", "pipe", "pipe"] })
      : spawn(npm.program, all, { cwd, env, stdio: ["inherit", "pipe", "pipe"] });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => onStdout(chunk));
    child.stderr.on("data", (chunk) => onStderr(chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

class AddGarmentFailed extends Error {}

/**
 * The whole command. Returns the exit code (0 or 1) instead of exiting.
 * - `argv`: the arguments after `--`.
 * - `out` / `err`: where text goes (default: the process's stdout and stderr).
 * - `runCommand(args, { cwd, env, onStdout, onStderr })`: runs npm, resolves with its exit code.
 */
export async function runAddGarment({
  argv = process.argv.slice(2),
  root = defaultRoot,
  env = process.env,
  out = writeStdout,
  err = writeStderr,
  runCommand = runNpm,
} = {}) {
  const log = (message) => out(`[add-garment] ${message}\n`);
  const fail = (message) => {
    throw new AddGarmentFailed(message);
  };

  try {
    let args;
    try {
      args = parseAddGarmentArgs(argv);
    } catch (error) {
      fail(`${error.message}\n${USAGE}`);
    }
    const editorDir = path.join(root, "packages", "editor");
    const backendDir = path.join(root, "backend");
    const sheet = path.join(root, "garments", args.handle, "garment.json");
    if (!existsSync(sheet)) {
      fail(`garments/${args.handle}/garment.json is missing: write the garment's sheet first (docs/contracts/garment-pipeline.md)`);
    }
    const steps = args.seed ? 2 : 1;

    // 1. The editor. Its output has no secrets; it is passed on as it is.
    log(`step 1 of ${steps}: the editor (npm run add:garment -- ${args.editorArgs.join(" ")}, in packages/editor)`);
    const editor = await runCommand(["run", "add:garment", "--", ...args.editorArgs], {
      cwd: editorDir,
      env,
      onStdout: out,
      onStderr: err,
    });
    if (editor !== 0) {
      fail(
        `step 1, the editor's add:garment, failed (exit code ${editor})` +
          (args.seed ? "; the store was not seeded." : ".")
      );
    }

    if (!args.seed) {
      log("--no-seed: the store was not seeded. To put the garment in the store later: npm run seed --prefix backend");
      log(`done: ${args.handle} is in the designer. Commit the files it changed.`);
      return 0;
    }

    // 2. The store. The seed's output goes through the filter that hides the admin password.
    log("step 2 of 2: the store (npm run seed, in backend/, with the database in backend/.env)");
    const backendEnvPath = path.join(backendDir, ".env");
    const backendEnv = existsSync(backendEnvPath) ? parseEnv(readFileSync(backendEnvPath, "utf8")) : {};
    const secrets = [backendEnv.MEDUSA_ADMIN_PASSWORD, env.MEDUSA_ADMIN_PASSWORD];
    const stdout = createRedactor(secrets);
    const stderr = createRedactor(secrets);
    const seed = await runCommand(["run", "seed"], {
      cwd: backendDir,
      env,
      onStdout: (chunk) => out(stdout.push(chunk)),
      onStderr: (chunk) => err(stderr.push(chunk)),
    });
    out(stdout.flush());
    err(stderr.flush());
    if (seed !== 0) {
      fail(
        `step 2, the backend seed, failed (exit code ${seed}). The editor's files for ${args.handle} were made; ` +
          "see the seed's messages above, then run npm run seed --prefix backend (or this command again)."
      );
    }

    log(`done: ${args.handle} is in the designer and the store. Commit the files it changed.`);
    return 0;
  } catch (error) {
    const message = error instanceof AddGarmentFailed ? error.message : (error?.stack ?? String(error));
    err(`[add-garment] ERROR: ${message}\n`);
    return 1;
  }
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
const thisPath = fileURLToPath(import.meta.url);
const isMain =
  process.platform === "win32"
    ? invokedPath.toLowerCase() === thisPath.toLowerCase()
    : invokedPath === thisPath;
if (isMain) {
  process.exitCode = await runAddGarment();
}
