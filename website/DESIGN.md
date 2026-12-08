# Coseat Website Design System

Warm, chat-first paper-and-ink editorial system built to contrast with dark terminal-centric developer sites while echoing Coseat's periwinkle-and-night app icon.

## Palette

| Role            | Token                              | Value                 | Notes                                      |
| --------------- | ---------------------------------- | --------------------- | ------------------------------------------ |
| Ground          | `--paper`                          | `#f4efe4`             | Warm paper base for primary sections       |
| Secondary band  | `--paper-2`                        | `#ebe3d2`             | Elevated warm band (reply-modes section)   |
| Surface         | `--card`                           | `#fffdf8`             | Chat canvas, mode panel, screenshot frames |
| Primary ink     | `--ink`                            | `#161a2b`             | Headings, primary buttons, body copy       |
| Secondary ink   | `--ink-2`                          | `#3d4257`             | Lede copy, descriptions                    |
| Muted ink       | `--muted`                          | `#565a6e`             | Captions, metadata (≥4.5:1 on `--paper-2`) |
| Divider         | `--line`                           | `#d9cfba`             | Hairlines and pill borders                 |
| Brand accent    | `--brand`                          | `#5563e6`             | Periwinkle drawn from Coseat app icon      |
| Brand ink       | `--brand-ink`                      | `#3a46c2`             | Text links, hover fills, mention pills     |
| Brand tint      | `--brand-soft`                     | `#dfe3ff`             | User chat bubbles, active routing badge    |
| Night band      | `--night`                          | `#12141c`             | Permissions ladder, closing CTA, footer    |
| Night surface   | `--night-2`                        | `#1d2130`             | Base permission step (`none`)              |
| Night secondary | `--night-muted` / `--night-subtle` | `#b8bed9` / `#9da4c4` | Indigo-tinted light ink on night bands     |

### Assistant Identity Colors

- You: `--a-you` (`#161a2b`)
- Gemini: `--a-gemini` (`#2f6fe4`)
- Codex: `--a-codex` (`#0f7a5f`)
- Claude Code: `--a-claude` (`#b64e2d`)
- Grok: `--a-grok` (`#4a4a52`)

## Typography

- **Display**: `'Literata'` (self-hosted `700` WOFF2 in `public/assets/fonts/`) paired with `'Songti SC'`, `'Noto Serif SC'`, `'Source Han Serif SC'`, `'STZhongsong'`, `'STSong'`, `serif`.
- **UI / Body**: `-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif` at `17px / 1.7` (`16px` on `<720px`).
- **Code / Paths**: `ui-monospace, 'SF Mono', Menlo, Consolas, monospace` with `tabular-nums` on version tags and chat logs.

## Components & Rhythm

- **First viewport**: Split grid (`5fr / 6fr`) with serif display headline + macOS Developer ID download CTA on the left, live seeded multi-assistant group chat demonstration on the right.
- **Band cadence**: Paper (`hero`, `shift` with two-space pillar split) → Warm tan (`modes`) → Paper (`relay`) → Warm tan (`collab` human+AI groups & topics) → Deep night (`workbench` interactive Projects / Orca developer mode) → Paper (`seats` + unified Assistant Hub screenshot) → Deep night (`safety` 4-step ascending permission ladder) → Paper (`faq`) → Deep night (`close`, `footer`).
- **Elevation**: Soft directional neutral shadows (`--shadow`, `--shadow-lg`) without simultaneous outer borders on elevated cards.
- **Accessibility**: WCAG AA contrast across all states, skip link, keyboard arrow navigation on tablists (`modes`, `gallery`), and `prefers-reduced-motion: reduce` static fallback for the chat animation.
