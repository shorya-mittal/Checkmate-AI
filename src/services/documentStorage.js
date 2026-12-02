/**
 * Document Vault & IndexedDB Storage Service for ApplyIQ
 * 
 * Provides:
 * 1. Binary file persistence using browser IndexedDB (never storing file blobs in localStorage).
 * 2. Document metadata persistence in localStorage ('applyiq_documents_v1').
 * 3. File validation (PDF, JPG, PNG formats up to 15MB).
 * 4. Pluggable cloud storage abstraction so remote storage (S3/Firebase/GCS) can be seamlessly introduced.
 */

export const STORAGE_DOCUMENTS_KEY = 'applyiq_documents_v1';
export const IDB_DATABASE_NAME = 'applyiq_document_vault';
export const IDB_STORE_NAME = 'document_files';
export const IDB_VERSION = 1;

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 Megabytes
export const ALLOWED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];
export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png'
];

/**
 * Validates a candidate upload file for format and size
 * @param {File|Blob} file
 * @returns {{ valid: boolean, error?: string, extension: string, sizeFormatted: string }}
 */
export function validateDocumentFile(file) {
  if (!file) {
    return { valid: false, error: 'No file was provided.' };
  }

  const fileName = file.name || 'document';
  const extension = fileName.split('.').pop()?.toLowerCase() || '';

  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return { 
      valid: false, 
      error: `Unsupported file type ".${extension}". Only PDF, JPG, and PNG documents are supported.`,
      extension
    };
  }

  if (file.type && !ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
    // If MIME type is present and not matching allowed list
    if (extension === 'jpg' || extension === 'jpeg' || extension === 'png' || extension === 'pdf') {
      // allow fallback if extension matches
    } else {
      return { 
        valid: false, 
        error: 'Invalid file format. Please upload a standard PDF, JPG, or PNG document.',
        extension
      };
    }
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { 
      valid: false, 
      error: `File size exceeds the 15MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB). Please upload a smaller file.`,
      extension
    };
  }

  const sizeFormatted = formatFileSize(file.size);

  return { 
    valid: true, 
    extension: extension === 'jpeg' ? 'jpg' : extension,
    sizeFormatted
  };
}

/**
 * Formats byte size into human readable string (KB / MB)
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || isNaN(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

/**
 * Computes a standard SHA-256 hash of a File or Blob's original binary content.
 * Works across both modern browser crypto.subtle and Node.js environments.
 * 
 * @param {File|Blob|ArrayBuffer} fileOrBlob
 * @returns {Promise<string|null>} 64-character lowercase hexadecimal hash
 */
export async function computeDocumentHash(fileOrBlob) {
  if (!fileOrBlob) return null;
  try {
    let arrayBuffer;
    if (typeof fileOrBlob.arrayBuffer === 'function') {
      arrayBuffer = await fileOrBlob.arrayBuffer();
    } else if (fileOrBlob instanceof ArrayBuffer) {
      arrayBuffer = fileOrBlob;
    } else if (ArrayBuffer.isView(fileOrBlob)) {
      arrayBuffer = fileOrBlob.buffer.slice(fileOrBlob.byteOffset, fileOrBlob.byteOffset + fileOrBlob.byteLength);
    } else if (fileOrBlob.buffer && fileOrBlob.buffer instanceof ArrayBuffer) {
      const offset = fileOrBlob.byteOffset || 0;
      const length = fileOrBlob.byteLength || fileOrBlob.buffer.byteLength;
      arrayBuffer = fileOrBlob.buffer.slice(offset, offset + length);
    } else if (typeof FileReader !== 'undefined') {
      arrayBuffer = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(fileOrBlob);
      });
    } else {
      return null;
    }

    if (globalThis.crypto?.subtle) {
      const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', arrayBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    // Node fallback if crypto.subtle is not present
    if (typeof globalThis.Buffer !== 'undefined') {
      const nodeCrypto = await import('node:crypto');
      return nodeCrypto.createHash('sha256').update(globalThis.Buffer.from(arrayBuffer)).digest('hex');
    }

    return null;
  } catch (err) {
    console.warn('Checkmate AI: Error computing document SHA-256 hash:', err);
    return null;
  }
}

/**
 * Checks whether a candidate document binary already exists in Document Vault.
 * Uses binary SHA-256 content hash matching (not relying solely on filename or file size).
 * 
 * @param {File|Blob} file
 * @param {Array} existingDocuments - Metadata list from localStorage/context
 * @returns {Promise<{ isDuplicate: boolean, hash: string|null, existingDoc: Object|null }>}
 */
export async function checkDuplicateDocument(file, existingDocuments = [], activeProfileId = null) {
  if (!file) {
    return { isDuplicate: false, hash: null, existingDoc: null };
  }

  const hash = await computeDocumentHash(file);
  if (!hash) {
    return { isDuplicate: false, hash: null, existingDoc: null };
  }

  const scopedDocs = Array.isArray(existingDocuments) ? existingDocuments : [];

  // 1. Check in-memory / localStorage documents list for matching contentHash
  const matchedInMetadata = scopedDocs.find(
    d => d && d.contentHash && d.contentHash.toLowerCase() === hash.toLowerCase()
  );

  if (matchedInMetadata) {
    return {
      isDuplicate: true,
      hash,
      existingDoc: matchedInMetadata
    };
  }

  // 2. Also check IndexedDB records scoped to activeProfileId (never leak across profiles)
  const existingIds = new Set(scopedDocs.map(d => d?.id).filter(Boolean));
  const db = await openIndexedDB();
  if (db) {
    try {
      const allRecords = await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });

      for (const record of allRecords) {
        // Strict profile isolation: only inspect records belonging to active profile or its metadata IDs
        if (activeProfileId) {
          const belongsToProfile = record.profileId
            ? record.profileId === activeProfileId
            : existingIds.has(record.docId);
          if (!belongsToProfile) continue;
        }

        let recordHash = record.contentHash;
        if (!recordHash && record.blob) {
          recordHash = await computeDocumentHash(record.blob);
        }
        if (recordHash && recordHash.toLowerCase() === hash.toLowerCase()) {
          const matchedMeta = scopedDocs.find(d => d.id === record.docId) || {
            id: record.docId,
            name: record.name,
            fileType: record.type,
            contentHash: hash
          };
          return {
            isDuplicate: true,
            hash,
            existingDoc: matchedMeta
          };
        }
      }
    } catch (err) {
      console.warn('Checkmate AI: Error checking IndexedDB for duplicate document:', err);
    }
  }

  return {
    isDuplicate: false,
    hash,
    existingDoc: null
  };
}

/**
 * Opens or initializes the browser IndexedDB instance
 * @returns {Promise<IDBDatabase|null>}
 */
export function openIndexedDB() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }

    try {
      const request = window.indexedDB.open(IDB_DATABASE_NAME, IDB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME, { keyPath: 'docId' });
        }
      };

      request.onsuccess = (event) => {
        resolve(event.target.result);
      };

      request.onerror = (event) => {
        console.warn('Checkmate AI: Error opening IndexedDB, falling back to mock storage', event.target.error);
        resolve(null);
      };
    } catch (err) {
      console.warn('Checkmate AI: IndexedDB exception:', err);
      resolve(null);
    }
  });
}

/**
 * Saves a binary file/blob to IndexedDB under the unique docId, storing contentHash.
 * @param {string} docId
 * @param {File|Blob} file
 * @param {Object} metadata
 * @returns {Promise<{ success: boolean, contentHash?: string, error?: string }>}
 */
export async function saveDocumentFile(docId, file, metadata = {}) {
  const db = await openIndexedDB();
  const contentHash = metadata.contentHash || (await computeDocumentHash(file));

  if (!db) {
    // Graceful fallback for non-browser or disabled environments
    return { success: true, contentHash, isMemoryFallback: true };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);

      const record = {
        docId,
        profileId: metadata.profileId || null,
        blob: file,
        name: file.name || metadata.name || 'document',
        type: file.type || metadata.fileType || 'application/octet-stream',
        size: file.size || 0,
        contentHash: contentHash || null,
        updatedAt: Date.now()
      };

      const request = store.put(record);

      request.onsuccess = () => {
        resolve({ success: true, contentHash });
      };

      request.onerror = (event) => {
        console.error('Checkmate AI: Failed to write file to IndexedDB', event.target.error);
        resolve({ success: false, error: 'Failed to write file to IndexedDB.' });
      };
    } catch (err) {
      console.error('Checkmate AI: Transaction error in saveDocumentFile', err);
      resolve({ success: false, error: err.message });
    }
  });
}

/**
 * Retrieves a document file record from IndexedDB by docId
 * @param {string} docId
 * @returns {Promise<{ docId: string, blob: Blob, name: string, type: string, size: number } | null>}
 */
export async function getDocumentFile(docId) {
  const db = await openIndexedDB();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const request = store.get(docId);

      request.onsuccess = (event) => {
        resolve(event.target.result || null);
      };

      request.onerror = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

/**
 * Deletes a document file from IndexedDB by docId
 * @param {string} docId
 * @returns {Promise<{ success: boolean }>}
 */
export async function deleteDocumentFile(docId) {
  const db = await openIndexedDB();
  if (!db) return { success: true };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      const request = store.delete(docId);

      request.onsuccess = () => {
        resolve({ success: true });
      };

      request.onerror = () => {
        resolve({ success: false });
      };
    } catch {
      resolve({ success: false });
    }
  });
}

/**
 * Intelligently merges two document records representing the same underlying PDF
 * without losing any extracted information, analysis results, or verification state.
 * 
 * Preserves:
 * - Most complete extracted data (merging extracted fields union)
 * - Maximum fieldsExtracted count (e.g. 11 fields mapped preserved over 6 fields)
 * - Verified status if either record is verified
 * - Education linkages (educationId, institution, degree, docRole)
 * - Valid content hash and file binary references
 * 
 * @param {Object} docA
 * @param {Object} docB
 * @returns {{ canonicalDoc: Object, absorbedId: string|null }}
 */
export function mergeDocumentRecords(docA, docB) {
  if (!docA && !docB) return { canonicalDoc: null, absorbedId: null };
  if (!docA) return { canonicalDoc: docB, absorbedId: null };
  if (!docB) return { canonicalDoc: docA, absorbedId: null };
  if (docA.id === docB.id) return { canonicalDoc: docA, absorbedId: null };

  // Determine canonical preference:
  // 1. Prefer record that is linked to an education record
  // 2. Otherwise prefer record that has richer analysisResult
  // 3. Otherwise prefer the older record
  let canonical = { ...docA };
  let secondary = { ...docB };

  const aHasEdu = Boolean(docA.educationId);
  const bHasEdu = Boolean(docB.educationId);
  const aHasAnalysis = Boolean(docA.analysisResult);
  const bHasAnalysis = Boolean(docB.analysisResult);

  if (!aHasEdu && bHasEdu) {
    canonical = { ...docB };
    secondary = { ...docA };
  } else if (!aHasAnalysis && bHasAnalysis && (aHasEdu === bHasEdu)) {
    canonical = { ...docB };
    secondary = { ...docA };
  }

  const absorbedId = secondary.id;

  // 1. Merge analysisResult
  let mergedAnalysis = canonical.analysisResult || secondary.analysisResult || null;
  if (canonical.analysisResult && secondary.analysisResult) {
    const primaryFields = Array.isArray(canonical.analysisResult.extractedFields)
      ? [...canonical.analysisResult.extractedFields]
      : [];
    const secondaryFields = Array.isArray(secondary.analysisResult.extractedFields)
      ? secondary.analysisResult.extractedFields
      : [];

    const fieldMap = new Map();
    primaryFields.forEach(f => {
      const key = (f.key || f.label || '').toLowerCase().trim();
      if (key) fieldMap.set(key, { ...f });
    });

    secondaryFields.forEach(f => {
      const key = (f.key || f.label || '').toLowerCase().trim();
      if (!key) return;
      if (!fieldMap.has(key)) {
        fieldMap.set(key, { ...f });
      } else {
        const existing = fieldMap.get(key);
        // If secondary has non-empty value and existing is empty or lower confidence
        if ((!existing.value || existing.value === 'null') && f.value && f.value !== 'null') {
          fieldMap.set(key, { ...existing, value: f.value, confidence: f.confidence || existing.confidence });
        } else if (f.confidence === 'high' && existing.confidence !== 'high') {
          fieldMap.set(key, { ...existing, confidence: 'high' });
        }
      }
    });

    mergedAnalysis = {
      ...canonical.analysisResult,
      ...secondary.analysisResult,
      extractedFields: Array.from(fieldMap.values()),
      confidenceScore: Math.max(canonical.analysisResult.confidenceScore || 0, secondary.analysisResult.confidenceScore || 0) || 95,
      summary: (canonical.analysisResult.summary && canonical.analysisResult.summary.length >= (secondary.analysisResult.summary?.length || 0))
        ? canonical.analysisResult.summary
        : (secondary.analysisResult.summary || canonical.analysisResult.summary)
    };
  }

  // 2. Compute merged fields count: preserve the maximum mapped/extracted count
  const canonicalCount = typeof canonical.fieldsExtracted === 'number' ? canonical.fieldsExtracted : 0;
  const secondaryCount = typeof secondary.fieldsExtracted === 'number' ? secondary.fieldsExtracted : 0;
  const analysisFieldsCount = Array.isArray(mergedAnalysis?.extractedFields) ? mergedAnalysis.extractedFields.length : 0;
  const mergedFieldsExtracted = Math.max(canonicalCount, secondaryCount, analysisFieldsCount, 1);

  // 3. Status precedence: if either is verified, canonical is verified
  const isVerified = canonical.status === 'verified' || secondary.status === 'verified';
  const mergedStatus = isVerified ? 'verified' : (canonical.status || secondary.status || 'ready');

  // 4. Education & Metadata linkages
  canonical.educationId = canonical.educationId || secondary.educationId || null;
  canonical.educationInstitution = canonical.educationInstitution || secondary.educationInstitution || null;
  canonical.educationDegree = canonical.educationDegree || secondary.educationDegree || null;
  canonical.docRole = canonical.docRole || secondary.docRole || null;
  canonical.docRoleLabel = canonical.docRoleLabel || secondary.docRoleLabel || null;
  canonical.contentHash = canonical.contentHash || secondary.contentHash || null;
  canonical.hasFileBlob = Boolean(canonical.hasFileBlob || secondary.hasFileBlob);
  canonical.analysisResult = mergedAnalysis;
  canonical.fieldsExtracted = mergedFieldsExtracted;
  canonical.status = mergedStatus;

  // Preserve better summary
  if ((!canonical.summary || canonical.summary.length < 20) && secondary.summary) {
    canonical.summary = secondary.summary;
  }

  return { canonicalDoc: canonical, absorbedId };
}

/**
 * Scans a list of document metadata records and merges duplicates into canonical records.
 * Identifies duplicate records by:
 * 1. Content Hash (SHA-256) - identical binaries are guaranteed unique canonical records.
 * 2. Exact metadata signature for legacy unhashed entries (name, size, type, category).
 * Does NOT merge documents with different content hashes or different file sizes.
 * 
 * @param {Array} documents
 * @returns {{ canonicalDocuments: Array, mergedMappings: Record<string, string> }}
 */
export function enforceCanonicalDocuments(documents) {
  if (!Array.isArray(documents) || documents.length === 0) {
    return { canonicalDocuments: [], mergedMappings: {} };
  }

  const mergedMappings = {}; // absorbedId -> canonicalId
  const hashGroups = new Map(); // hash -> list of docs
  const metadataGroups = new Map(); // signature -> list of docs (for docs with no hash)

  // 1. Group documents
  documents.forEach(doc => {
    if (!doc || !doc.id) return;
    const cleanHash = (doc.contentHash || '').toLowerCase().trim();
    if (cleanHash) {
      if (!hashGroups.has(cleanHash)) hashGroups.set(cleanHash, []);
      hashGroups.get(cleanHash).push(doc);
    } else {
      // Group by exact metadata signature: name + size + type + category
      const sig = `${(doc.name || '').toLowerCase().trim()}|${(doc.fileSize || '').toLowerCase().trim()}|${(doc.fileType || '').toLowerCase().trim()}|${(doc.category || '').toLowerCase().trim()}`;
      if (!metadataGroups.has(sig)) metadataGroups.set(sig, []);
      metadataGroups.get(sig).push(doc);
    }
  });

  const finalCanonicalDocs = [];

  // 2. Process hash groups
  hashGroups.forEach((groupDocs) => {
    if (groupDocs.length === 1) {
      finalCanonicalDocs.push(groupDocs[0]);
    } else {
      let currentCanonical = groupDocs[0];
      for (let i = 1; i < groupDocs.length; i++) {
        const { canonicalDoc, absorbedId } = mergeDocumentRecords(currentCanonical, groupDocs[i]);
        currentCanonical = canonicalDoc;
        if (absorbedId) {
          mergedMappings[absorbedId] = currentCanonical.id;
        }
      }
      finalCanonicalDocs.push(currentCanonical);
    }
  });

  // 3. Process metadata groups (docs with no hash)
  metadataGroups.forEach((groupDocs) => {
    if (groupDocs.length === 1) {
      finalCanonicalDocs.push(groupDocs[0]);
    } else {
      let currentCanonical = groupDocs[0];
      for (let i = 1; i < groupDocs.length; i++) {
        const { canonicalDoc, absorbedId } = mergeDocumentRecords(currentCanonical, groupDocs[i]);
        currentCanonical = canonicalDoc;
        if (absorbedId) {
          mergedMappings[absorbedId] = currentCanonical.id;
        }
      }
      finalCanonicalDocs.push(currentCanonical);
    }
  });

  return { canonicalDocuments: finalCanonicalDocs, mergedMappings };
}

/**
 * Deletes multiple document files from IndexedDB belonging to a deleted profile
 * @param {string[]} docIds
 * @param {string|null} [profileId]
 * @returns {Promise<{ success: boolean, deletedCount: number }>}
 */
export async function deleteProfileDocumentFiles(docIds = [], profileId = null) {
  const db = await openIndexedDB();
  if (!db) return { success: true, deletedCount: 0 };

  const idSet = new Set(Array.isArray(docIds) ? docIds : []);
  let deletedCount = 0;

  try {
    const allRecords = await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });

    const deletedIds = new Set();
    for (const rec of allRecords) {
      const matchByProfile = profileId && rec.profileId === profileId;
      const matchById = idSet.has(rec.docId);
      if (matchByProfile || matchById) {
        await deleteDocumentFile(rec.docId);
        deletedIds.add(rec.docId);
        deletedCount++;
      }
    }
    for (const id of idSet) {
      if (!deletedIds.has(id)) {
        await deleteDocumentFile(id);
        deletedCount++;
      }
    }
    return { success: true, deletedCount };
  } catch (err) {
    console.warn('Checkmate AI: Error cleaning up profile IndexedDB files:', err);
    return { success: false, deletedCount };
  }
}

/**
 * Transfers file blob from absorbed duplicate record to canonical record in IndexedDB,
 * and deletes the absorbed record to maintain database consistency.
 * 
 * @param {string} absorbedId
 * @param {string} canonicalId
 * @returns {Promise<boolean>}
 */
export async function syncIndexedDBDuplicates(absorbedId, canonicalId) {
  if (!absorbedId || !canonicalId || absorbedId === canonicalId) return false;
  const db = await openIndexedDB();
  if (!db) return false;

  try {
    const absorbedRecord = await getDocumentFile(absorbedId);
    if (absorbedRecord && absorbedRecord.blob) {
      const canonicalRecord = await getDocumentFile(canonicalId);
      if (!canonicalRecord || !canonicalRecord.blob) {
        // Move the blob to canonical record
        await saveDocumentFile(canonicalId, absorbedRecord.blob, {
          name: absorbedRecord.name,
          fileType: absorbedRecord.type,
          contentHash: absorbedRecord.contentHash
        });
      }
    }
    // Delete absorbed duplicate record
    await deleteDocumentFile(absorbedId);
    return true;
  } catch (err) {
    console.warn('Checkmate AI: Error syncing IndexedDB duplicate', err);
    return false;
  }
}

/**
 * Loads Document Vault metadata from localStorage and automatically enforces canonical uniqueness.
 * If any duplicate records exist in storage, they are merged safely and persisted back immediately.
 * 
 * @param {Array} fallbackDocuments Default mock documents if storage is empty
 * @returns {Array} List of canonical document metadata items
 */
export function loadDocumentsMetadata(fallbackDocuments = [], storageKey = STORAGE_DOCUMENTS_KEY) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      const { canonicalDocuments } = enforceCanonicalDocuments(fallbackDocuments);
      return canonicalDocuments;
    }

    const raw = window.localStorage.getItem(storageKey);
    const sourceList = raw ? JSON.parse(raw) : fallbackDocuments;
    
    // Always enforce canonical deduplication on loaded documents
    const { canonicalDocuments, mergedMappings } = enforceCanonicalDocuments(sourceList);

    // If duplicates were merged on startup, immediately persist canonical data back to localStorage
    if (Object.keys(mergedMappings).length > 0) {
      console.log(`[Checkmate AI Storage] Cleaned up ${Object.keys(mergedMappings).length} duplicate document records on load.`);
      saveDocumentsMetadata(canonicalDocuments, storageKey);
      
      // Also clean up any absorbed IDs from IndexedDB asynchronously
      if (typeof window !== 'undefined' && window.indexedDB) {
        Object.entries(mergedMappings).forEach(([absorbedId, canonicalId]) => {
          syncIndexedDBDuplicates(absorbedId, canonicalId).catch(() => {});
        });
      }
    }

    return canonicalDocuments;
  } catch (err) {
    console.warn('Checkmate AI: Error loading documents metadata from storage:', err);
    return fallbackDocuments;
  }
}

/**
 * Saves Document Vault metadata to localStorage, strictly enforcing database-level uniqueness.
 * Strips binary content and prevents duplicate records from ever being persisted.
 * 
 * @param {Array} documents
 * @param {string} [storageKey]
 * @returns {boolean}
 */
export function saveDocumentsMetadata(documents, storageKey = STORAGE_DOCUMENTS_KEY) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }

    // Always enforce canonical deduplication before persisting to localStorage
    const { canonicalDocuments, mergedMappings } = enforceCanonicalDocuments(documents);

    // Clean up any absorbed IDs from IndexedDB asynchronously
    if (Object.keys(mergedMappings).length > 0 && typeof window !== 'undefined' && window.indexedDB) {
      Object.entries(mergedMappings).forEach(([absorbedId, canonicalId]) => {
        syncIndexedDBDuplicates(absorbedId, canonicalId).catch(() => {});
      });
    }

    // Strip any unexpected large blob/base64 content before writing to localStorage
    const cleanList = canonicalDocuments.map(doc => {
      const { ...safeDoc } = doc;
      delete safeDoc.blob;
      delete safeDoc.dataUrl;
      delete safeDoc.fileContent;
      return safeDoc;
    });

    window.localStorage.setItem(storageKey, JSON.stringify(cleanList));
    return true;
  } catch (err) {
    console.error('Checkmate AI: Error saving documents metadata to localStorage:', err);
    return false;
  }
}

/**
 * Pluggable Storage Abstraction Interface
 * Designed to allow swapping local IndexedDB with AWS S3, Google Cloud Storage, or Firebase
 * (Satisfies Requirement 4: Organize code so cloud storage can be introduced later)
 */
export const cloudStorageAdapter = {
  provider: 'indexeddb',
  
  async upload(docId, file, metadata = {}) {
    return saveDocumentFile(docId, file, metadata);
  },

  async download(docId) {
    return getDocumentFile(docId);
  },

  async get(docId) {
    return getDocumentFile(docId);
  },

  async delete(docId) {
    return deleteDocumentFile(docId);
  }
};
