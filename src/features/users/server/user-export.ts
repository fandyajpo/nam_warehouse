import { format } from "date-fns";
import type { UserExportData } from "./user-service";
import { ROLE_META } from "@/features/qc/constants";

const USER_COLUMNS = [
  { key: "name", label: "Name" },
  { key: "email", label: "Email" },
  { key: "role", label: "Role" },
  { key: "status", label: "Status" },
  { key: "emailVerified", label: "Email verified" },
  { key: "createdAt", label: "Created" },
  { key: "updatedAt", label: "Last updated" },
] as const;

function userRows(data: UserExportData): string[][] {
  return data.users.map((row) => [
    row.name,
    row.email,
    ROLE_META[row.role].label,
    row.isActive ? (row.mustSetPassword ? "Invited" : "Active") : "Inactive",
    row.emailVerified ? "Yes" : "No",
    format(new Date(row.createdAt), "yyyy-MM-dd HH:mm"),
    format(new Date(row.updatedAt), "yyyy-MM-dd HH:mm"),
  ]);
}

function filterLine(data: UserExportData): string {
  return data.filterSummary.length > 0 ? `Filters — ${data.filterSummary.join(" · ")}` : "Filters — none (all users)";
}

export async function renderUsersExcel(data: UserExportData): Promise<Uint8Array<ArrayBuffer>> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "QCMS";
  workbook.created = new Date(data.generatedAt);

  const worksheet = workbook.addWorksheet("Users", { views: [{ state: "frozen", ySplit: 5 }] });
  const lastColumnLetter = worksheet.getColumn(USER_COLUMNS.length).letter;

  worksheet.mergeCells(`A1:${lastColumnLetter}1`);
  const titleCell = worksheet.getCell("A1");
  titleCell.value = "Users & Roles";
  titleCell.font = { bold: true, size: 16, color: { argb: "FF1A1A1A" } };
  worksheet.getRow(1).height = 24;

  worksheet.mergeCells(`A2:${lastColumnLetter}2`);
  worksheet.getCell("A2").value = `Generated ${new Date(data.generatedAt).toISOString()} by ${data.generatedBy}`;
  worksheet.getCell("A2").font = { size: 10, color: { argb: "FF665F57" } };

  worksheet.mergeCells(`A3:${lastColumnLetter}3`);
  worksheet.getCell("A3").value = filterLine(data);
  worksheet.getCell("A3").font = { size: 10, color: { argb: "FF665F57" } };

  const headerRow = worksheet.getRow(5);
  USER_COLUMNS.forEach((column, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = column.label;
    cell.font = { bold: true, color: { argb: "FFFAFAF9" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF6B0A11" } };
  });
  headerRow.height = 20;

  const rowsData = userRows(data);
  rowsData.forEach((row, rowIndex) => {
    const excelRow = worksheet.getRow(6 + rowIndex);
    row.forEach((value, columnIndex) => {
      const cell = excelRow.getCell(columnIndex + 1);
      cell.value = value;
      cell.font = { size: 10, color: { argb: "FF1A1A1A" } };
      cell.border = { bottom: { style: "hair", color: { argb: "FFD6D3D1" } } };
      if (rowIndex % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF6F4F1" } };
      }
    });
  });

  USER_COLUMNS.forEach((column, index) => {
    const samples = rowsData.map((row) => row[index] ?? "");
    const longest = Math.max(column.label.length, ...samples.map((value) => value.length), 8);
    worksheet.getColumn(index + 1).width = Math.min(Math.max(longest + 2, 10), 42);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

export async function renderUsersPdf(data: UserExportData): Promise<Uint8Array<ArrayBuffer>> {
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
  doc.setTextColor(26, 26, 26);
  doc.text("Users & Roles", marginX, 44);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(102, 95, 87);
  doc.text(`Generated ${new Date(data.generatedAt).toISOString()} by ${data.generatedBy}`, marginX, 60);
  doc.text(filterLine(data), marginX, 72, { maxWidth: pageWidth - marginX * 2 });

  autoTable(doc, {
    head: [USER_COLUMNS.map((column) => column.label)],
    body: userRows(data),
    startY: 88,
    margin: { left: marginX, right: marginX, top: 40, bottom: 42 },
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 5,
      textColor: [26, 26, 26],
      lineColor: [235, 230, 224],
      lineWidth: 0.4,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [107, 10, 17],
      textColor: [250, 250, 249],
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [246, 244, 241] },
    tableWidth: "auto",
  });

  if (data.users.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(10);
    doc.setTextColor(102, 95, 87);
    doc.text("No users match the selected filters.", marginX, 110);
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(102, 95, 87);
    doc.text("QCMS — Quality Control Management System", marginX, pageHeight - 18);
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - marginX, pageHeight - 18, { align: "right" });
  }

  return new Uint8Array(doc.output("arraybuffer"));
}

export function usersExportFilename(extension: "xlsx" | "pdf"): string {
  return `qcms-users-${format(new Date(), "yyyyMMdd-HHmm")}.${extension}`;
}
