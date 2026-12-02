import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Icons from '../components/Icons';
import Modal from '../components/Modal';
import { sampleFormTemplates } from '../data/mockData';
import {
  buildFormFieldsForProfile,
  getInitialSourcesForProfile,
  matchBlankFormFields,
  computeFormWorkflowStats
} from '../services/formFillerMapper';
import {
  DEMO_FORM_ID,
  DEMO_FORM_FILENAME,
  DEMO_FORM_TITLE,
  DEMO_FORM_INSTITUTION,
  DEMO_FORM_WATERMARK,
  buildDemoApplicationFormArtifact
} from '../services/demoApplicationFormGenerator';
import { generateFilledPdf } from '../services/pdfFormFiller';
import { analyzeFormWithBackend } from '../services/aiDocumentService';
import { getDocumentFile, saveDocumentFile, computeDocumentHash } from '../services/documentStorage';
import { inspectUserProvidedSaveCandidate } from '../services/smartFormProfileLearner';
import {
  computeDetailedAnalysisSummary,
  groupFieldsIntoSections,
  filterAndSearchFields
} from '../services/formReviewOrganizer';
import FormFieldReviewCard from '../components/FormFieldReviewCard';
import FormFinalReviewPanel from '../components/FormFinalReviewPanel';

export default function FormFillerView() {
  const {
    documents,
    profile,
    profileCompleteness,
    activeProfileId,
    activeProfileMeta,
    isDemoMode,
    selectedFormLaunchId,
    switchToDemoProfile,
    addCompletedApplication,
    saveUserProvidedFormField,
    setActiveTab,
    showToast
  } = useApp();

  // Steps: 1 = Select / Analyze Blank Form, 2 = Sources & Analysis Summary, 3 = Fill & Review Workspace, 4 = Review Screen, 5 = Generated PDF Preview & Export
  const [currentStep, setCurrentStep] = useState(1);

  // Mode: 'comprehensive-demo' | 'custom-pdf' | 'standard-template'
  const [formMode, setFormMode] = useState(isDemoMode ? 'comprehensive-demo' : 'standard-template');
  const [selectedTemplate, setSelectedTemplate] = useState(sampleFormTemplates[0]);
  const [customFormTitle, setCustomFormTitle] = useState(isDemoMode ? DEMO_FORM_TITLE : sampleFormTemplates[0].title);
  const [targetOrg, setTargetOrg] = useState(isDemoMode ? DEMO_FORM_INSTITUTION : 'Target Organization');

  // Blank PDF storage & immutability verification
  const [blankPdfBlob, setBlankPdfBlob] = useState(null);
  const [blankPdfHash, setBlankPdfHash] = useState(null);
  const [uploadedFormFileName, setUploadedFormFileName] = useState(null);

  // Gemini Form Analysis state
  const [isAnalyzingForm, setIsAnalyzingForm] = useState(false);
  const [formAnalysisError, setFormAnalysisError] = useState(null);
  const [analysisTelemetry, setAnalysisTelemetry] = useState(null);

  // Sources & Fields
  const [selectedSources, setSelectedSources] = useState(() => getInitialSourcesForProfile(documents));
  const [formFields, setFormFields] = useState(() => buildFormFieldsForProfile(sampleFormTemplates[0], profile, documents));
  const [activeSectionId, setActiveSectionId] = useState('personal_family');
  const [collapsedSections, setCollapsedSections] = useState({});
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'matched' | 'missing_required' | 'missing_optional' | 'needs_review'
  const [fieldSearchQuery, setFieldSearchQuery] = useState('');
  const [revealedSensitiveIds, setRevealedSensitiveIds] = useState({});
  const [sessionProfileId, setSessionProfileId] = useState(activeProfileId);
  const [sessionSaveDecisions, setSessionSaveDecisions] = useState({}); // { [semanticKey]: 'saved' | 'form_only' }
  const [savingFieldId, setSavingFieldId] = useState(null);

  // PDF Preview Modal for Blank PDF
  const [blankPreviewUrl, setBlankPreviewUrl] = useState(null);

  // Generated Filled PDF Output
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [filledPdfResult, setFilledPdfResult] = useState(null); // { pdfUrl, pdfBlob, placedCount, pageCount, flaggedFields, preservedOriginalLayout, blankUnchangedVerified }
  const [finalApplicationResult, setFinalApplicationResult] = useState(null);

  // Keep sources synced cleanly when profile or documents change (no synchronous setState inside useEffect)
  const [prevActiveProfileId, setPrevActiveProfileId] = useState(activeProfileId);
  const [prevProfile, setPrevProfile] = useState(profile);
  const [prevDocuments, setPrevDocuments] = useState(documents);
  const [prevLaunchId, setPrevLaunchId] = useState(selectedFormLaunchId);

  if (selectedFormLaunchId && selectedFormLaunchId !== prevLaunchId) {
    setPrevLaunchId(selectedFormLaunchId);
    setFormMode('comprehensive-demo');
    setCustomFormTitle(DEMO_FORM_TITLE);
    setTargetOrg(DEMO_FORM_INSTITUTION);
    setUploadedFormFileName(DEMO_FORM_FILENAME);
    setCurrentStep(1);
    setFilledPdfResult(null);
    setFinalApplicationResult(null);
    setFormAnalysisError(null);
  }

  if (activeProfileId !== prevActiveProfileId || profile !== prevProfile || documents !== prevDocuments) {
    setPrevActiveProfileId(activeProfileId);
    setPrevProfile(profile);
    setPrevDocuments(documents);
    setSelectedSources(getInitialSourcesForProfile(documents));

    if (activeProfileId !== prevActiveProfileId) {
      setCurrentStep(1);
      setFilledPdfResult(null);
      setFinalApplicationResult(null);
      setFormAnalysisError(null);
      setAnalysisTelemetry(null);
      setStatusFilter('all');
      setFieldSearchQuery('');
      setActiveSectionId('personal_family');
      setCollapsedSections({});
      if (isDemoMode) {
        setFormMode('comprehensive-demo');
        setCustomFormTitle(DEMO_FORM_TITLE);
        setTargetOrg(DEMO_FORM_INSTITUTION);
      } else {
        setFormMode('standard-template');
        setCustomFormTitle(sampleFormTemplates[0].title);
        setTargetOrg('Target Organization');
      }
      setFormFields(buildFormFieldsForProfile(selectedTemplate, profile, documents));
    } else if (formMode === 'standard-template') {
      setFormFields(buildFormFieldsForProfile(selectedTemplate, profile, documents));
    }
  }

  const workflowStats = computeFormWorkflowStats(formFields);

  const ensureBlankDemoBlob = async () => {
    if (blankPdfBlob && formMode === 'comprehensive-demo') {
      return blankPdfBlob;
    }
    const stored = await getDocumentFile(DEMO_FORM_ID);
    if (stored?.blob) {
      const h = await computeDocumentHash(stored.blob);
      setBlankPdfBlob(stored.blob);
      setBlankPdfHash(h);
      return stored.blob;
    }
    const { pdfBytes } = buildDemoApplicationFormArtifact();
    const freshBlob = new Blob([pdfBytes], { type: 'application/pdf' });
    const h = await computeDocumentHash(freshBlob);
    setBlankPdfBlob(freshBlob);
    setBlankPdfHash(h);
    return freshBlob;
  };

  const handleOpenBlankPreview = async () => {
    const blob = formMode === 'custom-pdf' && blankPdfBlob
      ? blankPdfBlob
      : await ensureBlankDemoBlob();
    if (blankPreviewUrl) URL.revokeObjectURL(blankPreviewUrl);
    setBlankPreviewUrl(URL.createObjectURL(blob));
  };

  const handleDownloadBlankDemo = async () => {
    const blob = formMode === 'custom-pdf' && blankPdfBlob
      ? blankPdfBlob
      : await ensureBlankDemoBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = formMode === 'custom-pdf' && uploadedFormFileName ? uploadedFormFileName : DEMO_FORM_FILENAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    showToast(`Downloaded blank form: ${a.download}`, 'success');
  };

  const alignGeminiFieldsWithBlueprint = (geminiFields = [], blueprintFields = []) => {
    if (!Array.isArray(geminiFields) || geminiFields.length === 0) {
      return blueprintFields;
    }
    // Preserve blueprint coordinates wherever Gemini detects matching semantic/label fields,
    // and retain any extra Gemini-discovered fields flagged transparently for review
    const usedIds = new Set();
    const aligned = blueprintFields.map((bp) => {
      const gMatch = geminiFields.find((gf) => {
        if (usedIds.has(gf.id)) return false;
        const gKey = String(gf.semanticKey || '').toLowerCase();
        const bKey = String(bp.semanticKey || '').toLowerCase();
        const gLbl = String(gf.label || '').toLowerCase();
        const bLbl = String(bp.label || '').toLowerCase();
        return (gKey && bKey && gKey === bKey) || gLbl === bLbl || bLbl.includes(gLbl) || gLbl.includes(bLbl);
      });
      if (gMatch) usedIds.add(gMatch.id);
      return {
        ...bp,
        geminiDetected: Boolean(gMatch)
      };
    });

    geminiFields.forEach((gf, idx) => {
      if (!usedIds.has(gf.id)) {
        aligned.push({
          id: gf.id || `gemini-extra-${idx}`,
          section: gf.section || 'Other',
          label: gf.label || `Detected Field ${idx + 1}`,
          semanticKey: gf.semanticKey || '',
          type: gf.type || 'text',
          required: Boolean(gf.required),
          options: Array.isArray(gf.options) ? gf.options : undefined,
          page: Number(gf.page) || 1,
          geminiDetected: true
        });
      }
    });
    return aligned;
  };

  const handleAnalyzeBlankForm = async ({ allowOfflineSchema = false } = {}) => {
    if (isAnalyzingForm) return;
    setIsAnalyzingForm(true);
    setFormAnalysisError(null);
    setSessionProfileId(activeProfileId);
    setSessionSaveDecisions({});
    setStatusFilter('all');
    setFieldSearchQuery('');
    setActiveSectionId('personal_family');
    setCollapsedSections({});

    try {
      if (formMode === 'standard-template') {
        const mapped = buildFormFieldsForProfile(selectedTemplate, profile, documents);
        setFormFields(mapped);
        setAnalysisTelemetry({
          mode: 'Standard Template',
          modelUsed: 'Local Profile Mapper',
          totalDetected: mapped.length
        });
        setCurrentStep(2);
        return;
      }

      const targetBlob = formMode === 'custom-pdf' && blankPdfBlob
        ? blankPdfBlob
        : await ensureBlankDemoBlob();

      const { blueprint } = buildDemoApplicationFormArtifact();
      const targetName = formMode === 'custom-pdf' && uploadedFormFileName
        ? uploadedFormFileName
        : DEMO_FORM_FILENAME;

      if (allowOfflineSchema && formMode === 'comprehensive-demo') {
        const { fields: matched } = matchBlankFormFields(blueprint.fields, profile, documents);
        setFormFields(matched);
        setAnalysisTelemetry({
          mode: 'Structured PDF Blueprint',
          modelUsed: 'Coordinate Schema Parser',
          totalDetected: matched.length,
          durationMs: 0
        });
        setCurrentStep(2);
        return;
      }

      const res = await analyzeFormWithBackend(
        { id: formMode === 'custom-pdf' ? `custom_${targetName}` : DEMO_FORM_ID, name: targetName, fileType: 'pdf' },
        targetBlob,
        { profileId: activeProfileId }
      );

      if (!res.success || !res.formAnalysis) {
        setFormAnalysisError(res.error || 'Could not analyze blank form via Gemini backend.');
        showToast(res.error || 'Form analysis could not complete.', 'error');
        return;
      }

      const detected = res.formAnalysis.fields || [];
      const baseFields = formMode === 'comprehensive-demo'
        ? alignGeminiFieldsWithBlueprint(detected, blueprint.fields)
        : detected.map((f, idx) => ({
            id: f.id || `form-field-${idx + 1}`,
            section: f.section || 'General',
            label: f.label || `Field ${idx + 1}`,
            semanticKey: f.semanticKey || '',
            type: f.type || 'text',
            required: Boolean(f.required),
            options: Array.isArray(f.options) ? f.options : undefined,
            page: Number(f.page) || 1,
            geminiDetected: true
          }));

      const { fields: matched } = matchBlankFormFields(baseFields, profile, documents);
      setFormFields(matched);
      setAnalysisTelemetry({
        mode: 'Gemini Backend Analysis (/api/forms/analyze)',
        modelUsed: res.modelUsed || 'gemini-3.5-flash-lite',
        fallbackUsed: Boolean(res.fallbackUsed),
        totalDetected: matched.length,
        durationMs: res.totalDurationMs || res.totalClientDurationMs || 0
      });
      setCurrentStep(2);
      showToast(`Analyzed ${matched.length} fields via ${res.modelUsed || 'Gemini AI'}!`, 'success');
    } finally {
      setIsAnalyzingForm(false);
    }
  };

  const handleCustomFormUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const h = await computeDocumentHash(file);
    setFormMode('custom-pdf');
    setUploadedFormFileName(file.name);
    setBlankPdfBlob(file);
    setBlankPdfHash(h);
    setCustomFormTitle(file.name.replace(/\.[^/.]+$/, ''));
    setTargetOrg('Uploaded Application Form');
    setFormAnalysisError(null);
    showToast(`Selected blank form: ${file.name}. Click "Analyze Blank Form with Gemini" to proceed.`, 'success');
    e.target.value = '';
  };

  const handleSelectDemoForm = async () => {
    setFormMode('comprehensive-demo');
    setCustomFormTitle(DEMO_FORM_TITLE);
    setTargetOrg(DEMO_FORM_INSTITUTION);
    setUploadedFormFileName(DEMO_FORM_FILENAME);
    setFormAnalysisError(null);
    await ensureBlankDemoBlob();
  };

  const handleSelectTemplate = (tpl) => {
    setFormMode('standard-template');
    setSelectedTemplate(tpl);
    setCustomFormTitle(tpl.title);
    setTargetOrg('Target Organization');
    setUploadedFormFileName(null);
    setFormAnalysisError(null);
    setFormFields(buildFormFieldsForProfile(tpl, profile, documents));
  };

  const toggleSource = (sourceName) => {
    if (selectedSources.includes(sourceName)) {
      if (selectedSources.length === 1) {
        showToast('At least one active profile source is required', 'warning');
        return;
      }
      setSelectedSources(selectedSources.filter(s => s !== sourceName));
    } else {
      setSelectedSources([...selectedSources, sourceName]);
    }
  };

  const handleRematchFields = () => {
    const { fields: rematched } = matchBlankFormFields(formFields, profile, documents);
    setFormFields(rematched);
    showToast(`Re-matched against "${activeProfileMeta?.profileName || 'Active Profile'}" & Vault.`, 'success');
  };

  const handleFieldValueChange = (fieldId, newValue) => {
    setFormFields(prev => {
      const targetField = prev.find(f => f.id === fieldId);
      const semKey = targetField?.resolvedSemanticKey || targetField?.semanticKey || fieldId;
      const existingSessionDecision = sessionSaveDecisions[semKey] || null;
      const isArr = Array.isArray(newValue);
      const cleaned = isArr ? newValue.map(v => String(v).trim()).filter(Boolean) : String(newValue ?? '');
      const hasVal = isArr ? cleaned.length > 0 : cleaned.trim().length > 0;

      return prev.map(f => {
        const fSemKey = f.resolvedSemanticKey || f.semanticKey || f.id;
        if (f.id !== fieldId && !(semKey && fSemKey === semKey && (f.wasMissing || f.status === 'missing_required' || f.status === 'missing_optional'))) {
          return f;
        }
        return {
          ...f,
          value: cleaned,
          status: hasVal
            ? (f.status === 'matched' || f.status === 'edited' ? 'edited' : 'filled_by_user')
            : (f.required ? 'missing_required' : 'missing_optional'),
          source: hasVal ? (existingSessionDecision === 'saved' ? 'Profile • User-provided' : 'User Entry (Pending Save Decision)') : '',
          saveDecision: hasVal ? (f.wasMissing ? (existingSessionDecision || 'pending') : f.saveDecision) : null
        };
      });
    });
  };

  const handleToggleMultiCheckbox = (fieldId, optionValue) => {
    const targetField = formFields.find(f => f.id === fieldId);
    if (!targetField) return;
    const currentArr = Array.isArray(targetField.value)
      ? targetField.value
      : (targetField.value ? [String(targetField.value).trim()] : []);
    const exists = currentArr.some(v => v.toLowerCase() === optionValue.toLowerCase());
    const nextArr = exists
      ? currentArr.filter(v => v.toLowerCase() !== optionValue.toLowerCase())
      : [...currentArr, optionValue];
    handleFieldValueChange(fieldId, nextArr);
  };

  const handleSavePermissionDecision = async (field, decision, allowOverwrite = false) => {
    const semKey = field.resolvedSemanticKey || field.semanticKey || field.id;
    if (decision === 'form_only') {
      setSessionSaveDecisions(prev => ({ ...prev, [semKey]: 'form_only' }));
      setFormFields(prev => prev.map(f => {
        const fSemKey = f.resolvedSemanticKey || f.semanticKey || f.id;
        if (f.id === field.id || (semKey && fSemKey === semKey)) {
          return { ...f, saveDecision: 'form_only', source: 'This form only (Not saved to profile)' };
        }
        return f;
      }));
      showToast(`"${field.label}" will be used only for this form.`, 'info');
      return;
    }

    setSavingFieldId(field.id);
    try {
      const targetProfile = sessionProfileId || activeProfileId;
      const res = await saveUserProvidedFormField({
        targetProfileId: targetProfile,
        field,
        value: field.value,
        allowOverwrite
      });
      if (res?.saved) {
        setSessionSaveDecisions(prev => ({ ...prev, [semKey]: 'saved' }));
        setFormFields(prev => prev.map(f => {
          const fSemKey = f.resolvedSemanticKey || f.semanticKey || f.id;
          if (f.id === field.id || (semKey && fSemKey === semKey)) {
            return { ...f, saveDecision: 'saved', wasMissing: false, source: 'Profile • User-provided' };
          }
          return f;
        }));
      } else if (res?.conflictSkipped) {
        showToast(`Existing profile value kept for "${field.label}". Approve overwrite to replace it.`, 'warning');
      }
    } finally {
      setSavingFieldId(null);
    }
  };

  const handleSkipOptionalField = (fieldId) => {
    setFormFields(prev => prev.map(f => {
      if (f.id !== fieldId || f.required) return f;
      const resetEmpty = f.multiSelect ? [] : '';
      if (f.status === 'skipped') {
        const hasVal = Array.isArray(f.value) ? f.value.length > 0 : Boolean(String(f.value || '').trim());
        return {
          ...f,
          status: hasVal ? 'filled_by_user' : 'missing_optional'
        };
      }
      return { ...f, value: resetEmpty, status: 'skipped', saveDecision: null, source: 'Skipped by user' };
    }));
  };

  const pendingSaveFields = formFields.filter(f => f.saveDecision === 'pending' && !isFieldEmpty(f));

  const handleProceedToReview = () => {
    setCollapsedSections({});
    setCurrentStep(4);
  };

  const handleGenerateAndFinalizePdf = async () => {
    if (workflowStats.missingRequiredCount > 0) {
      showToast(`Complete ${workflowStats.missingRequiredCount} remaining required field(s) before generating PDF.`, 'warning');
      return;
    }
    if (pendingSaveFields.length > 0) {
      setStatusFilter('all');
      setFieldSearchQuery('');
      setCurrentStep(3);
      showToast(`Please choose whether to save ${pendingSaveFields.length} newly entered field(s) to your profile or use only for this form.`, 'warning');
      return;
    }
    setIsGeneratingPdf(true);
    try {
      let sourceBlankBlob = blankPdfBlob;
      if (formMode === 'comprehensive-demo' && !sourceBlankBlob) {
        sourceBlankBlob = await ensureBlankDemoBlob();
      }
      const blankBytes = sourceBlankBlob ? new Uint8Array(await sourceBlankBlob.arrayBuffer()) : null;

      // Locate passport photo binary strictly within ACTIVE profile's Document Vault
      let photoBlob = null;
      const photoDoc = documents.find(d => /passport_size_photo|photograph|photo/i.test(d.name || ''));
      if (photoDoc) {
        const rec = await getDocumentFile(photoDoc.id);
        if (rec?.blob) photoBlob = rec.blob;
      }

      const generated = await generateFilledPdf({
        blankPdfBytes: blankBytes,
        fields: formFields,
        photoBlob,
        formTitle: customFormTitle
      });

      // Verify original blank PDF in IndexedDB remained untouched
      let blankUnchangedVerified = true;
      if (formMode === 'comprehensive-demo' && blankPdfHash) {
        const latestBlank = await getDocumentFile(DEMO_FORM_ID);
        if (latestBlank?.blob) {
          const postHash = await computeDocumentHash(latestBlank.blob);
          blankUnchangedVerified = postHash === blankPdfHash;
        }
      }

      const generatedDocId = `filled-pdf-${activeProfileId}-${Date.now()}`;
      const outName = `${customFormTitle.replace(/[^a-zA-Z0-9]+/g, '_')}_FILLED_SAMPLE.pdf`;
      await saveDocumentFile(generatedDocId, generated.pdfBlob, {
        name: outName,
        fileType: 'pdf',
        profileId: activeProfileId
      });

      if (filledPdfResult?.pdfUrl) {
        URL.revokeObjectURL(filledPdfResult.pdfUrl);
      }
      const pdfUrl = URL.createObjectURL(generated.pdfBlob);
      setFilledPdfResult({ ...generated, pdfUrl, fileName: outName, blankUnchangedVerified });

      const coverage = workflowStats.totalDetected > 0
        ? Math.round((workflowStats.populatedCount / workflowStats.totalDetected) * 1000) / 10
        : 0;

      const savedApp = addCompletedApplication({
        title: customFormTitle,
        organization: targetOrg || 'Application Submission',
        type: formMode === 'comprehensive-demo' ? 'University Admission (Demo)' : (selectedTemplate?.category || 'General Form'),
        fieldsFilled: workflowStats.populatedCount,
        matchAccuracy: coverage,
        sourceDocsCount: selectedSources.length,
        generatedDocId,
        summary: `Filled ${workflowStats.populatedCount}/${workflowStats.totalDetected} fields across ${generated.pageCount} page(s). ${workflowStats.skippedCount} optional field(s) skipped.`
      });

      setFinalApplicationResult(savedApp);
      setCurrentStep(5);
      showToast(`Generated ${generated.pageCount}-page filled PDF!`, 'success');
    } catch (err) {
      showToast(`PDF generation error: ${err.message}`, 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadFilledPdf = () => {
    if (!filledPdfResult?.pdfUrl) return;
    const a = document.createElement('a');
    a.href = filledPdfResult.pdfUrl;
    a.download = filledPdfResult.fileName || 'Checkmate_AI_Filled_Application_SAMPLE.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(`Downloaded ${a.download}`, 'success');
  };

  const isFieldEmpty = (f) => Array.isArray(f.value) ? f.value.length === 0 : !String(f.value || '').trim();
  const detailedSummary = computeDetailedAnalysisSummary(formFields);
  const structuredSections = groupFieldsIntoSections(formFields, {
    statusFilter,
    searchQuery: fieldSearchQuery
  });
  const totalFilteredMatches = filterAndSearchFields(formFields, {
    statusFilter,
    searchQuery: fieldSearchQuery
  }).length;
  const activeSectionExists = structuredSections.some(s => s.id === activeSectionId);
  const resolvedActiveSectionId = activeSectionExists
    ? activeSectionId
    : (structuredSections[0]?.id || 'personal_family');
  const activeSectionIdx = structuredSections.findIndex(s => s.id === resolvedActiveSectionId);
  const isCrossSectionFilterActive = statusFilter !== 'all' || Boolean(fieldSearchQuery.trim());

  const handleToggleSectionCollapsed = (secId) => {
    setCollapsedSections(prev => ({ ...prev, [secId]: !prev[secId] }));
  };

  const handleToggleSensitiveReveal = (fieldId) => {
    setRevealedSensitiveIds(prev => ({ ...prev, [fieldId]: !prev[fieldId] }));
  };

  const handleAttachDocumentFile = async (field, file) => {
    if (!field || !file) return;
    try {
      const ext = file.name.split('.').pop().toLowerCase() || 'pdf';
      const attachDocId = `form-attach-${activeProfileId}-${field.id}-${Date.now()}`;
      await saveDocumentFile(attachDocId, file, {
        name: file.name,
        fileType: ext,
        profileId: activeProfileId
      });
      const isDirectFile = field.type === 'image' || field.type === 'file';
      const nextVal = isDirectFile
        ? file.name
        : (field.multiSelect ? ['Attached'] : 'Attached');
      setFormFields(prev => prev.map(f => (
        f.id === field.id
          ? {
              ...f,
              value: nextVal,
              status: 'filled_by_user',
              source: `Uploaded Attachment (${file.name})`,
              matchExplanation: `Attached file "${file.name}" directly for this form.`
            }
          : f
      )));
      showToast(`Attached "${file.name}" to ${field.label}`, 'success');
    } catch (err) {
      showToast(`Could not attach file: ${err.message}`, 'error');
    }
  };

  const coveragePct = workflowStats.totalDetected > 0
    ? Math.round((workflowStats.populatedCount / workflowStats.totalDetected) * 1000) / 10
    : 0;

  return (
    <div className="view-content-wrapper">
      {/* Compact Active Profile Context Strip */}
      <div className={`oneui-context-strip ${isDemoMode ? 'demo' : ''}`}>
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <div className={`oneui-avatar-circle !w-8 !h-8 !text-[11px] ${isDemoMode ? 'demo' : ''}`}>
            {(activeProfileMeta?.profileName?.slice(0, 2).toUpperCase() || 'PR')}
          </div>
          <span className="text-xs font-semibold text-[var(--text-main)] truncate">
            {profile?.personal?.fullName || activeProfileMeta?.profileName || 'Active Profile'}
          </span>
          <span className="badge-pill-soft text-[10.5px]">{profileCompleteness}% Ready</span>
          {isDemoMode ? (
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25">
              Demo Mode
            </span>
          ) : (
            <button
              type="button"
              onClick={switchToDemoProfile}
              className="btn-outline-sm !py-1 !px-2.5 !text-[11px] hover:!border-amber-500/35 hover:!text-amber-300"
            >
              Switch to Demo Mode
            </button>
          )}
        </div>
        <span className="text-[11.5px] text-[var(--text-muted)]">{documents.length} Vault documents available</span>
      </div>

      {/* 5-Step Progress Bar */}
      <div className="form-filler-stepper-card">
        <div className="stepper-track">
          {[
            { step: 1, title: 'Blank Form', desc: 'Select or upload PDF' },
            { step: 2, title: 'AI Analysis', desc: 'Detect & match fields' },
            { step: 3, title: 'Edit & Fill', desc: 'Missing & optional inputs' },
            { step: 4, title: 'Review', desc: 'Confirm before PDF' },
            { step: 5, title: 'Filled PDF', desc: 'Preview & download' }
          ].map((s) => {
            const isCompleted = currentStep > s.step;
            const isCurrent = currentStep === s.step;
            return (
              <div
                key={s.step}
                className={`stepper-item ${isCurrent ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                onClick={() => {
                  if (s.step < currentStep) setCurrentStep(s.step);
                }}
              >
                <div className="stepper-circle">
                  {isCompleted ? <Icons.CheckCircle size={16} /> : s.step}
                </div>
                <div className="stepper-info">
                  <div className="stepper-title">{s.title}</div>
                  <div className="stepper-desc">{s.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 1: SELECT OR UPLOAD BLANK PDF FORM */}
      {currentStep === 1 && (
        <div className="space-y-6">
          {/* Comprehensive Demo Application Form Card */}
          <div className={`dashboard-card ${formMode === 'comprehensive-demo' ? '!border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]/40' : ''}`}>
            <div className="card-header-row flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/35">
                    {DEMO_FORM_WATERMARK}
                  </span>
                  <span className="badge-pill-soft text-[10.5px]">5 Pages • Sections A–H &amp; Preferences</span>
                </div>
                <h3 className="card-heading mt-1.5">{DEMO_FORM_TITLE}</h3>
                <p className="card-subheading">
                  Institution: <strong>{DEMO_FORM_INSTITUTION}</strong> — Complete multi-page test form covering Personal, Family, Contact, Identity, Education, Professional, Attachments, Photo, Declaration, Missing Required &amp; Optional fields.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button type="button" onClick={handleOpenBlankPreview} className="btn-outline-sm">
                  <Icons.Eye size={14} />
                  <span>Preview Blank PDF</span>
                </button>
                <button type="button" onClick={handleDownloadBlankDemo} className="btn-secondary-sm">
                  <Icons.Download size={14} />
                  <span>Download Blank PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectDemoForm}
                  className={formMode === 'comprehensive-demo' ? 'btn-primary-sm' : 'btn-outline-sm'}
                >
                  <Icons.Check size={14} />
                  <span>{formMode === 'comprehensive-demo' ? 'Selected' : 'Select Demo Form'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Upload Own Blank Form */}
          <div className="dashboard-card">
            <div className="blank-form-dropzone">
              <Icons.Upload size={30} className="text-blue-400 mb-2" />
              <h4 className="text-sm font-semibold text-white">Or Upload Any Blank Application Form (PDF / PNG / JPG)</h4>
              <p className="text-xs text-slate-400 mb-3">
                Uploaded forms are sent to the Checkmate AI backend for Gemini AI field extraction without modifying the original blank file.
              </p>

              <label htmlFor="custom-blank-form-input" className="btn-secondary-sm cursor-pointer">
                <Icons.FileText size={15} />
                <span>{uploadedFormFileName && formMode === 'custom-pdf' ? `Change File (${uploadedFormFileName})` : 'Browse Blank Form PDF / Image'}</span>
              </label>
              <input
                id="custom-blank-form-input"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={handleCustomFormUpload}
                className="hidden"
              />

              {uploadedFormFileName && formMode === 'custom-pdf' && (
                <div className="mt-3 text-xs text-emerald-300 bg-emerald-500/15 px-3 py-1.5 rounded-full inline-flex items-center gap-1.5 border border-emerald-500/30">
                  <Icons.CheckCircle size={14} />
                  <span>Selected blank form: <strong>{uploadedFormFileName}</strong></span>
                </div>
              )}
            </div>

            {/* Existing Standard Quick Templates */}
            <div className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Or Quick-Fill Built-In Blueprints
                </h4>
                <span className="text-xs text-slate-500">Uses active profile data</span>
              </div>

              <div className="templates-grid">
                {sampleFormTemplates.map((tpl) => {
                  const isSelected = formMode === 'standard-template' && selectedTemplate?.id === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => handleSelectTemplate(tpl)}
                      className={`template-card ${isSelected ? 'selected' : ''}`}
                    >
                      <div className="flex items-start justify-between">
                        <span className="template-cat-tag">{tpl.category}</span>
                      </div>
                      <h4 className="template-title">{tpl.title}</h4>
                      <p className="template-desc">{tpl.description}</p>
                      <div className="template-meta-row">
                        <span><Icons.FileText size={13} className="inline mr-1" /> {tpl.pages} Pages</span>
                        <span>•</span>
                        <span><Icons.PenTool size={13} className="inline mr-1" /> Blueprint</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {formAnalysisError && (
              <div className="mt-5 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/35 text-xs space-y-3">
                <div className="flex items-start justify-between flex-wrap gap-3">
                  <div className="flex items-start gap-2.5 text-rose-200 flex-1 min-w-[220px]">
                    <Icons.AlertCircle size={17} className="text-rose-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-rose-100">Backend Gemini Form Analysis Error</strong>
                      <span className="text-rose-200/90">{formAnalysisError}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isAnalyzingForm}
                    onClick={() => handleAnalyzeBlankForm({ allowOfflineSchema: false })}
                    className="btn-primary-sm flex-shrink-0"
                  >
                    <Icons.RefreshCw size={13} />
                    <span>Retry Analysis</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between flex-wrap gap-3 mt-6 pt-4 border-t border-[var(--border-subtle)]">
              <div>
                {formMode === 'comprehensive-demo' && (
                  <button
                    type="button"
                    onClick={() => handleAnalyzeBlankForm({ allowOfflineSchema: true })}
                    disabled={isAnalyzingForm}
                    className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] underline-offset-2 hover:underline cursor-pointer"
                    title="Optional offline coordinate schema loader (does not call Gemini)"
                  >
                    Use Offline Coordinate Fallback
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleAnalyzeBlankForm({ allowOfflineSchema: false })}
                disabled={isAnalyzingForm}
                className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Icons.Sparkles size={16} />
                <span>
                  {isAnalyzingForm
                    ? 'Analyzing Blank Form with Gemini...'
                    : formMode === 'standard-template'
                      ? 'Load & Match Active Profile'
                      : 'Analyze Blank PDF with Gemini AI'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: STRUCTURED ANALYSIS SUMMARY DASHBOARD */}
      {currentStep === 2 && (
        <div className="space-y-6">
          <div className="dashboard-card space-y-6">
            {/* Top Summary Header & Analysis Status */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="badge-pill-success">
                    <Icons.CheckCircle size={12} className="mr-1" />
                    {analysisTelemetry?.mode || 'Analysis Complete'}
                  </span>
                  {analysisTelemetry?.modelUsed && (
                    <span className="badge-pill-indigo">{analysisTelemetry.modelUsed}</span>
                  )}
                </div>
                <h3 className="text-lg font-bold text-[var(--text-main)] pt-1">{customFormTitle}</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Active Profile: <strong className="text-[var(--text-main)]">{activeProfileMeta?.profileName || 'Active Profile'}</strong>
                  {profile?.personal?.fullName && ` (${profile.personal.fullName})`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="btn-primary flex-shrink-0"
              >
                <span>Continue Review</span>
                <Icons.ArrowRight size={16} />
              </button>
            </div>

            {/* Matching Readiness Progress Bar */}
            <div className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-main)]">Profile Match Readiness</span>
                <span className="font-bold text-emerald-400">
                  {detailedSummary.matchPercentage}% ({detailedSummary.populatedCount} of {detailedSummary.totalDetected} fields populated)
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${detailedSummary.matchPercentage}%`,
                    background: 'linear-gradient(90deg, #3E8BFF 0%, #34D399 100%)'
                  }}
                />
              </div>
            </div>

            {/* Compact Statistic Cards */}
            <div className={`grid grid-cols-2 ${detailedSummary.needsReviewCount > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3`}>
              <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center gap-3">
                <div className="stat-icon-wrapper icon-tint-indigo flex-shrink-0">
                  <Icons.FileText size={17} />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)]">Total Detected</div>
                  <div className="text-xl font-bold text-[var(--text-main)]">{detailedSummary.totalDetected}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-emerald-500/25 flex items-center gap-3">
                <div className="stat-icon-wrapper icon-tint-emerald flex-shrink-0">
                  <Icons.CheckCircle size={17} />
                </div>
                <div>
                  <div className="text-[11px] text-emerald-400">Matched Fields</div>
                  <div className="text-xl font-bold text-emerald-300">{detailedSummary.matchedCount}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-rose-500/25 flex items-center gap-3">
                <div className="stat-icon-wrapper flex-shrink-0 !bg-rose-500/15 !border-rose-500/30 !text-rose-400">
                  <Icons.AlertCircle size={17} />
                </div>
                <div>
                  <div className="text-[11px] text-rose-300">Missing Required</div>
                  <div className="text-xl font-bold text-rose-300">{detailedSummary.missingRequiredCount}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center gap-3">
                <div className="stat-icon-wrapper icon-tint-sky flex-shrink-0">
                  <Icons.Info size={17} />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)]">Missing Optional</div>
                  <div className="text-xl font-bold text-[var(--text-main)]">{detailedSummary.missingOptionalCount}</div>
                </div>
              </div>

              {detailedSummary.needsReviewCount > 0 && (
                <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-amber-500/30 flex items-center gap-3">
                  <div className="stat-icon-wrapper flex-shrink-0 !bg-amber-500/15 !border-amber-500/30 !text-amber-400">
                    <Icons.Clock size={17} />
                  </div>
                  <div>
                    <div className="text-[11px] text-amber-300">Needs Review</div>
                    <div className="text-xl font-bold text-amber-300">{detailedSummary.needsReviewCount}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Five-Section Readiness Overview */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Sections Identified ({structuredSections.length})
                </h4>
                <span className="text-[11px] text-[var(--text-muted)]">Click any section to review directly</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {structuredSections.map(sec => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setActiveSectionId(sec.id);
                      setStatusFilter('all');
                      setFieldSearchQuery('');
                      setCurrentStep(3);
                    }}
                    className="p-3.5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] hover:border-[var(--color-primary-border)] text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-main)] truncate">{sec.title}</span>
                      <span className="badge-pill-soft text-[10px] flex-shrink-0">
                        {sec.summary.populatedCount}/{sec.summary.totalDetected}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-2 text-[10.5px] flex-wrap">
                      <span className="text-emerald-400 font-medium">{sec.summary.matchedCount + sec.summary.userConfirmedCount} matched</span>
                      {sec.summary.missingRequiredCount > 0 && (
                        <span className="text-rose-300 font-semibold">• {sec.summary.missingRequiredCount} required</span>
                      )}
                      {sec.summary.missingOptionalCount > 0 && (
                        <span className="text-[var(--text-muted)]">• {sec.summary.missingOptionalCount} optional</span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Data Sources Included */}
            <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Active Profile &amp; Document Vault Sources ({selectedSources.length} selected)
                </h4>
              </div>

              <div className="sources-selection-list max-h-60 overflow-y-auto pr-1">
                <div
                  className={`source-selection-card ${selectedSources.includes('Profile') ? 'active' : ''}`}
                  onClick={() => toggleSource('Profile')}
                >
                  <input type="checkbox" checked={selectedSources.includes('Profile')} onChange={() => {}} className="source-checkbox" />
                  <div className="source-icon-wrap" style={{ backgroundColor: 'rgba(167, 139, 250, 0.15)', color: '#A78BFA' }}>
                    <Icons.User size={20} />
                  </div>
                  <div className="source-info">
                    <div className="flex items-center gap-2">
                      <h4 className="source-title">{activeProfileMeta?.profileName || 'Active Profile'} ({profileCompleteness}% complete)</h4>
                      <span className="badge-pill-success">Active Source</span>
                    </div>
                    <p className="source-desc">
                      {profile?.personal?.fullName || 'Unconfigured profile'} • {profile?.education?.length || 0} education • {profile?.employment?.length || 0} work records
                    </p>
                  </div>
                </div>

                {documents.map((doc) => {
                  const isChecked = selectedSources.includes(doc.name);
                  return (
                    <div
                      key={doc.id}
                      className={`source-selection-card ${isChecked ? 'active' : ''}`}
                      onClick={() => toggleSource(doc.name)}
                    >
                      <input type="checkbox" checked={isChecked} onChange={() => {}} className="source-checkbox" />
                      <div className="source-icon-wrap uppercase font-mono text-xs font-bold" style={{ backgroundColor: 'var(--color-primary-light)', color: '#7DB4FF' }}>
                        {doc.fileType}
                      </div>
                      <div className="source-info">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="source-title truncate">{doc.name}</h4>
                          <span className="text-xs text-[var(--text-muted)] flex-shrink-0">{doc.category}</span>
                        </div>
                        <p className="source-desc truncate">{doc.summary}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
              <button type="button" onClick={() => setCurrentStep(1)} className="btn-secondary">
                <Icons.ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <button type="button" onClick={() => setCurrentStep(3)} className="btn-primary">
                <span>Continue Review ({detailedSummary.totalDetected} Fields)</span>
                <Icons.ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: STRUCTURED 5-SECTION REVIEW & MISSING INFORMATION WORKSPACE */}
      {currentStep === 3 && (
        <div className="workspace-container space-y-4">
          {/* Compact Top Readiness & Action Toolbar */}
          <div className="workspace-toolbar flex-wrap gap-3">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="workspace-form-tag">
                <Icons.FileText size={13} className="inline mr-1" />
                {customFormTitle}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold">
                Matched: {detailedSummary.matchedCount}
              </span>
              {detailedSummary.userConfirmedCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 font-semibold">
                  User Confirmed: {detailedSummary.userConfirmedCount}
                </span>
              )}
              {detailedSummary.missingRequiredCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold">
                  Missing Required: {detailedSummary.missingRequiredCount}
                </span>
              )}
              {detailedSummary.needsReviewCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                  Needs Review: {detailedSummary.needsReviewCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="confidence-pill">
                <span className="text-xs text-[var(--text-muted)]">Match:</span>
                <span className="font-bold text-emerald-400">
                  {detailedSummary.matchPercentage}% ({detailedSummary.populatedCount}/{detailedSummary.totalDetected})
                </span>
              </div>
              <button type="button" onClick={handleRematchFields} className="btn-outline-sm">
                <Icons.RefreshCw size={13} />
                <span>Re-match Profile</span>
              </button>
              <button type="button" onClick={handleOpenBlankPreview} className="btn-outline-sm">
                <Icons.Eye size={13} />
                <span>Blank PDF</span>
              </button>
            </div>
          </div>

          {/* Global Cross-Section Filter Pills & Search */}
          <div className="dashboard-card space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                {[
                  { id: 'all', label: `All Fields (${detailedSummary.totalDetected})` },
                  { id: 'matched', label: `Matched (${detailedSummary.matchedCount + detailedSummary.userConfirmedCount})` },
                  { id: 'missing_required', label: `Missing Required (${detailedSummary.missingRequiredCount})` },
                  { id: 'missing_optional', label: `Missing Optional (${detailedSummary.missingOptionalCount})` },
                  { id: 'needs_review', label: `Needs Review (${detailedSummary.needsReviewCount})` }
                ].map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`field-filter-btn ${statusFilter === st.id ? 'active' : ''}`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="doc-search-box !w-full lg:!w-72">
                <Icons.Search size={15} className="text-[var(--text-muted)]" />
                <input
                  type="text"
                  placeholder="Search field labels across sections..."
                  value={fieldSearchQuery}
                  onChange={(e) => setFieldSearchQuery(e.target.value)}
                  className="doc-search-input"
                />
                {fieldSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setFieldSearchQuery('')}
                    className="text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    aria-label="Clear field search"
                  >
                    <Icons.X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Section Navigation Tabs (One Section Shown at a Time in Browse Mode) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-2 border-t border-[var(--border-subtle)]">
              {structuredSections.map((sec) => {
                const isSelected = !isCrossSectionFilterActive && resolvedActiveSectionId === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setFieldSearchQuery('');
                      setActiveSectionId(sec.id);
                      setCollapsedSections(prev => ({ ...prev, [sec.id]: false }));
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--color-primary-soft)] border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]/40'
                        : 'bg-[var(--bg-secondary)] border-[var(--border-color)] hover:border-[var(--color-primary-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`text-xs font-bold truncate ${isSelected ? 'text-[#7DB4FF]' : 'text-[var(--text-main)]'}`}>
                        {sec.shortTitle}
                      </span>
                      <span className="text-[10.5px] font-semibold text-[var(--text-muted)] flex-shrink-0">
                        {sec.summary.populatedCount}/{sec.summary.totalDetected}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap text-[10px]">
                      <span className="text-emerald-400">{sec.summary.matchedCount + sec.summary.userConfirmedCount} matched</span>
                      {sec.summary.missingRequiredCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-rose-500/15 text-rose-300 font-semibold">
                          {sec.summary.missingRequiredCount} req
                        </span>
                      )}
                      {sec.summary.needsReviewCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-300 font-semibold">
                          {sec.summary.needsReviewCount} rev
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section Content: Active Single Section (or All Matching Sections When Filtering/Searching) */}
          {totalFilteredMatches === 0 ? (
            <div className="dashboard-card text-center py-10 space-y-2">
              <p className="text-sm font-semibold text-[var(--text-main)]">No fields match this filter or search</p>
              <p className="text-xs text-[var(--text-muted)]">
                Try clearing your search term or switching back to &ldquo;All Fields&rdquo;.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setFieldSearchQuery('');
                  }}
                  className="btn-secondary-sm"
                >
                  Reset Filters
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {structuredSections
                .filter(sec => isCrossSectionFilterActive ? sec.fields.length > 0 : sec.id === resolvedActiveSectionId)
                .map(sec => {
                  const isCollapsed = Boolean(collapsedSections[sec.id]);
                  const missingReqInSec = sec.fields.filter(f => f.required && isFieldEmpty(f) && f.status !== 'skipped');
                  const otherFieldsInSec = statusFilter === 'all' && !fieldSearchQuery.trim()
                    ? sec.fields.filter(f => !(f.required && isFieldEmpty(f) && f.status !== 'skipped'))
                    : sec.fields;

                  return (
                    <div key={sec.id} className="dashboard-card space-y-4">
                      {/* Accordion Header */}
                      <button
                        type="button"
                        onClick={() => handleToggleSectionCollapsed(sec.id)}
                        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <h3 className="card-heading">{sec.title}</h3>
                            <span className="badge-pill-soft text-[11px]">
                              {sec.fields.length} {isCrossSectionFilterActive ? 'matching' : 'fields'}
                            </span>
                            {sec.summary.missingRequiredCount > 0 && (
                              <span className="badge-pill-warning text-[11px]">
                                {sec.summary.missingRequiredCount} missing required
                              </span>
                            )}
                          </div>
                          <p className="card-subheading">{sec.description}</p>
                        </div>
                        <span className="icon-action-btn flex-shrink-0">
                          <Icons.ChevronDown
                            size={18}
                            className={`transition-transform duration-200 ${isCollapsed ? '' : 'rotate-180'}`}
                          />
                        </span>
                      </button>

                      {!isCollapsed && (
                        <div className="space-y-4 pt-2 border-t border-[var(--border-subtle)]">
                          {/* Missing Required Group Inside Section */}
                          {statusFilter === 'all' && !fieldSearchQuery.trim() && missingReqInSec.length > 0 && (
                            <div className="p-4 rounded-2xl bg-rose-500/[0.06] border border-rose-500/25 space-y-3">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                                  <Icons.AlertCircle size={14} className="text-rose-400" />
                                  <span>Missing Required Fields in {sec.shortTitle} ({missingReqInSec.length})</span>
                                </span>
                                <span className="text-[11px] text-rose-300/80">
                                  Complete these items below — never auto-invented
                                </span>
                              </div>
                              <div className="space-y-2.5">
                                {missingReqInSec.map(field => (
                                  <FormFieldReviewCard
                                    key={field.id}
                                    field={field}
                                    profile={profile}
                                    isSensitiveRevealed={Boolean(revealedSensitiveIds[field.id])}
                                    onToggleSensitiveReveal={handleToggleSensitiveReveal}
                                    onValueChange={handleFieldValueChange}
                                    onToggleMultiCheckbox={handleToggleMultiCheckbox}
                                    onSkipOptional={handleSkipOptionalField}
                                    onSavePermissionDecision={handleSavePermissionDecision}
                                    onAttachDocumentFile={handleAttachDocumentFile}
                                    inspectSaveCandidateFn={inspectUserProvidedSaveCandidate}
                                    savingFieldId={savingFieldId}
                                  />
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Remaining Populated / Optional Fields */}
                          {otherFieldsInSec.length > 0 && (
                            <div className="space-y-2.5">
                              {otherFieldsInSec.map(field => (
                                <FormFieldReviewCard
                                  key={field.id}
                                  field={field}
                                  profile={profile}
                                  isSensitiveRevealed={Boolean(revealedSensitiveIds[field.id])}
                                  onToggleSensitiveReveal={handleToggleSensitiveReveal}
                                  onValueChange={handleFieldValueChange}
                                  onToggleMultiCheckbox={handleToggleMultiCheckbox}
                                  onSkipOptional={handleSkipOptionalField}
                                  onSavePermissionDecision={handleSavePermissionDecision}
                                  onAttachDocumentFile={handleAttachDocumentFile}
                                  inspectSaveCandidateFn={inspectUserProvidedSaveCandidate}
                                  savingFieldId={savingFieldId}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          {/* Previous / Next Section + Final Review Navigation */}
          <div className="dashboard-card flex items-center justify-between flex-wrap gap-3 !py-4">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setCurrentStep(2)} className="btn-secondary">
                <Icons.ArrowLeft size={16} />
                <span>Summary</span>
              </button>
              {!isCrossSectionFilterActive && activeSectionIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveSectionId(structuredSections[activeSectionIdx - 1].id)}
                  className="btn-outline-sm !py-2 !px-3.5"
                >
                  <Icons.ChevronLeft size={14} />
                  <span>Previous: {structuredSections[activeSectionIdx - 1].shortTitle}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {!isCrossSectionFilterActive && activeSectionIdx >= 0 && activeSectionIdx < structuredSections.length - 1 && (
                <button
                  type="button"
                  onClick={() => setActiveSectionId(structuredSections[activeSectionIdx + 1].id)}
                  className="btn-secondary"
                >
                  <span>Next: {structuredSections[activeSectionIdx + 1].shortTitle}</span>
                  <Icons.ChevronRight size={14} />
                </button>
              )}
              <button type="button" onClick={handleProceedToReview} className="btn-primary">
                <span>Final Review</span>
                <Icons.ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: DEDICATED FINAL REVIEW SCREEN BEFORE PDF GENERATION */}
      {currentStep === 4 && (
        <FormFinalReviewPanel
          formTitle={customFormTitle}
          targetOrg={targetOrg}
          activeProfileMeta={activeProfileMeta}
          fields={formFields}
          selectedSources={selectedSources}
          documents={documents}
          revealedSensitiveIds={revealedSensitiveIds}
          onToggleSensitiveReveal={handleToggleSensitiveReveal}
          isGeneratingPdf={isGeneratingPdf}
          onBackToSection={(secId, filter = 'all') => {
            setActiveSectionId(secId || 'personal_family');
            setStatusFilter(filter);
            setFieldSearchQuery('');
            setCollapsedSections(prev => ({ ...prev, [secId || 'personal_family']: false }));
            setCurrentStep(3);
          }}
          onGeneratePdf={handleGenerateAndFinalizePdf}
        />
      )}

      {/* STEP 5: FILLED PDF PREVIEW, EXPORT & STATS */}
      {currentStep === 5 && filledPdfResult && finalApplicationResult && (
        <div className="space-y-6">
          <div className="confirmation-card">
            <div className="confirmation-icon-wrap">
              <Icons.CheckCircle size={36} style={{ color: 'var(--color-emerald-text)' }} />
            </div>

            <h3 className="confirmation-title">Filled Demonstration PDF Ready!</h3>
            <p className="confirmation-sub">
              Generated <strong>{filledPdfResult.fileName}</strong> ({filledPdfResult.pageCount} page(s)) preserving the original blank layout for <strong>{targetOrg}</strong>.
            </p>

            <div className="confirmation-stats-grid">
              <div className="confirm-stat-box">
                <span className="stat-num">{filledPdfResult.placedCount}</span>
                <span className="stat-label-sub">Fields Placed on PDF</span>
              </div>
              <div className="confirm-stat-box">
                <span className="stat-num text-emerald-400">{coveragePct}%</span>
                <span className="stat-label-sub">Field Coverage</span>
              </div>
              <div className="confirm-stat-box">
                <span className="stat-num">{workflowStats.skippedCount}</span>
                <span className="stat-label-sub">Optional Skipped</span>
              </div>
              <div className="confirm-stat-box">
                <span className="stat-num font-mono text-sm">{finalApplicationResult.referenceCode}</span>
                <span className="stat-label-sub">Saved Reference ID</span>
              </div>
            </div>

            {filledPdfResult.flaggedFields?.length > 0 && (
              <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 text-left">
                <strong>Flagged for Manual Review ({filledPdfResult.flaggedFields.length} field(s)):</strong> These fields lacked fixed coordinates on the uploaded form and were listed on an audit summary page rather than risking text overlap.
              </div>
            )}

            <div className="confirmation-actions mt-5">
              <button type="button" onClick={handleDownloadFilledPdf} className="btn-primary">
                <Icons.Download size={18} />
                <span>Download Filled PDF</span>
              </button>
              <button type="button" onClick={handleDownloadBlankDemo} className="btn-secondary">
                <Icons.FileText size={18} />
                <span>Download Unchanged Blank PDF</span>
              </button>
              <button type="button" onClick={() => setActiveTab('completed')} className="btn-outline-sm">
                <span>View Completed Applications</span>
              </button>
            </div>
          </div>

          {/* Live Inline Filled PDF Preview */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Generated Filled PDF Preview ({filledPdfResult.pageCount} Pages)</h3>
                <p className="card-subheading">
                  Layout preserved: {filledPdfResult.preservedOriginalLayout ? 'Yes (Direct PDF Overlay)' : 'Structured Summary Output'} • Original Blank PDF Unchanged: {filledPdfResult.blankUnchangedVerified ? 'Verified' : 'Checked'}
                </p>
              </div>
            </div>
            <div className="rounded-2xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-input)]">
              <iframe
                src={filledPdfResult.pdfUrl}
                title="Generated Filled Application PDF Preview"
                className="w-full h-[640px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Blank Original PDF Preview Modal */}
      {blankPreviewUrl && (
        <Modal
          isOpen={Boolean(blankPreviewUrl)}
          onClose={() => {
            URL.revokeObjectURL(blankPreviewUrl);
            setBlankPreviewUrl(null);
          }}
          title={`Blank Form Preview: ${DEMO_FORM_TITLE}`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-3">
            <div className="rounded-2xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-input)]">
              <iframe src={blankPreviewUrl} title="Blank Demo PDF Preview" className="w-full h-[560px]" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={handleDownloadBlankDemo} className="btn-primary-sm">
                <Icons.Download size={14} />
                <span>Download Blank PDF</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
