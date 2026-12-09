# Contributing to Coseat

Thanks for contributing to Coseat!

Found a security vulnerability? Do not open a public issue or PR; report it privately as described in [`SECURITY.md`](https://github.com/Xiaohei-dsy/coseat/blob/main/.github/SECURITY.md).

## Local Setup

Install Node 24, the pnpm version in `packageManager` in [`package.json`](https://github.com/Xiaohei-dsy/coseat/blob/main/package.json), and the Bun version in [`config/.bun-version`](https://github.com/Xiaohei-dsy/coseat/blob/main/config/.bun-version). `pnpm install` compiles native modules, so you also need a C++ toolchain and Python 3 (Xcode Command Line Tools on macOS, Visual Studio Build Tools on Windows, `build-essential` and Electron's libraries on Linux).

```bash
pnpm install
pnpm -C mobile install --frozen-lockfile   # mobile/ has its own lockfile; build and lint need it
pnpm dev
```

`pnpm dev` in a linked Git worktree uses its own profile and ports, so instances in different worktrees run side by side.

See [`docs/development.md`](https://github.com/Xiaohei-dsy/coseat/blob/main/docs/development.md) for per-OS packages, Corepack and Windows notes, dev profiles and seeding, cross-architecture and Linux (Docker) builds, and troubleshooting.

## Branch Naming

Use a clear, descriptive branch name that reflects the change, such as `fix/group-mention-routing`, `feat/linux-appimage-release`, or `chore/update-contributor-guide`. Avoid vague names like `test`, `misc`, or `changes`.

## Code Guidelines

- Keep changes scoped to a clear user-facing improvement, bug fix, or refactor.
- Keep Coseat-specific IM workspace and external gateway features isolated in `src/renderer/src/im-shell/` and `src/main/external-agent-gateway/` where possible to stay friendly with upstream Orca merges.
- Coseat targets macOS, Windows, and Linux. Guard platform-specific code with runtime checks, use `CmdOrCtrl` in Electron menu accelerators, show `⌘`/`⇧` labels on macOS and `Ctrl+`/`Shift+` elsewhere, and build paths with `path.join`. See [cross-platform support](https://github.com/Xiaohei-dsy/coseat/blob/main/docs/agents-md-refs/cross-platform-support.md).
- Coseat must work against local repositories, plain folder workspaces, remote servers, and SSH worktrees. Do not assume a process, file, credential, shell, or network path exists only on the local machine.
- Keep generic behavior provider-neutral across CLI agents, integrations, and git providers; guard integration-specific logic behind explicit checks.
- Follow existing architecture, avoid unnecessary work in hot paths, clean up owned resources, and use concrete module names.
- For UI work, follow [`docs/STYLEGUIDE.md`](https://github.com/Xiaohei-dsy/coseat/blob/main/docs/STYLEGUIDE.md) and verify behavior across platforms and light/dark mode.

### Type Declarations: Prefer `.ts` Over `.d.ts`

Put project-owned types in `.ts` files. `.d.ts` is reserved for ambient shims (e.g., `env.d.ts`). `skipLibCheck: true` applies to our own `.d.ts` files too, so an unresolved type reference there silently becomes `any`. CI enforces this for `src/preload/` and `src/shared/`.

## Checks Before Opening a PR

Run the changed-files gate or full checks before opening a PR:

```bash
pnpm check:changed
```

Or run individual checks directly:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

For faster repeat typechecks use `pnpm tc` (or `pnpm tc:node`, `pnpm tc:web`, `pnpm tc:cli`); run `pnpm tc:node` after editing shared tests.

Tests are the exception: add one only for logic where a silent regression is costly (parsers, security boundaries, data integrity, concurrency invariants), never for UI behavior or wiring; see [test anti-patterns](https://github.com/Xiaohei-dsy/coseat/blob/main/docs/agents-md-refs/test-antipatterns.md). If your change affects UI or interaction behavior, verify it on the platforms it could impact.

### Targeting Local Tests

Use `pnpm test`, not raw `vitest`: only it keeps the transform cache that makes repeat runs fast.

```bash
pnpm test src/main/external-agent-gateway/edge-tunnel-client.test.ts --maxWorkers=2
pnpm test:changed src/main/external-agent-gateway --maxWorkers=2   # staged, unstaged, and untracked changes
pnpm test --changed=origin/main --maxWorkers=2                     # also commits since the merge base
```

Affected tests follow Vitest's static import graph, so run suites explicitly for dynamic imports, fixtures, or subprocess inputs.

## Pull Requests

Fill in [`.github/pull_request_template.md`](https://github.com/Xiaohei-dsy/coseat/blob/main/.github/pull_request_template.md) with a clear summary of what changed and why, before/after screenshots or recordings for any UI change (using seeded/mock data only), how you tested it, and any risk or performance impact. Keep each PR small and focused on one topic.

Version bumps, tags, and releases are maintainer-managed. Do not include release version changes unless a maintainer asks. Maintainers publish desktop releases with the [Coseat Desktop Release](https://github.com/Xiaohei-dsy/coseat/actions/workflows/coseat-mac-release.yml) workflow.

## Getting Help

Open a [GitHub Issue](https://github.com/Xiaohei-dsy/coseat/issues/new/choose) for bugs, questions, and feature requests, or visit [coseat.chat](https://coseat.chat).
