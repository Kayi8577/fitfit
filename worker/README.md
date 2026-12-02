# FitFit AI 代理（Cloudflare Worker）

讓 FitFit 不必把 Anthropic API Key 放在每個使用者的瀏覽器裡：
App 把請求送到這個 Worker，Worker 在雲端補上你的 API Key 再轉發給
Anthropic。**Key 只存在 Cloudflare 的加密 Secret 裡，前端完全看不到。**

## 費用

- **Cloudflare Workers 免費方案**：每天 100,000 次請求、每次最多 10ms CPU，
  含 `*.workers.dev` 網址與加密 Secret，**不需要信用卡**。個人使用綽綽有餘
  （一次拍照識別 = 1 次請求）。
- **Anthropic API 用量**照常按 token 計費——跟直連時一樣，Worker 本身不加價。

## 部署（約 5 分鐘，免安裝任何工具）

1. 登入 [dash.cloudflare.com](https://dash.cloudflare.com) →
   **Workers & Pages → Create → Create Worker** → 取個名字（如 `fitfit-ai`）→ Deploy。
2. 點 **Edit code**，把本資料夾的 `worker.js` 全部內容貼上取代預設程式 → **Deploy**。
3. 回到 Worker 頁面 → **Settings → Variables and Secrets**，新增：
   | 類型 | 名稱 | 值 |
   |---|---|---|
   | Secret（必填） | `ANTHROPIC_API_KEY` | 你的 `sk-ant-…` |
   | Secret（強烈建議） | `PROXY_TOKEN` | 自訂一串亂碼，當作 App 的通行證 |
   | Text（建議） | `ALLOWED_ORIGINS` | 你的 App 網址，如 `https://kayi8577.github.io`（多個用逗號分隔） |
4. 在 FitFit：**更多 → AI 設定**，「代理 URL」填 Worker 網址
   （如 `https://fitfit-ai.<你的帳號>.workers.dev`），「代理 Token」填步驟 3 的
   `PROXY_TOKEN`，儲存。API Key 欄位可留空（設了代理就用不到）。

> 沒設 `PROXY_TOKEN` 時任何知道網址的人都能用你的額度，請務必設定。
> `ALLOWED_ORIGINS` 留空代表接受任何來源（瀏覽器的 Origin 可偽造，
> 真正的防線是 `PROXY_TOKEN`）。

## 用 wrangler CLI 部署（替代方案）

```bash
npm i -g wrangler
cd worker
wrangler deploy
wrangler secret put ANTHROPIC_API_KEY
wrangler secret put PROXY_TOKEN
```

`ALLOWED_ORIGINS` 在 `wrangler.toml` 的 `[vars]` 設定。
