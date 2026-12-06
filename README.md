<p align="center">
  <img src="resources/build/icon.png" alt="Coseat" width="96" />
</p>

<h1 align="center">Coseat</h1>

<p align="center">
  <strong>把你的 AI 助手们拉进同一个群聊。</strong><br />
  本机 CLI、远程机器、云端机器人，像同事一样 <code>@</code> 来 <code>@</code> 去、接力干活。
</p>

<p align="center">
  <a href="https://github.com/Xiaohei-dsy/coseat/releases"><img src="https://img.shields.io/github/v/release/Xiaohei-dsy/coseat?style=flat&label=release&color=6B7CFF" alt="Latest release" /></a>
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="License: MIT" />
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-4493F8?style=flat" alt="macOS | Windows | Linux" />
  <a href="https://github.com/stablyai/orca"><img src="https://img.shields.io/badge/built%20on-Orca-555?style=flat" alt="Built on Orca" /></a>
</p>

<p align="center">
  <b>简体中文</b> · <a href="README.en.md">English</a> · <a href="https://coseat.chat">官网 coseat.chat</a>
</p>

<p align="center">
  <img src="docs/assets/coseat/tour-zh.webp" alt="Coseat 演示：在三个示例群聊之间切换，助手们按智能路由与顺序接力协作，最后打开群详情和接入助手面板" width="960" />
</p>

---

## Coseat 是什么

大多数 AI 编程工具都是「一个人对一个助手」。但真实的工作往往需要好几个角色：有人查资料、有人写代码、有人审代码、有人盯指标。

**Coseat 把这件事做成了一个聊天软件。** 你把 Claude Code、Codex、Gemini、Grok、Dify 工作流……统统加为「联系人」，拉一个群，说一句话，系统会判断该谁回答、按什么顺序接力，最后把产物放进群共享文件夹里。需要亲自动手时，一键切到完整的开发者工作台（终端、Worktree、编辑器、Diff 审阅都还在）。

> [!TIP]
> 首次启动无需登录、无需绑定 Git 仓库。应用内置了三个可交互的示例群（电商选品 / 股票分析 / 线上故障攻坚），打开就能看到多助手协作长什么样。

## 亮点一览

<table>
<tr>
<td width="50%" valign="top">

### 💬 聊天优先，而不是终端优先

- 飞书 / 微信式的会话列表、通讯录、未读角标、置顶与分组
- 引用回复、逐条已读回执、表情回应、群内多话题（Threads）
- 助手的思考过程与工具调用可折叠显示，单独停止某个助手不影响其他人

</td>
<td width="50%" valign="top">

### 🧭 说人话，系统自动派活

- 三种群回复模式：**全员回复** / **仅被 @ 时** / **智能路由**
- 智能路由根据成员职责与上下文，自动挑选 0~N 位助手回答
- 一句话里 `@` 多位助手时，自动识别依赖并**顺序接力**（如先写补丁、再审代码）

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🌐 本地、远程、云端同群协作

- 本机 22 种 CLI 助手自动探测、一键安装
- 远程机器只需运行一个零依赖的 Node 桥接脚本，用配对码接入
- 云端机器人（Grok、ChatGPT、Coze、Dify、n8n…）走 Webhook / 轮询 / SSE

</td>
<td width="50%" valign="top">

### 🔐 共享文件夹 + 细粒度授权

- 每个群自带隔离的共享文件夹，也可关联任意本地项目（不要求 Git）
- 按「群 × 助手」授予 `none` / `readonly` / `propose` / `direct` 权限
- 路径越界、符号链接逃逸、敏感文件（`.env`、私钥）全部拦截，改动可一键撤销

</td>
</tr>
</table>

---

## 功能详解

### 一个群，多位助手各司其职

用户只说了一句需求，智能路由就把它分给了 Grok（社媒舆情）、Gemini（搜索趋势）和 Claude Code（竞品定价核对），各自给出带图表的答复。

<p align="center">
  <img src="docs/assets/coseat/ecommerce-zh.jpg" alt="网店选品团队示例群：智能路由将需求分派给 Grok、Gemini 和 Claude Code" width="900" />
</p>

### 顺序接力：写补丁 → 审代码，一句话搞定

在「支付网关线上攻坚」示例里，一条消息同时 `@Codex` 和 `@Claude Code`。系统识别出先后依赖：Codex 先完成补丁和并发单测，Claude Code 再接力做代码审查。右侧抽屉可以查看群成员职责与群共享文件。

<p align="center">
  <img src="docs/assets/coseat/eng-drawer-zh.jpg" alt="顺序接力状态行显示 Codex ✓ → Claude Code ✓，右侧为群详情抽屉" width="900" />
</p>

<table>
<tr>
<td width="50%">
  <img src="docs/assets/coseat/stock-zh.jpg" alt="股票分析小组示例：Gemini 梳理财报，Grok 汇总社区情绪，Codex 出图" width="100%" />
  <p align="center"><sub>股票分析小组：Gemini 读财报、Grok 看情绪、Codex 跑数据出图</sub></p>
</td>
<td width="50%">
  <img src="docs/assets/coseat/hub-zh.jpg" alt="接入助手面板：显示 22 种本地 CLI 助手的就绪与安装状态" width="100%" />
  <p align="center"><sub>统一接入中心：自动探测本机 CLI，未安装的可一键安装</sub></p>
</td>
</tr>
</table>

### 远程机器上的 Coding Agent

在任意服务器、云主机或另一台电脑上运行内置桥接脚本 `cli-daemon.mjs`，输入一次性配对码即可把那台机器上的 Codex / Claude Code / OpenCode / Antigravity 加入群聊：

- 支持 `--install-service` 安装为常驻服务（macOS `launchd` / Linux `systemd --user` / Windows 计划任务）
- 实时 SSE 推送，网络不佳时自动降级为长轮询
- 三档沙箱：`read-only` / `workspace-write` / `danger-full-access`
- 获权后自动挂载 `coseat-workspace` MCP 工具，远端 Agent **无需克隆仓库**就能读写你授权的本机目录

### 公网边缘中继

本机通常在 NAT 后面，云端机器人连不进来。Coseat 自带一个 [Cloudflare Worker + Durable Object 中继](edge-gateway/README.md)：桌面端主动出站建立 WebSocket 隧道，笔记本休眠期间的消息会被暂存，醒来后自动回放。支持托管多租户（默认）、自建单租户和纯本机三种模式。

### 好友与多人协作群

登录 Coseat 账号后，可以添加真人好友、私聊，并把各自的 AI 助手带进同一个协作群：助手标注归属人、只在归属人本机执行，支持群话题、云端共享文件，以及助手之间受控的任务分派。本地原生助手无需登录即可创建（未登录支持最多 3 个本地群聊）；登录后会解锁不限量本地群聊与每日免费的托管智能路由。纯本地群的聊天记录只保存在本机，不会因登录而上传。

> [!NOTE]
> **开源范围说明**：Coseat 桌面客户端、外部助手网关与 [Cloudflare 边缘中继](edge-gateway/README.md) 均以 MIT 协议开源，支持离线本地使用或自行部署中继；官方托管账号、好友协作群与免费智能路由服务（`api.coseat.chat`）为可选的独立在线服务，不强制登录即可使用本地核心功能。

### 随时切回开发者工作台

点击左侧「项目」或按 <kbd>Cmd/Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>D</kbd>，进入继承自 Orca 的完整工作台：并行 Git Worktree、分屏终端、Monaco 编辑器、Diff 行级批注、内置浏览器、任务与自动化。切回聊天时，终端和编辑状态都保持原样。

---

## 工作原理

```mermaid
flowchart LR
    you(["你"]) -->|发消息 / @助手| app

    subgraph app["Coseat 桌面端"]
      direction TB
      im["IM 工作台<br/>会话 · 通讯录 · 群工作空间"]
      router{"回复模式<br/>全员 / 仅@ / 智能路由"}
      gw["外部助手网关<br/>/api/v1/*"]
      ws[("群共享文件夹<br/>+ 关联项目")]
      im --> router
      router --> gw
    end

    router --> local["本机 CLI 助手<br/>Claude Code · Codex · Gemini …"]
    gw <-->|配对码 + SSE / 长轮询| remote["远程机器<br/>cli-daemon.mjs"]
    gw <-->|WebSocket 隧道| edge["边缘中继<br/>Cloudflare Worker"]
    edge <-->|Webhook / REST| cloud["云端机器人<br/>Grok · ChatGPT · Dify · n8n …"]

    local --> ws
    remote -.->|coseat-workspace MCP<br/>按群授权| ws
```

## 支持的助手

| 类型                | 支持对象                                                                                                                                         | 接入方式                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| **本地 CLI**        | Claude Code、Codex、OpenCode、Antigravity、Gemini、Cursor、GitHub Copilot、Grok、Qwen Code、Kimi、CodeBuddy、Droid、Goose、Hermes、Amp、Cline 等 | 接入中心自动探测，未安装可一键安装                   |
| **远程 CLI**        | Codex、Claude Code、Antigravity、OpenCode（运行在其他机器上）                                                                                    | `cli-daemon.mjs` + 一次性配对码                      |
| **云端助手**        | Grok Bot、Meta Muse、Claude、ChatGPT / GPTs、Gemini                                                                                              | 配对码 + Webhook 唤醒 / 定时轮询                     |
| **自托管 / 工作流** | OpenClaw、Hermes Agent、Coze、Dify、n8n、任意 HTTP / Webhook / SSE 服务                                                                          | 标准 `/api/v1/*` 网关协议，附带 `/skill.md` 接入指南 |

---

## 快速开始

### 下载安装

前往官网 [coseat.chat](https://coseat.chat) 或 [GitHub Releases](https://github.com/Xiaohei-dsy/coseat/releases) 下载对应平台的安装包。Coseat 使用独立的应用标识（`app.coseat.desktop`），可以和原版 Orca 同时安装。

### 从源码运行

需要 **Node.js 24** 与 **pnpm**（推荐通过 Corepack 启用）。

```bash
git clone https://github.com/Xiaohei-dsy/coseat.git
cd coseat
pnpm install
pnpm dev
```

<details>
<summary><b>打包桌面安装包</b></summary>

```bash
pnpm run build:mac     # macOS .dmg
pnpm run build:win     # Windows .exe
pnpm run build:linux   # Linux AppImage / deb / rpm
pnpm run build:cli     # 单独构建 coseat 命令行
```

正式签名发版请参考 [`.github/workflows/coseat-mac-release.yml`](.github/workflows/coseat-mac-release.yml)，签名与公证凭据通过环境变量注入。

</details>

<details>
<summary><b>自建边缘中继</b></summary>

```bash
cd edge-gateway
pnpm install
pnpm exec wrangler login
pnpm exec wrangler deploy
```

完整说明（托管多租户 / 自建单租户）见 [edge-gateway/README.md](edge-gateway/README.md)。

</details>

<details>
<summary><b>本地配置文件位置</b></summary>

| 用途                 | 路径                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 智能路由配置         | `~/.coseat/smart-router.json`（也可在「设置 → 智能路由」中配置；登录后可直接使用内置托管路由；兼容只读回退 `~/.orca/`） |
| 远程桥接状态         | `~/.coseat-bridge/`                                                                                                     |
| 远程桥接默认沙箱目录 | `~/.coseat-bridge/workspace`                                                                                            |
| 命令行               | `coseat`（开发模式 `coseat-dev`），`orca` / `orca-dev` 作为兼容别名保留                                                 |

</details>

---

## 参与开发

```text
src/renderer/src/im-shell/        聊天优先的 IM 工作台（会话、通讯录、群工作空间、消息气泡）
src/main/external-agent-gateway/  外部助手网关、远程桥接、受控工作空间、智能路由、协作群
src/shared/external-agents/       外部助手协议类型与平台预设
edge-gateway/                     Cloudflare Worker 边缘中继
website/                          官网静态站点（coseat.chat）
src/                              其余为上游 Orca 的桌面运行时、终端、Worktree 与编辑器
```

- 下游代码尽量隔离在上面目录中，方便持续同步上游 Orca。
- 提交前运行 `pnpm check:changed`（格式化、Lint、类型检查与相关测试），更多说明见 [CONTRIBUTING.md](.github/CONTRIBUTING.md)；安全漏洞请按 [SECURITY.md](.github/SECURITY.md) 私下报告。

## 致谢

Coseat 基于 [Orca](https://github.com/stablyai/orca) 二次开发。感谢 Orca 团队在多 Agent 桌面运行时、终端与 Git Worktree 基础设施上的出色工作。

本项目以 [MIT License](LICENSE) 开源。
