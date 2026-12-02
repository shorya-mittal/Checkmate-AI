/**
 * Demo Document Generator for ApplyIQ Classroom Demonstrations
 *
 * Generates real, visually formatted PDF 1.4 documents and PNG/JPG image files
 * containing purely fictional sample data and prominent "SAMPLE — NOT VALID" markings.
 * No real personal data, official government seals, signatures, or QR codes are used.
 */

/**
 * Escapes text for PDF 1.4 WinAnsiEncoding string literals.
 * Converts em-dash and bullet to WinAnsi octal escapes so byte length === string length.
 */
function escapePdfText(input = '') {
  return String(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\u2014/g, '\\227') // em-dash in WinAnsiEncoding
    .replace(/\u2013/g, '\\226') // en-dash
    .replace(/\u2022/g, '\\225') // bullet
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === '\\') return '\\\\';
      return '-';
    });
}

/**
 * Wraps long lines to fit neatly inside PDF width.
 */
function wrapText(text, maxChars = 78) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Builds a valid, styled A4 PDF 1.4 document from structured sections.
 * Always includes a prominent "SAMPLE — NOT VALID" header banner and watermark.
 *
 * @param {Object} spec
 * @returns {Uint8Array}
 */
export function buildSamplePdfBytes(spec) {
  const {
    headerColor = [0.12, 0.25, 0.48], // deep slate-blue
    accentColor = [0.85, 0.22, 0.22], // crimson notice
    institution = 'NORTHSTAR DEMO INSTITUTION',
    title = 'SAMPLE ACADEMIC DOCUMENT',
    subtitle = 'For Software Testing & Classroom Demonstration Only',
    docNumber = 'DEMO-0000-001',
    issueDate = '2026-05-15',
    fields = [], // [{ label, value }]
    table = null, // { headers: [..], rows: [[..]] }
    notes = []
  } = spec;

  const ops = [];
  const [hr, hg, hb] = headerColor;
  const [ar, ag, ab] = accentColor;

  // Outer page border
  ops.push(`0.82 0.85 0.90 RG 1 w 24 24 547 794 re S`);

  // Top Header Banner
  ops.push(`${hr} ${hg} ${hb} rg 24 720 547 98 re f`);

  // Prominent "SAMPLE — NOT VALID" top ribbon
  ops.push(`${ar} ${ag} ${ab} rg 24 794 547 24 re f`);
  ops.push(`BT /F2 10 Tf 1 1 1 rg 155 802 Td (${escapePdfText('SAMPLE \u2014 NOT VALID  \u2022  CLASSROOM DEMONSTRATION DOCUMENT')}) Tj ET`);

  // Institution & Document Title inside banner
  ops.push(`BT /F2 15 Tf 1 1 1 rg 42 768 Td (${escapePdfText(institution)}) Tj ET`);
  ops.push(`BT /F2 12 Tf 0.85 0.92 1 rg 42 748 Td (${escapePdfText(title)}) Tj ET`);
  ops.push(`BT /F1 9 Tf 0.78 0.84 0.94 rg 42 732 Td (${escapePdfText(subtitle)}) Tj ET`);

  // Document Ref & Date strip
  ops.push(`0.95 0.96 0.98 rg 24 692 547 28 re f`);
  ops.push(`0.85 0.88 0.92 RG 0.5 w 24 692 547 28 re S`);
  ops.push(`BT /F2 9 Tf 0.22 0.28 0.38 rg 42 702 Td (${escapePdfText(`Ref No: ${docNumber}`)}) Tj ET`);
  ops.push(`BT /F2 9 Tf 0.22 0.28 0.38 rg 380 702 Td (${escapePdfText(`Issue Date: ${issueDate}`)}) Tj ET`);

  // Subtle background watermark text across middle of page
  ops.push(`BT /F2 36 Tf 0.93 0.93 0.95 rg 95 400 Td (${escapePdfText('SAMPLE \u2014 NOT VALID')}) Tj ET`);

  // Structured Key-Value Fields Section
  let cursorY = 666;
  if (fields.length > 0) {
    ops.push(`BT /F2 10 Tf ${hr} ${hg} ${hb} rg 42 ${cursorY} Td (${escapePdfText('VERIFIED DOCUMENT PARTICULARS')}) Tj ET`);
    cursorY -= 8;
    ops.push(`0.78 0.82 0.88 RG 0.8 w 42 ${cursorY} m 553 ${cursorY} l S`);
    cursorY -= 18;

    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      const wrappedVal = wrapText(f.value || '-', 54);
      if (i % 2 === 0) {
        const boxH = Math.max(20, wrappedVal.length * 13 + 6);
        ops.push(`0.96 0.97 0.99 rg 40 ${cursorY - boxH + 14} 515 ${boxH} re f`);
      }
      ops.push(`BT /F2 9.5 Tf 0.25 0.30 0.40 rg 46 ${cursorY} Td (${escapePdfText(`${f.label}:`)}) Tj ET`);
      wrappedVal.forEach((line, lineIdx) => {
        ops.push(`BT /F1 9.5 Tf 0.08 0.10 0.15 rg 205 ${cursorY - lineIdx * 13} Td (${escapePdfText(line)}) Tj ET`);
      });
      cursorY -= Math.max(20, wrappedVal.length * 13 + 7);
    }
  }

  // Optional Academic / Transcript Table
  if (table && Array.isArray(table.headers) && Array.isArray(table.rows)) {
    cursorY -= 10;
    const colCount = table.headers.length;
    const tableWidth = 511;
    const colWidths = table.colWidths || table.headers.map(() => Math.floor(tableWidth / colCount));

    // Table Header
    ops.push(`${hr} ${hg} ${hb} rg 42 ${cursorY - 6} ${tableWidth} 20 re f`);
    let colX = 48;
    table.headers.forEach((h, idx) => {
      ops.push(`BT /F2 8.5 Tf 1 1 1 rg ${colX} ${cursorY} Td (${escapePdfText(h)}) Tj ET`);
      colX += colWidths[idx];
    });
    cursorY -= 24;

    // Table Rows
    table.rows.forEach((row, rIdx) => {
      if (rIdx % 2 === 1) {
        ops.push(`0.96 0.97 0.99 rg 42 ${cursorY - 5} ${tableWidth} 18 re f`);
      }
      ops.push(`0.88 0.90 0.94 RG 0.4 w 42 ${cursorY - 5} m 553 ${cursorY - 5} l S`);
      let cellX = 48;
      row.forEach((cell, cIdx) => {
        ops.push(`BT /F1 8.5 Tf 0.12 0.16 0.24 rg ${cellX} ${cursorY} Td (${escapePdfText(String(cell).slice(0, 42))}) Tj ET`);
        cellX += colWidths[cIdx];
      });
      cursorY -= 19;
    });
  }

  // Notes & Disclaimer Box
  cursorY = Math.min(cursorY - 14, 150);
  if (notes.length > 0 && cursorY > 95) {
    notes.forEach((note) => {
      const wrapped = wrapText(note, 86);
      wrapped.forEach((line) => {
        if (cursorY > 82) {
          ops.push(`BT /F1 8.5 Tf 0.35 0.40 0.48 rg 42 ${cursorY} Td (${escapePdfText(line)}) Tj ET`);
          cursorY -= 12;
        }
      });
    });
  }

  // Footer Disclaimer Bar (always at bottom)
  ops.push(`0.98 0.94 0.94 rg 32 36 531 38 re f`);
  ops.push(`${ar} ${ag} ${ab} RG 0.8 w 32 36 531 38 re S`);
  ops.push(`BT /F2 9 Tf ${ar} ${ag} ${ab} rg 44 58 Td (${escapePdfText('SAMPLE \u2014 NOT VALID  |  FOR EDUCATIONAL & SOFTWARE DEMO USE ONLY')}) Tj ET`);
  ops.push(`BT /F1 8 Tf 0.35 0.25 0.25 rg 44 45 Td (${escapePdfText('Fictional demonstration record generated by Checkmate AI. Contains no real person, seal, or official ID.')}) Tj ET`);

  const streamContent = ops.join('\n');

  // Assemble PDF Objects with exact byte offsets
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

// Tiny valid 1x1 PNG fallback for Node.js tests (no DOM canvas available)
const FALLBACK_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00,
  0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82
]);

// Minimal JPEG fallback bytes for Node.js tests
const FALLBACK_JPG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
  0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01,
  0x11, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
  0x7f, 0x00, 0xff, 0xd9
]);

/**
 * Generates an image Blob (PNG or JPG) using HTML5 Canvas in browser,
 * or returns a distinct valid fallback Blob in Node test environments.
 */
export async function buildSampleImageBlob(imageSpec) {
  const { kind, mimeType = 'image/png', seedTag = 'demo' } = imageSpec;

  if (typeof document === 'undefined') {
    const base = mimeType === 'image/jpeg' ? FALLBACK_JPG_BYTES : FALLBACK_PNG_BYTES;
    const tagBytes = new TextEncoder().encode(`|${seedTag}`);
    const combined = new Uint8Array(base.length + tagBytes.length);
    combined.set(base, 0);
    combined.set(tagBytes, base.length);
    return new Blob([combined], { type: mimeType });
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (kind === 'student_id') {
    canvas.width = 760;
    canvas.height = 460;

    // Card Background
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 760, 460);

    // Header gradient band
    const grad = ctx.createLinearGradient(0, 0, 760, 0);
    grad.addColorStop(0, '#1E3A8A');
    grad.addColorStop(1, '#2563EB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 760, 95);

    // Sample banner strip
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 0, 760, 26);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID  \u2022  FICTIONAL STUDENT ID FOR DEMONSTRATION', 380, 17);

    ctx.textAlign = 'left';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('NORTHSTAR INSTITUTE OF TECHNOLOGY', 28, 56);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#BFDBFE';
    ctx.fillText('STUDENT IDENTITY CARD (DEMO RECORD)', 28, 78);

    // Fictional illustrated portrait silhouette box
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 2;
    ctx.fillRect(32, 125, 145, 180);
    ctx.strokeRect(32, 125, 145, 180);

    // Stylized vector avatar
    ctx.fillStyle = '#60A5FA';
    ctx.beginPath();
    ctx.arc(104, 185, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(104, 275, 48, Math.PI, 0);
    ctx.fill();

    // Student details
    const rows = [
      ['Student Name:', 'Aarav Deshmukh'],
      ['Roll / ID Number:', 'NIT-2022-CS-0142 (DEMO)'],
      ['Program:', 'B.Tech Computer Science & Engineering'],
      ['Academic Batch:', '2022 \u2013 2026 (Final Year)'],
      ['Date of Birth:', '18 May 2004'],
      ['Campus Address:', 'Sector 14, Vashi, Navi Mumbai 400703']
    ];

    let y = 148;
    rows.forEach(([lbl, val]) => {
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(lbl, 205, y);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '15px sans-serif';
      ctx.fillText(val, 205, y + 18);
      y += 45;
    });

    // Diagonal watermark
    ctx.save();
    ctx.translate(420, 260);
    ctx.rotate(-0.22);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.20)';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID', 0, 0);
    ctx.restore();

    // Footer disclaimer
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, 422, 760, 38);
    ctx.fillStyle = '#FCA5A5';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID  |  Not an official university credential', 380, 445);
  } else if (kind === 'aadhaar_card') {
    canvas.width = 820;
    canvas.height = 500;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 820, 500);

    // Top orange/green tricolor-inspired decorative demo bar + red SAMPLE banner
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 0, 820, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID  \u2022  MOCK AADHAAR CARD FOR SOFTWARE TESTING ONLY', 410, 22);

    ctx.fillStyle = '#F97316';
    ctx.fillRect(0, 34, 820, 6);
    ctx.fillStyle = '#16A34A';
    ctx.fillRect(0, 40, 820, 6);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('FICTIONAL IDENTITY AUTHORITY OF DEMO LAND', 410, 82);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('DEMO AADHAAR IDENTITY CARD (NON-OFFICIAL SAMPLE)', 410, 104);

    // Border around details
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 122, 772, 268);

    // Stylized portrait box
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(46, 146, 130, 160);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(111, 200, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(111, 286, 44, Math.PI, 0);
    ctx.fill();

    // Text fields with high contrast for Gemini Vision OCR
    ctx.textAlign = 'left';
    const fields = [
      ['Name:', 'Aarav Deshmukh'],
      ['DOB:', '18/05/2004 (2004-05-18)'],
      ['Gender:', 'Male'],
      ['Care Of (Father):', 'S/O Rohan Deshmukh'],
      ['District:', 'Thane'],
      ['Address:', 'Flat 402, Silver Oak Residency, Sector 14, Vashi, Navi Mumbai, Maharashtra - 400703']
    ];
    let cy = 160;
    fields.forEach(([lbl, val]) => {
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(lbl, 200, cy);
      ctx.fillStyle = '#0F172A';
      ctx.font = '14px sans-serif';
      ctx.fillText(val.slice(0, 62), 335, cy);
      if (val.length > 62) {
        ctx.fillText(val.slice(62), 335, cy + 18);
      }
      cy += 36;
    });

    // Prominent Fictional Aadhaar Number (starts with 0000 - guaranteed invalid placeholder)
    ctx.fillStyle = '#FEF2F2';
    ctx.fillRect(24, 400, 772, 54);
    ctx.strokeStyle = '#FCA5A5';
    ctx.strokeRect(24, 400, 772, 54);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('Aadhaar No (DEMO): 0000 9999 4019', 410, 436);

    // Diagonal watermark
    ctx.save();
    ctx.translate(410, 270);
    ctx.rotate(-0.2);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('SAMPLE \u2014 NOT VALID', 0, 0);
    ctx.restore();

    ctx.fillStyle = '#991B1B';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('SAMPLE \u2014 NOT VALID  |  No QR code, signature, or government emblem', 410, 482);
  } else if (kind === 'pan_card') {
    canvas.width = 800;
    canvas.height = 480;

    const grad = ctx.createLinearGradient(0, 0, 800, 480);
    grad.addColorStop(0, '#E0F2FE');
    grad.addColorStop(1, '#BAE6FD');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 480);

    // Red top disclaimer bar
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 0, 800, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID  \u2022  MOCK PAN CARD FOR DEMONSTRATION ONLY', 400, 22);

    ctx.fillStyle = '#1E3A8A';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('PERMANENT ACCOUNT NUMBER (MOCK DEMO CARD)', 400, 76);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('PAN Number (Fictional):', 44, 130);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('DEMO00142X', 44, 164);

    const panRows = [
      ['Name:', 'Aarav Deshmukh'],
      ["Father's Name:", 'Rohan Deshmukh'],
      ['Date of Birth:', '18/05/2004 (2004-05-18)']
    ];
    let py = 225;
    panRows.forEach(([lbl, val]) => {
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(lbl, 44, py);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText(val, 44, py + 22);
      py += 64;
    });

    // Portrait placeholder
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2;
    ctx.fillRect(580, 120, 165, 200);
    ctx.strokeRect(580, 120, 165, 200);
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(662, 190, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(662, 290, 52, Math.PI, 0);
    ctx.fill();

    // Diagonal watermark
    ctx.save();
    ctx.translate(400, 250);
    ctx.rotate(-0.22);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID', 0, 0);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#991B1B';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('SAMPLE \u2014 NOT VALID  |  Classroom software testing artifact only', 400, 456);
  } else if (kind === 'skill_certificate') {
    canvas.width = 860;
    canvas.height = 580;

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, 860, 580);

    // Decorative border
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, 820, 540);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, 796, 516);

    // Top red sample ribbon
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(20, 20, 820, 30);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID  \u2022  DEMONSTRATION SKILL CERTIFICATE', 430, 40);

    ctx.fillStyle = '#1E3A8A';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('OPENLEARN TECHNICAL ACADEMY (FICTIONAL)', 430, 100);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 34px serif';
    ctx.fillText('Certificate of Completion', 430, 155);

    ctx.fillStyle = '#475569';
    ctx.font = '16px sans-serif';
    ctx.fillText('This demonstration certificate records that', 430, 205);

    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Aarav Deshmukh', 430, 255);

    ctx.fillStyle = '#334155';
    ctx.font = '17px sans-serif';
    ctx.fillText('has completed the verified curriculum in', 430, 300);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Full-Stack Web Engineering (React, TypeScript, Node.js, PostgreSQL)', 430, 340);

    ctx.fillStyle = '#475569';
    ctx.font = '14px sans-serif';
    ctx.fillText('Issued: August 12, 2024   |   Credential ID: DEMO-OL-FS-2024-771', 430, 395);

    // Watermark
    ctx.save();
    ctx.translate(430, 310);
    ctx.rotate(-0.2);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.16)';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('SAMPLE \u2014 NOT VALID', 0, 0);
    ctx.restore();

    ctx.fillStyle = '#991B1B';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('SAMPLE \u2014 NOT VALID  |  Classroom software testing artifact only', 430, 520);
  } else {
    // Passport-size photograph (stylized fictional vector avatar portrait)
    canvas.width = 413;
    canvas.height = 531;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, 531);
    bgGrad.addColorStop(0, '#E2E8F0');
    bgGrad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 413, 531);

    // Shoulders / Suit silhouette
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(206, 470, 155, 130, 0, Math.PI, 0);
    ctx.fill();

    // Shirt collar
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(165, 350);
    ctx.lineTo(206, 415);
    ctx.lineTo(247, 350);
    ctx.closePath();
    ctx.fill();

    // Neck & Fictional Illustrated Portrait Head
    ctx.fillStyle = '#D99B78';
    ctx.fillRect(178, 295, 56, 65);
    ctx.beginPath();
    ctx.ellipse(206, 225, 76, 94, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair silhouette
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(206, 158, 78, 45, 0, Math.PI, 0);
    ctx.fill();

    // Top & Bottom Sample Banners
    ctx.fillStyle = 'rgba(220, 38, 38, 0.90)';
    ctx.fillRect(0, 0, 413, 32);
    ctx.fillRect(0, 488, 413, 43);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMPLE \u2014 NOT VALID', 206, 21);
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('FICTIONAL DEMO PHOTOGRAPH', 206, 506);
    ctx.font = '10px sans-serif';
    ctx.fillText('Aarav Deshmukh  \u2022  Checkmate AI Demo Profile', 206, 522);
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        resolve(new Blob([mimeType === 'image/jpeg' ? FALLBACK_JPG_BYTES : FALLBACK_PNG_BYTES], { type: mimeType }));
      }
    }, mimeType, 0.92);
  });
}

/**
 * Specifications for all 19 Demo Profile Documents
 */
export function getDemoDocumentSpecs() {
  return [
    {
      id: 'demo-doc-birth-cert',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.14, 0.30, 0.45],
        institution: 'MUNICIPAL CIVIL REGISTRY (FICTIONAL DEMO)',
        title: 'BIRTH REGISTRATION CERTIFICATE',
        subtitle: 'Sample Identity Record for Classroom Demonstration',
        docNumber: 'DEMO-BC-2004-0091',
        issueDate: '2004-06-02',
        fields: [
          { label: 'Full Name', value: 'Aarav Deshmukh' },
          { label: 'Birth Registration Number', value: 'DEMO-BC-2004-0091' },
          { label: 'Date of Birth', value: '18 May 2004 (2004-05-18)' },
          { label: 'Gender', value: 'Male' },
          { label: 'Place of Birth', value: 'Pune, Maharashtra, India' },
          { label: 'Nationality', value: 'Indian' },
          { label: "Father's Full Name", value: 'Rohan Deshmukh' },
          { label: "Father's Occupation", value: 'Senior Civil Engineer' },
          { label: "Mother's Full Name", value: 'Meera Deshmukh' },
          { label: "Mother's Occupation", value: 'Mathematics Educator' },
          { label: 'Permanent Address', value: '18, Gulmohar Enclave, Kothrud, Pune, Maharashtra 411038, India' }
        ],
        notes: [
          'This document is an illustrative demonstration fixture marked SAMPLE — NOT VALID.',
          'All registration numbers, municipal references, and names are fictional.'
        ]
      }
    },
    {
      id: 'demo-doc-aadhaar',
      kind: 'image',
      imageSpec: { kind: 'aadhaar_card', mimeType: 'image/png', seedTag: 'aadhaar-demo-4019' }
    },
    {
      id: 'demo-doc-pan',
      kind: 'image',
      imageSpec: { kind: 'pan_card', mimeType: 'image/png', seedTag: 'pan-demo-0142x' }
    },
    {
      id: 'demo-doc-passport',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.10, 0.18, 0.36],
        institution: 'DEMO PASSPORT OFFICE (FICTIONAL SAMPLE)',
        title: 'SAMPLE INTERNATIONAL PASSPORT RECORD',
        subtitle: 'Mock Travel & Identity Document for Classroom Testing Only',
        docNumber: 'DEMO-P-014200',
        issueDate: '2024-06-15',
        fields: [
          { label: 'Passport Number', value: 'DEMO-P-014200' },
          { label: 'Full Legal Name', value: 'Aarav Deshmukh' },
          { label: 'Nationality', value: 'Indian' },
          { label: 'Date of Birth', value: '2004-05-18' },
          { label: 'Gender', value: 'Male' },
          { label: 'Place of Birth', value: 'Pune, Maharashtra, India' },
          { label: 'Passport Issue Date', value: '2024-06-15' },
          { label: 'Passport Expiry Date', value: '2034-06-14' },
          { label: "Father's Name", value: 'Rohan Deshmukh' },
          { label: "Mother's Name", value: 'Meera Deshmukh' },
          { label: 'Permanent Address', value: '18, Gulmohar Enclave, Kothrud, Pune, Maharashtra 411038, India' }
        ]
      }
    },
    {
      id: 'demo-doc-class10-marksheet',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.16, 0.24, 0.48],
        institution: 'CENTRAL BOARD OF SECONDARY EDUCATION (DEMO)',
        title: 'CLASS 10 STATEMENT OF MARKS (SSC)',
        subtitle: 'Horizon Public School, Pune — Academic Session 2019–2020',
        docNumber: 'DEMO-CBSE-X-2020-4412',
        issueDate: '2020-07-15',
        fields: [
          { label: 'Student Name', value: 'Aarav Deshmukh' },
          { label: 'School Name', value: 'Horizon Public School, Pune' },
          { label: 'Roll Number', value: 'DEMO-10-884120' },
          { label: 'Year of Passing', value: '2020' },
          { label: 'Aggregate Percentage', value: '94.8% (474 / 500)' },
          { label: 'Result Status', value: 'PASSED WITH MERIT' }
        ],
        table: {
          headers: ['Code', 'Subject Name', 'Theory', 'Internal', 'Total / 100', 'Grade'],
          colWidths: [55, 196, 65, 65, 75, 55],
          rows: [
            ['184', 'English Language & Literature', '74', '20', '94', 'A1'],
            ['002', 'Hindi Course A', '71', '20', '91', 'A1'],
            ['041', 'Mathematics Standard', '78', '20', '98', 'A1'],
            ['086', 'Science', '76', '20', '96', 'A1'],
            ['087', 'Social Science', '75', '20', '95', 'A1']
          ]
        }
      }
    },
    {
      id: 'demo-doc-class10-passing',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.12, 0.34, 0.32],
        institution: 'CENTRAL BOARD OF SECONDARY EDUCATION (DEMO)',
        title: 'CLASS 10 PASSING CERTIFICATE',
        subtitle: 'Secondary School Examination — March 2020',
        docNumber: 'DEMO-PASS-X-2020-4412',
        issueDate: '2020-07-15',
        fields: [
          { label: 'Candidate Name', value: 'Aarav Deshmukh' },
          { label: 'Date of Birth', value: '18 May 2004' },
          { label: 'School', value: 'Horizon Public School, Pune' },
          { label: 'Qualification', value: 'Class 10 Secondary School Certificate' },
          { label: 'Score & Distinction', value: '94.8% — Certificate of Merit in Mathematics & Science' },
          { label: 'Conferral Date', value: '15 July 2020' }
        ]
      }
    },
    {
      id: 'demo-doc-class12-marksheet',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.16, 0.24, 0.48],
        institution: 'CENTRAL BOARD OF SECONDARY EDUCATION (DEMO)',
        title: 'CLASS 12 STATEMENT OF MARKS (HSC)',
        subtitle: 'Horizon Senior Secondary Academy, Pune — Academic Session 2021–2022',
        docNumber: 'DEMO-CBSE-XII-2022-7721',
        issueDate: '2022-07-22',
        fields: [
          { label: 'Student Name', value: 'Aarav Deshmukh' },
          { label: 'Institution', value: 'Horizon Senior Secondary Academy, Pune' },
          { label: 'Stream / Major', value: 'Science (PCM + Computer Science)' },
          { label: 'Graduation Year', value: '2022' },
          { label: 'Aggregate Percentage', value: '95.4% (477 / 500)' },
          { label: 'Academic Honors', value: 'Subject Topper in Computer Science (99/100)' }
        ],
        table: {
          headers: ['Code', 'Subject Name', 'Theory', 'Practical', 'Total / 100', 'Grade'],
          colWidths: [55, 196, 65, 65, 75, 55],
          rows: [
            ['301', 'English Core', '74', '20', '94', 'A1'],
            ['042', 'Physics', '65', '30', '95', 'A1'],
            ['043', 'Chemistry', '63', '30', '93', 'A1'],
            ['041', 'Mathematics', '76', '20', '96', 'A1'],
            ['083', 'Computer Science (Python & SQL)', '69', '30', '99', 'A1']
          ]
        }
      }
    },
    {
      id: 'demo-doc-class12-passing',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.12, 0.34, 0.32],
        institution: 'CENTRAL BOARD OF SECONDARY EDUCATION (DEMO)',
        title: 'CLASS 12 PASSING CERTIFICATE',
        subtitle: 'Senior School Certificate Examination — May 2022',
        docNumber: 'DEMO-PASS-XII-2022-7721',
        issueDate: '2022-07-22',
        fields: [
          { label: 'Candidate Name', value: 'Aarav Deshmukh' },
          { label: 'School / Academy', value: 'Horizon Senior Secondary Academy, Pune' },
          { label: 'Program', value: 'Class 12 Higher Secondary Certificate (Science)' },
          { label: 'Year of Passing', value: '2022' },
          { label: 'Overall Score', value: '95.4% (First Division with Distinction)' }
        ]
      }
    },
    {
      id: 'demo-doc-college-id',
      kind: 'image',
      imageSpec: { kind: 'student_id', mimeType: 'image/png', seedTag: 'college-id-nit-0142' }
    },
    // Semester 1 to 6 Marksheets
    ...[
      { sem: 1, term: 'Autumn 2022', sgpa: '8.85', cgpa: '8.85', courses: [['CS101', 'Programming in C', '4', 'A'], ['MA101', 'Engineering Mathematics I', '4', 'A'], ['PH101', 'Applied Physics', '4', 'A-'], ['EE101', 'Basic Electrical Engg.', '3', 'A'], ['HS101', 'Communication Skills', '3', 'A+']] },
      { sem: 2, term: 'Spring 2023', sgpa: '9.02', cgpa: '8.94', courses: [['CS102', 'Data Structures', '4', 'A+'], ['MA102', 'Linear Algebra & Calculus', '4', 'A'], ['CS104', 'Digital Logic Design', '4', 'A'], ['ME102', 'Engineering Graphics', '3', 'A-'], ['CH102', 'Environmental Science', '3', 'A']] },
      { sem: 3, term: 'Autumn 2023', sgpa: '9.18', cgpa: '9.02', courses: [['CS201', 'Object-Oriented Programming', '4', 'A+'], ['CS203', 'Computer Organization', '4', 'A'], ['CS205', 'Discrete Mathematics', '4', 'A+'], ['EC201', 'Microprocessors', '3', 'A'], ['MA201', 'Probability & Statistics', '4', 'A']] },
      { sem: 4, term: 'Spring 2024', sgpa: '9.24', cgpa: '9.07', courses: [['CS202', 'Design & Analysis of Algorithms', '4', 'A+'], ['CS204', 'Operating Systems', '4', 'A+'], ['CS206', 'Database Management Systems', '4', 'A'], ['CS208', 'Software Engineering', '3', 'A'], ['HS204', 'Engineering Economics', '3', 'A']] },
      { sem: 5, term: 'Autumn 2024', sgpa: '9.15', cgpa: '9.09', courses: [['CS301', 'Computer Networks', '4', 'A'], ['CS303', 'Theory of Computation', '4', 'A'], ['CS305', 'Web Technologies (React/Node)', '4', 'A+'], ['CS307', 'Artificial Intelligence', '4', 'A+'], ['OE301', 'Cloud Infrastructure', '3', 'A']] },
      { sem: 6, term: 'Spring 2025', sgpa: '9.40', cgpa: '9.14', courses: [['CS302', 'Distributed Systems', '4', 'A+'], ['CS304', 'Machine Learning', '4', 'A+'], ['CS306', 'Compiler Design', '4', 'A'], ['CS308', 'Information Security', '3', 'A+'], ['PR302', 'Mini Project & Seminar', '4', 'A+']] }
    ].map((s) => ({
      id: `demo-doc-sem${s.sem}-marksheet`,
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.11, 0.22, 0.44],
        institution: 'NORTHSTAR INSTITUTE OF TECHNOLOGY (DEMO)',
        title: `B.TECH SEMESTER ${s.sem} GRADE REPORT`,
        subtitle: `Department of Computer Science & Engineering — ${s.term}`,
        docNumber: `DEMO-NIT-SEM${s.sem}-2026-0142`,
        issueDate: `2025-06-10`,
        fields: [
          { label: 'Student Name', value: 'Aarav Deshmukh' },
          { label: 'Roll Number', value: 'NIT-2022-CS-0142' },
          { label: 'Degree Program', value: 'Bachelor of Technology (B.Tech) - Computer Science' },
          { label: 'Semester', value: `Semester ${s.sem} (${s.term})` },
          { label: 'Semester GPA (SGPA)', value: `${s.sgpa} / 10.0` },
          { label: 'Cumulative GPA (CGPA)', value: `${s.cgpa} / 10.0` }
        ],
        table: {
          headers: ['Course Code', 'Course Title', 'Credits', 'Grade Awarded'],
          colWidths: [95, 256, 70, 90],
          rows: s.courses
        }
      }
    })),
    {
      id: 'demo-doc-degree-cert',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.10, 0.22, 0.46],
        institution: 'NORTHSTAR INSTITUTE OF TECHNOLOGY (DEMO)',
        title: 'PROVISIONAL DEGREE CERTIFICATE',
        subtitle: 'Conferred upon successful completion of B.Tech Computer Science & Engineering',
        docNumber: 'DEMO-NIT-DEG-2026-0142',
        issueDate: '2026-05-20',
        fields: [
          { label: 'Recipient Name', value: 'Aarav Deshmukh' },
          { label: 'Degree Conferred', value: 'Bachelor of Technology (B.Tech)' },
          { label: 'Major / Specialization', value: 'Computer Science and Engineering' },
          { label: 'University / Institution', value: 'Northstar Institute of Technology' },
          { label: 'Graduation Year', value: '2026' },
          { label: 'Cumulative GPA', value: '9.14 / 10.0 CGPA (87.8%)' },
          { label: 'Honors', value: "Dean's Merit List & Academic Excellence Scholarship" }
        ]
      }
    },
    {
      id: 'demo-doc-resume',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.13, 0.24, 0.42],
        institution: 'AARAV DESHMUKH — CURRICULUM VITAE (DEMO)',
        title: 'FULL-STACK & AI SOFTWARE ENGINEERING RESUME',
        subtitle: 'Navi Mumbai, Maharashtra, India  •  aarav.deshmukh.demo@checkmateai.example',
        docNumber: 'DEMO-RESUME-2026-V3',
        issueDate: '2026-03-01',
        fields: [
          { label: 'Full Name', value: 'Aarav Deshmukh' },
          { label: 'Headline', value: 'Final-Year B.Tech CS Student & Full-Stack Engineering Intern' },
          { label: 'Email', value: 'aarav.deshmukh.demo@checkmateai.example' },
          { label: 'Phone', value: '+91 98200 00142' },
          { label: 'Address', value: 'Flat 402, Silver Oak Residency, Sector 14, Vashi, Navi Mumbai 400703' },
          { label: 'Education', value: 'B.Tech Computer Science, Northstar Institute of Technology (2022–2026), CGPA 9.14' },
          { label: 'Recent Internship', value: 'Software Engineering Intern at CloudBridge Software Labs (May 2025 – Aug 2025)' },
          { label: 'Technical Skills', value: 'React, TypeScript, JavaScript, Node.js, Python, PostgreSQL, Docker, Tailwind CSS' },
          { label: 'Portfolio & GitHub', value: 'https://aaravdeshmukh.demo.dev  |  https://github.com/aarav-deshmukh-demo' }
        ]
      }
    },
    {
      id: 'demo-doc-address-proof',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.18, 0.30, 0.38],
        institution: 'MAHAVITARAN METRO POWER DEMO UTILITY',
        title: 'RESIDENTIAL ADDRESS PROOF & UTILITY STATEMENT',
        subtitle: 'Sample Proof of Residence for Classroom Form Automation',
        docNumber: 'DEMO-UTIL-2026-400703',
        issueDate: '2026-02-10',
        fields: [
          { label: 'Account Holder', value: 'Aarav Deshmukh (c/o Rohan Deshmukh)' },
          { label: 'Street Address', value: 'Flat 402, Silver Oak Residency, MG Road' },
          { label: 'Locality / Suite', value: 'Sector 14, Vashi' },
          { label: 'City', value: 'Navi Mumbai' },
          { label: 'State', value: 'Maharashtra' },
          { label: 'PIN Code', value: '400703' },
          { label: 'Country', value: 'India' }
        ]
      }
    },
    {
      id: 'demo-doc-internship-cert',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.22, 0.18, 0.46],
        institution: 'CLOUDBRIDGE SOFTWARE LABS PVT. LTD. (FICTIONAL)',
        title: 'INTERNSHIP COMPLETION CERTIFICATE',
        subtitle: 'Verified Industrial Internship Experience Letter (Sample)',
        docNumber: 'DEMO-CBSL-INT-2025-118',
        issueDate: '2025-08-29',
        fields: [
          { label: 'Candidate Name', value: 'Aarav Deshmukh' },
          { label: 'Company', value: 'CloudBridge Software Labs Pvt. Ltd.' },
          { label: 'Job Title', value: 'Software Engineering Intern' },
          { label: 'Location', value: 'Pune, Maharashtra (Hybrid)' },
          { label: 'Start Date', value: '2025-05-12' },
          { label: 'End Date', value: '2025-08-22' },
          { label: 'Key Contributions', value: 'Built React analytics dashboards, Node.js REST microservices, and CI/CD pipelines.' }
        ]
      }
    },
    {
      id: 'demo-doc-skill-fullstack',
      kind: 'image',
      imageSpec: { kind: 'skill_certificate', mimeType: 'image/png', seedTag: 'skill-fullstack-2024' }
    },
    {
      id: 'demo-doc-skill-cloud',
      kind: 'pdf',
      pdfSpec: {
        headerColor: [0.10, 0.34, 0.44],
        institution: 'CLOUDNATIVE TRAINING CONSORTIUM (FICTIONAL)',
        title: 'CLOUD ARCHITECTURE & DEVOPS FOUNDATION CERTIFICATE',
        subtitle: 'Practical Skill Assessment & Credential Verification (Sample)',
        docNumber: 'DEMO-CNC-2025-9041',
        issueDate: '2025-09-18',
        fields: [
          { label: 'Recipient Name', value: 'Aarav Deshmukh' },
          { label: 'Certification', value: 'Cloud Architecture & DevOps Foundation Certificate (2025)' },
          { label: 'Technical Skills', value: 'Kubernetes, Terraform, Docker, CI/CD Automation' },
          { label: 'Score Achieved', value: '96% (Distinction)' },
          { label: 'Issue Date', value: '2025-09-18' }
        ]
      }
    },
    {
      id: 'demo-doc-passport-photo',
      kind: 'image',
      imageSpec: { kind: 'passport_photo', mimeType: 'image/jpeg', seedTag: 'passport-photo-aarav' }
    }
  ];
}

/**
 * Generates a real Blob for any demo document ID or specification.
 */
export async function generateDemoDocumentBlob(docIdOrSpec) {
  const specs = getDemoDocumentSpecs();
  const spec = typeof docIdOrSpec === 'string'
    ? specs.find(s => s.id === docIdOrSpec)
    : docIdOrSpec;

  if (!spec) return null;

  if (spec.kind === 'pdf') {
    const bytes = buildSamplePdfBytes(spec.pdfSpec);
    return new Blob([bytes], { type: 'application/pdf' });
  }
  return buildSampleImageBlob(spec.imageSpec);
}

/**
 * Seeds binary files for all demo documents into IndexedDB if not already present,
 * updating each metadata record with its real SHA-256 contentHash and byte size.
 */
export async function seedDemoDocumentBinaries(demoDocuments, { getDocumentFile, saveDocumentFile, computeDocumentHash, formatFileSize, profileId }) {
  const updatedDocs = [];
  for (const doc of demoDocuments) {
    try {
      const existing = await getDocumentFile(doc.id);
      if (existing && existing.blob && existing.contentHash) {
        updatedDocs.push({
          ...doc,
          hasFileBlob: true,
          contentHash: existing.contentHash,
          fileSize: formatFileSize(existing.size || existing.blob.size) || doc.fileSize
        });
        continue;
      }

      const blob = await generateDemoDocumentBlob(doc.id);
      if (!blob) {
        updatedDocs.push(doc);
        continue;
      }

      const contentHash = await computeDocumentHash(blob);
      await saveDocumentFile(doc.id, blob, {
        name: doc.name,
        fileType: doc.fileType,
        contentHash,
        profileId
      });

      updatedDocs.push({
        ...doc,
        hasFileBlob: true,
        contentHash: contentHash || doc.contentHash || null,
        fileSize: formatFileSize(blob.size) || doc.fileSize
      });
    } catch (err) {
      console.warn(`Checkmate AI: Error seeding demo document ${doc.name}:`, err);
      updatedDocs.push(doc);
    }
  }
  return updatedDocs;
}
