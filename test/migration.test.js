"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");

const { scanClaudeSetup } = require("../src/scan");
const { createPlan } = require("../src/plan");
const { applyPlan, writePreview } = require("../src/writer");
const { runDoctor } = require("../src/doctor");

test("plans project instructions, skills, MCP, and safe command hooks", () => {
  const fixture = makeFixture();

  write(path.join(fixture.project, "CLAUDE.md"), "# Project Rules\n\nRun tests.\n");
  write(path.join(fixture.project, ".claude", "skills", "deploy", "SKILL.md"), [
    "---",
    "name: deploy",
    "description: Deploy the app",
    "disable-model-invocation: true",
    "---",
    "",
    "Deploy carefully."
  ].join("\n"));
  write(path.join(fixture.project, ".mcp.json"), JSON.stringify({
    mcpServers: {
      docs: {
        command: "npx",
        args: ["-y", "@upstash/context7-mcp"],
        env: { DOCS_MODE: "1" }
      },
      events: {
        type: "ws",
        url: "wss://example.test/mcp"
      }
    }
  }, null, 2));
  write(path.join(fixture.project, ".claude", "settings.json"), JSON.stringify({
    hooks: {
      PreToolUse: [
        {
          matcher: "Bash",
          hooks: [
            { type: "command", command: "node scripts/check.js", timeout: 30 },
            { type: "command", command: "node scripts/filtered.js", if: "Bash(git *)" }
          ]
        }
      ],
      SessionEnd: [
        {
          hooks: [
            { type: "command", command: "node scripts/end.js" }
          ]
        }
      ]
    }
  }, null, 2));

  const inventory = scanClaudeSetup({ cwd: fixture.project, claudeHome: fixture.claudeHome, codexHome: fixture.codexHome });
  const plan = createPlan(inventory, { projectOnly: true });

  assert.equal(inventory.instructions.length, 1);
  assert.equal(inventory.skills.length, 1);
  assert.equal(inventory.mcpServers.length, 2);

  assert.ok(plan.files.some((file) => file.target === path.join(fixture.project, "AGENTS.md")));
  assert.ok(plan.files.some((file) => file.target === path.join(fixture.project, ".codex", "config.toml")));
  assert.ok(plan.files.some((file) => file.target === path.join(fixture.project, ".codex", "hooks.json")));
  assert.ok(plan.files.some((file) => file.target.endsWith(path.join(".agents", "skills", "deploy", "agents", "openai.yaml"))));
  assert.ok(plan.copies.some((copy) => copy.target === path.join(fixture.project, ".agents", "skills", "deploy")));

  const mcp = plan.files.find((file) => file.kind === "mcp").content;
  assert.match(mcp, /\[mcp_servers\.docs\]/);
  assert.match(mcp, /command = "npx"/);
  assert.match(mcp, /args = \["-y", "@upstash\/context7-mcp"\]/);
  assert.ok(plan.skipped.some((item) => item.type === "mcp" && item.name === "events"));
  assert.ok(plan.skipped.some((item) => item.type === "hook-handler" && /if/.test(item.reason)));
  assert.ok(plan.skipped.some((item) => item.type === "hook" && item.name === "SessionEnd"));

  const doctor = runDoctor(plan);
  assert.equal(doctor.ok, true);
});

test("apply writes files and backs up existing AGENTS.md", () => {
  const fixture = makeFixture();
  write(path.join(fixture.project, "CLAUDE.md"), "Use npm test.\n");
  write(path.join(fixture.project, "AGENTS.md"), "# Existing\n\nKeep this.\n");

  const inventory = scanClaudeSetup({ cwd: fixture.project, claudeHome: fixture.claudeHome, codexHome: fixture.codexHome });
  const plan = createPlan(inventory, { projectOnly: true });
  const result = applyPlan(plan);

  assert.ok(result.written.includes(path.join(fixture.project, "AGENTS.md")));
  assert.equal(result.backups.length, 1);
  const agents = fs.readFileSync(path.join(fixture.project, "AGENTS.md"), "utf8");
  assert.match(agents, /# Existing/);
  assert.match(agents, /Use npm test/);
  assert.ok(fs.existsSync(result.backups[0].backup));
});

test("preview mirrors target paths under output directory", () => {
  const fixture = makeFixture();
  write(path.join(fixture.project, "CLAUDE.md"), "Use pnpm.\n");

  const inventory = scanClaudeSetup({ cwd: fixture.project, claudeHome: fixture.claudeHome, codexHome: fixture.codexHome });
  const plan = createPlan(inventory, { projectOnly: true });
  const outDir = path.join(fixture.tmp, "preview");
  writePreview(plan, outDir);

  const previewAgents = path.join(outDir, path.resolve(fixture.project, "AGENTS.md").replace(/^\/+/, ""));
  assert.ok(fs.existsSync(previewAgents));
  assert.ok(fs.existsSync(path.join(outDir, "MIGRATION_REPORT.md")));
});

function makeFixture() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cctocodex-"));
  const project = path.join(tmp, "project");
  const claudeHome = path.join(tmp, ".claude");
  const codexHome = path.join(tmp, ".codex");
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(claudeHome, { recursive: true });
  fs.mkdirSync(codexHome, { recursive: true });
  return { tmp, project, claudeHome, codexHome };
}

function write(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}
