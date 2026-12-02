/**
 * ApplyIQ Sensitive Information Protection & AES-GCM Encryption Service
 *
 * Implements:
 * - Real Web Crypto AES-256-GCM encryption for sensitive identity & financial data
 * - Local device CryptoKey persisted safely in IndexedDB (with Node.js fallback for tests)
 * - Default display masking for Aadhaar, PAN, Passport, Birth Registration, and Bank Account numbers
 * - Sensitive document detection to prompt user permission before sending to Gemini AI
 */

const KEYSTORE_DB_NAME = 'applyiq_secure_keystore';
const KEYSTORE_STORE_NAME = 'crypto_keys';
const KEYSTORE_KEY_ID = 'applyiq_master_aes_key_v1';
const SECURE_VAULT_PREFIX = 'applyiq_secure_vault_';

// In-memory CryptoKey cache (never logged or serialized to localStorage)
let cachedAesKey = null;

export const SENSITIVE_IDENTITY_KEYS = [
  'aadhaarNumber',
  'panNumber',
  'passportNumber',
  'birthRegNumber',
  'nationalId',
  'ssn',
  'taxId'
];

export const SENSITIVE_FINANCIAL_KEYS = [
  'bankAccountNumber',
  'ifscCode'
];

export function isSensitiveFieldKey(fieldKey = '') {
  const norm = String(fieldKey).trim();
  return SENSITIVE_IDENTITY_KEYS.includes(norm) || SENSITIVE_FINANCIAL_KEYS.includes(norm);
}

/**
 * Masks sensitive numbers by default, showing only the trailing 4 characters (or 3 for PAN).
 */
export function maskSensitiveValue(value, fieldKey = '') {
  if (!value) return '';
  const clean = String(value).trim();
  if (!clean) return '';

  if (fieldKey === 'aadhaarNumber' || clean.replace(/\s+/g, '').length === 12) {
    const digits = clean.replace(/\s+/g, '');
    const last4 = digits.slice(-4);
    return `•••• •••• ${last4}`;
  }
  if (fieldKey === 'panNumber') {
    const last3 = clean.slice(-3);
    return `•••••••${last3}`;
  }
  if (clean.length <= 4) {
    return '••••';
  }
  const visible = clean.slice(-4);
  return `${'•'.repeat(Math.min(8, Math.max(4, clean.length - 4)))}${visible}`;
}

/**
 * Determines whether a document likely contains sensitive personal or financial information
 * requiring explicit user permission before transmitting to Gemini AI.
 */
export function isSensitiveDocument(doc) {
  if (!doc) return false;
  const cat = (doc.category || '').toLowerCase();
  const name = (doc.name || '').toLowerCase();

  if (cat.includes('identity') || cat.includes('citizenship') || cat.includes('financial') || cat.includes('income')) {
    return true;
  }

  const sensitiveKeywords = [
    'aadhaar',
    'aadhar',
    'pan',
    'passport',
    'birth',
    'license',
    'driver',
    'tax',
    'paystub',
    'bank',
    'salary',
    'address_proof',
    'utility'
  ];
  return sensitiveKeywords.some(kw => name.includes(kw));
}

function openKeystoreDB() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(KEYSTORE_DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(KEYSTORE_STORE_NAME)) {
          db.createObjectStore(KEYSTORE_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getOrCreateAesKey() {
  if (cachedAesKey) return cachedAesKey;
  if (!globalThis.crypto?.subtle) return null;

  const db = await openKeystoreDB();
  if (db) {
    try {
      const existing = await new Promise((resolve) => {
        const tx = db.transaction(KEYSTORE_STORE_NAME, 'readonly');
        const store = tx.objectStore(KEYSTORE_STORE_NAME);
        const req = store.get(KEYSTORE_KEY_ID);
        req.onsuccess = () => resolve(req.result?.key || null);
        req.onerror = () => resolve(null);
      });
      if (existing) {
        cachedAesKey = existing;
        return existing;
      }
    } catch {
      // fall through to generate
    }
  }

  const key = await globalThis.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable in browser keystore
    ['encrypt', 'decrypt']
  );

  if (db) {
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(KEYSTORE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(KEYSTORE_STORE_NAME);
        const req = store.put({ id: KEYSTORE_KEY_ID, key });
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      });
    } catch {
      // non-blocking
    }
  }

  cachedAesKey = key;
  return key;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const getSecureVaultKey = (profileId) => `${SECURE_VAULT_PREFIX}${profileId}`;

/**
 * Encrypts sensitive identity & bank fields via AES-256-GCM and stores only ciphertext + IV in localStorage.
 */
export async function encryptSensitiveVault(profileId, sensitivePayload = {}) {
  if (typeof window === 'undefined' || !window.localStorage || !profileId) return false;
  try {
    const key = await getOrCreateAesKey();
    if (!key) return false;

    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(sensitivePayload));
    const encryptedBuf = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded
    );

    const record = {
      alg: 'AES-GCM-256',
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
      updatedAt: Date.now()
    };

    window.localStorage.setItem(getSecureVaultKey(profileId), JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/**
 * Decrypts sensitive identity & bank fields for the specified profileId.
 */
export async function decryptSensitiveVault(profileId) {
  if (typeof window === 'undefined' || !window.localStorage || !profileId) return null;
  try {
    const raw = window.localStorage.getItem(getSecureVaultKey(profileId));
    if (!raw) return null;
    const record = JSON.parse(raw);
    if (!record?.iv || !record?.ciphertext) return null;

    const key = await getOrCreateAesKey();
    if (!key) return null;

    const iv = base64ToBytes(record.iv);
    const cipherBytes = base64ToBytes(record.ciphertext);

    const decryptedBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );

    const jsonText = new TextDecoder().decode(decryptedBuf);
    return JSON.parse(jsonText);
  } catch {
    return null;
  }
}

/**
 * Deletes the encrypted sensitive vault when a profile is deleted.
 */
export function deleteSensitiveVault(profileId) {
  if (typeof window === 'undefined' || !window.localStorage || !profileId) return;
  try {
    window.localStorage.removeItem(getSecureVaultKey(profileId));
  } catch {
    // ignore
  }
}

/**
 * Extracts sensitive fields from a profile object for encrypted vault persistence.
 */
export function extractSensitiveSection(profile = {}) {
  return {
    identity: {
      aadhaarNumber: profile?.identity?.aadhaarNumber || '',
      panNumber: profile?.identity?.panNumber || '',
      passportNumber: profile?.identity?.passportNumber || '',
      passportIssueDate: profile?.identity?.passportIssueDate || '',
      passportExpiryDate: profile?.identity?.passportExpiryDate || '',
      birthRegNumber: profile?.identity?.birthRegNumber || ''
    },
    financial: {
      bankAccountNumber: profile?.other?.bankAccountNumber || '',
      ifscCode: profile?.other?.ifscCode || ''
    }
  };
}
