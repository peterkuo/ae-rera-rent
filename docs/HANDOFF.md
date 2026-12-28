# ae-rera-rent 交接紀錄

## 專案定位與地區標記
- **產品名稱**：Dubai RERA Rent Cap Calc（中文：杜拜 RERA 漲租上限與 Ejari / 阿拉伯文：سقف إيجار دبي (ريرا)）
- **Slug / Repo**：`ae-rera-rent` / `peterkuo/ae-rera-rent`（**待 GH 發布員統一建倉、推送、啟用 Pages 與投遞 directory-queue**）
- **地區分類**：**(A) 類硬法規／硬格式地區限定 App**，ISO 3166-1 alpha-2 地區代碼：**`AE`**（United Arab Emirates / Dubai，公開清單 `webApps` 標記 `data-region="AE"`）。
- **語系政策**：Beta 期產品內文 UI 提供 `ar`（完整 RTL）+ `en`（其餘首選語系回退 `en`）；`#language` 依 R127 收折於「？」彈窗頂端；`tools/directory-names.json` 已填齊全 18 語系簡短名稱並註明適用阿聯／杜拜（轉正式版前依 `languages.md` 補齊 18 語系 UI）。
- **目前版本**：`v001 · Beta`（`version.js` 為 `v001`，頁首純文字低調顯示 `v001 · Beta by TaiOne`）。

## 核心功能與雙導流規範
- **Dubai Decree 43/2013 五段漲租上限（`calc.js`）**：依現有年租與 DLD/RERA 均價差距試算法定上限（`≤10%` → `0%`、`11–20%` → `5%`、`21–30%` → `10%`、`31–40%` → `15%`、`>40%` → `20%`），並可填入房東開價即時判定合規或超額金額。
- **Law 33/2008 第 14 條 90 天書面通知檢查**：以 `Date.UTC()` 精確計算 Ejari 到期日前 90 天截止日（含收折的合約自訂通知天數例外開關），逾期通知清楚標示不可單方強制漲租（`0%` enforceable）。
- **Ejari 支票拆分**：支援 `1 / 2 / 4 / 6 / 12` 張支票以整數 fils（1 AED = 100 fils）均分零尾差，並提供 `@media print` A4 報表列印與雙語文字摘要複製。
- **法規常數 `LAW_META`（R130）**：`calc.js` 導出 `{ region: 'AE', taxYear: '2025-2026', effectiveFrom: '2013-12-21', reviewDue: '2027-06-30', authority: 'Dubai Land Department (DLD) / RERA', officialUrl: 'https://dubailand.gov.ae/en/eservices/rental-index/' }`；逾期顯示低調黃色警示條並維持開放試算。
- **雙導流按鈕（R110 / R053）**：`#moreApps` 置於「？」彈窗底部（`#feedback` 旁）；`#shareBtn` 置於主頁結果卡高動機處（帶可讀摘要＋隱私 `#fragment`）。

## 獨立唯讀評審團 2.1 驗收分數
- **第 1 輪**：`87 / 100`（發現 2 項 P1：阿拉伯文 RTL 內 ISO 日期反轉與 `+` 號右移、手機端隱藏 `.ver-wrap` 未符 R042，以及 1 項 P2：`@media print` 漏補 `[hidden]`、支票折行與 `#undoBtn` 熱區）
- **第 2 輪複驗**：**`94 / 100`（PASS｜0 P0 / 0 P1）** — Unicode LTR 隔離（`\u2066...\u2069`）修正 RTL 日期與正負號、手機端恢復單行 `44px` 頂列顯示 `v001 · Beta by TaiOne`、桌機 `1280×800` `shRatio = 1.01`、手機 `390×844` `shRatio = 1.51–1.58`。

## 公開清單 18 語系一句話自然簡介草稿（R040）
- `en`: Calculate Dubai RERA rent increase caps (Decree 43/2013), 90-day Ejari written notice deadlines, and cheque splits offline for UAE leases.
- `zh-TW`: 杜拜（阿聯）Ejari 租約續約專用的 RERA 漲租上限（0%–20% 五級距）、90 天書面通知期限與支票分期離線試算器。
- `zh-CN`: 迪拜（阿联酋）Ejari 租约续签专用的 RERA 涨租上限（0%–20% 五级距）、90 天书面通知期限与支票分期离线计算器。
- `ja`: ドバイ（UAE）のRERA家賃上昇上限（法令43/2013の0%〜20%段階）、90日前書面通知期限、Ejari小切手分割をオフラインで試算します。
- `ko`: 두바이(UAE) RERA 임대료 인상 상한(0%–20% 5단계), 90일 서면 통지 기한 및 Ejari 수표 분할을 오프라인으로 계산합니다.
- `es`: Calcula sin conexión el límite de aumento de alquiler RERA en Dubái (EAU), el plazo de preaviso de 90 días y los cheques Ejari.
- `pt`: Calcule offline o teto de aumento de aluguel RERA em Dubai (EAU), o prazo de aviso prévio de 90 dias e a divisão de cheques Ejari.
- `fr`: Calculez hors ligne le plafond d'augmentation de loyer RERA à Dubaï (EAU), le préavis de 90 jours et les chèques Ejari.
- `de`: Berechnen Sie offline die RERA-Mieterhöhungsgrenze in Dubai (VAE), die 90-Tage-Kündigungsfrist und die Ejari-Scheckaufteilung.
- `it`: Calcola offline il limite di aumento dell'affitto RERA a Dubai (EAU), il preavviso di 90 giorni e la suddivisione degli assegni Ejari.
- `ru`: Офлайн-калькулятор лимита повышения аренды RERA в Дубае (ОАЭ), 90-дневного уведомления и разбивки чеков Ejari.
- `tr`: Dubai (BAE) RERA kira artış tavanını (%0–%20), 90 günlük yazılı bildirim süresini ve Ejari çek dağılımını çevrimdışı hesaplayın.
- `ar`: احسب سقف زيادة الإيجار وفق مؤشر ريرا دبي (الإمارات) ومهلة الإشعار الخطي 90 يومًا وتقسيم شيكات إيجاري دون اتصال بالإنترنت.
- `hi`: दुबई (UAE) RERA किराया वृद्धि सीमा (0%–20%), 90-दिन की लिखित सूचना अंतिम तिथि और Ejari चेक विभाजन की ऑफ़लाइन गणना करें।
- `bn`: দুবাই (UAE) RERA ভাড়া বৃদ্ধির সীমা (০%–২০%), ৯০ দিনের লিখিত নোটিশের সময়সীমা এবং Ejari চেক বিভাজন অফলাইনে হিসাব করুন।
- `id`: Hitung batas kenaikan sewa RERA Dubai (UEA), tenggat pemberitahuan 90 hari, dan pembagian cek Ejari secara offline.
- `vi`: Tính ngoại tuyến trần tăng giá thuê RERA Dubai (UAE), hạn thông báo trước 90 ngày và chia séc Ejari.
- `th`: คำนวณเพดานปรับค่าเช่า RERA ดูไบ (UAE) กำหนดแจ้งล่วงหน้า 90 วัน และแบ่งเช็ค Ejari แบบออฟไลน์

## 本機驗證與共用庫閘門結果
- `node tools/icons.mjs`：PASS（產出 180/192/512 PNG）
- `node tools/prepare-preview.mjs`：PASS（`v001`，建置 `offline.html`）
- `node --test tools/verify.mjs`：21/21 PASS（含 `LAW_META`、Decree 43/2013 五段邊界、整數 fils 支票零尾差、`Date.UTC` 閏年 90 天通知、Hash 往返、`ar`+`en` 語系回退、18 語 `directory-names.json`、雙導流白名單與 SW 一致性）
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs ae-rera-rent --strict`：PASS（0 error(s), 0 warn(s)）
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs ae-rera-rent`：PASS（8/8 gates）

## GitHub 儲存庫、Pages 與公開目錄狀態
- **本機 Git**：已初始化 `main` 分支並完成乾淨本機提交（`v001 · Beta`）。
- **待辦（GH 單線解耦）**：**待 GH 發布員統一建倉（`peterkuo/ae-rera-rent`，Public）、推送 `main`、啟用 GitHub Pages（`main` `/` 根目錄）與投遞 `directory-queue`（標註 `data-region="AE"`、`Beta` 標籤）**。
- **預計 Pages 正式網址**：`https://peterkuo.github.io/ae-rera-rent/`
- **Local 測試清單**：已透過 `catalog.mjs --add ae-rera-rent "Dubai RERA Rent Cap Calc"` 登記。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-28T02:18:48.072Z
- **GitHub 儲存庫**：https://github.com/peterkuo/ae-rera-rent（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/ae-rera-rent/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs ae-rera-rent --sync --queue` 投遞至 `webApps` 待合批收錄。
