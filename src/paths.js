"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  ".next",
  "dist",
  "build",
  "coverage",
  ".venv",
  "venv",
  "__pycache__"
]);

function expandHome(input) {
  if (!input) return input;
  if (input === "~") return os.homedir();
  if (input.startsWith("~/")) return path.join(os.homedir(), input.slice(2));
  return input;
}

function resolveDir(input, fallback) {
  return path.resolve(expandHome(input || fallback));
}

function findProjectRoot(startDir) {
  let current = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(current, ".git"))) return current;
    const parent = path.dirname(current);
    if (parent === current) return path.resolve(startDir);
    current = parent;
  }
}

function safeReadText(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch (error) {
    return null;
  }
}

function safeReadJson(filePath, issues) {
  const text = safeReadText(filePath);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    issues.push({
      level: "error",
      source: filePath,
      message: `Invalid JSON: ${error.message}`
    });
    return null;
  }
}

function existsFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch (error) {
    return false;
  }
}

function existsDir(dirPath) {
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch (error) {
    return false;
  }
}

function walkFiles(root, options = {}) {
  const maxDepth = options.maxDepth == null ? 8 : options.maxDepth;
  const results = [];

  function walk(current, depth) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (error) {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        if (!options.match || options.match(fullPath)) {
          results.push(fullPath);
        }
      }
    }
  }

  if (existsDir(root)) walk(root, 0);
  return results;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function listFilesRecursive(root) {
  return walkFiles(root, { maxDepth: 20 });
}

module.exports = {
  expandHome,
  resolveDir,
  findProjectRoot,
  safeReadText,
  safeReadJson,
  existsFile,
  existsDir,
  walkFiles,
  ensureDir,
  listFilesRecursive
};
