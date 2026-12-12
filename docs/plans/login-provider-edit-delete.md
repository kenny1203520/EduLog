# 計劃：自訂登入供應商的編輯與刪除

狀態：已實作（未部署）。

## GoTrue v2.197.0 實際支援的操作（已查原始碼）

- `PUT /admin/custom-providers/{identifier}`
  - 部分更新：字串欄位傳空字串會被視為「不變」，所以**無法把欄位清空**；指標欄位傳 null 也是「不變」。
  - `identifier` 與 `provider_type` **不可變**。
  - OIDC 在更改 issuer 或 discovery_url 時會重新抓 discovery 文件並驗證，也會做 SSRF 檢查（拒絕私有、loopback IP）。
- `DELETE /admin/custom-providers/{identifier}`
  - **直接硬刪除**，回 204。
  - **完全不處理** `auth.identities`：已經綁定這個供應商的身分資料會變成孤兒，那些使用者就不能再用它登入。
- GoTrue 沒有寫稽核紀錄（原始碼裡是 TODO）。EduLog 這層要自己寫。

## 設計

### 編輯
- **可改的欄位**：
  - `name`（顯示名稱）
  - `client_id`
  - OIDC：`issuer`、`discovery_url`
  - OAuth2：`authorization_url`、`token_url`、`userinfo_url`、`jwks_uri`
- **不可改的欄位**：
  - `identifier`、`provider_type`：表單裡唯讀顯示，並註明「已綁定的帳號依此識別」。
  - `client_secret`：繼續走現有的「更換用戶端密鑰」。
- **啟用狀態下的規則**：
  - 只改顯示名稱，可以直接存。
  - 改 `client_id` 或任何端點，必須先停用；API 回 409 `AUTH_PROVIDER_MUST_BE_DISABLED`，前端也會預先提示。
  - 改完後仍要走現有的「確認回呼網址 → 啟用」流程，這樣才不會把登入中的使用者卡住。
- **驗證**：沿用 `validateOidc`、`validateOAuth2` 與 `EDULOG_AUTH_PROVIDER_ALLOWED_ORIGINS` 檢查，與新增時一致。
- **只送有變更的欄位**：因為 GoTrue 會把空字串當成「不變」，我們只送實際改動的欄位；表單也不允許送出空值。

### 刪除
- **前提**：必須已停用，否則 API 回 409。
- **影響數量**：刪除確認畫面顯示「目前有 N 個帳號綁定此供應商，其中 M 個帳號沒有其他登入方式」。
  - 資料來源是新的 RPC `count_provider_identities(p_provider text)`，SECURITY DEFINER，只有 service_role 能執行，回傳 `{linked, sole_method}`。寫法沿用 `1000173_oauth_link_flow_lookup.sql`。
  - `sole_method` 的定義：該使用者沒有 email 或密碼身分，也沒有其他 provider 身分。
- **確認**：必須輸入完整識別碼（例如 `custom:authentik`）才能刪除。
- **已綁定的身分怎麼辦**：**預設不刪**，保留給日後用同一個 identifier 重建時能重新對上。畫面上會說明「重新建立同名識別碼即可恢復」。
- 一律要求最近 5 分鐘內登入過（`requireRecentProviderAdminAuthentication`），並寫入稽核紀錄 `action: 'delete'`。

### UI（`LoginProviders.vue`）
- 每張供應商卡片從現在的「停用／更換用戶端密鑰」改成：
  - 「停用／啟用」
  - 「編輯」：在卡片內展開，跟現有的 action form 同一種模式。
  - 「更換用戶端密鑰」
  - 「刪除」：紅色文字按鈕，只有停用狀態才顯示。
- 編輯表單讀取 `GET /:identifier` 的目前值；密鑰欄位永遠不回傳、不顯示。
- 錯誤訊息補上兩種：409「請先停用」，以及 discovery 驗證失敗。

## 修改檔案
- `server/src/auth/providerAdmin.ts`：
  - 新增 `GET /:identifier`，只回傳端點與名稱，不含密鑰。
  - `PATCH /:identifier` 新增 `action: 'edit'`，帶可改欄位。
  - 新增 `DELETE /:identifier`，需帶 `confirm_identifier`。
  - 新增 `GET /:identifier/usage`，回傳綁定數量。
- `supabase/migrations/1000189_auth_provider_identity_usage.sql`：新的 RPC（實際出貨名稱；現已併入 `2000001`–`2000005` baseline，原檔保留在 `supabase/migrations/legacy/`）。
- `app/src/components/settings/LoginProviders.vue`，以及 `locales/{en,zh-TW}/settings.json`。
- `server/src/openapi/openapi.ts`：補上新路由。
- 測試：
  - `providerAdmin.test.ts`：編輯欄位白名單、啟用中改端點回 409、刪除前必須停用、確認字串不符、稽核紀錄、密鑰不外洩。
  - 前端新增 `LoginProviders.spec.ts`。
- 文件：`docs/deployment/auth-oauth-mail.md` 補上編輯與刪除的行為與風險。

## 驗證
1. `server/` 執行 `npx vitest run src`。
2. `app/` 執行 settings 相關 vitest 與 `vue-tsc`。
3. 部署後在 Authentik 上實際測一次：
   - 停用 → 改名稱和 issuer → 確認回呼網址並啟用 → 登入。
   - 停用 → 刪除：確認數字正確 → 用同一個識別碼重建 → 原本綁定的帳號能再次登入。
