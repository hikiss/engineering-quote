// 無浮水印 A4 PDF 與高解析圖片（PNG / JPG）匯出模組
// 統一在離屏固定寬度（794px = A4 96dpi）舞台渲染，確保手機與桌機匯出結果完全一致不跑版
// 行動裝置（iPhone / Android）優先使用系統原生分享選單（可直接傳 LINE 或儲存影像），桌機維持直接下載

import { renderQuoteHtml } from "./templates.js";

function sanitizeFilename(name) {
  return String(name || "報價單")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 60);
}

function buildExportFilename(quote, ext) {
  const no = quote.quoteNumber ? `#${quote.quoteNumber}` : "未編號";
  const client = quote.clientName || "客戶";
  const date = quote.issueDate || "";
  return sanitizeFilename(`報價單_${no}_${client}_${date}`) + `.${ext}`;
}

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

async function renderOffscreenCanvas(quote, profile) {
  if (typeof window.html2canvas !== "function") {
    throw new Error("匯出元件（html2canvas）尚未載入完成，請確認網路連線後重試。");
  }

  const stage = document.getElementById("exportStage");
  stage.innerHTML = `<div class="a4-paper" style="box-shadow:none;">${renderQuoteHtml(quote, profile)}</div>`;

  // 等待字型載入完成，避免中文切換閃動
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const target = stage.firstElementChild;
  const canvas = await window.html2canvas(target, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    width: 794,
    windowWidth: 794
  });

  stage.innerHTML = "";
  return canvas;
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("圖片轉換失敗，請再試一次。"));
      },
      mime,
      quality
    );
  });
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function deliverFile(blob, filename, mimeType) {
  if (isMobileDevice() && typeof navigator.share === "function" && typeof navigator.canShare === "function") {
    try {
      const file = new File([blob], filename, { type: mimeType });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename
        });
        return { filename, method: "shared" };
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        return { filename, method: "cancelled" };
      }
      // 若因瀏覽器安全限制（如 NotAllowedError）無法開啟分享面板，自動降級為一般下載
      console.warn("原生分享降級為檔案下載：", err);
    }
  }

  triggerBlobDownload(blob, filename);
  return { filename, method: "downloaded" };
}

export async function exportQuoteAsImage(quote, profile, format = "png") {
  const canvas = await renderOffscreenCanvas(quote, profile);
  const mime = format === "jpg" ? "image/jpeg" : "image/png";
  const quality = format === "jpg" ? 0.94 : 1.0;
  const blob = await canvasToBlob(canvas, mime, quality);
  const filename = buildExportFilename(quote, format);
  return deliverFile(blob, filename, mime);
}

export async function exportQuoteAsPdf(quote, profile) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error("PDF 元件（jsPDF）尚未載入完成，請確認網路連線後重試。");
  }

  const canvas = await renderOffscreenCanvas(quote, profile);
  const { jsPDF } = window.jspdf;

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true
  });

  const pageWidthMm = 210;
  const pageHeightMm = 297;
  const imgWidthMm = pageWidthMm;
  const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;
  const imgData = canvas.toDataURL("image/jpeg", 0.95);

  let remainingHeight = imgHeightMm;
  let yOffset = 0;

  pdf.addImage(imgData, "JPEG", 0, yOffset, imgWidthMm, imgHeightMm);
  remainingHeight -= pageHeightMm;

  // 若工程項目很多超過一頁 A4，自動接續分頁
  while (remainingHeight > 2) {
    yOffset -= pageHeightMm;
    pdf.addPage();
    pdf.addImage(imgData, "JPEG", 0, yOffset, imgWidthMm, imgHeightMm);
    remainingHeight -= pageHeightMm;
  }

  const filename = buildExportFilename(quote, "pdf");
  const blob = pdf.output("blob");
  return deliverFile(blob, filename, "application/pdf");
}
