/**
 * Complete Fictional Demo Identity Dataset for Classroom Demonstrations
 *
 * Profile Name: "Checkmate AI Demo Profile"
 * Fictional Persona: Aarav Deshmukh (Final-Year B.Tech CS Student)
 * Includes all 10 Profile Sections and 22 connected SAMPLE — NOT VALID documents.
 */

export const DEMO_PROFILE_ID = 'profile-demo-applyiq';
export const DEMO_PROFILE_NAME = 'Checkmate AI Demo Profile';

export function createDemoProfileData() {
  const profile = {
    personal: {
      fullName: 'Aarav Deshmukh',
      preferredName: 'Aarav',
      dob: '2004-05-18',
      gender: 'Male',
      nationality: 'Indian',
      placeOfBirth: 'Pune, Maharashtra, India',
      pronouns: 'he/him',
      headline: 'Final-Year B.Tech Computer Science Student & Full-Stack Engineering Intern',
      bio: 'Final-year Computer Science and Engineering undergraduate at Northstar Institute of Technology (Class of 2026) with a 9.14 CGPA (87.8%). Experienced in React, TypeScript, Node.js, Python, and cloud-native web applications through industry internships and academic research.'
    },
    family: {
      fatherName: 'Rohan Deshmukh',
      fatherDob: '1974-09-12',
      fatherPhone: '+91 98200 00101',
      fatherEmail: 'rohan.deshmukh.demo@checkmateai.example',
      fatherOccupation: 'Senior Civil Engineer (Demo)',
      motherName: 'Meera Deshmukh',
      motherDob: '1977-03-25',
      motherPhone: '+91 98200 00102',
      motherEmail: 'meera.deshmukh.demo@checkmateai.example',
      motherOccupation: 'Mathematics Educator (Demo)',
      guardianName: 'Rohan Deshmukh',
      guardianRelation: 'Father',
      guardianPhone: '+91 98200 00101',
      guardianEmail: 'rohan.deshmukh.demo@checkmateai.example'
    },
    contact: {
      email: 'aarav.deshmukh.demo@checkmateai.example',
      secondaryEmail: 'aarav.d2026@northstar-edu.example',
      phone: '+91 98200 00142',
      alternatePhone: '+91 98200 00143',
      preferredContact: 'Email',
      linkedin: 'https://linkedin.com/in/aarav-deshmukh-demo',
      portfolio: 'https://aaravdeshmukh.demo.dev',
      github: 'https://github.com/aarav-deshmukh-demo'
    },
    address: {
      street: 'Flat 402, Silver Oak Residency, MG Road',
      suite: 'Sector 14, Vashi',
      city: 'Navi Mumbai',
      district: 'Thane',
      state: 'Maharashtra',
      zipCode: '400703',
      country: 'India',
      permanentStreet: '18, Gulmohar Enclave, Kothrud',
      permanentCity: 'Pune',
      permanentDistrict: 'Pune',
      permanentState: 'Maharashtra',
      permanentZipCode: '411038',
      permanentCountry: 'India',
      sameAsCurrent: false
    },
    identity: {
      aadhaarNumber: '0000 9999 4019',
      panNumber: 'DEMO00142X',
      passportNumber: 'DEMO-P-014200',
      passportIssueDate: '2024-06-15',
      passportExpiryDate: '2034-06-14',
      birthRegNumber: 'DEMO-BC-2004-0091'
    },
    education: [
      {
        id: 'edu-demo-btech',
        institution: 'Northstar Institute of Technology',
        degree: 'Bachelor of Technology (B.Tech)',
        major: 'Computer Science and Engineering',
        graduationYear: '2026',
        gpa: '9.14 / 10.0 CGPA (87.8%)',
        honors: "Dean's Merit List (Semesters 1–6) • Sem 1: 8.85, Sem 2: 9.02, Sem 3: 9.18, Sem 4: 9.24, Sem 5: 9.15, Sem 6: 9.40",
        sourceDocId: 'demo-doc-degree-cert',
        sourceDocName: '17_BTech_Degree_Certificate_SAMPLE.pdf',
        documents: {
          degreeCertificate: {
            docId: 'demo-doc-degree-cert',
            name: '17_BTech_Degree_Certificate_SAMPLE.pdf',
            fileType: 'pdf',
            fileSize: '3 KB',
            uploadDate: 'Nov 20, 2026',
            status: 'verified'
          },
          marksheet: {
            docId: 'demo-doc-sem6-marksheet',
            name: '16_BTech_Semester_6_Marksheet_SAMPLE.pdf',
            fileType: 'pdf',
            fileSize: '4 KB',
            uploadDate: 'Nov 20, 2026',
            status: 'verified'
          },
          additional: [
            { docId: 'demo-doc-college-id', name: '10_College_Student_ID_Card_SAMPLE.png', fileType: 'png', fileSize: '48 KB', uploadDate: 'Nov 20, 2026', status: 'verified' },
            { docId: 'demo-doc-sem1-marksheet', name: '11_BTech_Semester_1_Marksheet_SAMPLE.pdf', fileType: 'pdf', fileSize: '4 KB', uploadDate: 'Nov 20, 2026', status: 'verified' },
            { docId: 'demo-doc-sem2-marksheet', name: '12_BTech_Semester_2_Marksheet_SAMPLE.pdf', fileType: 'pdf', fileSize: '4 KB', uploadDate: 'Nov 20, 2026', status: 'verified' },
            { docId: 'demo-doc-sem3-marksheet', name: '13_BTech_Semester_3_Marksheet_SAMPLE.pdf', fileType: 'pdf', fileSize: '4 KB', uploadDate: 'Nov 20, 2026', status: 'verified' },
            { docId: 'demo-doc-sem4-marksheet', name: '14_BTech_Semester_4_Marksheet_SAMPLE.pdf', fileType: 'pdf', fileSize: '4 KB', uploadDate: 'Nov 20, 2026', status: 'verified' },
            { docId: 'demo-doc-sem5-marksheet', name: '15_BTech_Semester_5_Marksheet_SAMPLE.pdf', fileType: 'pdf', fileSize: '4 KB', uploadDate: 'Nov 20, 2026', status: 'verified' }
          ]
        }
      },
      {
        id: 'edu-demo-class12',
        institution: 'Horizon Senior Secondary Academy, Pune',
        degree: 'Class 12 (Higher Secondary Certificate - CBSE)',
        major: 'Science (Physics, Chemistry, Mathematics, Computer Science)',
        graduationYear: '2022',
        gpa: '95.4% (477 / 500)',
        honors: 'Subject Topper in Computer Science (99/100)',
        sourceDocId: 'demo-doc-class12-marksheet',
        sourceDocName: '08_Class_12_Marksheet_SAMPLE.pdf',
        documents: {
          degreeCertificate: {
            docId: 'demo-doc-class12-passing',
            name: '09_Class_12_Passing_Certificate_SAMPLE.pdf',
            fileType: 'pdf',
            fileSize: '3 KB',
            uploadDate: 'Nov 18, 2026',
            status: 'verified'
          },
          marksheet: {
            docId: 'demo-doc-class12-marksheet',
            name: '08_Class_12_Marksheet_SAMPLE.pdf',
            fileType: 'pdf',
            fileSize: '4 KB',
            uploadDate: 'Nov 18, 2026',
            status: 'verified'
          },
          additional: []
        }
      },
      {
        id: 'edu-demo-class10',
        institution: 'Horizon Public School, Pune',
        degree: 'Class 10 (Secondary School Certificate - CBSE)',
        major: 'General Academic Curriculum',
        graduationYear: '2020',
        gpa: '94.8% (474 / 500)',
        honors: 'Certificate of Merit in Mathematics & Science',
        sourceDocId: 'demo-doc-class10-marksheet',
        sourceDocName: '06_Class_10_Marksheet_SAMPLE.pdf',
        documents: {
          degreeCertificate: {
            docId: 'demo-doc-class10-passing',
            name: '07_Class_10_Passing_Certificate_SAMPLE.pdf',
            fileType: 'pdf',
            fileSize: '3 KB',
            uploadDate: 'Nov 18, 2026',
            status: 'verified'
          },
          marksheet: {
            docId: 'demo-doc-class10-marksheet',
            name: '06_Class_10_Marksheet_SAMPLE.pdf',
            fileType: 'pdf',
            fileSize: '4 KB',
            uploadDate: 'Nov 18, 2026',
            status: 'verified'
          },
          additional: []
        }
      }
    ],
    employment: [
      {
        id: 'emp-demo-1',
        company: 'CloudBridge Software Labs Pvt. Ltd.',
        title: 'Software Engineering Intern',
        location: 'Pune, Maharashtra (Hybrid)',
        startDate: '2025-05',
        endDate: '2025-08',
        current: false,
        description: 'Developed responsive React analytics dashboards, Node.js REST microservices, and automated integration tests reducing API latency by 28%.',
        sourceDocId: 'demo-doc-internship-cert',
        sourceDocName: '19_Internship_Certificate_CloudBridge_SAMPLE.pdf'
      },
      {
        id: 'emp-demo-2',
        company: 'Northstar Innovation Cell',
        title: 'Student Full-Stack Developer',
        location: 'Navi Mumbai, India',
        startDate: '2024-01',
        endDate: '2025-04',
        current: false,
        description: 'Built campus hackathon registration portals and automated transcript parser prototypes using React, Python, and PostgreSQL.',
        sourceDocId: 'demo-doc-resume',
        sourceDocName: '18_Aarav_Deshmukh_Resume_SAMPLE.pdf'
      }
    ],
    skills: [
      'React',
      'TypeScript',
      'JavaScript',
      'Node.js',
      'Python',
      'PostgreSQL',
      'REST APIs',
      'Tailwind CSS',
      'Git & GitHub',
      'Docker',
      'Data Structures & Algorithms'
    ],
    certifications: [
      'Full-Stack Web Engineering Certificate (OpenLearn Academy, 2024)',
      'Python for Data Science & AI Certificate (2024)'
    ],
    emergencyContacts: [
      {
        id: 'emg-demo-1',
        name: 'Rohan Deshmukh',
        relationship: 'Father',
        phone: '+91 98200 00101',
        email: 'rohan.deshmukh.demo@checkmateai.example',
        address: 'Flat 402, Silver Oak Residency, Sector 14, Vashi, Navi Mumbai 400703'
      },
      {
        id: 'emg-demo-2',
        name: 'Meera Deshmukh',
        relationship: 'Mother',
        phone: '+91 98200 00102',
        email: 'meera.deshmukh.demo@checkmateai.example',
        address: '18, Gulmohar Enclave, Kothrud, Pune 411038'
      }
    ],
    other: {
      languagesKnown: ['English', 'Hindi', 'Marathi'],
      bankName: 'Northstar Demo Bank (Sample)',
      bankAccountNumber: 'DEMO-ACC-00014289',
      ifscCode: 'DEMO0000142',
      accountHolderName: 'Aarav Deshmukh',
      additionalNotes:
        'Checkmate AI Demo Profile (SAMPLE DATA). Semester SGPA summary: Sem 1 (8.85), Sem 2 (9.02), Sem 3 (9.18), Sem 4 (9.24), Sem 5 (9.15), Sem 6 (9.40). Overall CGPA: 9.14 / 10.0.'
    },
    additionalNotes:
      'Checkmate AI Demo Profile (SAMPLE DATA). Semester SGPA summary: Sem 1 (8.85), Sem 2 (9.02), Sem 3 (9.18), Sem 4 (9.24), Sem 5 (9.15), Sem 6 (9.40). Overall CGPA: 9.14 / 10.0.',
    sourceDocLinks: {
      personal_fullName: { docId: 'demo-doc-birth-cert', docName: '01_Birth_Certificate_Aarav_Deshmukh_SAMPLE.pdf', linkedAt: 1763600000000 },
      personal_dob: { docId: 'demo-doc-birth-cert', docName: '01_Birth_Certificate_Aarav_Deshmukh_SAMPLE.pdf', linkedAt: 1763600000000 },
      personal_placeOfBirth: { docId: 'demo-doc-birth-cert', docName: '01_Birth_Certificate_Aarav_Deshmukh_SAMPLE.pdf', linkedAt: 1763600000000 },
      personal_nationality: { docId: 'demo-doc-passport', docName: '04_Passport_SAMPLE.pdf', linkedAt: 1763600000000 },
      family_fatherName: { docId: 'demo-doc-birth-cert', docName: '01_Birth_Certificate_Aarav_Deshmukh_SAMPLE.pdf', linkedAt: 1763600000000 },
      family_motherName: { docId: 'demo-doc-birth-cert', docName: '01_Birth_Certificate_Aarav_Deshmukh_SAMPLE.pdf', linkedAt: 1763600000000 },
      identity_birthRegNumber: { docId: 'demo-doc-birth-cert', docName: '01_Birth_Certificate_Aarav_Deshmukh_SAMPLE.pdf', linkedAt: 1763600000000 },
      identity_aadhaarNumber: { docId: 'demo-doc-aadhaar', docName: '02_Aadhaar_Card_SAMPLE.png', linkedAt: 1763600000000 },
      identity_panNumber: { docId: 'demo-doc-pan', docName: '03_PAN_Card_SAMPLE.png', linkedAt: 1763600000000 },
      identity_passportNumber: { docId: 'demo-doc-passport', docName: '04_Passport_SAMPLE.pdf', linkedAt: 1763600000000 },
      personal_headline: { docId: 'demo-doc-resume', docName: '18_Aarav_Deshmukh_Resume_SAMPLE.pdf', linkedAt: 1763600000000 },
      contact_email: { docId: 'demo-doc-resume', docName: '18_Aarav_Deshmukh_Resume_SAMPLE.pdf', linkedAt: 1763600000000 },
      contact_phone: { docId: 'demo-doc-resume', docName: '18_Aarav_Deshmukh_Resume_SAMPLE.pdf', linkedAt: 1763600000000 },
      address_street: { docId: 'demo-doc-address-proof', docName: '05_Address_Proof_Utility_Bill_SAMPLE.pdf', linkedAt: 1763600000000 },
      address_city: { docId: 'demo-doc-address-proof', docName: '05_Address_Proof_Utility_Bill_SAMPLE.pdf', linkedAt: 1763600000000 },
      address_zipCode: { docId: 'demo-doc-address-proof', docName: '05_Address_Proof_Utility_Bill_SAMPLE.pdf', linkedAt: 1763600000000 }
    }
  };

  const documents = [
    {
      id: 'demo-doc-birth-cert',
      profileId: DEMO_PROFILE_ID,
      name: '01_Birth_Certificate_Aarav_Deshmukh_SAMPLE.pdf',
      category: 'Identity & Citizenship',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 15, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Birth registration details (Name, DOB 18 May 2004, Pune, parents Rohan & Meera Deshmukh).'
    },
    {
      id: 'demo-doc-aadhaar',
      profileId: DEMO_PROFILE_ID,
      name: '02_Aadhaar_Card_SAMPLE.png',
      category: 'Identity & Citizenship',
      fileType: 'png',
      fileSize: '46 KB',
      uploadDate: 'Nov 15, 2026',
      status: 'ready',
      fieldsExtracted: 7,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Mock Aadhaar card with fictional ID 0000 9999 4019, address & Thane district.'
    },
    {
      id: 'demo-doc-pan',
      profileId: DEMO_PROFILE_ID,
      name: '03_PAN_Card_SAMPLE.png',
      category: 'Identity & Citizenship',
      fileType: 'png',
      fileSize: '42 KB',
      uploadDate: 'Nov 15, 2026',
      status: 'verified',
      fieldsExtracted: 4,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Mock PAN card with fictional identifier DEMO00142X.'
    },
    {
      id: 'demo-doc-passport',
      profileId: DEMO_PROFILE_ID,
      name: '04_Passport_SAMPLE.pdf',
      category: 'Identity & Citizenship',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 16, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Mock international passport record (DEMO-P-014200, Pune, India).'
    },
    {
      id: 'demo-doc-address-proof',
      profileId: DEMO_PROFILE_ID,
      name: '05_Address_Proof_Utility_Bill_SAMPLE.pdf',
      category: 'Housing & Reference',
      fileType: 'pdf',
      fileSize: '3 KB',
      uploadDate: 'Nov 16, 2026',
      status: 'verified',
      fieldsExtracted: 7,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Residential address proof for Navi Mumbai 400703.'
    },
    {
      id: 'demo-doc-class10-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '06_Class_10_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 18, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-class10',
      educationInstitution: 'Horizon Public School, Pune',
      educationDegree: 'Class 10 (Secondary School Certificate - CBSE)',
      docRole: 'marksheet',
      docRoleLabel: 'Official Marksheet / Academic Transcript',
      summary: 'SAMPLE — NOT VALID: Class 10 CBSE statement of marks (94.8% aggregate, 474/500).'
    },
    {
      id: 'demo-doc-class10-passing',
      profileId: DEMO_PROFILE_ID,
      name: '07_Class_10_Passing_Certificate_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '3 KB',
      uploadDate: 'Nov 18, 2026',
      status: 'verified',
      fieldsExtracted: 6,
      hasFileBlob: true,
      educationId: 'edu-demo-class10',
      educationInstitution: 'Horizon Public School, Pune',
      educationDegree: 'Class 10 (Secondary School Certificate - CBSE)',
      docRole: 'degreeCertificate',
      docRoleLabel: 'Degree Certificate',
      summary: 'SAMPLE — NOT VALID: Class 10 CBSE Passing Certificate (March 2020).'
    },
    {
      id: 'demo-doc-class12-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '08_Class_12_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 18, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-class12',
      educationInstitution: 'Horizon Senior Secondary Academy, Pune',
      educationDegree: 'Class 12 (Higher Secondary Certificate - CBSE)',
      docRole: 'marksheet',
      docRoleLabel: 'Official Marksheet / Academic Transcript',
      summary: 'SAMPLE — NOT VALID: Class 12 CBSE PCM + Computer Science marksheet (95.4% aggregate).'
    },
    {
      id: 'demo-doc-class12-passing',
      profileId: DEMO_PROFILE_ID,
      name: '09_Class_12_Passing_Certificate_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '3 KB',
      uploadDate: 'Nov 18, 2026',
      status: 'verified',
      fieldsExtracted: 5,
      hasFileBlob: true,
      educationId: 'edu-demo-class12',
      educationInstitution: 'Horizon Senior Secondary Academy, Pune',
      educationDegree: 'Class 12 (Higher Secondary Certificate - CBSE)',
      docRole: 'degreeCertificate',
      docRoleLabel: 'Degree Certificate',
      summary: 'SAMPLE — NOT VALID: Class 12 CBSE Passing Certificate (May 2022).'
    },
    {
      id: 'demo-doc-college-id',
      profileId: DEMO_PROFILE_ID,
      name: '10_College_Student_ID_Card_SAMPLE.png',
      category: 'Education & Academics',
      fileType: 'png',
      fileSize: '48 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 6,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'additional',
      docRoleLabel: 'Additional Education Document',
      summary: 'SAMPLE — NOT VALID: Student ID card for Northstar Institute of Technology (NIT-2022-CS-0142).'
    },
    {
      id: 'demo-doc-sem1-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '11_BTech_Semester_1_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'additional',
      docRoleLabel: 'Additional Education Document',
      summary: 'SAMPLE — NOT VALID: B.Tech Semester 1 Grade Report (SGPA 8.85).'
    },
    {
      id: 'demo-doc-sem2-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '12_BTech_Semester_2_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'additional',
      docRoleLabel: 'Additional Education Document',
      summary: 'SAMPLE — NOT VALID: B.Tech Semester 2 Grade Report (SGPA 9.02).'
    },
    {
      id: 'demo-doc-sem3-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '13_BTech_Semester_3_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'additional',
      docRoleLabel: 'Additional Education Document',
      summary: 'SAMPLE — NOT VALID: B.Tech Semester 3 Grade Report (SGPA 9.18).'
    },
    {
      id: 'demo-doc-sem4-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '14_BTech_Semester_4_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'additional',
      docRoleLabel: 'Additional Education Document',
      summary: 'SAMPLE — NOT VALID: B.Tech Semester 4 Grade Report (SGPA 9.24).'
    },
    {
      id: 'demo-doc-sem5-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '15_BTech_Semester_5_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'additional',
      docRoleLabel: 'Additional Education Document',
      summary: 'SAMPLE — NOT VALID: B.Tech Semester 5 Grade Report (SGPA 9.15).'
    },
    {
      id: 'demo-doc-sem6-marksheet',
      profileId: DEMO_PROFILE_ID,
      name: '16_BTech_Semester_6_Marksheet_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 11,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'marksheet',
      docRoleLabel: 'Official Marksheet / Academic Transcript',
      summary: 'SAMPLE — NOT VALID: B.Tech Semester 6 Grade Report (SGPA 9.40, CGPA 9.14).'
    },
    {
      id: 'demo-doc-degree-cert',
      profileId: DEMO_PROFILE_ID,
      name: '17_BTech_Degree_Certificate_SAMPLE.pdf',
      category: 'Education & Academics',
      fileType: 'pdf',
      fileSize: '3 KB',
      uploadDate: 'Nov 20, 2026',
      status: 'verified',
      fieldsExtracted: 7,
      hasFileBlob: true,
      educationId: 'edu-demo-btech',
      educationInstitution: 'Northstar Institute of Technology',
      educationDegree: 'Bachelor of Technology (B.Tech)',
      docRole: 'degreeCertificate',
      docRoleLabel: 'Degree Certificate',
      summary: 'SAMPLE — NOT VALID: B.Tech Computer Science Provisional Degree Certificate (CGPA 9.14).'
    },
    {
      id: 'demo-doc-resume',
      profileId: DEMO_PROFILE_ID,
      name: '18_Aarav_Deshmukh_Resume_SAMPLE.pdf',
      category: 'Employment & Career',
      fileType: 'pdf',
      fileSize: '4 KB',
      uploadDate: 'Nov 21, 2026',
      status: 'verified',
      fieldsExtracted: 9,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Full-stack & AI software engineering resume for Aarav Deshmukh.'
    },
    {
      id: 'demo-doc-internship-cert',
      profileId: DEMO_PROFILE_ID,
      name: '19_Internship_Certificate_CloudBridge_SAMPLE.pdf',
      category: 'Employment & Career',
      fileType: 'pdf',
      fileSize: '3 KB',
      uploadDate: 'Nov 19, 2026',
      status: 'ready',
      fieldsExtracted: 7,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Software Engineering Internship letter from CloudBridge Software Labs.'
    },
    {
      id: 'demo-doc-skill-fullstack',
      profileId: DEMO_PROFILE_ID,
      name: '20_Skill_Certificate_FullStack_SAMPLE.png',
      category: 'Employment & Career',
      fileType: 'png',
      fileSize: '64 KB',
      uploadDate: 'Nov 17, 2026',
      status: 'verified',
      fieldsExtracted: 5,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Full-Stack Web Engineering completion certificate image.'
    },
    {
      id: 'demo-doc-skill-cloud',
      profileId: DEMO_PROFILE_ID,
      name: '21_Skill_Certificate_Cloud_DevOps_SAMPLE.pdf',
      category: 'Employment & Career',
      fileType: 'pdf',
      fileSize: '3 KB',
      uploadDate: 'Nov 22, 2026',
      status: 'ready',
      fieldsExtracted: 5,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Cloud Architecture & DevOps Foundation Certificate (Kubernetes, Terraform).'
    },
    {
      id: 'demo-doc-passport-photo',
      profileId: DEMO_PROFILE_ID,
      name: '22_Passport_Size_Photograph_SAMPLE.jpg',
      category: 'Identity & Citizenship',
      fileType: 'jpg',
      fileSize: '28 KB',
      uploadDate: 'Nov 15, 2026',
      status: 'verified',
      fieldsExtracted: 2,
      hasFileBlob: true,
      summary: 'SAMPLE — NOT VALID: Illustrated passport-size placeholder photograph for demo applications.'
    }
  ];

  // Demo Identity has never completed any form or generated usage history yet
  const completedApplications = [];
  const activities = [];

  return { profile, documents, completedApplications, activities };
}
