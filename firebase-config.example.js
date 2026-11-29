// Firebase Web App 設定檔
// 1. 到 Firebase Console (https://console.firebase.google.com/) 建立專案
// 2. 新增「網頁應用程式 (</>)」並將 firebaseConfig 貼到下方
// 3. 啟用 Authentication -> Google 登入，並把你的部署網域加入「授權網域」
// 4. 建立 Firestore Database，並套用本專案的 firestore.rules
//
// 注意：在未填入真實設定前，系統會自動以「本機體驗模式」運作，方便先測試排版與 PDF/圖片匯出。

export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig &&
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith("YOUR_")
  );
}
