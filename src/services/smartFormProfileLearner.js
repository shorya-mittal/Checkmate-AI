/**
 * ApplyIQ Smart Form Profile Learner
 *
 * Handles missing information collected during form filling:
 * - Resolves appropriate input types (text, date, phone, email, address, number, selections)
 * - Maps user-provided answers to the right profile section (or creates a clean field in that section)
 * - Detects conflicts with existing profile data so existing info is never silently overwritten
 * - Enforces explicit user approval before persisting anything ("User-provided" source)
 * - Applies AES-GCM & masking rules for sensitive identity/bank fields without logging plaintext
 * - Scopes saves strictly to the originating sessionProfileId for multi-profile isolation
 */

import { isSensitiveFieldKey } from './sensitiveCrypto.js';
import { calculateProfileCompleteness } from './profileStorage.js';
import {
  loadProfileBundle,
  hydrateProfileSensitiveData,
  saveProfileSecurely
} from './multiProfileStorage.js';

function toCamelCaseKey(raw = '') {
  const words = String(raw || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'customField';
  return words
    .map((w, idx) => (idx === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join('');
}

/**
 * Determines the most appropriate UI input type for a form field.
 */
export function getAppropriateInputType(field = {}) {
  if (['dropdown', 'radio', 'checkbox', 'date', 'textarea', 'image', 'signature', 'number', 'file'].includes(field.type)) {
    return field.type;
  }
  const hay = `${field.semanticKey || ''} ${field.label || ''}`.toLowerCase();
  if (/email/.test(hay)) return 'email';
  if (/phone|mobile|telephone|contact number/.test(hay)) return 'tel';
  if (/address|street/.test(hay)) return 'textarea';
  if (/\bdate\b|\bdob\b/.test(hay)) return 'date';
  if (/\bpin\b|postal code|zip code|graduation year|\byear\b|cgpa|gpa|percentage|aadhaar|account number/.test(hay)) {
    return 'number_text';
  }
  return 'text';
}

const SECTION_DEFAULT_MAP = {
  'Personal Information': 'personal',
  'Personal Details': 'personal',
  'Family Information': 'family',
  'Family Details': 'family',
  'Contact Information': 'contact',
  'Contact Details': 'contact',
  'Address Details': 'address',
  'Identity Information': 'identity',
  'Identity Details': 'identity',
  'Education': 'education',
  'Education History': 'education',
  'Professional Information': 'employment',
  'Employment History': 'employment',
  'Other': 'other'
};

/**
 * Resolves a form field into its target { section, sectionLabel, fieldKey, fieldLabel, isSensitive }.
 */
export function resolveFormFieldToProfileTarget(field = {}) {
  const key = String(field.resolvedSemanticKey || field.semanticKey || '').trim();
  const label = String(field.label || key || 'Field').trim();
  const norm = `${key} ${label}`.toLowerCase();

  // 1. Personal Information
  if (key === 'middleName' || /middle name/.test(norm)) {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'middleName', fieldLabel: 'Middle Name', isSensitive: false };
  }
  if (key === 'firstName') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'firstName', fieldLabel: 'First Name', isSensitive: false };
  }
  if (key === 'lastName') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'lastName', fieldLabel: 'Last Name', isSensitive: false };
  }
  if (key === 'fullName') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'fullName', fieldLabel: 'Full Legal Name', isSensitive: false };
  }
  if (key === 'maritalStatus' || /marital status/.test(norm)) {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'maritalStatus', fieldLabel: 'Marital Status', isSensitive: false };
  }
  if (key === 'dob') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'dob', fieldLabel: 'Date of Birth', isSensitive: false };
  }
  if (key === 'gender') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'gender', fieldLabel: 'Gender', isSensitive: false };
  }
  if (key === 'nationality') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'nationality', fieldLabel: 'Nationality', isSensitive: false };
  }
  if (key === 'placeOfBirth') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'placeOfBirth', fieldLabel: 'Place of Birth', isSensitive: false };
  }
  if (key === 'headline') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'headline', fieldLabel: 'Headline', isSensitive: false };
  }
  if (key === 'bio') {
    return { section: 'personal', sectionLabel: 'Personal Details', fieldKey: 'bio', fieldLabel: 'Biography', isSensitive: false };
  }

  // 2. Family Details
  if (key === 'fatherOccupation' || /father.*occupation|father.*profession/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherOccupation', fieldLabel: "Father's Occupation", isSensitive: false };
  }
  if (key === 'fatherPhone' || /father.*phone|father.*contact|father.*mobile/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherPhone', fieldLabel: "Father's Phone", isSensitive: false };
  }
  if (key === 'fatherEmail' || /father.*email/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherEmail', fieldLabel: "Father's Email", isSensitive: false };
  }
  if (key === 'fatherName' || /father.*name/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherName', fieldLabel: "Father's Full Name", isSensitive: false };
  }
  if (key === 'motherOccupation' || /mother.*occupation|mother.*profession/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherOccupation', fieldLabel: "Mother's Occupation", isSensitive: false };
  }
  if (key === 'motherPhone' || /mother.*phone|mother.*contact|mother.*mobile/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherPhone', fieldLabel: "Mother's Phone", isSensitive: false };
  }
  if (key === 'motherEmail' || /mother.*email/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherEmail', fieldLabel: "Mother's Email", isSensitive: false };
  }
  if (key === 'motherName' || /mother.*name/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherName', fieldLabel: "Mother's Full Name", isSensitive: false };
  }
  if (key === 'guardianName' || /guardian.*name/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'guardianName', fieldLabel: "Guardian's Name", isSensitive: false };
  }
  if (key === 'guardianRelation' || /guardian.*relation/.test(norm)) {
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'guardianRelation', fieldLabel: 'Guardian Relationship', isSensitive: false };
  }

  // 3. Contact Details
  if (key === 'secondaryEmail' || key === 'alternateEmail' || /alternate email|secondary email/.test(norm)) {
    return { section: 'contact', sectionLabel: 'Contact Details', fieldKey: 'secondaryEmail', fieldLabel: 'Alternate Email', isSensitive: false };
  }
  if (key === 'alternatePhone' || /alternate phone|secondary.*phone/.test(norm)) {
    return { section: 'contact', sectionLabel: 'Contact Details', fieldKey: 'alternatePhone', fieldLabel: 'Alternate Phone', isSensitive: false };
  }
  if (key === 'email' || /primary.*email|email address/.test(norm)) {
    return { section: 'contact', sectionLabel: 'Contact Details', fieldKey: 'email', fieldLabel: 'Primary Email', isSensitive: false };
  }
  if (key === 'phone' || /primary.*phone|mobile/.test(norm)) {
    return { section: 'contact', sectionLabel: 'Contact Details', fieldKey: 'phone', fieldLabel: 'Primary Phone', isSensitive: false };
  }
  if (key === 'linkedin') {
    return { section: 'contact', sectionLabel: 'Contact Details', fieldKey: 'linkedin', fieldLabel: 'LinkedIn URL', isSensitive: false };
  }
  if (key === 'portfolio') {
    return { section: 'contact', sectionLabel: 'Contact Details', fieldKey: 'portfolio', fieldLabel: 'Portfolio URL', isSensitive: false };
  }

  // 4. Address Details
  if (key === 'permanentAddress' || /permanent.*address/.test(norm)) {
    return { section: 'address', sectionLabel: 'Address Details', fieldKey: 'permanentStreet', fieldLabel: 'Permanent Address', isSensitive: false };
  }
  if (key === 'currentAddress' || /current.*address|residential address/.test(norm)) {
    return { section: 'address', sectionLabel: 'Address Details', fieldKey: 'street', fieldLabel: 'Current Address', isSensitive: false };
  }
  if (['city', 'district', 'state', 'zipCode', 'country'].includes(key)) {
    return { section: 'address', sectionLabel: 'Address Details', fieldKey: key, fieldLabel: label, isSensitive: false };
  }

  // 5. Sensitive Identity Details
  if (['aadhaarNumber', 'panNumber', 'passportNumber', 'birthRegNumber'].includes(key) || /aadhaar|pan number|passport number|birth registration/.test(norm)) {
    const resolvedKey =
      key === 'aadhaarNumber' || /aadhaar/.test(norm) ? 'aadhaarNumber' :
      key === 'panNumber' || /\bpan\b/.test(norm) ? 'panNumber' :
      key === 'passportNumber' || /passport.*number/.test(norm) ? 'passportNumber' : 'birthRegNumber';
    return { section: 'identity', sectionLabel: 'Identity Details', fieldKey: resolvedKey, fieldLabel: label, isSensitive: true };
  }
  if (key === 'passportExpiryDate') {
    return { section: 'identity', sectionLabel: 'Identity Details', fieldKey: 'passportExpiryDate', fieldLabel: 'Passport Expiry Date', isSensitive: false };
  }

  // 6. Education History
  if (['graduationYear', 'degreeName', 'branch', 'collegeName', 'cgpa', 'highestQualification'].includes(key) || /graduation year|degree|branch|cgpa/.test(norm)) {
    const eduFieldKey =
      key === 'degreeName' ? 'degree' :
      key === 'branch' ? 'major' :
      key === 'collegeName' ? 'institution' :
      key === 'cgpa' ? 'gpa' :
      key === 'highestQualification' ? 'highestQualification' : 'graduationYear';
    return { section: 'education', sectionLabel: 'Education History', fieldKey: eduFieldKey, fieldLabel: label, isSensitive: false };
  }

  // 7. Employment History
  if (key === 'internshipDuration' || /internship duration/.test(norm)) {
    return { section: 'employment', sectionLabel: 'Employment History', fieldKey: 'duration', fieldLabel: 'Internship Duration', isSensitive: false };
  }
  if (key === 'internshipDetails' || key === 'workExperience' || /internship|work experience/.test(norm)) {
    return { section: 'employment', sectionLabel: 'Employment History', fieldKey: 'summary', fieldLabel: label, isSensitive: false };
  }

  // 8. Skills & Certifications
  if (key === 'techSkillsMulti' || key === 'skills') {
    return { section: 'skills', sectionLabel: 'Skills & Competencies', fieldKey: 'skills', fieldLabel: 'Skills', isSensitive: false };
  }
  if (key === 'certifications') {
    return { section: 'certifications', sectionLabel: 'Certifications', fieldKey: 'certifications', fieldLabel: 'Certifications', isSensitive: false };
  }

  // 9. Languages & Preferences / Other Details (including Bank info)
  if (key === 'languagesKnown') {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'languagesKnown', fieldLabel: 'Languages Known', isSensitive: false };
  }
  if (/bank account/.test(norm)) {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'bankAccountNumber', fieldLabel: 'Bank Account Number', isSensitive: true };
  }
  if (/ifsc/.test(norm)) {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'ifscCode', fieldLabel: 'IFSC Code', isSensitive: true };
  }
  if (/bank name/.test(norm)) {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'bankName', fieldLabel: 'Bank Name', isSensitive: false };
  }
  if (['preferredWorkMode', 'willingToRelocate', 'willingDifferentCity', 'internshipAvailability', 'preferredDepartments', 'areasOfInterest', 'preferredIntake', 'hostelNeeded', 'statementNote', 'employmentStatus'].includes(key)) {
    return { section: 'other', sectionLabel: 'Other Information & Preferences', fieldKey: key, fieldLabel: label, isSensitive: false };
  }

  // Fallback: create cleanly inside the appropriate section rather than an unrelated place
  const mappedSec = SECTION_DEFAULT_MAP[field.section] || 'other';
  const safeKey = key ? toCamelCaseKey(key) : toCamelCaseKey(label);
  return {
    section: mappedSec,
    sectionLabel: field.section || 'Other Information',
    fieldKey: safeKey,
    fieldLabel: label,
    isSensitive: isSensitiveFieldKey(safeKey),
    isCustomField: true
  };
}

/**
 * Retrieves the currently saved profile value for a resolved target.
 */
export function getExistingProfileValueForTarget(profile = {}, target) {
  if (!profile || !target) return '';
  const { section, fieldKey } = target;

  if (section === 'education') {
    if (fieldKey === 'highestQualification') {
      return profile?.other?.highestQualification || '';
    }
    const topCollege = Array.isArray(profile.education) ? profile.education[0] : null;
    return topCollege?.[fieldKey] ? String(topCollege[fieldKey]).trim() : '';
  }

  if (section === 'employment') {
    const firstEmp = Array.isArray(profile.employment) ? profile.employment[0] : null;
    if (!firstEmp) return '';
    if (fieldKey === 'duration') {
      return firstEmp.duration || (firstEmp.startDate ? `${firstEmp.startDate} to ${firstEmp.endDate || 'Present'}` : '');
    }
    return firstEmp[fieldKey] || '';
  }

  if (section === 'skills' || section === 'certifications') {
    const arr = Array.isArray(profile[section]) ? profile[section] : [];
    return arr.join(', ');
  }

  const sectionObj = profile[section];
  if (!sectionObj || typeof sectionObj !== 'object') return '';
  const existing = sectionObj[fieldKey];
  if (Array.isArray(existing)) return existing.join(', ');
  return existing ? String(existing).trim() : '';
}

function normalizeCmp(v) {
  if (Array.isArray(v)) return v.map(x => String(x).trim().toLowerCase()).filter(Boolean).sort().join('|');
  return String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Inspects a user-provided value against the currently active profile to check for
 * sensitive status and any conflicting existing values.
 */
export function inspectUserProvidedSaveCandidate(field, newValue, activeProfile = {}) {
  const target = resolveFormFieldToProfileTarget(field);
  const existingValue = getExistingProfileValueForTarget(activeProfile, target);

  const formattedNew = Array.isArray(newValue) ? newValue.join(', ') : String(newValue ?? '').trim();
  const hasConflict = Boolean(
    existingValue &&
    formattedNew &&
    normalizeCmp(existingValue) !== normalizeCmp(newValue) &&
    target.section !== 'skills' &&
    target.section !== 'certifications'
  );

  const sensitiveNotice = target.isSensitive
    ? `${target.fieldLabel} will be saved to your isolated Encrypted Vault (AES-256-GCM), masked in UI displays, and stripped from plain localStorage.`
    : '';

  return {
    target,
    existingValue,
    hasConflict,
    isSensitive: Boolean(target.isSensitive),
    sensitiveNotice
  };
}

/**
 * Pure helper applying an approved user-provided answer into a cloned profile object.
 * Never overwrites conflicting values unless `allowOverwrite === true`.
 */
export function applyUserProvidedFieldToProfile(profile, field, newValue, options = {}) {
  const { allowOverwrite = false } = options;
  const updated = JSON.parse(JSON.stringify(profile || {}));
  if (!updated.sourceDocLinks) updated.sourceDocLinks = {};

  const target = resolveFormFieldToProfileTarget(field);
  const existingValue = getExistingProfileValueForTarget(updated, target);
  const cleanVal = Array.isArray(newValue)
    ? newValue.map(v => String(v).trim()).filter(Boolean)
    : String(newValue ?? '').trim();

  if (Array.isArray(cleanVal) ? cleanVal.length === 0 : !cleanVal) {
    return { updatedProfile: updated, target, saved: false, conflictSkipped: false };
  }

  const isMultiAppend = target.section === 'skills' || target.section === 'certifications' || target.fieldKey === 'languagesKnown';
  const hasConflict = Boolean(existingValue) && !isMultiAppend && normalizeCmp(existingValue) !== normalizeCmp(cleanVal);

  if (hasConflict && !allowOverwrite) {
    return { updatedProfile: updated, target, saved: false, conflictSkipped: true, existingValue };
  }

  if (target.section === 'education') {
    if (!Array.isArray(updated.education)) updated.education = [];
    if (target.fieldKey === 'highestQualification') {
      if (!updated.other) updated.other = {};
      updated.other.highestQualification = String(cleanVal);
    } else if (updated.education.length > 0) {
      updated.education[0] = { ...updated.education[0], [target.fieldKey]: String(cleanVal) };
    } else {
      updated.education.push({
        id: `edu-user-${Date.now()}`,
        institution: target.fieldKey === 'institution' ? String(cleanVal) : '',
        degree: target.fieldKey === 'degree' ? String(cleanVal) : '',
        major: target.fieldKey === 'major' ? String(cleanVal) : '',
        graduationYear: target.fieldKey === 'graduationYear' ? String(cleanVal) : '',
        gpa: target.fieldKey === 'gpa' ? String(cleanVal) : '',
        honors: '',
        sourceDocName: 'User-provided'
      });
    }
  } else if (target.section === 'employment') {
    if (!Array.isArray(updated.employment)) updated.employment = [];
    if (updated.employment.length > 0) {
      updated.employment[0] = { ...updated.employment[0], [target.fieldKey]: String(cleanVal) };
    } else {
      updated.employment.push({
        id: `emp-user-${Date.now()}`,
        company: 'Internship / Work Entry',
        title: target.fieldKey === 'summary' ? String(cleanVal) : 'Intern',
        location: '',
        startDate: '',
        endDate: '',
        duration: target.fieldKey === 'duration' ? String(cleanVal) : '',
        current: false,
        description: target.fieldKey === 'summary' ? String(cleanVal) : '',
        sourceDocName: 'User-provided'
      });
    }
  } else if (target.section === 'skills' || target.section === 'certifications') {
    if (!Array.isArray(updated[target.section])) updated[target.section] = [];
    const items = Array.isArray(cleanVal)
      ? cleanVal
      : cleanVal.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    items.forEach(item => {
      if (!updated[target.section].some(ex => ex.toLowerCase() === item.toLowerCase())) {
        updated[target.section].push(item);
      }
    });
  } else {
    if (!updated[target.section] || typeof updated[target.section] !== 'object') {
      updated[target.section] = {};
    }
    if (target.fieldKey === 'languagesKnown') {
      const prevLangs = Array.isArray(updated.other?.languagesKnown) ? updated.other.languagesKnown : [];
      const incoming = Array.isArray(cleanVal) ? cleanVal : cleanVal.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
      updated.other.languagesKnown = Array.from(new Set([...prevLangs, ...incoming]));
    } else {
      updated[target.section][target.fieldKey] = cleanVal;
    }
  }

  updated.sourceDocLinks[`${target.section}_${target.fieldKey}`] = {
    docId: null,
    docName: 'User-provided',
    sourceType: 'User-provided',
    linkedAt: Date.now()
  };

  return {
    updatedProfile: updated,
    target,
    saved: true,
    conflictSkipped: false,
    completeness: calculateProfileCompleteness(updated)
  };
}

/**
 * Loads, hydrates, updates, and persists a single user-provided answer strictly
 * onto `targetProfileId` without ever leaking into any other profile.
 */
export async function persistLearnedFieldToProfileId({ targetProfileId, field, newValue, allowOverwrite = false }) {
  if (!targetProfileId) {
    return { success: false, saved: false, error: 'Missing target profile ID.' };
  }
  const bundle = loadProfileBundle(targetProfileId);
  const hydrated = await hydrateProfileSensitiveData(targetProfileId, bundle.profile);
  const res = applyUserProvidedFieldToProfile(hydrated, field, newValue, { allowOverwrite });

  if (res.saved) {
    await saveProfileSecurely(targetProfileId, res.updatedProfile);
  }

  return {
    success: res.saved,
    ...res
  };
}
