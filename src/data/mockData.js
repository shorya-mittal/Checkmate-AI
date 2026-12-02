// Mock data store for ApplyIQ

export const initialProfile = {
  personal: {
    fullName: "Alex Morgan",
    preferredName: "Alex",
    dob: "1994-08-14",
    gender: "Non-binary",
    nationality: "United States",
    nationalId: "•••-••-4829",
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
      id: "edu-1",
      institution: "University of California, Berkeley",
      degree: "Bachelor of Science",
      major: "Computer Science & Cognitive Science",
      graduationYear: "2016",
      gpa: "3.85 / 4.0",
      honors: "Magna Cum Laude, Dean's Honors List"
    },
    {
      id: "edu-2",
      institution: "Stanford Continuing Studies",
      degree: "Professional Certificate",
      major: "Human-Computer Interaction & AI UX",
      graduationYear: "2019",
      gpa: "4.0 / 4.0",
      honors: "Excellence in Design Award"
    }
  ],
  employment: [
    {
      id: "emp-1",
      company: "Apex Cloud Systems",
      title: "Senior Frontend Engineer",
      location: "San Francisco, CA (Hybrid)",
      startDate: "2021-03",
      endDate: "Present",
      current: true,
      description: "Leading frontend architecture for mission-critical enterprise workflows. Engineered component design system used across 6 web applications, reducing onboarding time by 40%."
    },
    {
      id: "emp-2",
      company: "Vanguard Interactive",
      title: "Full Stack Software Developer",
      location: "San Jose, CA",
      startDate: "2018-06",
      endDate: "2021-02",
      current: false,
      description: "Spearheaded customer onboarding automation and form workflows. Integrated automated validation pipelines handling 250k+ monthly document submissions."
    },
    {
      id: "emp-3",
      company: "NextGen Media Labs",
      title: "Associate Web Developer",
      location: "Oakland, CA",
      startDate: "2016-08",
      endDate: "2018-05",
      current: false,
      description: "Developed responsive interfaces and modern user-facing portals using React, Node.js, and REST APIs."
    }
  ],
  skills: [
    "React", "TypeScript", "JavaScript", "HTML5/CSS3", "Next.js", 
    "UI/UX Design", "Form Automation", "Design Systems", "REST & GraphQL", 
    "Accessibility (a11y)", "Git", "Performance Optimization"
  ],
  certifications: [
    "AWS Certified Solutions Architect - Associate (2024)",
    "Google Professional UX Designer Certificate (2023)",
    "Scrum Alliance Certified ScrumMaster (CSM)"
  ]
};

export const initialDocuments = [
  {
    id: "doc-1",
    name: "Alex_Morgan_Official_Resume_2026.pdf",
    category: "Employment & Career",
    fileType: "pdf",
    fileSize: "245 KB",
    uploadDate: "Nov 18, 2026",
    status: "verified",
    fieldsExtracted: 28,
    summary: "Complete career history, technical stack, contact details, and achievements parsed."
  },
  {
    id: "doc-2",
    name: "Passport_Scan_US_Verified.pdf",
    category: "Identity & Citizenship",
    fileType: "pdf",
    fileSize: "1.2 MB",
    uploadDate: "Nov 12, 2026",
    status: "verified",
    fieldsExtracted: 12,
    summary: "Full legal name, nationality, date of birth, passport expiration date verified."
  },
  {
    id: "doc-edu-sample-degree",
    name: "UC_Berkeley_BSc_Diploma_Verified.pdf",
    category: "Education & Academics",
    fileType: "pdf",
    fileSize: "1.4 MB",
    uploadDate: "Nov 05, 2026",
    status: "verified",
    fieldsExtracted: 16,
    summary: "Conferred Bachelor of Science Diploma in Computer Science & Cognitive Science from UC Berkeley.",
    educationId: "edu-sample-1",
    educationInstitution: "University of California, Berkeley",
    educationDegree: "Bachelor of Science",
    docRole: "degreeCertificate",
    docRoleLabel: "Degree Certificate"
  },
  {
    id: "doc-3",
    name: "UC_Berkeley_Official_Transcript.pdf",
    category: "Education & Academics",
    fileType: "pdf",
    fileSize: "680 KB",
    uploadDate: "Nov 05, 2026",
    status: "verified",
    fieldsExtracted: 18,
    summary: "Conferred B.S. degree, cumulative GPA, course graduation status verified.",
    educationId: "edu-sample-1",
    educationInstitution: "University of California, Berkeley",
    educationDegree: "Bachelor of Science",
    docRole: "marksheet",
    docRoleLabel: "Official Marksheet / Academic Transcript"
  },
  {
    id: "doc-4",
    name: "State_Drivers_License_Front.jpg",
    category: "Identity & Citizenship",
    fileType: "jpg",
    fileSize: "890 KB",
    uploadDate: "Oct 29, 2026",
    status: "verified",
    fieldsExtracted: 9,
    summary: "Residential street address, license number, organ donor status extracted."
  },
  {
    id: "doc-5",
    name: "Paystub_ApexCloud_October2026.pdf",
    category: "Financial & Income",
    fileType: "pdf",
    fileSize: "320 KB",
    uploadDate: "Nov 02, 2026",
    status: "verified",
    fieldsExtracted: 15,
    summary: "Gross compensation, current employer, pay schedule and federal withholdings."
  },
  {
    id: "doc-6",
    name: "Rental_Reference_Letter_2025.png",
    category: "Housing & Reference",
    fileType: "png",
    fileSize: "1.1 MB",
    uploadDate: "Oct 15, 2026",
    status: "ready",
    fieldsExtracted: 7,
    summary: "Previous landlord contact, tenancy verification, on-time payment track record."
  }
];

export const initialCompletedApplications = [];

export const sampleFormTemplates = [
  {
    id: "tpl-1",
    title: "Standard Employment Application (Form STD-678)",
    category: "Career / Hiring",
    description: "Multi-page universal employment questionnaire containing personal background, 5-year work history, education, and professional references.",
    pages: 4,
    fieldCount: 42,
    popular: true,
    defaultFields: [
      { id: "f1", section: "Personal Details", label: "Full Legal Name", value: "Alex Morgan", confidence: 99, source: "Profile" },
      { id: "f2", section: "Personal Details", label: "Preferred Name", value: "Alex", confidence: 98, source: "Profile" },
      { id: "f3", section: "Personal Details", label: "Email Address", value: "alex.morgan@example.com", confidence: 100, source: "Profile" },
      { id: "f4", section: "Personal Details", label: "Primary Phone", value: "+1 (555) 234-5678", confidence: 100, source: "Profile" },
      { id: "f5", section: "Personal Details", label: "Current Street Address", value: "742 Evergreen Terrace, Apt 4B", confidence: 99, source: "State_Drivers_License_Front.jpg" },
      { id: "f6", section: "Personal Details", label: "City, State & ZIP", value: "San Francisco, CA 94107", confidence: 99, source: "State_Drivers_License_Front.jpg" },
      { id: "f7", section: "Employment History", label: "Current Employer", value: "Apex Cloud Systems", confidence: 98, source: "Alex_Morgan_Official_Resume_2026.pdf" },
      { id: "f8", section: "Employment History", label: "Current Job Title", value: "Senior Frontend Engineer", confidence: 98, source: "Alex_Morgan_Official_Resume_2026.pdf" },
      { id: "f9", section: "Employment History", label: "Years of Professional Experience", value: "7.5 Years", confidence: 95, source: "Alex_Morgan_Official_Resume_2026.pdf" },
      { id: "f10", section: "Employment History", label: "Previous Employer", value: "Vanguard Interactive (2018 - 2021)", confidence: 97, source: "Alex_Morgan_Official_Resume_2026.pdf" },
      { id: "f11", section: "Education", label: "Highest Degree Earned", value: "Bachelor of Science", confidence: 100, source: "UC_Berkeley_Official_Transcript.pdf" },
      { id: "f12", section: "Education", label: "Degree Major / Field", value: "Computer Science & Cognitive Science", confidence: 99, source: "UC_Berkeley_Official_Transcript.pdf" },
      { id: "f13", section: "Education", label: "Graduation Institution", value: "University of California, Berkeley", confidence: 100, source: "UC_Berkeley_Official_Transcript.pdf" },
      { id: "f14", section: "Education", label: "Cumulative GPA", value: "3.85 / 4.0", confidence: 99, source: "UC_Berkeley_Official_Transcript.pdf" },
      { id: "f15", section: "Legal Disclosures", label: "Authorized to Work in US", value: "Yes (Citizen)", confidence: 100, source: "Passport_Scan_US_Verified.pdf" },
      { id: "f16", section: "Legal Disclosures", label: "Requires Visa Sponsorship", value: "No", confidence: 100, source: "Passport_Scan_US_Verified.pdf" },
      { id: "f17", section: "Legal Disclosures", label: "Willingness to Relocate / Travel", value: "Remote / Hybrid preferred, up to 15% travel", confidence: 92, source: "Profile" }
    ]
  },
  {
    id: "tpl-2",
    title: "Residential Lease & Rental Application",
    category: "Housing / Real Estate",
    description: "Standard California Association of Realtors lease questionnaire for rental property tenancy evaluation.",
    pages: 3,
    fieldCount: 36,
    popular: false,
    defaultFields: [
      { id: "f201", section: "Applicant Profile", label: "Applicant Name", value: "Alex Morgan", confidence: 99, source: "Profile" },
      { id: "f202", section: "Applicant Profile", label: "Social Security Number / Tax ID", value: "•••-••-4829", confidence: 100, source: "Passport_Scan_US_Verified.pdf" },
      { id: "f203", section: "Applicant Profile", label: "Date of Birth", value: "August 14, 1994", confidence: 100, source: "Passport_Scan_US_Verified.pdf" },
      { id: "f204", section: "Current Housing", label: "Current Address", value: "742 Evergreen Terrace, San Francisco, CA 94107", confidence: 99, source: "State_Drivers_License_Front.jpg" },
      { id: "f205", section: "Financial Data", label: "Current Monthly Gross Income", value: "$14,500 / month", confidence: 97, source: "Paystub_ApexCloud_October2026.pdf" },
      { id: "f206", section: "Financial Data", label: "Primary Bank & Financial Standing", value: "Good Standing (Verified Direct Deposit)", confidence: 95, source: "Paystub_ApexCloud_October2026.pdf" },
      { id: "f207", section: "References", label: "Prior Landlord Reference", value: "Pacific Crest Holdings (+1 555-492-0199)", confidence: 94, source: "Rental_Reference_Letter_2025.png" }
    ]
  },
  {
    id: "tpl-3",
    title: "University Graduate Admissions Form",
    category: "Education / Admissions",
    description: "Comprehensive graduate school application form requiring academic qualifications, test scores, research history, and references.",
    pages: 5,
    fieldCount: 48,
    popular: false,
    defaultFields: [
      { id: "f301", section: "Candidate Information", label: "Full Legal Name", value: "Alex Morgan", confidence: 100, source: "Passport_Scan_US_Verified.pdf" },
      { id: "f302", section: "Candidate Information", label: "Contact Phone", value: "+1 (555) 234-5678", confidence: 100, source: "Profile" },
      { id: "f303", section: "Academic Credentials", label: "Undergraduate Degree", value: "B.S. Computer Science", confidence: 100, source: "UC_Berkeley_Official_Transcript.pdf" },
      { id: "f304", section: "Academic Credentials", label: "Undergraduate Institution", value: "UC Berkeley", confidence: 100, source: "UC_Berkeley_Official_Transcript.pdf" },
      { id: "f305", section: "Academic Credentials", label: "Conferred GPA", value: "3.85", confidence: 99, source: "UC_Berkeley_Official_Transcript.pdf" },
      { id: "f306", section: "Research & Work", label: "Relevant Industry Experience", value: "Apex Cloud Systems (Senior Frontend)", confidence: 96, source: "Alex_Morgan_Official_Resume_2026.pdf" }
    ]
  }
];

export const initialActivities = [];

export const initialSettings = {
  preferences: {
    confidenceThreshold: 90,
    aiModelPreset: "Balanced (High Accuracy & Speed)",
    autoSaveDrafts: true,
    highlightLowConfidence: true,
    dataRetentionDays: 90,
    defaultExportFormat: "PDF with Digital Audit Trail"
  },
  notifications: {
    emailOnCompletion: true,
    notifyExpiringDocs: true,
    weeklyActivitySummary: false,
    securityAlerts: true
  },
  security: {
    twoFactorEnabled: true,
    biometricLogin: false,
    dataEncryption: "AES-256 (At rest & in transit)"
  }
};
