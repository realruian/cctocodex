"use strict";

function runDoctor(plan) {
  const findings = [];

  for (const file of plan.files) {
    if (file.kind === "hooks") {
      validateJson(file, findings);
    }
    if (file.kind === "mcp") {
      validateTomlShape(file, findings);
    }
    if (file.kind === "instructions" && file.content.length > 32768) {
      findings.push({
        level: "warn",
        target: file.target,
        message: "Instruction output exceeds Codex default project_doc_max_bytes guidance; consider splitting nested AGENTS.md files."
      });
    }
  }

  for (const copy of plan.copies) {
    const hasSkill = copy.files.some((file) => file.target.endsWith("SKILL.md"));
    if (!hasSkill) {
      findings.push({
        level: "error",
        target: copy.target,
        message: "Skill copy has no SKILL.md target."
      });
    }
  }

  for (const warning of plan.warnings) {
    findings.push({
      level: warning.level || "warn",
      target: warning.source,
      message: warning.message
    });
  }

  for (const skipped of plan.skipped) {
    findings.push({
      level: "warn",
      target: skipped.source,
      message: `Skipped ${skipped.type || "item"}${skipped.name ? ` ${skipped.name}` : ""}: ${skipped.reason}`
    });
  }

  return {
    ok: !findings.some((finding) => finding.level === "error"),
    findings
  };
}

function validateJson(file, findings) {
  try {
    JSON.parse(file.content);
  } catch (error) {
    findings.push({
      level: "error",
      target: file.target,
      message: `Generated JSON is invalid: ${error.message}`
    });
  }
}

function validateTomlShape(file, findings) {
  if (!file.content.includes("[mcp_servers.")) {
    findings.push({
      level: "error",
      target: file.target,
      message: "Generated MCP config has no mcp_servers table."
    });
  }
}

module.exports = { runDoctor };
