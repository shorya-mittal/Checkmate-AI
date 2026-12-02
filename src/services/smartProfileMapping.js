/**
 * Smart Profile Update Service for ApplyIQ
 * 
 * Implements:
 * 1. Intelligent Field Mapping: Maps Gemini-extracted fields and structured entities
 *    into supported profile sections (Personal, Contact, Address, Education, Employment, Skills, Certifications).
 * 2. Conflict Detection: Compares extracted values with existing profile data.
 *    Categorizes action as:
 *    - 'add': Profile field is currently empty.
 *    - 'update': Profile field has an existing value and extracted value is approved to replace it.
 *    - 'review': Existing value differs from extracted value (conflict requiring user decision).
 *    - 'skip': Value is uncertain, missing, unreadable, or identical to current profile.
 * 3. User Approval Enforcement: Never updates profile without explicit user confirmation.
 * 4. Deduplication: Prevents duplicate education, employment, and certification records.
 * 5. Source Document Linking: Attaches sourceDocId & sourceDocName so profile entries link back to Vault.
 */

import { isSensitiveFieldKey } from './sensitiveCrypto.js';

// Helper to normalize strings for robust equality comparison
export function normalizeValue(val) {
  if (val === undefined || val === null) return '';
  return String(val).trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Determines the target profile section and key for an extracted label or key
 * Supports all 10 profile sections: Personal, Family, Contact, Address, Identity,
 * Education, Employment, Skills, Certifications, Emergency Contacts, Other.
 * 
 * @param {string} label 
 * @param {string} category 
 * @param {string} key 
 * @returns {{ section: string, sectionLabel: string, fieldKey: string, fieldLabel: string, isSensitive?: boolean } | null}
 */
export function identifyProfileTarget(label = '', category = '', key = '') {
  const norm = `${label} ${category} ${key}`.toLowerCase();

  // 1. Family Information (Check before personal full name / dob so father/mother fields map accurately)
  if (norm.includes('father') || norm.includes('care of') || norm.includes('s/o')) {
    if (norm.includes('dob') || norm.includes('birth')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherDob', fieldLabel: "Father's Date of Birth" };
    }
    if (norm.includes('phone') || norm.includes('mobile')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherPhone', fieldLabel: "Father's Phone" };
    }
    if (norm.includes('email')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherEmail', fieldLabel: "Father's Email" };
    }
    if (norm.includes('occupation') || norm.includes('profession')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherOccupation', fieldLabel: "Father's Occupation" };
    }
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'fatherName', fieldLabel: "Father's Full Name" };
  }
  if (norm.includes('mother')) {
    if (norm.includes('dob') || norm.includes('birth')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherDob', fieldLabel: "Mother's Date of Birth" };
    }
    if (norm.includes('phone') || norm.includes('mobile')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherPhone', fieldLabel: "Mother's Phone" };
    }
    if (norm.includes('email')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherEmail', fieldLabel: "Mother's Email" };
    }
    if (norm.includes('occupation') || norm.includes('profession')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherOccupation', fieldLabel: "Mother's Occupation" };
    }
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'motherName', fieldLabel: "Mother's Full Name" };
  }
  if (norm.includes('guardian')) {
    if (norm.includes('phone') || norm.includes('mobile')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'guardianPhone', fieldLabel: "Guardian's Phone" };
    }
    if (norm.includes('relation')) {
      return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'guardianRelation', fieldLabel: 'Guardian Relationship' };
    }
    return { section: 'family', sectionLabel: 'Family Details', fieldKey: 'guardianName', fieldLabel: 'Guardian Name' };
  }

  // 2. Identity Details (Document-First, Sensitive & Masked by default)
  if (norm.includes('aadhaar') || norm.includes('aadhar') || norm.includes('uidai')) {
    return { section: 'identity', sectionLabel: 'Identity Details', fieldKey: 'aadhaarNumber', fieldLabel: 'Aadhaar Number', isSensitive: true };
  }
  if (norm.includes('pan number') || norm.includes('pan_number') || norm.includes('permanent account number') || key.toLowerCase() === 'pan') {
    return { section: 'identity', sectionLabel: 'Identity Details', fieldKey: 'panNumber', fieldLabel: 'PAN Number', isSensitive: true };
  }
  if (norm.includes('passport number') || norm.includes('passport_number') || norm.includes('passport no')) {
    return { section: 'identity', sectionLabel: 'Identity Details', fieldKey: 'passportNumber', fieldLabel: 'Passport Number', isSensitive: true };
  }
  if (norm.includes('passport') && (norm.includes('expiry') || norm.includes('expiration') || norm.includes('valid until'))) {
    return { section: 'identity', sectionLabel: 'Identity Details', fieldKey: 'passportExpiryDate', fieldLabel: 'Passport Expiry Date' };
  }
  if (norm.includes('birth registration') || norm.includes('birth reg') || norm.includes('birth_reg')) {
    return { section: 'identity', sectionLabel: 'Identity Details', fieldKey: 'birthRegNumber', fieldLabel: 'Birth Registration Number', isSensitive: true };
  }

  // 3. Emergency Contacts
  if (norm.includes('emergency')) {
    if (norm.includes('phone') || norm.includes('mobile')) {
      return { section: 'emergencyContacts', sectionLabel: 'Emergency Contacts', fieldKey: 'phone', fieldLabel: 'Emergency Contact Phone' };
    }
    if (norm.includes('relation')) {
      return { section: 'emergencyContacts', sectionLabel: 'Emergency Contacts', fieldKey: 'relationship', fieldLabel: 'Emergency Contact Relationship' };
    }
    return { section: 'emergencyContacts', sectionLabel: 'Emergency Contacts', fieldKey: 'name', fieldLabel: 'Emergency Contact Name' };
  }

  // 4. Personal Information
  if (norm.includes('place of birth') || norm.includes('birth place') || norm.includes('birthplace')) {
    return { section: 'personal', sectionLabel: 'Personal Information', fieldKey: 'placeOfBirth', fieldLabel: 'Place of Birth' };
  }
  if (norm.includes('full name') || norm.includes('candidate name') || norm.includes('recipient name') || norm.includes('student name') || norm.includes('holder name') || norm.includes('account holder')) {
    return { section: 'personal', sectionLabel: 'Personal Information', fieldKey: 'fullName', fieldLabel: 'Full Name' };
  }
  if (norm.includes('date of birth') || norm.includes('dob') || norm.includes('birth date')) {
    return { section: 'personal', sectionLabel: 'Personal Information', fieldKey: 'dob', fieldLabel: 'Date of Birth' };
  }
  if (norm.includes('gender') || norm.includes('sex')) {
    return { section: 'personal', sectionLabel: 'Personal Information', fieldKey: 'gender', fieldLabel: 'Gender' };
  }
  if (norm.includes('nationality') || norm.includes('citizenship')) {
    return { section: 'personal', sectionLabel: 'Personal Information', fieldKey: 'nationality', fieldLabel: 'Nationality' };
  }
  if (norm.includes('headline') || norm.includes('professional title') || norm.includes('designation')) {
    return { section: 'personal', sectionLabel: 'Personal Information', fieldKey: 'headline', fieldLabel: 'Professional Headline' };
  }

  // 5. Contact Information
  if (norm.includes('email') || norm.includes('e-mail')) {
    return { section: 'contact', sectionLabel: 'Contact Information', fieldKey: 'email', fieldLabel: 'Primary Email' };
  }
  if (norm.includes('phone') || norm.includes('mobile') || norm.includes('telephone') || norm.includes('contact number')) {
    return { section: 'contact', sectionLabel: 'Contact Information', fieldKey: 'phone', fieldLabel: 'Phone Number' };
  }
  if (norm.includes('linkedin')) {
    return { section: 'contact', sectionLabel: 'Contact Information', fieldKey: 'linkedin', fieldLabel: 'LinkedIn Profile' };
  }
  if (norm.includes('portfolio') || norm.includes('website')) {
    return { section: 'contact', sectionLabel: 'Contact Information', fieldKey: 'portfolio', fieldLabel: 'Portfolio URL' };
  }
  if (norm.includes('github')) {
    return { section: 'contact', sectionLabel: 'Contact Information', fieldKey: 'github', fieldLabel: 'GitHub URL' };
  }

  // 6. Address Information
  if (norm.includes('permanent address') || norm.includes('permanent street') || norm.includes('permanent_address')) {
    return { section: 'address', sectionLabel: 'Address Details', fieldKey: 'permanentStreet', fieldLabel: 'Permanent Address' };
  }
  if (norm.includes('district')) {
    return { section: 'address', sectionLabel: 'Address Details', fieldKey: 'district', fieldLabel: 'District' };
  }
  if (norm.includes('street') || norm.includes('address line 1') || norm.includes('residential address') || norm.includes('current address')) {
    return { section: 'address', sectionLabel: 'Residential Address', fieldKey: 'street', fieldLabel: 'Street Address' };
  }
  if (norm.includes('city') || norm.includes('town')) {
    return { section: 'address', sectionLabel: 'Residential Address', fieldKey: 'city', fieldLabel: 'City' };
  }
  if (norm.includes('state') || norm.includes('province') || norm.includes('region')) {
    return { section: 'address', sectionLabel: 'Residential Address', fieldKey: 'state', fieldLabel: 'State / Province' };
  }
  if (norm.includes('zip') || norm.includes('postal code') || norm.includes('pincode') || norm.includes('pin code')) {
    return { section: 'address', sectionLabel: 'Residential Address', fieldKey: 'zipCode', fieldLabel: 'ZIP / Postal Code' };
  }
  if (norm.includes('country')) {
    return { section: 'address', sectionLabel: 'Residential Address', fieldKey: 'country', fieldLabel: 'Country' };
  }

  // 7. Education Fields
  if (norm.includes('institution') || norm.includes('university') || norm.includes('college') || norm.includes('school')) {
    return { section: 'education', sectionLabel: 'Education Record', fieldKey: 'institution', fieldLabel: 'Educational Institution' };
  }
  if (norm.includes('degree') || norm.includes('qualification') || norm.includes('diploma') || norm.includes('program')) {
    return { section: 'education', sectionLabel: 'Education Record', fieldKey: 'degree', fieldLabel: 'Degree / Program' };
  }
  if (norm.includes('major') || norm.includes('course') || norm.includes('specialization') || norm.includes('branch')) {
    return { section: 'education', sectionLabel: 'Education Record', fieldKey: 'major', fieldLabel: 'Major / Field of Study' };
  }
  if (norm.includes('graduation year') || norm.includes('conferral date') || norm.includes('year of passing') || norm.includes('graduated')) {
    return { section: 'education', sectionLabel: 'Education Record', fieldKey: 'graduationYear', fieldLabel: 'Graduation Year / Date' };
  }
  if (norm.includes('gpa') || norm.includes('cgpa') || norm.includes('marks') || norm.includes('percentage') || norm.includes('grade')) {
    return { section: 'education', sectionLabel: 'Education Record', fieldKey: 'gpa', fieldLabel: 'GPA / Grade' };
  }
  if (norm.includes('honors') || norm.includes('distinction') || norm.includes('cum laude')) {
    return { section: 'education', sectionLabel: 'Education Record', fieldKey: 'honors', fieldLabel: 'Academic Honors' };
  }

  // 8. Employment Fields
  if (norm.includes('company') || norm.includes('employer') || norm.includes('organization')) {
    return { section: 'employment', sectionLabel: 'Employment History', fieldKey: 'company', fieldLabel: 'Company Name' };
  }
  if (norm.includes('job title') || norm.includes('position') || norm.includes('role')) {
    return { section: 'employment', sectionLabel: 'Employment History', fieldKey: 'title', fieldLabel: 'Job Title' };
  }
  if (norm.includes('start date') || norm.includes('joining date') || norm.includes('from date')) {
    return { section: 'employment', sectionLabel: 'Employment History', fieldKey: 'startDate', fieldLabel: 'Start Date' };
  }
  if (norm.includes('end date') || norm.includes('relieving date') || norm.includes('to date')) {
    return { section: 'employment', sectionLabel: 'Employment History', fieldKey: 'endDate', fieldLabel: 'End Date' };
  }

  // 9. Skills & Certifications
  if (norm.includes('skill') || norm.includes('competency') || norm.includes('technology') || norm.includes('stack')) {
    return { section: 'skills', sectionLabel: 'Skills & Competencies', fieldKey: 'skills', fieldLabel: 'Skill / Technology' };
  }
  if (norm.includes('certificate') || norm.includes('certification') || norm.includes('license') || norm.includes('accreditation')) {
    return { section: 'certifications', sectionLabel: 'Certifications', fieldKey: 'certifications', fieldLabel: 'Certification' };
  }

  // 10. Other Information (Languages, Bank Info)
  if (norm.includes('language')) {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'languagesKnown', fieldLabel: 'Languages Known' };
  }
  if (norm.includes('bank account')) {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'bankAccountNumber', fieldLabel: 'Bank Account Number', isSensitive: true };
  }
  if (norm.includes('ifsc')) {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'ifscCode', fieldLabel: 'IFSC / Routing Code', isSensitive: true };
  }
  if (norm.includes('bank name')) {
    return { section: 'other', sectionLabel: 'Other Information', fieldKey: 'bankName', fieldLabel: 'Bank Name' };
  }

  return null;
}

/**
 * Maps Gemini analysis results into actionable Smart Profile Update candidate fields.
 * Performs conflict checking, deduplication analysis, and confidence rating.
 * 
 * @param {Object} analysisResult - Structured JSON returned by Gemini
 * @param {Object} currentProfile - User's current My Profile state
 * @param {Object} sourceDoc - The source document metadata (id, name, etc.)
 * @returns {Array<Object>} List of candidate mapping objects
 */
export function generateProfileMappingCandidates(analysisResult, currentProfile = {}, sourceDoc = {}) {
  if (!analysisResult) return [];

  const candidates = [];
  const seenKeys = new Set();

  const missingOrUnclearFields = new Set(
    (analysisResult.unclearOrMissingInformation || []).map(item => (item.field || '').toLowerCase())
  );

  // Helper to add a candidate
  const addCandidate = ({
    target,
    extractedValue,
    confidence = 'high',
    sourceLabel = '',
    customIsCompound = false,
    compoundData = null
  }) => {
    if (!target) return;
    const valueStr = String(extractedValue || '').trim();
    if (!valueStr) return; // Do not map blank or empty values

    const candidateId = `${target.section}_${target.fieldKey}_${sourceLabel || 'ext'}`;
    if (seenKeys.has(candidateId)) return;
    seenKeys.add(candidateId);

    // Check if this field was flagged as missing or unclear by Gemini
    const isFlaggedUnclear = missingOrUnclearFields.has(target.fieldKey.toLowerCase()) ||
                             missingOrUnclearFields.has(sourceLabel.toLowerCase());

    // Retrieve existing value from current profile
    let existingValue = '';
    let existingRecordId = null;

    if (target.section === 'personal') {
      existingValue = currentProfile?.personal?.[target.fieldKey] || '';
    } else if (target.section === 'family') {
      existingValue = currentProfile?.family?.[target.fieldKey] || '';
    } else if (target.section === 'contact') {
      existingValue = currentProfile?.contact?.[target.fieldKey] || '';
    } else if (target.section === 'address') {
      existingValue = currentProfile?.address?.[target.fieldKey] || '';
    } else if (target.section === 'identity') {
      existingValue = currentProfile?.identity?.[target.fieldKey] || '';
    } else if (target.section === 'emergencyContacts') {
      const list = Array.isArray(currentProfile?.emergencyContacts) ? currentProfile.emergencyContacts : [];
      existingValue = list[0]?.[target.fieldKey] || '';
    } else if (target.section === 'other') {
      if (target.fieldKey === 'languagesKnown') {
        const langs = currentProfile?.other?.languagesKnown || [];
        existingValue = Array.isArray(langs) ? langs.join(', ') : String(langs || '');
      } else {
        existingValue = currentProfile?.other?.[target.fieldKey] || '';
      }
    } else if (target.section === 'education') {
      // For education, check if a record with the same institution or degree exists
      const eduList = currentProfile?.education || [];
      const matchingEdu = eduList.find(e => 
        normalizeValue(e.institution) === normalizeValue(compoundData?.institution || valueStr) ||
        normalizeValue(e.degree) === normalizeValue(compoundData?.degree || valueStr)
      );
      if (matchingEdu) {
        existingRecordId = matchingEdu.id;
        existingValue = matchingEdu[target.fieldKey] || `${matchingEdu.degree} from ${matchingEdu.institution}`;
      }
    } else if (target.section === 'employment') {
      const empList = currentProfile?.employment || [];
      const matchingEmp = empList.find(e =>
        normalizeValue(e.company) === normalizeValue(compoundData?.company || valueStr)
      );
      if (matchingEmp) {
        existingRecordId = matchingEmp.id;
        existingValue = matchingEmp[target.fieldKey] || `${matchingEmp.title} at ${matchingEmp.company}`;
      }
    } else if (target.section === 'skills') {
      const skills = currentProfile?.skills || [];
      const exists = skills.some(s => normalizeValue(s) === normalizeValue(valueStr));
      if (exists) existingValue = valueStr;
    } else if (target.section === 'certifications') {
      const certs = currentProfile?.certifications || [];
      const exists = certs.some(c => normalizeValue(c).includes(normalizeValue(valueStr)));
      if (exists) existingValue = valueStr;
    }

    const normExisting = normalizeValue(existingValue);
    const normExtracted = normalizeValue(valueStr);
    const isIdentical = normExisting && normExisting === normExtracted;
    const hasConflict = normExisting && normExisting !== normExtracted;

    const isSensitive = Boolean(target.isSensitive || isSensitiveFieldKey(target.fieldKey));

    // Determine initial action
    let action;
    let isApproved;

    if (isFlaggedUnclear) {
      action = 'skip';
      isApproved = false;
    } else if (isIdentical) {
      action = 'skip'; // Already up to date
      isApproved = false;
    } else if (hasConflict) {
      action = 'review'; // Conflict requiring user decision
      isApproved = false; // Require user to select which one to keep
    } else if (!normExisting) {
      action = 'add';
      // Sensitive IDs require explicit user opt-in before saving
      isApproved = isSensitive ? false : (confidence !== 'low');
    } else {
      action = 'update';
      isApproved = isSensitive ? false : true;
    }

    candidates.push({
      id: candidateId,
      section: target.section,
      sectionLabel: target.sectionLabel,
      fieldKey: target.fieldKey,
      fieldLabel: target.fieldLabel,
      sourceLabel: sourceLabel || target.fieldLabel,
      extractedValue: valueStr,
      userEditedValue: valueStr,
      existingValue: existingValue || '',
      existingRecordId,
      hasConflict: Boolean(hasConflict),
      isIdentical: Boolean(isIdentical),
      isFlaggedUnclear: Boolean(isFlaggedUnclear),
      isSensitive,
      confidence: confidence || 'high',
      action, // 'add' | 'update' | 'review' | 'skip'
      userChoice: hasConflict ? 'keep_existing' : 'use_extracted', // 'use_extracted' | 'keep_existing' | 'skip'
      isApproved,
      isCompound: customIsCompound,
      compoundData,
      sourceDocId: sourceDoc.id || null,
      sourceDocName: sourceDoc.name || 'Document'
    });
  };

  // 1. Process Overview fields
  if (analysisResult.recipientName) {
    const target = identifyProfileTarget('Full Name', 'Personal', 'recipientName');
    addCandidate({
      target,
      extractedValue: analysisResult.recipientName,
      confidence: 'high',
      sourceLabel: 'Recipient / Candidate Name'
    });
  }

  // Extract documentNumber into Identity Details when document is Aadhaar / PAN / Passport / Birth Cert
  const docTypeText = `${analysisResult.documentType || ''} ${analysisResult.documentTitle || ''} ${sourceDoc?.name || ''}`.toLowerCase();
  if (analysisResult.documentNumber) {
    let idTarget = null;
    if (docTypeText.includes('aadhaar') || docTypeText.includes('aadhar')) {
      idTarget = identifyProfileTarget('Aadhaar Number', 'Identity', 'aadhaar_number');
    } else if (docTypeText.includes('pan')) {
      idTarget = identifyProfileTarget('PAN Number', 'Identity', 'pan_number');
    } else if (docTypeText.includes('passport')) {
      idTarget = identifyProfileTarget('Passport Number', 'Identity', 'passport_number');
    } else if (docTypeText.includes('birth')) {
      idTarget = identifyProfileTarget('Birth Registration Number', 'Identity', 'birth_registration_number');
    }
    if (idTarget) {
      addCandidate({
        target: idTarget,
        extractedValue: analysisResult.documentNumber,
        confidence: 'high',
        sourceLabel: idTarget.fieldLabel
      });
    }
  }

  if (docTypeText.includes('passport') && analysisResult.expirationDate) {
    addCandidate({
      target: identifyProfileTarget('Passport Expiry Date', 'Identity', 'passport_expiry'),
      extractedValue: analysisResult.expirationDate,
      confidence: 'high',
      sourceLabel: 'Passport Expiry Date'
    });
  }

  if (analysisResult.contactInfo?.email) {
    addCandidate({
      target: identifyProfileTarget('Primary Email', 'Contact', 'email'),
      extractedValue: analysisResult.contactInfo.email,
      confidence: 'high',
      sourceLabel: 'Email'
    });
  }
  if (analysisResult.contactInfo?.phone) {
    addCandidate({
      target: identifyProfileTarget('Phone Number', 'Contact', 'phone'),
      extractedValue: analysisResult.contactInfo.phone,
      confidence: 'high',
      sourceLabel: 'Phone'
    });
  }

  // 2. Process Qualifications & Details
  const qd = analysisResult.qualificationsAndDetails || {};
  const isEducationDoc = Boolean(qd.institution || qd.degree || (analysisResult.documentType || '').toLowerCase().includes('degree') || (analysisResult.documentType || '').toLowerCase().includes('marksheet') || (analysisResult.documentType || '').toLowerCase().includes('diploma'));
  const isEmploymentDoc = Boolean(qd.company || qd.jobTitle || (analysisResult.documentType || '').toLowerCase().includes('employment') || (analysisResult.documentType || '').toLowerCase().includes('experience'));

  if (isEducationDoc && (qd.institution || qd.degree)) {
    // Add compound Education record candidate
    const eduCompound = {
      institution: qd.institution || analysisResult.issuingAuthority || 'University',
      degree: qd.degree || 'Degree Program',
      major: qd.major || '',
      graduationYear: qd.graduationYear || analysisResult.issueDate || '',
      gpa: qd.gradeOrGpa || '',
      honors: qd.honors || ''
    };

    addCandidate({
      target: {
        section: 'education',
        sectionLabel: 'Education Record',
        fieldKey: 'record',
        fieldLabel: `${eduCompound.degree} at ${eduCompound.institution}`
      },
      extractedValue: `${eduCompound.degree} • ${eduCompound.institution}${eduCompound.major ? ` (${eduCompound.major})` : ''}`,
      confidence: 'high',
      sourceLabel: 'Conferred Education Record',
      customIsCompound: true,
      compoundData: eduCompound
    });
  }

  if (isEmploymentDoc && (qd.company || qd.jobTitle)) {
    const empCompound = {
      company: qd.company || analysisResult.issuingAuthority || 'Company',
      title: qd.jobTitle || 'Role',
      location: qd.location || '',
      startDate: qd.startDate || '',
      endDate: qd.endDate || 'Present',
      description: analysisResult.summary || ''
    };

    addCandidate({
      target: {
        section: 'employment',
        sectionLabel: 'Employment History',
        fieldKey: 'record',
        fieldLabel: `${empCompound.title} at ${empCompound.company}`
      },
      extractedValue: `${empCompound.title} at ${empCompound.company}`,
      confidence: 'high',
      sourceLabel: 'Employment Experience',
      customIsCompound: true,
      compoundData: empCompound
    });
  }

  // 3. Process Extracted Fields array
  const extractedList = Array.isArray(analysisResult.extractedFields) ? analysisResult.extractedFields : [];
  extractedList.forEach(field => {
    const target = identifyProfileTarget(field.label, field.category, field.key);
    if (target) {
      // Do not duplicate compound education/employment items if already handled
      if (isEducationDoc && target.section === 'education' && (target.fieldKey === 'institution' || target.fieldKey === 'degree')) {
        return;
      }
      if (isEmploymentDoc && target.section === 'employment' && (target.fieldKey === 'company' || target.fieldKey === 'title')) {
        return;
      }

      addCandidate({
        target,
        extractedValue: field.value,
        confidence: field.confidence || 'high',
        sourceLabel: field.label
      });
    }
  });

  // 4. If Document Type is Certification and not added yet (and not an academic degree / diploma / marksheet)
  const docTypeLower = (analysisResult.documentType || '').toLowerCase();
  const isDegreeDoc = docTypeLower.includes('degree') || docTypeLower.includes('diploma') || docTypeLower.includes('marksheet');
  if (!isDegreeDoc && (docTypeLower.includes('certificate') || docTypeLower.includes('certification') || docTypeLower.includes('license'))) {
    const certName = analysisResult.documentTitle || analysisResult.qualificationsAndDetails?.degree || analysisResult.documentType;
    const authority = analysisResult.issuingAuthority || '';
    const date = analysisResult.issueDate || '';
    const certFormatted = `${certName}${authority ? ` (${authority})` : ''}${date ? ` - ${date}` : ''}`;

    addCandidate({
      target: {
        section: 'certifications',
        sectionLabel: 'Certifications',
        fieldKey: 'certifications',
        fieldLabel: 'Professional Certificate'
      },
      extractedValue: certFormatted,
      confidence: 'high',
      sourceLabel: 'Verified Certification'
    });
  }

  return candidates;
}

/**
 * Applies approved Smart Profile updates into the user's master profile state.
 * Prevents duplicates, respects conflict decisions, and attaches source document links.
 * 
 * @param {Object} currentProfile - Existing profile state
 * @param {Array<Object>} candidates - List of candidate items with user selections
 * @param {Object} sourceDoc - Source document details
 * @returns {{ updatedProfile: Object, appliedCount: number, updatedFieldsSummary: Array<string> }}
 */
export function applyApprovedProfileUpdates(currentProfile = {}, candidates = [], sourceDoc = {}) {
  const profile = JSON.parse(JSON.stringify(currentProfile));
  let appliedCount = 0;
  const updatedFieldsSummary = [];

  // Initialize tracking for source document links if not already present
  if (!profile.sourceDocLinks) {
    profile.sourceDocLinks = {};
  }

  // Filter for candidates that the user explicitly approved
  const approvedItems = candidates.filter(c => {
    if (!c.isApproved) return false;
    if (c.hasConflict && c.userChoice !== 'use_extracted') return false;
    if (c.action === 'skip') return false;
    return true;
  });

  approvedItems.forEach(item => {
    const finalValue = (
      item.userEditedValue ||
      item.extractedValue ||
      (item.compoundData ? (item.compoundData.degree || item.compoundData.institution || item.compoundData.company || 'Record') : '')
    ).trim();
    if (!finalValue) return;

    const sourceLink = {
      docId: sourceDoc.id || item.sourceDocId || null,
      docName: sourceDoc.name || item.sourceDocName || 'Document',
      linkedAt: Date.now()
    };

    // 1. Personal Information
    if (item.section === 'personal') {
      if (!profile.personal) profile.personal = {};
      profile.personal[item.fieldKey] = finalValue;
      profile.sourceDocLinks[`personal_${item.fieldKey}`] = sourceLink;
      appliedCount++;
      updatedFieldsSummary.push(`Personal: ${item.fieldLabel}`);
    }

    // 1b. Family Information
    else if (item.section === 'family') {
      if (!profile.family) profile.family = {};
      profile.family[item.fieldKey] = finalValue;
      profile.sourceDocLinks[`family_${item.fieldKey}`] = sourceLink;
      appliedCount++;
      updatedFieldsSummary.push(`Family: ${item.fieldLabel}`);
    }

    // 1c. Identity Information (Encrypted / Masked)
    else if (item.section === 'identity') {
      if (!profile.identity) profile.identity = {};
      profile.identity[item.fieldKey] = finalValue;
      profile.sourceDocLinks[`identity_${item.fieldKey}`] = sourceLink;
      appliedCount++;
      updatedFieldsSummary.push(`Identity: ${item.fieldLabel}`);
    }

    // 1d. Emergency Contacts
    else if (item.section === 'emergencyContacts') {
      if (!Array.isArray(profile.emergencyContacts)) profile.emergencyContacts = [];
      if (profile.emergencyContacts.length === 0) {
        profile.emergencyContacts.push({
          id: `emg-${Date.now()}`,
          name: '',
          relationship: '',
          phone: '',
          email: '',
          address: ''
        });
      }
      profile.emergencyContacts[0][item.fieldKey] = finalValue;
      profile.sourceDocLinks[`emergency_${item.fieldKey}`] = sourceLink;
      appliedCount++;
      updatedFieldsSummary.push(`Emergency Contact: ${item.fieldLabel}`);
    }

    // 1e. Other Information (Languages, Bank Info)
    else if (item.section === 'other') {
      if (!profile.other) profile.other = {};
      if (item.fieldKey === 'languagesKnown') {
        const existingLangs = Array.isArray(profile.other.languagesKnown) ? profile.other.languagesKnown : [];
        const incoming = finalValue.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
        profile.other.languagesKnown = Array.from(new Set([...existingLangs, ...incoming]));
      } else {
        profile.other[item.fieldKey] = finalValue;
      }
      profile.sourceDocLinks[`other_${item.fieldKey}`] = sourceLink;
      appliedCount++;
      updatedFieldsSummary.push(`Other: ${item.fieldLabel}`);
    }

    // 2. Contact Information
    else if (item.section === 'contact') {
      if (!profile.contact) profile.contact = {};
      profile.contact[item.fieldKey] = finalValue;
      profile.sourceDocLinks[`contact_${item.fieldKey}`] = sourceLink;
      appliedCount++;
      updatedFieldsSummary.push(`Contact: ${item.fieldLabel}`);
    }

    // 3. Address Information
    else if (item.section === 'address') {
      if (!profile.address) profile.address = {};
      profile.address[item.fieldKey] = finalValue;
      profile.sourceDocLinks[`address_${item.fieldKey}`] = sourceLink;
      appliedCount++;
      updatedFieldsSummary.push(`Address: ${item.fieldLabel}`);
    }

    // 4. Education (Compound Record)
    else if (item.section === 'education') {
      if (!Array.isArray(profile.education)) profile.education = [];
      const eduData = item.compoundData || {
        institution: finalValue,
        degree: 'Degree Program',
        major: '',
        graduationYear: '',
        gpa: '',
        honors: ''
      };

      // Check if duplicate already exists by institution + degree
      const existingIdx = profile.education.findIndex(e =>
        normalizeValue(e.institution) === normalizeValue(eduData.institution) &&
        normalizeValue(e.degree) === normalizeValue(eduData.degree)
      );

      if (existingIdx >= 0) {
        // Update existing record with new details and attach source document link
        profile.education[existingIdx] = {
          ...profile.education[existingIdx],
          major: eduData.major || profile.education[existingIdx].major,
          graduationYear: eduData.graduationYear || profile.education[existingIdx].graduationYear,
          gpa: eduData.gpa || profile.education[existingIdx].gpa,
          honors: eduData.honors || profile.education[existingIdx].honors,
          sourceDocId: sourceLink.docId,
          sourceDocName: sourceLink.docName
        };
        appliedCount++;
        updatedFieldsSummary.push(`Updated Education: ${eduData.degree} at ${eduData.institution}`);
      } else {
        // Add new education record
        const newEdu = {
          id: `edu-ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          institution: eduData.institution,
          degree: eduData.degree,
          major: eduData.major || '',
          graduationYear: eduData.graduationYear || '',
          gpa: eduData.gpa || '',
          honors: eduData.honors || '',
          sourceDocId: sourceLink.docId,
          sourceDocName: sourceLink.docName,
          documents: {
            degreeCertificate: sourceDoc.id ? {
              docId: sourceDoc.id,
              name: sourceDoc.name,
              fileType: sourceDoc.fileType || 'pdf',
              uploadDate: 'Verified via Gemini AI',
              status: 'verified'
            } : null,
            marksheet: null,
            additional: []
          }
        };
        profile.education.unshift(newEdu);
        appliedCount++;
        updatedFieldsSummary.push(`Added Education: ${newEdu.degree} from ${newEdu.institution}`);
      }
    }

    // 5. Employment (Compound Record)
    else if (item.section === 'employment') {
      if (!Array.isArray(profile.employment)) profile.employment = [];
      const empData = item.compoundData || {
        company: finalValue,
        title: 'Role',
        location: '',
        startDate: '',
        endDate: 'Present',
        description: ''
      };

      const existingIdx = profile.employment.findIndex(e =>
        normalizeValue(e.company) === normalizeValue(empData.company) &&
        normalizeValue(e.title) === normalizeValue(empData.title)
      );

      if (existingIdx >= 0) {
        profile.employment[existingIdx] = {
          ...profile.employment[existingIdx],
          sourceDocId: sourceLink.docId,
          sourceDocName: sourceLink.docName
        };
        appliedCount++;
        updatedFieldsSummary.push(`Updated Employment: ${empData.title} at ${empData.company}`);
      } else {
        const newEmp = {
          id: `emp-ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          company: empData.company,
          title: empData.title,
          location: empData.location || '',
          startDate: empData.startDate || '',
          endDate: empData.endDate || 'Present',
          current: !empData.endDate || empData.endDate === 'Present',
          description: empData.description || '',
          sourceDocId: sourceLink.docId,
          sourceDocName: sourceLink.docName
        };
        profile.employment.unshift(newEmp);
        appliedCount++;
        updatedFieldsSummary.push(`Added Employment: ${newEmp.title} at ${newEmp.company}`);
      }
    }

    // 6. Skills List
    else if (item.section === 'skills') {
      if (!Array.isArray(profile.skills)) profile.skills = [];
      // Support comma-separated skills
      const skillItems = finalValue.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
      skillItems.forEach(skill => {
        const exists = profile.skills.some(s => normalizeValue(s) === normalizeValue(skill));
        if (!exists) {
          profile.skills.push(skill);
          profile.sourceDocLinks[`skill_${normalizeValue(skill)}`] = sourceLink;
          appliedCount++;
          updatedFieldsSummary.push(`Added Skill: ${skill}`);
        }
      });
    }

    // 7. Certifications List
    else if (item.section === 'certifications') {
      if (!Array.isArray(profile.certifications)) profile.certifications = [];
      const exists = profile.certifications.some(c => normalizeValue(c) === normalizeValue(finalValue));
      if (!exists) {
        profile.certifications.push(finalValue);
        profile.sourceDocLinks[`cert_${normalizeValue(finalValue)}`] = sourceLink;
        appliedCount++;
        updatedFieldsSummary.push(`Added Certification: ${finalValue}`);
      }
    }
  });

  return {
    updatedProfile: profile,
    appliedCount,
    updatedFieldsSummary
  };
}
