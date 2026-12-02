/**
 * Profile Storage & Data Management Service for ApplyIQ
 * Handles schema initialization, localStorage persistence, data sanitization,
 * completeness calculations, and the reusable appendProfileInfo function.
 */

import { maskSensitiveValue } from './sensitiveCrypto.js';

export const PROFILE_STORAGE_KEY = 'applyiq_user_profile_v1';

/**
 * Creates a clean first-time user profile template (10 structured sections)
 * Contains no hardcoded demo names or dummy addresses
 */
export function createBlankProfile() {
  return {
    personal: {
      fullName: '',
      preferredName: '',
      dob: '',
      gender: '',
      nationality: '',
      placeOfBirth: '',
      pronouns: '',
      headline: '',
      bio: ''
    },
    family: {
      fatherName: '',
      fatherDob: '',
      fatherPhone: '',
      fatherEmail: '',
      fatherOccupation: '',
      motherName: '',
      motherDob: '',
      motherPhone: '',
      motherEmail: '',
      motherOccupation: '',
      guardianName: '',
      guardianRelation: '',
      guardianPhone: '',
      guardianEmail: ''
    },
    contact: {
      email: '',
      secondaryEmail: '',
      phone: '',
      alternatePhone: '',
      preferredContact: 'Email',
      linkedin: '',
      portfolio: '',
      github: ''
    },
    address: {
      street: '',
      suite: '',
      city: '',
      district: '',
      state: '',
      zipCode: '',
      country: '',
      permanentStreet: '',
      permanentCity: '',
      permanentDistrict: '',
      permanentState: '',
      permanentZipCode: '',
      permanentCountry: '',
      sameAsCurrent: false
    },
    identity: {
      aadhaarNumber: '',
      panNumber: '',
      passportNumber: '',
      passportIssueDate: '',
      passportExpiryDate: '',
      birthRegNumber: ''
    },
    education: [],
    employment: [],
    skills: [],
    certifications: [],
    emergencyContacts: [],
    other: {
      languagesKnown: [],
      bankName: '',
      bankAccountNumber: '',
      ifscCode: '',
      accountHolderName: '',
      additionalNotes: ''
    },
    additionalNotes: '',
    sourceDocLinks: {}
  };
}

/**
 * Sensitive fields that must NEVER be stored in plain browser localStorage
 * (Requirement 11: Passwords, OTPs, SSNs, National IDs, PINs, Secrets, Unencrypted IDs)
 */
export const SENSITIVE_STORAGE_KEYS = [
  'password',
  'currentPassword',
  'newPassword',
  'otp',
  'nationalId',
  'ssn',
  'taxId',
  'pin',
  'secret',
  'creditCard',
  'bankAccount'
];

/**
 * Strips sensitive data prior to plain localStorage persistence.
 * Sensitive identity & financial numbers are masked in plain metadata and persisted encrypted separately.
 * @param {Object} profile
 * @returns {Object} Sanitized profile safe for storage
 */
export function sanitizeProfileForStorage(profile) {
  if (!profile || typeof profile !== 'object') {
    return createBlankProfile();
  }

  // Deep clone to prevent mutation
  const sanitized = JSON.parse(JSON.stringify(profile));

  // Purge sensitive keys from root if present
  SENSITIVE_STORAGE_KEYS.forEach(key => {
    delete sanitized[key];
  });

  // Purge sensitive keys from nested sections
  if (sanitized.personal) {
    SENSITIVE_STORAGE_KEYS.forEach(key => {
      delete sanitized.personal[key];
    });
  }

  if (sanitized.contact) {
    SENSITIVE_STORAGE_KEYS.forEach(key => {
      delete sanitized.contact[key];
    });
  }

  if (sanitized.address) {
    SENSITIVE_STORAGE_KEYS.forEach(key => {
      delete sanitized.address[key];
    });
  }

  // Strip plaintext sensitive identity numbers from plain localStorage (store only masked previews)
  if (sanitized.identity) {
    sanitized.identityMasked = {
      aadhaarNumber: maskSensitiveValue(sanitized.identity.aadhaarNumber, 'aadhaarNumber'),
      panNumber: maskSensitiveValue(sanitized.identity.panNumber, 'panNumber'),
      passportNumber: maskSensitiveValue(sanitized.identity.passportNumber, 'passportNumber'),
      birthRegNumber: maskSensitiveValue(sanitized.identity.birthRegNumber, 'birthRegNumber')
    };
    sanitized.identity = {
      aadhaarNumber: '',
      panNumber: '',
      passportNumber: '',
      passportIssueDate: sanitized.identity.passportIssueDate || '',
      passportExpiryDate: sanitized.identity.passportExpiryDate || '',
      birthRegNumber: ''
    };
  }

  // Strip plaintext bank account number from plain localStorage
  if (sanitized.other) {
    if (sanitized.other.bankAccountNumber) {
      sanitized.other.bankAccountMasked = maskSensitiveValue(sanitized.other.bankAccountNumber, 'bankAccountNumber');
      sanitized.other.bankAccountNumber = '';
    }
    if (sanitized.other.ifscCode) {
      sanitized.other.ifscMasked = maskSensitiveValue(sanitized.other.ifscCode, 'ifscCode');
      sanitized.other.ifscCode = '';
    }
  }

  return sanitized;
}

/**
 * Safely loads profile data from browser localStorage
 * @returns {Object} Saved profile merged over clean blank schema
 */
export function loadProfileFromStorage(storageKey = PROFILE_STORAGE_KEY) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createBlankProfile();
    }

    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return createBlankProfile();
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return createBlankProfile();
    }

    // Merge saved data with blank schema to ensure all 10 sections and sub-objects exist
    const blank = createBlankProfile();
    return {
      personal: { ...blank.personal, ...(parsed.personal || {}) },
      family: { ...blank.family, ...(parsed.family || {}) },
      contact: { ...blank.contact, ...(parsed.contact || {}) },
      address: { ...blank.address, ...(parsed.address || {}) },
      identity: { ...blank.identity, ...(parsed.identity || {}) },
      identityMasked: parsed.identityMasked || {},
      education: Array.isArray(parsed.education) ? parsed.education : [],
      employment: Array.isArray(parsed.employment) ? parsed.employment : [],
      skills: Array.isArray(parsed.skills) ? parsed.skills : [],
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
      emergencyContacts: Array.isArray(parsed.emergencyContacts) ? parsed.emergencyContacts : [],
      other: { ...blank.other, ...(parsed.other || {}) },
      additionalNotes: typeof parsed.additionalNotes === 'string' ? parsed.additionalNotes : '',
      sourceDocLinks: parsed.sourceDocLinks && typeof parsed.sourceDocLinks === 'object' ? parsed.sourceDocLinks : {}
    };
  } catch (err) {
    console.warn('Checkmate AI: Error reading profile from localStorage, using blank schema.', err);
    return createBlankProfile();
  }
}

/**
 * Saves profile data to browser localStorage after sanitization
 * @param {Object} profile
 * @param {string} [storageKey]
 * @returns {{ success: boolean, error?: string }}
 */
export function saveProfileToStorage(profile, storageKey = PROFILE_STORAGE_KEY) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { success: false, error: 'Browser localStorage is not available in this environment.' };
    }

    const sanitized = sanitizeProfileForStorage(profile);
    window.localStorage.setItem(storageKey, JSON.stringify(sanitized));
    return { success: true };
  } catch (err) {
    console.error('Checkmate AI: Error writing profile to localStorage:', err);
    return { 
      success: false, 
      error: err.name === 'QuotaExceededError' 
        ? 'Browser storage quota exceeded. Please clean up unused data.' 
        : 'Failed to write profile to browser storage.' 
    };
  }
}

/**
 * Clears profile data from localStorage
 * @param {string} [storageKey]
 */
export function clearProfileFromStorage(storageKey = PROFILE_STORAGE_KEY) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(storageKey);
    }
  } catch (err) {
    console.warn('Checkmate AI: Error clearing profile from storage:', err);
  }
  return createBlankProfile();
}

/**
 * Dynamically calculates profile completeness score (0% to 100%)
 * @param {Object} profile
 * @returns {number} Integer between 0 and 100
 */
export function calculateProfileCompleteness(profile) {
  if (!profile) return 0;

  let score = 0;

  // Personal (30%)
  if (profile.personal?.fullName?.trim()) score += 15;
  if (profile.personal?.dob?.trim()) score += 5;
  if (profile.personal?.nationality?.trim()) score += 5;
  if (profile.personal?.headline?.trim()) score += 5;

  // Contact (25%)
  if (profile.contact?.email?.trim()) score += 15;
  if (profile.contact?.phone?.trim()) score += 10;

  // Address (15%)
  if (profile.address?.street?.trim()) score += 5;
  if (profile.address?.city?.trim()) score += 5;
  if (profile.address?.country?.trim()) score += 5;

  // Education (10%)
  if (Array.isArray(profile.education) && profile.education.length > 0) score += 10;

  // Employment (10%)
  if (Array.isArray(profile.employment) && profile.employment.length > 0) score += 10;

  // Skills & Additional (10%)
  if (Array.isArray(profile.skills) && profile.skills.length > 0) score += 5;
  if (Array.isArray(profile.certifications) && profile.certifications.length > 0) score += 5;

  return Math.min(100, Math.max(0, score));
}

/**
 * Reusable function for appending newly provided information to the user's profile.
 * Merges partial information, deduplicates arrays, sanitizes, validates, and persists.
 * 
 * @param {Object} currentProfile - Existing profile state
 * @param {Object} newInfo - Newly provided information bundle
 * @returns {{ success: boolean, updatedProfile: Object, addedCount: number, message: string }}
 */
export function appendProfileInfo(currentProfile, newInfo, storageKey = PROFILE_STORAGE_KEY) {
  if (!newInfo || typeof newInfo !== 'object') {
    return {
      success: false,
      updatedProfile: currentProfile,
      addedCount: 0,
      message: 'No valid information was provided to append.'
    };
  }

  const base = currentProfile ? JSON.parse(JSON.stringify(currentProfile)) : createBlankProfile();
  let addedCount = 0;

  // 1. Merge Personal Details
  if (newInfo.personal && typeof newInfo.personal === 'object') {
    Object.keys(newInfo.personal).forEach(key => {
      // Do not append sensitive keys
      if (SENSITIVE_STORAGE_KEYS.includes(key)) return;
      const val = newInfo.personal[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        if (base.personal[key] !== val) {
          base.personal[key] = val;
          addedCount++;
        }
      }
    });
  }

  // 2. Merge Contact Details
  if (newInfo.contact && typeof newInfo.contact === 'object') {
    Object.keys(newInfo.contact).forEach(key => {
      if (SENSITIVE_STORAGE_KEYS.includes(key)) return;
      const val = newInfo.contact[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        if (base.contact[key] !== val) {
          base.contact[key] = val;
          addedCount++;
        }
      }
    });
  }

  // 3. Merge Address Information
  if (newInfo.address && typeof newInfo.address === 'object') {
    Object.keys(newInfo.address).forEach(key => {
      if (SENSITIVE_STORAGE_KEYS.includes(key)) return;
      const val = newInfo.address[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        if (base.address[key] !== val) {
          base.address[key] = val;
          addedCount++;
        }
      }
    });
  }

  // 4. Merge Education Array
  if (Array.isArray(newInfo.education)) {
    if (!Array.isArray(base.education)) base.education = [];
    newInfo.education.forEach(item => {
      if (item && item.institution && item.degree) {
        // Prevent duplicate if same institution + degree + year already exists
        const exists = base.education.some(existing => 
          existing.institution?.toLowerCase() === item.institution?.toLowerCase() &&
          existing.degree?.toLowerCase() === item.degree?.toLowerCase() &&
          String(existing.graduationYear || '') === String(item.graduationYear || '')
        );

        if (!exists) {
          base.education.push({
            id: item.id || `edu-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            institution: String(item.institution).trim(),
            degree: String(item.degree).trim(),
            major: String(item.major || '').trim(),
            graduationYear: String(item.graduationYear || '').trim(),
            gpa: String(item.gpa || '').trim(),
            honors: String(item.honors || '').trim(),
            documents: item.documents || { degreeCertificate: null, marksheet: null, additional: [] }
          });
          addedCount++;
        }
      }
    });
  }

  // 5. Merge Employment Array
  if (Array.isArray(newInfo.employment)) {
    if (!Array.isArray(base.employment)) base.employment = [];
    newInfo.employment.forEach(item => {
      if (item && item.company && item.title) {
        const exists = base.employment.some(existing => 
          existing.company?.toLowerCase() === item.company?.toLowerCase() &&
          existing.title?.toLowerCase() === item.title?.toLowerCase() &&
          String(existing.startDate || '') === String(item.startDate || '')
        );

        if (!exists) {
          base.employment.push({
            id: item.id || `emp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            company: String(item.company).trim(),
            title: String(item.title).trim(),
            location: String(item.location || '').trim(),
            startDate: String(item.startDate || '').trim(),
            endDate: String(item.endDate || 'Present').trim(),
            current: Boolean(item.current),
            description: String(item.description || '').trim()
          });
          addedCount++;
        }
      }
    });
  }

  // 6. Merge Skills (String Tags)
  if (Array.isArray(newInfo.skills)) {
    if (!Array.isArray(base.skills)) base.skills = [];
    newInfo.skills.forEach(skill => {
      if (typeof skill === 'string' && skill.trim().length > 0) {
        const clean = skill.trim();
        const exists = base.skills.some(s => s.toLowerCase() === clean.toLowerCase());
        if (!exists) {
          base.skills.push(clean);
          addedCount++;
        }
      }
    });
  }

  // 7. Merge Certifications
  if (Array.isArray(newInfo.certifications)) {
    if (!Array.isArray(base.certifications)) base.certifications = [];
    newInfo.certifications.forEach(cert => {
      if (typeof cert === 'string' && cert.trim().length > 0) {
        const clean = cert.trim();
        const exists = base.certifications.some(c => c.toLowerCase() === clean.toLowerCase());
        if (!exists) {
          base.certifications.push(clean);
          addedCount++;
        }
      }
    });
  }

  // 8. Merge Additional Notes
  if (typeof newInfo.additionalNotes === 'string' && newInfo.additionalNotes.trim()) {
    base.additionalNotes = (base.additionalNotes ? base.additionalNotes + '\n' : '') + newInfo.additionalNotes.trim();
    addedCount++;
  }

  // Persist to localStorage
  saveProfileToStorage(base, storageKey);

  return {
    success: true,
    updatedProfile: base,
    addedCount,
    message: addedCount > 0 
      ? `Successfully integrated ${addedCount} new information item${addedCount === 1 ? '' : 's'} into your profile.` 
      : 'Profile is already up to date with the provided information.'
  };
}

/**
 * Optional Demo Sample Profile for instant test loading
 */
export const SAMPLE_DEMO_PROFILE = {
  personal: {
    fullName: "Alex Morgan",
    preferredName: "Alex",
    dob: "1994-08-14",
    gender: "Non-binary",
    nationality: "United States",
    pronouns: "they/them",
    headline: "Senior Frontend Engineer & Product Specialist",
    bio: "Passionate software engineer with 7+ years of experience crafting accessible, high-performance web applications and design systems."
  },
  contact: {
    email: "alex.morgan@example.com",
    secondaryEmail: "alex.codes@fastmail.com",
    phone: "+1 (555) 234-5678",
    alternatePhone: "+1 (555) 876-5432",
    preferredContact: "Email",
    linkedin: "https://linkedin.com/in/alexmorgan-dev",
    portfolio: "https://alexmorgan.design",
    github: "https://github.com/alexmorgan"
  },
  address: {
    street: "742 Evergreen Terrace",
    suite: "Apt 4B",
    city: "San Francisco",
    state: "California",
    zipCode: "94107",
    country: "United States"
  },
  education: [
    {
      id: "edu-sample-1",
      institution: "University of California, Berkeley",
      degree: "Bachelor of Science",
      major: "Computer Science & Cognitive Science",
      graduationYear: "2016",
      gpa: "3.85 / 4.0",
      honors: "Magna Cum Laude, Dean's Honors List",
      documents: {
        degreeCertificate: {
          docId: "doc-edu-sample-degree",
          name: "UC_Berkeley_BSc_Diploma_Verified.pdf",
          fileType: "pdf",
          fileSize: "1.4 MB",
          uploadDate: "Nov 05, 2026",
          status: "verified"
        },
        marksheet: {
          docId: "doc-3",
          name: "UC_Berkeley_Official_Transcript.pdf",
          fileType: "pdf",
          fileSize: "680 KB",
          uploadDate: "Nov 05, 2026",
          status: "verified"
        },
        additional: []
      }
    }
  ],
  employment: [
    {
      id: "emp-sample-1",
      company: "Apex Cloud Systems",
      title: "Senior Frontend Engineer",
      location: "San Francisco, CA (Hybrid)",
      startDate: "2021-03",
      endDate: "Present",
      current: true,
      description: "Leading frontend architecture for mission-critical enterprise workflows. Engineered component design system used across 6 web applications, reducing onboarding time by 40%."
    }
  ],
  skills: [
    "React", "TypeScript", "JavaScript", "HTML5/CSS3", "Form Automation", 
    "Design Systems", "REST & GraphQL", "Accessibility (a11y)"
  ],
  certifications: [
    "AWS Certified Solutions Architect - Associate",
    "Google Professional UX Designer Certificate"
  ],
  additionalNotes: "Eligible for hybrid and remote roles in the US."
};

/**
 * Remaps absorbed document IDs to canonical document IDs across the user profile
 * (Updates education document references, employment references, and sourceDocLinks)
 * 
 * @param {Object} profile - User profile object
 * @param {Record<string, string>} mergedMappings - Map of { absorbedDocId: canonicalDocId }
 * @returns {{ updatedProfile: Object, remappedCount: number }}
 */
export function remapProfileDocumentIds(profile, mergedMappings = {}, storageKey = PROFILE_STORAGE_KEY) {
  if (!profile || !mergedMappings || Object.keys(mergedMappings).length === 0) {
    return { updatedProfile: profile, remappedCount: 0 };
  }

  let remappedCount = 0;
  const updated = JSON.parse(JSON.stringify(profile));

  // 1. Remap education documents
  if (Array.isArray(updated.education)) {
    updated.education = updated.education.map(edu => {
      const copy = { ...edu };
      if (copy.sourceDocId && mergedMappings[copy.sourceDocId]) {
        copy.sourceDocId = mergedMappings[copy.sourceDocId];
        remappedCount++;
      }
      if (copy.documents) {
        const docs = { ...copy.documents };
        if (docs.degreeCertificate?.docId && mergedMappings[docs.degreeCertificate.docId]) {
          docs.degreeCertificate = {
            ...docs.degreeCertificate,
            docId: mergedMappings[docs.degreeCertificate.docId]
          };
          remappedCount++;
        }
        if (docs.marksheet?.docId && mergedMappings[docs.marksheet.docId]) {
          docs.marksheet = {
            ...docs.marksheet,
            docId: mergedMappings[docs.marksheet.docId]
          };
          remappedCount++;
        }
        if (Array.isArray(docs.additional)) {
          docs.additional = docs.additional.map(add => {
            if (add.docId && mergedMappings[add.docId]) {
              remappedCount++;
              return { ...add, docId: mergedMappings[add.docId] };
            }
            return add;
          });
        }
        copy.documents = docs;
      }
      return copy;
    });
  }

  // 2. Remap employment source documents
  if (Array.isArray(updated.employment)) {
    updated.employment = updated.employment.map(emp => {
      if (emp.sourceDocId && mergedMappings[emp.sourceDocId]) {
        remappedCount++;
        return { ...emp, sourceDocId: mergedMappings[emp.sourceDocId] };
      }
      return emp;
    });
  }

  // 3. Remap sourceDocLinks
  if (updated.sourceDocLinks && typeof updated.sourceDocLinks === 'object') {
    Object.keys(updated.sourceDocLinks).forEach(key => {
      const link = updated.sourceDocLinks[key];
      if (link && link.docId && mergedMappings[link.docId]) {
        updated.sourceDocLinks[key] = {
          ...link,
          docId: mergedMappings[link.docId]
        };
        remappedCount++;
      }
    });
  }

  if (remappedCount > 0) {
    saveProfileToStorage(updated, storageKey);
  }

  return { updatedProfile: updated, remappedCount };
}
