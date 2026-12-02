/**
 * Checkmate AI Comprehensive Demo Student Application Form Generator
 *
 * Generates a realistic, multi-page (5-page A4) fictional university admission PDF:
 *   Title: "Checkmate AI Comprehensive Student Application Form"
 *   Institution: "Northstar International Institute of Technology"
 * Every page is marked:
 *   "SAMPLE — NOT VALID — FOR CHECKMATE AI DEMONSTRATION ONLY"
 *
 * Renders genuine visual PDF widgets with ZERO preselected answers:
 * - Text boxes & multiline textareas
 * - Date fields
 * - Single-selection Dropdowns (chevron compartment + allowed choices strip)
 * - Single-selection Radio Buttons (true vector Bezier circles)
 * - Multiple-selection Checkboxes (true vector squares wrapping cleanly across rows)
 * - Photograph & Signature frames
 */

export const DEMO_FORM_ID = 'demo-form-comprehensive-student-app';
export const DEMO_FORM_FILENAME = 'Checkmate_AI_Comprehensive_Student_Application_Form_SAMPLE.pdf';
export const DEMO_FORM_TITLE = 'Checkmate AI Comprehensive Student Application Form';
export const DEMO_FORM_INSTITUTION = 'Northstar International Institute of Technology';
export const DEMO_FORM_WATERMARK = 'SAMPLE — NOT VALID — FOR CHECKMATE AI DEMONSTRATION ONLY';

function escapePdfText(input = '') {
  return String(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\u2014/g, '\\227')
    .replace(/\u2013/g, '\\226')
    .replace(/\u2022/g, '\\225')
    .replace(/[^\x20-\x7E]/g, (ch) => (ch === '\\' ? '\\\\' : '-'));
}

function drawPageChrome(ops, pageNum, totalPages, isFirstPage = false) {
  const topBanner = DEMO_FORM_WATERMARK;
  const footerBanner = `${DEMO_FORM_WATERMARK}  |  Page ${pageNum} of ${totalPages}`;

  ops.push(`0.82 0.85 0.90 RG 1 w 24 24 547 794 re S`);
  ops.push(`0.78 0.14 0.18 rg 24 796 547 22 re f`);
  ops.push(`BT /F2 8.5 Tf 1 1 1 rg 128 803 Td (${escapePdfText(topBanner)}) Tj ET`);

  if (isFirstPage) {
    ops.push(`0.09 0.18 0.36 rg 24 734 547 62 re f`);
    ops.push(`BT /F2 13.5 Tf 1 1 1 rg 38 776 Td (${escapePdfText(DEMO_FORM_INSTITUTION.toUpperCase())}) Tj ET`);
    ops.push(`BT /F2 11 Tf 0.82 0.90 1 rg 38 758 Td (${escapePdfText(DEMO_FORM_TITLE)}) Tj ET`);
    ops.push(`BT /F1 8 Tf 0.72 0.80 0.94 rg 38 743 Td (${escapePdfText('Academic Year 2026-2027  •  Admission & Internship Readiness Application')}) Tj ET`);
  } else {
    ops.push(`0.94 0.96 0.98 rg 24 770 547 26 re f`);
    ops.push(`0.82 0.85 0.90 RG 0.5 w 24 770 547 26 re S`);
    ops.push(`BT /F2 9 Tf 0.12 0.22 0.42 rg 38 779 Td (${escapePdfText(`${DEMO_FORM_INSTITUTION} — ${DEMO_FORM_TITLE}`)}) Tj ET`);
    ops.push(`BT /F1 8 Tf 0.35 0.40 0.50 rg 505 779 Td (${escapePdfText(`Page ${pageNum}/${totalPages}`)}) Tj ET`);
  }

  ops.push(`BT /F2 22 Tf 0.94 0.94 0.96 rg 42 420 Td (${escapePdfText(DEMO_FORM_WATERMARK)}) Tj ET`);

  ops.push(`0.98 0.94 0.94 rg 30 32 535 28 re f`);
  ops.push(`0.78 0.14 0.18 RG 0.6 w 30 32 535 28 re S`);
  ops.push(`BT /F2 7.8 Tf 0.72 0.12 0.16 rg 42 43 Td (${escapePdfText(footerBanner)}) Tj ET`);
}

function drawSectionBanner(ops, y, code, title, subtitle = '') {
  ops.push(`0.14 0.26 0.48 rg 34 ${y - 18} 527 20 re f`);
  ops.push(`BT /F2 9 Tf 1 1 1 rg 42 ${y - 11} Td (${escapePdfText(`SECTION ${code} — ${title.toUpperCase()}`)}) Tj ET`);
  if (subtitle) {
    ops.push(`BT /F1 7.5 Tf 0.82 0.89 0.98 rg 310 ${y - 11} Td (${escapePdfText(subtitle)}) Tj ET`);
  }
  return y - 24;
}

function drawTextFieldBox(ops, { x, y, width, height, label, required }) {
  const reqMark = required ? ' *' : ' (Optional)';
  ops.push(`BT /F2 7.5 Tf 0.20 0.26 0.36 rg ${x} ${y + height + 3} Td (${escapePdfText(label + reqMark)}) Tj ET`);
  ops.push(`1 1 1 rg ${x} ${y} ${width} ${height} re f`);
  ops.push(`0.65 0.72 0.82 RG 0.75 w ${x} ${y} ${width} ${height} re S`);
}

function drawDropdownField(ops, { x, y, width, height, label, required, options = [] }) {
  const reqMark = required ? ' *' : ' (Optional)';
  const fullLabel = `${label}${reqMark} [Dropdown: Single Select]`;
  ops.push(`BT /F2 7.2 Tf 0.20 0.26 0.36 rg ${x} ${y + height + 3} Td (${escapePdfText(fullLabel)}) Tj ET`);

  // Main dropdown input frame
  ops.push(`1 1 1 rg ${x} ${y} ${width} ${height} re f`);
  ops.push(`0.48 0.56 0.70 RG 0.85 w ${x} ${y} ${width} ${height} re S`);

  // Right dropdown arrow button compartment
  const btnW = 18;
  const bx = x + width - btnW;
  ops.push(`0.92 0.94 0.98 rg ${bx} ${y} ${btnW} ${height} re f`);
  ops.push(`0.48 0.56 0.70 RG 0.6 w ${bx} ${y} m ${bx} ${y + height} l S`);
  // Crisp inverted triangle chevron inside button
  const cx = bx + btnW / 2;
  const cy = y + height / 2;
  ops.push(`0.22 0.28 0.40 RG 1.1 w ${cx - 4} ${cy + 2} m ${cx} ${cy - 2.5} l ${cx + 4} ${cy + 2} l S`);

  // Options list note underneath (blank — nothing selected!)
  const optsLine = `Choices: ${options.join(' / ')}`;
  ops.push(`BT /F1 6.5 Tf 0.42 0.48 0.58 rg ${x + 2} ${y - 8} Td (${escapePdfText(optsLine.slice(0, Math.floor(width / 3.3)))}) Tj ET`);
}

/**
 * Draws a Bezier vector circle outline centered at (cx, cy) with radius r.
 */
function appendCirclePath(ops, cx, cy, r) {
  const k = 0.5522847 * r;
  ops.push(
    `${cx + r} ${cy} m ` +
    `${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c ` +
    `${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c ` +
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c ` +
    `${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c`
  );
}

function drawRadioField(ops, { x, y, width, height, label, required, options = [] }) {
  const reqMark = required ? ' *' : ' (Optional)';
  const fullLabel = `${label}${reqMark} [Radio: Single Choice]`;
  ops.push(`BT /F2 7.2 Tf 0.20 0.26 0.36 rg ${x} ${y + height + 3} Td (${escapePdfText(fullLabel)}) Tj ET`);
  ops.push(`0.99 0.99 1 rg ${x} ${y} ${width} ${height} re f`);
  ops.push(`0.75 0.80 0.88 RG 0.6 w ${x} ${y} ${width} ${height} re S`);

  const optionCircles = [];
  const stepX = Math.max(66, Math.floor((width - 12) / Math.max(options.length, 1)));
  options.forEach((opt, idx) => {
    const cx = x + 13 + idx * stepX;
    const cy = y + height / 2;
    const r = 4.5;
    ops.push(`1 1 1 rg`);
    appendCirclePath(ops, cx, cy, r);
    ops.push(`f`);
    ops.push(`0.28 0.36 0.50 RG 0.9 w`);
    appendCirclePath(ops, cx, cy, r);
    ops.push(`S`);
    ops.push(`BT /F1 7.3 Tf 0.16 0.20 0.28 rg ${cx + 8} ${cy - 2.5} Td (${escapePdfText(opt)}) Tj ET`);
    optionCircles.push({ option: opt, cx, cy, r });
  });
  return optionCircles;
}

function drawCheckboxField(ops, { x, y, width, height, label, required, options = [], multiSelect = false, cols }) {
  const reqMark = required ? ' *' : ' (Optional)';
  const tag = multiSelect ? ' [Multi-Select: Check All That Apply]' : '';
  ops.push(`BT /F2 7.2 Tf 0.20 0.26 0.36 rg ${x} ${y + height + 3} Td (${escapePdfText(label + reqMark + tag)}) Tj ET`);
  ops.push(`0.99 0.99 1 rg ${x} ${y} ${width} ${height} re f`);
  ops.push(`0.75 0.80 0.88 RG 0.6 w ${x} ${y} ${width} ${height} re S`);

  const colCount = cols || (options.length > 4 ? 4 : Math.max(1, options.length));
  const rowCount = Math.ceil(options.length / colCount);
  const colW = Math.floor((width - 12) / colCount);
  const rowH = Math.floor((height - 4) / Math.max(1, rowCount));

  const optionBoxes = [];
  options.forEach((opt, idx) => {
    const r = Math.floor(idx / colCount);
    const c = idx % colCount;
    const bx = x + 8 + c * colW;
    const by = y + height - (r + 1) * rowH + Math.max(3, Math.floor((rowH - 9) / 2));
    ops.push(`1 1 1 rg ${bx} ${by} 9 9 re f`);
    ops.push(`0.32 0.40 0.54 RG 0.85 w ${bx} ${by} 9 9 re S`);
    ops.push(`BT /F1 7.2 Tf 0.16 0.20 0.28 rg ${bx + 13} ${by + 1.5} Td (${escapePdfText(opt)}) Tj ET`);
    optionBoxes.push({ option: opt, x: bx, y: by, size: 9 });
  });
  return optionBoxes;
}

/**
 * Builds both the 5-page blank Demo Form field blueprint (with exact coordinates)
 * and the blank PDF 1.4 Uint8Array. Nothing is preselected.
 */
export function buildDemoApplicationFormArtifact() {
  const totalPages = 5;
  const pageOps = [[], [], [], [], []];
  for (let p = 0; p < totalPages; p++) {
    drawPageChrome(pageOps[p], p + 1, totalPages, p === 0);
  }

  const fields = [];

  const addField = (pageIdx, spec) => {
    const f = { page: pageIdx + 1, ...spec };
    if (f.type === 'dropdown') {
      drawDropdownField(pageOps[pageIdx], f);
    } else if (f.type === 'radio') {
      f.optionCircles = drawRadioField(pageOps[pageIdx], f);
    } else if (f.type === 'checkbox') {
      f.optionBoxes = drawCheckboxField(pageOps[pageIdx], f);
    } else if (f.type === 'image') {
      const { x, y, width, height, label } = f;
      pageOps[pageIdx].push(`0.97 0.98 1 rg ${x} ${y} ${width} ${height} re f`);
      pageOps[pageIdx].push(`0.35 0.45 0.65 RG 1 w [3 2] 0 d ${x} ${y} ${width} ${height} re S [] 0 d`);
      pageOps[pageIdx].push(`BT /F2 7 Tf 0.30 0.38 0.52 rg ${x + 8} ${y + height - 16} Td (${escapePdfText(label)}) Tj ET`);
      pageOps[pageIdx].push(`BT /F1 6.5 Tf 0.45 0.52 0.62 rg ${x + 12} ${y + Math.floor(height / 2)} Td (${escapePdfText('Attach Recent')}) Tj ET`);
      pageOps[pageIdx].push(`BT /F1 6.5 Tf 0.45 0.52 0.62 rg ${x + 12} ${y + Math.floor(height / 2) - 10} Td (${escapePdfText('Passport Photo')}) Tj ET`);
    } else if (f.type === 'signature') {
      const { x, y, width, height, label } = f;
      pageOps[pageIdx].push(`BT /F2 7.5 Tf 0.20 0.26 0.36 rg ${x} ${y + height + 3} Td (${escapePdfText(label + ' *')}) Tj ET`);
      pageOps[pageIdx].push(`0.98 0.99 1 rg ${x} ${y} ${width} ${height} re f`);
      pageOps[pageIdx].push(`0.45 0.55 0.72 RG 0.9 w ${x} ${y} ${width} ${height} re S`);
      pageOps[pageIdx].push(`0.75 0.80 0.88 RG 0.5 w ${x + 10} ${y + 10} m ${x + width - 10} ${y + 10} l S`);
      pageOps[pageIdx].push(`BT /F1 6.5 Tf 0.55 0.60 0.68 rg ${x + 10} ${y + 2} Td (${escapePdfText('Applicant Signature')}) Tj ET`);
    } else {
      drawTextFieldBox(pageOps[pageIdx], f);
    }
    fields.push(f);
  };

  // =========================================================================
  // PAGE 1: SECTION A (Personal Information + Photo + Dropdowns) & SECTION B (Family)
  // =========================================================================
  drawSectionBanner(pageOps[0], 724, 'A', 'Personal Information', 'Legal identity, photo & dropdowns');

  addField(0, {
    id: 'g_passport_photo',
    section: 'Personal Information',
    label: 'PASSPORT PHOTO',
    semanticKey: 'passportPhoto',
    type: 'image',
    required: true,
    x: 472,
    y: 590,
    width: 86,
    height: 106
  });

  addField(0, {
    id: 'a_full_legal_name',
    section: 'Personal Information',
    label: "Applicant's Full Legal Name",
    semanticKey: 'fullName',
    type: 'text',
    required: true,
    x: 36,
    y: 668,
    width: 422,
    height: 20,
    fontSize: 9,
    maxLines: 1
  });

  addField(0, {
    id: 'a_first_name',
    section: 'Personal Information',
    label: 'Given / First Name',
    semanticKey: 'firstName',
    type: 'text',
    required: true,
    x: 36,
    y: 632,
    width: 134,
    height: 20,
    fontSize: 9,
    maxLines: 1
  });
  addField(0, {
    id: 'a_middle_name',
    section: 'Personal Information',
    label: 'Middle Name',
    semanticKey: 'middleName',
    type: 'text',
    required: false,
    x: 180,
    y: 632,
    width: 134,
    height: 20,
    fontSize: 9,
    maxLines: 1
  });
  addField(0, {
    id: 'a_last_name',
    section: 'Personal Information',
    label: 'Surname / Last Name',
    semanticKey: 'lastName',
    type: 'text',
    required: true,
    x: 324,
    y: 632,
    width: 134,
    height: 20,
    fontSize: 9,
    maxLines: 1
  });

  addField(0, {
    id: 'a_dob',
    section: 'Personal Information',
    label: 'Date of Birth (YYYY-MM-DD)',
    semanticKey: 'dob',
    type: 'date',
    required: true,
    x: 36,
    y: 594,
    width: 196,
    height: 20,
    fontSize: 9,
    maxLines: 1
  });
  addField(0, {
    id: 'a_place_of_birth',
    section: 'Personal Information',
    label: 'Birthplace (City / State / Country)',
    semanticKey: 'placeOfBirth',
    type: 'text',
    required: true,
    x: 242,
    y: 594,
    width: 216,
    height: 20,
    fontSize: 8.5,
    maxLines: 1
  });

  // Single-selection Dropdowns: Gender, Nationality, Marital Status
  addField(0, {
    id: 'a_gender',
    section: 'Personal Information',
    label: 'Gender',
    semanticKey: 'gender',
    type: 'dropdown',
    required: true,
    options: ['Male', 'Female', 'Other', 'Prefer not to say'],
    x: 36,
    y: 548,
    width: 170,
    height: 20,
    fontSize: 8.5
  });
  addField(0, {
    id: 'a_nationality',
    section: 'Personal Information',
    label: 'Nationality',
    semanticKey: 'nationality',
    type: 'dropdown',
    required: true,
    options: ['Indian', 'Other'],
    x: 216,
    y: 548,
    width: 152,
    height: 20,
    fontSize: 8.5
  });
  addField(0, {
    id: 'a_marital_status',
    section: 'Personal Information',
    label: 'Marital Status',
    semanticKey: 'maritalStatus',
    type: 'dropdown',
    required: false,
    options: ['Single', 'Married', 'Other', 'Prefer not to say'],
    x: 378,
    y: 548,
    width: 180,
    height: 20,
    fontSize: 8.5
  });

  // SECTION B — Family Information
  const yB = drawSectionBanner(pageOps[0], 516, 'B', 'Family Information', 'Parent & guardian details');
  const bRows = [
    [
      { id: 'b_father_name', label: "Father's Full Name", semanticKey: 'fatherName', required: true },
      { id: 'b_father_occupation', label: "Father's Occupation / Profession", semanticKey: 'fatherOccupation', required: true }
    ],
    [
      { id: 'b_father_phone', label: "Father's Contact Number", semanticKey: 'fatherPhone', required: true },
      { id: 'b_father_email', label: "Father's Email Address", semanticKey: 'fatherEmail', required: false }
    ],
    [
      { id: 'b_mother_name', label: "Mother's Full Name", semanticKey: 'motherName', required: true },
      { id: 'b_mother_occupation', label: "Mother's Occupation / Profession", semanticKey: 'motherOccupation', required: true }
    ],
    [
      { id: 'b_mother_phone', label: "Mother's Contact Number", semanticKey: 'motherPhone', required: true },
      { id: 'b_mother_email', label: "Mother's Email Address", semanticKey: 'motherEmail', required: false }
    ],
    [
      { id: 'b_guardian_name', label: 'Legal Guardian Full Name', semanticKey: 'guardianName', required: false },
      { id: 'b_guardian_relation', label: 'Relationship with Guardian', semanticKey: 'guardianRelation', required: false }
    ]
  ];
  let by1 = yB - 24;
  bRows.forEach(([left, right]) => {
    addField(0, { ...left, section: 'Family Information', type: 'text', x: 36, y: by1, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
    addField(0, { ...right, section: 'Family Information', type: 'text', x: 304, y: by1, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
    by1 -= 42;
  });

  // =========================================================================
  // PAGE 2: SECTION C (Contact Information) & SECTION D (Identity + Passport Radio)
  // =========================================================================
  const yC = drawSectionBanner(pageOps[1], 758, 'C', 'Contact Information', 'Communication & residential addresses');

  addField(1, { id: 'c_primary_phone', section: 'Contact Information', label: 'Applicant Primary Mobile / Phone', semanticKey: 'phone', type: 'text', required: true, x: 36, y: yC - 24, width: 168, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'c_alternate_phone', section: 'Contact Information', label: 'Secondary / Alternate Phone', semanticKey: 'alternatePhone', type: 'text', required: false, x: 214, y: yC - 24, width: 168, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'c_primary_email', section: 'Contact Information', label: 'Primary Personal Email', semanticKey: 'email', type: 'text', required: true, x: 392, y: yC - 24, width: 166, height: 20, fontSize: 8, maxLines: 1 });
  addField(1, { id: 'c_permanent_address', section: 'Contact Information', label: 'Permanent Home Street Address', semanticKey: 'permanentAddress', type: 'textarea', required: true, x: 36, y: yC - 78, width: 522, height: 34, fontSize: 8.5, maxLines: 2 });
  addField(1, { id: 'c_current_address', section: 'Contact Information', label: 'Current / Correspondence Residential Address', semanticKey: 'currentAddress', type: 'textarea', required: true, x: 36, y: yC - 130, width: 522, height: 34, fontSize: 8.5, maxLines: 2 });
  addField(1, { id: 'c_city', section: 'Contact Information', label: 'City / Town', semanticKey: 'city', type: 'text', required: true, x: 36, y: yC - 168, width: 168, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'c_district', section: 'Contact Information', label: 'Administrative District', semanticKey: 'district', type: 'text', required: true, x: 214, y: yC - 168, width: 168, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'c_state', section: 'Contact Information', label: 'State / Province', semanticKey: 'state', type: 'text', required: true, x: 392, y: yC - 168, width: 166, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'c_pin_code', section: 'Contact Information', label: 'Postal / PIN Code', semanticKey: 'zipCode', type: 'text', required: true, x: 36, y: yC - 206, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'c_country', section: 'Contact Information', label: 'Country of Residence', semanticKey: 'country', type: 'text', required: true, x: 304, y: yC - 206, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });

  const yD = drawSectionBanner(pageOps[1], yC - 232, 'D', 'Identity Information', 'Fictional demo values only');
  pageOps[1].push(`0.98 0.96 0.90 rg 36 ${yD - 22} 522 20 re f`);
  pageOps[1].push(`0.85 0.65 0.20 RG 0.6 w 36 ${yD - 22} 522 20 re S`);
  pageOps[1].push(`BT /F1 7.2 Tf 0.45 0.30 0.05 rg 44 ${yD - 14} Td (${escapePdfText('Notice: Only fictional demo identity numbers or explicitly user-approved values may populate Section D.')}) Tj ET`);

  const dStart = yD - 52;
  addField(1, { id: 'd_has_passport', section: 'Identity Information', label: 'Do you hold a valid passport?', semanticKey: 'hasPassport', type: 'radio', required: true, options: ['Yes', 'No'], x: 36, y: dStart, width: 254, height: 20 });
  addField(1, { id: 'd_passport_expiry', section: 'Identity Information', label: 'Passport Expiration Date (YYYY-MM-DD)', semanticKey: 'passportExpiryDate', type: 'date', required: false, x: 304, y: dStart, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'd_aadhaar', section: 'Identity Information', label: 'Aadhaar / National UID (12 Digits)', semanticKey: 'aadhaarNumber', sensitive: true, type: 'text', required: false, x: 36, y: dStart - 40, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'd_pan', section: 'Identity Information', label: 'Permanent Account Number (PAN)', semanticKey: 'panNumber', sensitive: true, type: 'text', required: false, x: 304, y: dStart - 40, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'd_passport_number', section: 'Identity Information', label: 'International Passport Number', semanticKey: 'passportNumber', sensitive: true, type: 'text', required: false, x: 36, y: dStart - 80, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(1, { id: 'd_other_identity', section: 'Identity Information', label: 'Other Identity Reference (Birth Reg. No.)', semanticKey: 'birthRegNumber', sensitive: true, type: 'text', required: false, x: 304, y: dStart - 80, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });

  // =========================================================================
  // PAGE 3: SECTION E (Education + Highest Qual Dropdown) & SECTION F (Career + Status/Exp)
  // =========================================================================
  const yE = drawSectionBanner(pageOps[2], 758, 'E', 'Education History', 'Academics & Highest Qualification');

  addField(2, { id: 'e_class10_school', section: 'Education', label: 'Class 10 School / High School Name', semanticKey: 'class10School', type: 'text', required: true, x: 36, y: yE - 24, width: 214, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_class10_board', section: 'Education', label: 'Class 10 Board', semanticKey: 'class10Board', type: 'text', required: true, x: 258, y: yE - 24, width: 96, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_class10_year', section: 'Education', label: 'Class 10 Year', semanticKey: 'class10Year', type: 'text', required: true, x: 362, y: yE - 24, width: 72, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_class10_percentage', section: 'Education', label: 'Class 10 Percentage', semanticKey: 'class10Percentage', type: 'text', required: true, x: 442, y: yE - 24, width: 116, height: 18, fontSize: 8, maxLines: 1 });

  addField(2, { id: 'e_class12_school', section: 'Education', label: 'Class 12 / Senior Secondary School Name', semanticKey: 'class12School', type: 'text', required: true, x: 36, y: yE - 60, width: 214, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_class12_board', section: 'Education', label: 'Class 12 Board', semanticKey: 'class12Board', type: 'text', required: true, x: 258, y: yE - 60, width: 96, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_class12_year', section: 'Education', label: 'Class 12 Year', semanticKey: 'class12Year', type: 'text', required: true, x: 362, y: yE - 60, width: 72, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_class12_percentage', section: 'Education', label: 'Class 12 Percentage', semanticKey: 'class12Percentage', type: 'text', required: true, x: 442, y: yE - 60, width: 116, height: 18, fontSize: 8, maxLines: 1 });

  addField(2, { id: 'e_highest_qual', section: 'Education', label: 'Highest Academic Qualification Completed / Pursuing', semanticKey: 'highestQualification', type: 'dropdown', required: true, options: ['High School', 'Diploma', "Bachelor's Degree", "Master's Degree", 'Doctorate'], x: 36, y: yE - 98, width: 266, height: 20, fontSize: 8.5 });
  addField(2, { id: 'e_college', section: 'Education', label: 'Undergraduate College / University Name', semanticKey: 'collegeName', type: 'text', required: true, x: 312, y: yE - 98, width: 246, height: 20, fontSize: 8, maxLines: 1 });

  addField(2, { id: 'e_degree', section: 'Education', label: 'Degree Program', semanticKey: 'degreeName', type: 'text', required: true, x: 36, y: yE - 144, width: 170, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_branch', section: 'Education', label: 'Engineering Branch / Major', semanticKey: 'branch', type: 'text', required: true, x: 214, y: yE - 144, width: 170, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_cgpa', section: 'Education', label: 'Cumulative CGPA / %', semanticKey: 'cgpa', type: 'text', required: true, x: 392, y: yE - 144, width: 96, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'e_grad_year', section: 'Education', label: 'Grad Year', semanticKey: 'graduationYear', type: 'text', required: true, x: 494, y: yE - 144, width: 64, height: 18, fontSize: 8, maxLines: 1 });

  addField(2, { id: 'e_sem_marks', section: 'Education', label: 'Semester-Wise Academic Performance (SGPA / Credits Sem 1 to 6)', semanticKey: 'semesterMarks', type: 'textarea', required: true, x: 36, y: yE - 194, width: 522, height: 32, fontSize: 8, maxLines: 2 });

  const yF = drawSectionBanner(pageOps[2], yE - 216, 'F', 'Professional Information', 'Experience, status & career profile');
  addField(2, { id: 'f_employment_status', section: 'Professional Information', label: 'Current Occupation / Employment Status', semanticKey: 'employmentStatus', type: 'dropdown', required: true, options: ['Student', 'Employed', 'Unemployed', 'Self-employed'], x: 36, y: yF - 26, width: 254, height: 20, fontSize: 8.5 });
  addField(2, { id: 'f_has_work_exp', section: 'Professional Information', label: 'Do you have previous work experience?', semanticKey: 'hasWorkExperience', type: 'radio', required: true, options: ['Yes', 'No'], x: 304, y: yF - 26, width: 254, height: 20 });

  addField(2, { id: 'f_headline', section: 'Professional Information', label: 'Professional Headline / Career Objective', semanticKey: 'headline', type: 'text', required: true, x: 36, y: yF - 74, width: 522, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'f_bio', section: 'Professional Information', label: 'Candidate Biography / Executive Summary', semanticKey: 'bio', type: 'textarea', required: true, x: 36, y: yF - 122, width: 522, height: 32, fontSize: 7.8, maxLines: 3 });
  addField(2, { id: 'f_internship', section: 'Professional Information', label: 'Industry Internship Details (Organization, Role & Duration)', semanticKey: 'internshipDetails', type: 'textarea', required: false, x: 36, y: yF - 168, width: 522, height: 28, fontSize: 7.8, maxLines: 2 });
  addField(2, { id: 'f_work_exp', section: 'Professional Information', label: 'Additional Work / Campus Experience', semanticKey: 'workExperience', type: 'textarea', required: false, x: 36, y: yF - 214, width: 522, height: 28, fontSize: 7.8, maxLines: 2 });
  addField(2, { id: 'f_certifications', section: 'Professional Information', label: 'Verified Certifications & Licenses', semanticKey: 'certifications', type: 'textarea', required: false, x: 36, y: yF - 258, width: 522, height: 26, fontSize: 7.8, maxLines: 2 });
  addField(2, { id: 'f_linkedin', section: 'Professional Information', label: 'LinkedIn Profile URL', semanticKey: 'linkedin', type: 'text', required: false, x: 36, y: yF - 294, width: 254, height: 18, fontSize: 8, maxLines: 1 });
  addField(2, { id: 'f_portfolio', section: 'Professional Information', label: 'Personal Portfolio / Website URL', semanticKey: 'portfolio', type: 'text', required: false, x: 304, y: yF - 294, width: 254, height: 18, fontSize: 8, maxLines: 1 });

  // =========================================================================
  // PAGE 4: SECTION S — SKILLS, INTERESTS, LANGUAGES, PREFERENCES & AVAILABILITY
  // =========================================================================
  const yS = drawSectionBanner(pageOps[3], 758, 'S', 'Competencies, Interests & Work Preferences', 'Dropdowns, radio options & multi-checkboxes');

  // 1. Technical Skills (Multi-Select Checkbox) — includes JavaScript vs Java, SQL vs PostgreSQL test!
  addField(3, {
    id: 's_tech_skills_multi',
    section: 'Professional Information',
    label: 'Technical Skills',
    semanticKey: 'techSkillsMulti',
    type: 'checkbox',
    multiSelect: true,
    required: true,
    cols: 4,
    options: ['Python', 'Java', 'C++', 'JavaScript', 'HTML', 'CSS', 'SQL'],
    x: 36,
    y: yS - 46,
    width: 522,
    height: 34
  });
  addField(3, {
    id: 'f_skills',
    section: 'Professional Information',
    label: 'Additional Technical Skills & Frameworks (Summary)',
    semanticKey: 'skills',
    type: 'textarea',
    required: false,
    x: 36,
    y: yS - 94,
    width: 522,
    height: 26,
    fontSize: 7.8,
    maxLines: 2
  });

  // 2. Areas of Interest (Multi-Select Checkbox)
  addField(3, {
    id: 's_areas_of_interest',
    section: 'Professional Information',
    label: 'Areas of Interest',
    semanticKey: 'areasOfInterest',
    type: 'checkbox',
    multiSelect: true,
    required: false,
    cols: 3,
    options: ['Web Development', 'AI & Machine Learning', 'Data Science', 'Cybersecurity', 'Cloud Computing', 'App Development'],
    x: 36,
    y: yS - 148,
    width: 522,
    height: 36
  });

  // 3. Languages Known (Multi-Select Checkbox: English / Hindi / Other)
  addField(3, {
    id: 's_languages_known',
    section: 'Personal Information',
    label: 'Languages Known',
    semanticKey: 'languagesKnown',
    type: 'checkbox',
    multiSelect: true,
    required: true,
    cols: 3,
    options: ['English', 'Hindi', 'Other'],
    x: 36,
    y: yS - 188,
    width: 522,
    height: 22
  });

  // 4. Preferred Internship Departments (Multi-Select Checkbox)
  addField(3, {
    id: 's_preferred_departments',
    section: 'Professional Information',
    label: 'Preferred Internship Departments',
    semanticKey: 'preferredDepartments',
    type: 'checkbox',
    multiSelect: true,
    required: false,
    cols: 3,
    options: ['Engineering', 'IT', 'Marketing', 'Research', 'Human Resources', 'Management'],
    x: 36,
    y: yS - 244,
    width: 522,
    height: 36
  });

  // 5. Work Mode Dropdown + Relocation & Different City Radios + Availability Radio
  addField(3, {
    id: 's_preferred_work_mode',
    section: 'Professional Information',
    label: 'Preferred Work Mode',
    semanticKey: 'preferredWorkMode',
    type: 'dropdown',
    required: false,
    options: ['On-site', 'Hybrid', 'Remote'],
    x: 36,
    y: yS - 288,
    width: 254,
    height: 20,
    fontSize: 8.5
  });
  addField(3, {
    id: 's_willing_diff_city',
    section: 'Professional Information',
    label: 'Willing to work in a different city?',
    semanticKey: 'willingDifferentCity',
    type: 'radio',
    required: false,
    options: ['Yes', 'No'],
    x: 304,
    y: yS - 288,
    width: 254,
    height: 20
  });

  addField(3, {
    id: 's_willing_relocate',
    section: 'Professional Information',
    label: 'Willing to relocate for role / study?',
    semanticKey: 'willingToRelocate',
    type: 'radio',
    required: true,
    options: ['Yes', 'No', 'Maybe'],
    x: 36,
    y: yS - 340,
    width: 522,
    height: 22
  });

  addField(3, {
    id: 's_internship_availability',
    section: 'Professional Information',
    label: 'Availability for internship / joining',
    semanticKey: 'internshipAvailability',
    type: 'radio',
    required: true,
    options: ['Immediate', 'Within 1 month', 'Within 3 months', 'Not available'],
    x: 36,
    y: yS - 384,
    width: 522,
    height: 22
  });

  // =========================================================================
  // PAGE 5: SECTION G (Documents Available + Checklist) & SECTION H (Declaration)
  // =========================================================================
  const yG = drawSectionBanner(pageOps[4], 758, 'G', 'Supporting Document Attachments', 'Verify documents stored in Vault');

  // Multi-selection Documents Available (7 required document types)
  addField(4, {
    id: 'g_documents_available_multi',
    section: 'Attachments',
    label: 'Documents Available',
    semanticKey: 'documentsAvailableMulti',
    type: 'checkbox',
    multiSelect: true,
    required: true,
    cols: 2,
    options: [
      'Birth Certificate',
      'Identity Proof',
      'Class 10 Marksheet',
      'Class 12 Marksheet',
      'College ID',
      'Resume',
      'Internship Certificate'
    ],
    x: 36,
    y: yG - 84,
    width: 522,
    height: 70
  });

  // Additional attachment checkboxes from Section 2
  addField(4, { id: 'g_att_photo', section: 'Attachments', label: 'Passport-size photograph', semanticKey: 'attPhoto', type: 'checkbox', multiSelect: true, required: true, cols: 1, options: ['Attached'], x: 36, y: yG - 120, width: 168, height: 18 });
  addField(4, { id: 'g_att_semesters', section: 'Attachments', label: 'Semester marksheets (Sem 1-6)', semanticKey: 'attSemesters', type: 'checkbox', multiSelect: true, required: true, cols: 1, options: ['Attached'], x: 214, y: yG - 120, width: 168, height: 18 });
  addField(4, { id: 'g_att_degree', section: 'Attachments', label: 'Degree certificate', semanticKey: 'attDegree', type: 'checkbox', multiSelect: true, required: true, cols: 1, options: ['Attached'], x: 392, y: yG - 120, width: 166, height: 18 });

  addField(4, { id: 'g_att_other', section: 'Attachments', label: 'Other supporting documents', semanticKey: 'attOther', type: 'checkbox', multiSelect: true, required: false, cols: 1, options: ['Attached'], x: 36, y: yG - 156, width: 168, height: 18 });
  addField(4, { id: 'g_supporting_list', section: 'Attachments', label: 'Supporting Filenames / Notes (Optional)', semanticKey: 'attachmentsSummary', type: 'text', required: false, x: 214, y: yG - 156, width: 344, height: 18, fontSize: 7.5, maxLines: 1 });

  // SECTION H — Disclosures & Declaration
  const yH = drawSectionBanner(pageOps[4], yG - 180, 'H', 'Applicant Disclosures & Declaration', 'Required confirmation & signature');

  addField(4, { id: 'h_preferred_intake', section: 'Declaration', label: 'Preferred Academic Term / Intake (e.g. Fall 2026)', semanticKey: 'preferredIntake', type: 'text', required: true, x: 36, y: yH - 26, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });
  addField(4, { id: 'h_hostel_needed', section: 'Declaration', label: 'On-Campus Hostel Accommodation Needed?', semanticKey: 'hostelNeeded', type: 'radio', required: true, options: ['Yes', 'No'], x: 304, y: yH - 26, width: 254, height: 20 });
  addField(4, { id: 'h_statement_note', section: 'Declaration', label: 'Brief Statement of Purpose / Scholarship Note', semanticKey: 'statementNote', type: 'textarea', required: false, x: 36, y: yH - 78, width: 522, height: 34, fontSize: 8, maxLines: 2 });

  const declTextY = yH - 104;
  pageOps[4].push(`0.96 0.97 0.99 rg 36 ${declTextY} 522 22 re f`);
  pageOps[4].push(`BT /F1 7.5 Tf 0.22 0.26 0.34 rg 42 ${declTextY + 8} Td (${escapePdfText('Declaration: I certify that all statements, academic records, and sample demo attachments in this application are true and complete.')}) Tj ET`);

  addField(4, { id: 'h_declaration_agreed', section: 'Declaration', label: 'Applicant Declaration Confirmation', semanticKey: 'declarationAgreed', type: 'checkbox', multiSelect: false, required: true, cols: 1, options: ['I agree and confirm'], x: 36, y: declTextY - 34, width: 254, height: 20 });
  addField(4, { id: 'h_applicant_name', section: 'Declaration', label: 'Applicant Full Name (Repeated Confirmation)', semanticKey: 'fullName', type: 'text', required: true, x: 304, y: declTextY - 34, width: 254, height: 20, fontSize: 8.5, maxLines: 1 });

  addField(4, { id: 'h_declaration_date', section: 'Declaration', label: 'Declaration Date (YYYY-MM-DD)', semanticKey: 'declarationDate', type: 'date', required: true, x: 36, y: declTextY - 82, width: 200, height: 22, fontSize: 8.5, maxLines: 1 });
  addField(4, { id: 'h_signature', section: 'Declaration', label: 'Applicant Signature', semanticKey: 'signature', type: 'signature', required: true, x: 248, y: declTextY - 94, width: 310, height: 36, fontSize: 11 });

  // Assemble 5-page PDF 1.4:
  // 1=Catalog, 2=Pages, 3..7=Pages 1..5, 8=F1, 9=F2, 10=F3, 11..15=Content streams
  const streams = pageOps.map(ops => ops.join('\n'));
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R 6 0 R 7 0 R] /Count 5 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 8 0 R /F2 9 0 R /F3 10 0 R >> >> /Contents 11 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 8 0 R /F2 9 0 R /F3 10 0 R >> >> /Contents 12 0 R >>\nendobj\n',
    '5 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 8 0 R /F2 9 0 R /F3 10 0 R >> >> /Contents 13 0 R >>\nendobj\n',
    '6 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 8 0 R /F2 9 0 R /F3 10 0 R >> >> /Contents 14 0 R >>\nendobj\n',
    '7 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 8 0 R /F2 9 0 R /F3 10 0 R >> >> /Contents 15 0 R >>\nendobj\n',
    '8 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '9 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    '10 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>\nendobj\n',
    `11 0 obj\n<< /Length ${streams[0].length} >>\nstream\n${streams[0]}\nendstream\nendobj\n`,
    `12 0 obj\n<< /Length ${streams[1].length} >>\nstream\n${streams[1]}\nendstream\nendobj\n`,
    `13 0 obj\n<< /Length ${streams[2].length} >>\nstream\n${streams[2]}\nendstream\nendobj\n`,
    `14 0 obj\n<< /Length ${streams[3].length} >>\nstream\n${streams[3]}\nendstream\nendobj\n`,
    `15 0 obj\n<< /Length ${streams[4].length} >>\nstream\n${streams[4]}\nendstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const pdfBytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    pdfBytes[i] = pdf.charCodeAt(i) & 0xff;
  }

  const blueprint = {
    id: DEMO_FORM_ID,
    name: DEMO_FORM_FILENAME,
    title: DEMO_FORM_TITLE,
    institution: DEMO_FORM_INSTITUTION,
    watermark: DEMO_FORM_WATERMARK,
    pages: totalPages,
    sections: [
      'Personal Information',
      'Family Information',
      'Contact Information',
      'Identity Information',
      'Education',
      'Professional Information',
      'Attachments',
      'Declaration'
    ],
    fields
  };

  return { blueprint, pdfBytes, fields };
}

export function getDemoApplicationFormMetadata(sizeBytes) {
  return {
    id: DEMO_FORM_ID,
    name: DEMO_FORM_FILENAME,
    title: DEMO_FORM_TITLE,
    institution: DEMO_FORM_INSTITUTION,
    pages: 5,
    fileType: 'pdf',
    fileSize: `${Math.max(1, Math.round(sizeBytes / 1024))} KB`,
    watermark: DEMO_FORM_WATERMARK
  };
}
