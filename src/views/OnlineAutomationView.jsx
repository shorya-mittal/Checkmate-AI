import { useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import Icons from '../components/Icons';
import OnlineFieldReviewCard from '../components/OnlineFieldReviewCard';
import {
  buildOnlineReviewState,
  mapOnlineInspectionToReviewFields
} from '../services/onlineFieldMapper';
import {
  matchVaultDocumentsToUploadFields,
  readVaultDocumentAsBase64,
  validateVaultDocumentForField
} from '../services/onlineDocumentMatcher';
import {
  clearOnlineSessionSnapshot,
  loadOnlineSessionSnapshot,
  saveOnlineSessionSnapshot
} from '../services/multiProfileStorage';

function getApiBaseUrl() {
  if (typeof window !== 'undefined' && window.location) {
    return '';
  }
  return 'http://localhost:3001';
}

function getCompatibilityMeta(status) {
  switch (status) {
    case 'supported':
      return { label: 'Supported', pillClass: 'badge-pill-success', Icon: Icons.CheckCircle };
    case 'partially_supported':
      return { label: 'Partially Supported', pillClass: 'badge-pill-warning', Icon: Icons.AlertCircle };
    case 'unsupported':
      return { label: 'Unsupported — Assisted Mode', pillClass: 'badge-pill-warning', Icon: Icons.Lock };
    default:
      return { label: 'Pending Inspection', pillClass: 'badge-pill-primary', Icon: Icons.Info };
  }
}

function buildCopyReadyProfileEntries(profile) {
  if (!profile) return [];
  const entries = [
    { id: 'fullName', label: 'Full Name', value: profile.personal?.fullName },
    { id: 'dob', label: 'Date of Birth', value: profile.personal?.dob },
    { id: 'gender', label: 'Gender', value: profile.personal?.gender },
    { id: 'nationality', label: 'Nationality / Citizenship', value: profile.personal?.nationality },
    { id: 'email', label: 'Primary Email', value: profile.contact?.email },
    { id: 'phone', label: 'Primary Phone', value: profile.contact?.phone },
    { id: 'street', label: 'Street Address', value: profile.address?.street },
    { id: 'city', label: 'City', value: profile.address?.city },
    { id: 'state', label: 'State / Province', value: profile.address?.state },
    { id: 'zipCode', label: 'Postal / ZIP Code', value: profile.address?.zipCode },
    { id: 'country', label: 'Country', value: profile.address?.country },
    { id: 'education', label: 'Highest Qualification', value: profile.education?.[0]?.degree },
    { id: 'institution', label: 'Institution', value: profile.education?.[0]?.institution },
    { id: 'graduationYear', label: 'Graduation Year', value: profile.education?.[0]?.graduationYear },
    { id: 'passport', label: 'Passport Number', value: profile.identity?.passportNumber, sensitive: true }
  ];
  return entries.filter((e) => Boolean(String(e.value || '').trim()));
}

export default function OnlineAutomationView() {
  const {
    activeProfileId,
    profile,
    documents,
    completedApplications,
    addCompletedApplication,
    saveUserProvidedFormField,
    addToast
  } = useApp();

  const [targetUrl, setTargetUrl] = useState('');
  const [sessionState, setSessionState] = useState(null);
  const [inspectionState, setInspectionState] = useState(null);
  const [reviewFieldsState, setReviewFieldsState] = useState([]);
  const [docPlansState, setDocPlansState] = useState([]);
  const [uploadStatusMap, setUploadStatusMap] = useState({});
  const [activePhase, setActivePhase] = useState('inspect'); // inspect | review | final_review | receipt | assisted
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState('all');
  const [selectedHistoryRecord, setSelectedHistoryRecord] = useState(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [consequentialConfirmed, setConsequentialConfirmed] = useState(false);
  const [submissionOutcome, setSubmissionOutcome] = useState(null);
  const [verificationPause, setVerificationPause] = useState(null);
  const [assistedChecks, setAssistedChecks] = useState({});
  const [copiedId, setCopiedId] = useState('');
  const [snapshotNonce, setSnapshotNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Stores user edits/answers across multi-page steps keyed strictly by profile + fieldKey
  const retainedAnswersRef = useRef(new Map());

  // Strict active-profile isolation guard on in-memory session state
  const isCurrentProfileSession = sessionState?.profileId === activeProfileId;
  const session = isCurrentProfileSession ? sessionState : null;
  const inspection = isCurrentProfileSession ? inspectionState : null;
  const reviewFields = useMemo(
    () => (isCurrentProfileSession ? reviewFieldsState : []),
    [isCurrentProfileSession, reviewFieldsState]
  );
  const docPlans = useMemo(
    () => (isCurrentProfileSession ? docPlansState : []),
    [isCurrentProfileSession, docPlansState]
  );
  const activeVerificationPause = isCurrentProfileSession ? verificationPause : null;
  const activeOutcome = isCurrentProfileSession ? submissionOutcome : null;

  const onlineHistoryRecords = useMemo(() => {
    const allApps = Array.isArray(completedApplications) ? completedApplications : [];
    const onlineOnly = allApps.filter(
      (app) => app && (app.mode === 'Online Automation' || app.mode === 'Assisted Online Mode' || app.targetUrl)
    );
    if (historyFilter === 'all') return onlineOnly;
    return onlineOnly.filter((app) => {
      const s = String(app.status || '').toLowerCase();
      if (historyFilter === 'submitted') return s.includes('submitted');
      if (historyFilter === 'in_progress') return s.includes('progress');
      if (historyFilter === 'failed') return s.includes('failed');
      if (historyFilter === 'pending') return s.includes('pending') || s.includes('awaiting');
      return true;
    });
  }, [completedApplications, historyFilter]);

  const scopedDocuments = useMemo(
    () => (Array.isArray(documents) ? documents.filter((d) => !d.profileId || d.profileId === activeProfileId) : []),
    [documents, activeProfileId]
  );

  const recoverySnapshot = useMemo(() => {
    void snapshotNonce;
    return loadOnlineSessionSnapshot(activeProfileId);
  }, [activeProfileId, snapshotNonce]);

  const profileDisplayName =
    profile?.personal?.fullName ||
    [profile?.personal?.firstName, profile?.personal?.lastName].filter(Boolean).join(' ') ||
    'Active Profile';

  const demoBaseUrl =
    typeof window !== 'undefined'
      ? `${window.location.protocol}//${window.location.hostname}:3001/demo-portal`
      : 'http://localhost:3001/demo-portal';

  const persistSnapshot = (nextSession, nextInspection, phase, extras = {}) => {
    if (!activeProfileId || !nextInspection) return;
    saveOnlineSessionSnapshot(activeProfileId, {
      targetUrl: nextSession?.targetUrl || targetUrl,
      currentUrl: nextSession?.currentUrl || nextInspection.url,
      portalName: nextInspection.portalName,
      formTitle: nextInspection.formTitle,
      stepHeading: nextInspection.stepHeading,
      compatibilityStatus: nextInspection.compatibilityStatus,
      activePhase: phase,
      assistedChecks: extras.assistedChecks || assistedChecks,
      retainedValues: Array.from(retainedAnswersRef.current.entries()).map(([k, v]) => [k, v.value])
    });
    setSnapshotNonce((n) => n + 1);
  };

  const applyInspectionPayload = (nextSession, nextInspection, { tryGemini = true } = {}) => {
    setSessionState(nextSession);
    setInspectionState(nextInspection);

    const mapped = mapOnlineInspectionToReviewFields(
      nextInspection,
      { ...profile, id: activeProfileId },
      scopedDocuments,
      retainedAnswersRef.current
    );

    // Sync matched or DOM values back into retainedAnswersRef so multi-step edits stay safe
    for (const f of mapped.fields) {
      if (f.fieldKey && f.value) {
        retainedAnswersRef.current.set(f.fieldKey, {
          value: f.value,
          userEdited: f.userEdited,
          skipped: f.skipped
        });
      }
    }

    setReviewFieldsState(mapped.fields);
    const uploadFields = mapped.fields.filter((f) => f.type === 'file');
    const plans = matchVaultDocumentsToUploadFields(uploadFields, scopedDocuments, activeProfileId);
    setDocPlansState(plans);

    if (nextInspection.compatibilityStatus === 'unsupported') {
      setActivePhase('assisted');
      persistSnapshot(nextSession, nextInspection, 'assisted');
    } else {
      setActivePhase('review');
      persistSnapshot(nextSession, nextInspection, 'review');
    }

    // Optional background Gemini disambiguation for remaining unmatched non-sensitive fields
    if (tryGemini) {
      const unresolved = mapped.fields.filter((f) => !f.value && f.type !== 'file');
      if (unresolved.length > 0 && unresolved.length <= 15) {
        fetch(`${getApiBaseUrl()}/api/automation/understand`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields: unresolved, profileSummary: profile })
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.usedGemini && data.suggestions && Object.keys(data.suggestions).length > 0) {
              const enhanced = mapOnlineInspectionToReviewFields(
                nextInspection,
                { ...profile, id: activeProfileId },
                scopedDocuments,
                retainedAnswersRef.current,
                data.suggestions
              );
              setReviewFieldsState(enhanced.fields);
            }
          })
          .catch(() => {});
      }
    }
  };

  const handleInspectWebsite = async (urlOverride = null) => {
    const cleanedUrl = String(urlOverride ?? targetUrl).trim();
    if (!cleanedUrl) {
      setErrorMessage('Please enter the application website URL to inspect.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setSubmissionOutcome(null);
    setShowSubmitConfirm(false);
    setVerificationPause(null);
    retainedAnswersRef.current = new Map();

    try {
      if (session?.sessionId) {
        await fetch(`${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/close`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: activeProfileId })
        }).catch(() => {});
      }

      const response = await fetch(`${getApiBaseUrl()}/api/automation/inspect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: activeProfileId,
          targetUrl: cleanedUrl
        })
      });

      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || 'Unable to inspect website application.');
      }

      applyInspectionPayload(payload.session, payload.inspection);
      addToast(`Inspected "${payload.inspection.formTitle}": ${payload.inspection.totalFields} field(s) detected.`, 'success');
    } catch (err) {
      const msg = err.message || 'Failed to inspect target website.';
      setErrorMessage(msg);
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateFieldValue = (fieldId, newValue) => {
    setReviewFieldsState((prev) =>
      prev.map((f) => {
        if (f.id !== fieldId) return f;
        const hasVal = Boolean(String(newValue || '').trim());
        const updated = {
          ...f,
          value: newValue,
          userEdited: true,
          source: 'User Entered',
          confidence: 100,
          status: hasVal ? 'filled_by_user' : f.required ? 'missing_required' : 'missing_optional',
          validationError: ''
        };
        if (f.fieldKey) {
          retainedAnswersRef.current.set(f.fieldKey, {
            value: newValue,
            userEdited: true,
            skipped: updated.skipped
          });
        }
        return updated;
      })
    );
  };

  const handleToggleSkipOptional = (fieldId) => {
    setReviewFieldsState((prev) =>
      prev.map((f) => {
        if (f.id !== fieldId || f.required) return f;
        const nextSkipped = !f.skipped;
        const hasVal = Boolean(String(f.value || '').trim());
        if (f.fieldKey) {
          retainedAnswersRef.current.set(f.fieldKey, {
            value: f.value,
            userEdited: f.userEdited,
            skipped: nextSkipped
          });
        }
        return {
          ...f,
          skipped: nextSkipped,
          status: nextSkipped ? 'skipped' : hasVal ? 'matched' : 'missing_optional'
        };
      })
    );
  };

  const handleSaveFieldToProfile = (field, value, options = {}) => {
    if (!saveUserProvidedFormField) return { saved: false };
    return saveUserProvidedFormField(field, value, options);
  };

  const handleSelectUploadDoc = (fieldKey, docId) => {
    const chosenDoc = scopedDocuments.find((d) => d.id === docId) || null;
    const domField = reviewFields.find((f) => f.fieldKey === fieldKey);
    const validation = chosenDoc
      ? validateVaultDocumentForField(chosenDoc, domField)
      : { valid: false, reasons: ['Select a document from your active Document Vault.'] };

    setDocPlansState((prev) =>
      prev.map((plan) =>
        plan.fieldKey === fieldKey
          ? {
              ...plan,
              selectedDocId: chosenDoc?.id || '',
              selectedDocName: chosenDoc?.fileName || chosenDoc?.name || '',
              selectedDocType: chosenDoc?.fileType || '',
              approved: false,
              uploadedToPage: false,
              validation
            }
          : plan
      )
    );
  };

  const handleToggleUploadApproval = (fieldKey, approved) => {
    setDocPlansState((prev) =>
      prev.map((plan) =>
        plan.fieldKey === fieldKey
          ? { ...plan, approved: Boolean(approved && plan.validation?.valid) }
          : plan
      )
    );
  };

  const handleUploadApprovedDocuments = async () => {
    if (!session?.sessionId) return;
    const approvedPlans = docPlans.filter((p) => p.approved && p.selectedDocId && p.validation?.valid);
    if (approvedPlans.length === 0) {
      addToast('Approve at least one valid Vault document before uploading.', 'warning');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    try {
      const uploadsPayload = [];
      for (const plan of approvedPlans) {
        const docMeta = scopedDocuments.find((d) => d.id === plan.selectedDocId);
        const binary = await readVaultDocumentAsBase64(docMeta);
        const recheck = validateVaultDocumentForField(
          { ...docMeta, fileSizeBytes: binary.sizeBytes, fileType: binary.mimeType, fileName: binary.fileName },
          reviewFields.find((f) => f.fieldKey === plan.fieldKey)
        );
        if (!recheck.valid) {
          throw new Error(`${plan.label}: ${recheck.reasons.join(' ')}`);
        }
        uploadsPayload.push({
          fieldKey: plan.fieldKey,
          selector: plan.selector,
          fileName: binary.fileName,
          mimeType: binary.mimeType,
          base64Content: binary.base64Content,
          approved: true
        });
      }

      const response = await fetch(
        `${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/upload`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId: activeProfileId,
            uploads: uploadsPayload
          })
        }
      );

      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || 'Document upload failed.');
      }

      const uploadedLookup = {};
      for (const item of payload.results || []) {
        uploadedLookup[item.fieldKey] = item.fileName;
      }

      setUploadStatusMap((prev) => ({ ...prev, ...uploadedLookup }));
      setDocPlansState((prev) =>
        prev.map((p) => (uploadedLookup[p.fieldKey] ? { ...p, uploadedToPage: true } : p))
      );
      setReviewFieldsState((prev) =>
        prev.map((f) =>
          uploadedLookup[f.fieldKey]
            ? { ...f, value: uploadedLookup[f.fieldKey], status: 'matched', source: 'Document Vault' }
            : f
        )
      );
      setSessionState(payload.session);
      addToast(`Uploaded ${payload.uploadedCount} approved document(s) to the portal.`, 'success');
    } catch (err) {
      const msg = err.message || 'Failed to upload approved document.';
      setErrorMessage(msg);
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePopulateCurrentPage = async ({ goToNextAfterFill = false } = {}) => {
    if (!session?.sessionId) return;
    setLoading(true);
    setErrorMessage('');

    try {
      const fillablePayload = reviewFields
        .filter((f) => f.type !== 'file' && !f.skipped && String(f.value || '').trim() !== '')
        .map((f) => ({
          fieldKey: f.fieldKey,
          selector: f.selector,
          type: f.type,
          value: f.value,
          domOptions: f.domOptions,
          skipped: Boolean(f.skipped)
        }));

      const fillRes = await fetch(
        `${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/fill`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId: activeProfileId,
            fieldValues: fillablePayload
          })
        }
      );

      const fillJson = await fillRes.json();
      if (!fillRes.ok || !fillJson.success) {
        throw new Error(fillJson.error || 'Unable to populate form fields.');
      }

      if (fillJson.verificationPause) {
        setSessionState(fillJson.session);
        setInspectionState(fillJson.inspection);
        setVerificationPause(fillJson.verificationPause);
        addToast('Paused safely: portal requires manual human verification.', 'warning');
        return;
      }

      if (goToNextAfterFill && fillJson.inspection?.navigation?.hasNext) {
        const navRes = await fetch(
          `${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/navigate`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              profileId: activeProfileId,
              direction: 'next'
            })
          }
        );
        const navJson = await navRes.json();
        if (!navRes.ok || !navJson.success) {
          throw new Error(navJson.error || 'Could not advance to next portal page.');
        }

        if (navJson.pausedForVerification) {
          setSessionState(navJson.session);
          setInspectionState(navJson.inspection);
          setVerificationPause(navJson.verificationPause);
          applyInspectionPayload(navJson.session, navJson.inspection);
          addToast('Moved to next step — manual human verification is required before continuing.', 'warning');
          return;
        }

        applyInspectionPayload(navJson.session, navJson.inspection);
        addToast(`Moved to ${navJson.inspection.stepHeading || 'next page'}.`, 'success');
      } else {
        applyInspectionPayload(fillJson.session, fillJson.inspection);
        addToast(`Populated ${fillJson.filledCount} field(s) on current page.`, 'success');
      }
    } catch (err) {
      const msg = err.message || 'Automation step failed.';
      setErrorMessage(msg);
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleNavigateStep = async (direction) => {
    if (!session?.sessionId) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const navRes = await fetch(
        `${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/navigate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: activeProfileId, direction })
        }
      );
      const navJson = await navRes.json();
      if (!navRes.ok || !navJson.success) {
        throw new Error(navJson.error || 'Navigation step failed.');
      }
      setVerificationPause(navJson.verificationPause || null);
      applyInspectionPayload(navJson.session, navJson.inspection);
    } catch (err) {
      const msg = err.message || 'Navigation error.';
      setErrorMessage(msg);
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResumeVerification = async () => {
    if (!session?.sessionId) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/resume`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: activeProfileId })
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to verify completion.');
      }

      if (!json.resumed) {
        setVerificationPause(json.verificationPause);
        addToast('Human verification still appears active on the portal page.', 'warning');
      } else {
        setVerificationPause(null);
        applyInspectionPayload(json.session, json.inspection);
        addToast('Verification confirmed. Resuming workflow cleanly.', 'success');
      }
    } catch (err) {
      setErrorMessage(err.message || 'Unable to resume verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveAndSubmit = async () => {
    if (!session?.sessionId) return;
    setLoading(true);
    setErrorMessage('');

    try {
      // Ensure latest field values on final page are pushed right before precheck & submit
      const fillablePayload = reviewFields
        .filter((f) => f.type !== 'file' && !f.skipped && String(f.value || '').trim() !== '')
        .map((f) => ({
          fieldKey: f.fieldKey,
          selector: f.selector,
          type: f.type,
          value: f.value,
          domOptions: f.domOptions,
          skipped: Boolean(f.skipped)
        }));

      await fetch(
        `${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/fill`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId: activeProfileId,
            fieldValues: fillablePayload
          })
        }
      );

      const submitRes = await fetch(
        `${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileId: activeProfileId,
            explicitApproval: true,
            consequentialActionConfirmed: consequentialConfirmed
          })
        }
      );

      const submitJson = await submitRes.json();
      if (!submitRes.ok || !submitJson.success) {
        throw new Error(submitJson.error || 'Final submission precheck failed.');
      }

      if (submitJson.requiresConsequentialConfirmation) {
        addToast(submitJson.message, 'warning');
        return;
      }

      setSessionState(submitJson.session);
      setInspectionState(submitJson.inspection);
      setShowSubmitConfirm(false);
      setSubmissionOutcome(submitJson);
      setActivePhase('receipt');

      const uploadedDocsList = Object.values(uploadStatusMap);
      const filledCount = reviewFields.filter((f) => Boolean(String(f.value || '').trim())).length;
      const totalCount = reviewFields.length;
      const coveragePct = totalCount > 0 ? Math.round((filledCount / totalCount) * 1000) / 10 : 0;

      const historyRecord = {
        formName: inspection?.formTitle || inspection?.portalName || 'Online Application',
        title: `${inspection?.formTitle || inspection?.portalName || 'Online Application'} (Online)`,
        organization: inspection?.portalName || inspection?.domain || 'External Portal',
        mode: 'Online Automation',
        portalName: inspection?.portalName || inspection?.domain || 'External Portal',
        targetUrl: session?.targetUrl || inspection?.url || targetUrl,
        finalUrl: submitJson.finalUrl || session?.currentUrl || '',
        status: submitJson.outcomeStatus,
        referenceCode: submitJson.referenceNumber || `ONL-${Math.floor(1000 + Math.random() * 9000)}`,
        referenceNumber: submitJson.referenceNumber || '',
        submittedAt: submitJson.submittedAt,
        submissionDate: new Date().toLocaleDateString(),
        fieldsFilled: filledCount,
        fieldsFilledCount: filledCount,
        totalFieldsCount: totalCount,
        matchAccuracy: coveragePct,
        uploadedDocuments: uploadedDocsList,
        confirmationMessage: submitJson.confirmationMessage
      };

      addCompletedApplication(historyRecord);
      if (submitJson.outcomeStatus === 'Submitted Successfully') {
        clearOnlineSessionSnapshot(activeProfileId);
        setSnapshotNonce((n) => n + 1);
        addToast(`Application submitted! Ref: ${historyRecord.referenceCode}`, 'success');
      } else {
        addToast(`Submission outcome: ${submitJson.outcomeStatus}`, 'warning');
      }
    } catch (err) {
      const msg = err.message || 'Unable to submit online application.';
      setErrorMessage(msg);
      addToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCloseSession = async () => {
    if (!session?.sessionId) return;
    setLoading(true);
    try {
      await fetch(`${getApiBaseUrl()}/api/automation/sessions/${encodeURIComponent(session.sessionId)}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: activeProfileId })
      });
      setSessionState(null);
      setInspectionState(null);
      setReviewFieldsState([]);
      setDocPlansState([]);
      setUploadStatusMap({});
      setShowSubmitConfirm(false);
      setSubmissionOutcome(null);
      setVerificationPause(null);
      setActivePhase('inspect');
      addToast('Browser session closed and temporary data cleared.', 'info');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyValue = async (entry) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(entry.value));
      }
      setCopiedId(entry.id);
      setAssistedChecks((prev) => ({ ...prev, [entry.id]: true }));
      addToast(`Copied ${entry.label} for Assisted Mode.`, 'info');
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      addToast('Clipboard access blocked by browser.', 'warning');
    }
  };

  const handleRecordAssistedApplication = () => {
    const title = `${inspection?.formTitle || 'Assisted Online Application'} (Assisted Online)`;
    const portal = inspection?.portalName || inspection?.domain || 'External Portal';
    addCompletedApplication({
      formName: title,
      title,
      organization: portal,
      mode: 'Assisted Online Mode',
      portalName: portal,
      targetUrl: session?.targetUrl || targetUrl,
      status: 'In Progress',
      referenceCode: `AST-${Math.floor(1000 + Math.random() * 9000)}`,
      submissionDate: new Date().toLocaleDateString(),
      uploadedDocuments: docPlans.filter((p) => p.selectedDocName).map((p) => p.selectedDocName)
    });
    addToast('Recorded Assisted Online session in Completed Applications as In Progress.', 'success');
  };

  const reviewState = useMemo(
    () => buildOnlineReviewState(reviewFields, { statusFilter, searchQuery }),
    [reviewFields, statusFilter, searchQuery]
  );

  const copyEntries = useMemo(() => buildCopyReadyProfileEntries(profile), [profile]);
  const compatMeta = getCompatibilityMeta(inspection?.compatibilityStatus);
  const CompatIcon = compatMeta.Icon;

  return (
    <div className="view-container">
      {/* Context Strip matching Smart Form Filler */}
      <div className="oneui-context-strip" style={{ marginBottom: 22 }}>
        <div className="context-strip-left">
          <div className="context-icon-circle">
            <Icons.Globe size={18} />
          </div>
          <div>
            <div className="context-title">Online Form Automation — {profileDisplayName}</div>
            <div className="context-subtitle">
              Profile-isolated Playwright browser session • {scopedDocuments.length} vault document{scopedDocuments.length === 1 ? '' : 's'} • Requires explicit user approval before upload or submission.
            </div>
          </div>
        </div>
        <div className="context-strip-right" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <span className="badge-pill-primary">Profile Isolated</span>
          {inspection && (
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => setActivePhase(activePhase === 'assisted' ? 'review' : 'assisted')}
            >
              {activePhase === 'assisted' ? 'Automation View' : 'Assisted Online Mode'}
            </button>
          )}
          {session && (
            <button type="button" className="btn-outline-sm" onClick={handleCloseSession} disabled={loading}>
              Close Session
            </button>
          )}
        </div>
      </div>

      {/* Interrupted Session Recovery Banner */}
      {!session && recoverySnapshot && (
        <div
          className="dashboard-card"
          style={{
            marginBottom: 20,
            border: '1px solid var(--color-primary)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 14
          }}
        >
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              Resume Interrupted Session: {recoverySnapshot.formTitle || recoverySnapshot.portalName}
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              Last saved {new Date(recoverySnapshot.savedAt).toLocaleString()} • {recoverySnapshot.currentUrl}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                const resumeUrl = recoverySnapshot.currentUrl || recoverySnapshot.targetUrl;
                setTargetUrl(resumeUrl);
                if (Array.isArray(recoverySnapshot.retainedValues)) {
                  const map = new Map();
                  for (const [k, v] of recoverySnapshot.retainedValues) {
                    map.set(k, { value: v, userEdited: true, skipped: false });
                  }
                  retainedAnswersRef.current = map;
                }
                handleInspectWebsite(resumeUrl);
              }}
            >
              Reopen & Resume
            </button>
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => {
                clearOnlineSessionSnapshot(activeProfileId);
                setSnapshotNonce((n) => n + 1);
              }}
            >
              Discard Draft
            </button>
          </div>
        </div>
      )}

      {/* Target URL Bar */}
      <div className="dashboard-card" style={{ marginBottom: 22 }}>
        <div className="card-header" style={{ marginBottom: 14 }}>
          <div>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icons.ExternalLink size={20} />
              Application Website Entry
            </h2>
            <p className="card-subtitle">
              Open a supported online application URL or test end-to-end on the Checkmate AI Demo Application Portal.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleInspectWebsite();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <div style={{ flex: '1 1 320px' }}>
              <input
                type="url"
                className="form-input"
                aria-label="Target Website URL"
                placeholder="https://portal.example.org/apply"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                disabled={loading}
              />
            </div>
            <button type="submit" className="btn-primary" disabled={loading || !targetUrl.trim()}>
              {loading ? (
                <>
                  <Icons.RefreshCw size={16} className="spin" />
                  Working...
                </>
              ) : (
                <>
                  <Icons.Search size={16} />
                  Open & Inspect Form
                </>
              )}
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={loading}
              onClick={() => {
                setTargetUrl(demoBaseUrl);
                setErrorMessage('');
              }}
            >
              <Icons.Sparkles size={15} />
              Demo Portal (Standard)
            </button>
            <button
              type="button"
              className="btn-outline-sm"
              disabled={loading}
              onClick={() => {
                setTargetUrl(`${demoBaseUrl}?mode=captcha`);
                setErrorMessage('');
              }}
            >
              Demo Portal (CAPTCHA Pause)
            </button>
            <button
              type="button"
              className="btn-outline-sm"
              disabled={loading}
              onClick={() => {
                setTargetUrl(`${demoBaseUrl}?mode=fail`);
                setErrorMessage('');
              }}
            >
              Demo Portal (Failure Handling)
            </button>
          </div>

          {errorMessage && (
            <div
              className="badge-pill-warning"
              style={{
                padding: '12px 16px',
                borderRadius: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: '0.88rem'
              }}
            >
              <Icons.AlertCircle size={18} />
              <span>{errorMessage}</span>
            </div>
          )}
        </form>
      </div>

      {/* Human Verification Pause Card */}
      {activeVerificationPause && (
        <div
          className="dashboard-card"
          style={{
            marginBottom: 22,
            border: '1px solid rgba(245, 158, 11, 0.55)',
            background: 'var(--bg-card)'
          }}
        >
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fbbf24' }}>
                <Icons.Lock size={20} />
                Paused — Human Verification Required
              </h3>
              <p className="card-subtitle">{activeVerificationPause.message}</p>
            </div>
            <span className="badge-pill-warning">Manual Action Required</span>
          </div>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
            Checkmate AI strictly respects website security boundaries and will never attempt to bypass CAPTCHAs, OTP codes,
            live photo capture, or authentication prompts. Complete the check directly in the portal and then click Continue.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={handleResumeVerification} disabled={loading}>
              <Icons.CheckCircle size={16} />
              I Completed Verification — Continue
            </button>
            <button type="button" className="btn-outline-sm" onClick={() => setActivePhase('assisted')}>
              Switch to Assisted Online Mode
            </button>
          </div>
        </div>
      )}

      {/* Application Overview & Progress Summary */}
      {inspection && activePhase !== 'receipt' && (
        <div className="dashboard-card" style={{ marginBottom: 22 }}>
          <div className="card-header" style={{ marginBottom: 16 }}>
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icons.FileCheck size={20} />
                {inspection.formTitle}
              </h3>
              <p className="card-subtitle">
                Portal: <strong>{inspection.portalName}</strong>
                {inspection.stepHeading ? ` • ${inspection.stepHeading}` : ''} • <code>{inspection.domain}</code>
              </p>
            </div>
            <span className={compatMeta.pillClass} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CompatIcon size={14} />
              {compatMeta.label}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 }}>
            <div className="oneui-stat-card" style={{ padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Total Fields</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{reviewState.counts.total}</div>
            </div>
            <div className="oneui-stat-card" style={{ padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Matched / Ready</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#22c55e' }}>{reviewState.counts.matched}</div>
            </div>
            <div className="oneui-stat-card" style={{ padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Missing Required</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#f59e0b' }}>{reviewState.counts.missingRequired}</div>
            </div>
            <div className="oneui-stat-card" style={{ padding: 14 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Document Slots</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--color-primary)' }}>{docPlans.length}</div>
            </div>
          </div>

          {inspection.compatibilityReasons?.map((reason, idx) => (
            <div
              key={`r-${idx}`}
              style={{
                padding: '9px 14px',
                borderRadius: 12,
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                fontSize: '0.84rem',
                marginTop: 8
              }}
            >
              {reason}
            </div>
          ))}
        </div>
      )}

      {/* PHASE: ASSISTED ONLINE MODE */}
      {activePhase === 'assisted' && (
        <div className="dashboard-card" style={{ marginBottom: 22 }}>
          <div className="card-header" style={{ marginBottom: 16 }}>
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icons.Copy size={19} />
                Assisted Online Mode — Guided Manual Completion
              </h3>
              <p className="card-subtitle">
                Copy verified profile values from <strong>{profileDisplayName}</strong> directly into unsupported portals while tracking your checklist.
              </p>
            </div>
            <button type="button" className="btn-secondary" onClick={handleRecordAssistedApplication}>
              Save Draft to History
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {copyEntries.map((entry) => (
              <div
                key={entry.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--bg-secondary)',
                  border: assistedChecks[entry.id]
                    ? '1px solid rgba(34, 197, 94, 0.45)'
                    : '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{entry.label}</div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {entry.sensitive ? `•••• ${String(entry.value).slice(-4)}` : entry.value}
                  </div>
                </div>
                <button type="button" className="btn-outline-sm" onClick={() => handleCopyValue(entry)}>
                  {copiedId === entry.id ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PHASE: STRUCTURED REVIEW + DOCUMENT UPLOAD + MULTI-PAGE CONTROLS */}
      {inspection && activePhase === 'review' && (
        <>
          {/* Filter & Search Bar */}
          <div className="dashboard-card" style={{ marginBottom: 18, padding: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {[
                  { id: 'all', label: `All (${reviewState.counts.total})` },
                  { id: 'matched', label: `Matched (${reviewState.counts.matched})` },
                  { id: 'missing_required', label: `Missing Required (${reviewState.counts.missingRequired})` },
                  { id: 'needs_review', label: `Needs Review (${reviewState.counts.needsReview})` }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={statusFilter === tab.id ? 'btn-primary' : 'btn-outline-sm'}
                    onClick={() => setStatusFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                className="form-input"
                style={{ width: 240 }}
                placeholder="Search form fields…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* 5-Section Structured Fields Review */}
          {reviewState.groupedSections.map((section) => (
            <div key={section.id} className="dashboard-card" style={{ marginBottom: 18 }}>
              <div className="card-header" style={{ marginBottom: 14 }}>
                <h4 className="card-title" style={{ margin: 0 }}>{section.title}</h4>
                <span className="badge-pill-primary">{section.allFields.length} field{section.allFields.length === 1 ? '' : 's'}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {section.allFields.map((field) => (
                  <OnlineFieldReviewCard
                    key={field.id}
                    field={field}
                    activeProfile={profile}
                    onUpdateValue={handleUpdateFieldValue}
                    onToggleSkip={handleToggleSkipOptional}
                    onSaveToProfile={handleSaveFieldToProfile}
                  />
                ))}
              </div>
            </div>
          ))}

          {/* Phase 4 Document Upload Approval Panel */}
          {docPlans.length > 0 && (
            <div className="dashboard-card" style={{ marginBottom: 20 }}>
              <div className="card-header" style={{ marginBottom: 14 }}>
                <div>
                  <h4 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Icons.Upload size={18} />
                    Document Matching & Upload Approval
                  </h4>
                  <p className="card-subtitle">
                    Documents come strictly from {profileDisplayName}&apos;s Document Vault and require your explicit approval before uploading.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleUploadApprovedDocuments}
                  disabled={loading || !docPlans.some((p) => p.approved && p.validation?.valid)}
                >
                  Upload Approved Documents
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {docPlans.map((plan) => (
                  <div
                    key={plan.fieldKey}
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {plan.label} {plan.required ? '*' : '(Optional)'}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          Accepted: {plan.accept || 'All standard formats'} • Max {(plan.maxSizeBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB
                        </div>
                      </div>
                      {plan.uploadedToPage ? (
                        <span className="badge-pill-success">Uploaded to Portal</span>
                      ) : plan.validation?.valid ? (
                        <span className="badge-pill-primary">Validated</span>
                      ) : (
                        <span className="badge-pill-warning">Needs Valid File</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                      <select
                        className="form-select"
                        style={{ flex: '1 1 260px' }}
                        value={plan.selectedDocId}
                        onChange={(e) => handleSelectUploadDoc(plan.fieldKey, e.target.value)}
                      >
                        <option value="">Choose document from {profileDisplayName}&apos;s Vault…</option>
                        {scopedDocuments.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.name} ({doc.category || doc.fileType || 'File'})
                          </option>
                        ))}
                      </select>

                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: plan.validation?.valid ? 'pointer' : 'not-allowed', fontSize: '0.88rem' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(plan.approved)}
                          disabled={!plan.validation?.valid}
                          onChange={(e) => handleToggleUploadApproval(plan.fieldKey, e.target.checked)}
                        />
                        Approve upload
                      </label>
                    </div>

                    {!plan.validation?.valid && plan.validation?.reasons?.length > 0 && (
                      <div style={{ marginTop: 8, fontSize: '0.8rem', color: '#fbbf24' }}>
                        {plan.validation.reasons.join(' ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Automation Action Footer Bar */}
          <div className="dashboard-card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10 }}>
              {inspection.navigation?.hasPrevious && (
                <button
                  type="button"
                  className="btn-outline-sm"
                  disabled={loading}
                  onClick={() => handleNavigateStep('previous')}
                >
                  ← Previous Step
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                disabled={loading}
                onClick={() => handlePopulateCurrentPage({ goToNextAfterFill: false })}
              >
                Fill Page Fields in Browser
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {inspection.navigation?.hasNext && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={loading}
                  onClick={() => handlePopulateCurrentPage({ goToNextAfterFill: true })}
                >
                  Fill & Next Step →
                </button>
              )}

              {inspection.navigation?.hasSubmit && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={loading}
                  onClick={() => setActivePhase('final_review')}
                >
                  Review Before Submitting →
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* PHASE 6: FINAL REVIEW & EXPLICIT SUBMISSION CONFIRMATION */}
      {inspection && activePhase === 'final_review' && (
        <div className="dashboard-card">
          <div className="card-header" style={{ marginBottom: 16 }}>
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icons.ShieldCheck size={20} />
                Final Application Review — Explicit Approval Required
              </h3>
              <p className="card-subtitle">
                Verify all details for <strong>{inspection.formTitle}</strong> on <code>{inspection.portalName}</code> before authorizing final submission.
              </p>
            </div>
            <button type="button" className="btn-outline-sm" onClick={() => setActivePhase('review')}>
              Go Back and Edit
            </button>
          </div>

          {reviewState.counts.missingRequired > 0 && (
            <div className="badge-pill-warning" style={{ padding: '12px 16px', borderRadius: 14, marginBottom: 16, display: 'block' }}>
              Cannot submit yet: {reviewState.counts.missingRequired} required field(s) remain incomplete. Please go back and complete them first.
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, marginBottom: 20 }}>
            {reviewFields.filter((f) => !f.skipped).map((f) => (
              <div
                key={f.id}
                style={{
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)'
                }}
              >
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  {f.label} {f.required ? '*' : ''}
                </div>
                <div style={{ fontWeight: 600, color: f.value ? 'var(--text-primary)' : '#f87171', marginTop: 2 }}>
                  {f.value ? String(f.value) : 'Missing'}
                </div>
              </div>
            ))}
          </div>

          {!showSubmitConfirm ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <button type="button" className="btn-secondary" onClick={() => setActivePhase('review')}>
                Go Back and Edit
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={loading || reviewState.counts.missingRequired > 0}
                onClick={() => setShowSubmitConfirm(true)}
              >
                Continue to Final Approval…
              </button>
            </div>
          ) : (
            <div
              style={{
                padding: 18,
                borderRadius: 16,
                background: 'rgba(62, 139, 255, 0.08)',
                border: '1px solid rgba(62, 139, 255, 0.4)'
              }}
            >
              <h4 style={{ margin: '0 0 8px', color: 'var(--text-primary)' }}>
                Confirm Final Online Submission
              </h4>
              <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                You are about to submit this application directly to <strong>{inspection.portalName}</strong> under profile <strong>{profileDisplayName}</strong>. Checkmate AI never submits applications automatically.
              </p>

              {inspection.gates?.hasPaymentGate && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={consequentialConfirmed}
                    onChange={(e) => setConsequentialConfirmed(e.target.checked)}
                  />
                  I acknowledge payment or consequential action confirmation on this portal.
                </label>
              )}

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-outline-sm"
                  disabled={loading}
                  onClick={() => {
                    setShowSubmitConfirm(false);
                    setActivePhase('review');
                  }}
                >
                  Go Back and Edit
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={loading || (inspection.gates?.hasPaymentGate && !consequentialConfirmed)}
                  onClick={handleApproveAndSubmit}
                >
                  {loading ? 'Submitting…' : 'Approve and Submit Application'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PHASE 6 OUTCOME RECEIPT */}
      {activePhase === 'receipt' && activeOutcome && (
        <div className="dashboard-card">
          <div className="card-header" style={{ marginBottom: 16 }}>
            <div>
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {activeOutcome.outcomeStatus === 'Submitted Successfully' ? (
                  <Icons.CheckCircle size={22} />
                ) : (
                  <Icons.AlertCircle size={22} />
                )}
                {activeOutcome.outcomeStatus}
              </h3>
              <p className="card-subtitle">
                Submitted: {new Date(activeOutcome.submittedAt).toLocaleString()} • {activeOutcome.finalUrl}
              </p>
            </div>
            <span
              className={
                activeOutcome.outcomeStatus === 'Submitted Successfully'
                  ? 'badge-pill-success'
                  : 'badge-pill-warning'
              }
            >
              {activeOutcome.outcomeStatus}
            </span>
          </div>

          <p style={{ color: 'var(--text-primary)', fontSize: '0.95rem', marginBottom: 14 }}>
            {activeOutcome.confirmationMessage}
          </p>

          {activeOutcome.referenceNumber && (
            <div className="oneui-stat-card" style={{ padding: 14, marginBottom: 16 }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Confirmation Reference Number</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                {activeOutcome.referenceNumber}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12 }}>
            <button type="button" className="btn-primary" onClick={handleCloseSession}>
              Close Session & Finish
            </button>
          </div>
        </div>
      )}

      {/* Online Application History & Status Filter (scoped to active profile) */}
      <div className="dashboard-card" style={{ marginTop: 22 }}>
        <div className="card-header" style={{ marginBottom: 14 }}>
          <div>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icons.Clock size={18} />
              Online Application Activity — {profileDisplayName}
            </h3>
            <p className="card-subtitle">
              Tracks submitted, in-progress, failed, and verification-pending online applications separately from PDF forms.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {[
              { id: 'all', label: 'All' },
              { id: 'submitted', label: 'Submitted' },
              { id: 'in_progress', label: 'In Progress' },
              { id: 'pending', label: 'Pending Verification' },
              { id: 'failed', label: 'Failed' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={historyFilter === tab.id ? 'btn-primary' : 'btn-outline-sm'}
                onClick={() => setHistoryFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {onlineHistoryRecords.length === 0 ? (
          <div style={{ padding: '16px 0', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            No online application records yet for {profileDisplayName}. Submissions and Assisted Online sessions appear here automatically.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {onlineHistoryRecords.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: '12px 16px',
                  borderRadius: 14,
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.formName}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {item.portalName} • {item.mode || 'Online Automation'} • Ref: <code>{item.referenceCode}</code> • {item.submissionDate}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    className={
                      String(item.status).toLowerCase().includes('submitted')
                        ? 'badge-pill-success'
                        : 'badge-pill-warning'
                    }
                  >
                    {item.status}
                  </span>
                  <button
                    type="button"
                    className="btn-outline-sm"
                    onClick={() => setSelectedHistoryRecord(item)}
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Online Application Details Modal */}
      {selectedHistoryRecord && (
        <div className="dashboard-card" style={{ marginTop: 18, border: '1px solid var(--color-primary)' }}>
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h4 className="card-title">{selectedHistoryRecord.formName}</h4>
              <p className="card-subtitle">
                Mode: {selectedHistoryRecord.mode || 'Online Automation'} • Reference: <code>{selectedHistoryRecord.referenceCode}</code>
              </p>
            </div>
            <button type="button" className="btn-outline-sm" onClick={() => setSelectedHistoryRecord(null)}>
              Close Details
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div className="oneui-stat-card" style={{ padding: 12 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Portal / Website</div>
              <div style={{ fontWeight: 600 }}>{selectedHistoryRecord.portalName}</div>
            </div>
            <div className="oneui-stat-card" style={{ padding: 12 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Outcome Status</div>
              <div style={{ fontWeight: 600 }}>{selectedHistoryRecord.status}</div>
            </div>
            <div className="oneui-stat-card" style={{ padding: 12 }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Target URL</div>
              <div style={{ fontSize: '0.82rem', wordBreak: 'break-all' }}>{selectedHistoryRecord.targetUrl || '—'}</div>
            </div>
          </div>
          {Array.isArray(selectedHistoryRecord.uploadedDocuments) && selectedHistoryRecord.uploadedDocuments.length > 0 && (
            <div style={{ marginTop: 12, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Uploaded Documents: <strong>{selectedHistoryRecord.uploadedDocuments.join(', ')}</strong>
            </div>
          )}
          {selectedHistoryRecord.confirmationMessage && (
            <div style={{ marginTop: 8, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Portal Message: {selectedHistoryRecord.confirmationMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
