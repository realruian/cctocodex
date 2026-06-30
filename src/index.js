"use strict";

const path = require("node:path");
const { scanClaudeSetup } = require("./scan");
const { createPlan } = require("./plan");
const { applyPlan, writePreview } = require("./writer");
const { formatInventory, formatPlan, formatDoctor } = require("./report");
const { runDoctor } = require("./doctor");
const { expandHome } = require("./paths");

async function main(argv) {
  const { command, options } = parseArgs(argv);

  if (!command || options.help) {
    printHelp();
    return;
  }

  if (command === "scan") {
    const inventory = scanClaudeSetup(options);
    printResult(inventory, formatInventory(inventory), options);
    return;
  }

  if (command === "plan") {
    const inventory = scanClaudeSetup(options);
    const plan = createPlan(inventory, options);
    if (options.out) {
      const outDir = path.resolve(options.cwd || process.cwd(), expandHome(options.out));
      writePreview(plan, outDir);
      plan.previewDir = outDir;
    }
    printResult(plan, formatPlan(plan), options);
    return;
  }

  if (command === "apply") {
    if (!options.yes) {
      throw new Error("Refusing to write without --yes. Run `cctocodex plan` first, then `cctocodex apply --yes`.");
    }
    const inventory = scanClaudeSetup(options);
    const plan = createPlan(inventory, options);
    const result = applyPlan(plan, options);
    printResult(result, formatPlan({ ...plan, applyResult: result }), options);
    return;
  }

  if (command === "doctor") {
    const inventory = scanClaudeSetup(options);
    const plan = createPlan(inventory, options);
    const result = runDoctor(plan);
    printResult(result, formatDoctor(result), options);
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

function parseArgs(argv) {
  const args = [...argv];
  let command = args.shift();
  const options = {};

  if (command === "--help" || command === "-h") {
    options.help = true;
    command = null;
  }

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--yes" || arg === "-y") {
      options.yes = true;
    } else if (arg === "--project-only") {
      options.projectOnly = true;
    } else if (arg === "--user-only") {
      options.userOnly = true;
    } else if (arg === "--cwd") {
      options.cwd = requireValue(args, ++index, arg);
    } else if (arg.startsWith("--cwd=")) {
      options.cwd = arg.slice("--cwd=".length);
    } else if (arg === "--claude-home") {
      options.claudeHome = requireValue(args, ++index, arg);
    } else if (arg.startsWith("--claude-home=")) {
      options.claudeHome = arg.slice("--claude-home=".length);
    } else if (arg === "--codex-home") {
      options.codexHome = requireValue(args, ++index, arg);
    } else if (arg.startsWith("--codex-home=")) {
      options.codexHome = arg.slice("--codex-home=".length);
    } else if (arg === "--out") {
      options.out = requireValue(args, ++index, arg);
    } else if (arg.startsWith("--out=")) {
      options.out = arg.slice("--out=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (options.projectOnly && options.userOnly) {
    throw new Error("Use only one of --project-only or --user-only.");
  }

  return { command, options };
}

function requireValue(args, index, flag) {
  if (index >= args.length || args[index].startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return args[index];
}

function printResult(raw, text, options) {
  if (options.json) {
    console.log(JSON.stringify(raw, null, 2));
  } else {
    console.log(text);
  }
}

function printHelp() {
  console.log(`cctocodex

Usage:
  cctocodex scan [--json] [--cwd DIR] [--claude-home DIR] [--codex-home DIR]
  cctocodex plan [--out DIR] [--json] [--project-only|--user-only]
  cctocodex apply --yes [--project-only|--user-only]
  cctocodex doctor [--json]

Commands:
  scan     Inventory Claude Code files without writing anything.
  plan     Build a Codex migration plan. Use --out to write a preview directory.
  apply    Write migrated files after creating timestamped backups.
  doctor   Validate the generated plan and report compatibility issues.

Safety:
  apply requires --yes. Secrets are not printed in reports. Static auth headers
  in MCP configs are not migrated automatically.`);
}

module.exports = { main, parseArgs };
