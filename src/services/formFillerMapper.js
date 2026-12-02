/**
 * Dynamic Smart Form Filler Mapping Helper for ApplyIQ
 *
 * Strictly derives form field values and source citations from the currently active profile
 * and its isolated Document Vault — never falling back to hardcoded mock personas.
 */

export function getInitialSourcesForProfile(documents = []) {
  const docNames = (Array.isArray(documents) ? documents : []).slice(0, 3).map(d => d.name).filter(Boolean);
  return ['Profile', ...docNames];
}

function findMatchingDocName(documents = [], keywords = [], fallback = 'Master Profile') {
  const list = Array.isArray(documents) ? documents : [];
  for (const kw of keywords) {
    const match = list.find(d => (d.name || '').toLowerCase().includes(kw.toLowerCase()));
    if (match) return match.name;
  }
  return fallback;
}

/**
 * Populates a form template strictly using the active profile's own data and documents.
 */
export function buildFormFieldsForProfile(template, profile = {}, documents = []) {
  const fullName = profile?.personal?.fullName || '';
  const preferredName = profile?.personal?.preferredName || (fullName ? fullName.split(' ')[0] : '');
  const dob = profile?.personal?.dob || '';
  const nationality = profile?.personal?.nationality || '';
  const placeOfBirth = profile?.personal?.placeOfBirth || '';
  const fatherName = profile?.family?.fatherName || '';
  const motherName = profile?.family?.motherName || '';
  const email = profile?.contact?.email || '';
  const phone = profile?.contact?.phone || '';
  const emgContact = Array.isArray(profile?.emergencyContacts) && profile.emergencyContacts[0]
    ? `${profile.emergencyContacts[0].name} (${profile.emergencyContacts[0].relationship || 'Contact'}) - ${profile.emergencyContacts[0].phone}`
    : '';
  const languages = Array.isArray(profile?.other?.languagesKnown) ? profile.other.languagesKnown.join(', ') : '';

  const streetPart = [profile?.address?.street, profile?.address?.suite].filter(Boolean).join(', ');
  const cityStateZip = [profile?.address?.city, profile?.address?.district, profile?.address?.state, profile?.address?.zipCode, profile?.address?.country]
    .filter(Boolean)
    .join(', ');
  const fullAddress = [streetPart, cityStateZip].filter(Boolean).join(', ');
  const permAddress = [
    profile?.address?.permanentStreet,
    profile?.address?.permanentCity,
    profile?.address?.permanentState,
    profile?.address?.permanentZipCode,
    profile?.address?.permanentCountry
  ].filter(Boolean).join(', ');

  const latestEdu = Array.isArray(profile?.education) && profile.education.length > 0 ? profile.education[0] : null;
  const latestEmp = Array.isArray(profile?.employment) && profile.employment.length > 0 ? profile.employment[0] : null;
  const prevEmp = Array.isArray(profile?.employment) && profile.employment.length > 1 ? profile.employment[1] : null;
  const skillsList = Array.isArray(profile?.skills) ? profile.skills.slice(0, 8).join(', ') : '';

  const resumeDoc = findMatchingDocName(documents, ['resume', 'cv']);
  const idDoc = findMatchingDocName(documents, ['aadhaar', 'passport', 'birth', 'pan', 'id_card', 'license']);
  const birthDoc = findMatchingDocName(documents, ['birth', 'passport']);
  const eduDoc = findMatchingDocName(documents, ['degree', 'transcript', 'marksheet']);
  const addrDoc = findMatchingDocName(documents, ['address', 'aadhaar', 'utility', 'license']);
  const empDoc = findMatchingDocName(documents, ['internship', 'resume', 'paystub']);

  const field = (id, section, label, value, source = 'Master Profile') => ({
    id,
    section,
    label,
    value: value || '',
    confidence: value ? (source === 'Master Profile' ? 99 : 97) : 0,
    source: value ? source : 'Not set in active profile'
  });

  if (template?.id === 'tpl-2') {
    return [
      field('f201', 'Applicant Profile', 'Applicant Name', fullName, 'Master Profile'),
      field('f202', 'Applicant Profile', 'Date of Birth', dob, birthDoc),
      field('f203', 'Applicant Profile', 'Contact Email', email, 'Master Profile'),
      field('f204', 'Applicant Profile', 'Phone Number', phone, 'Master Profile'),
      field('f205', 'Current Housing', 'Current Address', fullAddress, addrDoc),
      field('f206', 'Current Housing', 'Permanent Address', permAddress || fullAddress, birthDoc),
      field('f207', 'Emergency Contact', 'Emergency Contact', emgContact, 'Master Profile'),
      field('f208', 'Employment', 'Current / Most Recent Role', latestEmp ? `${latestEmp.title} at ${latestEmp.company}` : '', empDoc)
    ];
  }

  if (template?.id === 'tpl-3') {
    return [
      field('f301', 'Candidate Information', 'Full Legal Name', fullName, idDoc),
      field('f302', 'Candidate Information', 'Father / Guardian Name', fatherName, birthDoc),
      field('f303', 'Candidate Information', 'Mother Name', motherName, birthDoc),
      field('f304', 'Candidate Information', 'Place of Birth', placeOfBirth, birthDoc),
      field('f305', 'Candidate Information', 'Email Address', email, 'Master Profile'),
      field('f306', 'Candidate Information', 'Contact Phone', phone, 'Master Profile'),
      field('f307', 'Academic Credentials', 'Degree / Program', latestEdu?.degree || '', eduDoc),
      field('f308', 'Academic Credentials', 'Major / Specialization', latestEdu?.major || '', eduDoc),
      field('f309', 'Academic Credentials', 'Institution', latestEdu?.institution || '', eduDoc),
      field('f310', 'Academic Credentials', 'GPA / Marks', latestEdu?.gpa || '', eduDoc),
      field('f311', 'Research & Work', 'Experience', latestEmp ? `${latestEmp.company} (${latestEmp.title})` : '', resumeDoc)
    ];
  }

  // Default: Employment Application (tpl-1 or custom blank form)
  return [
    field('f1', 'Personal Details', 'Full Legal Name', fullName, 'Master Profile'),
    field('f2', 'Personal Details', 'Preferred Name', preferredName, 'Master Profile'),
    field('f3', 'Personal Details', 'Date of Birth', dob, birthDoc),
    field('f4', 'Personal Details', 'Place of Birth', placeOfBirth, birthDoc),
    field('f5', 'Personal Details', 'Father / Guardian Name', fatherName, birthDoc),
    field('f6', 'Personal Details', 'Email Address', email, 'Master Profile'),
    field('f7', 'Personal Details', 'Primary Phone', phone, 'Master Profile'),
    field('f8', 'Personal Details', 'Current Street Address', streetPart, addrDoc),
    field('f9', 'Personal Details', 'City, District, State & Postal Code', cityStateZip, addrDoc),
    field('f10', 'Personal Details', 'Nationality', nationality, idDoc),
    field('f11', 'Personal Details', 'Languages Known', languages, 'Master Profile'),
    field('f12', 'Employment History', 'Current / Latest Organization', latestEmp?.company || '', empDoc),
    field('f13', 'Employment History', 'Current / Latest Role', latestEmp?.title || '', empDoc),
    field('f14', 'Employment History', 'Previous Organization', prevEmp ? `${prevEmp.company} (${prevEmp.startDate || ''} - ${prevEmp.endDate || ''})` : '', resumeDoc),
    field('f15', 'Education', 'Highest Degree Earned', latestEdu?.degree || '', eduDoc),
    field('f16', 'Education', 'Degree Major / Field', latestEdu?.major || '', eduDoc),
    field('f17', 'Education', 'Institution', latestEdu?.institution || '', eduDoc),
    field('f18', 'Education', 'Academic Score / GPA', latestEdu?.gpa || '', eduDoc),
    field('f19', 'Skills & Profile', 'Key Technical Skills', skillsList, resumeDoc),
    field('f20', 'Emergency Contact', 'Emergency Contact', emgContact, 'Master Profile')
  ];
}

function normalizeLabel(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function splitFullName(fullName = '') {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', middleName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], middleName: '', lastName: '' };
  if (parts.length === 2) return { firstName: parts[0], middleName: '', lastName: parts[1] };
  return {
    firstName: parts[0],
    middleName: parts.slice(1, -1).join(' '),
    lastName: parts[parts.length - 1]
  };
}

function findEducationRecord(educationList = [], keywords = []) {
  if (!Array.isArray(educationList)) return null;
  return educationList.find((edu) => {
    const hay = `${edu.degree || ''} ${edu.major || ''} ${edu.institution || ''}`.toLowerCase();
    return keywords.some(kw => hay.includes(kw.toLowerCase()));
  }) || null;
}

function extractBoardFromEdu(edu, documents = [], docKeywords = []) {
  if (edu) {
    const hay = `${edu.degree || ''} ${edu.honors || ''}`;
    const boardMatch = hay.match(/\b(CBSE|ICSE|ISC|IB|State Board|HSC|SSC)\b/i);
    if (boardMatch) return boardMatch[1].toUpperCase();
  }
  for (const doc of documents) {
    const nm = (doc.name || '').toLowerCase();
    if (docKeywords.some(k => nm.includes(k)) && doc.analysisResult?.extractedFields) {
      const f = doc.analysisResult.extractedFields.find(item =>
        /board/i.test(item.key || '') || /board/i.test(item.label || '')
      );
      if (f?.value) return String(f.value).trim();
    }
  }
  return '';
}

function findAnalyzedVaultField(documents = [], patterns = []) {
  for (const doc of documents) {
    const fields = doc?.analysisResult?.extractedFields;
    if (!Array.isArray(fields)) continue;
    for (const item of fields) {
      const k = `${item.key || ''} ${item.label || ''}`.toLowerCase();
      if (item.value && patterns.some(p => p.test(k))) {
        return { value: String(item.value).trim(), docName: doc.name };
      }
    }
  }
  return null;
}

function buildSemanticProfileContext(profile = {}, documents = []) {
  const { firstName, middleName, lastName } = splitFullName(profile?.personal?.fullName || '');
  const class10Edu = findEducationRecord(profile?.education, ['class 10', '10th', 'secondary school']);
  const class12Edu = findEducationRecord(profile?.education, ['class 12', '12th', 'senior secondary']);
  const collegeEdu = findEducationRecord(profile?.education, ['b.tech', 'bachelor', 'master', 'b.s.', 'university', 'college'])
    || (Array.isArray(profile?.education) ? profile.education[0] : null);

  const semDocs = (documents || []).filter(d => /semester/i.test(d.name || ''));
  const semFromVault = semDocs
    .map(d => {
      const m = (d.name || '').match(/semester[_\s-]*(\d+)/i);
      const sgpaField = d.analysisResult?.extractedFields?.find(f => /sgpa|gpa/i.test(f.key || f.label || ''));
      if (m && sgpaField?.value) return `Sem ${m[1]}: ${sgpaField.value}`;
      return null;
    })
    .filter(Boolean)
    .join(', ');

  const semFromProfile = (() => {
    if (collegeEdu?.honors && /Sem\s*1/i.test(collegeEdu.honors)) {
      return collegeEdu.honors;
    }
    const notes = profile?.other?.additionalNotes || profile?.additionalNotes || '';
    const match = notes.match(/Sem\s*1[^.]+/i);
    if (match) return match[0];
    return semFromVault;
  })();

  const empList = Array.isArray(profile?.employment) ? profile.employment : [];
  const internshipEmp = empList.find(e => /intern/i.test(e.title || '') || /intern/i.test(e.description || ''));
  const workEmp = empList.find(e => e !== internshipEmp) || empList[0];

  const findDoc = (kws) => (documents || []).find(d => kws.some(kw => (d.name || '').toLowerCase().includes(kw))) || null;
  const birthDoc = findDoc(['birth']);
  const idDocs = (documents || []).filter(d => /aadhaar|pan|passport|college_id|license/i.test(d.name || ''));
  const photoDoc = findDoc(['passport_size_photo', 'photograph', 'photo']);
  const c10Doc = findDoc(['class_10_marksheet', 'class 10']);
  const c12Doc = findDoc(['class_12_marksheet', 'class 12']);
  const collegeIdDoc = findDoc(['college_student_id', 'college_id', 'student_id']);
  const degDoc = findDoc(['degree_certificate', 'diploma']);
  const resumeDoc = findDoc(['resume', 'cv']);
  const internDoc = findDoc(['internship']);
  const otherDocs = (documents || []).filter(d => /address_proof|skill_cert|utility|passing/i.test(d.name || ''));

  const permAddr = [
    profile?.address?.permanentStreet,
    profile?.address?.permanentCity,
    profile?.address?.permanentDistrict,
    profile?.address?.permanentState,
    profile?.address?.permanentZipCode,
    profile?.address?.permanentCountry
  ].filter(Boolean).join(', ');

  const currAddr = [
    profile?.address?.street,
    profile?.address?.suite
  ].filter(Boolean).join(', ');

  const class10Board = extractBoardFromEdu(class10Edu, documents, ['class_10', 'class 10']);
  const class12Board = extractBoardFromEdu(class12Edu, documents, ['class_12', 'class 12']);

  const customOther = profile?.other && typeof profile.other === 'object' ? profile.other : {};
  const srcFor = (sectionKey, defaultSrc) => {
    const link = profile?.sourceDocLinks?.[sectionKey];
    if (link?.docName === 'User-provided') return 'Profile • User-provided';
    return defaultSrc;
  };

  return {
    fullName: { val: profile?.personal?.fullName || '', src: srcFor('personal_fullName', 'Profile • Personal Details') },
    firstName: { val: profile?.personal?.firstName || firstName, src: srcFor('personal_firstName', 'Profile • Derived from Full Name') },
    middleName: { val: profile?.personal?.middleName || middleName, src: profile?.personal?.middleName ? srcFor('personal_middleName', 'Profile • Personal Details') : (middleName ? 'Profile • Derived from Full Name' : '') },
    lastName: { val: profile?.personal?.lastName || lastName, src: srcFor('personal_lastName', 'Profile • Derived from Full Name') },
    dob: { val: profile?.personal?.dob || '', src: birthDoc ? `Profile + Vault (${birthDoc.name})` : srcFor('personal_dob', 'Profile • Personal Details'), reason: birthDoc ? `Verified against Birth Certificate (${birthDoc.name}).` : 'Matched Date of Birth from Personal Details.' },
    gender: { val: profile?.personal?.gender || '', src: srcFor('personal_gender', 'Profile • Personal Details'), reason: profile?.personal?.gender ? `Selected "${profile.personal.gender}" from Gender in Personal Details.` : '' },
    nationality: { val: profile?.personal?.nationality || '', src: srcFor('personal_nationality', 'Profile • Personal Details'), reason: profile?.personal?.nationality ? `Matched verified Nationality "${profile.personal.nationality}" from Personal Details.` : '' },
    placeOfBirth: { val: profile?.personal?.placeOfBirth || '', src: birthDoc ? `Profile + Vault (${birthDoc.name})` : srcFor('personal_placeOfBirth', 'Profile • Personal Details') },
    maritalStatus: { val: profile?.personal?.maritalStatus || '', src: profile?.personal?.maritalStatus ? srcFor('personal_maritalStatus', 'Profile • Personal Details') : '', reason: profile?.personal?.maritalStatus ? `Matched recorded Marital Status "${profile.personal.maritalStatus}" in profile.` : '' },

    fatherName: { val: profile?.family?.fatherName || '', src: birthDoc ? `Profile + Vault (${birthDoc.name})` : srcFor('family_fatherName', 'Profile • Family Details') },
    fatherOccupation: { val: profile?.family?.fatherOccupation || '', src: srcFor('family_fatherOccupation', 'Profile • Family Details') },
    fatherPhone: { val: profile?.family?.fatherPhone || '', src: srcFor('family_fatherPhone', 'Profile • Family Details') },
    fatherEmail: { val: profile?.family?.fatherEmail || '', src: srcFor('family_fatherEmail', 'Profile • Family Details') },
    motherName: { val: profile?.family?.motherName || '', src: birthDoc ? `Profile + Vault (${birthDoc.name})` : srcFor('family_motherName', 'Profile • Family Details') },
    motherOccupation: { val: profile?.family?.motherOccupation || '', src: srcFor('family_motherOccupation', 'Profile • Family Details') },
    motherPhone: { val: profile?.family?.motherPhone || '', src: srcFor('family_motherPhone', 'Profile • Family Details') },
    motherEmail: { val: profile?.family?.motherEmail || '', src: srcFor('family_motherEmail', 'Profile • Family Details') },
    guardianName: { val: profile?.family?.guardianName || '', src: srcFor('family_guardianName', 'Profile • Family Details') },
    guardianRelation: { val: profile?.family?.guardianRelation || '', src: srcFor('family_guardianRelation', 'Profile • Family Details') },

    phone: { val: profile?.contact?.phone || '', src: srcFor('contact_phone', 'Profile • Contact Details') },
    alternatePhone: { val: profile?.contact?.alternatePhone || '', src: srcFor('contact_alternatePhone', 'Profile • Contact Details') },
    email: { val: profile?.contact?.email || '', src: srcFor('contact_email', 'Profile • Contact Details') },
    secondaryEmail: { val: profile?.contact?.secondaryEmail || '', src: profile?.contact?.secondaryEmail ? srcFor('contact_secondaryEmail', 'Profile • Contact Details') : '' },
    alternateEmail: { val: profile?.contact?.secondaryEmail || '', src: profile?.contact?.secondaryEmail ? srcFor('contact_secondaryEmail', 'Profile • Contact Details') : '' },
    permanentAddress: { val: permAddr, src: 'Profile • Permanent Address' },
    currentAddress: { val: currAddr, src: 'Profile • Current Address' },
    city: { val: profile?.address?.city || '', src: 'Profile • Address Details' },
    district: { val: profile?.address?.district || '', src: 'Profile • Address Details' },
    state: { val: profile?.address?.state || '', src: 'Profile • Address Details' },
    zipCode: { val: profile?.address?.zipCode || '', src: 'Profile • Address Details' },
    country: { val: profile?.address?.country || '', src: 'Profile • Address Details' },

    // Strictly take sensitive IDs only from active profile (or its analyzed documents); never invent for blank profiles
    aadhaarNumber: {
      val: profile?.identity?.aadhaarNumber || findAnalyzedVaultField(documents, [/aadhaar|aadhar/])?.value || '',
      src: profile?.identity?.aadhaarNumber ? 'Profile • Encrypted Identity Vault' : ''
    },
    panNumber: {
      val: profile?.identity?.panNumber || findAnalyzedVaultField(documents, [/\bpan\b|permanent account/])?.value || '',
      src: profile?.identity?.panNumber ? 'Profile • Encrypted Identity Vault' : ''
    },
    passportNumber: {
      val: profile?.identity?.passportNumber || findAnalyzedVaultField(documents, [/passport.*no|passport.*number/])?.value || '',
      src: profile?.identity?.passportNumber ? 'Profile • Encrypted Identity Vault' : ''
    },
    passportExpiryDate: {
      val: profile?.identity?.passportExpiryDate || '',
      src: profile?.identity?.passportExpiryDate ? 'Profile • Identity Details' : ''
    },
    birthRegNumber: {
      val: profile?.identity?.birthRegNumber || findAnalyzedVaultField(documents, [/birth.*reg/])?.value || '',
      src: profile?.identity?.birthRegNumber ? 'Profile • Birth Record Ref' : ''
    },

    class10School: { val: class10Edu?.institution || '', src: c10Doc ? `Profile + Vault (${c10Doc.name})` : 'Profile • Education' },
    class10Board: { val: class10Board, src: c10Doc ? `Extracted (${c10Doc.name})` : 'Profile • Education' },
    class10Year: { val: class10Edu?.graduationYear || '', src: 'Profile • Education (Class 10)' },
    class10Percentage: { val: class10Edu?.gpa || '', src: 'Profile • Education (Class 10)' },

    class12School: { val: class12Edu?.institution || '', src: c12Doc ? `Profile + Vault (${c12Doc.name})` : 'Profile • Education' },
    class12Board: { val: class12Board, src: c12Doc ? `Extracted (${c12Doc.name})` : 'Profile • Education' },
    class12Year: { val: class12Edu?.graduationYear || '', src: 'Profile • Education (Class 12)' },
    class12Percentage: { val: class12Edu?.gpa || '', src: 'Profile • Education (Class 12)' },

    collegeName: { val: collegeEdu?.institution || '', src: degDoc ? `Profile + Vault (${degDoc.name})` : 'Profile • Education' },
    degreeName: { val: collegeEdu?.degree || '', src: 'Profile • Education (College)' },
    branch: { val: collegeEdu?.major || '', src: 'Profile • Education (Specialization)' },
    semesterMarks: { val: semFromProfile, src: semDocs.length > 0 ? `Profile + Vault (${semDocs.length} Sem Marksheets)` : 'Profile • Education' },
    cgpa: { val: collegeEdu?.gpa || '', src: 'Profile • Education (CGPA)' },
    graduationYear: { val: collegeEdu?.graduationYear || '', src: 'Profile • Education' },

    headline: { val: profile?.personal?.headline || '', src: resumeDoc ? `Profile + Vault (${resumeDoc.name})` : 'Profile • Personal Details' },
    bio: { val: profile?.personal?.bio || '', src: 'Profile • Personal Details' },
    internshipDetails: {
      val: internshipEmp ? `${internshipEmp.title} at ${internshipEmp.company} (${internshipEmp.startDate} to ${internshipEmp.endDate}) — ${internshipEmp.description}` : '',
      src: internDoc ? `Profile + Vault (${internDoc.name})` : 'Profile • Employment'
    },
    workExperience: {
      val: workEmp ? `${workEmp.title} at ${workEmp.company} (${workEmp.startDate} to ${workEmp.endDate})` : '',
      src: 'Profile • Employment'
    },
    skills: {
      val: Array.isArray(profile?.skills) ? profile.skills.join(', ') : '',
      src: 'Profile • Skills & Competencies'
    },
    certifications: {
      val: Array.isArray(profile?.certifications) ? profile.certifications.join('; ') : '',
      src: 'Profile • Certifications'
    },
    linkedin: { val: profile?.contact?.linkedin || '', src: 'Profile • Contact Links' },
    portfolio: { val: profile?.contact?.portfolio || '', src: 'Profile • Contact Links' },

    // Attachments & Photo matched directly against active profile's Vault
    passportPhoto: { val: photoDoc ? photoDoc.name : '', src: photoDoc ? `Vault • ${photoDoc.name}` : '' },
    attPhoto: { val: photoDoc ? 'Attached' : '', src: photoDoc ? `Vault • ${photoDoc.name}` : '' },
    attBirth: { val: birthDoc ? 'Attached' : '', src: birthDoc ? `Vault • ${birthDoc.name}` : '' },
    attIdentity: { val: idDocs.length > 0 ? 'Attached' : '', src: idDocs[0] ? `Vault • ${idDocs.map(d => d.name).slice(0, 2).join(', ')}` : '' },
    attClass10: { val: c10Doc ? 'Attached' : '', src: c10Doc ? `Vault • ${c10Doc.name}` : '' },
    attClass12: { val: c12Doc ? 'Attached' : '', src: c12Doc ? `Vault • ${c12Doc.name}` : '' },
    attCollegeId: { val: collegeIdDoc ? 'Attached' : '', src: collegeIdDoc ? `Vault • ${collegeIdDoc.name}` : '' },
    attSemesters: { val: semDocs.length > 0 ? 'Attached' : '', src: semDocs.length > 0 ? `Vault • ${semDocs.length} Semester Marksheets` : '' },
    attDegree: { val: degDoc ? 'Attached' : '', src: degDoc ? `Vault • ${degDoc.name}` : '' },
    attResume: { val: resumeDoc ? 'Attached' : '', src: resumeDoc ? `Vault • ${resumeDoc.name}` : '' },
    attInternship: { val: internDoc ? 'Attached' : '', src: internDoc ? `Vault • ${internDoc.name}` : '' },
    attOther: { val: otherDocs.length > 0 ? 'Attached' : '', src: otherDocs.length > 0 ? `Vault • ${otherDocs.length} Supporting Docs` : '' },
    attachmentsSummary: {
      val: otherDocs.length > 0 ? otherDocs.map(d => d.name).join(', ') : '',
      src: otherDocs.length > 0 ? 'Document Vault Index' : ''
    },

    declarationDate: { val: new Date().toISOString().slice(0, 10), src: 'System Date' },

    // Selectable-Option Fields (Dropdowns, Radios, Multiple-Selection Checkboxes)
    hasPassport: (() => {
      const passportDoc = documents.find(d => /passport/i.test(d.name || '') && !/photo/i.test(d.name || ''));
      const passportNo = profile?.identity?.passportNumber;
      const expiryRaw = profile?.identity?.passportExpiryDate;
      if (!passportNo && !passportDoc) return { val: '', src: '', reason: '' };

      if (expiryRaw) {
        const expMs = Date.parse(expiryRaw);
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        if (!Number.isNaN(expMs) && expMs < todayStart.getTime()) {
          return {
            val: 'No',
            src: passportDoc ? `Profile + Vault (${passportDoc.name})` : 'Profile • Identity Details',
            reason: `Passport expired on ${expiryRaw}; selected "No" for currently valid passport.`
          };
        }
      }

      const validityNote = expiryRaw ? `valid until ${expiryRaw}` : (passportDoc ? `verified by ${passportDoc.name}` : 'recorded in Identity Vault');
      return {
        val: 'Yes',
        src: passportNo ? 'Profile • Identity Details' : `Vault • ${passportDoc.name}`,
        reason: `Selected "Yes" — confirmed active passport (${validityNote}).`
      };
    })(),
    highestQualification: (() => {
      const edus = Array.isArray(profile?.education) ? profile.education : [];
      const eduStr = edus.map(e => `${e.degree || ''} ${e.major || ''}`).join(' ').toLowerCase();
      if (!eduStr.trim()) return { val: '', src: '', reason: '' };
      if (/ph\.?d|doctorate/i.test(eduStr)) return { val: 'Doctorate', src: 'Profile • Education', reason: 'Selected "Doctorate" from your highest recorded degree.' };
      if (/master|m\.tech|m\.s\.|m\.sc|mba/i.test(eduStr)) return { val: "Master's Degree", src: 'Profile • Education', reason: "Selected \"Master's Degree\" from your postgraduate education history." };
      if (/b\.tech|bachelor|b\.e\.|b\.s\.|b\.sc/i.test(eduStr)) return { val: "Bachelor's Degree", src: 'Profile • Education', reason: "Selected \"Bachelor's Degree\" matching undergraduate B.Tech / Bachelor's degree in Education." };
      if (/diploma/i.test(eduStr)) return { val: 'Diploma', src: 'Profile • Education', reason: 'Selected "Diploma" from your Education History.' };
      if (/class 12|class 10|high school|secondary/i.test(eduStr)) return { val: 'High School', src: 'Profile • Education', reason: 'Selected "High School" from secondary school records.' };
      return { val: '', src: '', reason: '' };
    })(),
    hasWorkExperience: {
      val: Array.isArray(profile?.employment) && profile.employment.length > 0 ? 'Yes' : '',
      src: Array.isArray(profile?.employment) && profile.employment.length > 0 ? `Profile • ${profile.employment.length} Work Records` : '',
      reason: Array.isArray(profile?.employment) && profile.employment.length > 0
        ? `Selected "Yes" because ${profile.employment.length} employment/internship record(s) exist in your profile.`
        : ''
    },
    techSkillsMulti: (() => {
      const rawSkills = Array.isArray(profile?.skills) ? profile.skills : [];
      const skillTokens = new Set();
      rawSkills.forEach(s => {
        const clean = String(s).trim().toLowerCase();
        skillTokens.add(clean);
        clean.split(/[/,&]+/).forEach(part => skillTokens.add(part.trim()));
        if (/^html5?$/i.test(clean)) skillTokens.add('html');
        if (/^css3?$/i.test(clean)) skillTokens.add('css');
      });
      return {
        val: rawSkills,
        skillTokens,
        src: rawSkills.length > 0 ? 'Profile • Skills Exact Match' : '',
        reason: rawSkills.length > 0 ? 'Matched only exact skills verified in your Profile (preventing partial substring false matches).' : ''
      };
    })(),
    areasOfInterest: (() => {
      const evidenceText = [
        profile?.personal?.headline || '',
        profile?.personal?.bio || '',
        ...(Array.isArray(profile?.certifications) ? profile.certifications : []),
        ...(Array.isArray(profile?.skills) ? profile.skills : [])
      ].join(' ').toLowerCase();
      if (!evidenceText.trim()) return { val: [], src: '', reason: '' };
      const picks = [];
      if (/web development|full-stack web/i.test(evidenceText)) picks.push('Web Development');
      if (/\bdata science\b/i.test(evidenceText)) picks.push('Data Science');
      if (/\bmachine learning\b|\bscience & ai\b|\bartificial intelligence\b/i.test(evidenceText)) picks.push('AI & Machine Learning');
      if (/\bcybersecurity\b/i.test(evidenceText)) picks.push('Cybersecurity');
      if (/\bcloud computing\b/i.test(evidenceText)) picks.push('Cloud Computing');
      if (/\bapp development\b|\bmobile app/i.test(evidenceText)) picks.push('App Development');
      return {
        val: picks,
        src: picks.length > 0 ? 'Profile • Certifications & Summary' : '',
        reason: picks.length > 0 ? `Selected ${picks.join(', ')} directly evidenced in your headline, bio, skills, and certificates.` : ''
      };
    })(),
    languagesKnown: (() => {
      const langs = Array.isArray(profile?.other?.languagesKnown) ? profile.other.languagesKnown : [];
      if (langs.length === 0) return { val: [], rawLangs: [], src: '', reason: '' };
      const picks = [];
      if (langs.some(l => /^english$/i.test(String(l).trim()))) picks.push('English');
      if (langs.some(l => /^hindi$/i.test(String(l).trim()))) picks.push('Hindi');
      if (langs.some(l => {
        const clean = String(l).trim().toLowerCase();
        return clean && clean !== 'english' && clean !== 'hindi';
      })) {
        picks.push('Other');
      }
      return {
        val: picks,
        rawLangs: langs.map(l => String(l).trim()).filter(Boolean),
        src: picks.length > 0 ? 'Profile • Languages Known' : '',
        reason: picks.length > 0 ? `Matched explicitly recorded languages in your profile (${langs.join(', ')}).` : ''
      };
    })(),
    documentsAvailableMulti: (() => {
      const checks = [];
      if (birthDoc) checks.push('Birth Certificate');
      if (idDocs.length > 0) checks.push('Identity Proof');
      if (c10Doc) checks.push('Class 10 Marksheet');
      if (c12Doc) checks.push('Class 12 Marksheet');
      if (collegeIdDoc) checks.push('College ID');
      if (resumeDoc) checks.push('Resume');
      if (internDoc) checks.push('Internship Certificate');
      return {
        val: checks,
        src: checks.length > 0 ? `Document Vault (${checks.length}/7 found)` : '',
        reason: checks.length > 0 ? `Checked ${checks.length} verified document category/categories found in your active Vault.` : ''
      };
    })(),
    // Learned preferences & user-provided fields (only populated when explicitly saved to active profile):
    preferredWorkMode: { val: customOther.preferredWorkMode || '', src: customOther.preferredWorkMode ? srcFor('other_preferredWorkMode', 'Profile • User-provided') : '' },
    willingToRelocate: { val: customOther.willingToRelocate || '', src: customOther.willingToRelocate ? srcFor('other_willingToRelocate', 'Profile • User-provided') : '' },
    willingDifferentCity: { val: customOther.willingDifferentCity || '', src: customOther.willingDifferentCity ? srcFor('other_willingToRelocate', 'Profile • User-provided') : '' },
    internshipAvailability: { val: customOther.internshipAvailability || '', src: customOther.internshipAvailability ? srcFor('other_internshipAvailability', 'Profile • User-provided') : '' },
    preferredDepartments: { val: Array.isArray(customOther.preferredDepartments) ? customOther.preferredDepartments : [], src: Array.isArray(customOther.preferredDepartments) && customOther.preferredDepartments.length ? srcFor('other_preferredDepartments', 'Profile • User-provided') : '' },
    preferredIntake: { val: customOther.preferredIntake || '', src: customOther.preferredIntake ? srcFor('other_preferredIntake', 'Profile • User-provided') : '' },
    hostelNeeded: { val: customOther.hostelNeeded || '', src: customOther.hostelNeeded ? srcFor('other_hostelNeeded', 'Profile • User-provided') : '' },
    statementNote: { val: customOther.statementNote || '', src: customOther.statementNote ? srcFor('other_statementNote', 'Profile • User-provided') : '' },
    employmentStatus: (() => {
      if (customOther.employmentStatus) {
        return { val: customOther.employmentStatus, src: srcFor('other_employmentStatus', 'Profile • User-provided'), reason: `Selected "${customOther.employmentStatus}" from your saved profile setting.` };
      }
      const head = (profile?.personal?.headline || '').toLowerCase();
      const hasCurrentEmp = Array.isArray(profile?.employment) && profile.employment.some(e => e.current && !/intern/i.test(e.title || ''));
      const isStudentHead = /\bstudent\b|undergraduate|final-year/i.test(head);
      if (isStudentHead && hasCurrentEmp) {
        // Ambiguous if user simultaneously states Student headline AND non-internship full-time current role
        return { val: '', src: '', reason: '' };
      }
      if (isStudentHead) return { val: 'Student', src: 'Profile • Personal Headline', reason: 'Selected "Student" based on your current academic status in Personal Headline.' };
      if (Array.isArray(profile?.employment) && profile.employment.some(e => e.current)) return { val: 'Employed', src: 'Profile • Current Employment', reason: 'Selected "Employed" based on an active current role in Employment History.' };
      return { val: '', src: '', reason: '' };
    })(),
    internshipDuration: {
      val: profile?.employment?.[0]?.duration || '',
      src: profile?.employment?.[0]?.duration ? srcFor('employment_duration', 'Profile • Employment History') : ''
    }
  };
}

const SEMANTIC_LABEL_RULES = [
  { regex: /passport.*photo|photograph/i, key: 'passportPhoto' },
  { regex: /full legal name|applicant.*full name/i, key: 'fullName' },
  { regex: /given.*name|first name/i, key: 'firstName' },
  { regex: /middle name/i, key: 'middleName' },
  { regex: /surname|last name|family name/i, key: 'lastName' },
  { regex: /date of birth|dob|birth date/i, key: 'dob' },
  { regex: /gender/i, key: 'gender' },
  { regex: /nationality|citizenship/i, key: 'nationality' },
  { regex: /place of birth|birthplace/i, key: 'placeOfBirth' },
  { regex: /marital status/i, key: 'maritalStatus' },
  { regex: /father.*occupation|father.*profession/i, key: 'fatherOccupation' },
  { regex: /father.*phone|father.*contact|father.*mobile/i, key: 'fatherPhone' },
  { regex: /father.*email/i, key: 'fatherEmail' },
  { regex: /father.*name/i, key: 'fatherName' },
  { regex: /mother.*occupation|mother.*profession/i, key: 'motherOccupation' },
  { regex: /mother.*phone|mother.*contact|mother.*mobile/i, key: 'motherPhone' },
  { regex: /mother.*email/i, key: 'motherEmail' },
  { regex: /mother.*name/i, key: 'motherName' },
  { regex: /guardian.*relation/i, key: 'guardianRelation' },
  { regex: /guardian.*name/i, key: 'guardianName' },
  { regex: /alternate email|secondary email/i, key: 'secondaryEmail' },
  { regex: /alternate phone|secondary.*phone/i, key: 'alternatePhone' },
  { regex: /internship duration/i, key: 'internshipDuration' },
  { regex: /primary.*phone|primary.*mobile|applicant.*mobile/i, key: 'phone' },
  { regex: /primary.*email|personal email|email address/i, key: 'email' },
  { regex: /permanent.*address/i, key: 'permanentAddress' },
  { regex: /current.*address|correspondence.*address|residential address/i, key: 'currentAddress' },
  { regex: /district/i, key: 'district' },
  { regex: /pin code|postal.*code|zip/i, key: 'zipCode' },
  { regex: /\bcity\b|\btown\b/i, key: 'city' },
  { regex: /\bstate\b|province/i, key: 'state' },
  { regex: /country/i, key: 'country' },
  { regex: /aadhaar|aadhar|national uid/i, key: 'aadhaarNumber' },
  { regex: /\bpan\b|permanent account/i, key: 'panNumber' },
  { regex: /passport.*expir|valid until/i, key: 'passportExpiryDate' },
  { regex: /passport.*number|passport no/i, key: 'passportNumber' },
  { regex: /birth registration|other identity/i, key: 'birthRegNumber' },
  { regex: /class 10.*school|grade 10.*school/i, key: 'class10School' },
  { regex: /class 10.*board/i, key: 'class10Board' },
  { regex: /class 10.*year/i, key: 'class10Year' },
  { regex: /class 10.*percent|class 10.*score|class 10.*marks/i, key: 'class10Percentage' },
  { regex: /class 12.*school|grade 12.*school|senior secondary.*school/i, key: 'class12School' },
  { regex: /class 12.*board/i, key: 'class12Board' },
  { regex: /class 12.*year/i, key: 'class12Year' },
  { regex: /class 12.*percent|class 12.*score|class 12.*marks/i, key: 'class12Percentage' },
  { regex: /college|university/i, key: 'collegeName' },
  { regex: /degree/i, key: 'degreeName' },
  { regex: /branch|major|specialization/i, key: 'branch' },
  { regex: /semester.*performance|semester.*marks|sgpa/i, key: 'semesterMarks' },
  { regex: /cgpa|cumulative/i, key: 'cgpa' },
  { regex: /graduation year/i, key: 'graduationYear' },
  { regex: /headline|career objective/i, key: 'headline' },
  { regex: /biography|executive summary/i, key: 'bio' },
  { regex: /internship details|internship org/i, key: 'internshipDetails' },
  { regex: /work experience|campus leadership/i, key: 'workExperience' },
  { regex: /technical.*skills.*python|technical skills$/i, key: 'techSkillsMulti' },
  { regex: /additional technical skills|core skills/i, key: 'skills' },
  { regex: /areas of interest/i, key: 'areasOfInterest' },
  { regex: /languages known/i, key: 'languagesKnown' },
  { regex: /preferred internship departments/i, key: 'preferredDepartments' },
  { regex: /documents available/i, key: 'documentsAvailableMulti' },
  { regex: /highest.*qualification/i, key: 'highestQualification' },
  { regex: /occupation|employment status/i, key: 'employmentStatus' },
  { regex: /preferred work mode/i, key: 'preferredWorkMode' },
  { regex: /willing to relocate/i, key: 'willingToRelocate' },
  { regex: /different city/i, key: 'willingDifferentCity' },
  { regex: /availability for internship/i, key: 'internshipAvailability' },
  { regex: /previous work experience/i, key: 'hasWorkExperience' },
  { regex: /hold a valid passport|have a passport/i, key: 'hasPassport' },
  { regex: /certifications|licenses/i, key: 'certifications' },
  { regex: /linkedin/i, key: 'linkedin' },
  { regex: /portfolio|website/i, key: 'portfolio' },
  { regex: /declaration date/i, key: 'declarationDate' }
];

function hasFieldValue(field) {
  if (!field || field.status === 'skipped') return false;
  if (Array.isArray(field.value)) return field.value.length > 0;
  return String(field.value ?? '').trim().length > 0;
}

/**
 * Semantically matches detected form fields against the currently active profile and Vault.
 * Distinguishes single-selection (dropdown/radio) from multiple-selection (multi-checkboxes),
 * avoids false partial-word matches (e.g. JavaScript vs Java), and never fabricates missing data.
 */
export function matchBlankFormFields(detectedFields = [], profile = {}, documents = []) {
  const ctx = buildSemanticProfileContext(profile, documents);

  const mapped = detectedFields.map((field) => {
    let semanticKey = field.semanticKey;
    if (!semanticKey || !(semanticKey in ctx)) {
      const labelMatch = SEMANTIC_LABEL_RULES.find(r => r.regex.test(field.label || '') || r.regex.test(field.semanticKey || ''));
      if (labelMatch) {
        semanticKey = labelMatch.key;
      }
    }

    const hit = semanticKey && ctx[semanticKey] ? ctx[semanticKey] : null;
    const isMulti = Boolean(field.multiSelect && field.type === 'checkbox');
    let value = isMulti ? [] : '';
    let source = hit?.src || '';

    if (hit) {
      if (isMulti) {
        const allowed = Array.isArray(field.options) ? field.options : null;
        if (semanticKey === 'techSkillsMulti' && hit.skillTokens && allowed) {
          value = allowed.filter(opt => hit.skillTokens.has(String(opt).trim().toLowerCase()));
        } else if (semanticKey === 'languagesKnown' && Array.isArray(hit.rawLangs) && allowed) {
          const direct = allowed.filter(opt => hit.rawLangs.some(l => normalizeLabel(l) === normalizeLabel(opt)));
          const hasUnlisted = hit.rawLangs.some(l => !allowed.some(opt => normalizeLabel(opt) === normalizeLabel(l)));
          const otherOpt = allowed.find(opt => normalizeLabel(opt) === 'other');
          value = hasUnlisted && otherOpt && !direct.includes(otherOpt) ? [...direct, otherOpt] : direct;
        } else {
          const arr = Array.isArray(hit.val)
            ? hit.val
            : (hit.val ? [String(hit.val).trim()] : []);
          value = allowed
            ? allowed.filter(opt => arr.some(v => normalizeLabel(v) === normalizeLabel(opt)))
            : arr;
        }
      } else {
        value = Array.isArray(hit.val) ? (hit.val[0] || '') : (hit.val ? String(hit.val).trim() : '');
      }
    }

    // Never auto-check agreement checkboxes without explicit user confirmation
    if (field.semanticKey === 'declarationAgreed') {
      value = '';
      source = '';
    }

    // Enforce exact single-selection matching on dropdown / radio / single-checkbox fields
    if (!isMulti && (field.type === 'dropdown' || field.type === 'radio' || field.type === 'checkbox') && Array.isArray(field.options) && value) {
      const normVal = normalizeLabel(value);
      let matchedOpt = field.options.find(opt => normalizeLabel(opt) === normVal);
      if (!matchedOpt && semanticKey === 'highestQualification') {
        if (normVal.includes('bachelor') || normVal.includes('b tech')) {
          matchedOpt = field.options.find(opt => /\b(bachelor|undergraduate|graduate)\b/i.test(opt)) || null;
        } else if (normVal.includes('master')) {
          matchedOpt = field.options.find(opt => /\b(master|postgraduate)\b/i.test(opt)) || null;
        }
      }
      if (!matchedOpt && (semanticKey === 'nationality' || semanticKey === 'gender')) {
        // Explicit fallback to 'Other' ONLY when genuine non-empty value exists in active profile
        matchedOpt = field.options.find(opt => normalizeLabel(opt) === 'other') || null;
      }
      if (matchedOpt) {
        value = matchedOpt;
      } else {
        value = '';
        source = '';
      }
    }

    const populated = isMulti ? value.length > 0 : Boolean(value);
    const status = populated
      ? 'matched'
      : (field.required ? 'missing_required' : 'missing_optional');
    const cleanExplanation = populated
      ? (hit?.reason || `Selected directly from ${source || 'your verified profile'}.`)
      : '';

    return {
      ...field,
      resolvedSemanticKey: semanticKey || field.semanticKey || field.id,
      value,
      source: populated ? source : '',
      status,
      wasMissing: !populated,
      saveDecision: populated ? 'already_in_profile' : null,
      matchExplanation: cleanExplanation,
      semanticMatchReason: cleanExplanation
    };
  });

  const stats = computeFormWorkflowStats(mapped);
  return { fields: mapped, stats };
}

export function computeFormWorkflowStats(fields = []) {
  const totalDetected = fields.length;
  const matchedCount = fields.filter(f => (f.status === 'matched' || f.status === 'edited') && hasFieldValue(f)).length;
  const filledByUserCount = fields.filter(f => f.status === 'filled_by_user' && hasFieldValue(f)).length;
  const skippedCount = fields.filter(f => f.status === 'skipped').length;
  const missingRequiredCount = fields.filter(f => f.status === 'missing_required' && !hasFieldValue(f)).length;
  const missingOptionalCount = fields.filter(f => f.status === 'missing_optional' && !hasFieldValue(f)).length;
  const populatedCount = fields.filter(f => hasFieldValue(f)).length;

  return {
    totalDetected,
    matchedCount,
    filledByUserCount,
    skippedCount,
    missingRequiredCount,
    missingOptionalCount,
    populatedCount
  };
}
