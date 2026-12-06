# Coseat External Agent Edge Gateway (Cloudflare Worker + Durable Object)

独立公网边缘中继，用于将运行在云端的个人助手（**Grok Bot**、**Meta Muse**、**ChatGPT**、**Claude**、**Dify**、**n8n** 等）或跨机器远程 CLI 助手安全桥接到位于 NAT 后的本机 Coseat 桌面端，支持原生 Edge SSE、在线状态同步以及笔记本休眠期间的离线暂存与醒来自动回放。

支持两种运行模式（通过 `wrangler.jsonc` 的 `vars.RELAY_MODE` 控制）：

- **`managed`（多租户官方托管模式，默认）**：每台桌面端首次建连时自动生成高熵 `workspaceId`（`ws_...`）与 256-bit 密钥并通过 `Authorization: Bearer` 首次认领锁定（TOFU），防止跨用户顶号劫持；支持通过 `CLOUD_AUTH_JWT_SECRET` 在 Worker 入口无状态校验 Coseat 登录 JWT（未登录请求直接 `401` 拦截，零 Durable Object 创建与计费）；内置 5 MiB 请求体上限、7 天离线缓存过期、SSE 并发上限、未鉴权公开入口限流及 `DELETE /tunnel/:workspaceId` 墓碑吊销（`410 Gone`）。
- **`single-tenant`（个人自建单租户模式）**：通过 `wrangler secret put TUNNEL_SECRET` 绑定个人专属密钥，兼容旧版自定义中继客户端。

## 一、官方多租户托管部署（`RELAY_MODE = "managed"`）

```bash
cd edge-gateway
pnpm install
pnpm exec wrangler login
pnpm exec wrangler deploy
```

部署完成后，验证健康检查返回 `"mode": "managed"`：

```bash
curl https://coseat-external-agent-gateway.<your-subdomain>.workers.dev/health
```

### 启用强制 Coseat Cloud 登录鉴权与防刷建议（官方托管强烈推荐）

默认不配置 `CLOUD_AUTH_JWT_SECRET` 时，任何持有高熵 `ws_...` 与 32+ 位密钥的客户端均可首次认领工作空间（方便开源用户自建）。公网官方托管实例强烈建议配置与 Coseat Cloud 服务一致的 HS256 签名密钥：

```bash
cd edge-gateway
pnpm exec wrangler secret put CLOUD_AUTH_JWT_SECRET
```

配置后：

- 所有 `/tunnel/:workspaceId` 握手与吊销请求必须在 Worker 入口携带有效的 `X-Coseat-Cloud-Token` JWT，缺失或过期直接返回 `401`，不会创建任何 Durable Object。
- 每个工作空间首次认领时自动绑定账号归属，跨账号访问同一 `workspaceId` 将被 `403` 拒绝。
- 轮换 Coseat Cloud `JWT_SECRET` 时，请同步执行 `wrangler secret put CLOUD_AUTH_JWT_SECRET`；如需紧急关闭校验，执行 `wrangler secret delete CLOUD_AUTH_JWT_SECRET` 即可立即生效。
- 建议同时在 Cloudflare Dashboard 为 `/tunnel/*` 配置 WAF 按源 IP 限流规则，并开启 Workers / Durable Objects 用量告警。

桌面端可通过默认内置地址或环境变量 `COSEAT_MANAGED_RELAY_URL` 指向该 Worker 域名，用户无需填写任何参数即可开箱即用。

## 二、个人自建单租户部署（`RELAY_MODE = "single-tenant"`）

如果你希望完全使用自己的 Cloudflare 账号隔离运行：

```bash
cd edge-gateway
pnpm install
pnpm exec wrangler login
pnpm exec wrangler secret put TUNNEL_SECRET   # 输入一段自定义高强度密钥
pnpm exec wrangler deploy --var RELAY_MODE:single-tenant
```

部署完成后，记下输出的 Worker 域名（例如 `https://coseat-external-agent-gateway.<your-subdomain>.workers.dev`），打开 Coseat IM 壳层的 **「添加助手 → 远程助手 → 中继设置 → 自建中继」**（或 **「设置 → 外部助手网关」**）填入：

- **Worker 域名**：上述 Worker 地址
- **Workspace ID**：任意简短标识（如 `my-mac`）
- **Tunnel Secret**：刚才设置的 `TUNNEL_SECRET`

## 三、更新微信交流群二维码（`https://relay.coseat.chat/wechat`）

该 Worker 同时通过 `assets.directory = "./public"` 托管微信交流群静态落地页（`/wechat`）。当普通微信群二维码每 7 天过期时，客户端无需重新发版，只需：

1. 用最新的微信群二维码替换 `edge-gateway/public/wechat/group-qr.jpg`
2. 在 `edge-gateway/` 目录执行发布（保留现有线上变量）：

```bash
cd edge-gateway
pnpm exec wrangler deploy --keep-vars
```
