# Chrome Web Store 上架清單（stable 2.0）

只列「商店需要什麼」與「誰要做」。不要在此提交任何東西；提交由擁有者在 Dashboard 或透過 `Extension CI and release` 工作流程進行。文字內容見 [`CHROMEWEBSTORE.md`](../../CHROMEWEBSTORE.md)，發佈流程與 WIF 設定見 [extension-release.md](extension-release.md)、[extension-security.md](extension-security.md)。

## 已在儲存庫完成

- [x] manifest `icons` 與 `action.default_icon`：`extension/icons/icon-{16,32,48,128}.png`（產生器：`extension/store/make-icons.mjs`）。
- [x] 兩張 1280×800 PNG 截圖（無 alpha、僅合成資料）：`extension/store/screenshot-1-select-class.png`、`screenshot-2-review-before-sync.png`。
- [x] 繁體中文 stable 詳細說明、單一用途、權限理由、隱私聲明草稿（`CHROMEWEBSTORE.md`）。
- [x] 版本決定：`2.0.0`／標籤 `extension/stable/v2.0.0`（規則見 extension-release.md「穩定版本號」）。

## Dashboard 欄位對照

| 商店欄位 | 內容來源 |
|---|---|
| Name／Summary／Description | `CHROMEWEBSTORE.md` Store listing（Name 不含 BETA） |
| Category／Language | Productivity／繁體中文 |
| Single purpose | `CHROMEWEBSTORE.md` Single purpose |
| Permission justifications | `storage`、`sidePanel`、host `https://corp.orangeapple.co/*`、optional hosts（`https://*/*`、localhost、127.0.0.1、[::1]）逐項貼上 `CHROMEWEBSTORE.md` 表格 |
| Remote code | 無遠端程式碼；原始碼全在 ZIP 內（側邊欄／工作台以 frame 載入使用者指定的 EduLog 網頁，不執行其腳本於擴充功能環境） |
| Privacy practices | 宣告處理 PII、驗證資訊、網站內容、使用者活動；不得勾「不收集」。無廣告／分析、不出售、不用於信用／貸款。依 `CHROMEWEBSTORE.md` Privacy 表逐類勾選，送出前對照當下 Dashboard 的分類名稱 |
| Privacy policy URL | 公開網址（見下方待辦）；內容以 [extension-privacy.md](extension-privacy.md) 為底稿 |
| Screenshots | 上述兩張；Icon 128×128 由 ZIP 內 manifest 取得，另需在 Store listing 上傳同一張 |
| Support／Homepage | 必須是公開可達的連結（儲存庫目前為 Private，不可直接使用） |
| Visibility／Distribution | 由擁有者決定；自動化不更改 |
| Test instructions（提供審查者） | 私下提供可用的來源網站測試帳號與可連線的 EduLog 測試站、配對核准方式；不放入儲存庫或 ZIP |

## 版本與封裝（自動化，擁有者只需打標籤）

1. 2.0 合併至 `master`，確認 `Extension CI and release` 在該 commit 綠燈（單元測試、憑證掃描、發佈工具測試、Chrome／Edge 驗收）。
2. 設定 `CWS_STABLE_EXTENSION_ID`／`CWS_STABLE_PUBLIC_KEY`、`extension-stable` Environment（`EXTENSION_API_URL` 變數、`EXTENSION_API_TOKEN` secret）後，才把 `EXTENSION_STABLE_ENABLED` 設為 `true`。
3. 推送標籤 `extension/stable/v2.0.0`：工作流程封裝 ZIP（只含 runtime 檔，含 `icons/`）、建立 GitHub Release，並在商店發佈已啟用時送審。ZIP 名稱 `EduLog-Teaching-Tools-stable-2.0.0.zip`。
4. 被拒或需修正：不重用版本，改打 `extension/stable/v2.0.1`。

## 擁有者必須自己做（Claude／自動化不能代勞）

- [ ] 建立 Chrome Web Store 開發者帳號並支付一次性註冊費。
- [ ] 帳號啟用兩步驟驗證（Dashboard 發佈必要）。
- [ ] 建立獨立的 stable 商店項目（草稿），取得 **Item ID** 與 Package → View public key 的 **公鑰**，填入 `CWS_STABLE_EXTENSION_ID`／`CWS_STABLE_PUBLIC_KEY`；EduLog API 白名單加入新 ID，重新配對 CI token。
- [ ] 提供公開隱私政策網址（含發佈者聯絡資訊）與公開的支援／聯絡管道；不要用 GitHub 帳號推測發佈者 email。
- [ ] 在 Dashboard 填寫 Privacy practices、權限理由、測試說明並確認 Visibility。
- [ ] Google Cloud：啟用 Chrome Web Store API，建立 service account 並加入開發者後台（每個 publisher 目前僅能連結一個）。
- [ ] 設定 GitHub OIDC Workload Identity Federation（限制 repository 數字 ID、owner ID、workflow 與 `refs/tags/extension/stable/`），設定 `CWS_WORKLOAD_IDENTITY_PROVIDER`、`CWS_SERVICE_ACCOUNT`、`CWS_PUBLISHER_ID`；不建立長效 JSON key。
- [ ] 建立並保護 `extension/**` 標籤 ruleset。
- [ ] 手動驗收（只用過去識別化資料驗證過）：真實 corp.orangeapple.co 讀取／寫入、Edge 桌面版安裝與升級、跨裝置接續。見 `extension/tests/acceptance/ACCEPTANCE.md`。
- [ ] `all_classes_import` 與 `submission_confirmation` 保持關閉；不要為了審查而改旗標。
