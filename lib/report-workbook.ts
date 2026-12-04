import ExcelJS from "exceljs";

type Cell = number | string | Date | null;

export async function reportWorkbook(title: string, headers: string[], rows: Cell[][], widths: number[],
  formats: Record<number, string> = {}, filterRows = false) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Prognosys";
  workbook.title = title;
  const sheet = workbook.addWorksheet(title);
  sheet.views = [{ state: "frozen", ySplit: 3, showGridLines: false }];
  sheet.columns = widths.map((width, index) => ({ width, style: { numFmt: formats[index + 1] ?? "General" } }));
  sheet.mergeCells(2, 1, 2, headers.length);
  const heading = sheet.getCell(2, 1);
  heading.value = title;
  heading.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF25245D" } };
  sheet.getRow(2).height = 24;
  sheet.addRow(headers).eachCell(cell => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF373081" } };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  sheet.getRow(3).height = 30;
  if (filterRows) sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + rows.length, column: headers.length } };
  rows.forEach(values => {
    const row = sheet.addRow(values);
    row.eachCell(cell => {
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF17223A" } };
      if (row.number % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F3FA" } };
    });
    if (values[0] === "Completion rate") row.getCell(2).numFmt = "0.0%";
  });
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export function excelAmount(decimal: string) {
  const significantDigits = decimal.replace(/[^0-9]/g, "").replace(/^0+/, "").length;
  return significantDigits <= 15 ? Number(decimal) : decimal;
}

export function excelDate(value: string | null) {
  // Excel's 1900 date system cannot display earlier dates as dates.
  return value && value >= "1900-01-01" ? new Date(value + "T00:00:00Z") : value;
}
