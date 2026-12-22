import type { ReportCell, ReportResult } from "./report-service";

function displayCell(value: ReportCell): string | number {
  return value;
}

export async function renderReportExcel(report: ReportResult): Promise<Uint8Array<ArrayBuffer>> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "QCMS";
  workbook.created = new Date(report.generatedAt);

  const sheetNames: Record<ReportResult["type"], string> = {
    records: "QC Records",
    employees: "Employee Performance",
    suppliers: "Supplier Quality",
    daily: "Daily QC",
  };
  const worksheet = workbook.addWorksheet(sheetNames[report.type], {
    views: [{ state: "frozen", ySplit: 5 }],
  });

  const columnCount = report.table.columns.length;
  const lastColumnLetter = worksheet.getColumn(columnCount).letter;

  worksheet.mergeCells(`A1:${lastColumnLetter}1`);
  const titleCell = worksheet.getCell("A1");
  titleCell.value = report.title;
  titleCell.font = { bold: true, size: 16, color: { argb: "FF1C1917" } };
  titleCell.alignment = { vertical: "middle" };
  worksheet.getRow(1).height = 24;

  worksheet.mergeCells(`A2:${lastColumnLetter}2`);
  worksheet.getCell("A2").value = `Generated ${new Date(report.generatedAt).toISOString()} by ${report.generatedBy}`;
  worksheet.getCell("A2").font = { size: 10, color: { argb: "FF57534E" } };

  worksheet.mergeCells(`A3:${lastColumnLetter}3`);
  worksheet.getCell("A3").value =
    report.filterSummary.length > 0 ? `Filters — ${report.filterSummary.join(" · ")}` : "Filters — none (all records)";
  worksheet.getCell("A3").font = { size: 10, color: { argb: "FF57534E" } };

  const headerRow = worksheet.getRow(5);
  report.table.columns.forEach((column, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = column.label;
    cell.font = { bold: true, color: { argb: "FFFAFAF9" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C1917" } };
    cell.alignment = { vertical: "middle", horizontal: column.align === "right" ? "right" : "left" };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1C1917" } },
      bottom: { style: "thin", color: { argb: "FF1C1917" } },
      left: { style: "thin", color: { argb: "FF1C1917" } },
      right: { style: "thin", color: { argb: "FF1C1917" } },
    };
  });
  headerRow.height = 20;

  let rowNumber = 6;
  report.table.rows.forEach((row, rowIndex) => {
    const excelRow = worksheet.getRow(rowNumber);
    report.table.columns.forEach((column, columnIndex) => {
      const cell = excelRow.getCell(columnIndex + 1);
      cell.value = displayCell(row[column.key] ?? "");
      cell.font = { size: 10, color: { argb: "FF292524" } };
      cell.alignment = { vertical: "middle", horizontal: column.align === "right" ? "right" : "left" };
      cell.border = {
        bottom: { style: "hair", color: { argb: "FFD6D3D1" } },
      };
      if (rowIndex % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAFAF9" } };
      }
    });
    rowNumber += 1;
  });

  if (report.table.rows.length === 0) {
    worksheet.mergeCells(`A${rowNumber}:${lastColumnLetter}${rowNumber}`);
    const emptyCell = worksheet.getCell(`A${rowNumber}`);
    emptyCell.value = "No records match the selected filters.";
    emptyCell.font = { italic: true, color: { argb: "FF78716C" } };
    rowNumber += 1;
  }

  // Summary block
  rowNumber += 1;
  const summaryRows: Array<[string, string | number]> = [
    ["Total records", report.totals.totalRecords],
    ["Submitted records", report.totals.submittedRecords],
    ["Completion rate", `${report.totals.completionRate}%`],
    ["Total received", report.totals.totalReceived],
    ["PASS quantity", report.totals.totalPass],
    ["REWORK quantity", report.totals.totalRework],
    ["REJECT quantity", report.totals.totalReject],
  ];
  summaryRows.forEach(([label, value]) => {
    const labelCell = worksheet.getCell(rowNumber, 1);
    labelCell.value = label;
    labelCell.font = { bold: true, size: 10, color: { argb: "FF44403C" } };
    const valueCell = worksheet.getCell(rowNumber, 2);
    valueCell.value = value;
    valueCell.font = { size: 10, color: { argb: "FF1C1917" } };
    rowNumber += 1;
  });

  if (report.truncated) {
    rowNumber += 1;
    worksheet.mergeCells(`A${rowNumber}:${lastColumnLetter}${rowNumber}`);
    const noteCell = worksheet.getCell(`A${rowNumber}`);
    noteCell.value = "The report was truncated to 5000 rows. Narrow the filters to see fewer records.";
    noteCell.font = { italic: true, color: { argb: "FFB45309" } };
    rowNumber += 1;
  }

  if (report.issueNotes.length > 0) {
    rowNumber += 1;
    worksheet.mergeCells(`A${rowNumber}:${lastColumnLetter}${rowNumber}`);
    const issueTitle = worksheet.getCell(`A${rowNumber}`);
    issueTitle.value = "Inspection issue notes";
    issueTitle.font = { bold: true, size: 12, color: { argb: "FF1C1917" } };
    rowNumber += 1;

    const issueHeader = worksheet.getRow(rowNumber);
    ["Receiving No.", "Parameter", "Notes"].forEach((label, index) => {
      const cell = issueHeader.getCell(index + 1);
      cell.value = label;
      cell.font = { bold: true, color: { argb: "FFFAFAF9" }, size: 10 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF44403C" } };
    });
    rowNumber += 1;
    report.issueNotes.forEach((issue) => {
      const issueRow = worksheet.getRow(rowNumber);
      issueRow.getCell(1).value = issue.receivingNumber;
      issueRow.getCell(2).value = issue.parameter;
      issueRow.getCell(3).value = issue.notes;
      issueRow.getCell(3).alignment = { wrapText: true, vertical: "top" };
      rowNumber += 1;
    });
  }

  report.table.columns.forEach((column, index) => {
    const samples = report.table.rows.map((row) => String(row[column.key] ?? ""));
    const longest = Math.max(column.label.length, ...samples.map((value) => value.length), 8);
    worksheet.getColumn(index + 1).width = Math.min(Math.max(longest + 2, 10), 42);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
