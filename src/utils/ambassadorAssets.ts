import QRCode from "qrcode";
import jsPDF from "jspdf";
import { AmbassadorPayout, CampusAmbassador } from "@/services/ambassadorService";

export async function generateQrDataUrl(url: string, width = 320): Promise<string> {
  return QRCode.toDataURL(url, {
    width,
    margin: 2,
    color: {
      dark: "#003B2D",
      light: "#FFFFFF",
    },
    errorCorrectionLevel: "M",
  });
}

export async function downloadQrPng(url: string, referralCode: string): Promise<void> {
  const dataUrl = await generateQrDataUrl(url, 640);
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `voke_qr_${referralCode}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadCampusPosterPng(params: {
  url: string;
  collegeName: string;
  referralCode: string;
  couponCode?: string;
  discountPercent?: number;
}): Promise<void> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  // Warm cream Voke background
  ctx.fillStyle = "#F4EFE6";
  ctx.fillRect(0, 0, width, height);

  // Outer subtle card
  ctx.fillStyle = "#FAF7F2";
  ctx.strokeStyle = "#E3DACB";
  ctx.lineWidth = 3;
  roundRect(ctx, 64, 64, width - 128, height - 128, 36, true, true);

  // Top Forest Green Band
  ctx.fillStyle = "#003B2D";
  roundRect(ctx, 64, 64, width - 128, 220, 36, true, false);
  ctx.fillRect(64, 220, width - 128, 64);

  // Header text
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 54px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Voke AI", width / 2, 160);

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "500 28px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("AI Mock Interviews · DSA Prep · Resume Feedback", width / 2, 225);

  // Main Headline
  ctx.fillStyle = "#28211A";
  ctx.font = "bold 50px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("Ace Your Campus Placements", width / 2, 385);

  ctx.fillStyle = "#6E6358";
  ctx.font = "400 28px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText(`Scan to start practicing for free · ${params.collegeName}`, width / 2, 440);

  // QR Code Box
  const qrDataUrl = await generateQrDataUrl(params.url, 480);
  const qrImg = await loadImage(qrDataUrl);
  const qrBoxSize = 480;
  const qrX = (width - qrBoxSize) / 2;
  const qrY = 500;

  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#E3DACB";
  ctx.lineWidth = 3;
  roundRect(ctx, qrX - 24, qrY - 24, qrBoxSize + 48, qrBoxSize + 48, 28, true, true);
  ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

  // Coupon Pill (if configured)
  if (params.couponCode) {
    const badgeY = 1055;
    ctx.fillStyle = "#E6F4EE";
    ctx.strokeStyle = "#BBE5D3";
    ctx.lineWidth = 2;
    roundRect(ctx, 210, badgeY, width - 420, 86, 20, true, true);

    ctx.fillStyle = "#0D6B4A";
    ctx.font = "bold 30px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(
      `Use code ${params.couponCode} for ${params.discountPercent || 15}% OFF Pro/Elite`,
      width / 2,
      badgeY + 53
    );
  }

  // Footer URL
  ctx.fillStyle = "#6E6358";
  ctx.font = "500 24px monospace";
  ctx.fillText(params.url, width / 2, 1215);

  const outUrl = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = outUrl;
  a.download = `voke_campus_poster_${params.referralCode}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadPayoutReceiptPdf(params: {
  payout: AmbassadorPayout;
  ambassador: Omit<CampusAmbassador, "access_password_hash">;
}): void {
  const { payout, ambassador } = params;
  const doc = new jsPDF();

  // Warm cream header strip
  doc.setFillColor(0, 59, 45);
  doc.rect(0, 0, 210, 38, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Voke Campus Partners", 18, 19);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Commission Payout Settlement Receipt", 18, 28);

  // Receipt Meta
  doc.setTextColor(40, 33, 26);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Settlement Details", 18, 54);

  doc.setDrawColor(227, 218, 203);
  doc.line(18, 58, 192, 58);

  const paidDate = payout.paid_at
    ? new Date(payout.paid_at).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

  const rows: Array<[string, string]> = [
    ["Receipt ID", payout.id],
    ["Settlement Date", paidDate],
    ["Ambassador Name", ambassador.name],
    ["Email", ambassador.email],
    ["Campus / College", ambassador.college_name],
    ["Referral Code", ambassador.referral_code],
    ["UPI ID", ambassador.upi_id || "—"],
    ["Payment Method", payout.payment_method || "UPI"],
    ["UTR / Reference ID", payout.reference_id || "—"],
    ["Notes", payout.notes || "Campus Ambassador Commission Settlement"],
  ];

  let y = 70;
  doc.setFontSize(10);
  for (const [label, val] of rows) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(110, 99, 88);
    doc.text(label, 18, y);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(40, 33, 26);
    doc.text(String(val), 76, y);
    y += 10;
  }

  // Highlighted Total Box
  y += 6;
  doc.setFillColor(244, 239, 230);
  doc.setDrawColor(227, 218, 203);
  doc.roundedRect(18, y, 174, 24, 4, 4, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(110, 99, 88);
  doc.text("TOTAL AMOUNT PAID", 26, y + 15);

  doc.setFontSize(16);
  doc.setTextColor(0, 59, 45);
  doc.text(`INR ${Math.round(payout.amount_inr || 0).toLocaleString("en-IN")}`, 184, y + 15, {
    align: "right",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(125, 113, 101);
  doc.text(
    "This is a system-generated commission settlement receipt from Voke AI (tryvoke.in).",
    18,
    275
  );

  doc.save(`voke_payout_receipt_${payout.id.slice(0, 8)}.pdf`);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: boolean,
  stroke: boolean
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}
