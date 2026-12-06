# Downstream SDD Workflow Rule (OpenSpec)

This repository (`main`) uses **OpenSpec Spec-Driven Development (SDD)** locally for feature and architectural changes (`openspec/` is gitignored and kept local-only).

- **Spec-First**: Before implementing any new feature, architectural change, or multi-file refactor, create or update an OpenSpec change under `openspec/changes/<change-name>/` (`proposal.md`, `specs/`, `design.md`, `tasks.md`) using the `.agents/skills/openspec-*` skills (e.g. `openspec-propose`, `openspec-apply-change`, `openspec-archive-change`) and wait for user approval before writing production code.
- **Small Fixes**: Trivial one-line bug fixes, typos, or pure research/questions do not require a full OpenSpec change unless the user asks for one.
- **Language**: Write OpenSpec artifacts in Simplified Chinese while keeping OpenSpec structural headings and `SHALL`/`MUST` requirement keywords in English (per `openspec/config.yaml`).
- **Upstream Hygiene**: Keep downstream code isolated in `src/renderer/src/im-shell/` and `src/main/external-agent-gateway/` and avoid editing upstream `AGENTS.md` or unrelated upstream files.
