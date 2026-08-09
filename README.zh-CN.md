# cctocodex

[English](README.md) | [简体中文](README.zh-CN.md)

把本机 Claude Code 配置迁移到 Codex 的保守型 CLI。

`cctocodex` 会扫描 Claude Code 的项目级和个人级配置，生成 Codex 迁移计划，并在确认后写入 Codex 兼容文件。它优先保证可审计、可回滚、不过度迁移，而不是盲目把所有配置硬转过去。

## 适合谁用

- 正在从 Claude Code 切到 Codex 的用户
- 已经积累了 `CLAUDE.md`、Skills、MCP、Hooks 的 Claude Code 用户
- 想先审计迁移影响，再决定是否写入 Codex 配置的人
- 想把 Claude Code 项目规则转换为 Codex `AGENTS.md` 的团队

## 功能

- 扫描项目级和个人级 Claude Code 配置
- 生成迁移计划，不默认写入
- 把 `CLAUDE.md` / `.claude/rules/*.md` 合并迁移到 `AGENTS.md`
- 把 Claude Code Skills 复制到 Codex 可发现的 `.agents/skills`
- 把安全子集的 MCP 配置迁移到 Codex `config.toml`
- 把安全子集的 Claude command hooks 转换为 `.codex/hooks.json`
- 跳过不确定或可能扩大权限的配置，并在报告中说明原因
- 写入前自动备份已有目标文件
- 支持 JSON 输出，便于接入脚本或 CI

## 安装

### 从 GitHub 全局安装

```bash
npm install -g github:realruian/cctocodex
```

安装后：

```bash
cctocodex --help
```

### 临时运行

```bash
npx github:realruian/cctocodex scan
```

### 本地开发安装

```bash
git clone https://github.com/realruian/cctocodex.git
cd cctocodex
npm link
cctocodex --help
```

## 快速开始

先扫描，不写任何文件：

```bash
cctocodex scan
```

生成迁移计划：

```bash
cctocodex plan
```

把迁移结果写到预览目录，方便人工检查：

```bash
cctocodex plan --out .cctocodex/preview
```

检查迁移兼容性：

```bash
cctocodex doctor
```

确认无误后执行写入：

```bash
cctocodex apply --yes
```

## 命令

### `scan`

扫描 Claude Code 配置并输出清单。

```bash
cctocodex scan
cctocodex scan --json
cctocodex scan --cwd /path/to/project
```

### `plan`

生成 Codex 迁移计划。默认只打印计划，不写入目标配置。

```bash
cctocodex plan
cctocodex plan --json
cctocodex plan --out .cctocodex/preview
```

### `doctor`

检查计划中是否有不兼容、跳过或需要人工处理的项目。

```bash
cctocodex doctor
cctocodex doctor --json
```

### `apply`

执行写入。必须显式传入 `--yes`。

```bash
cctocodex apply --yes
```

已有目标文件会先备份为：

```text
<filename>.bak.<timestamp>
```

## 参数

```bash
--cwd DIR             要扫描的项目目录，默认当前目录
--claude-home DIR     Claude 配置目录，默认 ~/.claude
--codex-home DIR      Codex 配置目录，默认 ~/.codex
--project-only        只迁移项目级配置
--user-only           只迁移个人级配置
--json                输出机器可读 JSON
--out DIR             写入预览目录，仅用于 plan
--yes, -y             确认执行 apply
--help, -h            显示帮助
```

`--project-only` 和 `--user-only` 不能同时使用。

## 迁移映射

| Claude Code 来源 | Codex 目标 | 状态 |
| --- | --- | --- |
| `CLAUDE.md` | `AGENTS.md` | 迁移 |
| `.claude/CLAUDE.md` | `AGENTS.md` | 迁移 |
| `~/.claude/CLAUDE.md` | `~/.codex/AGENTS.md` | 迁移 |
| `.claude/rules/*.md` | `AGENTS.md` 分段 | 迁移 |
| `.claude/skills/*` | `.agents/skills/*` | 复制 |
| `~/.claude/skills/*` | `~/.agents/skills/*` | 复制 |
| `.mcp.json` | `.codex/config.toml` | 迁移安全子集 |
| `~/.claude.json` MCP servers | `~/.codex/config.toml` | 迁移安全子集 |
| Claude command hooks | `.codex/hooks.json` | 迁移安全子集 |

## 会跳过什么

这些配置会被识别，但不会自动迁移：

- Claude Code slash commands
- `command` 之外的 hook handler
- async hooks
- 带 Claude `if` 过滤器的 hooks
- Codex 当前不支持的 hook events
- MCP `sse` / `ws` transport
- MCP `headersHelper`
- 复杂 OAuth 配置
- 静态敏感 header，例如 `Authorization`
- session、history、auto memory、plugins、subagents、output styles、workflows

跳过项会显示在：

- `cctocodex plan`
- `cctocodex doctor`
- `MIGRATION_REPORT.md`

## 安全模型

`cctocodex` 的默认行为是保守的：

- `scan` 不写文件
- `plan` 默认不写目标文件
- `doctor` 不写文件
- `apply` 没有 `--yes` 会拒绝执行
- 写入已有文件前会创建时间戳备份
- 静态敏感 MCP headers 不会自动迁移
- 不会把检测到的敏感 header 值打印到报告里
- 带条件过滤的 hook 会跳过，避免扩大执行范围

## 示例

只看当前项目配置：

```bash
cctocodex scan --project-only
```

只迁移个人配置：

```bash
cctocodex plan --user-only --out .cctocodex/user-preview
```

指定 Claude 和 Codex 配置目录：

```bash
cctocodex plan \
  --claude-home ~/.claude \
  --codex-home ~/.codex
```

输出 JSON 给脚本消费：

```bash
cctocodex doctor --json
```

## 发布和分享

这个项目发布到 GitHub 后，别人可以这样使用：

```bash
npm install -g github:realruian/cctocodex
cctocodex scan
```

也可以不安装直接运行：

```bash
npx github:realruian/cctocodex plan
```

如果后续发布到 npm，可以把安装方式简化为：

```bash
npm install -g cctocodex
```

## 开发

要求 Node.js 18 或更高版本。

```bash
npm run check
npm test
```

本地调试：

```bash
node bin/cctocodex.js scan
node bin/cctocodex.js plan --out .cctocodex/preview
node bin/cctocodex.js doctor
```

## 当前状态

`cctocodex` 仍处于早期版本。建议迁移前先运行：

```bash
cctocodex plan --out .cctocodex/preview
```

人工检查预览结果后，再执行：

```bash
cctocodex apply --yes
```

## 许可证

[MIT](LICENSE)
