// 雙模板報價單渲染與金額計算引擎

export const DEFAULT_AGREEMENT = "簽署本文件，即表示客戶同意本文件中所敘述的服務和條件。";

export const DEFAULT_COMPANY_PROFILE = {
  companyName: "範例工程行",
  taxId: "12345678",
  phone: "0912-345-678",
  bankCode: "822",
  bankAccount: "0000-0000-0000",
  paymentTerms: "如需施作訂金三成\n進場施作訂金三成\n完工前訂金三成\n驗收完畢一成",
  defaultTemplate: "simple",
  defaultTaxMode: "exclusive",
  nextQuoteNumber: 49
};

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatCurrency(amount) {
  const num = Math.round(Number(amount) || 0);
  return `NT$${num.toLocaleString("zh-TW")}`;
}

export function formatNumber(value) {
  const num = Number(value) || 0;
  return Number.isInteger(num)
    ? num.toLocaleString("zh-TW")
    : num.toLocaleString("zh-TW", { maximumFractionDigits: 2 });
}

export function formatDateSlashDMY(isoDate) {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateSlashYMD(isoDate) {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[0]}/${parts[1]}/${parts[2]}`;
}

export function calculateQuoteTotals(items = [], taxMode = "exclusive") {
  const rawSum = items.reduce((acc, item) => {
    const price = Number(item.price) || 0;
    const qty = Number(item.qty) || 0;
    return acc + Math.round(price * qty);
  }, 0);

  if (taxMode === "exempt") {
    return {
      subtotal: rawSum,
      taxAmount: 0,
      total: rawSum,
      taxLabel: "營業稅（免稅）",
      simpleTaxLabel: "TAX (0%)",
      taxModeLabel: "未稅／免稅"
    };
  }

  if (taxMode === "inclusive") {
    const subtotal = Math.round(rawSum / 1.05);
    const taxAmount = rawSum - subtotal;
    return {
      subtotal,
      taxAmount,
      total: rawSum,
      taxLabel: "內含營業稅 (5%)",
      simpleTaxLabel: "內含 TAX (5%)",
      taxModeLabel: "已含 5% 營業稅"
    };
  }

  // exclusive（預設：外加 5% 營業稅，同樣張 S1.jpg）
  const taxAmount = Math.round(rawSum * 0.05);
  return {
    subtotal: rawSum,
    taxAmount,
    total: rawSum + taxAmount,
    taxLabel: "營業稅 (5%)",
    simpleTaxLabel: "TAX (5%)",
    taxModeLabel: "外加 5% 營業稅"
  };
}

function buildNotesText(quote) {
  const lines = [];
  if (quote.bankCode && quote.bankCode.trim()) {
    lines.push(quote.bankCode.trim());
  }
  if (quote.bankAccount && quote.bankAccount.trim()) {
    lines.push(quote.bankAccount.trim());
  }
  if (quote.paymentTerms && quote.paymentTerms.trim()) {
    lines.push(quote.paymentTerms.trim());
  }
  return lines.join("\n");
}

/**
 * 渲染樣張簡潔版（改良自 S1.jpg：去浮水印、數字不折行）
 */
function renderSimpleTemplate(quote, profile) {
  const totals = calculateQuoteTotals(quote.items, quote.taxMode);
  const companyFull = `${profile.companyName || ""}${profile.taxId ? profile.taxId : ""}`.trim() || "工程行名稱";
  const rowsHtml = (quote.items || [])
    .map((item) => {
      const amount = Math.round((Number(item.price) || 0) * (Number(item.qty) || 0));
      const noteHtml =
        item.note && item.note.trim()
          ? `<div class="quote-item-note">${escapeHtml(item.note.trim())}</div>`
          : "";
      return `
        <tr>
          <td>
            <div class="quote-item-title">${escapeHtml(item.name || "—")}</div>
            ${noteHtml}
          </td>
          <td class="num">${formatCurrency(item.price)}</td>
          <td class="center">${formatNumber(item.qty)}</td>
          <td class="num">${formatCurrency(amount)}</td>
        </tr>
      `;
    })
    .join("");

  const notesText = buildNotesText(quote);
  const showTaxRow = quote.taxMode !== "exempt";

  return `
    <div class="tpl-simple">
      <div class="simple-top">
        <h1 class="simple-doc-title"><strong>SHARPBUILD</strong></h1>
        <div class="simple-top-right">${escapeHtml(companyFull)}</div>
      </div>

      <div class="simple-issuer">
        <div class="simple-issuer-name">${escapeHtml(companyFull)}</div>
        ${profile.phone ? `<div class="simple-issuer-phone">${escapeHtml(profile.phone)}</div>` : ""}
      </div>

      <div class="simple-meta-box">
        <div>
          <div class="meta-caption">賬單記到</div>
          <div class="meta-client">${escapeHtml(quote.clientName || "尚未填寫客戶名稱")}</div>
          ${quote.projectName ? `<div class="meta-project">${escapeHtml(quote.projectName)}</div>` : ""}
        </div>
        <div class="meta-right-grid">
          <div class="meta-right-label">報價單編號</div>
          <div class="meta-right-val">${escapeHtml(quote.quoteNumber || "—")}</div>
          <div class="meta-right-label">已開立</div>
          <div class="meta-right-val">${escapeHtml(formatDateSlashDMY(quote.issueDate))}</div>
        </div>
      </div>

      <table class="simple-table">
        <thead>
          <tr>
            <th>項目</th>
            <th class="num" style="width: 140px;">價錢</th>
            <th class="center" style="width: 78px;">數量</th>
            <th class="num" style="width: 150px;">金額</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="4" style="text-align:center;color:#9ca3af;">尚未新增工程項目</td></tr>`}
        </tbody>
      </table>

      <div class="simple-totals">
        <div class="simple-total-line">
          <span>小計</span>
          <span>${formatCurrency(totals.subtotal)}</span>
        </div>
        ${
          showTaxRow
            ? `<div class="simple-total-line">
                <span>${escapeHtml(totals.simpleTaxLabel)}</span>
                <span>${formatCurrency(totals.taxAmount)}</span>
              </div>`
            : ""
        }
        <div class="simple-total-line grand">
          <span>累計</span>
          <span>${formatCurrency(totals.total)}</span>
        </div>
      </div>

      ${notesText ? `<div class="simple-notes">${escapeHtml(notesText)}</div>` : ""}

      <div class="simple-sign-area">
        <div>${escapeHtml(quote.agreementText || DEFAULT_AGREEMENT)}</div>
        <div class="simple-sign-client">${escapeHtml(quote.clientName || "")}</div>
        <div class="simple-sign-line"></div>
        <div class="simple-sign-date">(   /   /   )</div>
      </div>
    </div>
  `;
}

/**
 * 渲染台灣工程正式版（工程報價單：含項次、單位、稅別與正式簽章欄）
 */
function renderFormalTemplate(quote, profile) {
  const totals = calculateQuoteTotals(quote.items, quote.taxMode);
  const rowsHtml = (quote.items || [])
    .map((item, idx) => {
      const amount = Math.round((Number(item.price) || 0) * (Number(item.qty) || 0));
      const noteHtml =
        item.note && item.note.trim()
          ? `<div class="quote-item-note">${escapeHtml(item.note.trim())}</div>`
          : "";
      return `
        <tr>
          <td class="center">${idx + 1}</td>
          <td>
            <div class="quote-item-title">${escapeHtml(item.name || "—")}</div>
            ${noteHtml}
          </td>
          <td class="center">${escapeHtml(item.unit || "式")}</td>
          <td class="center">${formatNumber(item.qty)}</td>
          <td class="num">${formatCurrency(item.price)}</td>
          <td class="num">${formatCurrency(amount)}</td>
        </tr>
      `;
    })
    .join("");

  const bankLine = [
    quote.bankCode ? `銀行代碼：${quote.bankCode}` : "",
    quote.bankAccount ? `匯款帳號：${quote.bankAccount}` : ""
  ]
    .filter(Boolean)
    .join("　");

  const termsCombined = [bankLine, quote.paymentTerms || ""].filter(Boolean).join("\n");

  return `
    <div class="tpl-formal">
      <div class="formal-header">
        <div>
          <div class="formal-title-eyebrow"><strong>SHARPBUILD</strong> · Engineering Quotation</div>
          <h1 class="formal-title">工程報價單</h1>
        </div>
        <div class="formal-company">
          <div class="formal-company-name">${escapeHtml(profile.companyName || "工程行名稱")}</div>
          <div class="formal-company-sub">
            ${profile.taxId ? `統編：${escapeHtml(profile.taxId)}` : ""}
            ${profile.taxId && profile.phone ? "　｜　" : ""}
            ${profile.phone ? `電話：${escapeHtml(profile.phone)}` : ""}
          </div>
        </div>
      </div>

      <div class="formal-info-grid">
        <div class="formal-box">
          <div class="formal-kv">
            <div class="formal-k">客戶名稱</div>
            <div class="formal-v">${escapeHtml(quote.clientName || "尚未填寫客戶名稱")}</div>
            ${
              quote.projectName
                ? `<div class="formal-k">工程案名</div><div class="formal-v">${escapeHtml(quote.projectName)}</div>`
                : ""
            }
          </div>
        </div>
        <div class="formal-box">
          <div class="formal-kv">
            <div class="formal-k">報價單號</div>
            <div class="formal-v">NO. ${escapeHtml(quote.quoteNumber || "—")}</div>
            <div class="formal-k">開立日期</div>
            <div class="formal-v">${escapeHtml(formatDateSlashYMD(quote.issueDate))}</div>
            <div class="formal-k">計稅方式</div>
            <div class="formal-v">${escapeHtml(totals.taxModeLabel)}</div>
          </div>
        </div>
      </div>

      <table class="formal-table">
        <thead>
          <tr>
            <th class="center" style="width: 52px;">項次</th>
            <th>工程項目與規格說明</th>
            <th class="center" style="width: 64px;">單位</th>
            <th class="center" style="width: 68px;">數量</th>
            <th class="num" style="width: 122px;">單價</th>
            <th class="num" style="width: 132px;">複價</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="6" style="text-align:center;color:#94a3b8;">尚未新增工程項目</td></tr>`}
        </tbody>
      </table>

      <div class="formal-bottom-grid">
        <div class="formal-terms-box">
          <div class="formal-terms-title">匯款資訊與付款條款</div>
          <div class="formal-terms-body">${escapeHtml(termsCombined || "無備註條款")}</div>
        </div>

        <div class="formal-summary-box">
          <div class="formal-sum-row">
            <span>未稅小計</span>
            <strong>${formatCurrency(totals.subtotal)}</strong>
          </div>
          <div class="formal-sum-row">
            <span>${escapeHtml(totals.taxLabel)}</span>
            <strong>${formatCurrency(totals.taxAmount)}</strong>
          </div>
          <div class="formal-sum-row grand">
            <span>報價總計</span>
            <span>${formatCurrency(totals.total)}</span>
          </div>
        </div>
      </div>

      <div class="formal-sign-box">
        <div class="formal-sign-note">
          ${escapeHtml(quote.agreementText || DEFAULT_AGREEMENT)}
        </div>
        <div class="formal-sign-right">
          <div class="formal-sign-title">客戶確認簽章（${escapeHtml(quote.clientName || "客戶")}）</div>
          <div class="formal-sign-line"></div>
          <div class="formal-sign-date">簽署日期：　　　年　　　月　　　日</div>
        </div>
      </div>
    </div>
  `;
}

export function renderQuoteHtml(quote, profile) {
  if (quote.template === "formal") {
    return renderFormalTemplate(quote, profile);
  }
  return renderSimpleTemplate(quote, profile);
}
