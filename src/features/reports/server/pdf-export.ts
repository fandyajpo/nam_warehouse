import type { ReportResult } from "./report-service";

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export async function renderReportPdf(report: ReportResult): Promise<Uint8Array<ArrayBuffer>> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 36;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(28, 25, 23);
  doc.text(report.title, marginX, 44);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(87, 83, 78);
  doc.text(
    `Generated ${new Date(report.generatedAt).toISOString()} by ${report.generatedBy}`,
    marginX,
    60,
  );
  doc.text(
    report.filterSummary.length > 0 ? `Filters: ${report.filterSummary.join("  |  ")}` : "Filters: none (all records)",
    marginX,
    72,
    { maxWidth: pageWidth - marginX * 2 },
  );

  // Summary strip
  const summaryItems: Array<[string, string]> = [
    ["Records", formatNumber(report.totals.totalRecords)],
    ["Submitted", formatNumber(report.totals.submittedRecords)],
    ["Completion", `${report.totals.completionRate}%`],
    ["Total received", formatNumber(report.totals.totalReceived)],
    ["PASS", formatNumber(report.totals.totalPass)],
    ["REWORK", formatNumber(report.totals.totalRework)],
    ["REJECT", formatNumber(report.totals.totalReject)],
  ];
  const cardWidth = (pageWidth - marginX * 2) / summaryItems.length;
  const cardY = 92;
  summaryItems.forEach(([label, value], index) => {
    const x = marginX + index * cardWidth;
    doc.setDrawColor(214, 211, 209);
    doc.setFillColor(250, 250, 249);
    doc.roundedRect(x, cardY, cardWidth - 6, 42, 3, 3, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120, 113, 108);
    doc.text(label.toUpperCase(), x + 8, cardY + 15);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(28, 25, 23);
    doc.text(value, x + 8, cardY + 32);
  });

  autoTable(doc, {
    head: [report.table.columns.map((column) => column.label)],
    body: report.table.rows.map((row) =>
      report.table.columns.map((column) => String(row[column.key] ?? "")),
    ),
    startY: cardY + 58,
    margin: { left: marginX, right: marginX, top: 40, bottom: 42 },
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 5,
      textColor: [41, 37, 36],
      lineColor: [231, 229, 228],
      lineWidth: 0.4,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [28, 25, 23],
      textColor: [250, 250, 249],
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: Object.fromEntries(
      report.table.columns.map((column, index) => [
        index,
        { halign: column.align === "right" ? "right" : "left" },
      ]),
    ),
    tableWidth: "auto",
  });

  if (report.table.rows.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(10);
    doc.setTextColor(120, 113, 108);
    doc.text("No records match the selected filters.", marginX, cardY + 78);
  }

  let issueY = 0;
  const lastTable = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  if (lastTable?.finalY) issueY = lastTable.finalY + 20;

  if (report.issueNotes.length > 0) {
    if (issueY > pageHeight - 140) {
      doc.addPage();
      issueY = 56;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(28, 25, 23);
    doc.text("Inspection issue notes", marginX, issueY);
    autoTable(doc, {
      head: [["Receiving No.", "Parameter", "Notes"]],
      body: report.issueNotes.map((issue) => [issue.receivingNumber, issue.parameter, issue.notes]),
      startY: issueY + 8,
      margin: { left: marginX, right: marginX, top: 40, bottom: 42 },
      styles: { font: "helvetica", fontSize: 8, cellPadding: 4, overflow: "linebreak" },
      headStyles: { fillColor: [68, 64, 60], textColor: [250, 250, 249], fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 110 }, 1: { cellWidth: 150 } },
    });
  }

  if (report.truncated) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(180, 83, 9);
    doc.text(
      "The report was truncated to 5000 rows. Narrow the filters to see fewer records.",
      marginX,
      pageHeight - 26,
    );
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120, 113, 108);
    doc.text("QCMS — Quality Control Management System", marginX, pageHeight - 18);
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - marginX, pageHeight - 18, {
      align: "right",
    });
  }

  const arrayBuffer = doc.output("arraybuffer");
  return new Uint8Array(arrayBuffer);
}
