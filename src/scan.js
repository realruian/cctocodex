"use strict";

const os = require("node:os");
const path = require("node:path");
const {
  existsDir,
  existsFile,
  findProjectRoot,
  resolveDir,
  safeReadJson,
  safeReadText,
  walkFiles
} = require("./paths");

function scanClaudeSetup(options = {}) {
  const cwd = resolveDir(options.cwd, process.cwd());
  const projectRoot = findProjectRoot(cwd);
  const claudeHome = resolveDir(options.claudeHome, process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"));
  const codexHome = resolveDir(options.codexHome, process.env.CODEX_HOME || path.join(os.homedir(), ".codex"));
  const issues = [];

  const inventory = {
    generatedAt: new Date().toISOString(),
    cwd,
    projectRoot,
    claudeHome,
    codexHome,
    instructions: [],
    rules: [],
    skills: [],
    mcpServers: [],
    hooks: [],
    settingsFiles: [],
    unsupported: [],
    issues
  };

  scanInstructionFiles(inventory);
  scanRules(inventory);
  scanSkills(inventory);
  scanSettings(inventory);
  scanMcp(inventory);
  scanKnownUnsupported(inventory);

  return inventory;
}

function scanInstructionFiles(inventory) {
  const candidates = [
    { scope: "user", path: path.join(inventory.claudeHome, "CLAUDE.md") },
    { scope: "project", path: path.join(inventory.projectRoot, "CLAUDE.md") },
    { scope: "project", path: path.join(inventory.projectRoot, ".claude", "CLAUDE.md") },
    { scope: "local", path: path.join(inventory.projectRoot, "CLAUDE.local.md") }
  ];

  for (const candidate of candidates) {
    if (!existsFile(candidate.path)) continue;
    inventory.instructions.push({
      scope: candidate.scope,
      path: candidate.path,
      bytes: Buffer.byteLength(safeReadText(candidate.path) || "", "utf8")
    });
  }
}

function scanRules(inventory) {
  const roots = [
    { scope: "user", dir: path.join(inventory.claudeHome, "rules") },
    { scope: "project", dir: path.join(inventory.projectRoot, ".claude", "rules") }
  ];

  for (const root of roots) {
    for (const filePath of walkFiles(root.dir, { match: (file) => file.endsWith(".md") })) {
      inventory.rules.push({
        scope: root.scope,
        path: filePath,
        bytes: Buffer.byteLength(safeReadText(filePath) || "", "utf8")
      });
    }
  }
}

function scanSkills(inventory) {
  const skillRoots = [
    { scope: "user", dir: path.join(inventory.claudeHome, "skills") },
    { scope: "project", dir: path.join(inventory.projectRoot, ".claude", "skills") }
  ];

  for (const root of skillRoots) {
    if (!existsDir(root.dir)) continue;
    for (const skillFile of findSkillFiles(root.dir)) {
      inventory.skills.push(readSkill(root.scope, skillFile, root.dir));
    }
  }

  for (const skillFile of walkFiles(inventory.projectRoot, {
    maxDepth: 8,
    match: (file) => file.endsWith(path.join(".claude", "skills", path.basename(path.dirname(file)), "SKILL.md"))
  })) {
    const rootSkillFile = path.join(inventory.projectRoot, ".claude", "skills");
    if (skillFile.startsWith(rootSkillFile)) continue;
    inventory.skills.push(readSkill("project-nested", skillFile, path.dirname(path.dirname(skillFile))));
  }
}

function findSkillFiles(rootDir) {
  return walkFiles(rootDir, {
    maxDepth: 4,
    match: (file) => path.basename(file) === "SKILL.md"
  });
}

function readSkill(scope, skillFile, rootDir) {
  const text = safeReadText(skillFile) || "";
  const frontmatter = parseFrontmatter(text);
  return {
    scope,
    path: skillFile,
    dir: path.dirname(skillFile),
    rootDir,
    name: frontmatter.name || path.basename(path.dirname(skillFile)),
    description: frontmatter.description || "",
    frontmatter,
    bytes: Buffer.byteLength(text, "utf8")
  };
}

function scanSettings(inventory) {
  const candidates = [
    { scope: "user", path: path.join(inventory.claudeHome, "settings.json") },
    { scope: "project", path: path.join(inventory.projectRoot, ".claude", "settings.json") },
    { scope: "local", path: path.join(inventory.projectRoot, ".claude", "settings.local.json") }
  ];

  for (const candidate of candidates) {
    if (!existsFile(candidate.path)) continue;
    const json = safeReadJson(candidate.path, inventory.issues);
    const keys = json ? Object.keys(json).sort() : [];
    inventory.settingsFiles.push({ ...candidate, keys });
    if (json && json.hooks) {
      inventory.hooks.push({
        scope: candidate.scope,
        path: candidate.path,
        hooks: json.hooks
      });
    }
  }
}

function scanMcp(inventory) {
  const projectMcp = path.join(inventory.projectRoot, ".mcp.json");
  if (existsFile(projectMcp)) {
    addMcpServers(inventory, "project", projectMcp, safeReadJson(projectMcp, inventory.issues), "mcpServers");
  }

  const claudeJson = path.join(path.dirname(inventory.claudeHome), ".claude.json");
  if (!existsFile(claudeJson)) return;

  const json = safeReadJson(claudeJson, inventory.issues);
  if (!json) return;

  addMcpServers(inventory, "user", claudeJson, json, "mcpServers");

  const projectEntry = json.projects && json.projects[inventory.projectRoot];
  if (projectEntry) {
    addMcpServers(inventory, "local", claudeJson, projectEntry, "projects[].mcpServers");
  }
}

function addMcpServers(inventory, scope, sourcePath, object, sourceKey) {
  if (!object || typeof object !== "object" || !object.mcpServers) return;
  for (const [name, config] of Object.entries(object.mcpServers)) {
    inventory.mcpServers.push({
      scope,
      sourcePath,
      sourceKey,
      name,
      config: sanitizeMcpConfig(config)
    });
  }
}

function sanitizeMcpConfig(config) {
  if (!config || typeof config !== "object") return config;
  const clone = { ...config };
  if (clone.headers && typeof clone.headers === "object") {
    clone.headers = Object.fromEntries(
      Object.entries(clone.headers).map(([key, value]) => [
        key,
        isSensitiveHeader(key) && !isEnvReference(value) ? "[redacted]" : value
      ])
    );
  }
  if (clone.env && typeof clone.env === "object") {
    clone.env = Object.fromEntries(
      Object.entries(clone.env).map(([key, value]) => [
        key,
        isSensitiveEnv(key) && !isEnvReference(value) ? "[redacted]" : value
      ])
    );
  }
  return clone;
}

function scanKnownUnsupported(inventory) {
  const unsupportedDirs = [
    { name: "commands", path: path.join(inventory.projectRoot, ".claude", "commands") },
    { name: "agents", path: path.join(inventory.projectRoot, ".claude", "agents") },
    { name: "output-styles", path: path.join(inventory.projectRoot, ".claude", "output-styles") },
    { name: "workflows", path: path.join(inventory.projectRoot, ".claude", "workflows") },
    { name: "user commands", path: path.join(inventory.claudeHome, "commands") },
    { name: "user agents", path: path.join(inventory.claudeHome, "agents") },
    { name: "user output-styles", path: path.join(inventory.claudeHome, "output-styles") },
    { name: "user workflows", path: path.join(inventory.claudeHome, "workflows") }
  ];

  for (const item of unsupportedDirs) {
    if (!existsDir(item.path)) continue;
    inventory.unsupported.push({
      type: item.name,
      path: item.path,
      reason: "Detected but not migrated in the MVP."
    });
  }
}

function parseFrontmatter(text) {
  if (!text.startsWith("---\n")) return {};
  const end = text.indexOf("\n---", 4);
  if (end === -1) return {};
  const body = text.slice(4, end).trim();
  const result = {};
  for (const line of body.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    let value = match[2].trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (value === "true") result[key] = true;
    else if (value === "false") result[key] = false;
    else result[key] = value;
  }
  return result;
}

function isSensitiveHeader(headerName) {
  return /authorization|cookie|token|api[-_]?key/i.test(headerName);
}

function isSensitiveEnv(envName) {
  return /secret|token|api[-_]?key|password|credential/i.test(envName);
}

function isEnvReference(value) {
  return typeof value === "string" && /^\$\{?[A-Za-z_][A-Za-z0-9_]*\}?$/.test(value);
}

module.exports = { scanClaudeSetup, parseFrontmatter };
