// Firebase Web App 設定檔（專案：engineering-quote）
// 安全防護由 Firebase Authentication（授權網域）與 firestore.rules（uid 隔離）把關

export const firebaseConfig = {
  apiKey: "AIzaSyCrHTTjKWBv4gY1GLwgWonKYEhqLa_m7NQ",
  authDomain: "engineering-quote.firebaseapp.com",
  projectId: "engineering-quote",
  storageBucket: "engineering-quote.firebasestorage.app",
  messagingSenderId: "82580143742",
  appId: "1:82580143742:web:4906dd8e4f5e584342622f"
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
