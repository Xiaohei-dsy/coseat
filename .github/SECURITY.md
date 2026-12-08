# Security Policy

## Reporting a Vulnerability

**Please do not report exploitable security vulnerabilities through public GitHub issues, pull requests, or discussions.**

Report them privately through either channel:

- **GitHub Private Security Advisory (recommended)**: [Security → Report a vulnerability](https://github.com/Xiaohei-dsy/coseat/security/advisories/new)
- **Email**: `shaoyudai98@gmail.com`

Only you and the maintainers can see private reports.

Reserve private security reports for real trust-boundary vulnerabilities where public disclosure would put users at risk before a fix ships. For defense-in-depth hardening ideas, UX/privacy tweaks, or ordinary bugs without an attacker, please open a normal public issue or pull request.

### What to Include

- The affected component (desktop app, IM workspace, external agent gateway `/api/v1/*`, scoped group workspace / MCP, remote CLI bridge `cli-daemon.mjs`, Cloudflare edge relay `edge-gateway`, CLI, or upstream Orca runtime)
- Exact Coseat version or commit hash and operating system
- A minimal, reproducible proof of concept verified against the latest release or `main`
- The trust boundary crossed: who the attacker is, what access they start with, and what unauthorized capability they gain

## Threat Model & Scope

Coseat is a local-first collaborative AI workspace built on Orca. It intentionally executes local coding CLIs, terminals, and Git with the local OS user's permissions, and bridges remote/cloud assistants only when explicitly paired and authorized per group.

### In Scope

Real trust-boundary crossings on a properly configured installation:

- **Workspace permission & path isolation bypasses**: an external or remote assistant escaping a group's scoped workspace (`none` / `readonly` / `propose` / `direct`), bypassing symlink containment, or reading blocked sensitive files (e.g. `.env`, private keys)
- **Credential & token leaks**: Coseat session tokens, pairing tokens, tunnel secrets, or local provider/Git/MCP credentials leaking to an unauthorized process, web page, or remote party
- **Privilege / IPC / RPC boundary bypasses**: untrusted web/markdown content, deep links, or paired assistants gaining capabilities outside their grant
- **Injection from untrusted input**: command, argument, or path injection triggered by messages, filenames, repository content, webhooks, or deep links
- **Unauthenticated access**: accessing local gateway endpoints, edge relay workspaces, or cloud APIs without valid authorization

### Out of Scope

- **Same-user local execution**: anything requiring code execution as the same local OS user (reading owner-only `0600` local files, invoking the local `coseat` CLI, or running repository-local `.git/hooks`)
- **Third-party software**: vulnerabilities inside third-party AI CLIs, cloud bot platforms, or upstream dependencies unless Coseat's integration makes them worse
- **Non-security bugs**: crashes without exploitability or general feature requests

## Supported Versions & Disclosure

- **Supported versions**: Security fixes land on `main` and ship in the next release.
- **No bug bounty**: Coseat does not currently run a paid bug bounty program.
- **Disclosure**: Please allow a reasonable window to ship a fix before publishing exploit details. Once fixed, we are happy to credit reporters in the release notes or advisory if requested.

## Code Signing Policy

- **Build provenance**: Official release binaries are built exclusively by public GitHub Actions workflows (`.github/workflows/coseat-mac-release.yml`) from tagged commits on GitHub-hosted runners, never from developer laptops.
- **macOS**: Official macOS installers (`coseat-macos-arm64.dmg`, `coseat-macos-x64.dmg`) are signed with an Apple Developer ID Application certificate and notarized by Apple.
- **Windows**: Official Windows installers (`coseat-windows-setup.exe`) are built on GitHub-hosted `windows-2022` runners. Free open-source Windows code signing is being onboarded with [SignPath.io](https://signpath.io/) / [SignPath Foundation](https://signpath.org/); once enabled, signed Windows releases will be signed exclusively through SignPath from verified GitHub Actions artifacts with mandatory MFA for all committers, reviewers, and approvers.
- **Team roles**: Repository maintainers (`@Xiaohei-dsy`) act as committers/reviewers and release approvers, with multi-factor authentication (MFA) enforced on GitHub and signing accounts.
