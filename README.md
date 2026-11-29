<p align="center">
  <img src=".github/assets/humus-logo.svg" alt="Humus" width="368">
</p>

<p align="center"><strong>Find the bugs before others do.</strong></p>

---

**Humus** (`openhumus`) is an open source AI coding agent that runs in your terminal, on the desktop, and in the browser. It reads and edits your code, runs commands, drives tests, and works across large codebases.

Its specialty is **Hunt mode**: an agent that goes looking for defects instead of only building what you asked for. It forms hypotheses about how code can fail, reproduces each one with a proof-of-concept script or test, and records the result as a finding that survives context compaction, new sessions, and restarts.

## Hunt mode

Hunt mode turns the agent into a bug hunter. Rather than only implementing a feature, it studies how the code can _break_, then proves it.

```
Tab → Hunt          # or mention the agent explicitly
```

Hand it a target — a file, a module, a pull request, or the whole repository:

```
humus run "hunt the payment retry logic in src/billing for defects"
```

### The workflow

1. **Scope.** Hunt clarifies the target when it is ambiguous, then maps the relevant code: entry points, data flow, and the tests that exercise it.
2. **Hypothesize.** It forms concrete hypotheses about how the code could break and confirms or dismisses each one by reading, tracing call paths, and writing and running throwaway scripts and tests.
3. **Record.** Findings are written as it goes — not in one batch at the end — so nothing is lost if the session is interrupted or compacted.
4. **Prove.** A finding moves from `suspected` to `confirmed` only once it has been reproduced. A confirmed finding is backed by evidence, not opinion.
5. **Verify.** An independent `hunt-verifier` subagent re-checks the finding from scratch using only its id.
6. **Report.** The session ends with confirmed findings ordered by severity.

### What it looks for

Hunt explicitly targets:

- **Logic errors** and off-by-one mistakes
- **Null, undefined, and missing-type handling**
- **Races and ordering bugs**
- **Unhandled errors and rejected promises**
- **Resource and memory leaks**
- **Security problems** such as injection, path traversal, unsafe deserialization, and leaked secrets
- **Boundary and edge cases**
- **Type holes**
- **Mismatches between documentation or types and actual behavior**

### Evidence, not vibes

Every finding carries a **location** (`file:line`), a **severity** (`critical`, `high`, `medium`, `low`, `info`), a **status** (`suspected`, `confirmed`, `dismissed`), a one-or-two-sentence explanation of how it fails, and an **evidence** list. Evidence is anything that demonstrates the defect: a failing test, a proof-of-concept script, a stack trace, command output, or a link to the relevant code.

A confirmed finding reads like this:

```text
[high] confirmed — src/billing/retry.ts:42 — Retry loop never advances the attempt counter, so a failing request spins until the timeout
  evidence: `bun test src/billing/retry.test.ts` — expected 3 attempts, received 1000
  verification: confirmed — reproduced with a 500-returning stub; the counter stays at 0
```

Status is enforced by the store, not by the model's word:

- Recording a finding or adding evidence can only ever produce a `suspected` finding.
- Only a verification step can mark a finding `confirmed` or `dismissed`.
- Each verification appends to the finding's history, so you can see who checked it and what they concluded.

### Independent verification

Verification is deliberately independent:

- The `hunt-verifier` subagent receives **only the finding id** — not the reporter's reasoning, not the transcript — and must call `findingread` itself to reconstruct the case.
- It can read code and run read-only commands, but it cannot edit files, write new findings, or spawn other agents.
- It returns a verdict (`confirmed` or `dismissed`) plus a note explaining what it reproduced or ruled out.
- It is `hidden` and only spawnable through the verification tool, so it never appears in agent pickers or the subagent list, and explicit calls from other agents are denied by policy.

There is nothing to wire up: when Hunt calls `findingverify`, the verifier is spawned automatically, runs in the background, and reports back.

### Findings survive the session

Findings live outside chat history, keyed by project. Compaction inserts a summary into the transcript but keeps messages; a brand-new session has no messages at all. Storing findings server-side means the report is still there after compaction, in the next session, and after a restart. The sidebar shows the live list, and it updates as findings change.

### Hunt commands

| Command        | Action                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------- |
| `/hunt-report` | Show the current project's findings, ordered by severity, with their evidence and verification. |
| `/hunt-clear`  | Confirm, then delete every finding for the project.                                             |

Hunt may freely edit files to build proof-of-concepts and reproduction tests. When it modifies tracked files to reproduce something, it restores them with `git` before finishing unless you asked it to keep the change, so your working tree is left clean.

## Highlights

| Capability                    | What it gives you                                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🐛 **Hunt mode**              | A destructive-testing agent that forms hypotheses, reproduces bugs with proof-of-concept scripts and tests, and records every finding with a severity and a `file:line` location. |
| 🗂️ **Persistent findings**    | Findings are stored server-side per project, not in chat history, so they survive compaction, new sessions, and restarts.                                                         |
| ✅ **Verified findings**      | A confirmed finding is backed by evidence and re-checked by an independent `hunt-verifier` agent that only sees the finding id.                                                   |
| 🤖 **Multiple agents**        | `build`, `plan`, `hunt`, plus the `general`, `explore`, and `hunt-verifier` subagents. Switch primaries with `Tab`.                                                               |
| 🧰 **A full tool set**        | Read, grep, glob, edit, write, patch, shell, todo, web search/fetch, images, video, MCP resources, subagents, and the Hunt findings tools.                                        |
| 🧠 **Any model**              | Anthropic, OpenAI, Google, OpenRouter, and any OpenAI-compatible provider, configured per project or globally.                                                                    |
| 🖥️ **Terminal, desktop, web** | A rich TUI, an Electron desktop app, and a browser app share the same server, sessions, and settings.                                                                             |
| 🔌 **Extensible**             | Plugins, skills, custom commands, MCP servers, LSP servers, formatters, and fine-grained permissions.                                                                             |
| 🌐 **Server + SDK**           | A typed HTTP API, generated clients, an SDK, and an Agent Client Protocol (ACP) adapter for editor integration.                                                                   |

## Installation

The installer downloads a prebuilt binary, so no source checkout or `bun install` is needed. It
installs to `$HOME/.opencode/bin` (`%USERPROFILE%\.opencode\bin` on Windows) and adds that
directory to your shell config. On Windows it also adds the directory to your user `PATH`.

### macOS and Linux

```bash
curl -fsSL https://raw.githubusercontent.com/OmarIsmail9990/openhumus/dev/install | bash
```

### Windows

Run the PowerShell installer (no Git required):

```powershell
irm https://raw.githubusercontent.com/OmarIsmail9990/openhumus/dev/install.ps1 | iex
```

Alternatively, from **Git Bash** the bash installer works as well:

```bash
curl -fsSL https://raw.githubusercontent.com/OmarIsmail9990/openhumus/dev/install | bash
```

Open a new terminal (or reload your shell) so the `PATH` change takes effect, then verify:

```bash
humus --version
humus
```

### Install a specific version

Pass a release tag with `VERSION` (or `--version` when running the script from a checkout). Tags
use the `humus-v` prefix, but a bare or `v`-prefixed version works too:

```bash
curl -fsSL https://raw.githubusercontent.com/OmarIsmail9990/openhumus/dev/install | VERSION=humus-v1.0.0 bash
```

On Windows, pass `-Version` to the script block:

```powershell
$s = [scriptblock]::Create((irm https://raw.githubusercontent.com/OmarIsmail9990/openhumus/dev/install.ps1))
& $s -Version humus-v1.0.0
```

Each release publishes a `humus-<target>.tar.gz` (Linux) or `humus-<target>.zip` (macOS and
Windows) asset together with `SHA256SUMS`, which the installer verifies when a checksum tool is
available. See [Releases](https://github.com/OmarIsmail9990/openhumus/releases) for the available
targets.

> [!IMPORTANT]
> The `@opencode/*` packages on npm, Homebrew, mise, and Nix, and the `opencode-desktop-*`
> downloads, install upstream OpenCode — not Humus.

### From a source checkout

To run or build Humus from source, install [Git](https://git-scm.com) and
[Bun](https://bun.sh) (the repository pins `bun@1.4.4`), then:

```bash
git clone https://github.com/OmarIsmail9990/openhumus
cd openhumus
bun install

bun run dev            # Terminal UI (TUI)
bun run dev:desktop    # Desktop app
bun run dev:web        # Browser app
```

To install a locally built binary instead of a downloaded one, build for this platform and pass it
with `--binary`:

```bash
cd packages/cli
bun run script/build.ts --single --skip-install
cd ../..

./install --binary "$(ls packages/cli/dist/cli-*/bin/humus | head -1)"
```

On Windows the build produces `humus.exe`; run the same commands and use
`$(ls packages/cli/dist/cli-*/bin/humus.exe | head -1)`. To run it without installing, execute it
directly from `packages/cli/dist/cli-*/bin/humus.exe` or copy it into a directory already on your
`PATH`.

### Package managers (upstream OpenCode, not Humus)

These channels publish upstream OpenCode and do **not** include Humus branding or Hunt mode:

```bash
npm i -g @opencode/cli@latest          # or bun/pnpm/yarn
brew install anomalyco/tap/opencode-v2 # macOS and Linux
mise use -g opencode                   # any OS
nix run github:anomalyco/opencode      # Nix
```

### Desktop app

No Humus desktop binary is published yet — the `opencode-desktop-*` artifacts are upstream OpenCode.
Build and run the desktop app from source instead:

```bash
bun install
bun run dev:desktop
```

See [`packages/desktop/README.md`](packages/desktop/README.md) for packaging details.

## Quick start

```bash
# Start the interactive terminal UI in the current directory
humus

# Start it against a specific project
humus /path/to/project

# Hunt a module for defects, headlessly
humus run "hunt src/auth/session for defects and report confirmed findings"

# Start the headless server (HTTP API + SDK endpoint)
humus serve

# Run any one-shot prompt without the TUI
humus run "explain the retry logic in src/fetch.ts"

# Resume or pick a session
humus -s <session-id>
humus session list
```

Inside the TUI, `Tab` cycles the primary agents, `/` opens commands and skills, and `@` mentions files,
agents, and context.

## Agents

Humus includes three built-in primary agents you can switch between with `Tab`, plus subagents.

- **build** — the default, full-access agent for development work.
- **plan** — a read-only agent for analysis and code exploration. It denies file edits by default, asks before running
  shell commands, and is ideal for exploring unfamiliar code or planning changes.
- **hunt** — the bug-hunting agent described above. It investigates for defects, proves them, and records findings.

Subagents run in separate sessions and report back to the agent that spawned them:

- **general** — a general-purpose agent for researching complex questions and executing multi-step tasks in parallel.
- **explore** — a fast, read-only search specialist for finding files by pattern, searching for keywords, and
  answering questions about the codebase. Ask for a thoroughness level: `quick`, `medium`, or `very thorough`.
- **hunt-verifier** — the independent verification agent. It is hidden and only reachable through Hunt's verification
  flow.

Learn more about [agents](https://opencode.ai/docs/agents).

## Tools

The agent works through tools, gated by per-agent permissions:

| Group         | Tools                                                                  |
| ------------- | ---------------------------------------------------------------------- |
| Files         | `read`, `write`, `edit`, `patch`, `file-diff`                          |
| Search        | `glob`, `grep`, `session-search`                                       |
| Execution     | `shell` (single commands and persistent terminals), `todo`             |
| Web           | `websearch`, `webfetch`                                                |
| Media         | `image-generate`, `video-generate`                                     |
| Orchestration | `subagent`, `question`, `skill`, `machine`, `automation`, `codemode`   |
| Integrations  | `mcp-resource`, `mcp-events`, `artifact`, and the `opencode` meta-tool |
| **Findings**  | `findingwrite`, `findingread`, `findingevidence`, `findingverify`      |

Every tool can be allowed, denied, or set to ask per agent, so a read-only agent can be locked down while a
build agent gets the full surface. The findings tools are confined to Hunt: every other agent denies them, so
nothing else can read or corrupt the report.

## The terminal UI

The TUI is the primary interface. It is built for keyboard-driven work on large codebases:

- **Sessions and tabs** — keep several conversations open and switch between them instantly.
- **Streaming responses** with tool calls rendered inline: diffs, shell output, todos, images, and findings.
- **Findings sidebar** — the live list of Hunt findings for the current project, with severity and status.
- **Todo sidebar** — the agent's running plan, kept in sync as it works.
- **Files and context** — mention files with `@`, attach selections, and search past sessions.
- **Diffs and review** — a dedicated diff viewer for reviewing edits before you accept them.
- **Commands and skills** — `/` opens slash commands and skills; `@` mentions files, agents, and context.
- **Themes** — including the default blue-and-black **humus** theme and a `system` theme that follows your terminal.
- **Keybinds** — fully remappable, with a searchable command palette.
- **Multi-account** — switch between authenticated provider accounts and pair with other machines.

Common slash commands include `/init` (write a project `AGENTS.md`), `/compact` (summarize the conversation to free
context), `/undo` and `/redo` (step through changes), `/help`, `/hunt-report`, and `/hunt-clear`.

## Models & providers

Humus is model-agnostic. It supports Anthropic, OpenAI, Google, OpenRouter, local models, and any OpenAI-compatible
endpoint, with a model catalog that includes pricing and context limits. Configure models per project or globally,
set a default, and give individual agents their own model — for example, a cheap, fast model for exploration and a
stronger one for Hunt's deeper reasoning.

## Configuration

Humus reads project and global configuration, instructions, and resources:

- **Config** — `opencode.json` / `opencode.jsonc` for models, agents, permissions, tools, MCP, LSP, formatters, and
  more, with project settings layered over global ones.
- **Instructions** — `AGENTS.md` files and referenced rule files are injected into the agent's context, so project
  conventions travel with the repo.
- **Agents** — define custom agents, their prompts, models, and permissions.
- **Commands** — markdown-defined slash commands with arguments.
- **Skills** — packaged instructions and resources the agent loads on demand.

## Extensibility

- **Plugins** — add tools, hooks, providers, TUI panels, and commands. Plugins load asynchronously and the server
  keeps answering with whatever is active.
- **MCP servers** — connect Model Context Protocol servers for extra tools and resources; manage them with
  `humus mcp list|add|auth|logout`.
- **LSP servers** — language servers provide diagnostics and code intelligence to the agent.
- **Formatters** — run the project's formatter on edited files automatically.
- **Permissions** — allow, deny, or ask for every action and resource, per agent.
- **SDK and API** — build on the same HTTP API the clients use.

## Sessions & context

Sessions are durable and replayable. Prompts, model calls, tool results, and edits are recorded as facts, and clients
project them into views. Long conversations are compacted into a summary when context runs low; compaction keeps the
transcript while trimming what the model sees. Because the durable log keeps every fact, the UI still shows the full
history and Hunt findings remain available regardless.

- **Undo/redo** steps through edits, backed by snapshots.
- **Export/import** moves sessions between machines with `humus session export|import`.
- **Subagent sessions** isolate delegated work and report structured results back.
- **Interruption** cancels a running turn without losing recorded state.

## Interfaces

| Interface       | How                                                                                  |
| --------------- | ------------------------------------------------------------------------------------ |
| Terminal (TUI)  | `humus` or `humus /path/to/project`                                                  |
| Desktop app     | Native app on macOS, Windows, and Linux, sharing sessions and settings with the TUI  |
| Web app         | Browser client served from the same server                                           |
| Headless server | `humus serve` exposes the typed HTTP API                                             |
| CLI             | `humus run`, `humus stats`, `humus models`, `humus serve`, `humus api`, `humus mini` |
| SDK             | Generated TypeScript clients for the HTTP API                                        |
| ACP             | Agent Client Protocol adapter for editor and tool integration                        |

## CLI reference

```text
humus                       Start the interactive terminal UI
humus [directory]           Start the TUI in a directory
humus run <prompt>          Run a single prompt headlessly
humus serve                 Start the HTTP API server
humus api                   Inspect the API
humus mini                  Start the minimal TUI
humus models                List available models
humus stats                 Show usage and statistics
humus session list|delete|export|import
humus auth list|login|logout|export|import|switch
humus mcp list|add|auth|logout
humus plugin list|add|check|update|remove
humus machine add|list|remove
humus service start|restart|status|stop|get|set|unset
humus upgrade | humus uninstall
humus debug agents|config|paths|heap-dump
```

## Development

```bash
bun install
bun run check        # lint + typecheck
bun test             # run from a package directory, e.g. packages/core
```

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`AGENTS.md`](./AGENTS.md) for architecture and conventions. The
`flakes`, `nightly-beta`, and release workflows under `.github/workflows` build the TUI, desktop, and web clients.

---

## Community

Humus builds on OpenCode. Join the community on [Discord](https://opencode.ai/discord) and read the docs at
[opencode.ai/docs](https://opencode.ai/docs).

## Building on Humus

If you are working on a project that is related to Humus and uses "humus" or "opencode" as part of its name, please
add a note to your README to clarify that it is not built by or affiliated with this project's maintainers.

---

**Humus** — find the bugs before your users do.
