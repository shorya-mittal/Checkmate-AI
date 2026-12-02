/**
 * ApplyIQ Frontend AI Document Service
 * 
 * Securely communicates with the ApplyIQ Node.js backend.
 * Never requests or handles Google Gemini API keys directly in the browser.
 * 
 * Performance & Reliability Optimizations:
 * - In-memory base64 cache to avoid repeatedly encoding the same PDF/image binary
 * - In-flight promise deduplication to prevent duplicate parallel requests for the same doc
 * - AbortController signal support for user cancellation
 * - Automatic 30-second client-side timeout so requests never hang indefinitely
 * - Safe timing performance metrics recording
 */

import { getDocumentFile } from './documentStorage.js';

const API_BASE_URL = ''; // Relative path utilizes Vite server proxy ('/api')

// Client-side base64 cache to prevent redundant re-encoding of files
const base64Cache = new Map();

// Client-side in-flight request tracking for deduplication
const inFlightRequests = new Map();

/**
 * Checks backend server connectivity and Gemini configuration status
 * @returns {Promise<{ online: boolean, geminiConfigured: boolean, message: string }>}
 */
export async function checkBackendHealth() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(`${API_BASE_URL}/api/health`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    }).finally(() => clearTimeout(timer));

    if (!res.ok) {
      return {
        online: false,
        geminiConfigured: false,
        message: `Backend returned HTTP status ${res.status}.`
      };
    }

    const data = await res.json();
    return {
      online: true,
      geminiConfigured: Boolean(data.geminiConfigured),
      message: data.message || 'Backend is reachable.'
    };
  } catch {
    return {
      online: false,
      geminiConfigured: false,
      message: 'Backend server is unreachable. Run "npm run server" in your terminal to start the Node.js backend.'
    };
  }
}

/**
 * Converts a Blob or File object into a clean base64 data string
 * Uses in-memory cache when available to avoid redundant re-encoding
 * @param {Blob|File} blob
 * @param {string} [cacheKey]
 * @returns {Promise<string>}
 */
export function blobToBase64(blob, cacheKey = null) {
  if (cacheKey && base64Cache.has(cacheKey)) {
    return Promise.resolve(base64Cache.get(cacheKey));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      try {
        const resultStr = String(reader.result || '');
        const commaIndex = resultStr.indexOf(',');
        const base64 = commaIndex >= 0 ? resultStr.slice(commaIndex + 1) : resultStr;
        if (cacheKey) {
          base64Cache.set(cacheKey, base64);
        }
        resolve(base64);
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file binary as base64.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Normalizes file extension to standard MIME type
 * @param {string} fileType
 * @param {string} [fallbackMime]
 * @returns {string}
 */
export function getMimeTypeFromExtension(fileType = '', fallbackMime = '') {
  const ext = fileType.toLowerCase().replace('.', '').trim();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  return fallbackMime || 'application/pdf';
}

/**
 * Submits a document to the backend for Gemini-powered document analysis
 * Features deduplication, base64 caching, timeout, and cancellation support.
 * 
 * @param {Object} doc - Document metadata object (must have name and fileType)
 * @param {Blob|File} [existingBlob] - Optional pre-loaded blob
 * @param {Object} [options]
 * @param {AbortSignal} [options.signal] - Optional user cancel signal
 * @param {boolean} [options.forceRefresh] - Force refresh and skip cache
 * @returns {Promise<Object>}
 */
export async function analyzeFormWithBackend(formMeta, existingBlob = null, options = {}) {
  return analyzeDocumentWithBackend(formMeta, existingBlob, {
    ...options,
    endpoint: '/api/forms/analyze',
    resultKey: 'formAnalysis'
  });
}

export async function analyzeDocumentWithBackend(doc, existingBlob = null, options = {}) {
  const endpoint = options.endpoint || '/api/documents/analyze';
  const resultKey = options.resultKey || 'analysis';
  const clientStartTime = Date.now();

  if (!doc) {
    return { success: false, error: 'No document metadata provided.' };
  }

  const docId = doc.id || doc.docId || doc.name;
  const cacheScopeKey = options.profileId ? `${endpoint}:${options.profileId}:${docId}` : `${endpoint}:${docId}`;

  // 1. Prevent duplicate parallel analysis calls for the same document within the active profile
  if (!options.forceRefresh && inFlightRequests.has(cacheScopeKey)) {
    console.log(`[Checkmate AI Client] Analysis already in-flight for "${doc.name}". Returning active promise.`);
    return inFlightRequests.get(cacheScopeKey);
  }

  const analysisExecution = (async () => {
    // 2. Retrieve file binary from IndexedDB if not passed in directly
    let fileBlob = existingBlob;
    if (!fileBlob) {
      try {
        const record = await getDocumentFile(docId);
        if (record && record.blob) {
          fileBlob = record.blob;
        }
      } catch (err) {
        console.warn('Checkmate AI: Error retrieving file from IndexedDB:', err);
      }
    }

    if (!fileBlob) {
      return {
        success: false,
        error: `No stored binary file found for "${doc.name}". Please upload a real PDF, JPG, or PNG document file to run Gemini AI analysis.`
      };
    }

    // 3. Convert or retrieve base64 from cache
    let base64Data;
    try {
      base64Data = await blobToBase64(fileBlob, cacheScopeKey);
    } catch (err) {
      return { success: false, error: `Could not encode file: ${err.message}` };
    }

    const clientPrepMs = Date.now() - clientStartTime;
    const mimeType = getMimeTypeFromExtension(doc.fileType, fileBlob.type);

    // 4. Setup cancellation & client-side timeout (accommodates up to 150s backend multi-page form deadline)
    const CLIENT_TIMEOUT_MS = endpoint === '/api/forms/analyze' ? 160000 : 65000;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(new Error(`Analysis request timed out after ${Math.round(CLIENT_TIMEOUT_MS / 1000)} seconds.`)), CLIENT_TIMEOUT_MS);

    // Combine user signal with timeout signal
    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        controller.abort(new Error('Analysis cancelled by user.'));
      });
    }

    try {
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          fileData: base64Data,
          mimeType,
          fileName: doc.name,
          forceRefresh: Boolean(options.forceRefresh)
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        let errorMessage = (data && data.error) 
          ? data.error 
          : `Backend responded with HTTP status ${res.status}.`;
        if (res.status === 404 && endpoint === '/api/forms/analyze') {
          try {
            const healthRes = await fetch(`${API_BASE_URL}/api/health`);
            const healthJson = await healthRes.json().catch(() => null);
            if (healthJson && (!Array.isArray(healthJson.routes) || !healthJson.routes.includes('/api/forms/analyze'))) {
              errorMessage = "Backend server on port 3001 is outdated and missing 'POST /api/forms/analyze'. Restart the backend server ('npm run server') and click Retry Analysis.";
            }
          } catch {
            // Preserve original backend error if health probe fails
          }
        }
        return { 
          success: false, 
          error: errorMessage,
          isTransient: Boolean(data?.isTransient),
          modelsAttempted: data?.modelsAttempted || [],
          totalDurationMs: Date.now() - clientStartTime
        };
      }

      if (!data || !data.success) {
        return { 
          success: false, 
          error: (data && data.error) || 'Analysis failed with unspecified server error.',
          isTransient: Boolean(data?.isTransient),
          modelsAttempted: data?.modelsAttempted || [],
          totalDurationMs: Date.now() - clientStartTime
        };
      }

      const totalClientDurationMs = Date.now() - clientStartTime;

      return {
        success: true,
        [resultKey]: data[resultKey],
        analysis: data.analysis,
        formAnalysis: data.formAnalysis,
        modelUsed: data.modelUsed,
        fallbackUsed: Boolean(data.fallbackUsed),
        modelsAttempted: data.modelsAttempted || [data.modelUsed],
        cached: Boolean(data.cached),
        deduplicated: Boolean(data.deduplicated),
        fileName: data.fileName,
        clientPrepMs,
        prepDurationMs: data.prepDurationMs || 0,
        geminiDurationMs: data.geminiDurationMs || 0,
        totalDurationMs: data.totalDurationMs || totalClientDurationMs,
        totalClientDurationMs
      };

    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError' || err.message?.includes('cancelled')) {
        return {
          success: false,
          isCancelled: true,
          error: 'Analysis cancelled.'
        };
      }
      if (err.message?.includes('timed out')) {
        return {
          success: false,
          isTransient: true,
          error: 'Document analysis timed out. Google Gemini upstream service is taking too long. Please click Retry Analysis.'
        };
      }
      return {
        success: false,
        error: `Could not complete analysis: ${err.message}. Ensure backend is running.`
      };
    }
  })();

  inFlightRequests.set(cacheScopeKey, analysisExecution);

  try {
    return await analysisExecution;
  } finally {
    inFlightRequests.delete(cacheScopeKey);
  }
}

/**
 * Analyzes a raw File/Blob directly with the backend
 * 
 * @param {File|Blob} file - Raw File or Blob instance
 * @param {string} [customFileName]
 * @param {Object} [options]
 * @returns {Promise<Object>}
 */
export async function analyzeRawFileWithBackend(file, customFileName = null, options = {}) {
  if (!file) {
    return { success: false, error: 'No file provided for analysis.' };
  }

  const fileName = customFileName || file.name || 'document';
  const extension = fileName.split('.').pop().toLowerCase();
  
  if (!['pdf', 'jpg', 'jpeg', 'png'].includes(extension)) {
    return { success: false, error: `Unsupported format ".${extension}". Only PDF, JPG, and PNG documents are supported.` };
  }

  if (file.size && file.size > 15 * 1024 * 1024) {
    return { success: false, error: 'File size exceeds 15MB limit. Please upload a smaller document.' };
  }

  return analyzeDocumentWithBackend(
    { name: fileName, fileType: extension, id: `raw_${fileName}` }, 
    file, 
    options
  );
}
