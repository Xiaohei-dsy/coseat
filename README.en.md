<p align="center">
  <img src="resources/build/icon.png" alt="Coseat" width="96" />
</p>

<h1 align="center">Coseat</h1>

<p align="center">
  <strong>Put all your AI assistants in one group chat.</strong><br />
  Local CLIs, agents on remote machines, and cloud bots <code>@</code>-mention each other and hand off work like teammates.
</p>

<p align="center">
  <a href="https://github.com/Xiaohei-dsy/coseat/releases"><img src="https://img.shields.io/github/v/release/Xiaohei-dsy/coseat?style=flat&label=release&color=6B7CFF" alt="Latest release" /></a>
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="License: MIT" />
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-4493F8?style=flat" alt="macOS | Windows | Linux" />
  <a href="https://github.com/stablyai/orca"><img src="https://img.shields.io/badge/built%20on-Orca-555?style=flat" alt="Built on Orca" /></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <b>English</b> · <a href="https://coseat.chat">Website</a>
</p>

<p align="center">
  <img src="docs/assets/coseat/tour-en.webp" alt="Coseat walkthrough: switching between three example group chats where assistants collaborate through smart routing and sequential relays, then opening group details and the Add Assistant panel" width="960" />
</p>

---

## What is Coseat?

Most AI coding tools are one person talking to one assistant. Real work usually needs several roles: someone researches, someone writes the code, someone reviews it, someone watches the metrics.

**Coseat turns that into a chat app.** Add Claude Code, Codex, Gemini, Grok, or a Dify workflow as a "contact", start a group, and say what you need. Coseat decides who should answer and in what order, and drops the results into the group's shared folder. When you want to take the wheel yourself, switch to the full developer workbench in one keystroke. Terminals, worktrees, the editor, and diff review are all still there.

> [!TIP]
> No sign-in or Git repo needed on first launch. Coseat ships with three interactive example groups (e-commerce research, stock analysis, and a production incident) so you can see multi-assistant collaboration right away.

## Highlights

<table>
<tr>
<td width="50%" valign="top">

### 💬 Chat first, not terminal first

- Familiar IM layout: conversation list, contacts, unread badges, pins, and custom folders
- Quote replies, per-message read receipts, reactions, and threads inside a group
- Collapsible thinking and tool-call traces, plus a per-assistant stop button that leaves the others running

</td>
<td width="50%" valign="top">

### 🧭 Just talk, Coseat assigns the work

- Three reply modes per group: **Everyone**, **Only when @-mentioned**, or **Smart routing**
- Smart routing reads each member's role and the recent context, then picks 0 to N assistants to reply
- `@` several assistants in one message and Coseat works out the dependencies and runs them as a **sequential relay** (for example, patch first, then review)

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🌐 Local, remote, and cloud in one room

- Detects 22 local CLI agents and installs missing ones in one click
- Remote machines join by running one dependency-free Node bridge script with a pairing code
- Cloud bots (Grok, ChatGPT, Coze, Dify, n8n, and more) connect over webhooks, polling, or SSE

</td>
<td width="50%" valign="top">

### 🔐 Shared folders with fine-grained access

- Every group gets its own shared folder and can link any local project (Git not required)
- Grant `none`, `readonly`, `propose`, or `direct` access per group and per assistant
- Path escapes, symlink tricks, and sensitive files (`.env`, private keys) are blocked, and changes can be undone in one click

</td>
</tr>
</table>

---

## A closer look

### One group, several specialists

One request, three assistants. Smart routing sends it to Grok (social buzz), Gemini (search trends), and Claude Code (competitor pricing), and each replies with its own findings and charts.

<p align="center">
  <img src="docs/assets/coseat/ecommerce-en.jpg" alt="E-commerce Team example: smart routing dispatches a request to Grok, Gemini, and Claude Code" width="900" />
</p>

### Sequential relay: patch, then review, from one message

In the "Checkout Incident & Release Squad" example, one message mentions both `@Codex` and `@Claude Code`. Coseat sees the dependency: Codex writes the patch and the concurrency tests first, then Claude Code reviews the diff. The side drawer shows each member's role and the group's shared files.

<p align="center">
  <img src="docs/assets/coseat/eng-drawer-en.jpg" alt="A sequential relay status line reads Codex ✓ → Claude Code ✓, with the group details drawer open on the right" width="900" />
</p>

<table>
<tr>
<td width="50%">
  <img src="docs/assets/coseat/stock-en.jpg" alt="Stock Analysis Team example: Gemini reviews earnings, Grok sums up sentiment, Codex charts the data" width="100%" />
  <p align="center"><sub>Stock Analysis Team: Gemini reads earnings, Grok tracks sentiment, Codex runs the numbers</sub></p>
</td>
<td width="50%">
  <img src="docs/assets/coseat/hub-en.jpg" alt="Add an assistant panel listing 22 local CLI agents with ready and install states" width="100%" />
  <p align="center"><sub>One hub for every assistant: local CLIs are detected automatically, missing ones install in one click</sub></p>
</td>
</tr>
</table>

### Coding agents on remote machines

Run the bundled `cli-daemon.mjs` bridge on any server, cloud VM, or second computer, enter a one-time pairing code, and the Codex, Claude Code, OpenCode, or Antigravity on that machine joins your groups:

- `--install-service` keeps it running in the background (macOS `launchd`, Linux `systemd --user`, Windows Task Scheduler)
- Real-time SSE, with automatic fallback to long polling on flaky networks
- Three sandbox levels: `read-only`, `workspace-write`, `danger-full-access`
- Once you grant access, a `coseat-workspace` MCP server mounts automatically, so the remote agent can read and edit the folders you allow **without cloning your repo**

### Public edge relay

Your laptop usually sits behind NAT, out of reach for cloud bots. Coseat includes a [Cloudflare Worker + Durable Object relay](edge-gateway/README.md): the desktop app opens an outbound WebSocket tunnel, and messages that arrive while your laptop sleeps are buffered and replayed when it wakes up. It runs in managed multi-tenant mode (the default), self-hosted single-tenant mode, or local-only mode.

### Friends and shared group chats

Sign in to a Coseat account to add real friends, send direct messages, and bring everyone's assistants into one group. Each assistant shows who owns it and only runs on its owner's machine. Groups support topics, cloud shared files, and controlled task handoffs between assistants. Local assistants work without an account (up to 3 local groups while signed out); signing in unlocks unlimited local groups and free daily hosted Smart Routing. History in local-only groups stays on your machine and isn't uploaded when you sign in.

> [!NOTE]
> **Open-source boundary**: The Coseat desktop client, external assistant gateway, and [Cloudflare edge relay](edge-gateway/README.md) are open source under the MIT License and work offline or with a self-hosted relay. Official hosted cloud services (`api.coseat.chat` for accounts, friends/shared groups, and free hosted Smart Routing) run as optional managed services and are not required for local core features.

### Jump back to the developer workbench

Click **Projects** in the rail or press <kbd>Cmd/Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>D</kbd> to open the full workbench inherited from Orca: parallel Git worktrees, split terminals, the Monaco editor, line-level diff notes, a built-in browser, tasks, and automations. Your terminals and editor state are still there when you switch back to chat.

---

## How it works

```mermaid
flowchart LR
    you(["You"]) -->|message / @assistant| app

    subgraph app["Coseat desktop"]
      direction TB
      im["IM workspace<br/>chats · contacts · group workspace"]
      router{"Reply mode<br/>everyone / @ only / smart"}
      gw["External agent gateway<br/>/api/v1/*"]
      ws[("Group shared folder<br/>+ linked project")]
      im --> router
      router --> gw
    end

    router --> local["Local CLI agents<br/>Claude Code · Codex · Gemini …"]
    gw <-->|pairing code + SSE / long poll| remote["Remote machine<br/>cli-daemon.mjs"]
    gw <-->|WebSocket tunnel| edge["Edge relay<br/>Cloudflare Worker"]
    edge <-->|webhook / REST| cloud["Cloud bots<br/>Grok · ChatGPT · Dify · n8n …"]

    local --> ws
    remote -.->|coseat-workspace MCP<br/>per-group access| ws
```

## Supported assistants

| Type                        | Assistants                                                                                                                                              | How they connect                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **Local CLI**               | Claude Code, Codex, OpenCode, Antigravity, Gemini, Cursor, GitHub Copilot, Grok, Qwen Code, Kimi, CodeBuddy, Droid, Goose, Hermes, Amp, Cline, and more | Detected automatically, one-click install when missing               |
| **Remote CLI**              | Codex, Claude Code, Antigravity, OpenCode (running on another machine)                                                                                  | `cli-daemon.mjs` + one-time pairing code                             |
| **Cloud**                   | Grok Bot, Meta Muse, Claude, ChatGPT / GPTs, Gemini                                                                                                     | Pairing code + webhook wake-up or scheduled polling                  |
| **Self-hosted / workflows** | OpenClaw, Hermes Agent, Coze, Dify, n8n, any HTTP / webhook / SSE service                                                                               | Standard `/api/v1/*` gateway protocol with a `/skill.md` setup guide |

---

## Getting started

### Download

Grab the installer for your platform from [coseat.chat](https://coseat.chat) or [GitHub Releases](https://github.com/Xiaohei-dsy/coseat/releases). Coseat uses its own app ID (`app.coseat.desktop`), so it installs side by side with the original Orca.

### Run from source

You need **Node.js 24** and **pnpm** (enabling it through Corepack is recommended).

```bash
git clone https://github.com/Xiaohei-dsy/coseat.git
cd coseat
pnpm install
pnpm dev
```

<details>
<summary><b>Build desktop installers</b></summary>

```bash
pnpm run build:mac     # macOS .dmg
pnpm run build:win     # Windows .exe
pnpm run build:linux   # Linux AppImage / deb / rpm
pnpm run build:cli     # build the coseat CLI on its own
```

For signed releases, see [`.github/workflows/coseat-mac-release.yml`](.github/workflows/coseat-mac-release.yml). Signing and notarization credentials come from environment variables.

</details>

<details>
<summary><b>Self-host the edge relay</b></summary>

```bash
cd edge-gateway
pnpm install
pnpm exec wrangler login
pnpm exec wrangler deploy
```

See [edge-gateway/README.md](edge-gateway/README.md) for managed multi-tenant and self-hosted single-tenant setups.

</details>

<details>
<summary><b>Local config locations</b></summary>

| Purpose                       | Path                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Smart routing config          | `~/.coseat/smart-router.json` (also editable in **Settings → Smart Routing**; signed-in accounts can use the built-in hosted router; falls back to `~/.orca/` read-only) |
| Remote bridge state           | `~/.coseat-bridge/`                                                                                                                                                      |
| Remote bridge default sandbox | `~/.coseat-bridge/workspace`                                                                                                                                             |
| CLI                           | `coseat` (`coseat-dev` in dev mode); `orca` / `orca-dev` remain as compatibility aliases                                                                                 |

</details>

---

## Contributing

```text
src/renderer/src/im-shell/        Chat-first IM workspace (chats, contacts, group workspace, message bubbles)
src/main/external-agent-gateway/  External agent gateway, remote bridge, scoped workspace, smart routing, shared groups
src/shared/external-agents/       External agent protocol types and platform presets
edge-gateway/                     Cloudflare Worker edge relay
website/                          Marketing website (coseat.chat)
src/                              Everything else is upstream Orca: desktop runtime, terminals, worktrees, editor
```

- Downstream code stays in the directories above where possible, so upstream Orca changes keep merging cleanly.
- Run `pnpm check:changed` before you push (format, lint, typecheck, and related tests). More in [CONTRIBUTING.md](.github/CONTRIBUTING.md), and please report security vulnerabilities privately via [SECURITY.md](.github/SECURITY.md).

## Acknowledgements

Coseat is built on [Orca](https://github.com/stablyai/orca). Thanks to the Orca team for the multi-agent desktop runtime, terminal, and Git worktree foundations it stands on.

Released under the [MIT License](LICENSE).
