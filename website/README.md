# Coseat Website

Coseat 官网（`https://coseat.chat`），零构建纯静态站点（HTML + CSS + 原生 JS + 自托管 WebP 截图与字体）。

## 本地预览

```bash
python3 -m http.server 4173 -d website/public
# 打开 http://127.0.0.1:4173
```

## 部署方式一：Cloudflare Workers Static Assets（推荐，与 `edge-gateway` 同生态）

无需消耗阿里云服务器带宽，全球边缘缓存、自动 HTTPS。

```bash
cd website
npx wrangler login
npx wrangler deploy
```

`website/wrangler.jsonc` 已绑定自定义域名 `coseat.chat` 和 `www.coseat.chat`，部署后 Cloudflare 会自动维护 DNS 解析与 HTTPS 证书。

## 部署方式二：通过 Caddy 静态托管

如果使用自有服务器部署，只需把 `website/public` 同步到服务器（如 `/srv/coseat-website`），在 `Caddyfile` 中追加：

```caddyfile
coseat.chat {
	root * /srv/coseat-website
	encode zstd gzip
	header /assets/* Cache-Control "public, max-age=31536000, immutable"
	handle_errors {
		@404 expression {err.status_code} == 404
		rewrite @404 /404.html
		file_server
	}
	file_server
}

www.coseat.chat {
	redir https://coseat.chat{uri} permanent
}
```

## 下载链接说明

页面默认指向 Cloudflare R2 自定义域名（`dl.coseat.chat`）托管的最新安装包：

- macOS Apple Silicon：`https://dl.coseat.chat/latest/coseat-macos-arm64.dmg`
- macOS Intel：`https://dl.coseat.chat/latest/coseat-macos-x64.dmg`
- Windows x64：`https://dl.coseat.chat/latest/coseat-windows-setup.exe`
- Linux：`https://github.com/Xiaohei-dsy/coseat/releases`（点击提示正在支持中并引导至 GitHub）

同时会在客户端异步请求 GitHub Releases API，在下载区域自动展示最新版本号标签。
