# cctocodex

[English](README.md) | [简体中文](README.zh-CN.md)

A conservative CLI for migrating local Claude Code configuration to Codex.

`cctocodex` scans project-level and user-level Claude Code configuration, creates an auditable Codex migration plan, and writes compatible files only after explicit confirmation. It favors reviewability, backups, and a safe subset over blindly translating every setting.

## Who it is for

- People moving from Claude Code to Codex.
- Existing Claude Code users with `CLAUDE.md`, Skills, MCP servers, or Hooks.
- Teams that want to review migration impact before writing Codex configuration.
- Projects that need to convert Claude Code instructions into Codex `AGENTS.md` files.

## Features

- Scan project-level and user-level Claude Code configuration.
- Generate a migration plan without writing by default.
- Merge `CLAUDE.md` and `.claude/rules/*.md` into `AGENTS.md`.
- Copy Claude Code Skills into the Codex-discoverable `.agents/skills` directory.
- Migrate a safe subset of MCP configuration into Codex `config.toml`.
- Convert a safe subset of Claude command hooks into `.codex/hooks.json`.
- Skip uncertain or permission-expanding configuration and explain why.
- Back up existing destination files before writing.
- Emit JSON for scripts or CI systems.

## Installation

### Install globally from GitHub

```bash
npm install -g github:realruian/cctocodex
cctocodex --help
```

### Run without installing

```bash
npx github:realruian/cctocodex scan
```

### Local development installation

```bash
git clone https://github.com/realruian/cctocodex.git
cd cctocodex
npm link
cctocodex --help
```

## Quick start

Start with a read-only inventory:

```bash
cctocodex scan
```

Build a migration plan:

```bash
cctocodex plan
```

Write the plan to a preview directory for manual review:

```bash
cctocodex plan --out .cctocodex/preview
```

Check compatibility and skipped items:

```bash
cctocodex doctor
```

After reviewing the plan, apply it explicitly:

```bash
cctocodex apply --yes
```

## Commands

### `scan`

Inventory Claude Code configuration without writing files.

```bash
cctocodex scan
cctocodex scan --json
cctocodex scan --cwd /path/to/project
```

### `plan`

Create a Codex migration plan. It prints the plan by default and writes only when `--out` is provided.

```bash
cctocodex plan
cctocodex plan --json
cctocodex plan --out .cctocodex/preview
```

### `doctor`

Report incompatible, skipped, or manually reviewed parts of the plan.

```bash
cctocodex doctor
cctocodex doctor --json
```

### `apply`

Write migrated files. The command refuses to run unless `--yes` is provided.

```bash
cctocodex apply --yes
```

Existing destination files are backed up as:

```text
<filename>.bak.<timestamp>
```

## Options

```text
--cwd DIR             Project directory to scan; defaults to the current directory
--claude-home DIR     Claude configuration directory; defaults to ~/.claude
--codex-home DIR      Codex configuration directory; defaults to ~/.codex
--project-only        Migrate project-level configuration only
--user-only           Migrate user-level configuration only
--json                Emit machine-readable JSON
--out DIR             Write a preview directory; available for plan
--yes, -y             Confirm apply
--help, -h            Show help
```

`--project-only` and `--user-only` cannot be used together.

## Migration map

| Claude Code source | Codex destination | Result |
| --- | --- | --- |
| `CLAUDE.md` | `AGENTS.md` | Migrated |
| `.claude/CLAUDE.md` | `AGENTS.md` | Migrated |
| `~/.claude/CLAUDE.md` | `~/.codex/AGENTS.md` | Migrated |
| `.claude/rules/*.md` | Sections in `AGENTS.md` | Migrated |
| `.claude/skills/*` | `.agents/skills/*` | Copied |
| `~/.claude/skills/*` | `~/.agents/skills/*` | Copied |
| `.mcp.json` | `.codex/config.toml` | Safe subset migrated |
| MCP servers in `~/.claude.json` | `~/.codex/config.toml` | Safe subset migrated |
| Claude command hooks | `.codex/hooks.json` | Safe subset migrated |

## What is skipped

The following configuration is detected but not migrated automatically:

- Claude Code slash commands.
- Hook handlers other than `command`.
- Async hooks.
- Hooks with Claude `if` filters.
- Hook events unsupported by the current Codex format.
- MCP `sse` or `ws` transports.
- MCP `headersHelper` configuration.
- Complex OAuth configuration.
- Static sensitive headers such as `Authorization`.
- Sessions, history, auto memory, plugins, subagents, output styles, and workflows.

Skipped items appear in `cctocodex plan`, `cctocodex doctor`, and `MIGRATION_REPORT.md`.

## Safety model

- `scan` never writes files.
- `plan` does not write destination configuration by default.
- `doctor` never writes files.
- `apply` refuses to run without `--yes`.
- Existing files receive timestamped backups before replacement.
- Static sensitive MCP headers are not migrated automatically.
- Sensitive header values are not printed in reports.
- Hooks with conditional filters are skipped to avoid expanding their execution scope.

## Examples

Inspect only the current project:

```bash
cctocodex scan --project-only
```

Preview only user-level migration:

```bash
cctocodex plan --user-only --out .cctocodex/user-preview
```

Use custom configuration directories:

```bash
cctocodex plan \
  --claude-home ~/.claude \
  --codex-home ~/.codex
```

Produce JSON for another script:

```bash
cctocodex doctor --json
```

## Distribution

Until the package is published to npm, users can install it directly from GitHub:

```bash
npm install -g github:realruian/cctocodex
cctocodex scan
```

It can also run without a global installation:

```bash
npx github:realruian/cctocodex plan
```

After a future npm release, the installation command can become:

```bash
npm install -g cctocodex
```

## Development

Requires Node.js 18 or newer.

```bash
npm run check
npm test
```

Run the CLI directly while developing:

```bash
node bin/cctocodex.js scan
node bin/cctocodex.js plan --out .cctocodex/preview
node bin/cctocodex.js doctor
```

## Project status

`cctocodex` is still an early-stage project. Always inspect a preview before applying a migration:

```bash
cctocodex plan --out .cctocodex/preview
cctocodex apply --yes
```

## License

[MIT](LICENSE)
