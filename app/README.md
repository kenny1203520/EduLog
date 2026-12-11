# EduLog Frontend (`app`)

EduLog 前端使用 Vue 3 + TypeScript + Vite，提供教師/助教的日常報告編修流程，包含課堂進度、缺課狀態與歷史報告參照。

## 主要技術

- Vue 3 + Composition API
- TypeScript
- Vue Router
- Pinia
- Vue I18n
- Tailwind CSS 4
- Vite PWA
- Same-origin Express API client

## 環境需求

- Node.js 20+ (Express API runtime uses Node.js 26 LTS)
- npm 10+

## 環境變數

本機開發時建立 `.env`：

```bash
cp .env.example .env
```

前端不讀取任何 `VITE_*` 變數，瀏覽器一律呼叫同源 `/api/*`，不需要 Supabase URL、anon key 或 Functions URL。

本機可使用：

```env
# 開發伺服器 /api 代理目標
EDULOG_API_DEV_TARGET=http://localhost:3000
```

完整變數說明請見 `../docs/deployment/environment.md`。
## 開發

```bash
npm install
npm run dev
```

## 建置與預覽

```bash
npm run build
npm run preview
```

Production Docker image 使用 Nginx 服務 `dist` 靜態檔，不使用 `vite preview` 作為 Web server。

## 可用腳本

- `npm run dev`：啟動 Vite 開發伺服器
- `npm run build`：執行 `vue-tsc -b` 後進行 Vite build
- `npm run preview`：預覽建置輸出
- `npm run start`：使用 `vite preview --host` 啟動本機預覽，不用於 production image

## 無障礙檢查（axe）

CI 會在建置後執行 `scripts/release/app-a11y-browser.mjs`：以模擬的 `/api/*` 資料逐頁執行 axe（亮色與暗色），並檢查對話框的鍵盤行為。在專案根目錄執行：

```bash
npm ci && npm run build --prefix app
node scripts/release/app-a11y-browser.mjs
```

- 違規只能比 `scripts/release/app-a11y-baseline.json` 少：新增規則或影響節點變多會失敗。
- 修好違規後，執行 `node scripts/release/app-a11y-browser.mjs --update-baseline`，並在同一個 PR 提交新的 baseline。
- 某個對話框改用 `AppDialog` 並通過鍵盤檢查後，請從腳本的 `knownDialogFailures` 移除它。

## 目錄重點

- `src/views/`：頁面層
- `src/components/`：可重用元件
- `src/services/`：同源 Express API 資料存取與領域服務
- `src/models/`：領域模型
- `src/stores/`：Pinia 狀態管理
- `src/locales/`：多語系字串（`zh-TW` / `en`）
- `src/pwa.ts`：Service Worker 註冊與更新邏輯

## 相關文件

請優先參考專案根目錄的 `../README.md` 取得完整啟動流程（含 Supabase 與 Migration）。
