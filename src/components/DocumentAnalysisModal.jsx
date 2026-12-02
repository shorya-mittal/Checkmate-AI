import { useState, useEffect, useRef, useMemo } from 'react';
import Icons from './Icons';
import Modal from './Modal';
import { useApp } from '../context/AppContext';
import { getDocumentFile, saveDocumentFile, validateDocumentFile } from '../services/documentStorage';
import { analyzeDocumentWithBackend, checkBackendHealth } from '../services/aiDocumentService';
import { generateProfileMappingCandidates } from '../services/smartProfileMapping';
import { isSensitiveDocument, maskSensitiveValue } from '../services/sensitiveCrypto';

// Category metadata for organized grouping across all 10 profile sections
const CATEGORY_META = {
  personal: {
    title: 'Personal & Contact Details',
    icon: Icons.User,
    badgeColor: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/20'
  },
  family: {
    title: 'Family Details',
    icon: Icons.Users,
    badgeColor: 'bg-violet-500/10 text-violet-300 border-violet-500/20'
  },
  identity: {
    title: 'Identity Details (Encrypted & Masked)',
    icon: Icons.ShieldCheck,
    badgeColor: 'bg-amber-500/10 text-amber-300 border-amber-500/20'
  },
  education: {
    title: 'Education History',
    icon: Icons.GraduationCap,
    badgeColor: 'bg-blue-500/10 text-blue-300 border-blue-500/20'
  },
  employment: {
    title: 'Employment & Experience',
    icon: Icons.Briefcase,
    badgeColor: 'bg-purple-500/10 text-purple-300 border-purple-500/20'
  },
  skills: {
    title: 'Skills & Competencies',
    icon: Icons.Zap,
    badgeColor: 'bg-teal-500/10 text-teal-300 border-teal-500/20'
  },
  certifications: {
    title: 'Certifications',
    icon: Icons.Award,
    badgeColor: 'bg-rose-500/10 text-rose-300 border-rose-500/20'
  },
  emergencyContacts: {
    title: 'Emergency Contacts',
    icon: Icons.Phone,
    badgeColor: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
  },
  other: {
    title: 'Other Information',
    icon: Icons.FileText,
    badgeColor: 'bg-slate-500/10 text-slate-300 border-slate-500/20'
  }
};

export default function DocumentAnalysisModal({ isOpen, onClose, targetDocument = null }) {
  const { 
    documents, 
    profile,
    activeProfileId,
    updateDocumentAnalysis, 
    downloadDocument, 
    applySmartProfileUpdates, 
    setActiveTab, 
    showToast 
  } = useApp();

  const activeDoc = documents.find(d => d.id === targetDocument?.id) || targetDocument;
  const activeProfileIdRef = useRef(activeProfileId);
  useEffect(() => {
    activeProfileIdRef.current = activeProfileId;
  }, [activeProfileId]);

  // File Preview & UI State
  const [previewBlobUrl, setPreviewBlobUrl] = useState(null);
  const [fileBlob, setFileBlob] = useState(null);
  const [showPreview, setShowPreview] = useState(true);
  const [mobileTab, setMobileTab] = useState('results'); // 'preview' | 'results'

  // Analysis Lifecycle State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(1);
  const [localAnalysisResult, setLocalAnalysisResult] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);
  const [modelUsed, setModelUsed] = useState('');
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [modelsAttempted, setModelsAttempted] = useState([]);
  const [timingMetrics, setTimingMetrics] = useState(null);
  const [backendStatus, setBackendStatus] = useState({ checked: false, online: false, geminiConfigured: false });

  const abortControllerRef = useRef(null);

  // Smart Profile Update & Selection State
  const [candidateEdits, setCandidateEdits] = useState({});
  const [editingCandidateId, setEditingCandidateId] = useState(null);
  const [profileUpdatedSuccess, setProfileUpdatedSuccess] = useState(null);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [showMatchedFields, setShowMatchedFields] = useState(false);
  const [pendingPermission, setPendingPermission] = useState({ open: false, forceRefresh: false });
  const [revealedFields, setRevealedFields] = useState({});

  // Document Vault Raw Editing State (inside technical details accordion)
  const [isRawEditing, setIsRawEditing] = useState(false);
  const [editableOverview, setEditableOverview] = useState({
    documentType: '',
    issuingAuthority: '',
    recipientName: '',
    issueDate: '',
    expirationDate: '',
    documentNumber: ''
  });

  const analysisResult = localAnalysisResult || activeDoc?.analysisResult || null;

  // Purely derive Smart Profile candidate mappings from analysis and current profile
  const profileCandidates = useMemo(() => {
    if (!analysisResult) return [];
    const base = generateProfileMappingCandidates(analysisResult, profile, activeDoc);
    return base.map(c => {
      const edit = candidateEdits[c.id];
      if (edit) {
        return {
          ...c,
          ...edit,
          action: edit.isApproved === false ? 'skip' : (c.hasConflict ? (edit.userChoice === 'use_extracted' ? 'update' : 'review') : (c.existingValue ? 'update' : 'add'))
        };
      }
      return c;
    });
  }, [analysisResult, profile, activeDoc, candidateEdits]);

  // Categorize candidates for clean, prioritized presentation
  const {
    actionableCandidates,
    newCandidates,
    updateCandidates,
    conflictCandidates,
    identicalCandidates,
    groupedByCategory,
    unmappedFields
  } = useMemo(() => {
    if (!analysisResult) {
      return {
        actionableCandidates: [],
        newCandidates: [],
        updateCandidates: [],
        conflictCandidates: [],
        identicalCandidates: [],
        groupedByCategory: {},
        unmappedFields: []
      };
    }

    // Actionable: fields that are new, updated, or conflicting (excluding already identical ones)
    const actionable = profileCandidates.filter(c => !c.isIdentical && !c.isFlaggedUnclear);
    const identical = profileCandidates.filter(c => c.isIdentical);
    const newItems = actionable.filter(c => !c.existingValue && !c.hasConflict);
    const updateItems = actionable.filter(c => c.existingValue && !c.hasConflict);
    const conflictItems = actionable.filter(c => c.hasConflict);

    // Group actionable candidates into logical categories
    const groups = {
      personal: [],
      family: [],
      identity: [],
      education: [],
      employment: [],
      skills: [],
      certifications: [],
      emergencyContacts: [],
      other: []
    };

    actionable.forEach(c => {
      if (c.section === 'personal' || c.section === 'contact' || c.section === 'address') {
        groups.personal.push(c);
      } else if (c.section === 'family') {
        groups.family.push(c);
      } else if (c.section === 'identity') {
        groups.identity.push(c);
      } else if (c.section === 'education') {
        groups.education.push(c);
      } else if (c.section === 'employment') {
        groups.employment.push(c);
      } else if (c.section === 'skills') {
        groups.skills.push(c);
      } else if (c.section === 'certifications') {
        groups.certifications.push(c);
      } else if (c.section === 'emergencyContacts') {
        groups.emergencyContacts.push(c);
      } else {
        groups.other.push(c);
      }
    });

    // Extract unmapped fields from raw analysis to display in Other Relevant Information if not matched
    const mappedLabels = new Set(profileCandidates.map(c => (c.sourceLabel || c.fieldLabel || '').toLowerCase()));
    const unmapped = [];
    if (Array.isArray(analysisResult.extractedFields)) {
      analysisResult.extractedFields.forEach(f => {
        const lbl = (f.label || f.key || '').toLowerCase();
        if (!mappedLabels.has(lbl) && f.value && f.value !== 'null') {
          unmapped.push(f);
        }
      });
    }

    return {
      actionableCandidates: actionable,
      newCandidates: newItems,
      updateCandidates: updateItems,
      conflictCandidates: conflictItems,
      identicalCandidates: identical,
      groupedByCategory: groups,
      unmappedFields: unmapped
    };
  }, [profileCandidates, analysisResult]);

  // Load preview blob and backend health asynchronously
  useEffect(() => {
    if (!isOpen || !activeDoc) return;

    checkBackendHealth().then(status => {
      setBackendStatus({ checked: true, ...status });
    });

    let activeUrl = null;
    getDocumentFile(activeDoc.id || activeDoc.docId)
      .then(record => {
        if (record && record.blob) {
          setFileBlob(record.blob);
          activeUrl = URL.createObjectURL(record.blob);
          setPreviewBlobUrl(activeUrl);
        } else {
          setFileBlob(null);
          setPreviewBlobUrl(null);
        }
      })
      .catch(() => {
        setFileBlob(null);
        setPreviewBlobUrl(null);
      });

    return () => {
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [isOpen, activeDoc]);

  // Request permission before sending sensitive documents (or re-sending cached docs) to Gemini
  const handleRequestAnalysis = (forceRefresh = false) => {
    if (!activeDoc || isAnalyzing) return;
    if (isSensitiveDocument(activeDoc)) {
      setPendingPermission({ open: true, forceRefresh });
      return;
    }
    handleRunAnalysis(forceRefresh);
  };

  // Run Gemini Document Analysis (Profile-Scoped against async profile switches)
  const handleRunAnalysis = async (forceRefresh = false) => {
    if (!activeDoc || isAnalyzing) return;
    setPendingPermission({ open: false, forceRefresh: false });

    const requestProfileId = activeProfileId;
    const requestDocId = activeDoc.id;

    setIsAnalyzing(true);
    setAnalysisError(null);
    setAnalysisStep(1);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const stepTimer1 = setTimeout(() => setAnalysisStep(2), 600);
    const stepTimer2 = setTimeout(() => setAnalysisStep(3), 1600);

    try {
      const result = await analyzeDocumentWithBackend(activeDoc, fileBlob, {
        signal: controller.signal,
        forceRefresh: Boolean(forceRefresh),
        profileId: requestProfileId
      });

      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);

      if (result.isCancelled) {
        if (activeProfileIdRef.current === requestProfileId) {
          showToast('Analysis cancelled.', 'info');
        }
        return;
      }

      if (result.success && result.analysis) {
        const resolvedModel = result.modelUsed || 'gemini-3.5-flash-lite';

        // Always persist analysis result strictly to the profile that initiated the request
        updateDocumentAnalysis(
          requestDocId,
          {
            ...result.analysis,
            modelUsed: resolvedModel,
            fallbackUsed: result.fallbackUsed
          },
          requestProfileId
        );

        // Only update open modal UI state if user is still on the same profile
        if (activeProfileIdRef.current === requestProfileId) {
          setLocalAnalysisResult(result.analysis);
          setModelUsed(resolvedModel);
          setFallbackUsed(Boolean(result.fallbackUsed));
          setModelsAttempted(result.modelsAttempted || [resolvedModel]);
          setTimingMetrics({
            totalDurationMs: result.totalDurationMs || result.totalClientDurationMs || 0,
            geminiDurationMs: result.geminiDurationMs || 0,
            clientPrepMs: result.clientPrepMs || 0,
            cached: Boolean(result.cached),
            fallbackUsed: Boolean(result.fallbackUsed),
            modelUsed: resolvedModel
          });

          setCandidateEdits({});
          setProfileUpdatedSuccess(null);

          const successMsg = result.cached
            ? `Instant cache hit (${result.totalDurationMs}ms)!`
            : (result.fallbackUsed
              ? `Analyzed via fallback model: ${resolvedModel} (${((result.totalDurationMs || 0) / 1000).toFixed(1)}s)!`
              : `Document analyzed with Gemini AI (${((result.totalDurationMs || 0) / 1000).toFixed(1)}s)!`);
          showToast(successMsg, 'success');
        }
      } else if (activeProfileIdRef.current === requestProfileId) {
        setAnalysisError(result.error || 'Gemini document analysis could not be completed.');
        setModelsAttempted(result.modelsAttempted || []);
        showToast(result.error || 'Document analysis failed.', 'error');
      }
    } catch (err) {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      if (activeProfileIdRef.current === requestProfileId) {
        setAnalysisError(err.message || 'Unexpected error running document analysis.');
        showToast('Document analysis encountered an error.', 'error');
      }
    } finally {
      if (activeProfileIdRef.current === requestProfileId) {
        setIsAnalyzing(false);
      }
      abortControllerRef.current = null;
    }
  };

  const handleCancelAnalysis = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsAnalyzing(false);
    showToast('Cancelled document analysis.', 'info');
  };

  // Upload real file to record (scoped to originating profile)
  const handleAttachPhysicalFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const targetProfileId = activeDoc?.profileId || activeProfileId;
    const validation = validateDocumentFile(file);
    if (!validation.valid) {
      showToast(validation.error, 'error');
      return;
    }

    const saveRes = await saveDocumentFile(activeDoc.id, file, {
      name: file.name,
      fileType: validation.extension,
      profileId: targetProfileId
    });
    if (saveRes.contentHash) {
      updateDocumentAnalysis(
        activeDoc.id,
        {
          ...(activeDoc.analysisResult || {}),
          contentHash: saveRes.contentHash
        },
        targetProfileId
      );
    }
    if (activeProfileIdRef.current === targetProfileId) {
      setFileBlob(file);
      const url = URL.createObjectURL(file);
      setPreviewBlobUrl(url);
      showToast(`Attached ${file.name}. Ready for Gemini analysis!`, 'success');
    }
  };

  // Selection & Editing Handlers
  const handleToggleCandidateApproval = (candidateId) => {
    const current = profileCandidates.find(c => c.id === candidateId);
    const nextApproved = current ? !current.isApproved : true;
    setCandidateEdits(prev => ({
      ...prev,
      [candidateId]: {
        ...(prev[candidateId] || {}),
        isApproved: nextApproved
      }
    }));
  };

  const handleCandidateChoice = (candidateId, choice) => {
    setCandidateEdits(prev => ({
      ...prev,
      [candidateId]: {
        ...(prev[candidateId] || {}),
        userChoice: choice,
        isApproved: choice === 'use_extracted'
      }
    }));
  };

  const handleCandidateValueChange = (candidateId, newValue) => {
    setCandidateEdits(prev => ({
      ...prev,
      [candidateId]: {
        ...(prev[candidateId] || {}),
        userEditedValue: newValue,
        isApproved: true
      }
    }));
  };

  const handleCandidateCompoundChange = (candidateId, subField, newValue) => {
    setCandidateEdits(prev => {
      const existing = prev[candidateId] || {};
      const baseCandidate = profileCandidates.find(c => c.id === candidateId);
      const compound = { ...(baseCandidate?.compoundData || {}), ...(existing.compoundData || {}), [subField]: newValue };
      const degree = compound.degree || '';
      const inst = compound.institution || '';
      const major = compound.major ? ` (${compound.major})` : '';
      const summaryStr = `${degree} • ${inst}${major}`;
      return {
        ...prev,
        [candidateId]: {
          ...existing,
          compoundData: compound,
          userEditedValue: summaryStr,
          isApproved: true
        }
      };
    });
  };

  // Simple Select All / Deselect All
  const approvedActionableCount = actionableCandidates.filter(c => c.isApproved && (!c.hasConflict || c.userChoice === 'use_extracted')).length;
  const isAllSelected = actionableCandidates.length > 0 && approvedActionableCount === actionableCandidates.length;

  const handleToggleSelectAll = () => {
    const nextApproved = !isAllSelected;
    const newEdits = {};
    actionableCandidates.forEach(c => {
      newEdits[c.id] = {
        ...(candidateEdits[c.id] || {}),
        isApproved: nextApproved,
        ...(c.hasConflict ? { userChoice: nextApproved ? 'use_extracted' : 'keep_existing' } : {})
      };
    });
    setCandidateEdits(prev => ({ ...prev, ...newEdits }));
  };

  // Primary Approval Action
  const handleApplyProfileUpdates = () => {
    if (!profileCandidates || profileCandidates.length === 0) return;
    const res = applySmartProfileUpdates(profileCandidates, activeDoc, activeDoc?.profileId || activeProfileId);
    if (res.success) {
      setProfileUpdatedSuccess({
        appliedCount: res.appliedCount,
        updatedFieldsSummary: res.updatedFieldsSummary
      });
    }
  };

  // Vault corrections saving inside technical accordion
  const handleSaveRawCorrections = () => {
    if (!analysisResult) return;
    const updatedAnalysis = {
      ...analysisResult,
      ...editableOverview,
      verificationStatus: 'verified'
    };
    setLocalAnalysisResult(updatedAnalysis);
    updateDocumentAnalysis(activeDoc.id, updatedAnalysis);
    setIsRawEditing(false);
    showToast('Saved document corrections to Document Vault', 'success');
  };

  if (!activeDoc) return null;

  const confidenceScore = typeof analysisResult?.confidenceScore === 'number'
    ? analysisResult.confidenceScore
    : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`AI Document Understanding: ${activeDoc.name}`}
      maxWidth="max-w-5xl"
    >
      <div className="space-y-4">
        {/* Top Control & Document Status Bar */}
        <div className="flex items-center justify-between flex-wrap gap-2.5 p-3.5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`doc-icon-badge ${activeDoc.fileType.toLowerCase()} flex-shrink-0`}>
              {activeDoc.fileType.toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white flex items-center gap-2 truncate">
                <span className="truncate">{activeDoc.name}</span>
                <span className="text-[11px] text-slate-400 font-normal">({activeDoc.fileSize})</span>
              </div>
              <div className="text-[11px] text-slate-400">
                Category: <strong className="text-slate-300 font-medium">{activeDoc.category}</strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Backend & Gemini Model Status Pill */}
            {backendStatus.checked && (
              <span 
                className={`badge-pill-${backendStatus.online && backendStatus.geminiConfigured ? 'success' : 'soft'} text-[10.5px]`}
                title={backendStatus.message}
              >
                {!backendStatus.online 
                  ? 'Backend Offline' 
                  : (backendStatus.geminiConfigured ? `Gemini Ready (${modelUsed || 'gemini-3.5-flash-lite'})` : 'Missing API Key')}
              </span>
            )}

            {/* Fallback Active Indicator Badge */}
            {fallbackUsed && (
              <span 
                className="badge-pill-soft text-[10.5px] flex items-center gap-1 border-amber-500/30 text-amber-300 bg-amber-500/10"
                title={`Primary model was unavailable. Analysis completed successfully using fallback candidate: ${modelUsed}`}
              >
                <Icons.Zap size={11} className="text-amber-400" />
                <span>Fallback Active</span>
              </span>
            )}

            {/* Unified State-Based Primary Analysis Action Button */}
            {isAnalyzing ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled
                  className="btn-primary-sm flex items-center gap-1.5 opacity-80 cursor-not-allowed bg-blue-700 text-xs py-1.5 px-3"
                  aria-label="Document analysis in progress"
                >
                  <Icons.RefreshCw size={13} className="animate-spin text-blue-200" />
                  <span>Analyzing...</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelAnalysis}
                  className="btn-secondary flex items-center gap-1 text-rose-300 hover:text-rose-200 border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs py-1.5 px-2.5"
                  title="Cancel document analysis"
                  aria-label="Cancel analysis"
                >
                  <Icons.X size={13} />
                  <span>Cancel</span>
                </button>
              </div>
            ) : analysisError ? (
              /* State: Failed -> Single prominent Retry Analysis button */
              <button
                type="button"
                onClick={() => handleRequestAnalysis(true)}
                className="btn-primary-sm flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white shadow-md text-xs py-1.5 px-3"
                aria-label="Retry Analysis"
              >
                <Icons.RefreshCw size={13} />
                <span>Retry Analysis</span>
              </button>
            ) : analysisResult ? (
              /* State: Successfully Analyzed -> Single Re-analyze Document option */
              <button
                type="button"
                onClick={() => handleRequestAnalysis(true)}
                className="btn-secondary flex items-center gap-1.5 text-xs text-slate-300 hover:text-white border-[#303B50] hover:bg-[#2A364F] py-1.5 px-3"
                title="Run fresh Gemini analysis and refresh detected intelligence"
                aria-label="Re-analyze Document"
              >
                <Icons.RefreshCw size={12} />
                <span>Re-analyze</span>
              </button>
            ) : (
              /* State: Not Analyzed -> Single primary Analyze Document button */
              <button
                type="button"
                onClick={() => handleRequestAnalysis(false)}
                className="btn-primary-sm flex items-center gap-1.5 text-xs py-1.5 px-3 shadow-md"
                aria-label="Analyze Document"
              >
                <Icons.Sparkles size={13} className="text-amber-300" />
                <span>Analyze Document</span>
              </button>
            )}

            {/* Download Original Button */}
            <button
              onClick={() => downloadDocument(activeDoc)}
              className="btn-secondary py-1.5 px-2.5 text-xs text-slate-300 hover:text-white"
              title="Download original file"
            >
              <Icons.Download size={13} />
            </button>
          </div>
        </div>

        {/* Sensitive Document Permission Gate */}
        {pendingPermission.open && (
          <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-3">
              <Icons.ShieldCheck size={20} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-semibold text-white">
                  Permission Required: Sensitive Document Analysis
                </h4>
                <p className="text-slate-300 leading-relaxed">
                  {pendingPermission.forceRefresh && analysisResult
                    ? `This sensitive document ("${activeDoc.name}") was already analyzed. Re-sending sensitive identity or financial data to Gemini is unnecessary unless the file changed. Proceed anyway?`
                    : `"${activeDoc.name}" appears to contain sensitive identity or financial information (e.g., Aadhaar, PAN, Passport, or Birth Details). Grant permission to send it securely to Gemini AI for field extraction?`}
                </p>
                <p className="text-[11px] text-amber-300/90">
                  Extracted ID numbers will be masked by default and only saved encrypted if you approve them.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => setPendingPermission({ open: false, forceRefresh: false })}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRunAnalysis(pendingPermission.forceRefresh)}
                className="btn-primary-sm text-xs py-1.5 px-3 bg-amber-600 hover:bg-amber-500 text-white"
              >
                Allow &amp; Analyze
              </button>
            </div>
          </div>
        )}

        {/* Loading Indicator State */}
        {isAnalyzing && (
          <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/10 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-full border-2 border-blue-400 border-t-transparent animate-spin flex items-center justify-center flex-shrink-0" />
              <div>
                <h4 className="text-xs font-semibold text-blue-300">
                  Google Gemini AI Document Intelligence in Progress
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Reading document structure, understanding content, and matching with your Smart Profile...
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-blue-500/20 text-[11px]">
              <div className={`p-1.5 rounded flex items-center gap-2 ${analysisStep >= 1 ? 'bg-blue-500/20 text-blue-200' : 'bg-slate-800 text-slate-500'}`}>
                <Icons.CheckCircle size={13} className={analysisStep >= 1 ? 'text-blue-400' : 'text-slate-600'} />
                <span>1. Reading Document</span>
              </div>
              <div className={`p-1.5 rounded flex items-center gap-2 ${analysisStep >= 2 ? 'bg-blue-500/20 text-blue-200' : 'bg-slate-800 text-slate-500'}`}>
                <Icons.Sparkles size={13} className={analysisStep >= 2 ? 'text-blue-400' : 'text-slate-600'} />
                <span>2. AI Vision Understanding</span>
              </div>
              <div className={`p-1.5 rounded flex items-center gap-2 ${analysisStep >= 3 ? 'bg-blue-500/20 text-blue-200' : 'bg-slate-800 text-slate-500'}`}>
                <Icons.FileCheck size={13} className={analysisStep >= 3 ? 'text-blue-400' : 'text-slate-600'} />
                <span>3. Matching Smart Profile</span>
              </div>
            </div>
          </div>
        )}

        {/* Error Notice */}
        {analysisError && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-3">
            <Icons.AlertCircle size={18} className="flex-shrink-0 text-rose-400 mt-0.5" />
            <div className="flex-1">
              <strong className="block font-semibold mb-0.5 text-rose-200">Gemini Service Notice:</strong>
              <p className="leading-relaxed text-[11.5px]">{analysisError}</p>
              {modelsAttempted.length > 0 && (
                <p className="text-[10.5px] text-slate-400 mt-1">
                  Models attempted: <span className="font-mono text-slate-300">{modelsAttempted.join(', ')}</span>
                </p>
              )}
            </div>
          </div>
        )}

        {/* Mobile View Toggle Switcher (when small screen) */}
        <div className="flex sm:hidden items-center border border-[#303B50] rounded-lg p-0.5 bg-[#1A2232]">
          <button
            type="button"
            onClick={() => setMobileTab('results')}
            className={`flex-1 py-1.5 text-xs font-medium rounded text-center transition-all ${
              mobileTab === 'results' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400'
            }`}
          >
            Detected Updates {actionableCandidates.length > 0 && `(${actionableCandidates.length})`}
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('preview')}
            className={`flex-1 py-1.5 text-xs font-medium rounded text-center transition-all ${
              mobileTab === 'preview' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400'
            }`}
          >
            Document Preview
          </button>
        </div>

        {/* Main Content Layout: PDF Preview & Streamlined Review Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Visual Document Preview (Collapsible on Desktop) */}
          <div className={`space-y-2.5 transition-all ${
            showPreview ? 'lg:col-span-4' : 'hidden'
          } ${mobileTab === 'preview' ? 'block' : 'hidden sm:block'}`}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Icons.Eye size={13} />
                <span>Document Preview</span>
              </span>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="hidden lg:inline-flex text-[11px] text-slate-400 hover:text-slate-200 items-center gap-1"
                title="Collapse preview to give more room for reviewing updates"
              >
                <span>Hide</span>
                <Icons.ChevronLeft size={13} />
              </button>
            </div>

            {/* Document Render Container */}
            <div className="rounded-2xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-input)] min-h-[340px] flex items-center justify-center p-1.5 relative">
              {previewBlobUrl ? (
                activeDoc.fileType.toLowerCase() === 'pdf' ? (
                  <iframe
                    src={previewBlobUrl}
                    title={activeDoc.name}
                    className="w-full h-[400px] rounded border-0 bg-slate-900"
                  />
                ) : (
                  <img
                    src={previewBlobUrl}
                    alt={activeDoc.name}
                    className="max-h-[400px] w-auto object-contain rounded"
                  />
                )
              ) : (
                <div className="text-center p-5 space-y-2.5 max-w-xs">
                  <div className="w-10 h-10 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                    <Icons.FileText size={20} />
                  </div>
                  <div>
                    <h5 className="text-xs font-semibold text-white">No Physical Binary Attached</h5>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      Attach a real PDF, JPG, or PNG document to view side-by-side preview.
                    </p>
                  </div>
                  <label className="btn-primary-sm cursor-pointer inline-flex items-center gap-1.5 text-xs py-1.5 px-3">
                    <Icons.Upload size={13} />
                    <span>Attach Real File</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={handleAttachPhysicalFile}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Education Link Indicator */}
            {activeDoc.educationInstitution && (
              <div className="p-2 rounded-lg border border-blue-500/30 bg-blue-500/10 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 truncate">
                  <Icons.GraduationCap size={14} className="text-blue-400 flex-shrink-0" />
                  <span className="text-blue-300 text-[11px] truncate">
                    Linked to: <strong>{activeDoc.educationInstitution}</strong>
                  </span>
                </div>
                <span className="badge-pill-success text-[9.5px]">Synced</span>
              </div>
            )}
          </div>

          {/* Right Column: Clean, Modern Results & Smart Profile Update Review */}
          <div className={`space-y-3.5 transition-all ${
            showPreview ? 'lg:col-span-8' : 'lg:col-span-12'
          } ${mobileTab === 'results' ? 'block' : 'hidden sm:block'}`}>
            
            {/* Show Preview Button if collapsed on desktop */}
            {!showPreview && (
              <div className="hidden lg:flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 text-slate-300 hover:text-white"
                >
                  <Icons.Eye size={13} />
                  <span>Show Document Preview</span>
                </button>
              </div>
            )}

            {/* Un-analyzed Empty State */}
            {!analysisResult && !isAnalyzing && (
              <div className="p-8 rounded-2xl border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--color-primary-soft)] text-[#7DB4FF] flex items-center justify-center mx-auto">
                  <Icons.Sparkles size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white">
                    {analysisError ? 'Analysis Incomplete' : 'Ready for Document Understanding'}
                  </h4>
                  <p className="text-xs text-slate-400 max-w-md mx-auto mt-1 leading-relaxed">
                    {analysisError
                      ? 'Analysis encountered an issue. Review the notice above and click Retry Analysis.'
                      : 'Click the Analyze Document button above. Gemini will detect verified qualifications, credentials, dates, and match them with your Smart Profile.'}
                  </p>
                </div>
              </div>
            )}

            {/* ANALYZED RESULTS VIEW */}
            {analysisResult && (
              <div className="space-y-3.5 max-h-[540px] overflow-y-auto pr-1">
                
                {/* Success Banner if Updates Applied */}
                {profileUpdatedSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-emerald-300">
                      <Icons.CheckCircle size={16} className="text-emerald-400 flex-shrink-0" />
                      <span>
                        Successfully applied <strong>{profileUpdatedSuccess.appliedCount} updates</strong> to My Profile!
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setActiveTab('profile');
                      }}
                      className="btn-primary-sm text-[11px] py-1 px-2.5 flex items-center gap-1"
                    >
                      <span>View My Profile</span>
                      <Icons.ChevronRight size={13} />
                    </button>
                  </div>
                )}

                {/* Section Header & Summary Bar */}
                <div className="p-3 rounded-xl bg-[#1A2232] border border-[#303B50] space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <Icons.Sparkles size={14} className="text-amber-400" />
                        <span>Smart Profile Updates</span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {actionableCandidates.length > 0
                          ? 'Review detected new information, choose what to add, and approve updates.'
                          : 'Comparison complete. Review detected information below.'}
                      </p>
                    </div>

                    {/* Select All / Deselect All Button */}
                    {actionableCandidates.length > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleSelectAll}
                        className="text-[11px] font-medium text-blue-400 hover:text-blue-300 py-1 px-2.5 rounded bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition-all"
                      >
                        {isAllSelected ? 'Deselect All' : 'Select All Updates'}
                      </button>
                    )}
                  </div>

                  {/* Priority Summary Breakdown Badges */}
                  {actionableCandidates.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap pt-1.5 border-t border-[#303B50]/60 text-[11px]">
                      <span className="text-slate-400 font-medium">Detected:</span>
                      {newCandidates.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-medium">
                          {newCandidates.length} New to Profile
                        </span>
                      )}
                      {updateCandidates.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20 font-medium">
                          {updateCandidates.length} Updates
                        </span>
                      )}
                      {conflictCandidates.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 font-medium flex items-center gap-1">
                          <Icons.AlertCircle size={11} />
                          <span>{conflictCandidates.length} Conflict Requiring Decision</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Case: No New or Updated Information Detected */}
                {actionableCandidates.length === 0 && (
                  <div className="p-6 rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-center space-y-2.5">
                    <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                      <Icons.CheckCircle size={20} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">No Profile Updates Required</h4>
                      <p className="text-xs text-slate-300 max-w-md mx-auto mt-1 leading-relaxed">
                        All detected information in this document already matches your Smart Profile. Everything is up to date!
                      </p>
                    </div>

                    {/* Optional check of matched items */}
                    {identicalCandidates.length > 0 && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setShowMatchedFields(!showMatchedFields)}
                          className="text-xs text-emerald-400 hover:text-emerald-300 font-medium inline-flex items-center gap-1 underline underline-offset-4"
                        >
                          <span>{showMatchedFields ? 'Hide' : 'View'} {identicalCandidates.length} already matched fields</span>
                          <Icons.ChevronDown size={13} className={`transform transition-transform ${showMatchedFields ? 'rotate-180' : ''}`} />
                        </button>

                        {showMatchedFields && (
                          <div className="mt-3 max-w-md mx-auto space-y-1.5 text-left">
                            {identicalCandidates.map(c => (
                              <div key={c.id} className="p-2 rounded-lg bg-[#0B1020] border border-emerald-500/20 flex items-center justify-between text-xs gap-2">
                                <span className="text-slate-400">{c.fieldLabel}</span>
                                <span className="text-slate-200 font-medium flex items-center gap-1.5 truncate ml-2">
                                  <span className="truncate">
                                    {c.isSensitive && !revealedFields[c.id]
                                      ? maskSensitiveValue(c.extractedValue, c.fieldKey)
                                      : c.extractedValue}
                                  </span>
                                  {c.isSensitive && (
                                    <button
                                      type="button"
                                      onClick={() => setRevealedFields(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                                      className="text-[10px] text-blue-400 hover:text-blue-300 flex-shrink-0"
                                    >
                                      {revealedFields[c.id] ? 'Hide' : 'Reveal'}
                                    </button>
                                  )}
                                  <Icons.Check size={12} className="text-emerald-400 flex-shrink-0" />
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ORGANIZED CATEGORIES OF DETECTED CANDIDATES */}
                {Object.keys(CATEGORY_META).map(catKey => {
                  const catItems = groupedByCategory[catKey] || [];
                  const isOther = catKey === 'other';
                  const extraUnmapped = isOther ? unmappedFields : [];

                  if (catItems.length === 0 && extraUnmapped.length === 0) {
                    return null;
                  }

                  const meta = CATEGORY_META[catKey];
                  const CatIcon = meta.icon;

                  return (
                    <div key={catKey} className="space-y-2">
                      {/* Category Section Header */}
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          <CatIcon size={14} className="text-blue-400" />
                          <span>{meta.title}</span>
                        </div>
                        <span className="text-[10.5px] text-slate-400">
                          {catItems.length} {catItems.length === 1 ? 'update' : 'updates'}
                        </span>
                      </div>

                      {/* Category Cards */}
                      <div className="space-y-2">
                        {catItems.map(c => {
                          const isEditingThis = editingCandidateId === c.id;

                          // Compound Card: Education or Employment record
                          if (c.isCompound && c.compoundData) {
                            const edu = c.compoundData;

                            return (
                              <div
                                key={c.id}
                                className={`p-3.5 rounded-2xl border transition-all ${
                                  c.hasConflict 
                                    ? 'bg-amber-500/10 border-amber-500/35' 
                                    : (c.isApproved ? 'bg-[var(--bg-card)] border-blue-500/30' : 'bg-[var(--bg-input)] border-[var(--border-color)] opacity-80')
                                }`}
                              >
                                {/* Top Bar: Selection Checkbox, Title & Badges */}
                                <div className="flex items-start justify-between gap-2 mb-2 pb-1.5 border-b border-[#303B50]/60">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <input
                                      type="checkbox"
                                      id={`check-${c.id}`}
                                      checked={c.isApproved}
                                      onChange={() => handleToggleCandidateApproval(c.id)}
                                      className="rounded border-[#303B50] bg-[#0B1020] text-blue-600 focus:ring-0 cursor-pointer w-4 h-4"
                                    />
                                    <label htmlFor={`check-${c.id}`} className="text-xs font-semibold text-white truncate cursor-pointer">
                                      {edu.degree || c.fieldLabel}
                                    </label>
                                  </div>

                                  <div className="flex items-center gap-1.5 flex-shrink-0">
                                    {/* Action Status Pill */}
                                    {c.hasConflict ? (
                                      <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded font-semibold flex items-center gap-1">
                                        <Icons.AlertCircle size={10} />
                                        <span>Conflict</span>
                                      </span>
                                    ) : !c.existingValue ? (
                                      <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-semibold">
                                        New Record
                                      </span>
                                    ) : (
                                      <span className="text-[10px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-1.5 py-0.5 rounded font-semibold">
                                        Update
                                      </span>
                                    )}

                                    {/* Inline Edit Toggle Button */}
                                    <button
                                      type="button"
                                      onClick={() => setEditingCandidateId(isEditingThis ? null : c.id)}
                                      className="text-slate-400 hover:text-white p-1 rounded hover:bg-[#202B40]"
                                      title={isEditingThis ? 'Done Editing' : 'Edit Fields'}
                                    >
                                      {isEditingThis ? (
                                        <span className="text-[10.5px] text-blue-400 font-semibold">Done</span>
                                      ) : (
                                        <Icons.Edit3 size={13} />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {/* Body: Structured Fields List or Inline Inputs */}
                                {isEditingThis ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Degree / Credential</label>
                                      <input
                                        type="text"
                                        value={edu.degree || ''}
                                        onChange={(e) => handleCandidateCompoundChange(c.id, 'degree', e.target.value)}
                                        className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Major / Specialization</label>
                                      <input
                                        type="text"
                                        value={edu.major || ''}
                                        onChange={(e) => handleCandidateCompoundChange(c.id, 'major', e.target.value)}
                                        className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Institution / University</label>
                                      <input
                                        type="text"
                                        value={edu.institution || ''}
                                        onChange={(e) => handleCandidateCompoundChange(c.id, 'institution', e.target.value)}
                                        className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Graduation Year / Date</label>
                                      <input
                                        type="text"
                                        value={edu.graduationYear || ''}
                                        onChange={(e) => handleCandidateCompoundChange(c.id, 'graduationYear', e.target.value)}
                                        className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">GPA / Grade</label>
                                      <input
                                        type="text"
                                        value={edu.gpa || ''}
                                        onChange={(e) => handleCandidateCompoundChange(c.id, 'gpa', e.target.value)}
                                        className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                                    {edu.degree && (
                                      <div>
                                        <span className="text-[10px] text-slate-400 block">Degree</span>
                                        <span className="font-semibold text-white">{edu.degree}</span>
                                      </div>
                                    )}
                                    {edu.major && (
                                      <div>
                                        <span className="text-[10px] text-slate-400 block">Major</span>
                                        <span className="font-medium text-slate-200">{edu.major}</span>
                                      </div>
                                    )}
                                    {edu.institution && (
                                      <div>
                                        <span className="text-[10px] text-slate-400 block">Institution</span>
                                        <span className="font-medium text-slate-200">{edu.institution}</span>
                                      </div>
                                    )}
                                    {edu.graduationYear && (
                                      <div>
                                        <span className="text-[10px] text-slate-400 block">Graduation Year</span>
                                        <span className="font-medium text-slate-200">{edu.graduationYear}</span>
                                      </div>
                                    )}
                                    {edu.gpa && (
                                      <div>
                                        <span className="text-[10px] text-slate-400 block">GPA / Grade</span>
                                        <span className="font-mono text-emerald-400">{edu.gpa}</span>
                                      </div>
                                    )}
                                    {edu.honors && (
                                      <div>
                                        <span className="text-[10px] text-slate-400 block">Honors</span>
                                        <span className="font-medium text-amber-300">{edu.honors}</span>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Simple Conflict Resolution Row (if conflict exists) */}
                                {c.hasConflict && (
                                  <div className="mt-2.5 pt-2 border-t border-[#303B50]/60 space-y-1.5">
                                    <span className="text-[10.5px] text-amber-300 font-medium block">
                                      Existing profile value differs. Choose which to keep:
                                    </span>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                      <button
                                        type="button"
                                        onClick={() => handleCandidateChoice(c.id, 'keep_existing')}
                                        className={`p-2 rounded-lg border text-left transition-all ${
                                          c.userChoice === 'keep_existing'
                                            ? 'bg-blue-600/20 border-blue-500 text-white'
                                            : 'bg-[#0B1020] border-[#303B50] text-slate-400 hover:text-slate-200'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between mb-0.5">
                                          <span className="text-[9.5px] uppercase font-bold text-slate-400">Current Profile</span>
                                          {c.userChoice === 'keep_existing' && <span className="text-[10px] text-blue-400 font-bold">✓ Selected</span>}
                                        </div>
                                        <span className="font-medium text-slate-200 block truncate">{c.existingValue}</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleCandidateChoice(c.id, 'use_extracted')}
                                        className={`p-2 rounded-lg border text-left transition-all ${
                                          c.userChoice === 'use_extracted'
                                            ? 'bg-emerald-600/20 border-emerald-500 text-white'
                                            : 'bg-[#0B1020] border-[#303B50] text-slate-400 hover:text-slate-200'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between mb-0.5">
                                          <span className="text-[9.5px] uppercase font-bold text-emerald-400">Document Value</span>
                                          {c.userChoice === 'use_extracted' && <span className="text-[10px] text-emerald-400 font-bold">✓ Selected</span>}
                                        </div>
                                        <span className="font-medium text-emerald-300 block truncate">{c.userEditedValue}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          }

                          // Individual Compact Field Card
                          return (
                            <div
                              key={c.id}
                              className={`p-2.5 rounded-xl border transition-all ${
                                c.hasConflict 
                                  ? 'bg-[#1D212F] border-amber-500/40' 
                                  : (c.isApproved ? 'bg-[#1A2232] border-blue-500/30' : 'bg-[#141B27] border-[#303B50] opacity-80')
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <input
                                    type="checkbox"
                                    id={`check-${c.id}`}
                                    checked={c.isApproved}
                                    onChange={() => handleToggleCandidateApproval(c.id)}
                                    className="rounded border-[#303B50] bg-[#0B1020] text-blue-600 focus:ring-0 cursor-pointer w-4 h-4 flex-shrink-0"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[10.5px] text-slate-400 font-medium flex items-center gap-1.5 flex-wrap">
                                      <span>{c.fieldLabel}</span>
                                      {c.isSensitive && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9.5px] bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                          <Icons.Lock size={9} />
                                          <span>Sensitive • Encrypted</span>
                                        </span>
                                      )}
                                    </div>
                                    {isEditingThis ? (
                                      <input
                                        type="text"
                                        value={c.userEditedValue}
                                        onChange={(e) => handleCandidateValueChange(c.id, e.target.value)}
                                        className="mt-1 w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                                        placeholder="Enter value..."
                                      />
                                    ) : (
                                      <div className="flex items-center gap-2 mt-0.5">
                                        <span className="text-xs font-semibold text-white truncate">
                                          {c.isSensitive && !revealedFields[c.id]
                                            ? maskSensitiveValue(c.userEditedValue || c.extractedValue, c.fieldKey)
                                            : (c.userEditedValue || c.extractedValue)}
                                        </span>
                                        {c.isSensitive && (
                                          <button
                                            type="button"
                                            onClick={() => setRevealedFields(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                                            className="text-[10.5px] text-blue-400 hover:text-blue-300 inline-flex items-center gap-0.5 flex-shrink-0"
                                            title={revealedFields[c.id] ? 'Hide sensitive value' : 'Reveal sensitive value'}
                                          >
                                            <Icons.Eye size={11} />
                                            <span>{revealedFields[c.id] ? 'Hide' : 'Reveal'}</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                  {/* Action Badge */}
                                  {c.hasConflict ? (
                                    <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded font-semibold flex items-center gap-1">
                                      <Icons.AlertCircle size={10} />
                                      <span>Conflict</span>
                                    </span>
                                  ) : !c.existingValue ? (
                                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-semibold">
                                      New
                                    </span>
                                  ) : (
                                    <span className="text-[10px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-1.5 py-0.5 rounded font-semibold">
                                      Update
                                    </span>
                                  )}

                                  {/* Edit Toggle */}
                                  <button
                                    type="button"
                                    onClick={() => setEditingCandidateId(isEditingThis ? null : c.id)}
                                    className="text-slate-400 hover:text-white p-1 rounded hover:bg-[#202B40]"
                                    title={isEditingThis ? 'Done' : 'Edit value'}
                                  >
                                    {isEditingThis ? (
                                      <span className="text-[10.5px] text-blue-400 font-semibold">Done</span>
                                    ) : (
                                      <Icons.Edit3 size={12} />
                                    )}
                                  </button>
                                </div>
                              </div>

                              {/* Simple Conflict Comparison Row */}
                              {c.hasConflict && (
                                <div className="mt-2 pt-2 border-t border-[#303B50]/60 space-y-1.5">
                                  <span className="text-[10px] text-amber-300 font-medium block">
                                    Existing profile value differs. Choose which to keep:
                                  </span>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                    <button
                                      type="button"
                                      onClick={() => handleCandidateChoice(c.id, 'keep_existing')}
                                      className={`p-1.5 rounded-lg border text-left transition-all ${
                                        c.userChoice === 'keep_existing'
                                          ? 'bg-blue-600/20 border-blue-500 text-white'
                                          : 'bg-[#0B1020] border-[#303B50] text-slate-400 hover:text-slate-200'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between mb-0.5">
                                        <span className="text-[9.5px] uppercase font-bold text-slate-400">Current Profile</span>
                                        {c.userChoice === 'keep_existing' && <span className="text-[10px] text-blue-400 font-bold">✓ Selected</span>}
                                      </div>
                                      <span className="font-medium text-slate-200 block truncate">
                                        {c.isSensitive && !revealedFields[c.id]
                                          ? maskSensitiveValue(c.existingValue, c.fieldKey)
                                          : c.existingValue}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleCandidateChoice(c.id, 'use_extracted')}
                                      className={`p-1.5 rounded-lg border text-left transition-all ${
                                        c.userChoice === 'use_extracted'
                                          ? 'bg-emerald-600/20 border-emerald-500 text-white'
                                          : 'bg-[#0B1020] border-[#303B50] text-slate-400 hover:text-slate-200'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between mb-0.5">
                                        <span className="text-[9.5px] uppercase font-bold text-emerald-400">Document Value</span>
                                        {c.userChoice === 'use_extracted' && <span className="text-[10px] text-emerald-400 font-bold">✓ Selected</span>}
                                      </div>
                                      <span className="font-medium text-emerald-300 block truncate">
                                        {c.isSensitive && !revealedFields[c.id]
                                          ? maskSensitiveValue(c.userEditedValue, c.fieldKey)
                                          : c.userEditedValue}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Extra Unmapped Fields in Other Category */}
                        {isOther && extraUnmapped.map((f, i) => (
                          <div key={i} className="p-2 rounded-lg bg-[#0B1020] border border-[#303B50] flex items-center justify-between text-xs">
                            <span className="text-slate-400 font-medium">{f.label || f.key}:</span>
                            <span className="text-slate-200 font-mono font-medium truncate ml-2">{f.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {/* Matching Verified Fields when actionable updates also exist */}
                {actionableCandidates.length > 0 && identicalCandidates.length > 0 && (
                  <div className="border border-emerald-500/20 rounded-xl bg-emerald-500/5 px-3.5 py-2.5 mt-3">
                    <button
                      type="button"
                      onClick={() => setShowMatchedFields(!showMatchedFields)}
                      className="w-full flex items-center justify-between text-xs text-emerald-300 font-medium"
                    >
                      <span className="flex items-center gap-1.5">
                        <Icons.CheckCircle size={13} className="text-emerald-400" />
                        <span>{identicalCandidates.length} extracted fields already match your profile</span>
                      </span>
                      <span className="text-[11px] underline">
                        {showMatchedFields ? 'Hide' : 'View'}
                      </span>
                    </button>

                    {showMatchedFields && (
                      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {identicalCandidates.map(c => (
                          <div key={c.id} className="p-2 rounded-lg bg-[#0B1020] border border-[#303B50] flex items-center justify-between text-xs gap-2">
                            <span className="text-slate-400 truncate">{c.fieldLabel}</span>
                            <span className="text-slate-200 font-medium flex items-center gap-1.5 truncate">
                              <span className="truncate">
                                {c.isSensitive && !revealedFields[c.id]
                                  ? maskSensitiveValue(c.extractedValue, c.fieldKey)
                                  : c.extractedValue}
                              </span>
                              {c.isSensitive && (
                                <button
                                  type="button"
                                  onClick={() => setRevealedFields(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                                  className="text-[10px] text-blue-400 hover:text-blue-300 flex-shrink-0"
                                >
                                  {revealedFields[c.id] ? 'Hide' : 'Reveal'}
                                </button>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* OPTIONAL EXPANDABLE DOCUMENT DETAILS & TECHNICAL ACCORDION */}
                <div className="border border-[#303B50] rounded-xl overflow-hidden bg-[#161D2B] mt-4">
                  <button
                    type="button"
                    onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Icons.FileText size={13} className="text-slate-400" />
                      <span className="font-medium">Document Details & Technical Information</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] text-slate-500">
                        {showTechnicalDetails ? 'Hide' : 'Show Details'}
                      </span>
                      <Icons.ChevronDown size={13} className={`transform transition-transform ${showTechnicalDetails ? 'rotate-180' : ''}`} />
                    </div>
                  </button>

                  {showTechnicalDetails && (
                    <div className="p-3.5 border-t border-[#303B50] space-y-3 bg-[#0E1524] text-xs">
                      {/* AI Executive Summary */}
                      {analysisResult.summary && (
                        <div>
                          <span className="text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                            AI Document Summary
                          </span>
                          <p className="text-xs text-slate-300 leading-relaxed bg-[#141C2B] p-2.5 rounded-lg border border-[#303B50]">
                            {analysisResult.summary}
                          </p>
                        </div>
                      )}

                      {/* Document Overview Metadata */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[10.5px] font-semibold text-slate-400 uppercase tracking-wider">
                            Document Metadata
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (isRawEditing) {
                                handleSaveRawCorrections();
                              } else {
                                setEditableOverview({
                                  documentType: analysisResult.documentType || '',
                                  issuingAuthority: analysisResult.issuingAuthority || '',
                                  recipientName: analysisResult.recipientName || '',
                                  issueDate: analysisResult.issueDate || '',
                                  expirationDate: analysisResult.expirationDate || '',
                                  documentNumber: analysisResult.documentNumber || ''
                                });
                                setIsRawEditing(true);
                              }
                            }}
                            className="text-[10.5px] text-blue-400 hover:text-blue-300 font-medium"
                          >
                            {isRawEditing ? 'Save to Vault' : 'Edit Metadata'}
                          </button>
                        </div>

                        {isRawEditing ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">Document Type</label>
                              <input
                                type="text"
                                value={editableOverview.documentType}
                                onChange={(e) => setEditableOverview(prev => ({ ...prev, documentType: e.target.value }))}
                                className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">Issuing Authority</label>
                              <input
                                type="text"
                                value={editableOverview.issuingAuthority}
                                onChange={(e) => setEditableOverview(prev => ({ ...prev, issuingAuthority: e.target.value }))}
                                className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">Recipient / Holder</label>
                              <input
                                type="text"
                                value={editableOverview.recipientName}
                                onChange={(e) => setEditableOverview(prev => ({ ...prev, recipientName: e.target.value }))}
                                className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-0.5">Document / Ref #</label>
                              <input
                                type="text"
                                value={editableOverview.documentNumber}
                                onChange={(e) => setEditableOverview(prev => ({ ...prev, documentNumber: e.target.value }))}
                                className="w-full bg-[#0B1020] border border-[#303B50] rounded px-2 py-1 text-xs text-white"
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs bg-[#141C2B] p-2.5 rounded-lg border border-[#303B50]">
                            <div>
                              <span className="text-[10px] text-slate-500 block">Document Type</span>
                              <span className="text-slate-200 font-medium">{analysisResult.documentType || 'Official Record'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">Issuing Authority</span>
                              <span className="text-slate-200 font-medium">{analysisResult.issuingAuthority || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">Recipient</span>
                              <span className="text-slate-200 font-medium">{analysisResult.recipientName || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">Document #</span>
                              <span className="text-slate-200 font-mono">{analysisResult.documentNumber || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">Issue Date</span>
                              <span className="text-slate-200 font-medium">{analysisResult.issueDate || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block">Overall Confidence</span>
                              <span className="text-emerald-400 font-medium">
                                {confidenceScore !== null ? `${confidenceScore}%` : '—'}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Performance & Model Metrics */}
                      {timingMetrics && (
                        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-[#303B50]">
                          <span>
                            Processing: <strong className="text-slate-300">{(timingMetrics.totalDurationMs / 1000).toFixed(2)}s</strong>
                            {timingMetrics.geminiDurationMs > 0 && ` (Gemini: ${(timingMetrics.geminiDurationMs / 1000).toFixed(2)}s)`}
                          </span>
                          <span className="font-mono text-[10.5px]">
                            Model: <span className="text-slate-300">{timingMetrics.modelUsed}</span>
                            {timingMetrics.fallbackUsed && <span className="text-amber-400 ml-1">(Fallback)</span>}
                          </span>
                        </div>
                      )}

                      {/* Missing or Unclear Info */}
                      {Array.isArray(analysisResult.unclearOrMissingInformation) && analysisResult.unclearOrMissingInformation.length > 0 && (
                        <div className="pt-2 border-t border-[#303B50] space-y-1">
                          <span className="text-[10.5px] font-semibold text-amber-400 uppercase tracking-wider block">
                            Document Legibility Notes
                          </span>
                          {analysisResult.unclearOrMissingInformation.map((item, i) => (
                            <div key={i} className="text-[11px] text-amber-300 flex items-start gap-1.5">
                              <Icons.AlertCircle size={12} className="mt-0.5 flex-shrink-0" />
                              <span><strong>{item.field}:</strong> {item.reason}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* STICKY BOTTOM APPROVAL BAR */}
                {actionableCandidates.length > 0 && (
                  <div className="sticky bottom-0 p-3 rounded-xl bg-[#202B40] border border-[#303B50] flex items-center justify-between flex-wrap gap-2.5 shadow-xl">
                    <div className="flex items-center gap-2 text-xs">
                      <Icons.Sparkles size={15} className="text-amber-400 flex-shrink-0" />
                      <span className="text-slate-300">
                        <strong className="text-white font-semibold">{approvedActionableCount}</strong> of{' '}
                        <strong className="text-slate-400">{actionableCandidates.length}</strong> updates selected
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="btn-secondary text-xs py-1.5 px-3"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={handleApplyProfileUpdates}
                        disabled={approvedActionableCount === 0}
                        className="btn-primary text-xs py-1.5 px-3.5 flex items-center gap-1.5 shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Icons.CheckCircle size={14} />
                        <span>Approve & Update Smart Profile</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer (when un-analyzed or closed) */}
        {!analysisResult && (
          <div className="flex items-center justify-between pt-2 border-t border-[#303B50] text-xs">
            <div className="text-slate-400 text-[11px]">
              Checkmate AI Document Understanding • Powered by Gemini AI
            </div>
            <button onClick={onClose} className="btn-secondary text-xs py-1.5 px-3">
              Close
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
