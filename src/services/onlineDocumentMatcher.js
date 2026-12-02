import { getDocumentFile } from './documentStorage.js';

const DEFAULT_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const CATEGORY_HINTS = [
  { keywords: ['resume', 'cv', 'curriculum vitae'], docCategories: ['resume', 'cv', 'career', 'employment'] },
  { keywords: ['passport'], docCategories: ['passport', 'identity', 'id proof'] },
  { keywords: ['aadhaar', 'aadhar', 'national id', 'identity', 'id card', 'pan'], docCategories: ['identity', 'aadhaar', 'pan', 'id proof'] },
  { keywords: ['transcript', 'marksheet', 'grade', 'academic', 'degree', 'diploma', 'certificate'], docCategories: ['education', 'transcript', 'marksheet', 'certificate', 'degree'] },
  { keywords: ['photo', 'photograph', 'headshot', 'avatar'], docCategories: ['photo', 'image', 'identity'] },
  { keywords: ['income', 'tax', 'bank', 'statement'], docCategories: ['financial', 'income', 'bank'] }
];

function parseMaxSizeFromField(field) {
  if (Number.isFinite(field?.maxSizeBytes) && field.maxSizeBytes > 0) {
    return field.maxSizeBytes;
  }
  const hint = `${field?.hintText || ''} ${field?.label || ''}`;
  const mbMatch = hint.match(/(\d+(?:\.\d+)?)\s*mb\b/i);
  if (mbMatch) {
    return Math.round(Number(mbMatch[1]) * 1024 * 1024);
  }
  const kbMatch = hint.match(/(\d+(?:\.\d+)?)\s*kb\b/i);
  if (kbMatch) {
    return Math.round(Number(kbMatch[1]) * 1024);
  }
  return DEFAULT_MAX_UPLOAD_BYTES;
}

/**
 * Parses `accept` attribute like ".pdf,application/pdf,.png,image/*" and validates
 * a candidate Vault document's filename/MIME type + file size.
 */
export function validateVaultDocumentForField(doc, field) {
  if (!doc) {
    return { valid: false, reasons: ['No document selected.'] };
  }

  const reasons = [];
  const acceptRaw = String(field?.accept || '').trim().toLowerCase();
  const fileName = String(doc.fileName || doc.name || '').toLowerCase();
  const mimeType = String(doc.fileType || doc.mimeType || doc.type || '').toLowerCase();
  const maxBytes = parseMaxSizeFromField(field);
  const docBytes = Number(doc.fileSizeBytes || doc.size || 0);

  if (docBytes > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');
    reasons.push(`File exceeds portal limit of ${maxMb} MB.`);
  }

  if (acceptRaw) {
    const tokens = acceptRaw.split(',').map((t) => t.trim()).filter(Boolean);
    const matchesAccept = tokens.some((token) => {
      if (token === '*/*') return true;
      if (token.startsWith('.')) {
        if (fileName.endsWith(token)) return true;
        if (token === '.pdf' && mimeType === 'application/pdf') return true;
        if ((token === '.jpg' || token === '.jpeg') && (mimeType === 'image/jpeg' || fileName.endsWith('.jpg') || fileName.endsWith('.jpeg'))) return true;
        if (token === '.png' && mimeType === 'image/png') return true;
        return false;
      }
      if (token.endsWith('/*')) {
        const prefix = token.slice(0, -1);
        return mimeType.startsWith(prefix);
      }
      return mimeType === token || (token === 'application/pdf' && fileName.endsWith('.pdf'));
    });

    if (!matchesAccept) {
      reasons.push(`Portal restricts uploads to (${field.accept}), which does not match this document.`);
    }
  }

  return {
    valid: reasons.length === 0,
    reasons,
    maxBytes
  };
}

/**
 * Suggests best matching Document Vault items strictly scoped to the active profile.
 */
export function matchVaultDocumentsToUploadFields(uploadFields = [], documents = [], activeProfileId = null) {
  const scopedDocs = (Array.isArray(documents) ? documents : []).filter(
    (doc) => doc && (!activeProfileId || !doc.profileId || doc.profileId === activeProfileId)
  );

  return uploadFields.map((field) => {
    const targetText = `${field.label || ''} ${field.questionText || ''} ${field.hintText || ''} ${field.domName || ''}`.toLowerCase();

    const matchedHints = CATEGORY_HINTS.filter((h) => h.keywords.some((kw) => targetText.includes(kw)));
    const expectedTags = new Set(matchedHints.flatMap((h) => h.docCategories));

    let bestDoc = null;
    let bestScore = 0;

    for (const doc of scopedDocs) {
      const docText = `${doc.name || ''} ${doc.fileName || ''} ${doc.category || ''} ${doc.documentType || ''}`.toLowerCase();
      let score = 0;

      for (const tag of expectedTags) {
        if (docText.includes(tag)) score += 3;
      }

      const words = targetText.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
      for (const w of words) {
        if (docText.includes(w)) score += 2;
      }

      const validation = validateVaultDocumentForField(doc, field);
      if (validation.valid) score += 1;

      if (score > bestScore) {
        bestScore = score;
        bestDoc = doc;
      }
    }

    const chosen = bestScore >= 2 ? bestDoc : null;
    const validation = chosen
      ? validateVaultDocumentForField(chosen, field)
      : { valid: false, reasons: ['No matching document selected from Document Vault.'] };

    return {
      fieldKey: field.fieldKey,
      fieldId: field.id,
      selector: field.selector,
      label: field.label,
      required: Boolean(field.required),
      accept: field.accept || '',
      maxSizeBytes: parseMaxSizeFromField(field),
      suggestedDocId: chosen?.id || null,
      selectedDocId: chosen?.id || '',
      selectedDocName: chosen?.fileName || chosen?.name || '',
      selectedDocType: chosen?.fileType || '',
      approved: false,
      uploadedToPage: false,
      validation
    };
  });
}

/**
 * Reads an approved Vault document's binary bytes from IndexedDB and encodes it
 * as base64 for transfer strictly to the active backend Playwright session.
 */
export async function readVaultDocumentAsBase64(docMeta) {
  if (!docMeta?.id) {
    throw new Error('Missing document identifier.');
  }

  const record = await getDocumentFile(docMeta.id);
  const blob = record?.blob || docMeta.fileBlob || null;
  if (!blob) {
    throw new Error(
      `Document binary for "${docMeta.name || docMeta.fileName || docMeta.id}" is unavailable in local Vault IndexedDB. Please re-upload it to Documents first.`
    );
  }

  const arrayBuffer = typeof blob.arrayBuffer === 'function'
    ? await blob.arrayBuffer()
    : await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(blob);
      });

  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64Content = btoa(binary);

  return {
    fileName: record?.name || docMeta.fileName || docMeta.name || 'document.pdf',
    mimeType: record?.type || docMeta.fileType || blob.type || 'application/octet-stream',
    sizeBytes: bytes.byteLength,
    base64Content
  };
}
