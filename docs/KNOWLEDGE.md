# ae-rera-rent 專案知識庫

> 最後壓縮日期：2027-01-01
> 本檔為 `ae-rera-rent` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後建議 ≤ 150 行，不抄錄全域共通規範）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 為杜拜（Dubai, UAE）租客、房東與物業管理人員提供 1 秒打開、零上傳的純離線 RERA 漲租上限與 Ejari 續約試算工具，同時驗證 **Decree 43/2013 五段漲幅級距（0%/5%/10%/15%/20%）**、**Law 33/2008 第 14 條 90 天書面通知期限** 與 **1/2/4/6/12 張 Ejari 支票均分**。

### 🏛️ 不可動憲法原則
- 歸類為 **(A) 類硬法規／硬格式地區限定 App**（`data-region="AE"`），`calc.js` 必導出 `LAW_META`；過 `reviewDue` 顯示低調黃色警示條但保持開放試算。
- 結果區旁與「？」彈窗必備免責三要素（僅供本機試算參考／非正式法律或稅務意見／Dubai Decree 43/2013 & Law 33/2008 主管機關 DLD/RERA）。
- 雙導流：`#moreApps` 只放「？」彈窗底部；`#shareBtn` 依 R053 放主頁結果卡高動機處；`#language` 依 R127 收進「？」頂端。
- 零外部 CDN、零上傳、數字採 `tabular-nums` 不抖動、金額以整數 fils（1 AED = 100 fils）運算、日期採 `Date.UTC()` 免疫 DST。

### 🗣️ 真人關鍵原話摘錄
- 2026-12-28（第三期國家特化 App 產線派工規格）：「ae-rera-rent / Dubai RERA Rent Cap Calc（杜拜 RERA 漲租上限與 Ejari）、(A) 類 `data-region="AE"`、`v001 · Beta`，`[ar, en]` 雙語含 RTL、Dubai Decree 43/2013 5 級距 + 90 天書面通知期限，經獨立評審團 2.1 ≥ 90 分閉環並本機 commit 釋鎖歸檔。」

## 💡 第二層：給人看的技術真相與決策依據

- **Decree 43/2013 級距邊界口徑**：條文為「低於 RERA 均價 ≤10% → 0%；11–20% → 5%；21–30% → 10%；31–40% → 15%；>40% → 20%」。實務中若差距落於 `10.01%`～`10.99%` 屬超過「up to 10%」，依嚴格區間 `(10, 20]` 歸入 5% 級距，確保與 DLD Smart Rental Index 實測判定一致。
- **90 天書面通知的實務殺傷力**：依杜拜 Law No. 33 of 2008 第 14 條，房東若未在 Ejari 到期前至少 90 天書面通知漲租（且合約無另有約定），即使符合 Decree 43/2013 級距仍不得單方強制漲租；因此畫面清楚區分「指數上限（Index Cap）」與「實質可強制執行上限（Enforceable Cap）」，並在 `<details>` 中收折合約自訂天數例外（R132）。
- **離線白名單與外部網址細節**：`offline.html` 嚴格白名單僅放行 `webApps/` 與 `feedback/?`，故說明彈窗內的 DLD 官方查詢網址 `dubailand.gov.ae` 採純文字標示而非 `<a href>`，同時完整保留 `LAW_META.officialUrl` 供腳本盤點。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策
- 2026-12-28｜Beta 期 UI 語系提供 `ar`（RTL）+ `en`（其餘回退 `en`），`tools/directory-names.json` 填齊 18 語；手機端採「常駐頂部結果摘要卡 + 2 語意分頁（Rent & Index / 90-Day & Cheques）」壓低 `shRatio`，桌機 `1280×800` 展開為左輸入右結果一屏雙欄。
- 2026-12-28｜阿拉伯文 RTL 段落中的 ISO 日期（`YYYY-MM-DD`）與帶 `+`/`−` 號金額須以 Unicode LTR 隔離（`\u2066...\u2069`）包覆，避免 Bidi 將日期反轉為 `DD-MM-YYYY` 或把 `+9,000` 顛倒成 `9,000+`。
- 2027-01-01｜**`v002` `calculator-kit` 同位取代與踩坑**：
  - `LAW_META.reviewDue` 嚴格對齊 R0 `docs/LAW-SPEC.md`（`2027-01-15`），不沿用舊版 `2027-06-30`；`ruleSets` 區間設 `[2013-12-21, 2027-01-01)`，UI 層評估時傳入 `effectiveFrom` 並獨立檢查 `isLawReviewDue()`，兼顧嚴格跨年防呆與「過期黃條警告但不鎖死試算」憲法。
  - **踩坑 1（`logic.if` 回傳字串參數）**：`descriptor.json` 的 `params` 數值皆以字串儲存，`logic.if` 直接回傳 `$p.*` 會變成字串 `'0'` 而非 BigInt `0n`（導致 `batch-regression` `strictEqual` 失敗）；解法是對最終數值輸出節點包一層 `math.add(raw, { "int": "0" })` 強制轉型為 BigInt。
  - **踩坑 2（逗號不可盲目替換為小數點）**：未提交舊補丁曾寫 `raw.replace(',', '.')`，在阿聯／英文千分位格式會把 `100,000` 誤轉為 `100`（縮小 1,000 倍！）；全面改用 `CalculatorKit.parseStrictInputNumber` 嚴格解析並搭配 `validity.badInput` 攔截。
  - **儲存與分享**：透過 `createRevisionSafeStorage` 無損遷移 `ae-rera-rent.state.v1` → `state.v2`（附無損 v1 鏡像與雙向回退驗證），`decodeHash` 改用 `parseStrictScenarioHash` 嚴格拒收畸形 fragment。

### 🚫 故意不做／已否決方案
- 不內嵌爬蟲抓取 DLD 即時均價（違反零外部連線與離線可用底線）；預設載入真實範例而非空白表單（`90k vs 115k`、`4 cheques`）讓訪客 1 秒看懂價值，同時提供 `Reset` + Toast `Undo`。

## 📥 第四層：近期討論收件區（待壓縮）

（目前無）
