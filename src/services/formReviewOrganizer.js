/**
 * ApplyIQ Structured Form Analysis Organizer
 *
 * Groups detected & matched form fields into five clean domain sections
 * (plus an "Other Information" group when category metadata is uncertain),
 * computes accessible status classifications, sanitizes technical artifacts,
 * and powers cross-section filtering and search.
 */

export const FORM_REVIEW_SECTIONS = [
  {
    id: 'personal_family',
    title: 'Personal & Family Information',
    shortTitle: 'Personal & Family',
    description: 'Personal details, family details, contact info, languages, and residential addresses'
  },
  {
    id: 'identity_documents',
    title: 'Identity & Documents',
    shortTitle: 'Identity & Docs',
    description: 'Aadhaar, PAN, passport details, birth registration, and government identity records'
  },
  {
    id: 'education_qualifications',
    title: 'Education & Qualifications',
    shortTitle: 'Education',
    description: 'School boards, college degrees, semester marksheets, CGPA, and academic honors'
  },
  {
    id: 'professional_information',
    title: 'Professional Information',
    shortTitle: 'Professional',
    description: 'Employment, internships, technical skills, certifications, interests, and availability'
  },
  {
    id: 'attachments_declaration',
    title: 'Attachments & Declaration',
    shortTitle: 'Attachments & Decl.',
    description: 'Supporting documents, uploaded attachments, disclosures, confirmation, and signature'
  },
  {
    id: 'other_information',
    title: 'Other Information',
    shortTitle: 'Other',
    description: 'Additional form fields whose section category is custom or unmapped'
  }
];

const PERSONAL_FAMILY_KEYS = new Set([
  'fullName', 'firstName', 'middleName', 'lastName', 'preferredName', 'dob',
  'gender', 'nationality', 'placeOfBirth', 'maritalStatus',
  'fatherName', 'fatherOccupation', 'fatherPhone', 'fatherEmail',
  'motherName', 'motherOccupation', 'motherPhone', 'motherEmail',
  'guardianName', 'guardianRelation',
  'phone', 'alternatePhone', 'email', 'secondaryEmail', 'alternateEmail',
  'permanentAddress', 'currentAddress', 'city', 'district', 'state', 'zipCode', 'country',
  'languagesKnown', 'emergencyContact'
]);

const IDENTITY_KEYS = new Set([
  'hasPassport', 'passportExpiryDate', 'aadhaarNumber', 'panNumber',
  'passportNumber', 'birthRegNumber'
]);

const EDUCATION_KEYS = new Set([
  'class10School', 'class10Board', 'class10Year', 'class10Percentage',
  'class12School', 'class12Board', 'class12Year', 'class12Percentage',
  'highestQualification', 'collegeName', 'degreeName', 'branch',
  'cgpa', 'graduationYear', 'semesterMarks'
]);

const PROFESSIONAL_KEYS = new Set([
  'employmentStatus', 'hasWorkExperience', 'headline', 'bio',
  'internshipDetails', 'internshipDuration', 'workExperience',
  'certifications', 'linkedin', 'portfolio', 'techSkillsMulti',
  'skills', 'areasOfInterest', 'preferredDepartments',
  'preferredWorkMode', 'willingDifferentCity', 'willingToRelocate',
  'internshipAvailability'
]);

const ATTACHMENTS_DECL_KEYS = new Set([
  'passportPhoto', 'documentsAvailableMulti', 'attPhoto', 'attSemesters',
  'attDegree', 'attOther', 'attachmentsSummary', 'preferredIntake',
  'hostelNeeded', 'statementNote', 'declarationAgreed', 'declarationDate',
  'signature'
]);

/**
 * Strips raw technical noise (null, undefined, SVG markup, object coercion) from display text.
 */
export function sanitizeDisplayText(raw) {
  if (raw === null || raw === undefined) return '';
  const text = String(raw).trim();
  if (!text) return '';
  if (/^(undefined|null|nan|\[object Object\])$/i.test(text)) return '';
  if (/<svg[\s>]/i.test(text) || /^svg\b/i.test(text)) return '';
  return text;
}

/**
 * Checks whether a field currently holds any non-empty meaningful value.
 */
export function isReviewFieldPopulated(field) {
  if (!field || field.status === 'skipped') return false;
  if (Array.isArray(field.value)) {
    return field.value.some(v => sanitizeDisplayText(v).length > 0);
  }
  return sanitizeDisplayText(field.value).length > 0;
}

/**
 * Automatically maps a detected form field into one of the five structured sections
 * (or 'other_information' if uncertain).
 */
export function categorizeFormField(field = {}) {
  const semKey = String(field.resolvedSemanticKey || field.semanticKey || '').trim();
  const fieldId = String(field.id || '').trim();
  const sectionHint = String(field.section || '').toLowerCase();
  const labelHint = String(field.label || '').toLowerCase();

  // Explicit attachments / declaration rules take precedence for repeated name or signature
  if (fieldId === 'h_applicant_name' || /declaration|signature/i.test(sectionHint) || /attachment/i.test(sectionHint)) {
    return 'attachments_declaration';
  }
  if (ATTACHMENTS_DECL_KEYS.has(semKey) || field.type === 'signature' || field.type === 'image') {
    return 'attachments_declaration';
  }

  if (IDENTITY_KEYS.has(semKey) || /identity|aadhaar|pan card|passport|birth reg/i.test(sectionHint)) {
    return 'identity_documents';
  }
  if (EDUCATION_KEYS.has(semKey) || /education|academic|qualification|school|college|degree|marksheet/i.test(sectionHint)) {
    return 'education_qualifications';
  }
  if (PROFESSIONAL_KEYS.has(semKey) || /professional|employment|career|work|skill|internship|interest|preference/i.test(sectionHint)) {
    return 'professional_information';
  }
  if (PERSONAL_FAMILY_KEYS.has(semKey) || /personal|family|contact|address|emergency|language|applicant profile|housing/i.test(sectionHint)) {
    return 'personal_family';
  }

  // Careful secondary fallback based on label wording only when clearly unambiguous
  if (/\b(aadhaar|aadhar|pan number|passport|birth registration)\b/.test(labelHint)) {
    return 'identity_documents';
  }
  if (/\b(declaration|signature|attach|photograph|hostel|intake|statement of purpose)\b/.test(labelHint)) {
    return 'attachments_declaration';
  }
  if (/\b(cgpa|sgpa|marksheet|board|university|college|graduation|degree|class 10|class 12)\b/.test(labelHint)) {
    return 'education_qualifications';
  }
  if (/\b(internship|employment|skills|certification|relocate|work mode|linkedin|portfolio)\b/.test(labelHint)) {
    return 'professional_information';
  }
  if (/\b(full name|first name|last name|dob|date of birth|father|mother|guardian|phone|email|address|city|district|state|country|pin code|gender|nationality)\b/.test(labelHint)) {
    return 'personal_family';
  }

  return 'other_information';
}

/**
 * Classifies each field into clear, non-overlapping review states:
 *   matched | user_confirmed | needs_review | missing_required | missing_optional | skipped
 */
export function getFieldReviewStatus(field = {}) {
  if (field.status === 'skipped') return 'skipped';

  const populated = isReviewFieldPopulated(field);
  if (!populated) {
    return field.required ? 'missing_required' : 'missing_optional';
  }

  if (field.needsReview || (typeof field.confidence === 'number' && field.confidence > 0 && field.confidence < 75)) {
    return 'needs_review';
  }

  if (field.saveDecision === 'pending') {
    return 'needs_review';
  }

  if (field.status === 'filled_by_user' || field.status === 'edited' || field.saveDecision === 'saved' || field.saveDecision === 'form_only') {
    return 'user_confirmed';
  }

  return 'matched';
}

/**
 * Computes summary counts & overall matching readiness percentage for Step 2 & Step 3.
 */
export function computeDetailedAnalysisSummary(fields = []) {
  let matchedCount = 0;
  let userConfirmedCount = 0;
  let needsReviewCount = 0;
  let missingRequiredCount = 0;
  let missingOptionalCount = 0;
  let skippedCount = 0;

  for (const field of fields) {
    const st = getFieldReviewStatus(field);
    if (st === 'matched') matchedCount++;
    else if (st === 'user_confirmed') userConfirmedCount++;
    else if (st === 'needs_review') needsReviewCount++;
    else if (st === 'missing_required') missingRequiredCount++;
    else if (st === 'missing_optional') missingOptionalCount++;
    else if (st === 'skipped') skippedCount++;
  }

  const totalDetected = fields.length;
  const populatedCount = matchedCount + userConfirmedCount + needsReviewCount;
  const matchPercentage = totalDetected > 0
    ? Math.round((populatedCount / totalDetected) * 1000) / 10
    : 0;

  return {
    totalDetected,
    matchedCount,
    userConfirmedCount,
    needsReviewCount,
    missingRequiredCount,
    missingOptionalCount,
    skippedCount,
    populatedCount,
    matchPercentage
  };
}

/**
 * Filters fields by status tab and search query (searching clean field labels & section metadata).
 */
export function filterAndSearchFields(fields = [], { statusFilter = 'all', searchQuery = '' } = {}) {
  const q = String(searchQuery || '').trim().toLowerCase();

  return fields.filter((field) => {
    const reviewStatus = getFieldReviewStatus(field);

    if (statusFilter === 'matched') {
      if (reviewStatus !== 'matched' && reviewStatus !== 'user_confirmed') return false;
    } else if (statusFilter === 'missing_required') {
      if (reviewStatus !== 'missing_required') return false;
    } else if (statusFilter === 'missing_optional') {
      if (reviewStatus !== 'missing_optional') return false;
    } else if (statusFilter === 'needs_review') {
      if (reviewStatus !== 'needs_review') return false;
    }

    if (q) {
      const labelMatch = String(field.label || '').toLowerCase().includes(q);
      const sectionMatch = String(field.section || '').toLowerCase().includes(q);
      if (!labelMatch && !sectionMatch) return false;
    }

    return true;
  });
}

/**
 * Organizes all fields into the 5 structured sections (+ "Other Information" only if populated).
 */
export function groupFieldsIntoSections(fields = [], { statusFilter = 'all', searchQuery = '' } = {}) {
  const buckets = new Map(FORM_REVIEW_SECTIONS.map(sec => [sec.id, []]));
  const filteredBuckets = new Map(FORM_REVIEW_SECTIONS.map(sec => [sec.id, []]));

  const filteredSet = new Set(filterAndSearchFields(fields, { statusFilter, searchQuery }).map(f => f.id));

  for (const field of fields) {
    const secId = categorizeFormField(field);
    buckets.get(secId)?.push(field);
    if (filteredSet.has(field.id)) {
      filteredBuckets.get(secId)?.push(field);
    }
  }

  return FORM_REVIEW_SECTIONS
    .map((meta) => {
      const allInSection = buckets.get(meta.id) || [];
      const visibleInSection = filteredBuckets.get(meta.id) || [];
      const summary = computeDetailedAnalysisSummary(allInSection);
      return {
        ...meta,
        allFields: allInSection,
        fields: visibleInSection,
        summary
      };
    })
    .filter((sec) => sec.id !== 'other_information' || sec.allFields.length > 0);
}

/**
 * Formats a field value cleanly for display without leaking sensitive digits or technical strings.
 */
export function formatCleanFieldValue(field, maskFn, isRevealed = false) {
  if (!field) return '';
  if (Array.isArray(field.value)) {
    const cleanItems = field.value.map(sanitizeDisplayText).filter(Boolean);
    return cleanItems.join(', ');
  }
  const clean = sanitizeDisplayText(field.value);
  if (!clean) return '';
  if (field.sensitive && !isRevealed && typeof maskFn === 'function') {
    return maskFn(clean, field.semanticKey);
  }
  return clean;
}
