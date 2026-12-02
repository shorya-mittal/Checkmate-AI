import { matchBlankFormFields } from './formFillerMapper.js';
import {
  computeDetailedAnalysisSummary,
  filterAndSearchFields,
  groupFieldsIntoSections,
  getFieldReviewStatus
} from './formReviewOrganizer.js';

const NATIONALITY_TO_COUNTRY_SYNONYMS = {
  indian: 'india',
  american: 'united states',
  usa: 'united states',
  british: 'united kingdom',
  uk: 'united kingdom',
  canadian: 'canada',
  australian: 'australia',
  german: 'germany',
  french: 'france',
  singaporean: 'singapore'
};

function alignValueToDomOptions(rawValue, domOptions = [], fieldType = 'text') {
  if (!Array.isArray(domOptions) || domOptions.length === 0) {
    return rawValue;
  }

  const normalizedVal = String(rawValue || '').trim().toLowerCase();
  if (!normalizedVal) return rawValue;

  // Handle multi-checkbox arrays/CSV
  if (fieldType === 'checkbox' && normalizedVal.includes(',')) {
    const parts = String(rawValue)
      .split(',')
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    const matchedLabels = [];
    for (const part of parts) {
      const hit = domOptions.find(
        (opt) =>
          opt.label.toLowerCase() === part ||
          opt.value.toLowerCase() === part ||
          opt.label.toLowerCase().includes(part) ||
          part.includes(opt.label.toLowerCase())
      );
      if (hit && !matchedLabels.includes(hit.label)) {
        matchedLabels.push(hit.label);
      }
    }
    return matchedLabels.length > 0 ? matchedLabels.join(', ') : rawValue;
  }

  // Exact label or value match
  const exact = domOptions.find(
    (opt) => opt.label.toLowerCase() === normalizedVal || opt.value.toLowerCase() === normalizedVal
  );
  if (exact) return exact.label;

  // Normalized synonym alignment (e.g. "Indian" <-> "India", "Male" <-> "M", "Yes" <-> "true")
  const mappedCountry = NATIONALITY_TO_COUNTRY_SYNONYMS[normalizedVal];
  if (mappedCountry) {
    const synonymHit = domOptions.find(
      (opt) => opt.label.toLowerCase().includes(mappedCountry) || mappedCountry.includes(opt.label.toLowerCase())
    );
    if (synonymHit) return synonymHit.label;
  }

  if (normalizedVal === 'male' || normalizedVal === 'female' || normalizedVal === 'non-binary' || normalizedVal === 'other') {
    const genderHit = domOptions.find(
      (opt) => opt.label.toLowerCase() === normalizedVal || opt.value.toLowerCase() === normalizedVal[0]
    );
    if (genderHit) return genderHit.label;
  }

  // Partial contains match when unambiguous
  const partialHits = domOptions.filter(
    (opt) => opt.label.toLowerCase().includes(normalizedVal) || normalizedVal.includes(opt.label.toLowerCase())
  );
  if (partialHits.length === 1) {
    return partialHits[0].label;
  }

  return rawValue;
}

function inferOnlineFieldSemantics(field) {
  const combined = `${field.label || ''} ${field.questionText || ''} ${field.name || ''}`.toLowerCase();
  const hint = `${field.sectionHint || ''}`.toLowerCase();

  if (/\bfather\b/.test(combined) && /name/.test(combined)) return { semanticKey: 'fatherName', section: 'Family Information' };
  if (/\bmother\b/.test(combined) && /name/.test(combined)) return { semanticKey: 'motherName', section: 'Family Information' };
  if (/guardian/.test(combined) && /phone|mobile/.test(combined)) return { semanticKey: 'guardianPhone', section: 'Family Information' };
  if (/first\s*name|given\s*name/.test(combined)) return { semanticKey: 'firstName', section: 'Personal Information' };
  if (/middle\s*name/.test(combined)) return { semanticKey: 'middleName', section: 'Personal Information' };
  if (/last\s*name|surname|family\s*name/.test(combined)) return { semanticKey: 'lastName', section: 'Personal Information' };
  if (/\b(full\s*name|applicant\s*name|your\s*name|candidate\s*name|name)\b/.test(combined) && !/college|university|school|company|org|father|mother|guardian|bank|portal|file|upload/.test(combined)) {
    return { semanticKey: 'fullName', section: 'Personal Information' };
  }
  if (/date\s*of\s*birth|\bdob\b|birth\s*date/.test(combined)) return { semanticKey: 'dob', section: 'Personal Information' };
  if (/place\s*of\s*birth|birthplace/.test(combined)) return { semanticKey: 'placeOfBirth', section: 'Personal Information' };
  if (/\bgender\b|\bsex\b/.test(combined)) return { semanticKey: 'gender', section: 'Personal Information' };
  if (/marital/.test(combined)) return { semanticKey: 'maritalStatus', section: 'Personal Information' };
  if (/nationality/.test(combined)) return { semanticKey: 'nationality', section: 'Personal Information' };
  if (/citizenship/.test(combined)) return { semanticKey: 'nationality', section: 'Personal Information' };

  if (/alternate\s*email|secondary\s*email/.test(combined)) return { semanticKey: 'secondaryEmail', section: 'Contact Information' };
  if (/email/.test(combined)) return { semanticKey: 'email', section: 'Contact Information' };
  if (/alternate\s*phone|secondary\s*phone/.test(combined)) return { semanticKey: 'alternatePhone', section: 'Contact Information' };
  if (/phone|mobile|contact\s*number/.test(combined)) return { semanticKey: 'phone', section: 'Contact Information' };
  if (/linkedin/.test(combined)) return { semanticKey: 'linkedin', section: 'Contact Information' };
  if (/portfolio|website|github/.test(combined)) return { semanticKey: 'portfolio', section: 'Contact Information' };

  if (/permanent.*address/.test(combined)) return { semanticKey: 'permanentAddress', section: 'Contact Information' };
  if (/street\s*address|current.*address|residential\s*address|\baddress\b/.test(combined)) {
    return { semanticKey: 'currentAddress', section: 'Contact Information' };
  }
  if (/\bcity\b|\btown\b/.test(combined) && !/relocat/.test(combined)) return { semanticKey: 'city', section: 'Contact Information' };
  if (/district/.test(combined)) return { semanticKey: 'district', section: 'Contact Information' };
  if (/\bstate\b|province/.test(combined)) return { semanticKey: 'state', section: 'Contact Information' };
  if (/zip|postal|pin\s*code/.test(combined)) return { semanticKey: 'zipCode', section: 'Contact Information' };
  if (/country/.test(combined)) return { semanticKey: 'country', section: 'Contact Information' };

  if (/passport.*expir/.test(combined)) return { semanticKey: 'passportExpiryDate', section: 'Identity Information' };
  if (/passport.*number|international\s*passport/.test(combined)) return { semanticKey: 'passportNumber', section: 'Identity Information' };
  if (/hold.*passport|valid\s*passport/.test(combined)) return { semanticKey: 'hasPassport', section: 'Identity Information' };
  if (/aadhaar|aadhar/.test(combined)) return { semanticKey: 'aadhaarNumber', section: 'Identity Information' };
  if (/\bpan\b|permanent\s*account/.test(combined)) return { semanticKey: 'panNumber', section: 'Identity Information' };

  if (/highest\s*qualification|qualification/.test(combined)) return { semanticKey: 'highestQualification', section: 'Education' };
  if (/university|college|institution/.test(combined)) return { semanticKey: 'collegeName', section: 'Education' };
  if (/degree\s*program|\bdegree\b/.test(combined)) return { semanticKey: 'degreeName', section: 'Education' };
  if (/major|branch|field\s*of\s*study/.test(combined)) return { semanticKey: 'branch', section: 'Education' };
  if (/cgpa|gpa|grade/.test(combined)) return { semanticKey: 'cgpa', section: 'Education' };
  if (/graduation\s*year|grad\s*year|passing\s*year/.test(combined)) return { semanticKey: 'graduationYear', section: 'Education' };

  if (/skill|competenc/.test(combined)) return { semanticKey: 'techSkillsMulti', section: 'Personal Information' };
  if (/language/.test(combined)) return { semanticKey: 'languagesKnown', section: 'Personal Information' };
  if (/employment\s*status|occupation/.test(combined)) return { semanticKey: 'employmentStatus', section: 'Professional Information' };
  if (/headline|objective/.test(combined)) return { semanticKey: 'headline', section: 'Professional Information' };
  if (/statement|bio|summary|motivation/.test(combined)) return { semanticKey: 'statementNote', section: 'Professional Information' };
  if (/relocat/.test(combined) && field.type !== 'text') return { semanticKey: 'willingToRelocate', section: 'Professional Information' };

  if (/declaration|certify|agree|truthful/.test(combined) || field.type === 'declaration') {
    return { semanticKey: 'declarationAgreed', section: 'Attachments & Declaration' };
  }

  return {
    semanticKey: field.fieldKey || field.name || undefined,
    section: hint.includes('education')
      ? 'Education'
      : hint.includes('contact') || hint.includes('address')
        ? 'Contact Information'
        : hint.includes('identity')
          ? 'Identity Information'
          : hint.includes('document') || hint.includes('declaration')
            ? 'Attachments & Declaration'
            : hint.includes('personal')
              ? 'Personal Information'
              : 'Other Information'
  };
}

/**
 * Converts inspected DOM fields into Part 1 `matchBlankFormFields` descriptors,
 * executes ApplyIQ's shared semantic matching engine strictly against the active
 * profile and its own documents, and preserves DOM automation selectors/constraints.
 */
export function mapOnlineInspectionToReviewFields(
  inspection,
  profile,
  documents = [],
  existingFieldMap = null,
  geminiSuggestions = {}
) {
  const rawFields = Array.isArray(inspection?.fields) ? inspection.fields : [];
  if (rawFields.length === 0) {
    return { fields: [], groupedSections: [], summary: null };
  }

  const scopedProfileId = profile?.id || null;
  const scopedDocuments = (Array.isArray(documents) ? documents : []).filter(
    (doc) => !doc?.profileId || !scopedProfileId || doc.profileId === scopedProfileId
  );

  const normalizedInputs = rawFields.map((f) => {
    const inferred = inferOnlineFieldSemantics(f);
    return {
      id: f.id,
      fieldKey: f.fieldKey,
      name: f.name,
      label: f.label,
      questionText: f.questionText || f.label,
      section: inferred.section,
      sectionHint: f.sectionHint || '',
      semanticKey: inferred.semanticKey,
      type: f.type,
      required: Boolean(f.required),
      options: Array.isArray(f.options)
        ? f.options.map((opt) => (typeof opt === 'string' ? opt : opt.label || opt.value))
        : [],
      placeholder: f.placeholder || '',
      helpText: f.hintText || ''
    };
  });

  const matchResult = matchBlankFormFields(normalizedInputs, profile || {}, scopedDocuments);
  const matched = Array.isArray(matchResult) ? matchResult : (matchResult?.fields || []);

  const mergedFields = matched.map((matchedField, idx) => {
    const domMeta = rawFields[idx] || {};
    const prev = existingFieldMap instanceof Map ? existingFieldMap.get(domMeta.fieldKey) : null;
    const domOptions = Array.isArray(domMeta.options) ? domMeta.options : [];
    const isDeclarationOrSig = domMeta.type === 'declaration' || domMeta.type === 'signature';

    // Apply semantic fallback for country/nationality or Gemini suggestion when matchBlankFormFields left it empty
    let candidateMatchedVal = isDeclarationOrSig ? '' : (matchedField.value || '');
    let candidateSource = isDeclarationOrSig ? 'Missing' : (matchedField.source || 'Missing');
    let candidateConfidence = isDeclarationOrSig ? 0 : Number(matchedField.confidence || 0);
    if (candidateConfidence > 0 && candidateConfidence <= 1) {
      candidateConfidence = Math.round(candidateConfidence * 100);
    }

    if (!candidateMatchedVal && !isDeclarationOrSig && domMeta.type !== 'file') {
      const lowerLabel = `${domMeta.label} ${domMeta.name}`.toLowerCase();
      if (/citizen|nationality|country/.test(lowerLabel) && (profile?.address?.country || profile?.personal?.nationality)) {
        const rawPref = profile?.personal?.nationality || profile?.address?.country || '';
        const aligned = alignValueToDomOptions(rawPref, domOptions, domMeta.type);
        if (aligned) {
          candidateMatchedVal = aligned;
          candidateSource = 'Profile';
          candidateConfidence = 88;
        }
      }
    }

    if (!candidateMatchedVal && !isDeclarationOrSig && geminiSuggestions && geminiSuggestions[domMeta.fieldKey]?.value) {
      const gem = geminiSuggestions[domMeta.fieldKey];
      candidateMatchedVal = alignValueToDomOptions(gem.value, domOptions, domMeta.type);
      candidateSource = 'Gemini Semantic Inference';
      const rawGemConf = Number(gem.confidence || 75);
      candidateConfidence = rawGemConf <= 1 ? Math.round(rawGemConf * 100) : Math.round(rawGemConf);
    } else if (candidateMatchedVal && domOptions.length > 0) {
      candidateMatchedVal = alignValueToDomOptions(candidateMatchedVal, domOptions, domMeta.type);
    }

    const currentDomValue = domMeta.value || '';
    const hasPrevUserEdit =
      prev &&
      prev.userEdited &&
      prev.value !== undefined &&
      prev.value !== null &&
      String(prev.value).trim() !== '';

    const resolvedValue = hasPrevUserEdit
      ? prev.value
      : (candidateMatchedVal || currentDomValue || '');

    const computedStatus = prev?.skipped
      ? 'skipped'
      : hasPrevUserEdit
        ? 'filled_by_user'
        : resolvedValue
          ? 'matched'
          : domMeta.required
            ? 'missing_required'
            : 'missing_optional';

    return {
      ...matchedField,
      fieldKey: domMeta.fieldKey,
      domName: domMeta.name,
      selector: domMeta.selector,
      tagName: domMeta.tagName,
      inputType: domMeta.inputType,
      type: domMeta.type || matchedField.type,
      questionText: domMeta.questionText || matchedField.questionText || matchedField.label,
      options: domOptions.map((o) => (typeof o === 'string' ? o : o.label || o.value)),
      domOptions,
      accept: domMeta.accept || '',
      multiple: Boolean(domMeta.multiple),
      maxSizeBytes: domMeta.maxSizeBytes || null,
      hintText: domMeta.hintText || '',
      validationError: domMeta.validationError || '',
      sourcePageUrl: domMeta.sourcePageUrl || inspection.url || '',
      pageTitle: domMeta.pageTitle || inspection.formTitle || '',
      source: hasPrevUserEdit ? 'User Entered' : candidateSource,
      confidence: hasPrevUserEdit ? 100 : candidateConfidence,
      status: computedStatus,
      value: resolvedValue,
      skipped: Boolean(prev?.skipped),
      userEdited: Boolean(hasPrevUserEdit),
      matchedValue: candidateMatchedVal || ''
    };
  });

  const groupedSections = groupFieldsIntoSections(mergedFields);
  const summary = computeDetailedAnalysisSummary(mergedFields);

  return {
    fields: mergedFields,
    groupedSections,
    summary
  };
}

export function buildOnlineReviewState(fields, filterOptions = {}) {
  const filtered = filterAndSearchFields(fields, filterOptions);
  const groupedSections = groupFieldsIntoSections(filtered);

  const counts = {
    total: fields.length,
    matched: 0,
    needsReview: 0,
    missingRequired: 0,
    missingOptional: 0,
    skipped: 0,
    validationErrors: 0
  };

  for (const field of fields) {
    if (field.validationError) counts.validationErrors += 1;
    const status = getFieldReviewStatus(field);
    if (status === 'matched' || status === 'user_confirmed') counts.matched += 1;
    else if (status === 'needs_review') counts.needsReview += 1;
    else if (status === 'missing_required') counts.missingRequired += 1;
    else if (status === 'missing_optional') counts.missingOptional += 1;
    else if (status === 'skipped') counts.skipped += 1;
  }

  return { filtered, groupedSections, counts };
}
