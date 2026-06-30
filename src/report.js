"use strict";

function formatInventory(inventory) {
  return [
    "cctocodex scan",
    "",
    `Project root: ${inventory.projectRoot}`,
    `Claude home:  ${inventory.claudeHome}`,
    `Codex home:   ${inventory.codexHome}`,
    "",
    `Instructions: ${inventory.instructions.length}`,
    `Rules:        ${inventory.rules.length}`,
    `Skills:       ${inventory.skills.length}`,
    `MCP servers:  ${inventory.mcpServers.length}`,
    `Hook files:   ${inventory.hooks.length}`,
    `Settings:     ${inventory.settingsFiles.length}`,
    `Unsupported:  ${inventory.unsupported.length}`,
    "",
    "Run `cctocodex plan` to see target Codex files."
  ].join("\n");
}

function formatPlan(plan) {
  const lines = [
    "cctocodex plan",
    "",
    `Project root: ${plan.projectRoot}`,
    "",
    "Targets:"
  ];

  if (!plan.files.length && !plan.copies.length) lines.push("  none");
  for (const file of plan.files) {
    lines.push(`  write ${file.kind}: ${file.target}`);
  }
  for (const copy of plan.copies) {
    lines.push(`  copy ${copy.kind}: ${copy.source} -> ${copy.target}`);
  }

  if (plan.previewDir) {
    lines.push("", `Preview written to: ${plan.previewDir}`);
  }

  if (plan.applyResult) {
    lines.push("", "Applied:");
    for (const target of plan.applyResult.written) lines.push(`  ${target}`);
    if (plan.applyResult.backups.length) {
      lines.push("", "Backups:");
      for (const backup of plan.applyResult.backups) lines.push(`  ${backup.original} -> ${backup.backup}`);
    }
  }

  lines.push("", "Warnings:");
  if (!plan.warnings.length) lines.push("  none");
  for (const warning of plan.warnings) {
    lines.push(`  - ${warning.message}${warning.source ? ` (${warning.source})` : ""}`);
  }

  lines.push("", "Skipped:");
  if (!plan.skipped.length) lines.push("  none");
  for (const skipped of plan.skipped) {
    lines.push(`  - ${skipped.type || "item"}${skipped.name ? ` ${skipped.name}` : ""}: ${skipped.reason}`);
  }

  return lines.join("\n");
}

function formatDoctor(result) {
  const lines = [
    "cctocodex doctor",
    "",
    `Status: ${result.ok ? "ok" : "needs review"}`,
    ""
  ];

  if (!result.findings.length) {
    lines.push("No issues found in the generated plan.");
  } else {
    for (const finding of result.findings) {
      lines.push(`- ${finding.level}: ${finding.message}${finding.target ? ` (${finding.target})` : ""}`);
    }
  }

  return lines.join("\n");
}

module.exports = {
  formatInventory,
  formatPlan,
  formatDoctor
};
