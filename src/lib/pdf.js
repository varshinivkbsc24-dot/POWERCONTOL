import jsPDF from "jspdf";

const company = {
  name: "VELU POWER CONTROL",
  tagline: "L.T. Panels, Starter Panels, Metering Panels, Capacitor Panels, Distribution Boards, Bus Ducts, Cable Tray, Race way & Junction Box",
  address: "# 3, 8th Cross, Sudhamanagar, Bangalore - 560 027",
  gstin: "29AVCPV5714F1ZC",
  mobiles: "90351 78435, 78922 13059",
  email: "velupowercontrol@gmail.com",
};

const money = (value) => `Rs. ${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const dateText = (value) => (value ? new Date(value).toLocaleDateString("en-IN") : "");

function line(doc, y) {
  doc.setDrawColor(30, 30, 30);
  doc.line(14, y, 196, y);
}

export function downloadQuotationPdf(quote, customer) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 16;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(company.name, 105, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(company.tagline, 105, y, { align: "center", maxWidth: 175 });
  y += 8;
  doc.setFontSize(8);
  doc.text(`${company.address} | Mob: ${company.mobiles} | GSTIN: ${company.gstin}`, 105, y, { align: "center" });
  y += 6;
  line(doc, y);
  y += 9;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("QUOTATION", 14, y);
  doc.setFontSize(10);
  doc.text(quote.quote_no || "", 196, y, { align: "right" });
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.text(`Date: ${dateText(quote.date)}`, 14, y);
  doc.text(`Valid until: ${dateText(quote.valid_until) || "As discussed"}`, 196, y, { align: "right" });
  y += 9;

  doc.setFont("helvetica", "bold");
  doc.text("To", 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(customer?.name || "Customer", 14, y);
  y += 5;
  if (customer?.contact_person) {
    doc.text(`Kind attn: ${customer.contact_person}`, 14, y);
    y += 5;
  }
  if (customer?.phone) {
    doc.text(`Phone: ${customer.phone}`, 14, y);
    y += 5;
  }
  if (customer?.address) {
    const wrapped = doc.splitTextToSize(customer.address, 110);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 4.5;
  }
  y += 4;

  doc.setFont("helvetica", "bold");
  doc.text(quote.subject || "Quotation", 14, y);
  y += 8;

  const startY = y;
  doc.setFillColor(15, 110, 86);
  doc.rect(14, y, 182, 8, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.5);
  doc.text("Sl", 17, y + 5.3);
  doc.text("Description", 27, y + 5.3);
  doc.text("Qty", 127, y + 5.3);
  doc.text("Rate", 146, y + 5.3);
  doc.text("Amount", 177, y + 5.3, { align: "right" });
  doc.setTextColor(0, 0, 0);
  y += 8;

  (quote.line_items || []).forEach((item, index) => {
    if (y > 250) {
      doc.addPage();
      y = 18;
    }
    const description = doc.splitTextToSize(item.description || "-", 92);
    const rowHeight = Math.max(9, description.length * 4.6 + 3);
    doc.rect(14, y, 182, rowHeight);
    doc.text(String(index + 1), 17, y + 5.5);
    doc.text(description, 27, y + 5.5);
    doc.text(String(item.qty || 0), 127, y + 5.5);
    doc.text(money(item.rate), 146, y + 5.5);
    doc.text(money((Number(item.qty) || 0) * (Number(item.rate) || 0)), 192, y + 5.5, { align: "right" });
    y += rowHeight;
  });

  if (y === startY + 8) {
    doc.rect(14, y, 182, 12);
    doc.text("No line items", 17, y + 7);
    y += 12;
  }

  y += 8;
  doc.setFont("helvetica", "normal");
  doc.text("Subtotal", 145, y);
  doc.text(money(quote.subtotal), 196, y, { align: "right" });
  y += 6;
  doc.text("GST 18%", 145, y);
  doc.text(money(quote.tax_amount), 196, y, { align: "right" });
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Grand Total", 145, y);
  doc.text(money(quote.grand_total), 196, y, { align: "right" });
  y += 12;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const notes = quote.notes || "Terms: Prices are valid for the mentioned validity period. Delivery and payment terms as discussed.";
  doc.text(doc.splitTextToSize(notes, 175), 14, y);
  y = Math.max(y + 24, 260);
  doc.text("For VELU POWER CONTROL", 196, y, { align: "right" });

  doc.save(`${quote.quote_no || "quotation"}.pdf`);
}
