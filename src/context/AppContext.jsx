/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { initialSettings } from '../data/mockData';
import {
  saveProfileToStorage,
  clearProfileFromStorage,
  calculateProfileCompleteness,
  appendProfileInfo as appendProfileInfoService,
  remapProfileDocumentIds
} from '../services/profileStorage';
import {
  loadDocumentsMetadata,
  saveDocumentsMetadata,
  validateDocumentFile,
  saveDocumentFile,
  getDocumentFile,
  deleteDocumentFile,
  deleteProfileDocumentFiles,
  checkDuplicateDocument,
  computeDocumentHash,
  enforceCanonicalDocuments,
  formatFileSize
} from '../services/documentStorage';
import {
  initializeMultiProfileStore,
  loadProfileBundle,
  saveRegistry,
  createProfileRecord,
  updateProfileRegistryMeta,
  deleteProfileRecord,
  seedDemoStorageIfMissing,
  saveProfileSecurely,
  hydrateProfileSensitiveData,
  saveProfileApplications,
  saveProfileActivities,
  getProfileDataKey,
  getProfileDocsKey
} from '../services/multiProfileStorage';
import { deleteSensitiveVault } from '../services/sensitiveCrypto';
import { DEMO_PROFILE_ID } from '../data/demoProfileData';
import { seedDemoDocumentBinaries } from '../services/demoDocumentGenerator';
import {
  DEMO_FORM_ID,
  DEMO_FORM_FILENAME,
  DEMO_FORM_TITLE,
  buildDemoApplicationFormArtifact,
  getDemoApplicationFormMetadata
} from '../services/demoApplicationFormGenerator';
import { loadProfileDemoForms, saveProfileDemoForms } from '../services/multiProfileStorage';
import { persistLearnedFieldToProfileId } from '../services/smartFormProfileLearner';
import { applyApprovedProfileUpdates } from '../services/smartProfileMapping';
import {
  validatePersonalDetails,
  validateContactInfo,
  validateAddressInfo,
  validateEducationRecord,
  validateEmploymentRecord
} from '../services/profileValidation';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [activeTab, setActiveTab] = useState('dashboard');

  // Initialize multi-profile registry & safely migrate any pre-existing data
  const [registry, setRegistry] = useState(() => initializeMultiProfileStore());
  const activeProfileId = registry.activeProfileId;
  const activeProfileIdRef = useRef(activeProfileId);

  useEffect(() => {
    activeProfileIdRef.current = activeProfileId;
  }, [activeProfileId]);

  const initialBundle = useMemo(() => loadProfileBundle(activeProfileId), [activeProfileId]);

  const [profile, setProfile] = useState(initialBundle.profile);
  const [documents, setDocuments] = useState(initialBundle.documents);
  const [completedApplications, setCompletedApplications] = useState(initialBundle.completedApplications);
  const [activities, setActivities] = useState(initialBundle.activities);
  const [settings, setSettings] = useState(initialSettings);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDemoSeeding, setIsDemoSeeding] = useState(false);
  const [analyzingDocument, setAnalyzingDocument] = useState(null);
  const [demoForms, setDemoForms] = useState(() => loadProfileDemoForms(activeProfileId));
  const [selectedFormLaunchId, setSelectedFormLaunchId] = useState(null);

  // Profile Manager Modal State ('create' | 'edit' | 'delete' | null)
  const [profileModalState, setProfileModalState] = useState({
    isOpen: false,
    mode: 'create',
    targetProfileId: null
  });

  const openProfileManager = useCallback((mode = 'create', targetProfileId = null) => {
    setProfileModalState({ isOpen: true, mode, targetProfileId });
  }, []);

  const closeProfileManager = useCallback(() => {
    setProfileModalState(prev => ({ ...prev, isOpen: false }));
  }, []);

  // Active profile metadata & demo mode flag
  const activeProfileMeta = useMemo(
    () => registry.profiles.find(p => p.id === activeProfileId) || registry.profiles[0] || null,
    [registry.profiles, activeProfileId]
  );
  const isDemoMode = Boolean(activeProfileMeta?.isDemo || activeProfileId === DEMO_PROFILE_ID);

  // Helper to hydrate React state synchronously and decrypt AES-GCM sensitive fields asynchronously
  const hydrateProfileState = useCallback((targetId) => {
    const bundle = loadProfileBundle(targetId);
    setProfile(bundle.profile);
    setDocuments(bundle.documents);
    setCompletedApplications(bundle.completedApplications);
    setActivities(bundle.activities);
    setDemoForms(loadProfileDemoForms(targetId));
    setAnalyzingDocument(null);

    hydrateProfileSensitiveData(targetId, bundle.profile)
      .then((hydrated) => {
        if (activeProfileIdRef.current === targetId) {
          setProfile(hydrated);
        }
      })
      .catch(() => {});
  }, []);

  // Hydrate initial active profile's encrypted sensitive identity vault on mount
  useEffect(() => {
    let active = true;
    const initId = activeProfileIdRef.current;
    hydrateProfileSensitiveData(initId, initialBundle.profile)
      .then((hydrated) => {
        if (active && activeProfileIdRef.current === initId) {
          setProfile(hydrated);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialBundle.profile]);

  // Seed binary PDF/Image blobs for the Demo Profile into IndexedDB asynchronously
  const ensureDemoBinariesSeeded = useCallback(async () => {
    try {
      const demoBundle = loadProfileBundle(DEMO_PROFILE_ID);
      if (!demoBundle?.documents?.length) return;
      const seededDocs = await seedDemoDocumentBinaries(demoBundle.documents, {
        getDocumentFile,
        saveDocumentFile,
        computeDocumentHash,
        formatFileSize,
        profileId: DEMO_PROFILE_ID
      });
      saveDocumentsMetadata(seededDocs, getProfileDocsKey(DEMO_PROFILE_ID));
      if (activeProfileIdRef.current === DEMO_PROFILE_ID) {
        setDocuments(seededDocs);
      }

      // Ensure blank Demo Student Application Form is stored cleanly in IndexedDB & Demo Profile metadata without altering Vault count
      const existingFormBlob = await getDocumentFile(DEMO_FORM_ID);
      const { pdfBytes } = buildDemoApplicationFormArtifact();
      if (!existingFormBlob?.blob || existingFormBlob.blob.size !== pdfBytes.length) {
        const blankBlob = new Blob([pdfBytes], { type: 'application/pdf' });
        await saveDocumentFile(DEMO_FORM_ID, blankBlob, {
          name: DEMO_FORM_FILENAME,
          fileType: 'pdf',
          profileId: DEMO_PROFILE_ID,
          isBlankDemoForm: true
        });
      }
      const metaList = [getDemoApplicationFormMetadata(pdfBytes.length)];
      saveProfileDemoForms(DEMO_PROFILE_ID, metaList);
      if (activeProfileIdRef.current === DEMO_PROFILE_ID) {
        setDemoForms(metaList);
      }
    } catch (err) {
      console.warn('Checkmate AI: Failed seeding demo document binaries:', err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await ensureDemoBinariesSeeded();
    })();
    return () => {
      active = false;
    };
  }, [ensureDemoBinariesSeeded]);

  // Toast notification system
  const [toast, setToast] = useState({
    visible: false,
    message: '',
    type: 'success', // 'success' | 'info' | 'warning' | 'error'
    id: null
  });

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now();
    setToast({ visible: true, message, type, id });
  }, []);

  const hideToast = useCallback(() => {
    setToast(prev => ({ ...prev, visible: false }));
  }, []);

  useEffect(() => {
    if (toast.visible) {
      const timer = setTimeout(() => {
        hideToast();
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toast.visible, toast.id, hideToast]);

  const openDocumentAnalysis = useCallback((docOrId) => {
    if (!docOrId) return;
    if (typeof docOrId === 'string') {
      const found = documents.find(d => d.id === docOrId || d.docId === docOrId);
      if (found) {
        setAnalyzingDocument(found);
      } else {
        const stored = loadDocumentsMetadata([], getProfileDocsKey(activeProfileIdRef.current));
        const match = stored.find(d => d.id === docOrId || d.docId === docOrId);
        if (match) {
          setAnalyzingDocument(match);
        } else {
          showToast('This document is no longer in this profile’s Document Vault.', 'info');
        }
      }
    } else {
      setAnalyzingDocument(docOrId);
    }
  }, [documents, showToast]);

  const closeDocumentAnalysis = useCallback(() => {
    setAnalyzingDocument(null);
  }, []);

  // Dynamic Profile Completeness percentage (0-100%)
  const profileCompleteness = useMemo(() => {
    return calculateProfileCompleteness(profile);
  }, [profile]);

  // Activity logger helper (persisted per profile)
  const addActivity = useCallback((activity, targetProfileId = null) => {
    const scopeId = targetProfileId || activeProfileIdRef.current;
    const newActivity = {
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      time: 'Just now',
      badgeColor: 'indigo',
      ...activity
    };
    if (scopeId === activeProfileIdRef.current) {
      setActivities(prev => {
        const next = [newActivity, ...prev];
        saveProfileActivities(scopeId, next);
        return next;
      });
    } else {
      const existing = loadProfileBundle(scopeId).activities || [];
      saveProfileActivities(scopeId, [newActivity, ...existing]);
    }
  }, []);

  // --- MULTI-PROFILE MANAGEMENT ACTIONS ---
  const switchProfile = useCallback((targetId) => {
    const target = registry.profiles.find(p => p.id === targetId);
    if (!target) return { success: false, error: 'Profile not found.' };

    const nextRegistry = { ...registry, activeProfileId: targetId };
    saveRegistry(nextRegistry);
    activeProfileIdRef.current = targetId;
    setRegistry(nextRegistry);
    hydrateProfileState(targetId);

    if (targetId === DEMO_PROFILE_ID) {
      ensureDemoBinariesSeeded();
    }

    showToast(`Switched to "${target.profileName}"`, target.isDemo ? 'info' : 'success');
    return { success: true, profile: target };
  }, [registry, hydrateProfileState, ensureDemoBinariesSeeded, showToast]);

  const switchToDemoProfile = useCallback(() => {
    seedDemoStorageIfMissing(false);
    return switchProfile(DEMO_PROFILE_ID);
  }, [switchProfile]);

  const tryDemoForm = useCallback(() => {
    if (activeProfileIdRef.current !== DEMO_PROFILE_ID) {
      seedDemoStorageIfMissing(false);
      switchProfile(DEMO_PROFILE_ID);
    }
    ensureDemoBinariesSeeded();
    setSelectedFormLaunchId(`${DEMO_FORM_ID}:${Date.now()}`);
    setActiveTab('form-filler');
    showToast(`Loaded "${DEMO_FORM_TITLE}" for Demo Profile`, 'info');
  }, [switchProfile, ensureDemoBinariesSeeded, showToast]);

  const createProfile = useCallback((details) => {
    const { meta, registry: nextRegistry } = createProfileRecord(registry, details);
    activeProfileIdRef.current = meta.id;
    setRegistry(nextRegistry);
    hydrateProfileState(meta.id);
    showToast(`Created profile "${meta.profileName}"`, 'success');
    return { success: true, profile: meta };
  }, [registry, hydrateProfileState, showToast]);

  const updateProfileMeta = useCallback((profileId, updates) => {
    const nextRegistry = updateProfileRegistryMeta(registry, profileId, updates);
    setRegistry(nextRegistry);
    showToast('Profile settings updated', 'success');
    return { success: true };
  }, [registry, showToast]);

  const deleteProfile = useCallback(async (profileId) => {
    const res = deleteProfileRecord(registry, profileId);
    if (!res.success) {
      showToast(res.error || 'Unable to delete profile.', 'error');
      return res;
    }

    // Delete ONLY this profile's IndexedDB binaries
    await deleteProfileDocumentFiles(res.docIdsToDelete, profileId);
    activeProfileIdRef.current = res.registry.activeProfileId;
    setRegistry(res.registry);
    hydrateProfileState(res.registry.activeProfileId);
    showToast(`Deleted "${res.deletedProfile.profileName}" and its isolated data.`, 'info');
    return res;
  }, [registry, hydrateProfileState, showToast]);

  const resetDemoProfile = useCallback(async () => {
    const demo = seedDemoStorageIfMissing(true);
    setIsDemoSeeding(true);
    try {
      const seededDocs = await seedDemoDocumentBinaries(demo.documents, {
        getDocumentFile,
        saveDocumentFile,
        computeDocumentHash,
        formatFileSize,
        profileId: DEMO_PROFILE_ID
      });
      saveDocumentsMetadata(seededDocs, getProfileDocsKey(DEMO_PROFILE_ID));
      if (activeProfileIdRef.current === DEMO_PROFILE_ID) {
        setProfile(demo.profile);
        setDocuments(seededDocs);
        setCompletedApplications(demo.completedApplications);
        setActivities(demo.activities);
      }
      showToast('Checkmate AI Demo Profile restored to initial classroom state.', 'success');
    } finally {
      setIsDemoSeeding(false);
    }
  }, [showToast]);

  // --- PROFILE DATA MUTATIONS (SCOPED TO ACTIVE PROFILE) ---
  const updateProfileSection = useCallback((section, data) => {
    let validationResult = { isValid: true, errors: {} };
    if (section === 'personal') {
      validationResult = validatePersonalDetails(data);
    } else if (section === 'contact') {
      validationResult = validateContactInfo(data);
    } else if (section === 'address') {
      validationResult = validateAddressInfo(data);
    }

    if (!validationResult.isValid) {
      const firstErrorMessage = Object.values(validationResult.errors)[0] || 'Please fix the errors before saving.';
      showToast(firstErrorMessage, 'error');
      return { success: false, errors: validationResult.errors };
    }

    const scopeId = activeProfileIdRef.current;
    setProfile(prev => {
      const updatedProfile = Array.isArray(data)
        ? { ...prev, [section]: data }
        : {
            ...prev,
            [section]: {
              ...(prev[section] || {}),
              ...data
            }
          };
      saveProfileSecurely(scopeId, updatedProfile);
      return updatedProfile;
    });

    showToast(`Saved ${section.charAt(0).toUpperCase() + section.slice(1)} details successfully.`, 'success');
    addActivity({
      title: 'Profile Updated',
      description: `Updated ${section} information.`,
      badge: 'Profile',
      badgeColor: 'slate'
    }, scopeId);

    return { success: true };
  }, [showToast, addActivity]);

  // Add Education Record
  const addEducation = useCallback((edu) => {
    const validation = validateEducationRecord(edu);
    if (!validation.isValid) {
      const firstError = Object.values(validation.errors)[0];
      showToast(firstError, 'error');
      return { success: false, errors: validation.errors };
    }

    const scopeId = activeProfileIdRef.current;
    const newEdu = {
      id: `edu-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      institution: edu.institution.trim(),
      degree: edu.degree.trim(),
      major: (edu.major || '').trim(),
      graduationYear: (edu.graduationYear || '').trim(),
      gpa: (edu.gpa || '').trim(),
      honors: (edu.honors || '').trim()
    };

    setProfile(prev => {
      const updated = {
        ...prev,
        education: [newEdu, ...(prev.education || [])]
      };
      saveProfileToStorage(updated, getProfileDataKey(scopeId));
      return updated;
    });

    showToast('Education record added successfully', 'success');
    addActivity({
      title: 'Education Added',
      description: `${newEdu.degree} from ${newEdu.institution} recorded.`,
      badge: 'Education',
      badgeColor: 'indigo'
    }, scopeId);

    return { success: true };
  }, [showToast, addActivity]);

  // Delete Education Record with cascading profile-scoped document cleanup
  const deleteEducation = useCallback((id) => {
    const scopeId = activeProfileIdRef.current;
    setDocuments(prevDocs => {
      const remainingDocs = prevDocs.filter(d => {
        if (d.educationId === id) {
          deleteDocumentFile(d.id);
          return false;
        }
        return true;
      });
      saveDocumentsMetadata(remainingDocs, getProfileDocsKey(scopeId));
      return remainingDocs;
    });

    setProfile(prev => {
      const updated = {
        ...prev,
        education: (prev.education || []).filter(e => e.id !== id)
      };
      saveProfileToStorage(updated, getProfileDataKey(scopeId));
      return updated;
    });
    showToast('Education record and linked documents removed', 'info');
  }, [showToast]);

  // Add Employment Record
  const addEmployment = useCallback((emp) => {
    const validation = validateEmploymentRecord(emp);
    if (!validation.isValid) {
      const firstError = Object.values(validation.errors)[0];
      showToast(firstError, 'error');
      return { success: false, errors: validation.errors };
    }

    const scopeId = activeProfileIdRef.current;
    const newEmp = {
      id: `emp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      company: emp.company.trim(),
      title: emp.title.trim(),
      location: (emp.location || '').trim(),
      startDate: (emp.startDate || '').trim(),
      endDate: (emp.endDate || 'Present').trim(),
      current: Boolean(emp.current),
      description: (emp.description || '').trim()
    };

    setProfile(prev => {
      const updated = {
        ...prev,
        employment: [newEmp, ...(prev.employment || [])]
      };
      saveProfileToStorage(updated, getProfileDataKey(scopeId));
      return updated;
    });

    showToast('Employment record added successfully', 'success');
    addActivity({
      title: 'Position Added',
      description: `${newEmp.title} at ${newEmp.company} recorded.`,
      badge: 'Career',
      badgeColor: 'indigo'
    }, scopeId);

    return { success: true };
  }, [showToast, addActivity]);

  // Delete Employment Record
  const deleteEmployment = useCallback((id) => {
    const scopeId = activeProfileIdRef.current;
    setProfile(prev => {
      const updated = {
        ...prev,
        employment: (prev.employment || []).filter(e => e.id !== id)
      };
      saveProfileToStorage(updated, getProfileDataKey(scopeId));
      return updated;
    });
    showToast('Employment position removed', 'info');
  }, [showToast]);

  // Update Skills List
  const updateSkills = useCallback((skills) => {
    const scopeId = activeProfileIdRef.current;
    const cleanSkills = Array.isArray(skills)
      ? Array.from(new Set(skills.map(s => String(s).trim()).filter(Boolean)))
      : [];

    setProfile(prev => {
      const updated = { ...prev, skills: cleanSkills };
      saveProfileToStorage(updated, getProfileDataKey(scopeId));
      return updated;
    });
  }, []);

  // Update Certifications List
  const updateCertifications = useCallback((certs) => {
    const scopeId = activeProfileIdRef.current;
    const cleanCerts = Array.isArray(certs)
      ? Array.from(new Set(certs.map(c => String(c).trim()).filter(Boolean)))
      : [];

    setProfile(prev => {
      const updated = { ...prev, certifications: cleanCerts };
      saveProfileToStorage(updated, getProfileDataKey(scopeId));
      return updated;
    });
  }, []);

  // Append newly provided info to active profile
  const appendProfileInfo = useCallback((newInformation) => {
    const scopeId = activeProfileIdRef.current;
    const result = appendProfileInfoService(profile, newInformation, getProfileDataKey(scopeId));
    if (result.success && result.updatedProfile) {
      setProfile(result.updatedProfile);
      showToast(result.message, 'success');
      addActivity({
        title: 'Information Appended',
        description: `Synced ${result.addedCount} new field${result.addedCount === 1 ? '' : 's'} into profile.`,
        badge: 'Sync',
        badgeColor: 'indigo'
      }, scopeId);
    } else {
      showToast(result.message || 'Unable to append information', 'warning');
    }
    return result;
  }, [profile, showToast, addActivity]);

  // Reset active profile fields to blank
  const resetProfile = useCallback(() => {
    const scopeId = activeProfileIdRef.current;
    const blank = clearProfileFromStorage(getProfileDataKey(scopeId));
    deleteSensitiveVault(scopeId);
    setProfile(blank);
    showToast('Profile fields cleared for the active profile.', 'info');
    addActivity({
      title: 'Profile Reset',
      description: 'Cleared profile fields.',
      badge: 'Reset',
      badgeColor: 'slate'
    }, scopeId);
  }, [showToast, addActivity]);

  // Backward-compatible helper: switches to isolated Demo Profile instead of overwriting user's real profile
  const loadSampleProfile = useCallback(() => {
    return switchToDemoProfile();
  }, [switchToDemoProfile]);

  // Scoped Document Vault state updater (prevents cross-profile writes during async completions)
  const updateProfileDocumentsState = useCallback((targetProfileId, updater) => {
    const docsKey = getProfileDocsKey(targetProfileId);
    const dataKey = getProfileDataKey(targetProfileId);

    if (activeProfileIdRef.current === targetProfileId) {
      setDocuments(prev => {
        const rawNext = typeof updater === 'function' ? updater(prev) : updater;
        const taggedNext = rawNext.map(d => ({ ...d, profileId: targetProfileId }));
        const { canonicalDocuments, mergedMappings } = enforceCanonicalDocuments(taggedNext);
        saveDocumentsMetadata(canonicalDocuments, docsKey);

        if (Object.keys(mergedMappings).length > 0) {
          setProfile(currProfile => {
            const { updatedProfile } = remapProfileDocumentIds(currProfile, mergedMappings, dataKey);
            return updatedProfile;
          });
        }
        return canonicalDocuments;
      });
    } else {
      // User switched profiles while async operation ran: update target profile in storage safely
      const currentStoredDocs = loadDocumentsMetadata([], docsKey);
      const rawNext = typeof updater === 'function' ? updater(currentStoredDocs) : updater;
      const taggedNext = rawNext.map(d => ({ ...d, profileId: targetProfileId }));
      const { canonicalDocuments, mergedMappings } = enforceCanonicalDocuments(taggedNext);
      saveDocumentsMetadata(canonicalDocuments, docsKey);

      if (Object.keys(mergedMappings).length > 0) {
        const storedProfile = loadProfileBundle(targetProfileId).profile;
        remapProfileDocumentIds(storedProfile, mergedMappings, dataKey);
      }
    }
  }, []);

  // Document management: Add document directly in active profile's Vault with atomic content-based upsert
  const addDocument = useCallback(async (docData, file = null) => {
    const targetProfileId = activeProfileIdRef.current;
    const targetDocs = targetProfileId === activeProfileIdRef.current
      ? documents
      : loadDocumentsMetadata([], getProfileDocsKey(targetProfileId));

    let contentHash = docData.contentHash || null;
    if (file) {
      contentHash = await computeDocumentHash(file);
    }

    // 1. Profile-scoped SHA-256 duplicate check
    let existingDoc = null;
    if (contentHash) {
      existingDoc = targetDocs.find(d => d.contentHash && d.contentHash.toLowerCase() === contentHash.toLowerCase());
    }
    if (!existingDoc && file) {
      const dupCheck = await checkDuplicateDocument(file, targetDocs, targetProfileId);
      if (dupCheck.isDuplicate && dupCheck.existingDoc) {
        existingDoc = dupCheck.existingDoc;
      }
    }

    if (existingDoc) {
      const canonicalId = existingDoc.id;
      if (file) {
        await saveDocumentFile(canonicalId, file, {
          name: file.name,
          fileType: docData.fileType || existingDoc.fileType,
          contentHash,
          profileId: targetProfileId
        });
      }

      let updatedCanonical;
      updateProfileDocumentsState(targetProfileId, prev =>
        prev.map(d => {
          if (d.id === canonicalId) {
            updatedCanonical = {
              ...d,
              ...docData,
              id: canonicalId,
              profileId: targetProfileId,
              contentHash: contentHash || d.contentHash,
              hasFileBlob: true,
              fieldsExtracted: Math.max(d.fieldsExtracted || 0, docData.fieldsExtracted || 0),
              analysisResult: docData.analysisResult || d.analysisResult || null,
              status: (d.status === 'verified' || docData.status === 'verified') ? 'verified' : (d.status || 'ready')
            };
            return updatedCanonical;
          }
          return d;
        })
      );

      showToast(`Document already in vault. Reusing "${existingDoc.name}".`, 'info');
      return updatedCanonical || existingDoc;
    }

    // 2. Sample upload duplicate check within active profile
    if (!file && docData.name) {
      const existingSample = targetDocs.find(
        d => (d.name || '').toLowerCase() === (docData.name || '').toLowerCase() && d.category === docData.category
      );
      if (existingSample) {
        showToast(`Reusing existing "${existingSample.name}".`, 'info');
        return existingSample;
      }
    }

    const docId = docData.id || `doc-${targetProfileId}-${Date.now()}`;
    if (file) {
      const saveRes = await saveDocumentFile(docId, file, {
        name: file.name,
        fileType: docData.fileType,
        contentHash,
        profileId: targetProfileId
      });
      contentHash = saveRes.contentHash || contentHash;
    }

    const newDoc = {
      id: docId,
      profileId: targetProfileId,
      uploadDate: 'Just now',
      status: 'ready',
      fieldsExtracted: 0,
      hasFileBlob: !!file,
      contentHash: contentHash || docData.contentHash || null,
      ...docData
    };
    updateProfileDocumentsState(targetProfileId, prev => [newDoc, ...prev]);

    showToast(`Uploaded ${newDoc.name}`, 'success');
    addActivity({
      title: 'Document Uploaded',
      description: `Added ${newDoc.name} to Document Vault.`,
      badge: 'Document Added',
      badgeColor: 'indigo'
    }, targetProfileId);
    return newDoc;
  }, [documents, showToast, addActivity, updateProfileDocumentsState]);

  // Update document analysis safely scoped to the profile that initiated the request
  const updateDocumentAnalysis = useCallback((docId, updatedAnalysis, explicitProfileId = null) => {
    const targetProfileId = explicitProfileId || activeProfileIdRef.current;
    const matchedDoc = documents.find(d => d.id === docId) ||
      loadDocumentsMetadata([], getProfileDocsKey(targetProfileId)).find(d => d.id === docId);
    const fieldsCount = Array.isArray(updatedAnalysis?.extractedFields)
      ? updatedAnalysis.extractedFields.length
      : (matchedDoc?.fieldsExtracted || 0);

    updateProfileDocumentsState(targetProfileId, prev =>
      prev.map(doc => {
        if (doc.id === docId) {
          return {
            ...doc,
            analysisResult: updatedAnalysis,
            fieldsExtracted: fieldsCount,
            summary: updatedAnalysis.summary || doc.summary,
            status: updatedAnalysis.verificationStatus === 'verified' ? 'verified' : doc.status
          };
        }
        return doc;
      })
    );
    if (activeProfileIdRef.current === targetProfileId) {
      showToast('Saved analysis results to Document Vault', 'success');
    }
    addActivity({
      title: updatedAnalysis?.verificationStatus === 'verified' ? 'Document Verified' : 'Document Analyzed',
      description: `${matchedDoc?.name || 'Document'} processed (${fieldsCount} fields extracted).`,
      badge: updatedAnalysis?.verificationStatus === 'verified' ? 'Verified' : 'AI Analyzed',
      badgeColor: 'indigo'
    }, targetProfileId);
  }, [documents, showToast, updateProfileDocumentsState, addActivity]);

  // Synchronized Education Document Upload & Replace (Profile-Scoped)
  const uploadEducationDocument = useCallback(async ({ educationId, docRole, file }) => {
    const targetProfileId = activeProfileIdRef.current;

    const validation = validateDocumentFile(file);
    if (!validation.valid) {
      showToast(validation.error, 'error');
      return { success: false, error: validation.error };
    }

    const targetProfileObj = targetProfileId === activeProfileIdRef.current
      ? profile
      : loadProfileBundle(targetProfileId).profile;
    const targetDocs = targetProfileId === activeProfileIdRef.current
      ? documents
      : loadDocumentsMetadata([], getProfileDocsKey(targetProfileId));

    const targetEdu = (targetProfileObj.education || []).find(e => e.id === educationId);
    if (!targetEdu) {
      showToast('Education record not found.', 'error');
      return { success: false, error: 'Education record not found.' };
    }

    const contentHash = await computeDocumentHash(file);

    // Profile-specific duplicate check
    let canonicalDoc = null;
    if (contentHash) {
      canonicalDoc = targetDocs.find(d => d.contentHash && d.contentHash.toLowerCase() === contentHash.toLowerCase());
      if (!canonicalDoc) {
        const dupCheck = await checkDuplicateDocument(file, targetDocs, targetProfileId);
        if (dupCheck.isDuplicate && dupCheck.existingDoc) {
          canonicalDoc = dupCheck.existingDoc;
        }
      }
    }

    let existingSlotDocId = null;
    if (docRole === 'degreeCertificate') {
      existingSlotDocId = targetEdu.documents?.degreeCertificate?.docId || null;
    } else if (docRole === 'marksheet') {
      existingSlotDocId = targetEdu.documents?.marksheet?.docId || null;
    }

    const docId = canonicalDoc
      ? canonicalDoc.id
      : (existingSlotDocId || `doc-edu-${targetProfileId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`);

    const saveRes = await saveDocumentFile(docId, file, {
      name: file.name,
      fileType: validation.extension,
      contentHash,
      profileId: targetProfileId
    });
    if (!saveRes.success && !saveRes.isMemoryFallback) {
      showToast('Failed to save file to browser database.', 'error');
      return { success: false, error: saveRes.error };
    }

    const docRoleLabels = {
      degreeCertificate: 'Degree Certificate',
      marksheet: 'Official Marksheet / Academic Transcript',
      additional: 'Additional Education Document'
    };

    const docMetadata = {
      ...(canonicalDoc || {}),
      id: docId,
      profileId: targetProfileId,
      name: file.name,
      category: 'Education & Academics',
      fileType: validation.extension,
      fileSize: validation.sizeFormatted,
      uploadDate: canonicalDoc?.uploadDate || new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      status: 'verified',
      fieldsExtracted: Math.max(canonicalDoc?.fieldsExtracted || 0, docRole === 'degreeCertificate' ? 16 : (docRole === 'marksheet' ? 24 : 12)),
      summary: canonicalDoc?.summary || `${docRoleLabels[docRole]} for ${targetEdu.degree} from ${targetEdu.institution}. Conferred academic credentials verified.`,
      educationId,
      educationInstitution: targetEdu.institution,
      educationDegree: targetEdu.degree,
      docRole,
      docRoleLabel: docRoleLabels[docRole],
      hasFileBlob: true,
      contentHash
    };

    updateProfileDocumentsState(targetProfileId, prev => {
      const idx = prev.findIndex(d => d.id === docId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...docMetadata };
        return copy;
      }
      return [docMetadata, ...prev];
    });

    const applyEduDocRefToProfile = (currProfile) => {
      const updatedEduList = (currProfile.education || []).map(item => {
        if (item.id !== educationId) return item;
        const existingDocs = item.documents || { degreeCertificate: null, marksheet: null, additional: [] };
        const docRef = {
          docId,
          name: file.name,
          fileType: validation.extension,
          fileSize: validation.sizeFormatted,
          uploadDate: docMetadata.uploadDate,
          status: 'verified'
        };

        if (docRole === 'degreeCertificate') {
          return { ...item, documents: { ...existingDocs, degreeCertificate: docRef } };
        }
        if (docRole === 'marksheet') {
          return { ...item, documents: { ...existingDocs, marksheet: docRef } };
        }
        const prevAdditional = Array.isArray(existingDocs.additional) ? existingDocs.additional : [];
        const filtered = prevAdditional.filter(d => d.docId !== docId);
        return { ...item, documents: { ...existingDocs, additional: [...filtered, docRef] } };
      });

      const updatedProfile = { ...currProfile, education: updatedEduList };
      saveProfileToStorage(updatedProfile, getProfileDataKey(targetProfileId));
      return updatedProfile;
    };

    if (activeProfileIdRef.current === targetProfileId) {
      setProfile(applyEduDocRefToProfile);
    } else {
      applyEduDocRefToProfile(loadProfileBundle(targetProfileId).profile);
    }

    const actionVerb = canonicalDoc ? 'Linked' : (existingSlotDocId ? 'Replaced' : 'Uploaded');
    showToast(`${actionVerb} ${docRoleLabels[docRole]}: ${file.name}`, 'success');

    addActivity({
      title: `${actionVerb} ${docRoleLabels[docRole]}`,
      description: `${file.name} synchronized with Document Vault and ${targetEdu.institution}.`,
      badge: 'Vault Sync',
      badgeColor: 'indigo'
    }, targetProfileId);

    return { success: true, docId, docMetadata };
  }, [profile, documents, showToast, addActivity, updateProfileDocumentsState]);

  // Smart Profile Update: Save approved Gemini extracted fields strictly to originating profile
  const applySmartProfileUpdates = useCallback((candidates, sourceDoc, explicitProfileId = null) => {
    const targetProfileId = explicitProfileId || sourceDoc?.profileId || activeProfileIdRef.current;
    const baseProfile = targetProfileId === activeProfileIdRef.current
      ? profile
      : loadProfileBundle(targetProfileId).profile;

    const { updatedProfile, appliedCount, updatedFieldsSummary } = applyApprovedProfileUpdates(
      baseProfile,
      candidates,
      sourceDoc
    );

    if (appliedCount === 0) {
      showToast('No fields were selected to update profile.', 'info');
      return { success: false, appliedCount: 0 };
    }

    saveProfileSecurely(targetProfileId, updatedProfile);
    if (activeProfileIdRef.current === targetProfileId) {
      setProfile(updatedProfile);
    }

    showToast(`Updated profile with ${appliedCount} field${appliedCount === 1 ? '' : 's'} from ${sourceDoc?.name || 'document'}!`, 'success');
    addActivity({
      title: 'Smart Profile Updated',
      description: `Integrated ${appliedCount} verified fields from ${sourceDoc?.name || 'document'}.`,
      badge: 'Smart Sync',
      badgeColor: 'indigo'
    }, targetProfileId);

    return { success: true, appliedCount, updatedFieldsSummary };
  }, [profile, showToast, addActivity]);

  // Save a single user-provided form answer strictly to the session's originating profile
  const saveUserProvidedFormField = useCallback(async ({ targetProfileId, field, value, allowOverwrite = false }) => {
    const scopeId = targetProfileId || activeProfileIdRef.current;
    const res = await persistLearnedFieldToProfileId({
      targetProfileId: scopeId,
      field,
      newValue: value,
      allowOverwrite
    });

    if (res.saved) {
      if (activeProfileIdRef.current === scopeId) {
        setProfile(res.updatedProfile);
      }
      showToast(`Saved "${res.target.fieldLabel}" to ${res.target.sectionLabel} (User-provided).`, 'success');
      addActivity({
        title: 'Profile Updated from Form',
        description: `Saved user-provided ${res.target.fieldLabel} into ${res.target.sectionLabel}.`,
        badge: 'User-provided',
        badgeColor: 'indigo'
      }, scopeId);
    }

    return res;
  }, [showToast, addActivity]);

  // Remove Education Document (Profile-Scoped)
  const removeEducationDocument = useCallback(async ({ educationId, docId, docRole }) => {
    const targetProfileId = activeProfileIdRef.current;
    await deleteDocumentFile(docId);

    updateProfileDocumentsState(targetProfileId, prev => prev.filter(d => d.id !== docId));

    const cleanProfileRef = (currProfile) => {
      const updatedEduList = (currProfile.education || []).map(item => {
        if (item.id !== educationId) return item;
        const existingDocs = item.documents || { degreeCertificate: null, marksheet: null, additional: [] };
        const updatedDocs = { ...existingDocs };
        if (docRole === 'degreeCertificate' || updatedDocs.degreeCertificate?.docId === docId) {
          updatedDocs.degreeCertificate = null;
        }
        if (docRole === 'marksheet' || updatedDocs.marksheet?.docId === docId) {
          updatedDocs.marksheet = null;
        }
        if (Array.isArray(updatedDocs.additional)) {
          updatedDocs.additional = updatedDocs.additional.filter(d => d.docId !== docId);
        }
        return { ...item, documents: updatedDocs };
      });

      const updated = { ...currProfile, education: updatedEduList };
      saveProfileToStorage(updated, getProfileDataKey(targetProfileId));
      return updated;
    };

    if (activeProfileIdRef.current === targetProfileId) {
      setProfile(cleanProfileRef);
    } else {
      cleanProfileRef(loadProfileBundle(targetProfileId).profile);
    }

    showToast('Document deleted from Education record and Document Vault', 'info');
  }, [showToast, updateProfileDocumentsState]);

  // Delete document from Vault (Profile-Scoped)
  const deleteDocument = useCallback(async (id) => {
    const targetProfileId = activeProfileIdRef.current;
    const targetDocs = targetProfileId === activeProfileIdRef.current
      ? documents
      : loadDocumentsMetadata([], getProfileDocsKey(targetProfileId));
    const docToDelete = targetDocs.find(d => d.id === id);

    if (docToDelete && docToDelete.educationId) {
      const cleanEduRef = (currProfile) => {
        const updatedEduList = (currProfile.education || []).map(item => {
          if (item.id !== docToDelete.educationId) return item;
          const existingDocs = item.documents || { degreeCertificate: null, marksheet: null, additional: [] };
          const updatedDocs = { ...existingDocs };
          if (updatedDocs.degreeCertificate?.docId === id) updatedDocs.degreeCertificate = null;
          if (updatedDocs.marksheet?.docId === id) updatedDocs.marksheet = null;
          if (Array.isArray(updatedDocs.additional)) {
            updatedDocs.additional = updatedDocs.additional.filter(d => d.docId !== id);
          }
          return { ...item, documents: updatedDocs };
        });

        const updated = { ...currProfile, education: updatedEduList };
        saveProfileToStorage(updated, getProfileDataKey(targetProfileId));
        return updated;
      };

      if (activeProfileIdRef.current === targetProfileId) {
        setProfile(cleanEduRef);
      } else {
        cleanEduRef(loadProfileBundle(targetProfileId).profile);
      }
    }

    await deleteDocumentFile(id);
    updateProfileDocumentsState(targetProfileId, prev => prev.filter(d => d.id !== id));
    showToast(`Deleted ${docToDelete ? docToDelete.name : 'document'}`, 'info');
    if (docToDelete) {
      addActivity({
        title: 'Document Removed',
        description: `Removed ${docToDelete.name} from Document Vault.`,
        badge: 'Document Removed',
        badgeColor: 'slate'
      }, targetProfileId);
    }
  }, [documents, showToast, updateProfileDocumentsState, addActivity]);

  // Download document
  const downloadDocument = useCallback(async (doc) => {
    try {
      const record = await getDocumentFile(doc.id || doc.docId);
      let blob = record ? record.blob : null;
      let filename = (record && record.name) || doc.name;

      if (!blob) {
        const content = `Checkmate AI Document Vault Record\n` +
          `==========================================\n` +
          `Document Name: ${doc.name}\n` +
          `Category: ${doc.category || 'Education & Academics'}\n` +
          `File Format: ${doc.fileType}\n` +
          `File Size: ${doc.fileSize}\n` +
          `Upload Date: ${doc.uploadDate}\n` +
          `Summary: ${doc.summary || 'Verified authentic document'}\n` +
          (doc.educationInstitution ? `Linked Institution: ${doc.educationInstitution}\n` : '') +
          (doc.docRoleLabel ? `Document Role: ${doc.docRoleLabel}\n` : '');

        blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        if (!filename.includes('.')) filename += '.txt';
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 2500);

      showToast(`Downloaded ${filename}`, 'success');
    } catch (err) {
      console.error('Checkmate AI: Error downloading document', err);
      showToast('Could not download document.', 'error');
    }
  }, [showToast]);

  // Completed Applications management (Persisted per profile)
  const addCompletedApplication = useCallback((app) => {
    const scopeId = activeProfileIdRef.current;
    const newApp = {
      id: `app-${Date.now()}`,
      profileId: scopeId,
      submissionDate: 'Today',
      status: 'Ready to Download',
      referenceCode: `APP-${Math.floor(1000 + Math.random() * 9000)}`,
      ...app
    };
    setCompletedApplications(prev => {
      const next = [newApp, ...prev];
      saveProfileApplications(scopeId, next);
      return next;
    });
    showToast(`Form "${newApp.title}" created successfully!`, 'success');
    addActivity({
      title: 'New Application Completed',
      description: `Auto-filled "${newApp.title}" (${newApp.fieldsFilled} fields).`,
      badge: 'Form Completed',
      badgeColor: 'success'
    }, scopeId);
    return newApp;
  }, [showToast, addActivity]);

  const deleteApplication = useCallback((id) => {
    const scopeId = activeProfileIdRef.current;
    setCompletedApplications(prev => {
      const next = prev.filter(a => a.id !== id);
      saveProfileApplications(scopeId, next);
      return next;
    });
    showToast('Application deleted', 'info');
  }, [showToast]);

  // Settings
  const updateSettings = useCallback((section, updates) => {
    setSettings(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        ...updates
      }
    }));
    showToast('Preferences saved', 'success');
  }, [showToast]);

  const value = {
    // Multi-profile management
    profiles: registry.profiles,
    activeProfileId,
    activeProfileMeta,
    isDemoMode,
    isDemoSeeding,
    switchProfile,
    switchToDemoProfile,
    createProfile,
    updateProfileMeta,
    deleteProfile,
    resetDemoProfile,
    profileModalState,
    openProfileManager,
    closeProfileManager,

    // Active profile state & operations
    activeTab,
    setActiveTab,
    profile,
    profileCompleteness,
    updateProfileSection,
    addEducation,
    deleteEducation,
    addEmployment,
    deleteEmployment,
    updateSkills,
    updateCertifications,
    appendProfileInfo,
    resetProfile,
    loadSampleProfile,
    documents,
    addDocument,
    updateDocumentAnalysis,
    deleteDocument,
    uploadEducationDocument,
    removeEducationDocument,
    downloadDocument,
    completedApplications,
    addCompletedApplication,
    deleteApplication,
    activities,
    addActivity,
    settings,
    updateSettings,
    toast,
    showToast,
    hideToast,
    mobileMenuOpen,
    setMobileMenuOpen,
    searchQuery,
    setSearchQuery,
    analyzingDocument,
    openDocumentAnalysis,
    closeDocumentAnalysis,
    applySmartProfileUpdates,
    saveUserProvidedFormField,
    demoForms,
    selectedFormLaunchId,
    tryDemoForm
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
