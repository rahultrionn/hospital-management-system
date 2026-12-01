const escapePdfText = (value) => String(value ?? "")
  .normalize("NFKD")
  .replace(/[^\x20-\x7E]/g, "?")
  .replace(/\\/g, "\\\\")
  .replace(/\(/g, "\\(")
  .replace(/\)/g, "\\)");

const wrap = (text, width = 88) => {
  const words = String(text ?? "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (!word) continue;
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
};

export const createPrescriptionPdf = ({ hospitalName, appointment, patientName, doctorName }) => {
  const date = appointment.date ? new Date(appointment.date).toLocaleDateString("en-IN") : "—";
  const rawLines = [
    hospitalName || "Hospital Management System",
    "PRESCRIPTION",
    "",
    `Patient: ${patientName || "—"}`,
    `Doctor: ${doctorName || "—"}`,
    `Appointment date: ${date}`,
    `Time: ${appointment.startTime || "—"}${appointment.endTime ? ` - ${appointment.endTime}` : ""}`,
    "",
    "Medicines and directions",
    ...(appointment.prescriptionMedicines || "No prescription recorded.").split(/\r?\n/),
    "",
    "Notes",
    ...(appointment.prescriptionNotes || "No additional notes.").split(/\r?\n/),
    "",
    "This document is generated from the recorded appointment. Follow the prescribing doctor's instructions.",
  ];
  const lines = rawLines.flatMap((line) => wrap(line));
  const pages = [];
  for (let index = 0; index < lines.length; index += 48) pages.push(lines.slice(index, index + 48));

  const objects = [];
  const addObject = (content) => { objects.push(content); return objects.length; };
  const catalogId = addObject("");
  const pagesId = addObject("");
  const fontId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pageIds = [];
  for (const pageLines of pages) {
    const commands = ["BT", "/F1 10 Tf", "50 790 Td", "14 TL"];
    pageLines.forEach((line, index) => {
      if (index > 0) commands.push("T*");
      if (line === "PRESCRIPTION") commands.push("/F1 16 Tf");
      if (line === "Medicines and directions" || line === "Notes") commands.push("/F1 12 Tf");
      commands.push(`(${escapePdfText(line)}) Tj`);
      if (line === "PRESCRIPTION" || line === "Medicines and directions" || line === "Notes") commands.push("/F1 10 Tf");
    });
    commands.push("ET");
    const stream = commands.join("\n");
    const contentId = addObject(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
    pageIds.push(addObject(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`));
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "binary"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "binary");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "binary");
};
