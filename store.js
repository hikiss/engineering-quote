// 資料層：支援 Firebase Auth + Firestore 即時同步，並在未設定前自動降級為本機體驗模式

import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";
import { DEFAULT_AGREEMENT, DEFAULT_COMPANY_PROFILE, calculateQuoteTotals } from "./templates.js";

const LOCAL_PROFILE_KEY = "quote_sys_profile_v1";
const LOCAL_QUOTES_KEY = "quote_sys_quotes_v1";

const FIREBASE_VERSION = "10.14.1";

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createInitialDemoQuotes() {
  const items = [
    { name: "壁紙拆除工程", unit: "式", price: 20000, qty: 1 },
    { name: "廢棄物清運處理", unit: "式", price: 5000, qty: 1 },
    { name: "室內油漆粉刷工程", unit: "坪", price: 650, qty: 130 },
    { name: "拆除塑膠區隔門含清運", unit: "式", price: 1500, qty: 1 },
    { name: "高空作業車租用", unit: "台", price: 6000, qty: 2 },
    { name: "木作區隔安全門施作", unit: "式", price: 12500, qty: 1 }
  ];
  const totals = calculateQuoteTotals(items, "exclusive");
  const nowIso = new Date().toISOString();
  return [
    {
      id: "demo-48",
      quoteNumber: "48",
      issueDate: getTodayIso(),
      template: "simple",
      taxMode: "exclusive",
      clientName: "範例客戶單位",
      projectName: "室內裝修與油漆修繕工程",
      items,
      bankCode: DEFAULT_COMPANY_PROFILE.bankCode,
      bankAccount: DEFAULT_COMPANY_PROFILE.bankAccount,
      paymentTerms: DEFAULT_COMPANY_PROFILE.paymentTerms,
      agreementText: DEFAULT_AGREEMENT,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ];
}

export class QuoteStore {
  constructor() {
    this.mode = "local"; // "local" | "firebase-guest" | "firebase-authed"
    this.configured = isFirebaseConfigured();
    this.user = null;
    this.profile = { ...DEFAULT_COMPANY_PROFILE };
    this.quotes = [];
    this.listeners = new Set();

    // Firebase runtime handles
    this.fb = null;
    this.auth = null;
    this.db = null;
    this.unsubProfile = null;
    this.unsubQuotes = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const snapshot = {
      mode: this.mode,
      configured: this.configured,
      user: this.user,
      profile: { ...this.profile },
      quotes: [...this.quotes]
    };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  async init() {
    this.loadLocalData();

    if (!this.configured) {
      this.mode = "local";
      this.emit();
      return;
    }

    try {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`)
      ]);

      this.fb = { ...appMod, ...authMod, ...fsMod };
      const app = appMod.initializeApp(firebaseConfig);
      this.auth = authMod.getAuth(app);
      this.db = fsMod.getFirestore(app);
      this.mode = "firebase-guest";

      authMod.onAuthStateChanged(this.auth, (user) => {
        this.user = user;
        this.cleanupCloudListeners();

        if (user) {
          this.mode = "firebase-authed";
          this.attachCloudListeners(user.uid);
        } else {
          this.mode = "firebase-guest";
          this.loadLocalData();
          this.emit();
        }
      });

      this.emit();
    } catch (err) {
      console.error("Firebase 初始化失敗，已降級為本機模式：", err);
      this.mode = "local";
      this.emit();
    }
  }

  loadLocalData() {
    try {
      const rawProfile = localStorage.getItem(LOCAL_PROFILE_KEY);
      this.profile = rawProfile
        ? { ...DEFAULT_COMPANY_PROFILE, ...JSON.parse(rawProfile) }
        : { ...DEFAULT_COMPANY_PROFILE };
    } catch {
      this.profile = { ...DEFAULT_COMPANY_PROFILE };
    }

    try {
      const rawQuotes = localStorage.getItem(LOCAL_QUOTES_KEY);
      if (rawQuotes) {
        this.quotes = JSON.parse(rawQuotes);
      } else {
        this.quotes = createInitialDemoQuotes();
        localStorage.setItem(LOCAL_QUOTES_KEY, JSON.stringify(this.quotes));
      }
    } catch {
      this.quotes = createInitialDemoQuotes();
    }
  }

  persistLocal() {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(this.profile));
    localStorage.setItem(LOCAL_QUOTES_KEY, JSON.stringify(this.quotes));
  }

  cleanupCloudListeners() {
    if (this.unsubProfile) {
      this.unsubProfile();
      this.unsubProfile = null;
    }
    if (this.unsubQuotes) {
      this.unsubQuotes();
      this.unsubQuotes = null;
    }
  }

  attachCloudListeners(uid) {
    const { doc, collection, query, orderBy, onSnapshot } = this.fb;

    const profileRef = doc(this.db, "users", uid, "settings", "profile");
    this.unsubProfile = onSnapshot(profileRef, (snap) => {
      if (snap.exists()) {
        this.profile = { ...DEFAULT_COMPANY_PROFILE, ...snap.data() };
      } else {
        this.profile = { ...DEFAULT_COMPANY_PROFILE };
      }
      this.emit();
    });

    const quotesQuery = query(
      collection(this.db, "users", uid, "quotes"),
      orderBy("updatedAt", "desc")
    );
    this.unsubQuotes = onSnapshot(quotesQuery, (snap) => {
      this.quotes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      this.emit();
    });
  }

  async signIn() {
    if (!this.configured || !this.auth || !this.fb) {
      throw new Error("FIREBASE_NOT_CONFIGURED");
    }
    const provider = new this.fb.GoogleAuthProvider();
    try {
      await this.fb.signInWithPopup(this.auth, provider);
    } catch (err) {
      if (err?.code === "auth/popup-blocked" || err?.code === "auth/cancelled-popup-request") {
        await this.fb.signInWithRedirect(this.auth, provider);
      } else {
        throw err;
      }
    }
  }

  async signOut() {
    if (this.auth && this.fb) {
      await this.fb.signOut(this.auth);
    }
  }

  async saveProfile(nextProfile) {
    const cleaned = {
      ...this.profile,
      ...nextProfile,
      nextQuoteNumber: Math.max(1, parseInt(nextProfile.nextQuoteNumber, 10) || 1)
    };

    if (this.mode === "firebase-authed" && this.user) {
      const { doc, setDoc } = this.fb;
      const profileRef = doc(this.db, "users", this.user.uid, "settings", "profile");
      await setDoc(profileRef, cleaned, { merge: true });
      this.profile = cleaned;
      this.emit();
      return;
    }

    this.profile = cleaned;
    this.persistLocal();
    this.emit();
  }

  async saveQuote(quoteInput, { isNew = false } = {}) {
    const totals = calculateQuoteTotals(quoteInput.items, quoteInput.taxMode);
    const nowIso = new Date().toISOString();

    const payload = {
      quoteNumber: String(quoteInput.quoteNumber || "").trim(),
      issueDate: quoteInput.issueDate || getTodayIso(),
      template: quoteInput.template || "simple",
      taxMode: quoteInput.taxMode || "exclusive",
      clientName: String(quoteInput.clientName || "").trim(),
      projectName: String(quoteInput.projectName || "").trim(),
      items: (quoteInput.items || []).map((item) => ({
        name: String(item.name || "").trim(),
        note: String(item.note || "").trim(),
        unit: String(item.unit || "式").trim() || "式",
        price: Number(item.price) || 0,
        qty: Number(item.qty) || 0
      })),
      bankCode: String(quoteInput.bankCode || "").trim(),
      bankAccount: String(quoteInput.bankAccount || "").trim(),
      paymentTerms: String(quoteInput.paymentTerms || ""),
      agreementText: String(quoteInput.agreementText || DEFAULT_AGREEMENT),
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      updatedAt: nowIso
    };

    // Firebase 雲端儲存＋交易式自動跳號
    if (this.mode === "firebase-authed" && this.user) {
      const { doc, collection, setDoc, runTransaction } = this.fb;
      const uid = this.user.uid;
      const profileRef = doc(this.db, "users", uid, "settings", "profile");

      if (isNew || !quoteInput.id) {
        const newDocRef = doc(collection(this.db, "users", uid, "quotes"));
        const assignedNumber = await runTransaction(this.db, async (tx) => {
          const profSnap = await tx.get(profileRef);
          const currentNext = profSnap.exists()
            ? Number(profSnap.data().nextQuoteNumber) || 1
            : this.profile.nextQuoteNumber || 1;

          const finalNo = payload.quoteNumber || String(currentNext);
          const numericFinal = parseInt(finalNo, 10);
          const nextCounter =
            !Number.isNaN(numericFinal) && numericFinal >= currentNext
              ? numericFinal + 1
              : currentNext + 1;

          tx.set(
            profileRef,
            { ...this.profile, nextQuoteNumber: nextCounter },
            { merge: true }
          );
          tx.set(newDocRef, {
            ...payload,
            quoteNumber: finalNo,
            createdAt: nowIso
          });
          return finalNo;
        });

        return { id: newDocRef.id, ...payload, quoteNumber: assignedNumber, createdAt: nowIso };
      }

      const existingRef = doc(this.db, "users", uid, "quotes", quoteInput.id);
      await setDoc(existingRef, payload, { merge: true });
      return { id: quoteInput.id, ...payload };
    }

    // 本機模式儲存與自動跳號
    if (isNew || !quoteInput.id) {
      const currentNext = Number(this.profile.nextQuoteNumber) || 1;
      const finalNo = payload.quoteNumber || String(currentNext);
      const numericFinal = parseInt(finalNo, 10);
      if (!Number.isNaN(numericFinal) && numericFinal >= currentNext) {
        this.profile.nextQuoteNumber = numericFinal + 1;
      } else {
        this.profile.nextQuoteNumber = currentNext + 1;
      }

      const saved = {
        id: `local-${Date.now()}`,
        ...payload,
        quoteNumber: finalNo,
        createdAt: nowIso
      };
      this.quotes = [saved, ...this.quotes];
      this.persistLocal();
      this.emit();
      return saved;
    }

    const idx = this.quotes.findIndex((q) => q.id === quoteInput.id);
    const updated = {
      ...(idx >= 0 ? this.quotes[idx] : { createdAt: nowIso }),
      ...payload,
      id: quoteInput.id
    };
    if (idx >= 0) {
      this.quotes[idx] = updated;
    } else {
      this.quotes = [updated, ...this.quotes];
    }
    this.quotes.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    this.persistLocal();
    this.emit();
    return updated;
  }

  async deleteQuote(id) {
    if (!id) return;
    if (this.mode === "firebase-authed" && this.user) {
      const { doc, deleteDoc } = this.fb;
      await deleteDoc(doc(this.db, "users", this.user.uid, "quotes", id));
      return;
    }

    this.quotes = this.quotes.filter((q) => q.id !== id);
    this.persistLocal();
    this.emit();
  }
}
