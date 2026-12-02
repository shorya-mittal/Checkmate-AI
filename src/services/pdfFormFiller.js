/**
 * Multi-Page PDF Overlay & Output Generator for ApplyIQ
 *
 * - Never mutates the original blank PDF bytes/blob.
 * - Overlays answers cleanly inside known coordinates (page, x, y, width, height)
 *   for text, dates, multi-line textareas, checkboxes, signatures, and JPEG photos.
 * - Prevents text from overflowing its bounding box via line-wrapping and vertical bounds clipping.
 * - Flags any fields without reliable layout placement cleanly instead of guessing coordinates.
 * - Clearly stamps generated files as demonstration output.
 */

function escapePdfText(input = '') {
  return String(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\u2014/g, '\\227')
    .replace(/\u2013/g, '\\226')
    .replace(/\u2022/g, '\\225')
    .replace(/[^\x20-\x7E]/g, (ch) => (ch === '\\' ? '\\\\' : '-'));
}

function wrapToWidth(text, maxWidthPt, fontSize = 8.5) {
  const approxCharWidth = fontSize * 0.50;
  const maxChars = Math.max(8, Math.floor((maxWidthPt - 8) / approxCharWidth));
  const paragraphs = String(text || '').split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w.length > maxChars ? w.slice(0, maxChars - 3) + '...' : w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w.length > maxChars ? w.slice(0, maxChars - 3) + '...' : w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Parses JPEG SOF0/SOF2 dimensions so PDF /XObject has exact /Width and /Height.
 */
function parseJpegDimensions(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }
  let i = 2;
  while (i + 4 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1];
    // SOF0..SOF3
    if (marker >= 0xc0 && marker <= 0xc3) {
      if (i + 8 < bytes.length) {
        const height = (bytes[i + 5] << 8) | bytes[i + 6];
        const width = (bytes[i + 7] << 8) | bytes[i + 8];
        if (width > 0 && height > 0) return { width, height };
      }
      break;
    }
    if (marker === 0xd9 || marker === 0xda) break;
    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    if (segLen < 2) break;
    i += 2 + segLen;
  }
  return { width: 1, height: 1 };
}

/**
 * Converts a browser image Blob (PNG or JPG) to raw baseline JPEG bytes using Canvas if in DOM,
 * or returns raw JPEG bytes directly if already JPEG.
 */
export async function preparePhotoJpegBytes(photoBlob) {
  if (!photoBlob) return null;
  try {
    const ab = await photoBlob.arrayBuffer();
    const raw = new Uint8Array(ab);
    const dims = parseJpegDimensions(raw);
    if (dims && dims.width > 1 && dims.height > 1) {
      return { bytes: raw, ...dims };
    }

    if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
      const url = URL.createObjectURL(photoBlob);
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image load failed'));
          el.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 240;
        canvas.height = img.naturalHeight || 280;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        const b64 = dataUrl.split(',')[1];
        const bin = atob(b64);
        const jpgBytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) jpgBytes[i] = bin.charCodeAt(i) & 0xff;
        return { bytes: jpgBytes, width: canvas.width, height: canvas.height };
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    if (dims) {
      return { bytes: raw, ...dims };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Parses classic uncompressed PDF 1.4 objects (`N 0 obj ... endobj`) so original blank pages
 * can be preserved verbatim and cleanly augmented with overlay streams.
 */
function parseClassicPdfObjects(pdfBytes) {
  let text = '';
  for (let i = 0; i < pdfBytes.length; i++) {
    text += String.fromCharCode(pdfBytes[i]);
  }
  if (!text.startsWith('%PDF-') || text.includes('/ObjStm')) {
    return null;
  }

  const objRegex = /(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g;
  const objects = new Map();
  let match;
  while ((match = objRegex.exec(text)) !== null) {
    objects.set(Number(match[1]), match[2]);
  }
  if (objects.size === 0) return null;

  const pagesEntry = Array.from(objects.values()).find(body => /\/Type\s*\/Pages\b/.test(body));
  if (!pagesEntry) return null;

  const kidsMatch = pagesEntry.match(/\/Kids\s*\[([\s\S]*?)\]/);
  if (!kidsMatch) return null;
  const pageIds = [];
  const refRegex = /(\d+)\s+0\s+R/g;
  let refMatch;
  while ((refMatch = refRegex.exec(kidsMatch[1])) !== null) {
    pageIds.push(Number(refMatch[1]));
  }
  if (pageIds.length === 0) return null;

  return { objects, pageIds, maxObjId: Math.max(...objects.keys()) };
}

function appendFilledCirclePath(ops, cx, cy, r) {
  const k = 0.5522847 * r;
  ops.push(
    `${cx + r} ${cy} m ` +
    `${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ` +
    `${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ` +
    `${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c f`
  );
}

function formatFieldDisplayValue(val) {
  if (Array.isArray(val)) return val.map(v => String(v).trim()).filter(Boolean).join(', ');
  return String(val ?? '').trim();
}

function buildOverlayOpsForPage(pageNum, pageFields, options = {}) {
  const { hasPhotoXObject = false, watermarkText = 'FILLED DEMO OUTPUT — SAMPLE — NOT VALID' } = options;
  const ops = [];

  // Subtle top-right filled badge on every page
  ops.push(`0.06 0.45 0.28 rg 370 819 196 14 re f`);
  ops.push(`BT /F2 6.5 Tf 1 1 1 rg 376 823 Td (${escapePdfText(watermarkText.slice(0, 46))}) Tj ET`);

  for (const field of pageFields) {
    if (field.status === 'skipped') {
      if (field.x !== undefined && field.y !== undefined && field.type !== 'checkbox' && field.type !== 'radio') {
        ops.push(`BT /F3 7.5 Tf 0.48 0.52 0.60 rg ${field.x + 5} ${field.y + 6} Td (${escapePdfText('[Optional — Skipped]')}) Tj ET`);
      }
      continue;
    }

    const val = formatFieldDisplayValue(field.value);

    if (field.type === 'image') {
      const { x, y, width, height } = field;
      if (hasPhotoXObject) {
        ops.push(`q ${width - 4} 0 0 ${height - 4} ${x + 2} ${y + 2} cm /ImPhoto Do Q`);
        ops.push(`BT /F2 5.5 Tf 0.78 0.14 0.18 rg ${x + 4} ${y + 4} Td (${escapePdfText('SAMPLE PHOTO')}) Tj ET`);
      } else if (val) {
        ops.push(`BT /F2 7 Tf 0.10 0.35 0.62 rg ${x + 6} ${y + 12} Td (${escapePdfText('Attached: ' + val.slice(0, 14))}) Tj ET`);
      }
      continue;
    }

    if (field.type === 'radio') {
      const optionCircles = Array.isArray(field.optionCircles) ? field.optionCircles : [];
      const selectedNorm = val.toLowerCase();
      if (!selectedNorm) continue;
      // Strict single-choice selection
      const hitCircle = optionCircles.find(c => String(c.option || '').toLowerCase() === selectedNorm);
      if (hitCircle) {
        ops.push(`0.05 0.42 0.24 rg`);
        appendFilledCirclePath(ops, hitCircle.cx, hitCircle.cy, Math.max(2.4, hitCircle.r - 1.8));
      }
      continue;
    }

    if (field.type === 'checkbox') {
      const optionBoxes = Array.isArray(field.optionBoxes) ? field.optionBoxes : [];
      const selectedTokens = Array.isArray(field.value)
        ? field.value.map(v => String(v).trim().toLowerCase()).filter(Boolean)
        : (val ? [val.toLowerCase()] : []);
      if (selectedTokens.length === 0) continue;

      optionBoxes.forEach((box) => {
        const optNorm = String(box.option || '').trim().toLowerCase();
        const isChecked =
          selectedTokens.includes('true') && optNorm === 'attached' ||
          selectedTokens.some(tok => tok === optNorm);
        if (isChecked) {
          ops.push(`0.06 0.38 0.24 RG 1.5 w ${box.x + 1.5} ${box.y + 4.5} m ${box.x + 3.8} ${box.y + 2} l ${box.x + 7.5} ${box.y + 7.5} l S`);
        }
      });
      continue;
    }

    if (!val) continue;

    if (field.type === 'dropdown') {
      const fs = field.fontSize || 8.5;
      const availW = Math.max(30, field.width - 24);
      const lines = wrapToWidth(val, availW, fs);
      const chosenLine = lines[0] || val.slice(0, 28);
      ops.push(`BT /F2 ${fs} Tf 0.06 0.16 0.38 rg ${field.x + 5} ${field.y + Math.floor((field.height - fs) / 2) + 2} Td (${escapePdfText(chosenLine)}) Tj ET`);
      continue;
    }

    if (field.type === 'signature') {
      const fs = field.fontSize || 11;
      const sigText = val.slice(0, Math.floor((field.width - 18) / (fs * 0.5)));
      ops.push(`BT /F3 ${fs} Tf 0.06 0.16 0.42 rg ${field.x + 12} ${field.y + 15} Td (${escapePdfText(sigText)}) Tj ET`);
      continue;
    }

    // Text / Date / Textarea bounded safely inside [x, y, width, height]
    const fontSize = field.fontSize || 8.5;
    const lineHeight = fontSize + 2.5;
    const lines = wrapToWidth(val, field.width, fontSize);
    const maxAllowedLines = Math.max(
      1,
      Math.min(field.maxLines || 10, Math.floor((field.height - 4) / lineHeight) || 1)
    );
    const boundedLines = lines.slice(0, maxAllowedLines);
    if (lines.length > maxAllowedLines && boundedLines.length > 0) {
      const last = boundedLines[boundedLines.length - 1];
      boundedLines[boundedLines.length - 1] = last.slice(0, Math.max(1, last.length - 3)) + '...';
    }

    const startY = field.y + field.height - fontSize - 3;
    boundedLines.forEach((line, idx) => {
      const ly = Math.max(field.y + 3, startY - idx * lineHeight);
      ops.push(`BT /F1 ${fontSize} Tf 0.06 0.10 0.22 rg ${field.x + 5} ${ly} Td (${escapePdfText(line)}) Tj ET`);
    });
  }

  return ops.join('\n');
}

function buildFallbackSummaryPdfBytes(fields, flaggedFields, title = 'Filled Application Summary') {
  const perPage = 24;
  const pages = [];
  for (let i = 0; i < Math.max(1, fields.length); i += perPage) {
    pages.push(fields.slice(i, i + perPage));
  }

  const objects = [];
  const totalPages = pages.length + (flaggedFields.length > 0 ? 1 : 0);
  const pageIds = [];
  const firstPageObjId = 3;
  const font1Id = firstPageObjId + totalPages;
  const font2Id = font1Id + 1;
  let nextStreamId = font2Id + 1;

  for (let p = 0; p < totalPages; p++) {
    pageIds.push(firstPageObjId + p);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`);

  const contentStreams = [];
  for (let p = 0; p < totalPages; p++) {
    const streamId = nextStreamId++;
    objects.push(`${firstPageObjId + p} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font1Id} 0 R /F2 ${font2Id} 0 R >> >> /Contents ${streamId} 0 R >>\nendobj\n`);

    const ops = [];
    ops.push(`0.78 0.14 0.18 rg 24 796 547 22 re f`);
    ops.push(`BT /F2 8.5 Tf 1 1 1 rg 110 803 Td (${escapePdfText('SAMPLE — NOT VALID — FILLED DEMONSTRATION OUTPUT')}) Tj ET`);
    ops.push(`BT /F2 12 Tf 0.10 0.20 0.38 rg 36 768 Td (${escapePdfText(title)}) Tj ET`);

    let cy = 742;
    if (p < pages.length) {
      pages[p].forEach((f) => {
        const displayVal = f.status === 'skipped' ? '[Skipped]' : (f.value || '[Unfilled]');
        ops.push(`BT /F2 8 Tf 0.25 0.30 0.40 rg 36 ${cy} Td (${escapePdfText(f.label + ':')}) Tj ET`);
        ops.push(`BT /F1 8 Tf 0.08 0.12 0.20 rg 235 ${cy} Td (${escapePdfText(String(displayVal).slice(0, 62))}) Tj ET`);
        cy -= 26;
      });
    } else {
      ops.push(`BT /F2 10 Tf 0.78 0.14 0.18 rg 36 ${cy} Td (${escapePdfText('FIELDS REQUIRING MANUAL PLACEMENT ON ORIGINAL PDF')}) Tj ET`);
      cy -= 24;
      flaggedFields.forEach((f) => {
        if (cy < 70) return;
        ops.push(`BT /F1 8 Tf 0.20 0.22 0.28 rg 36 ${cy} Td (${escapePdfText(`- ${f.label}: ${f.value || '[No reliable box]'}`)}) Tj ET`);
        cy -= 18;
      });
    }

    const s = ops.join('\n');
    contentStreams.push(`${streamId} 0 obj\n<< /Length ${s.length} >>\nstream\n${s}\nendstream\nendobj\n`);
  }

  objects.push(`${font1Id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`);
  objects.push(`${font2Id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`);
  objects.push(...contentStreams);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const out = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) out[i] = pdf.charCodeAt(i) & 0xff;
  return out;
}

/**
 * Generates a filled PDF preserving the original blank PDF layout when coordinates are available,
 * without ever mutating `blankPdfBytes`.
 *
 * @param {Object} params
 * @param {Uint8Array} params.blankPdfBytes
 * @param {Array} params.fields - Filled field objects with coordinates when overlayable
 * @param {Blob} [params.photoBlob] - Optional applicant passport photograph
 * @param {string} [params.formTitle]
 * @returns {Promise<{ pdfBytes: Uint8Array, pdfBlob: Blob, flaggedFields: Array, placedCount: number, pageCount: number, preservedOriginalLayout: boolean }>}
 */
export async function generateFilledPdf({ blankPdfBytes, fields = [], photoBlob = null, formTitle = 'Checkmate AI Filled Application' }) {
  const parsed = blankPdfBytes ? parseClassicPdfObjects(blankPdfBytes) : null;
  const flaggedFields = fields.filter(f => f.x === undefined || f.y === undefined || f.page === undefined);
  const placeableFields = fields.filter(f => f.x !== undefined && f.y !== undefined && f.page !== undefined);

  if (!parsed || placeableFields.length === 0) {
    const fallbackBytes = buildFallbackSummaryPdfBytes(fields, flaggedFields.length > 0 ? flaggedFields : fields, formTitle);
    return {
      pdfBytes: fallbackBytes,
      pdfBlob: new Blob([fallbackBytes], { type: 'application/pdf' }),
      flaggedFields: flaggedFields.length > 0 ? flaggedFields : fields,
      placedCount: 0,
      pageCount: Math.max(1, Math.ceil(fields.length / 24)),
      preservedOriginalLayout: false
    };
  }

  const photoJpeg = await preparePhotoJpegBytes(photoBlob);
  const hasPhotoXObject = Boolean(photoJpeg && photoJpeg.bytes && photoJpeg.width >= 1);

  let nextObjId = parsed.maxObjId + 1;
  const extraChunks = [];
  let photoObjId = null;

  if (hasPhotoXObject) {
    photoObjId = nextObjId++;
    let binaryStr = '';
    for (let i = 0; i < photoJpeg.bytes.length; i++) {
      binaryStr += String.fromCharCode(photoJpeg.bytes[i]);
    }
    const header =
      `${photoObjId} 0 obj\n` +
      `<< /Type /XObject /Subtype /Image /Width ${photoJpeg.width} /Height ${photoJpeg.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${binaryStr.length} >>\nstream\n`;
    const footer = `\nendstream\nendobj\n`;
    extraChunks.push(header + binaryStr + footer);
  }

  const modifiedObjects = new Map(parsed.objects);
  parsed.pageIds.forEach((pageObjId, idx) => {
    const pageNum = idx + 1;
    const pageFields = placeableFields.filter(f => f.page === pageNum);
    const overlayOps = buildOverlayOpsForPage(pageNum, pageFields, { hasPhotoXObject: pageNum === 1 && hasPhotoXObject });
    const overlayStreamId = nextObjId++;
    extraChunks.push(`${overlayStreamId} 0 obj\n<< /Length ${overlayOps.length} >>\nstream\n${overlayOps}\nendstream\nendobj\n`);

    let pageBody = modifiedObjects.get(pageObjId) || '';
    const contentsMatch = pageBody.match(/\/Contents\s+(\d+)\s+0\s+R/);
    if (contentsMatch) {
      pageBody = pageBody.replace(
        contentsMatch[0],
        `/Contents [${contentsMatch[1]} 0 R ${overlayStreamId} 0 R]`
      );
    }

    if (pageNum === 1 && photoObjId) {
      if (pageBody.includes('/Resources <<')) {
        pageBody = pageBody.replace(
          '/Resources <<',
          `/Resources << /XObject << /ImPhoto ${photoObjId} 0 R >>`
        );
      }
    }
    modifiedObjects.set(pageObjId, pageBody);
  });

  // Assemble deterministic updated PDF preserving original streams byte-for-byte
  const orderedIds = Array.from(modifiedObjects.keys()).sort((a, b) => a - b);
  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  for (const id of orderedIds) {
    while (offsets.length < id) offsets.push(0);
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj${modifiedObjects.get(id)}endobj\n`;
  }

  for (const chunk of extraChunks) {
    const idMatch = chunk.match(/^(\d+)\s+0\s+obj/);
    const id = idMatch ? Number(idMatch[1]) : offsets.length;
    while (offsets.length < id) offsets.push(0);
    offsets[id] = pdf.length;
    pdf += chunk;
  }

  const totalObjs = offsets.length;
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${totalObjs}\n0000000000 65535 f \n`;
  for (let i = 1; i < totalObjs; i++) {
    pdf += offsets[i] ? `${String(offsets[i]).padStart(10, '0')} 00000 n \n` : '0000000000 65535 f \n';
  }
  pdf += `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  const outBytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    outBytes[i] = pdf.charCodeAt(i) & 0xff;
  }

  return {
    pdfBytes: outBytes,
    pdfBlob: new Blob([outBytes], { type: 'application/pdf' }),
    flaggedFields,
    placedCount: placeableFields.filter(f => f.status !== 'skipped' && (formatFieldDisplayValue(f.value).length > 0 || f.type === 'image')).length,
    pageCount: parsed.pageIds.length,
    preservedOriginalLayout: true
  };
}
