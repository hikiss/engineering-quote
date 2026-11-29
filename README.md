# 工程報價單產生器系統

專為單一工程行打造的純靜態工程報價單系統，支援手機與電腦雙端操作、**Firebase** 跨裝置雲端同步與自動跳號、雙模板切換，以及無浮水印 **A4 PDF**／高解析 **PNG／JPG** 下載。

## 功能特色
- **雙模板即時切換**：
  - **樣張簡潔版（ESTIMATE）**：保留俐落極簡版面，去除第三方浮水印並修正金額折行跑版問題。
  - **台灣工程正式版（工程報價單）**：內建項次、單位（式／坪／才／組／台等）、未稅／含稅／免稅切換與正式客戶簽章欄。
- **無浮水印雙格式輸出**：採用固定 A4 寬度（`794px`）離屏渲染，手機上匯出的 **A4 PDF**、**PNG**、**JPG** 與桌機版同樣清晰不跑版。
- **跨裝置雲端同步與歷史複製**：串接 Firebase Auth（Google 登入）＋ Firestore，自動記錄歷史報價單、一鍵複製舊單修改並交易式自動跳號。
- **零後端、純靜態部署**：不需自建伺服器，可直接放上 GitHub Pages 免費使用；未填入 Firebase 設定前也能以本機體驗模式直接預覽測試。

## 本機預覽
因為使用原生 ES Modules，請用任一靜態伺服器開啟（不要直接雙擊 `index.html`）：

```powershell
python -m http.server 8080
```
接著開啟瀏覽器前往 `http://localhost:8080`。

## 啟用 Firebase 雲端同步（5 分鐘）
1. 前往 [Firebase Console](https://console.firebase.google.com/) 建立免費專案。
2. 點選「新增應用程式 → 網頁 (`</>`)」，將產生的 `firebaseConfig` 貼入本專案的 `firebase-config.js`。
3. 開啟 **Authentication → Sign-in method**，啟用 **Google** 登入，並在「設定 → 授權網域」新增你的部署網域（例如 `你的帳號.github.io`）。
4. 建立 **Firestore Database**，切到「規則（Rules）」貼上本專案 `firestore.rules` 的內容並發布。
5. 重新整理網頁、點右上角「Google 登入同步」，並到「公司設定」填入真實工程行名稱、統編、電話、匯款帳號與下一個起始單號即可。
