# 自架部署（Docker Compose）

本文說明如何以 Docker Compose 部署 EduLog 全端系統：Nginx 前端、Express API，以及 Self-hosted Supabase（Postgres、Auth、Realtime、Storage）。架構與流量路徑見 [frontend-api-bff.md](frontend-api-bff.md)，所有環境變數見 [environment.md](environment.md)。

## 系統需求

- Docker 與 Docker Compose v2 以上
- Git

## 1. 準備環境變數

```bash
cp .env.example .env
```

至少需要設定：

- Supabase 密鑰：`POSTGRES_PASSWORD`、`JWT_SECRET`、`ANON_KEY`、`SERVICE_ROLE_KEY` 等，正式環境務必全部重新產生。
- EduLog API：`EDULOG_COOKIE_SECRET`（至少 32 字元）、`EDULOG_WEB_BASE_URL`（瀏覽器使用的前端網址）、`EDULOG_ALLOWED_ORIGINS`（未設定時 production API 會拒絕啟動）。
- 映像檔版本：`EDULOG_IMAGE_TAG` 同時決定前端、API 與 Presidio 三個映像檔的 tag，可以填明確版本號（例如 `2.0.0-alpha.5`）、通道（`alpha`、`beta`、`rc`，追蹤該通道最新的預發布版本），或 `latest`（最新正式版）。正式版發布前預設為 `alpha`。舊的 `EDULOG_API_IMAGE` 已移除。
- 前端 Nginx：`EDULOG_PORT` / `EDULOG_HTTPS_PORT`、`EDULOG_HTTP_ENABLED` / `EDULOG_HTTPS_ENABLED` 與 `EDULOG_SSL_*`。原生 HTTPS 需掛載憑證（預設目錄 `./ssl`，可用 `EDULOG_SSL_DIR` 改變）。
- 瀏覽器擴充功能：`API_EXTENSION_ALLOWED_ORIGINS` 與 `EDULOG_FRAME_ANCESTORS`，詳見 [web-extension.md](web-extension.md)。自訂 `EDULOG_CSP_HEADER` 會完全取代預設 CSP，須自行在 `frame-ancestors` 列出擴充功能 origin。

瀏覽器不需要、也不會取得任何 Supabase URL 或金鑰；前端一律透過同源 `/api/*` 呼叫 Express。

## 2. 啟動

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

`docker-compose.prod.yml` 只公開前端 Nginx 的 port，API gateway（`api-gw`）、Auth、Realtime、Storage、Postgres 都不對外。前端、API 與 Presidio 的映像檔分別從 `ghcr.io/kenny1203520/edulog`、`edulog-api` 與 `edulog-presidio` 下載。若要從原始碼建置，加上 `-f docker-compose.build.yml` 並使用 `up -d --build`。

Presidio 映像檔內建 24 種語言，啟動時只載入 `EDULOG_PRESIDIO_LANGUAGES` 指定的語言（預設 `zh,en`）。要換語言，只需修改 `.env` 後執行 `docker compose up -d presidio-analyzer`，不必重新建置。

Supabase 元件對齊官方 self-hosted v0.8.4，但 Postgres 維持 15。API gateway 預設為 Envoy（服務名稱 `api-gw`，網路別名 `kong` / `envoy`）。以下 overlay 可依需求疊加（用法見各檔案開頭註解）：

- `supabase/docker-compose.caddy.yml` 或 `supabase/docker-compose.nginx.yml`：TLS 反向代理與 Studio 登入
- `supabase/docker-compose.kong.yml`：改用 Kong 取代 Envoy
- `supabase/docker-compose.logs.yml`：啟用 Logflare 與 Vector（Studio 日誌）
- `supabase/docker-compose.pg17.yml`：Postgres 17（新安裝，或執行 `supabase/utils/upgrade-pg17.sh` 升級後使用）

`supabase/docker-compose.envoy.yml` 已不再需要，保留成不做任何事的檔案，讓舊指令仍可執行。

## 3. 驗證

- 前端：`http://localhost:4173`（或 `EDULOG_PORT`）；啟用原生 HTTPS 時為 `https://localhost:4174`（或 `EDULOG_HTTPS_PORT`）。
- API 健康檢查：`http://localhost:4173/api/healthz`。

Supabase Studio 與 `/rest/v1/` 在標準 production 部署（不含 overlay）不對外。應用資料只能透過 EduLog 自己的 `/api/*` 存取。

加上 Caddy 或 nginx overlay 後，`PROXY_DOMAIN` 只轉送下列路由，Studio 本身仍需要帳號密碼：

| 路由 | 用途 |
| --- | --- |
| `/auth/v1/*`、`/.well-known/oauth-authorization-server/auth/v1` | 登入回呼、OAuth 伺服器與 SAML |
| `/storage/v1/*` | Studio 檔案管理的上傳與預覽；仍由 Storage 自行驗證權限 |

`/rest`、`/graphql`、`/realtime`、`/mcp` 與 `/sso` 一律回應 404，因此 Studio 的 Realtime Inspector 無法透過公開網域使用。若有外部整合原本直接呼叫這些路由，請改用 EduLog API。SAML 端點位於 `/auth/v1/sso/saml/*`，不受影響。

> **安全性：** 舊版 nginx overlay 搭配預設的 Envoy gateway，未登入者可用含反斜線的路徑繞過 Studio 登入，直接呼叫 Studio 的資料庫 API。使用 `supabase/docker-compose.nginx.yml` 的部署請儘快更新設定檔，並執行 `docker compose -f docker-compose.yml -f docker-compose.prod.yml -f supabase/docker-compose.nginx.yml up -d --force-recreate nginx`，同時檢查 nginx 存取記錄中是否有對 `/sso`、`/auth`、`/storage` 開頭且含反斜線的請求（nginx 記錄中顯示為 `\x5C`，也可能是 `%5C`）。

需要直接操作資料庫時，請在本機使用 `supabase/dev/docker-compose.dev.yml` 或另建只限本機的 override，不要在正式環境公開這些 port。

## 4. 更新與停止

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --remove-orphans
```

升級 Supabase 元件版本（例如從 2026 年 1 月的組合升到 `self-hosted/v0.8.4`）請依照 [supabase-upgrade.zh-TW.md](supabase-upgrade.zh-TW.md)（[English](supabase-upgrade.md)）。

資料庫 migration 會在啟動時由 `db-migrate` 服務自動套用並檢查 schema，成功後 API 才會啟動；失敗原因可用 `docker compose logs db-migrate` 查看。更新前請先備份資料庫。**v2.0.0-alpha.12 或更早的資料庫無法自動升級到新的 baseline**：`db-migrate` 會拒絕並且不修改它。請把資料搬到全新安裝（`pg_dump --data-only` 後還原），或繼續使用 `v2.0.0-alpha.12` 的 migration chain（早於 alpha.12 的資料庫必須先套用 alpha.12 chain）。已經記錄舊 baseline 檔案的資料庫會因 `2000001`、`2000003`、`2000004` 變更而回報 checksum 已變更。細節請見 [supabase/migrations/README.md](../../supabase/migrations/README.md)。

停止服務：

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml down
```

> **警告：** 加上 `-v` 會一併刪除具名 volume（包含 `db-config` 中的資料庫加密金鑰），資料無法復原。

## 從舊版 Supabase 專案遷移

Postgres 資料與 Storage 檔案綁定在 `./supabase/volumes/`；只要該資料夾存在，新的部署會直接沿用。存放 pgsodium 金鑰的具名 volume 固定命名為 `supabase_db-config`，因此加密金鑰也會延續。
