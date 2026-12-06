# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS, no build step. Deployed as Cloudflare Workers static assets (same ecosystem as `edge-gateway/`, `relay.coseat.chat`). Portable to Caddy `file_server` on the Singapore box if needed. Chosen by agent on the user's delegation; user asked for advice and accepted this direction.

## Users

Developers and technical power users on macOS who already run one or more AI CLI agents (Claude Code, Codex, Gemini…) or cloud bots, and want them to collaborate instead of juggling separate terminals. Chinese-speaking first, English second.

## Product Purpose

Coseat is a chat-first desktop app: AI assistants are contacts, you put them in a group, say one sentence, and Coseat routes who answers and in what order, with outputs landing in the group's shared folder. Success for the site: a visitor understands the mechanism in one viewport and downloads the signed, notarized macOS build.

## Positioning

Multi-agent collaboration shaped as an IM (Feishu / WeChat-like), not a terminal multiplexer. Three reply modes (all / only when @ / smart routing), sequential relays when several assistants are @-mentioned, local + remote + cloud agents in the same group, per group × assistant permissions.

## Capabilities and Constraints

- macOS build signed with Developer ID and notarized (user confirmed Apple Developer account). Min macOS 13.4. Artifacts: `coseat-macos-arm64.dmg`, `coseat-macos-x64.dmg` on GitHub Releases `Xiaohei-dsy/coseat`.
- Windows / Linux builds exist; linked via GitHub Releases only.
- No sign-in required on first launch; three built-in example groups.
- Built on Orca (MIT); developer workbench (terminal, worktree, editor, diff review) still available.
- Domain: `coseat.chat` (api., admin., relay. subdomains already in use).

## Brand Commitments

Name "Coseat". App icon: periwinkle speech-bubble C inside a white C on near-black navy (`resources/build/icon.png`). Must not copy Orca's site.

## Evidence on Hand

Real screenshots in `docs/assets/coseat/` (zh/en): ecommerce, stock, eng-drawer, hub. Numbers in demo chats come from the app's built-in example groups and are labelled as examples. No testimonials, user counts, pricing or press exist; do not invent them.

## Product Principles

1. Show the group chat working, don't describe it.
2. Honest: examples are labelled as examples.
3. Download is always one click away.
