import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Icons from '../components/Icons';
import Modal from '../components/Modal';
import { getDocumentFile } from '../services/documentStorage';
import { maskSensitiveValue } from '../services/sensitiveCrypto';

// Inline helper to display clickable source document link for a field (FEATURE 1.D)
function SourceDocBadge({ linkKey, sourceDocLinks, documents = [], onOpenDoc }) {
  if (!sourceDocLinks || !sourceDocLinks[linkKey]) return null;
  const link = sourceDocLinks[linkKey];
  const existsInVault = Array.isArray(documents) && documents.some(d => d.id === link.docId);

  return (
    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1">
      <span className="text-slate-500">Source:</span>
      {existsInVault ? (
        <button
          type="button"
          onClick={() => onOpenDoc(link.docId)}
          className="text-blue-400 hover:text-blue-300 font-medium underline inline-flex items-center gap-0.5"
          title="Open original verified document in Vault"
        >
          <span>{link.docName}</span>
          <Icons.ExternalLink size={10} />
        </button>
      ) : (
        <span className="text-slate-500 italic" title="The source document was deleted from Document Vault, but your profile information is safely retained.">
          {link.docName} (Document removed from Vault)
        </span>
      )}
    </div>
  );
}

export default function ProfileView() {
  const { 
    profile, 
    documents,
    activeProfileMeta,
    isDemoMode,
    switchToDemoProfile,
    resetDemoProfile,
    openProfileManager,
    updateProfileSection, 
    addEducation, 
    deleteEducation, 
    addEmployment, 
    deleteEmployment,
    updateSkills,
    updateCertifications,
    appendProfileInfo,
    resetProfile,
    addDocument,
    uploadEducationDocument,
    removeEducationDocument,
    downloadDocument,
    openDocumentAnalysis,
    showToast 
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState('personal'); // 'personal' | 'family' | 'contact' | 'address' | 'identity' | 'education' | 'employment' | 'skills' | 'emergency' | 'other' | 'append'
  const [isEditing, setIsEditing] = useState(false);
  const [manualIdentityEdit, setManualIdentityEdit] = useState(false);
  const [isUploadingIdentity, setIsUploadingIdentity] = useState(false);
  const [revealedIdentity, setRevealedIdentity] = useState({});
  const [revealedBank, setRevealedBank] = useState(false);

  // Document preview modal state
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewDocBlobUrl, setPreviewDocBlobUrl] = useState(null);

  // Duplicate document warning modal state (FEATURE 2)
  const [eduDuplicateDoc, setEduDuplicateDoc] = useState(null);

  const handleOpenDocPreview = async (doc) => {
    setPreviewDoc(doc);
    try {
      const record = await getDocumentFile(doc.docId || doc.id);
      if (record && record.blob) {
        const url = URL.createObjectURL(record.blob);
        setPreviewDocBlobUrl(url);
      } else {
        setPreviewDocBlobUrl(null);
      }
    } catch {
      setPreviewDocBlobUrl(null);
    }
  };

  const handleCloseDocPreview = () => {
    if (previewDocBlobUrl) {
      URL.revokeObjectURL(previewDocBlobUrl);
    }
    setPreviewDocBlobUrl(null);
    setPreviewDoc(null);
  };

  const handleDocFileUpload = async (educationId, docRole, e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const res = await uploadEducationDocument({
      educationId,
      docRole,
      file
    });
    if (res?.isDuplicate && res.existingDoc) {
      setEduDuplicateDoc(res.existingDoc);
    }
    e.target.value = '';
  };

  const handleDeleteEducationDoc = (educationId, docId, docRole, docName) => {
    if (window.confirm(`Are you sure you want to remove "${docName}" from this education record and Document Vault?`)) {
      removeEducationDocument({ educationId, docId, docRole });
    }
  };

  // Local form state for sections, initialized safely
  const [personalForm, setPersonalForm] = useState(profile?.personal || {});
  const [familyForm, setFamilyForm] = useState(profile?.family || {});
  const [contactForm, setContactForm] = useState(profile?.contact || {});
  const [addressForm, setAddressForm] = useState(profile?.address || {});
  const [identityForm, setIdentityForm] = useState(profile?.identity || {});
  const [otherForm, setOtherForm] = useState(profile?.other || {});
  const [skillsList, setSkillsList] = useState(profile?.skills || []);
  const [certsList, setCertsList] = useState(profile?.certifications || []);
  const [additionalNotes, setAdditionalNotes] = useState(profile?.additionalNotes || '');
  const [newLanguageInput, setNewLanguageInput] = useState('');
  const [isAddingEmergency, setIsAddingEmergency] = useState(false);
  const [newEmergency, setNewEmergency] = useState({
    name: '',
    relationship: '',
    phone: '',
    email: '',
    address: ''
  });

  // Form input field errors
  const [personalErrors, setPersonalErrors] = useState({});
  const [contactErrors, setContactErrors] = useState({});
  const [addressErrors, setAddressErrors] = useState({});
  const [eduErrors, setEduErrors] = useState({});
  const [empErrors, setEmpErrors] = useState({});

  // Append new information tab state (Requirement 9)
  const [appendPayloadJson, setAppendPayloadJson] = useState(
    JSON.stringify(
      {
        personal: { headline: "Lead Full-Stack Solutions Architect" },
        skills: ["GraphQL", "Docker", "Kubernetes", "Automated Testing"],
        certifications: ["CKA: Certified Kubernetes Administrator (2026)"]
      },
      null,
      2
    )
  );

  // Input states for adding new skill / certification
  const [newSkillInput, setNewSkillInput] = useState('');
  const [newCertInput, setNewCertInput] = useState('');

  // Modals for adding education / employment
  const [isEduModalOpen, setIsEduModalOpen] = useState(false);
  const [isEmpModalOpen, setIsEmpModalOpen] = useState(false);

  const [newEdu, setNewEdu] = useState({
    institution: '',
    degree: '',
    major: '',
    graduationYear: '',
    gpa: '',
    honors: ''
  });

  const [newEmp, setNewEmp] = useState({
    company: '',
    title: '',
    location: '',
    startDate: '',
    endDate: 'Present',
    current: true,
    description: ''
  });

  // Keep local form states in sync whenever profile changes in context
  const [prevProfile, setPrevProfile] = useState(profile);
  if (profile !== prevProfile) {
    setPrevProfile(profile);
    setPersonalForm(profile?.personal || {});
    setFamilyForm(profile?.family || {});
    setContactForm(profile?.contact || {});
    setAddressForm(profile?.address || {});
    setIdentityForm(profile?.identity || {});
    setOtherForm(profile?.other || {});
    setSkillsList(profile?.skills || []);
    setCertsList(profile?.certifications || []);
    setAdditionalNotes(profile?.additionalNotes || '');
    setRevealedIdentity({});
    setRevealedBank(false);
    setManualIdentityEdit(false);
  }

  // Compute initials safely for first-time or named user
  const userInitials = profile?.personal?.fullName?.trim()
    ? profile.personal.fullName.trim().split(/\s+/).map(n => n[0]).slice(0, 2).join('').toUpperCase()
    : 'NU';

  const isProfileConfigured = Boolean(profile?.personal?.fullName?.trim());

  // Section Save Handlers
  const handleSavePersonal = (e) => {
    e.preventDefault();
    setPersonalErrors({});
    const res = updateProfileSection('personal', personalForm);
    if (res.success) {
      setIsEditing(false);
    } else if (res.errors) {
      setPersonalErrors(res.errors);
    }
  };

  const handleSaveContact = (e) => {
    e.preventDefault();
    setContactErrors({});
    const res = updateProfileSection('contact', contactForm);
    if (res.success) {
      setIsEditing(false);
    } else if (res.errors) {
      setContactErrors(res.errors);
    }
  };

  const handleSaveAddress = (e) => {
    e.preventDefault();
    setAddressErrors({});
    const res = updateProfileSection('address', addressForm);
    if (res.success) {
      setIsEditing(false);
    } else if (res.errors) {
      setAddressErrors(res.errors);
    }
  };

  const handleSaveFamily = (e) => {
    e.preventDefault();
    const res = updateProfileSection('family', familyForm);
    if (res.success) {
      setIsEditing(false);
    }
  };

  const handleSaveIdentity = (e) => {
    e.preventDefault();
    const res = updateProfileSection('identity', identityForm);
    if (res.success) {
      setManualIdentityEdit(false);
      showToast('Identity fields updated and encrypted securely.', 'success');
    }
  };

  const handleSaveOther = (e) => {
    e.preventDefault();
    const res = updateProfileSection('other', otherForm);
    if (res.success) {
      setIsEditing(false);
    }
  };

  const handleAddLanguage = (e) => {
    e.preventDefault();
    const clean = newLanguageInput.trim();
    if (!clean) return;
    const current = Array.isArray(otherForm.languagesKnown) ? otherForm.languagesKnown : [];
    if (current.some(l => l.toLowerCase() === clean.toLowerCase())) {
      showToast('Language already listed', 'warning');
      return;
    }
    const updated = { ...otherForm, languagesKnown: [...current, clean] };
    setOtherForm(updated);
    updateProfileSection('other', updated);
    setNewLanguageInput('');
  };

  const handleRemoveLanguage = (lang) => {
    const current = Array.isArray(otherForm.languagesKnown) ? otherForm.languagesKnown : [];
    const updated = { ...otherForm, languagesKnown: current.filter(l => l !== lang) };
    setOtherForm(updated);
    updateProfileSection('other', updated);
  };

  const handleAddEmergencyContact = (e) => {
    e.preventDefault();
    if (!newEmergency.name.trim() || !newEmergency.phone.trim()) {
      showToast('Contact name and phone number are required', 'error');
      return;
    }
    const list = Array.isArray(profile?.emergencyContacts) ? profile.emergencyContacts : [];
    const created = {
      id: `ec-${Date.now()}`,
      name: newEmergency.name.trim(),
      relationship: newEmergency.relationship.trim() || 'Emergency Contact',
      phone: newEmergency.phone.trim(),
      email: newEmergency.email.trim(),
      address: newEmergency.address.trim()
    };
    updateProfileSection('emergencyContacts', [...list, created]);
    setNewEmergency({ name: '', relationship: '', phone: '', email: '', address: '' });
    setIsAddingEmergency(false);
  };

  const handleRemoveEmergencyContact = (contactId) => {
    const list = Array.isArray(profile?.emergencyContacts) ? profile.emergencyContacts : [];
    updateProfileSection('emergencyContacts', list.filter(item => item.id !== contactId));
  };

  const handleIdentityDocUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setIsUploadingIdentity(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf';
      const fileType = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : 'pdf';
      const docRecord = await addDocument(
        {
          name: file.name,
          fileType,
          fileSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
          category: 'Identity',
          status: 'pending'
        },
        file
      );
      if (docRecord) {
        openDocumentAnalysis(docRecord);
      }
    } finally {
      setIsUploadingIdentity(false);
      e.target.value = '';
    }
  };

  // Skill handlers
  const handleAddSkill = (e) => {
    e.preventDefault();
    if (!newSkillInput.trim()) return;
    const clean = newSkillInput.trim();
    if (skillsList.some(s => s.toLowerCase() === clean.toLowerCase())) {
      showToast('Skill already in your profile list', 'warning');
      return;
    }
    const updated = [...skillsList, clean];
    setSkillsList(updated);
    updateSkills(updated);
    setNewSkillInput('');
    showToast(`Added skill: ${clean}`, 'success');
  };

  const handleRemoveSkill = (skillToRemove) => {
    const updated = skillsList.filter(s => s !== skillToRemove);
    setSkillsList(updated);
    updateSkills(updated);
    showToast(`Removed skill: ${skillToRemove}`, 'info');
  };

  // Certification handlers
  const handleAddCert = (e) => {
    e.preventDefault();
    if (!newCertInput.trim()) return;
    const clean = newCertInput.trim();
    if (certsList.some(c => c.toLowerCase() === clean.toLowerCase())) {
      showToast('Certification already in your list', 'warning');
      return;
    }
    const updated = [...certsList, clean];
    setCertsList(updated);
    updateCertifications(updated);
    setNewCertInput('');
    showToast(`Added certification: ${clean}`, 'success');
  };

  const handleRemoveCert = (certToRemove) => {
    const updated = certsList.filter(c => c !== certToRemove);
    setCertsList(updated);
    updateCertifications(updated);
    showToast('Certification removed', 'info');
  };

  // Education Modal Handlers
  const handleCreateEducation = (e) => {
    e.preventDefault();
    setEduErrors({});
    const res = addEducation(newEdu);
    if (res.success) {
      setIsEduModalOpen(false);
      setNewEdu({
        institution: '',
        degree: '',
        major: '',
        graduationYear: '',
        gpa: '',
        honors: ''
      });
    } else if (res.errors) {
      setEduErrors(res.errors);
    }
  };

  // Employment Modal Handlers
  const handleCreateEmployment = (e) => {
    e.preventDefault();
    setEmpErrors({});
    const res = addEmployment(newEmp);
    if (res.success) {
      setIsEmpModalOpen(false);
      setNewEmp({
        company: '',
        title: '',
        location: '',
        startDate: '',
        endDate: 'Present',
        current: true,
        description: ''
      });
    } else if (res.errors) {
      setEmpErrors(res.errors);
    }
  };

  // Execute Reusable appendProfileInfo (Requirement 9)
  const handleExecuteAppend = (e) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(appendPayloadJson);
      appendProfileInfo(parsed);
    } catch {
      showToast('Invalid JSON format. Please ensure valid JSON structure.', 'error');
    }
  };

  return (
    <div className="view-content-wrapper">
      {/* Top Profile Header Card */}
      <div className="profile-banner-card">
        <div className="profile-banner-content">
          <div className="profile-banner-avatar overflow-hidden">
            {activeProfileMeta?.avatarPhoto ? (
              <img src={activeProfileMeta.avatarPhoto} alt={activeProfileMeta.profileName} className="w-full h-full object-cover" />
            ) : (
              userInitials
            )}
          </div>
          <div className="profile-banner-info min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="profile-banner-name truncate">
                {profile?.personal?.fullName || activeProfileMeta?.profileName || 'New User Profile'}
              </h2>
              {isDemoMode ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25">
                  Demo Profile
                </span>
              ) : (
                activeProfileMeta?.profileName &&
                activeProfileMeta.profileName !== profile?.personal?.fullName && (
                  <span className="badge-pill-soft text-[11px]">
                    {activeProfileMeta.profileName}
                  </span>
                )
              )}
              <span className={isProfileConfigured ? "badge-pill-success" : "badge-pill-warning"}>
                <Icons.CheckCircle size={12} className="inline mr-1" />
                {isProfileConfigured ? 'Verified' : 'Setup Needed'}
              </span>
            </div>
            <p className="profile-banner-headline">
              {profile?.personal?.headline || 'Setup your title and professional summary'}
            </p>
            <div className="profile-banner-meta">
              <span>
                <Icons.MapPin size={14} className="inline mr-1" />
                {profile?.address?.city || profile?.address?.country 
                  ? `${profile.address.city || ''}${profile.address.city && profile.address.country ? ', ' : ''}${profile.address.country || ''}`
                  : 'Address not configured'}
              </span>
              <span>•</span>
              <span>
                <Icons.Mail size={14} className="inline mr-1" />
                {profile?.contact?.email || 'Email not configured'}
              </span>
              <span>•</span>
              <span>
                <Icons.Phone size={14} className="inline mr-1" />
                {profile?.contact?.phone || 'Phone not set'}
              </span>
            </div>
          </div>
        </div>

        <div className="profile-toolbar-actions">
          <button 
            onClick={() => setIsEditing(!isEditing)}
            className={`btn-md ${isEditing ? 'btn-secondary' : 'btn-primary'}`}
          >
            <Icons.Edit3 size={16} />
            <span>{isEditing ? 'Done Editing' : 'Edit Profile'}</span>
          </button>

          <button 
            onClick={() => openProfileManager('edit', activeProfileMeta?.id)}
            className="btn-outline-sm"
            title="Edit profile name or photo"
          >
            <Icons.Camera size={14} />
            <span>Profile Settings</span>
          </button>

          {isDemoMode ? (
            <button 
              onClick={resetDemoProfile}
              className="btn-outline-sm"
              title="Reset Checkmate AI Demo Profile to clean initial classroom state"
            >
              <Icons.RotateCcw size={14} />
              <span>Reset Demo Data</span>
            </button>
          ) : (
            <button 
              onClick={switchToDemoProfile}
              className="btn-outline-sm"
              title="Switch to the isolated Checkmate AI Demo Profile"
            >
              <Icons.Sparkles size={14} className="text-amber-400" />
              <span>Switch to Demo Profile</span>
            </button>
          )}

          <button 
            onClick={resetProfile}
            className="btn-outline-sm"
            style={{ color: 'var(--color-rose-text)', borderColor: 'var(--color-rose-border)' }}
            title="Clear fields in this profile"
          >
            <Icons.Trash2 size={14} />
            <span>Reset Profile</span>
          </button>
        </div>
      </div>

      {/* Security & Data Privacy Notice (Requirement 11) */}
      <div className="security-notice-box">
        <Icons.ShieldCheck size={18} style={{ color: '#60A5FA', flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Data Privacy & Client Security:</strong> Your profile data is stored locally in your browser session for privacy.
          Checkmate AI strictly isolates passwords, OTPs, and government identification numbers—they are never persisted in plain browser storage.
        </div>
      </div>

      {/* Profile Section Tabs */}
      <div className="profile-subtabs-nav">
        {[
          { id: 'personal', label: 'Personal Details', icon: Icons.User },
          { id: 'family', label: 'Family Details', icon: Icons.Users },
          { id: 'contact', label: 'Contact Details', icon: Icons.Mail },
          { id: 'address', label: 'Address Details', icon: Icons.MapPin },
          { id: 'identity', label: 'Identity Details', icon: Icons.Lock },
          { id: 'education', label: `Education (${profile?.education?.length || 0})`, icon: Icons.GraduationCap },
          { id: 'employment', label: `Employment (${profile?.employment?.length || 0})`, icon: Icons.Briefcase },
          { id: 'skills', label: `Skills & Certs (${(profile?.skills?.length || 0) + (profile?.certifications?.length || 0)})`, icon: Icons.Layers },
          { id: 'emergency', label: `Emergency (${profile?.emergencyContacts?.length || 0})`, icon: Icons.Phone },
          { id: 'other', label: 'Other Info', icon: Icons.FileText },
          { id: 'append', label: 'Append Info', icon: Icons.Plus }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveSubTab(tab.id);
                setIsEditing(false);
                setManualIdentityEdit(false);
              }}
              className={`profile-subtab-btn ${isActive ? 'active' : ''}`}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Section Content Card */}
      <div className="profile-section-card">
        {/* 1. PERSONAL DETAILS */}
        {activeSubTab === 'personal' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Personal Details</h3>
                <p className="card-subheading">Legal and biological information used for formal paperwork</p>
              </div>
              {isEditing ? (
                <span className="badge-pill-warning">Editing Mode Active</span>
              ) : (
                <button onClick={() => setIsEditing(true)} className="btn-secondary-sm">
                  <Icons.Edit3 size={14} />
                  <span>Edit Details</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSavePersonal} className="profile-form-grid">
              <div className="form-group">
                <label className="form-label">Full Legal Name *</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Jane Doe"
                  value={personalForm.fullName || ''}
                  onChange={(e) => {
                    setPersonalForm({ ...personalForm, fullName: e.target.value });
                    if (personalErrors.fullName) setPersonalErrors({ ...personalErrors, fullName: null });
                  }}
                  className={`form-input ${personalErrors.fullName ? 'error' : ''}`}
                />
                {personalErrors.fullName && (
                  <span className="field-error-text">{personalErrors.fullName}</span>
                )}
                <SourceDocBadge
                  linkKey="personal_fullName"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Preferred Name / Alias</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Jane"
                  value={personalForm.preferredName || ''}
                  onChange={(e) => setPersonalForm({ ...personalForm, preferredName: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Date of Birth</label>
                <input
                  type="date"
                  disabled={!isEditing}
                  value={personalForm.dob || ''}
                  onChange={(e) => {
                    setPersonalForm({ ...personalForm, dob: e.target.value });
                    if (personalErrors.dob) setPersonalErrors({ ...personalErrors, dob: null });
                  }}
                  className={`form-input ${personalErrors.dob ? 'error' : ''}`}
                />
                {personalErrors.dob && (
                  <span className="field-error-text">{personalErrors.dob}</span>
                )}
                <SourceDocBadge
                  linkKey="personal_dob"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Gender Identity</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Female / Male / Non-binary"
                  value={personalForm.gender || ''}
                  onChange={(e) => setPersonalForm({ ...personalForm, gender: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Nationality & Citizenship</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. United States"
                  value={personalForm.nationality || ''}
                  onChange={(e) => setPersonalForm({ ...personalForm, nationality: e.target.value })}
                  className="form-input"
                />
                <SourceDocBadge
                  linkKey="personal_nationality"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Place of Birth</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Mumbai, Maharashtra"
                  value={personalForm.placeOfBirth || ''}
                  onChange={(e) => setPersonalForm({ ...personalForm, placeOfBirth: e.target.value })}
                  className="form-input"
                />
                <SourceDocBadge
                  linkKey="personal_placeOfBirth"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Preferred Pronouns</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. she/her, they/them, he/him"
                  value={personalForm.pronouns || ''}
                  onChange={(e) => setPersonalForm({ ...personalForm, pronouns: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group col-span-full">
                <label className="form-label">Professional Headline</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Senior Software Architect & Technical Lead"
                  value={personalForm.headline || ''}
                  onChange={(e) => setPersonalForm({ ...personalForm, headline: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group col-span-full">
                <label className="form-label">Brief Biography / Executive Summary</label>
                <textarea
                  rows={3}
                  disabled={!isEditing}
                  placeholder="Provide a concise 2-3 sentence career and background overview..."
                  value={personalForm.bio || ''}
                  onChange={(e) => setPersonalForm({ ...personalForm, bio: e.target.value })}
                  className="form-textarea"
                />
              </div>

              {isEditing && (
                <div className="form-actions-bar col-span-full">
                  <button 
                    type="button" 
                    onClick={() => {
                      setPersonalForm(profile.personal || {});
                      setPersonalErrors({});
                      setIsEditing(false);
                    }} 
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Personal Details
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* 1B. FAMILY DETAILS */}
        {activeSubTab === 'family' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Family Details</h3>
                <p className="card-subheading">Parent and guardian details automatically linked from Birth Certificate & identity records</p>
              </div>
              {isEditing ? (
                <span className="badge-pill-warning">Editing Mode Active</span>
              ) : (
                <button onClick={() => setIsEditing(true)} className="btn-secondary-sm">
                  <Icons.Edit3 size={14} />
                  <span>Edit Family Details</span>
                </button>
              )}
            </div>

            {(() => {
              const birthDoc = documents.find(d =>
                d.id === 'demo-doc-birth-cert' ||
                (d.name || '').toLowerCase().includes('birth') ||
                (d.analysisResult?.documentType || '').toLowerCase().includes('birth')
              );
              if (!birthDoc) return null;
              return (
                <div className="mb-5 p-3.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-2.5 text-xs">
                    <Icons.FileText size={16} className="text-blue-400 flex-shrink-0" />
                    <div>
                      <div className="font-semibold text-white">Linked Birth Record: {birthDoc.name}</div>
                      <div className="text-slate-400">Primary verified source for parent names and place of birth</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => handleOpenDocPreview(birthDoc)} className="btn-outline-sm">
                      <Icons.Eye size={13} />
                      <span>Preview</span>
                    </button>
                    <button type="button" onClick={() => openDocumentAnalysis(birthDoc)} className="btn-primary-sm">
                      <Icons.Sparkles size={13} />
                      <span>Review Extraction</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            <form onSubmit={handleSaveFamily} className="profile-form-grid">
              <div className="form-group">
                <label className="form-label">Father&apos;s Full Name</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Father's full name"
                  value={familyForm.fatherName || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, fatherName: e.target.value })}
                  className="form-input"
                />
                <SourceDocBadge
                  linkKey="family_fatherName"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Father&apos;s Date of Birth</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="YYYY-MM-DD"
                  value={familyForm.fatherDob || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, fatherDob: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Father&apos;s Occupation</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Occupation"
                  value={familyForm.fatherOccupation || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, fatherOccupation: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Father&apos;s Phone & Email</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={!isEditing}
                    placeholder="Phone"
                    value={familyForm.fatherPhone || ''}
                    onChange={(e) => setFamilyForm({ ...familyForm, fatherPhone: e.target.value })}
                    className="form-input"
                  />
                  <input
                    type="email"
                    disabled={!isEditing}
                    placeholder="Email"
                    value={familyForm.fatherEmail || ''}
                    onChange={(e) => setFamilyForm({ ...familyForm, fatherEmail: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Mother&apos;s Full Name</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Mother's full name"
                  value={familyForm.motherName || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, motherName: e.target.value })}
                  className="form-input"
                />
                <SourceDocBadge
                  linkKey="family_motherName"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mother&apos;s Date of Birth</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="YYYY-MM-DD"
                  value={familyForm.motherDob || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, motherDob: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mother&apos;s Occupation</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Occupation"
                  value={familyForm.motherOccupation || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, motherOccupation: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mother&apos;s Phone & Email</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={!isEditing}
                    placeholder="Phone"
                    value={familyForm.motherPhone || ''}
                    onChange={(e) => setFamilyForm({ ...familyForm, motherPhone: e.target.value })}
                    className="form-input"
                  />
                  <input
                    type="email"
                    disabled={!isEditing}
                    placeholder="Email"
                    value={familyForm.motherEmail || ''}
                    onChange={(e) => setFamilyForm({ ...familyForm, motherEmail: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Legal Guardian Name (Optional)</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="If applicable"
                  value={familyForm.guardianName || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, guardianName: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Guardian Relationship</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Father / Mother / Uncle"
                  value={familyForm.guardianRelation || ''}
                  onChange={(e) => setFamilyForm({ ...familyForm, guardianRelation: e.target.value })}
                  className="form-input"
                />
              </div>

              {isEditing && (
                <div className="form-actions-bar col-span-full">
                  <button
                    type="button"
                    onClick={() => {
                      setFamilyForm(profile.family || {});
                      setIsEditing(false);
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Family Details
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* 2. CONTACT INFORMATION */}
        {activeSubTab === 'contact' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Contact Information</h3>
                <p className="card-subheading">Communication channels for application notifications and interviews</p>
              </div>
              {isEditing ? (
                <span className="badge-pill-warning">Editing Mode Active</span>
              ) : (
                <button onClick={() => setIsEditing(true)} className="btn-secondary-sm">
                  <Icons.Edit3 size={14} />
                  <span>Edit Contact</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSaveContact} className="profile-form-grid">
              <div className="form-group">
                <label className="form-label">Primary Email *</label>
                <input
                  type="email"
                  disabled={!isEditing}
                  placeholder="e.g. name@example.com"
                  value={contactForm.email || ''}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, email: e.target.value });
                    if (contactErrors.email) setContactErrors({ ...contactErrors, email: null });
                  }}
                  className={`form-input ${contactErrors.email ? 'error' : ''}`}
                />
                {contactErrors.email && (
                  <span className="field-error-text">{contactErrors.email}</span>
                )}
                <SourceDocBadge
                  linkKey="contact_email"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Secondary / Backup Email</label>
                <input
                  type="email"
                  disabled={!isEditing}
                  placeholder="e.g. backup@example.com"
                  value={contactForm.secondaryEmail || ''}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, secondaryEmail: e.target.value });
                    if (contactErrors.secondaryEmail) setContactErrors({ ...contactErrors, secondaryEmail: null });
                  }}
                  className={`form-input ${contactErrors.secondaryEmail ? 'error' : ''}`}
                />
                {contactErrors.secondaryEmail && (
                  <span className="field-error-text">{contactErrors.secondaryEmail}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Primary Mobile Phone</label>
                <input
                  type="tel"
                  disabled={!isEditing}
                  placeholder="e.g. +1 (555) 234-5678"
                  value={contactForm.phone || ''}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, phone: e.target.value });
                    if (contactErrors.phone) setContactErrors({ ...contactErrors, phone: null });
                  }}
                  className={`form-input ${contactErrors.phone ? 'error' : ''}`}
                />
                {contactErrors.phone && (
                  <span className="field-error-text">{contactErrors.phone}</span>
                )}
                <SourceDocBadge
                  linkKey="contact_phone"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Alternate / Home Phone</label>
                <input
                  type="tel"
                  disabled={!isEditing}
                  placeholder="e.g. +1 (555) 987-6543"
                  value={contactForm.alternatePhone || ''}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, alternatePhone: e.target.value });
                    if (contactErrors.alternatePhone) setContactErrors({ ...contactErrors, alternatePhone: null });
                  }}
                  className={`form-input ${contactErrors.alternatePhone ? 'error' : ''}`}
                />
                {contactErrors.alternatePhone && (
                  <span className="field-error-text">{contactErrors.alternatePhone}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Preferred Contact Channel</label>
                <select
                  disabled={!isEditing}
                  value={contactForm.preferredContact || 'Email'}
                  onChange={(e) => setContactForm({ ...contactForm, preferredContact: e.target.value })}
                  className="form-select"
                >
                  <option value="Email">Email</option>
                  <option value="Phone Call">Phone Call</option>
                  <option value="SMS / Text">SMS / Text</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">LinkedIn Profile URL</label>
                <input
                  type="url"
                  disabled={!isEditing}
                  placeholder="https://linkedin.com/in/username"
                  value={contactForm.linkedin || ''}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, linkedin: e.target.value });
                    if (contactErrors.linkedin) setContactErrors({ ...contactErrors, linkedin: null });
                  }}
                  className={`form-input ${contactErrors.linkedin ? 'error' : ''}`}
                />
                {contactErrors.linkedin && (
                  <span className="field-error-text">{contactErrors.linkedin}</span>
                )}
              </div>

              <div className="form-group col-span-full">
                <label className="form-label">Portfolio / Personal Website</label>
                <input
                  type="url"
                  disabled={!isEditing}
                  placeholder="https://yourportfolio.dev"
                  value={contactForm.portfolio || ''}
                  onChange={(e) => {
                    setContactForm({ ...contactForm, portfolio: e.target.value });
                    if (contactErrors.portfolio) setContactErrors({ ...contactErrors, portfolio: null });
                  }}
                  className={`form-input ${contactErrors.portfolio ? 'error' : ''}`}
                />
                {contactErrors.portfolio && (
                  <span className="field-error-text">{contactErrors.portfolio}</span>
                )}
              </div>

              {isEditing && (
                <div className="form-actions-bar col-span-full">
                  <button 
                    type="button" 
                    onClick={() => {
                      setContactForm(profile.contact || {});
                      setContactErrors({});
                      setIsEditing(false);
                    }} 
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Contact Info
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* 3. ADDRESS INFORMATION */}
        {activeSubTab === 'address' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Address & Residence</h3>
                <p className="card-subheading">Current legal residential and mailing address</p>
              </div>
              {isEditing ? (
                <span className="badge-pill-warning">Editing Mode Active</span>
              ) : (
                <button onClick={() => setIsEditing(true)} className="btn-secondary-sm">
                  <Icons.Edit3 size={14} />
                  <span>Edit Address</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSaveAddress} className="profile-form-grid">
              <div className="form-group col-span-full">
                <label className="form-label">Street Address</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. 123 Market Street"
                  value={addressForm.street || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })}
                  className="form-input"
                />
                <SourceDocBadge
                  linkKey="address_street"
                  sourceDocLinks={profile.sourceDocLinks}
                  documents={documents}
                  onOpenDoc={openDocumentAnalysis}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Apartment / Suite / Unit</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Apt 4B or Suite 200"
                  value={addressForm.suite || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, suite: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">City</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. San Francisco"
                  value={addressForm.city || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">State / Province / Region</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. California"
                  value={addressForm.state || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">ZIP / Postal Code</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. 94107"
                  value={addressForm.zipCode || ''}
                  onChange={(e) => {
                    setAddressForm({ ...addressForm, zipCode: e.target.value });
                    if (addressErrors.zipCode) setAddressErrors({ ...addressErrors, zipCode: null });
                  }}
                  className={`form-input ${addressErrors.zipCode ? 'error' : ''}`}
                />
                {addressErrors.zipCode && (
                  <span className="field-error-text">{addressErrors.zipCode}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">District</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. Thane / Raigad"
                  value={addressForm.district || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Country</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="e.g. India / United States"
                  value={addressForm.country || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, country: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="col-span-full pt-3 mt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <h4 className="font-semibold text-sm mb-3" style={{ color: 'var(--text-main)' }}>
                  Permanent Residential Address
                </h4>
              </div>

              <div className="form-group col-span-full">
                <label className="form-label">Permanent Street Address</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Permanent street, apartment, or house number"
                  value={addressForm.permanentStreet || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, permanentStreet: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Permanent City</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="City"
                  value={addressForm.permanentCity || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, permanentCity: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Permanent District</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="District"
                  value={addressForm.permanentDistrict || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, permanentDistrict: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Permanent State / Province</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="State"
                  value={addressForm.permanentState || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, permanentState: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Permanent PIN / ZIP Code</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Postal code"
                  value={addressForm.permanentZipCode || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, permanentZipCode: e.target.value })}
                  className="form-input"
                />
              </div>

              {isEditing && (
                <div className="form-actions-bar col-span-full">
                  <button 
                    type="button" 
                    onClick={() => {
                      setAddressForm(profile.address || {});
                      setAddressErrors({});
                      setIsEditing(false);
                    }} 
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Address
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* 3B. DOCUMENT-FIRST IDENTITY DETAILS */}
        {activeSubTab === 'identity' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading flex items-center gap-2">
                  <span>Identity Details</span>
                  <span className="badge-pill-soft text-[11px] inline-flex items-center gap-1">
                    <Icons.Lock size={11} />
                    <span>Document-First • AES-GCM Encrypted</span>
                  </span>
                </h3>
                <p className="card-subheading">
                  Identity numbers are extracted from your uploaded Aadhaar, PAN, Passport, or Birth Certificate after your approval—never required manually first.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="btn-primary-sm cursor-pointer">
                  <Icons.Upload size={14} />
                  <span>{isUploadingIdentity ? 'Uploading...' : 'Upload Identity Document'}</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleIdentityDocUpload}
                    className="hidden"
                    disabled={isUploadingIdentity}
                  />
                </label>
                {!manualIdentityEdit ? (
                  <button
                    type="button"
                    onClick={() => setManualIdentityEdit(true)}
                    className="btn-outline-sm"
                    title="Optional secondary manual edit"
                  >
                    <Icons.Edit3 size={13} />
                    <span>Manual Edit</span>
                  </button>
                ) : (
                  <span className="badge-pill-warning">Manual Edit Active</span>
                )}
              </div>
            </div>

            <div className="mb-5 p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-start gap-2.5 text-xs text-blue-200">
              <Icons.ShieldCheck size={16} className="text-blue-400 flex-shrink-0 mt-0.5" />
              <div>
                <strong>Privacy Protection Active:</strong> Sensitive identity numbers are masked by default, never stored in plain local storage, and require your explicit permission before AI analysis or profile updates.
              </div>
            </div>

            {/* Identity Fields (Masked by Default with Individual Reveal Toggles) */}
            <form onSubmit={handleSaveIdentity} className="space-y-3 mb-6">
              {[
                { key: 'aadhaarNumber', label: 'Aadhaar Number', linkKey: 'identity_aadhaarNumber', hint: 'Upload Aadhaar Card (PDF / PNG / JPG)' },
                { key: 'panNumber', label: 'PAN Number', linkKey: 'identity_panNumber', hint: 'Upload PAN Card (PDF / PNG / JPG)' },
                { key: 'passportNumber', label: 'Passport Number', linkKey: 'identity_passportNumber', hint: 'Upload Passport bio page (PDF / JPG)' },
                { key: 'passportExpiryDate', label: 'Passport Expiry Date', linkKey: 'identity_passportExpiryDate', hint: 'Extracted from Passport', sensitive: false },
                { key: 'birthRegNumber', label: 'Birth Registration Number', linkKey: 'identity_birthRegNumber', hint: 'Upload Birth Certificate' }
              ].map((field) => {
                const rawValue = identityForm?.[field.key] || '';
                const isSensitiveField = field.sensitive !== false;
                const isRevealed = Boolean(revealedIdentity[field.key]);
                const displayVal = rawValue
                  ? (isSensitiveField && !isRevealed ? maskSensitiveValue(rawValue, field.key) : rawValue)
                  : '';

                return (
                  <div key={field.key} className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center justify-between flex-wrap gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--text-secondary)]">{field.label}</span>
                        {isSensitiveField && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-300 border border-amber-500/25 inline-flex items-center gap-1">
                            <Icons.Lock size={9} />
                            <span>Masked</span>
                          </span>
                        )}
                      </div>

                      {manualIdentityEdit ? (
                        <input
                          type="text"
                          value={identityForm?.[field.key] || ''}
                          onChange={(e) => setIdentityForm({ ...identityForm, [field.key]: e.target.value })}
                          placeholder={field.hint}
                          className="form-input mt-2 max-w-sm"
                        />
                      ) : (
                        <div className="mt-1">
                          {rawValue ? (
                            <span className="font-mono text-sm font-semibold text-white">{displayVal}</span>
                          ) : (
                            <span className="text-xs italic text-slate-500">Not extracted yet — {field.hint}</span>
                          )}
                        </div>
                      )}

                      <SourceDocBadge
                        linkKey={field.linkKey}
                        sourceDocLinks={profile.sourceDocLinks}
                        documents={documents}
                        onOpenDoc={openDocumentAnalysis}
                      />
                    </div>

                    {!manualIdentityEdit && rawValue && isSensitiveField && (
                      <button
                        type="button"
                        onClick={() => setRevealedIdentity(prev => ({ ...prev, [field.key]: !prev[field.key] }))}
                        className="btn-outline-sm"
                      >
                        <Icons.Eye size={13} />
                        <span>{isRevealed ? 'Hide' : 'Reveal'}</span>
                      </button>
                    )}
                  </div>
                );
              })}

              {manualIdentityEdit && (
                <div className="form-actions-bar">
                  <button
                    type="button"
                    onClick={() => {
                      setIdentityForm(profile.identity || {});
                      setManualIdentityEdit(false);
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Encrypted Identity Details
                  </button>
                </div>
              )}
            </form>

            {/* Connected Identity Documents in Vault */}
            <div className="pt-4 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <h4 className="font-semibold text-sm mb-3" style={{ color: 'var(--text-main)' }}>
                Identity Documents in Vault
              </h4>
              {(() => {
                const idDocs = documents.filter(d => {
                  const cat = (d.category || '').toLowerCase();
                  const nm = (d.name || '').toLowerCase();
                  return cat === 'identity' || /aadhaar|pan|passport|birth|college_id/.test(nm);
                });
                if (idDocs.length === 0) {
                  return (
                    <div className="empty-state-card py-6">
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        No identity documents in Document Vault yet. Upload Aadhaar, PAN, Passport, or Birth Certificate above.
                      </p>
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {idDocs.map(doc => (
                      <div key={doc.id} className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center justify-between flex-wrap gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{doc.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {doc.fileType?.toUpperCase()} • {doc.fileSize} • {doc.status === 'verified' ? 'Verified' : doc.status === 'analyzed' ? 'AI Analyzed' : 'Pending Review'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => handleOpenDocPreview(doc)} className="btn-outline-sm">
                            <Icons.Eye size={13} />
                            <span>Open</span>
                          </button>
                          <button type="button" onClick={() => openDocumentAnalysis(doc)} className="btn-primary-sm">
                            <Icons.Sparkles size={13} />
                            <span>Analyze with Gemini</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* 4. EDUCATION DETAILS */}
        {activeSubTab === 'education' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Education Details ({profile?.education?.length || 0})</h3>
                <p className="card-subheading">Degrees, universities, GPA, and academic honors</p>
              </div>
              <button 
                onClick={() => {
                  setEduErrors({});
                  setIsEduModalOpen(true);
                }}
                className="btn-primary-sm"
              >
                <Icons.Plus size={16} />
                <span>Add Degree</span>
              </button>
            </div>

            {(!profile?.education || profile.education.length === 0) ? (
              <div className="empty-state-card">
                <div className="empty-state-icon">
                  <Icons.GraduationCap size={24} />
                </div>
                <h4 className="empty-state-title">No education records added yet</h4>
                <p className="empty-state-desc">
                  Add your colleges, universities, and degrees so that Checkmate AI can auto-fill academic questionnaires.
                </p>
                <button 
                  onClick={() => setIsEduModalOpen(true)}
                  className="btn-primary-sm"
                >
                  <Icons.Plus size={15} />
                  <span>Add First Degree</span>
                </button>
              </div>
            ) : (
              <div className="experience-cards-list">
                {profile.education.map((edu) => {
                  const degreeCert = edu.documents?.degreeCertificate;
                  const marksheet = edu.documents?.marksheet;
                  const additionalDocs = Array.isArray(edu.documents?.additional) ? edu.documents.additional : [];

                  return (
                    <div key={edu.id} className="experience-entry-card flex-col">
                      <div className="flex items-start gap-4 w-full">
                        <div className="exp-icon-col icon-tint-primary">
                          <Icons.GraduationCap size={22} />
                        </div>
                        <div className="exp-info-col">
                          <div className="flex items-start justify-between flex-wrap gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="exp-title">{edu.degree}{edu.major ? ` - ${edu.major}` : ''}</h4>
                                {degreeCert ? (
                                  <span className="badge-pill-success flex items-center gap-1">
                                    <Icons.CheckCircle size={11} />
                                    <span>Degree Certificate Verified</span>
                                  </span>
                                ) : (
                                  <span className="badge-pill-soft text-slate-400 flex items-center gap-1">
                                    <Icons.AlertCircle size={11} />
                                    <span>Certificate Not Uploaded</span>
                                  </span>
                                )}
                              </div>
                              <div className="exp-subtitle">{edu.institution}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              {edu.graduationYear && (
                                <span className="exp-period-badge">Graduated {edu.graduationYear}</span>
                              )}
                              <button 
                                onClick={() => deleteEducation(edu.id)}
                                className="icon-action-btn"
                                style={{ color: 'var(--color-rose-text)' }}
                                title="Remove education record"
                              >
                                <Icons.Trash2 size={16} />
                              </button>
                            </div>
                          </div>

                          <div className="exp-meta-row">
                            {edu.gpa && <span className="exp-meta-tag">GPA: {edu.gpa}</span>}
                            {edu.honors && <span className="exp-meta-tag honors">{edu.honors}</span>}
                          </div>

                          {/* Source Document Link (FEATURE 1.D) */}
                          {edu.sourceDocName && (
                            <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-400">
                              <span className="text-slate-500">Source:</span>
                              {documents.some(d => d.id === edu.sourceDocId) ? (
                                <button
                                  type="button"
                                  onClick={() => openDocumentAnalysis(edu.sourceDocId)}
                                  className="text-blue-400 hover:text-blue-300 font-medium underline inline-flex items-center gap-1"
                                  title="Open original verified document in Vault"
                                >
                                  <span>{edu.sourceDocName}</span>
                                  <Icons.ExternalLink size={11} />
                                </button>
                              ) : (
                                <span className="text-slate-500 italic" title="The source document was deleted from Document Vault, but your profile information is safely retained.">
                                  {edu.sourceDocName} (Document removed from Vault)
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Document Vault Integration Area for this Education Record */}
                      <div className="edu-docs-section">
                        <div className="edu-docs-header">
                          <div className="edu-docs-title-wrap">
                            <Icons.FileText size={14} className="text-blue-400" />
                            <span className="edu-docs-title">Document Vault Credentials</span>
                            <span className="badge-pill-soft text-[10.5px]">Auto-Synced with Vault</span>
                          </div>
                          <span className="text-xs text-slate-400">PDF, JPG, PNG (Max 15MB)</span>
                        </div>

                        <div className="edu-docs-grid">
                          {/* 1. Degree Certificate Slot */}
                          <div className="edu-doc-slot">
                            <div className="edu-doc-slot-label">
                              <span>1. Degree Certificate</span>
                              {degreeCert ? (
                                <span className="text-[10px] text-emerald-400 font-medium">Uploaded</span>
                              ) : (
                                <span className="text-[10px] text-slate-500">Optional</span>
                              )}
                            </div>

                            {degreeCert ? (
                              <div className="edu-doc-card">
                                <div className="edu-doc-file-info">
                                  <div className={`edu-doc-type-icon ${degreeCert.fileType.toLowerCase()}`}>
                                    {degreeCert.fileType}
                                  </div>
                                  <div className="edu-doc-details">
                                    <div className="edu-doc-name" title={degreeCert.name}>{degreeCert.name}</div>
                                    <div className="edu-doc-meta">
                                      <span>{degreeCert.fileSize}</span>
                                      <span>•</span>
                                      <span className="text-emerald-400 font-medium">Verified</span>
                                    </div>
                                  </div>
                                </div>
                                <div className="edu-doc-actions">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDocPreview(degreeCert)}
                                    className="edu-doc-action-btn"
                                    title="Preview Certificate"
                                  >
                                    <Icons.Eye size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => downloadDocument(degreeCert)}
                                    className="edu-doc-action-btn"
                                    title="Download Certificate"
                                  >
                                    <Icons.Download size={14} />
                                  </button>
                                  <label 
                                    htmlFor={`replace-cert-${edu.id}`} 
                                    className="edu-doc-action-btn cursor-pointer"
                                    title="Replace Certificate"
                                  >
                                    <Icons.RefreshCw size={14} />
                                    <input
                                      id={`replace-cert-${edu.id}`}
                                      type="file"
                                      accept=".pdf,.jpg,.jpeg,.png"
                                      className="hidden"
                                      onChange={(e) => handleDocFileUpload(edu.id, 'degreeCertificate', e)}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEducationDoc(edu.id, degreeCert.docId, 'degreeCertificate', degreeCert.name)}
                                    className="edu-doc-action-btn danger"
                                    title="Delete Certificate"
                                  >
                                    <Icons.Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label htmlFor={`upload-cert-${edu.id}`} className="edu-doc-dropzone">
                                <div className="flex items-center gap-2">
                                  <div className="w-8 h-8 rounded bg-blue-500/10 text-blue-400 flex items-center justify-center flex-shrink-0">
                                    <Icons.Upload size={14} />
                                  </div>
                                  <div>
                                    <div className="edu-doc-dropzone-text">Upload Degree Certificate</div>
                                    <div className="text-[10.5px] text-slate-500">Attach diploma or degree proof</div>
                                  </div>
                                </div>
                                <span className="btn-secondary-sm text-[11px] py-1 px-2.5 pointer-events-none">Choose File</span>
                                <input
                                  id={`upload-cert-${edu.id}`}
                                  type="file"
                                  accept=".pdf,.jpg,.jpeg,.png"
                                  className="hidden"
                                  onChange={(e) => handleDocFileUpload(edu.id, 'degreeCertificate', e)}
                                />
                              </label>
                            )}
                          </div>

                          {/* 2. Marksheet / Transcript Slot */}
                          <div className="edu-doc-slot">
                            <div className="edu-doc-slot-label">
                              <span>2. Official Marksheet / Transcript</span>
                              {marksheet ? (
                                <span className="text-[10px] text-emerald-400 font-medium">Uploaded</span>
                              ) : (
                                <span className="text-[10px] text-slate-500">Optional</span>
                              )}
                            </div>

                            {marksheet ? (
                              <div className="edu-doc-card">
                                <div className="edu-doc-file-info">
                                  <div className={`edu-doc-type-icon ${marksheet.fileType.toLowerCase()}`}>
                                    {marksheet.fileType}
                                  </div>
                                  <div className="edu-doc-details">
                                    <div className="edu-doc-name" title={marksheet.name}>{marksheet.name}</div>
                                    <div className="edu-doc-meta">
                                      <span>{marksheet.fileSize}</span>
                                      <span>•</span>
                                      <span className="text-emerald-400 font-medium">Verified</span>
                                    </div>
                                  </div>
                                </div>
                                <div className="edu-doc-actions">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDocPreview(marksheet)}
                                    className="edu-doc-action-btn"
                                    title="Preview Marksheet"
                                  >
                                    <Icons.Eye size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => downloadDocument(marksheet)}
                                    className="edu-doc-action-btn"
                                    title="Download Marksheet"
                                  >
                                    <Icons.Download size={14} />
                                  </button>
                                  <label 
                                    htmlFor={`replace-mark-${edu.id}`} 
                                    className="edu-doc-action-btn cursor-pointer"
                                    title="Replace Marksheet"
                                  >
                                    <Icons.RefreshCw size={14} />
                                    <input
                                      id={`replace-mark-${edu.id}`}
                                      type="file"
                                      accept=".pdf,.jpg,.jpeg,.png"
                                      className="hidden"
                                      onChange={(e) => handleDocFileUpload(edu.id, 'marksheet', e)}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEducationDoc(edu.id, marksheet.docId, 'marksheet', marksheet.name)}
                                    className="edu-doc-action-btn danger"
                                    title="Delete Marksheet"
                                  >
                                    <Icons.Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label htmlFor={`upload-mark-${edu.id}`} className="edu-doc-dropzone">
                                <div className="flex items-center gap-2">
                                  <div className="w-8 h-8 rounded bg-blue-500/10 text-blue-400 flex items-center justify-center flex-shrink-0">
                                    <Icons.Upload size={14} />
                                  </div>
                                  <div>
                                    <div className="edu-doc-dropzone-text">Upload Marksheet / Transcript</div>
                                    <div className="text-[10.5px] text-slate-500">Official semester or final grades</div>
                                  </div>
                                </div>
                                <span className="btn-secondary-sm text-[11px] py-1 px-2.5 pointer-events-none">Choose File</span>
                                <input
                                  id={`upload-mark-${edu.id}`}
                                  type="file"
                                  accept=".pdf,.jpg,.jpeg,.png"
                                  className="hidden"
                                  onChange={(e) => handleDocFileUpload(edu.id, 'marksheet', e)}
                                />
                              </label>
                            )}
                          </div>
                        </div>

                        {/* 3. Additional Education Documents (Optional) */}
                        <div className="mt-3">
                          <div className="edu-doc-slot-label mb-1.5">
                            <span>3. Additional Academic Documents ({additionalDocs.length})</span>
                            <label htmlFor={`upload-add-${edu.id}`} className="text-xs text-blue-400 hover:text-blue-300 font-medium cursor-pointer flex items-center gap-1">
                              <Icons.Plus size={13} />
                              <span>Add Document</span>
                              <input
                                id={`upload-add-${edu.id}`}
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                className="hidden"
                                onChange={(e) => handleDocFileUpload(edu.id, 'additional', e)}
                              />
                            </label>
                          </div>

                          {additionalDocs.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                              {additionalDocs.map((addDoc) => (
                                <div key={addDoc.docId} className="edu-doc-card">
                                  <div className="edu-doc-file-info">
                                    <div className={`edu-doc-type-icon ${addDoc.fileType.toLowerCase()}`}>
                                      {addDoc.fileType}
                                    </div>
                                    <div className="edu-doc-details">
                                      <div className="edu-doc-name" title={addDoc.name}>{addDoc.name}</div>
                                      <div className="edu-doc-meta">
                                        <span>{addDoc.fileSize}</span>
                                        <span>•</span>
                                        <span className="text-emerald-400 font-medium">Vault Verified</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="edu-doc-actions">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDocPreview(addDoc)}
                                      className="edu-doc-action-btn"
                                      title="Preview Document"
                                    >
                                      <Icons.Eye size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => downloadDocument(addDoc)}
                                      className="edu-doc-action-btn"
                                      title="Download Document"
                                    >
                                      <Icons.Download size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteEducationDoc(edu.id, addDoc.docId, 'additional', addDoc.name)}
                                      className="edu-doc-action-btn danger"
                                      title="Delete Document"
                                    >
                                      <Icons.Trash2 size={14} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 italic pl-1">
                              No additional certificates or letters uploaded yet. (Optional)
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. EMPLOYMENT DETAILS */}
        {activeSubTab === 'employment' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Employment History ({profile?.employment?.length || 0})</h3>
                <p className="card-subheading">Professional work experience and responsibilities</p>
              </div>
              <button 
                onClick={() => {
                  setEmpErrors({});
                  setIsEmpModalOpen(true);
                }}
                className="btn-primary-sm"
              >
                <Icons.Plus size={16} />
                <span>Add Position</span>
              </button>
            </div>

            {(!profile?.employment || profile.employment.length === 0) ? (
              <div className="empty-state-card">
                <div className="empty-state-icon">
                  <Icons.Briefcase size={24} />
                </div>
                <h4 className="empty-state-title">No employment records added yet</h4>
                <p className="empty-state-desc">
                  Add your current and previous job positions to auto-complete employment history on standard job applications.
                </p>
                <button 
                  onClick={() => setIsEmpModalOpen(true)}
                  className="btn-primary-sm"
                >
                  <Icons.Plus size={15} />
                  <span>Add First Position</span>
                </button>
              </div>
            ) : (
              <div className="experience-cards-list">
                {profile.employment.map((emp) => (
                  <div key={emp.id} className="experience-entry-card">
                    <div className="exp-icon-col icon-tint-sky">
                      <Icons.Briefcase size={22} />
                    </div>
                    <div className="exp-info-col">
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="exp-title">{emp.title}</h4>
                          <div className="exp-subtitle">
                            {emp.company}{emp.location ? ` • ${emp.location}` : ''}
                          </div>
                        </div>
                        <span className={`exp-period-badge ${emp.current ? 'current' : ''}`}>
                          {emp.startDate || 'Start Date'} — {emp.endDate || 'Present'}
                        </span>
                      </div>

                      {emp.description && (
                        <p className="exp-description">{emp.description}</p>
                      )}

                      {/* Source Document Link (FEATURE 1.D) */}
                      {emp.sourceDocName && (
                        <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-400">
                          <span className="text-slate-500">Source:</span>
                          {documents.some(d => d.id === emp.sourceDocId) ? (
                            <button
                              type="button"
                              onClick={() => openDocumentAnalysis(emp.sourceDocId)}
                              className="text-blue-400 hover:text-blue-300 font-medium underline inline-flex items-center gap-1"
                              title="Open original verified document in Vault"
                            >
                              <span>{emp.sourceDocName}</span>
                              <Icons.ExternalLink size={11} />
                            </button>
                          ) : (
                            <span className="text-slate-500 italic" title="The source document was deleted from Document Vault, but your profile information is safely retained.">
                              {emp.sourceDocName} (Document removed from Vault)
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="exp-actions-col">
                      <button 
                        onClick={() => deleteEmployment(emp.id)}
                        className="icon-action-btn"
                        style={{ color: 'var(--color-rose-text)' }}
                        title="Remove position"
                      >
                        <Icons.Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 6. SKILLS & CERTIFICATIONS */}
        {activeSubTab === 'skills' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Skills & Competencies</h3>
                <p className="card-subheading">Key competencies automatically matched against application requirements</p>
              </div>
            </div>

            {/* Add skill input */}
            <form onSubmit={handleAddSkill} className="skill-input-form">
              <input
                type="text"
                placeholder="Add a new skill (e.g. React, Project Management, HIPAA Compliance)..."
                value={newSkillInput}
                onChange={(e) => setNewSkillInput(e.target.value)}
                className="form-input flex-1"
              />
              <button type="submit" className="btn-primary">
                <Icons.Plus size={16} />
                <span>Add Skill</span>
              </button>
            </form>

            {/* Skills Tag Cloud */}
            {(!skillsList || skillsList.length === 0) ? (
              <div className="empty-state-card py-6 mb-6">
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  No skills listed yet. Type in a skill above and press Enter.
                </p>
              </div>
            ) : (
              <div className="skills-cloud-wrap mb-6">
                {skillsList.map((skill) => (
                  <span key={skill} className="skill-chip">
                    <span>{skill}</span>
                    <button 
                      onClick={() => handleRemoveSkill(skill)}
                      className="skill-remove-btn"
                      title={`Remove ${skill}`}
                    >
                      <Icons.X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Certifications preview & addition */}
            <div className="pt-6 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-sm" style={{ color: 'var(--text-main)' }}>
                  Professional Certifications ({certsList.length})
                </h4>
              </div>

              {/* Add certification form */}
              <form onSubmit={handleAddCert} className="skill-input-form mb-4">
                <input
                  type="text"
                  placeholder="Add a certification (e.g. AWS Certified Solutions Architect, PMP)..."
                  value={newCertInput}
                  onChange={(e) => setNewCertInput(e.target.value)}
                  className="form-input flex-1"
                />
                <button type="submit" className="btn-secondary">
                  <Icons.Plus size={16} />
                  <span>Add Certification</span>
                </button>
              </form>

              {certsList.length === 0 ? (
                <div className="empty-state-card py-6">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    No certifications added yet. Add industry licenses or certificates.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {certsList.map((cert) => (
                    <div key={cert} className="cert-item-card justify-between">
                      <div className="flex items-center gap-2">
                        <Icons.ShieldCheck size={16} className="flex-shrink-0" style={{ color: 'var(--color-emerald-text)' }} />
                        <span>{cert}</span>
                      </div>
                      <button 
                        onClick={() => handleRemoveCert(cert)}
                        className="skill-remove-btn"
                        title={`Remove ${cert}`}
                      >
                        <Icons.X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Linked Skill Certificates from Vault */}
            {documents.some(d => /skill|certificate|internship/i.test(d.name || '')) && (
              <div className="pt-6 mt-6 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <h4 className="font-semibold text-sm mb-2.5" style={{ color: 'var(--text-main)' }}>
                  Linked Skill &amp; Certification Documents
                </h4>
                <div className="space-y-2">
                  {documents
                    .filter(d => /skill|internship/i.test(d.name || '') || (d.category || '').toLowerCase() === 'certifications')
                    .map(doc => (
                      <div key={doc.id} className="p-3 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center justify-between text-xs gap-2">
                        <span className="text-slate-200 font-medium truncate">{doc.name}</span>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button type="button" onClick={() => handleOpenDocPreview(doc)} className="btn-outline-sm">
                            <Icons.Eye size={12} />
                            <span>View</span>
                          </button>
                          <button type="button" onClick={() => openDocumentAnalysis(doc)} className="btn-outline-sm">
                            <Icons.Sparkles size={12} />
                            <span>Analyze</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Additional Profile Notes */}
            <div className="pt-6 mt-6 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <h4 className="font-semibold text-sm mb-2" style={{ color: 'var(--text-main)' }}>
                Additional Applicant Notes
              </h4>
              <textarea
                rows={3}
                placeholder="Any special disclosures, security clearances, or notes for application autofill..."
                value={additionalNotes}
                onChange={(e) => {
                  setAdditionalNotes(e.target.value);
                  updateProfileSection('additionalNotes', e.target.value);
                }}
                className="form-textarea"
              />
            </div>
          </div>
        )}

        {/* 6B. EMERGENCY CONTACTS */}
        {activeSubTab === 'emergency' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Emergency Contacts ({profile?.emergencyContacts?.length || 0})</h3>
                <p className="card-subheading">Trusted family or guardian contacts used for institutional &amp; HR forms</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingEmergency(!isAddingEmergency)}
                className="btn-primary-sm"
              >
                <Icons.Plus size={14} />
                <span>{isAddingEmergency ? 'Close Form' : 'Add Contact'}</span>
              </button>
            </div>

            {isAddingEmergency && (
              <form onSubmit={handleAddEmergencyContact} className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] mb-5 profile-form-grid">
                <div className="form-group">
                  <label className="form-label">Contact Full Name *</label>
                  <input
                    type="text"
                    value={newEmergency.name}
                    onChange={(e) => setNewEmergency({ ...newEmergency, name: e.target.value })}
                    placeholder="Full name"
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Relationship</label>
                  <input
                    type="text"
                    value={newEmergency.relationship}
                    onChange={(e) => setNewEmergency({ ...newEmergency, relationship: e.target.value })}
                    placeholder="e.g. Father, Mother, Spouse"
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone Number *</label>
                  <input
                    type="text"
                    value={newEmergency.phone}
                    onChange={(e) => setNewEmergency({ ...newEmergency, phone: e.target.value })}
                    placeholder="+91-00000-00000"
                    className="form-input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address</label>
                  <input
                    type="email"
                    value={newEmergency.email}
                    onChange={(e) => setNewEmergency({ ...newEmergency, email: e.target.value })}
                    placeholder="Optional"
                    className="form-input"
                  />
                </div>
                <div className="form-group col-span-full">
                  <label className="form-label">Contact Address</label>
                  <input
                    type="text"
                    value={newEmergency.address}
                    onChange={(e) => setNewEmergency({ ...newEmergency, address: e.target.value })}
                    placeholder="Optional address"
                    className="form-input"
                  />
                </div>
                <div className="form-actions-bar col-span-full">
                  <button type="button" onClick={() => setIsAddingEmergency(false)} className="btn-secondary">Cancel</button>
                  <button type="submit" className="btn-primary">Save Emergency Contact</button>
                </div>
              </form>
            )}

            {(!profile?.emergencyContacts || profile.emergencyContacts.length === 0) ? (
              <div className="empty-state-card">
                <Icons.Phone size={36} className="empty-icon" />
                <h4>No Emergency Contacts Added</h4>
                <p>Add a family or guardian contact for university and HR onboarding forms.</p>
              </div>
            ) : (
              <div className="experience-cards-list">
                {profile.emergencyContacts.map((ec) => (
                  <div key={ec.id} className="experience-entry-card">
                    <div className="entry-card-top">
                      <div>
                        <h4 className="entry-title">{ec.name}</h4>
                        <div className="entry-subtitle">{ec.relationship || ec.relation} • {ec.phone}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveEmergencyContact(ec.id)}
                        className="icon-delete-btn"
                        title="Remove emergency contact"
                      >
                        <Icons.Trash2 size={15} />
                      </button>
                    </div>
                    {(ec.email || ec.address) && (
                      <div className="text-xs text-slate-400 mt-1 space-y-0.5">
                        {ec.email && <div>Email: {ec.email}</div>}
                        {ec.address && <div>Address: {ec.address}</div>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 6C. OTHER INFORMATION & LANGUAGES */}
        {activeSubTab === 'other' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Other Information</h3>
                <p className="card-subheading">Languages known, optional encrypted scholarship bank fields, and applicant notes</p>
              </div>
              {isEditing ? (
                <span className="badge-pill-warning">Editing Mode Active</span>
              ) : (
                <button onClick={() => setIsEditing(true)} className="btn-secondary-sm">
                  <Icons.Edit3 size={14} />
                  <span>Edit Bank / Other Info</span>
                </button>
              )}
            </div>

            {/* Languages Known */}
            <div className="mb-6">
              <h4 className="font-semibold text-sm mb-2" style={{ color: 'var(--text-main)' }}>
                Languages Known
              </h4>
              <form onSubmit={handleAddLanguage} className="skill-input-form">
                <input
                  type="text"
                  placeholder="Add a language (e.g. English, Hindi, Marathi)..."
                  value={newLanguageInput}
                  onChange={(e) => setNewLanguageInput(e.target.value)}
                  className="form-input flex-1"
                />
                <button type="submit" className="btn-primary">
                  <Icons.Plus size={16} />
                  <span>Add Language</span>
                </button>
              </form>
              <div className="skills-cloud-wrap mt-3">
                {(otherForm?.languagesKnown || []).length === 0 ? (
                  <span className="text-xs text-slate-500">No languages listed yet.</span>
                ) : (
                  otherForm.languagesKnown.map((lang) => (
                    <span key={lang} className="skill-chip">
                      <span>{lang}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveLanguage(lang)}
                        className="skill-remove-btn"
                        title={`Remove ${lang}`}
                      >
                        <Icons.X size={12} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Optional Fictional / Encrypted Bank Info */}
            <form onSubmit={handleSaveOther} className="pt-5 border-t profile-form-grid" style={{ borderColor: 'var(--border-color)' }}>
              <div className="col-span-full flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h4 className="font-semibold text-sm flex items-center gap-2" style={{ color: 'var(--text-main)' }}>
                    <span>Optional Bank Details (Scholarship / Payroll)</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      AES-GCM Encrypted
                    </span>
                  </h4>
                  <p className="text-xs text-slate-400">Account and IFSC details are masked by default and stripped from plain localStorage.</p>
                </div>
                {!isEditing && (otherForm.bankAccountNumber || otherForm.ifscCode) && (
                  <button
                    type="button"
                    onClick={() => setRevealedBank(prev => !prev)}
                    className="btn-outline-sm"
                  >
                    <Icons.Eye size={13} />
                    <span>{revealedBank ? 'Hide Account' : 'Reveal Account'}</span>
                  </button>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Bank Name</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Optional bank name"
                  value={otherForm.bankName || ''}
                  onChange={(e) => setOtherForm({ ...otherForm, bankName: e.target.value })}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Account Number (Masked)</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Encrypted when stored"
                  value={
                    isEditing
                      ? (otherForm.bankAccountNumber || '')
                      : (revealedBank
                          ? (otherForm.bankAccountNumber || '')
                          : maskSensitiveValue(otherForm.bankAccountNumber || '', 'bankAccountNumber'))
                  }
                  onChange={(e) => setOtherForm({ ...otherForm, bankAccountNumber: e.target.value })}
                  className="form-input font-mono"
                />
              </div>

              <div className="form-group">
                <label className="form-label">IFSC Code (Masked)</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  placeholder="Optional IFSC"
                  value={
                    isEditing
                      ? (otherForm.ifscCode || '')
                      : (revealedBank
                          ? (otherForm.ifscCode || '')
                          : maskSensitiveValue(otherForm.ifscCode || '', 'ifscCode'))
                  }
                  onChange={(e) => setOtherForm({ ...otherForm, ifscCode: e.target.value })}
                  className="form-input font-mono"
                />
              </div>

              {isEditing && (
                <div className="form-actions-bar col-span-full">
                  <button
                    type="button"
                    onClick={() => {
                      setOtherForm(profile.other || {});
                      setIsEditing(false);
                    }}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Other Details
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* 7. APPEND INFORMATION WORKSPACE (Requirement 9) */}
        {activeSubTab === 'append' && (
          <div>
            <div className="section-card-header">
              <div>
                <h3 className="card-heading">Data Integration & Append Workspace</h3>
                <p className="card-subheading">
                  Safely merge newly discovered or extracted information into your master profile
                </p>
              </div>
            </div>

            <p className="text-xs mb-4" style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              This reusable ingestion function (<code>appendProfileInfo</code>) allows external form extractors or background parsers to append newly supplied personal data, employment history, degrees, or skills without destructively overwriting your existing profile.
            </p>

            <form onSubmit={handleExecuteAppend} className="space-y-4">
              <div>
                <label className="form-label">JSON Payload to Append / Merge:</label>
                <textarea
                  rows={8}
                  value={appendPayloadJson}
                  onChange={(e) => setAppendPayloadJson(e.target.value)}
                  className="json-append-box"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAppendPayloadJson(JSON.stringify({
                      personal: { preferredName: "Alex" },
                      skills: ["TypeScript", "Next.js", "Tailwind CSS"],
                      education: [{
                        institution: "MIT OpenCourseWare",
                        degree: "Certificate of Completion",
                        major: "Distributed Systems",
                        graduationYear: "2025"
                      }]
                    }, null, 2));
                  }}
                  className="btn-secondary"
                >
                  Load Sample Append Data
                </button>

                <button type="submit" className="btn-primary">
                  <Icons.Zap size={16} />
                  <span>Execute appendProfileInfo</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Add Education Modal */}
      <Modal
        isOpen={isEduModalOpen}
        onClose={() => setIsEduModalOpen(false)}
        title="Add Education Record"
      >
        <form onSubmit={handleCreateEducation} className="space-y-4">
          <div className="form-group">
            <label className="form-label">Institution / University *</label>
            <input
              type="text"
              placeholder="e.g. Stanford University"
              value={newEdu.institution}
              onChange={(e) => {
                setNewEdu({ ...newEdu, institution: e.target.value });
                if (eduErrors.institution) setEduErrors({ ...eduErrors, institution: null });
              }}
              className={`form-input ${eduErrors.institution ? 'error' : ''}`}
            />
            {eduErrors.institution && (
              <span className="field-error-text">{eduErrors.institution}</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Degree *</label>
              <input
                type="text"
                placeholder="e.g. Bachelor of Science"
                value={newEdu.degree}
                onChange={(e) => {
                  setNewEdu({ ...newEdu, degree: e.target.value });
                  if (eduErrors.degree) setEduErrors({ ...eduErrors, degree: null });
                }}
                className={`form-input ${eduErrors.degree ? 'error' : ''}`}
              />
              {eduErrors.degree && (
                <span className="field-error-text">{eduErrors.degree}</span>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Major / Field</label>
              <input
                type="text"
                placeholder="e.g. Computer Science"
                value={newEdu.major}
                onChange={(e) => setNewEdu({ ...newEdu, major: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Graduation Year</label>
              <input
                type="text"
                placeholder="e.g. 2024"
                value={newEdu.graduationYear}
                onChange={(e) => {
                  setNewEdu({ ...newEdu, graduationYear: e.target.value });
                  if (eduErrors.graduationYear) setEduErrors({ ...eduErrors, graduationYear: null });
                }}
                className={`form-input ${eduErrors.graduationYear ? 'error' : ''}`}
              />
              {eduErrors.graduationYear && (
                <span className="field-error-text">{eduErrors.graduationYear}</span>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">GPA (Optional)</label>
              <input
                type="text"
                placeholder="e.g. 3.9 / 4.0"
                value={newEdu.gpa}
                onChange={(e) => setNewEdu({ ...newEdu, gpa: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Honors / Distinctions</label>
            <input
              type="text"
              placeholder="e.g. Magna Cum Laude, Dean's List"
              value={newEdu.honors}
              onChange={(e) => setNewEdu({ ...newEdu, honors: e.target.value })}
              className="form-input"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
            <button type="button" onClick={() => setIsEduModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Add Record
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Employment Modal */}
      <Modal
        isOpen={isEmpModalOpen}
        onClose={() => setIsEmpModalOpen(false)}
        title="Add Employment Position"
      >
        <form onSubmit={handleCreateEmployment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Job Title *</label>
              <input
                type="text"
                placeholder="e.g. Senior Software Engineer"
                value={newEmp.title}
                onChange={(e) => {
                  setNewEmp({ ...newEmp, title: e.target.value });
                  if (empErrors.title) setEmpErrors({ ...empErrors, title: null });
                }}
                className={`form-input ${empErrors.title ? 'error' : ''}`}
              />
              {empErrors.title && (
                <span className="field-error-text">{empErrors.title}</span>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Company Name *</label>
              <input
                type="text"
                placeholder="e.g. Acme Corp"
                value={newEmp.company}
                onChange={(e) => {
                  setNewEmp({ ...newEmp, company: e.target.value });
                  if (empErrors.company) setEmpErrors({ ...empErrors, company: null });
                }}
                className={`form-input ${empErrors.company ? 'error' : ''}`}
              />
              {empErrors.company && (
                <span className="field-error-text">{empErrors.company}</span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Location</label>
            <input
              type="text"
              placeholder="e.g. San Francisco, CA (Remote)"
              value={newEmp.location}
              onChange={(e) => setNewEmp({ ...newEmp, location: e.target.value })}
              className="form-input"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Start Date</label>
              <input
                type="text"
                placeholder="e.g. 2022-01"
                value={newEmp.startDate}
                onChange={(e) => setNewEmp({ ...newEmp, startDate: e.target.value })}
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label">End Date</label>
              <input
                type="text"
                placeholder="e.g. Present"
                value={newEmp.endDate}
                onChange={(e) => setNewEmp({ ...newEmp, endDate: e.target.value })}
                className="form-input"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Responsibilities & Impact</label>
            <textarea
              rows={3}
              placeholder="Key responsibilities, technologies used, leadership achievements..."
              value={newEmp.description}
              onChange={(e) => setNewEmp({ ...newEmp, description: e.target.value })}
              className="form-textarea"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
            <button type="button" onClick={() => setIsEmpModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Position
            </button>
          </div>
        </form>
      </Modal>

      {/* Document Live Preview Modal */}
      {previewDoc && (
        <Modal
          isOpen={!!previewDoc}
          onClose={handleCloseDocPreview}
          title={`Document Preview: ${previewDoc.name}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4">
            <div className="modal-info-box">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Document:</span>
                  <span className="font-semibold" style={{ color: 'var(--text-main)' }}>{previewDoc.name}</span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Format & Size:</span>
                  <span className="font-mono uppercase font-medium" style={{ color: 'var(--text-main)' }}>
                    .{previewDoc.fileType} ({previewDoc.fileSize})
                  </span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Status:</span>
                  <span className="font-semibold text-emerald-400">Vault Indexed & Verified</span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Upload Date:</span>
                  <span className="font-medium" style={{ color: 'var(--text-main)' }}>{previewDoc.uploadDate || 'Recent'}</span>
                </div>
              </div>
            </div>

            {/* Live Media View */}
            <div className="rounded-2xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-input)] flex items-center justify-center p-2 min-h-64">
              {previewDocBlobUrl ? (
                previewDoc.fileType === 'pdf' ? (
                  <iframe 
                    src={previewDocBlobUrl} 
                    title="PDF Preview"
                    className="w-full h-96 rounded border-0"
                  />
                ) : (
                  <img 
                    src={previewDocBlobUrl} 
                    alt={previewDoc.name} 
                    className="max-h-96 w-auto object-contain rounded"
                  />
                )
              ) : (
                <div className="text-center py-12 px-4">
                  <Icons.FileCheck size={48} className="mx-auto text-blue-400 mb-3" />
                  <h4 className="text-sm font-semibold text-slate-200">Official Education Record</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    This document is securely indexed in the Checkmate AI Document Vault and ready for automatic cross-matching.
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <button type="button" onClick={handleCloseDocPreview} className="btn-secondary">
                Close Preview
              </button>
              <button 
                type="button" 
                onClick={() => downloadDocument(previewDoc)} 
                className="btn-primary"
              >
                <Icons.Download size={15} />
                <span>Download Document</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Duplicate Education Document Modal (FEATURE 2) */}
      {eduDuplicateDoc && (
        <Modal
          isOpen={Boolean(eduDuplicateDoc)}
          onClose={() => setEduDuplicateDoc(null)}
          title="Duplicate Document Detected"
        >
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
              <Icons.AlertCircle size={22} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <h4 className="font-semibold text-white text-sm">This document already exists in your Document Vault.</h4>
                <p className="text-slate-300 leading-relaxed text-xs">
                  An identical verified copy of this document is already stored in your vault as <strong className="text-white">{eduDuplicateDoc?.name}</strong>. Checkmate AI prevents creating redundant duplicate files.
                </p>
                <div className="mt-2 p-3 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="doc-icon-badge pdf text-[10px]">{eduDuplicateDoc.fileType?.toUpperCase() || 'DOC'}</span>
                    <div>
                      <span className="font-semibold text-white text-xs block">{eduDuplicateDoc.name}</span>
                      <span className="text-[11px] text-slate-400">{eduDuplicateDoc.category} • {eduDuplicateDoc.fileSize}</span>
                    </div>
                  </div>
                  <span className="badge-pill-success text-[10px]">Verified in Vault</span>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setEduDuplicateDoc(null)}
                className="btn-secondary text-xs"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  const doc = eduDuplicateDoc;
                  setEduDuplicateDoc(null);
                  if (doc) openDocumentAnalysis(doc);
                }}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                <Icons.FileText size={14} />
                <span>Open in Document Vault</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
