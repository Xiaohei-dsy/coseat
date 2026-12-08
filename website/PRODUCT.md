# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS, no build step. Deployed as Cloudflare Workers static assets (`coseat.chat` / `www.coseat.chat`, same ecosystem as `edge-gateway/`). Portable to Caddy `file_server` on the Singapore box if needed.

## Users

Developers and technical power users on macOS who run multiple AI coding agents (Claude Code, Codex, Gemini…) or cloud bots, collaborate with teammates, and want both a chat-first multi-agent IM and a full parallel-worktree developer workbench in one desktop app. Chinese-speaking first, English second.

## Product Purpose

Coseat unifies two spaces in one window (toggled via `⌘⇧D` / left nav rail):

1. **Chat & Collaboration**: Add local CLIs, remote machine agents, cloud bots, and real human teammates as contacts; run group chats with smart routing, sequential relays, multi-topic strips, and hybrid human+AI cloud groups.
2. **Projects Workbench (full Orca developer mode)**: Parallel Git worktrees and plain folder workspaces, split terminals / structured chats / Monaco editor, inline diff annotations & Git/PR review, embedded browser with element selection, SSH remote hosts, GitHub/Linear tasks, scheduled automations, and the `coseat` CLI.

Success for the site: a visitor understands both the chat-first collaboration layer and the full Projects developer workbench, and downloads the signed, notarized macOS build.

## Positioning

Not just an AI chat client and not just a terminal multiplexer: one window where you plan and delegate in a Feishu/WeChat-style group chat (with both AI assistants and human teammates), then hit `⌘⇧D` to drop straight into a full parallel-worktree developer IDE.

## Capabilities and Constraints

- macOS build signed with Developer ID and notarized. Min macOS 13.4. Artifacts: `coseat-macos-arm64.dmg`, `coseat-macos-x64.dmg` on GitHub Releases `Xiaohei-dsy/coseat`.
- Windows / Linux builds exist; linked via GitHub Releases only.
- Pure local chats, local assistants, and the Projects workbench work without sign-in; signing in unlocks friends/1v1 DM, hybrid human+AI cloud groups, and hosted smart routing.
- Built on Orca (MIT); independent app ID (`app.coseat.desktop`) so it coexists with upstream Orca.
- Domain: `coseat.chat` (`api.`, `admin.`, `relay.` subdomains in use).
- Do NOT pitch built-in example groups as a selling point (per user direction).

## Brand Commitments

Name "Coseat". App icon: periwinkle speech-bubble C inside a white C on near-black navy (`resources/build/icon.png`). Warm paper-and-ink aesthetic contrasting with Orca's dark developer site, paired with deep-night technical bands for the Projects workbench and permissions ladder.

## Evidence on Hand

Real Coseat screenshots in `docs/assets/coseat/` (zh/en): `eng-drawer` (sequential relay + drawer) and `hub` (22 local CLI assistant hub). Numbers in the hero demo chat come from a realistic payment-incident scenario labelled as an example. No testimonials, user counts, pricing, or press exist; do not invent them.

## Product Principles

1. Show both halves of Coseat: group chat collaboration AND the Projects developer workbench (`⌘⇧D`).
2. Prove mechanisms interactively and with real product screenshots, not vague slogans.
3. Download is always one click away.
