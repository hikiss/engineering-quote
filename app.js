// 工程報價單產生器系統 — 主控制器

import { QuoteStore } from "./store.js";
import {
  DEFAULT_AGREEMENT,
  calculateQuoteTotals,
  escapeHtml,
  formatCurrency,
  formatDateSlashYMD,
  renderQuoteHtml
} from "./templates.js";
import { exportQuoteAsImage, exportQuoteAsPdf } from "./exporter.js";

const store = new QuoteStore();

let currentQuote = null;
let isEditingExisting = false;
let mobilePane = "form"; // "form" | "preview"
let toastTimer = null;

// ---------- DOM 快取 ----------
const el = {
  syncBadge: document.getElementById("syncStatusBadge"),
  historyCountBadge: document.getElementById("historyCountBadge"),
  setupGuideBtn: document.getElementById("setupGuideBtn"),
  openGuideInlineBtn: document.getElementById("openGuideInlineBtn"),
  demoBanner: document.getElementById("demoBanner"),
  userChip: document.getElementById("userChip"),
  userAvatar: document.getElementById("userAvatar"),
  userName: document.getElementById("userName"),
  authBtn: document.getElementById("authBtn"),

  navTabs: document.querySelectorAll(".nav-tab"),
  views: {
    editor: document.getElementById("view-editor"),
    history: document.getElementById("view-history"),
    settings: document.getElementById("view-settings")
  },

  editorGrid: document.querySelector(".editor-grid"),
  mobileModeBtns: document.querySelectorAll(".mode-pill"),
  editorHeading: document.getElementById("editorHeading"),
  editorSubheading: document.getElementById("editorSubheading"),
  newQuoteBtn: document.getElementById("newQuoteBtn"),

  templateSelect: document.getElementById("templateSelect"),
  taxModeSelect: document.getElementById("taxModeSelect"),
  quoteNumberInput: document.getElementById("quoteNumberInput"),
  issueDateInput: document.getElementById("issueDateInput"),
  clientNameInput: document.getElementById("clientNameInput"),
  projectNameInput: document.getElementById("projectNameInput"),

  itemsContainer: document.getElementById("itemsContainer"),
  addItemBtn: document.getElementById("addItemBtn"),
  formSubtotal: document.getElementById("formSubtotal"),
  formTaxLabel: document.getElementById("formTaxLabel"),
  formTax: document.getElementById("formTax"),
  formTotal: document.getElementById("formTotal"),

  bankCodeInput: document.getElementById("bankCodeInput"),
  bankAccountInput: document.getElementById("bankAccountInput"),
  paymentTermsInput: document.getElementById("paymentTermsInput"),
  agreementTextInput: document.getElementById("agreementTextInput"),
  applyCompanyDefaultsBtn: document.getElementById("applyCompanyDefaultsBtn"),

  saveQuoteBtn: document.getElementById("saveQuoteBtn"),
  duplicateCurrentBtn: document.getElementById("duplicateCurrentBtn"),

  tplQuickBtns: document.querySelectorAll(".tpl-btn"),
  exportPdfBtn: document.getElementById("exportPdfBtn"),
  exportPngBtn: document.getElementById("exportPngBtn"),
  exportJpgBtn: document.getElementById("exportJpgBtn"),
  printBtn: document.getElementById("printBtn"),
  previewStageWrapper: document.querySelector(".preview-stage-wrapper"),
  previewScaleContainer: document.getElementById("previewScaleContainer"),
  quotePreviewPaper: document.getElementById("quotePreviewPaper"),

  historyNewBtn: document.getElementById("historyNewBtn"),
  historySearchInput: document.getElementById("historySearchInput"),
  historyList: document.getElementById("historyList"),

  settingCompanyName: document.getElementById("settingCompanyName"),
  settingTaxId: document.getElementById("settingTaxId"),
  settingPhone: document.getElementById("settingPhone"),
  settingNextNumber: document.getElementById("settingNextNumber"),
  settingBankCode: document.getElementById("settingBankCode"),
  settingBankAccount: document.getElementById("settingBankAccount"),
  settingDefaultTemplate: document.getElementById("settingDefaultTemplate"),
  settingDefaultTaxMode: document.getElementById("settingDefaultTaxMode"),
  settingPaymentTerms: document.getElementById("settingPaymentTerms"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),

  setupModal: document.getElementById("setupModal"),
  closeSetupModalBtn: document.getElementById("closeSetupModalBtn"),
  closeSetupModalFooterBtn: document.getElementById("closeSetupModalFooterBtn"),
  toast: document.getElementById("toast")
};

// ---------- 工具函式 ----------
function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add("hidden");
  }, 2800);
}

function createBlankQuote(profile) {
  return {
    id: null,
    quoteNumber: String(profile.nextQuoteNumber || 1),
    issueDate: getTodayIso(),
    template: profile.defaultTemplate || "simple",
    taxMode: profile.defaultTaxMode || "exclusive",
    clientName: "",
    projectName: "",
    items: [{ name: "", note: "", unit: "式", price: 0, qty: 1 }],
    bankCode: profile.bankCode || "",
    bankAccount: profile.bankAccount || "",
    paymentTerms: profile.paymentTerms || "",
    agreementText: DEFAULT_AGREEMENT
  };
}

// ---------- 視圖切換 ----------
function switchView(viewName) {
  el.navTabs.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });
  Object.entries(el.views).forEach(([key, section]) => {
    section.classList.toggle("active", key === viewName);
  });
  if (viewName === "editor") {
    requestAnimationFrame(updatePreviewScale);
  }
}

function setMobilePane(pane) {
  mobilePane = pane;
  el.mobileModeBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mobilePane === pane);
  });
  el.editorGrid.classList.toggle("mobile-show-form", pane === "form");
  el.editorGrid.classList.toggle("mobile-show-preview", pane === "preview");
  if (pane === "preview") {
    requestAnimationFrame(updatePreviewScale);
  }
}

// ---------- 預覽縮放（讓 794px A4 完美塞進手機或窄螢幕，且絕不產生水平溢位） ----------
function updatePreviewScale() {
  const wrapper = el.previewStageWrapper;
  const container = el.previewScaleContainer;
  const paper = el.quotePreviewPaper;
  if (!wrapper || !container || !paper) return;

  const style = window.getComputedStyle(wrapper);
  const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  const availableWidth = wrapper.clientWidth - padX;
  if (availableWidth <= 0) return;

  const scale = Math.min(1, availableWidth / 794);
  paper.style.transform = `scale(${scale})`;
  const paperHeight = paper.offsetHeight || 1123;
  container.style.width = `${Math.floor(794 * scale)}px`;
  container.style.height = `${Math.ceil(paperHeight * scale)}px`;
}

// ---------- 編輯表單同步 ----------
function loadQuoteIntoEditor(quote, { existing = false } = {}) {
  currentQuote = {
    ...quote,
    items: (quote.items || []).length
      ? quote.items.map((it) => ({ note: "", ...it }))
      : [{ name: "", note: "", unit: "式", price: 0, qty: 1 }]
  };
  isEditingExisting = existing;

  el.editorHeading.textContent = existing
    ? `編輯報價單 #${currentQuote.quoteNumber || "—"}`
    : "新增報價單";
  el.editorSubheading.textContent = existing
    ? "修改後按「儲存變更」即可更新紀錄，或點「複製為新單」開立下一筆"
    : "填寫完成後可即時預覽並匯出無浮水印 PDF／圖片";
  el.saveQuoteBtn.textContent = existing ? "儲存變更" : "儲存報價單";
  el.duplicateCurrentBtn.classList.toggle("hidden", !existing);

  el.templateSelect.value = currentQuote.template || "simple";
  el.taxModeSelect.value = currentQuote.taxMode || "exclusive";
  el.quoteNumberInput.value = currentQuote.quoteNumber || "";
  el.issueDateInput.value = currentQuote.issueDate || getTodayIso();
  el.clientNameInput.value = currentQuote.clientName || "";
  el.projectNameInput.value = currentQuote.projectName || "";
  el.bankCodeInput.value = currentQuote.bankCode || "";
  el.bankAccountInput.value = currentQuote.bankAccount || "";
  el.paymentTermsInput.value = currentQuote.paymentTerms || "";
  el.agreementTextInput.value = currentQuote.agreementText || DEFAULT_AGREEMENT;

  syncTemplateButtons();
  renderItemsEditor();
  renderPreviewAndTotals();
}

function syncTemplateButtons() {
  el.tplQuickBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tpl === currentQuote.template);
  });
}

function renderItemsEditor() {
  el.itemsContainer.innerHTML = currentQuote.items
    .map((item, idx) => {
      const amount = Math.round((Number(item.price) || 0) * (Number(item.qty) || 0));
      return `
        <div class="item-card" data-idx="${idx}">
          <div class="item-card-top">
            <span class="item-index">項目 #${idx + 1}</span>
            <div class="item-card-actions">
              <button type="button" class="icon-btn move-up" data-idx="${idx}" title="上移" ${idx === 0 ? "disabled" : ""}>↑</button>
              <button type="button" class="icon-btn move-down" data-idx="${idx}" title="下移" ${idx === currentQuote.items.length - 1 ? "disabled" : ""}>↓</button>
              <button type="button" class="icon-btn delete remove-item" data-idx="${idx}" title="刪除">✕</button>
            </div>
          </div>
          <input
            type="text"
            class="item-name-input"
            data-field="name"
            data-idx="${idx}"
            placeholder="輸入工程項目名稱（例如：油漆工程、壁紙拆除）"
            value="${escapeHtml(item.name)}"
          />
          <div class="item-nums-row">
            <div class="mini-field">
              <span>單價 (NT$)</span>
              <input type="number" inputmode="numeric" min="0" step="1" data-field="price" data-idx="${idx}" value="${item.price ?? 0}" />
            </div>
            <div class="mini-field">
              <span>數量</span>
              <input type="number" inputmode="decimal" min="0" step="any" data-field="qty" data-idx="${idx}" value="${item.qty ?? 1}" />
            </div>
            <div class="mini-field">
              <span>單位</span>
              <input type="text" list="unitSuggestions" data-field="unit" data-idx="${idx}" value="${escapeHtml(item.unit || "式")}" placeholder="式" />
            </div>
            <div class="mini-field">
              <span>複價</span>
              <div class="item-amount-display" id="itemAmount-${idx}">${formatCurrency(amount)}</div>
            </div>
          </div>
          <div class="item-note-wrap">
            <textarea
              class="item-note-input"
              rows="1"
              data-field="note"
              data-idx="${idx}"
              placeholder="備註說明（選填，例如：施作位置、使用材料或工法說明）"
            >${escapeHtml(item.note || "")}</textarea>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderPreviewAndTotals() {
  if (!currentQuote) return;
  const totals = calculateQuoteTotals(currentQuote.items, currentQuote.taxMode);
  el.formSubtotal.textContent = formatCurrency(totals.subtotal);
  el.formTaxLabel.textContent = totals.taxLabel;
  el.formTax.textContent = formatCurrency(totals.taxAmount);
  el.formTotal.textContent = formatCurrency(totals.total);

  el.quotePreviewPaper.innerHTML = renderQuoteHtml(currentQuote, store.profile);
  requestAnimationFrame(updatePreviewScale);
}

// ---------- 歷史紀錄列表 ----------
function renderHistoryList() {
  const keyword = (el.historySearchInput.value || "").trim().toLowerCase();
  const list = store.quotes.filter((q) => {
    if (!keyword) return true;
    const hay = [
      q.quoteNumber,
      q.clientName,
      q.projectName,
      ...(q.items || []).map((i) => i.name)
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(keyword);
  });

  el.historyCountBadge.textContent = String(store.quotes.length);

  if (!list.length) {
    el.historyList.innerHTML = `
      <div class="history-empty">
        ${keyword ? "找不到符合條件的報價單。" : "目前還沒有儲存任何報價單，點右上角「新增報價單」開始吧！"}
      </div>
    `;
    return;
  }

  el.historyList.innerHTML = list
    .map((q) => {
      const tplLabel = q.template === "formal" ? "台灣工程正式版" : "樣張簡潔版";
      const itemSummary = (q.items || [])
        .slice(0, 3)
        .map((i) => i.name)
        .filter(Boolean)
        .join("、");
      return `
        <div class="history-item">
          <div class="history-meta">
            <div class="history-title-row">
              <span class="quote-no-tag">#${escapeHtml(q.quoteNumber || "未編號")}</span>
              <span class="history-client">${escapeHtml(q.clientName || "未填寫客戶")}</span>
              <span class="tpl-tag">${tplLabel}</span>
            </div>
            <div class="history-sub">
              ${escapeHtml(formatDateSlashYMD(q.issueDate))}
              ${itemSummary ? ` · ${escapeHtml(itemSummary)}` : ""}
            </div>
          </div>
          <div class="history-right">
            <div class="history-amount">${formatCurrency(q.total)}</div>
            <div class="history-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${escapeHtml(q.id)}">開啟編輯</button>
              <button type="button" class="btn btn-primary btn-sm" data-action="duplicate" data-id="${escapeHtml(q.id)}">複製新單</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(q.id)}">刪除</button>
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

// ---------- 設定頁 ----------
function renderSettingsForm(profile) {
  el.settingCompanyName.value = profile.companyName || "";
  el.settingTaxId.value = profile.taxId || "";
  el.settingPhone.value = profile.phone || "";
  el.settingNextNumber.value = profile.nextQuoteNumber || 1;
  el.settingBankCode.value = profile.bankCode || "";
  el.settingBankAccount.value = profile.bankAccount || "";
  el.settingDefaultTemplate.value = profile.defaultTemplate || "simple";
  el.settingDefaultTaxMode.value = profile.defaultTaxMode || "exclusive";
  el.settingPaymentTerms.value = profile.paymentTerms || "";
}

// ---------- 同步狀態與登入 UI ----------
function renderAuthAndSyncUI(snapshot) {
  const { mode, configured, user } = snapshot;

  if (!configured) {
    el.syncBadge.textContent = "本機體驗模式";
    el.syncBadge.className = "sync-badge sync-local";
    el.demoBanner.classList.remove("hidden");
    el.setupGuideBtn.classList.remove("hidden");
    el.userChip.classList.add("hidden");
    el.authBtn.textContent = "設定雲端同步";
    return;
  }

  el.demoBanner.classList.add("hidden");
  el.setupGuideBtn.classList.add("hidden");

  if (mode === "firebase-authed" && user) {
    el.syncBadge.textContent = "Firebase 雲端同步中";
    el.syncBadge.className = "sync-badge sync-cloud";
    el.userChip.classList.remove("hidden");
    el.userName.textContent = user.displayName || user.email || "已登入";
    if (user.photoURL) {
      el.userAvatar.src = user.photoURL;
      el.userAvatar.classList.remove("hidden");
    } else {
      el.userAvatar.classList.add("hidden");
    }
    el.authBtn.textContent = "登出";
    el.authBtn.classList.replace("btn-primary", "btn-secondary");
  } else {
    el.syncBadge.textContent = "尚未登入（本機模式）";
    el.syncBadge.className = "sync-badge sync-offline";
    el.userChip.classList.add("hidden");
    el.authBtn.textContent = "Google 登入同步";
    el.authBtn.classList.replace("btn-secondary", "btn-primary");
  }
}

// ---------- 複製舊單邏輯 ----------
function duplicateQuote(sourceQuote) {
  const cloned = {
    ...sourceQuote,
    id: null,
    quoteNumber: String(store.profile.nextQuoteNumber || 1),
    issueDate: getTodayIso(),
    items: (sourceQuote.items || []).map((i) => ({ ...i }))
  };
  loadQuoteIntoEditor(cloned, { existing: false });
  switchView("editor");
  setMobilePane("form");
  showToast(`已複製為新報價單 #${cloned.quoteNumber}，可直接修改內容`);
}

// ---------- 事件綁定 ----------
function bindEvents() {
  // 主導覽切換
  el.navTabs.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // 手機填寫/預覽切換
  el.mobileModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => setMobilePane(btn.dataset.mobilePane));
  });

  // 監聽預覽容器寬度變化（旋轉手機或拉動視窗時自動縮放 A4）
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => updatePreviewScale());
    ro.observe(el.previewStageWrapper);
  }
  window.addEventListener("resize", updatePreviewScale);

  // 表單欄位雙向綁定
  const bindInput = (node, key, extraFn) => {
    node.addEventListener("input", () => {
      if (!currentQuote) return;
      currentQuote[key] = node.value;
      if (extraFn) extraFn();
      renderPreviewAndTotals();
    });
  };

  bindInput(el.templateSelect, "template", syncTemplateButtons);
  bindInput(el.taxModeSelect, "taxMode");
  bindInput(el.quoteNumberInput, "quoteNumber");
  bindInput(el.issueDateInput, "issueDate");
  bindInput(el.clientNameInput, "clientName");
  bindInput(el.projectNameInput, "projectName");
  bindInput(el.bankCodeInput, "bankCode");
  bindInput(el.bankAccountInput, "bankAccount");
  bindInput(el.paymentTermsInput, "paymentTerms");
  bindInput(el.agreementTextInput, "agreementText");

  // 預覽工具列快速切模板
  el.tplQuickBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!currentQuote) return;
      currentQuote.template = btn.dataset.tpl;
      el.templateSelect.value = currentQuote.template;
      syncTemplateButtons();
      renderPreviewAndTotals();
    });
  });

  // 項目明細編輯（事件委派）
  el.itemsContainer.addEventListener("input", (e) => {
    const target = e.target;
    const field = target.dataset.field;
    const idx = Number(target.dataset.idx);
    if (!field || Number.isNaN(idx) || !currentQuote?.items[idx]) return;

    const item = currentQuote.items[idx];
    if (field === "price" || field === "qty") {
      item[field] = target.value === "" ? 0 : Number(target.value);
    } else {
      item[field] = target.value;
    }

    const amountEl = document.getElementById(`itemAmount-${idx}`);
    if (amountEl) {
      amountEl.textContent = formatCurrency(
        Math.round((Number(item.price) || 0) * (Number(item.qty) || 0))
      );
    }
    renderPreviewAndTotals();
  });

  el.itemsContainer.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    if (Number.isNaN(idx)) return;

    if (btn.classList.contains("remove-item")) {
      if (currentQuote.items.length === 1) {
        currentQuote.items[0] = { name: "", note: "", unit: "式", price: 0, qty: 1 };
      } else {
        currentQuote.items.splice(idx, 1);
      }
      renderItemsEditor();
      renderPreviewAndTotals();
    } else if (btn.classList.contains("move-up") && idx > 0) {
      [currentQuote.items[idx - 1], currentQuote.items[idx]] = [
        currentQuote.items[idx],
        currentQuote.items[idx - 1]
      ];
      renderItemsEditor();
      renderPreviewAndTotals();
    } else if (btn.classList.contains("move-down") && idx < currentQuote.items.length - 1) {
      [currentQuote.items[idx + 1], currentQuote.items[idx]] = [
        currentQuote.items[idx],
        currentQuote.items[idx + 1]
      ];
      renderItemsEditor();
      renderPreviewAndTotals();
    }
  });

  el.addItemBtn.addEventListener("click", () => {
    currentQuote.items.push({ name: "", note: "", unit: "式", price: 0, qty: 1 });
    renderItemsEditor();
    renderPreviewAndTotals();
    const lastInput = el.itemsContainer.querySelector(
      `.item-name-input[data-idx="${currentQuote.items.length - 1}"]`
    );
    if (lastInput) lastInput.focus();
  });

  // 套用公司預設匯款與條款
  el.applyCompanyDefaultsBtn.addEventListener("click", () => {
    currentQuote.bankCode = store.profile.bankCode || "";
    currentQuote.bankAccount = store.profile.bankAccount || "";
    currentQuote.paymentTerms = store.profile.paymentTerms || "";
    el.bankCodeInput.value = currentQuote.bankCode;
    el.bankAccountInput.value = currentQuote.bankAccount;
    el.paymentTermsInput.value = currentQuote.paymentTerms;
    renderPreviewAndTotals();
    showToast("已套用公司預設匯款資訊與付款條款");
  });

  // 開新空白單
  const openBlankHandler = () => {
    loadQuoteIntoEditor(createBlankQuote(store.profile), { existing: false });
    switchView("editor");
    setMobilePane("form");
    showToast(`已建立新報價單 #${currentQuote.quoteNumber}`);
  };
  el.newQuoteBtn.addEventListener("click", openBlankHandler);
  el.historyNewBtn.addEventListener("click", openBlankHandler);

  // 儲存報價單
  el.saveQuoteBtn.addEventListener("click", async () => {
    if (!currentQuote.clientName.trim()) {
      showToast("請先填寫「客戶名稱」再儲存");
      el.clientNameInput.focus();
      return;
    }
    el.saveQuoteBtn.disabled = true;
    try {
      const saved = await store.saveQuote(currentQuote, { isNew: !isEditingExisting });
      loadQuoteIntoEditor(saved, { existing: true });
      showToast(
        store.mode === "firebase-authed"
          ? `已雲端同步報價單 #${saved.quoteNumber}`
          : `已儲存報價單 #${saved.quoteNumber}（本機）`
      );
    } catch (err) {
      console.error(err);
      showToast(`儲存失敗：${err.message || "請稍後再試"}`);
    } finally {
      el.saveQuoteBtn.disabled = false;
    }
  });

  // 複製目前報價單
  el.duplicateCurrentBtn.addEventListener("click", () => {
    if (currentQuote) duplicateQuote(currentQuote);
  });

  // 匯出按鈕
  const runExport = async (btn, label, fn) => {
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "產生中...";
    try {
      const result = await fn();
      if (result?.method === "shared") {
        showToast("已開啟分享選單（可直接傳 LINE 或儲存影像）");
      } else if (result?.method === "cancelled") {
        showToast("已取消分享");
      } else {
        showToast(`已下載 ${result?.filename || ""}`);
      }
    } catch (err) {
      console.error(err);
      showToast(err.message || `${label}匯出失敗`);
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  };

  el.exportPdfBtn.addEventListener("click", () =>
    runExport(el.exportPdfBtn, "PDF", () => exportQuoteAsPdf(currentQuote, store.profile))
  );
  el.exportPngBtn.addEventListener("click", () =>
    runExport(el.exportPngBtn, "PNG", () => exportQuoteAsImage(currentQuote, store.profile, "png"))
  );
  el.exportJpgBtn.addEventListener("click", () =>
    runExport(el.exportJpgBtn, "JPG", () => exportQuoteAsImage(currentQuote, store.profile, "jpg"))
  );
  el.printBtn.addEventListener("click", () => window.print());

  // 歷史紀錄搜尋與動作
  el.historySearchInput.addEventListener("input", renderHistoryList);
  el.historyList.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const target = store.quotes.find((q) => q.id === id);
    if (!target) return;

    if (action === "edit") {
      loadQuoteIntoEditor(target, { existing: true });
      switchView("editor");
      setMobilePane("form");
    } else if (action === "duplicate") {
      duplicateQuote(target);
    } else if (action === "delete") {
      if (!confirm(`確定要刪除報價單 #${target.quoteNumber}（${target.clientName}）嗎？`)) {
        return;
      }
      try {
        await store.deleteQuote(id);
        if (isEditingExisting && currentQuote?.id === id) {
          loadQuoteIntoEditor(createBlankQuote(store.profile), { existing: false });
        }
        showToast("已刪除報價單");
      } catch (err) {
        showToast(`刪除失敗：${err.message || "請稍後再試"}`);
      }
    }
  });

  // 公司設定儲存
  el.saveSettingsBtn.addEventListener("click", async () => {
    el.saveSettingsBtn.disabled = true;
    try {
      await store.saveProfile({
        companyName: el.settingCompanyName.value.trim(),
        taxId: el.settingTaxId.value.trim(),
        phone: el.settingPhone.value.trim(),
        nextQuoteNumber: parseInt(el.settingNextNumber.value, 10) || 1,
        bankCode: el.settingBankCode.value.trim(),
        bankAccount: el.settingBankAccount.value.trim(),
        defaultTemplate: el.settingDefaultTemplate.value,
        defaultTaxMode: el.settingDefaultTaxMode.value,
        paymentTerms: el.settingPaymentTerms.value
      });
      renderPreviewAndTotals();
      showToast("已儲存公司基本資料與預設值");
    } catch (err) {
      showToast(`設定儲存失敗：${err.message || "請稍後再試"}`);
    } finally {
      el.saveSettingsBtn.disabled = false;
    }
  });

  // 登入／登出與 Firebase 教學彈窗
  const openModal = () => el.setupModal.classList.remove("hidden");
  const closeModal = () => el.setupModal.classList.add("hidden");

  el.setupGuideBtn.addEventListener("click", openModal);
  el.openGuideInlineBtn.addEventListener("click", openModal);
  el.closeSetupModalBtn.addEventListener("click", closeModal);
  el.closeSetupModalFooterBtn.addEventListener("click", closeModal);
  el.setupModal.addEventListener("click", (e) => {
    if (e.target === el.setupModal) closeModal();
  });

  el.authBtn.addEventListener("click", async () => {
    if (!store.configured) {
      openModal();
      return;
    }
    if (store.mode === "firebase-authed") {
      await store.signOut();
      showToast("已登出 Google 帳號");
      return;
    }
    try {
      await store.signIn();
      showToast("Google 登入成功，已同步雲端資料");
    } catch (err) {
      if (err?.code !== "auth/popup-closed-by-user") {
        showToast(`登入失敗：${err.message || "請確認 Firebase 授權網域設定"}`);
      }
    }
  });
}

// ---------- 啟動 ----------
let hasBootstrappedQuote = false;

store.subscribe((snapshot) => {
  renderAuthAndSyncUI(snapshot);
  renderSettingsForm(snapshot.profile);
  renderHistoryList();

  if (!hasBootstrappedQuote) {
    hasBootstrappedQuote = true;
    if (snapshot.quotes.length > 0) {
      loadQuoteIntoEditor(snapshot.quotes[0], { existing: true });
    } else {
      loadQuoteIntoEditor(createBlankQuote(snapshot.profile), { existing: false });
    }
  } else {
    renderPreviewAndTotals();
  }
});

bindEvents();
setMobilePane("form");
store.init();
