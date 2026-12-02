import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Icons from '../components/Icons';
import Modal from '../components/Modal';
import { checkDuplicateDocument } from '../services/documentStorage';

export default function DocumentsView() {
  const { documents, activeProfileId, activeProfileMeta, isDemoMode, addDocument, deleteDocument, downloadDocument, showToast, openDocumentAnalysis } = useApp();

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedFileType, setSelectedFileType] = useState('All');
  const [docSearchQuery, setDocSearchQuery] = useState('');

  // Upload progress state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);

  // Duplicate Document Modal state (FEATURE 2)
  const [duplicateModal, setDuplicateModal] = useState({ isOpen: false, existingDoc: null, candidateName: '' });

  const categories = [
    'All',
    'Identity & Citizenship',
    'Employment & Career',
    'Education & Academics',
    'Financial & Income',
    'Housing & Reference'
  ];

  const fileTypes = ['All', 'pdf', 'jpg', 'png'];

  // Filtered documents
  const filteredDocuments = documents.filter(doc => {
    const matchesCat = selectedCategory === 'All' || doc.category === selectedCategory;
    const matchesType = selectedFileType === 'All' || doc.fileType.toLowerCase() === selectedFileType.toLowerCase();
    const matchesSearch = doc.name.toLowerCase().includes(docSearchQuery.toLowerCase()) ||
                          doc.category.toLowerCase().includes(docSearchQuery.toLowerCase()) ||
                          (doc.educationInstitution && doc.educationInstitution.toLowerCase().includes(docSearchQuery.toLowerCase()));
    return matchesCat && matchesType && matchesSearch;
  });

  const handleUploadAndOpenAnalysis = async (fileData, rawFile = null) => {
    setIsUploading(true);
    setUploadProgress(20);

    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 90) {
          clearInterval(interval);
          setTimeout(async () => {
            setIsUploading(false);
            setUploadProgress(0);
            const createdDoc = await addDocument(fileData, rawFile);
            if (createdDoc && !createdDoc.isDuplicate) {
              openDocumentAnalysis(createdDoc);
            }
          }, 400);
          return 100;
        }
        return prev + 25;
      });
    }, 150);
  };

  const handleProcessCandidateFile = async (file) => {
    if (!file) return;

    const extension = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'jpg', 'jpeg', 'png'].includes(extension)) {
      showToast('Only PDF, JPG, and PNG files are supported', 'warning');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast('File exceeds 15MB limit. Please upload a smaller document.', 'error');
      return;
    }

    // Binary SHA-256 Duplicate Check (Profile-Specific)
    const dupCheck = await checkDuplicateDocument(file, documents, activeProfileId);
    if (dupCheck.isDuplicate && dupCheck.existingDoc) {
      showToast('This document already exists in your Document Vault.', 'warning');
      setDuplicateModal({
        isOpen: true,
        existingDoc: dupCheck.existingDoc,
        candidateName: file.name
      });
      return;
    }

    const docSize = file.size > 1024 * 1024 
      ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.round(file.size / 1024)} KB`;

    handleUploadAndOpenAnalysis({
      name: file.name,
      category: 'Education & Academics',
      fileType: extension === 'jpeg' ? 'jpg' : extension,
      fileSize: docSize,
      summary: `Document uploaded. Ready for Gemini AI intelligent extraction.`
    }, file);
  };

  const handleFileInputChange = (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    handleProcessCandidateFile(file);
    e.target.value = '';
  };

  // Drag and drop handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleProcessCandidateFile(e.dataTransfer.files[0]);
    }
  };

  const handleDelete = (doc) => {
    const isLinked = !!doc.educationId;
    const confirmMsg = isLinked
      ? `Are you sure you want to delete "${doc.name}"? It is linked to ${doc.educationInstitution || 'your profile'} and will be unlinked automatically.`
      : `Are you sure you want to delete "${doc.name}" from the Document Vault?`;

    if (window.confirm(confirmMsg)) {
      deleteDocument(doc.id);
    }
  };

  const triggerSampleUpload = (type) => {
    const samples = {
      pdf: {
        name: `Tax_Return_Form_1040_FY2025.pdf`,
        category: 'Financial & Income',
        fileType: 'pdf',
        fileSize: '840 KB',
        summary: 'Adjusted gross income, tax filing status, dependent count parsed.'
      },
      jpg: {
        name: `Medical_Immunization_Record.jpg`,
        category: 'Identity & Citizenship',
        fileType: 'jpg',
        fileSize: '620 KB',
        summary: 'Vaccination dates, physician signature, medical compliance status.'
      },
      png: {
        name: `Utility_Bill_Proof_Of_Residency.png`,
        category: 'Housing & Reference',
        fileType: 'png',
        fileSize: '1.5 MB',
        summary: 'Service address, billing cycle, account holder name extracted.'
      }
    };
    handleUploadAndOpenAnalysis(samples[type]);
  };

  return (
    <div className="view-content-wrapper">
      {/* Upload Zone Card */}
      <div 
        className={`document-upload-zone ${dragActive ? 'drag-active' : ''}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        <div className="upload-zone-content">
          <div className="upload-zone-icon-box">
            <Icons.Upload size={28} className="text-indigo-400" />
          </div>

          <h3 className="upload-zone-heading">Upload verifiable documents</h3>
          <p className="upload-zone-sub">
            Drag and drop your official files here, or <label htmlFor="doc-file-input" className="upload-browse-link">browse from your computer</label>
          </p>

          <input
            id="doc-file-input"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={handleFileInputChange}
            className="hidden"
          />

          {/* Supported formats pills */}
          <div className="upload-supported-formats">
            <span className="format-badge"><Icons.FileText size={13} className="inline mr-1" /> PDF Documents</span>
            <span className="format-badge"><Icons.Image size={13} className="inline mr-1" /> JPG Images</span>
            <span className="format-badge"><Icons.Image size={13} className="inline mr-1" /> PNG Scans</span>
            <span className="format-badge-note">Max 15 MB per file</span>
          </div>

          {/* Quick sample upload buttons */}
          <div className="sample-upload-bar">
            <span className="text-xs text-slate-400 font-medium">Test Instant Sample Upload:</span>
            <button onClick={() => triggerSampleUpload('pdf')} className="sample-upload-btn">
              + Sample PDF
            </button>
            <button onClick={() => triggerSampleUpload('jpg')} className="sample-upload-btn">
              + Sample JPG
            </button>
            <button onClick={() => triggerSampleUpload('png')} className="sample-upload-btn">
              + Sample PNG
            </button>
          </div>

          {/* Uploading progress bar */}
          {isUploading && (
            <div className="upload-progress-card">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200 mb-1">
                <span>Saving to IndexedDB & preparing Gemini AI document understanding...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-[#101522] h-2 rounded-full overflow-hidden border border-[#303B50]">
                <div 
                  className="bg-[#3478F6] h-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                ></div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="doc-filter-bar">
        <div className="doc-search-box">
          <Icons.Search size={16} className="text-slate-400" />
          <input
            type="text"
            placeholder="Search document names or categories..."
            value={docSearchQuery}
            onChange={(e) => setDocSearchQuery(e.target.value)}
            className="doc-search-input"
          />
          {docSearchQuery && (
            <button onClick={() => setDocSearchQuery('')} className="text-slate-400 hover:text-slate-200">
              <Icons.X size={14} />
            </button>
          )}
        </div>

        <div className="doc-filter-controls">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 uppercase">Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="doc-select-filter"
            >
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 uppercase">Format:</span>
            <select
              value={selectedFileType}
              onChange={(e) => setSelectedFileType(e.target.value)}
              className="doc-select-filter"
            >
              {fileTypes.map(ft => (
                <option key={ft} value={ft}>{ft.toUpperCase()}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Document Listing */}
      <div className="dashboard-card">
        <div className="card-header-row flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="card-heading">Document Vault Index ({filteredDocuments.length})</h3>
              <span className="badge-pill-soft text-[11px]">
                {activeProfileMeta?.profileName || 'Active Profile'}
              </span>
              {isDemoMode && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  DEMO VAULT
                </span>
              )}
            </div>
            <p className="card-subheading">Isolated per-profile storage indexed for Gemini AI document understanding and form auto-completion</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (filteredDocuments.length > 0) {
                  openDocumentAnalysis(filteredDocuments[0]);
                } else if (documents.length > 0) {
                  openDocumentAnalysis(documents[0]);
                } else {
                  document.getElementById('doc-file-input')?.click();
                }
              }}
              className="btn-primary-sm flex items-center gap-1.5"
            >
              <Icons.Sparkles size={14} />
              <span>AI Document Understanding</span>
            </button>
          </div>
        </div>

        {filteredDocuments.length === 0 ? (
          <div className="empty-state-box">
            <Icons.FileText size={36} className="text-slate-500 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-slate-300">No documents found</h4>
            <p className="text-xs text-slate-400 mt-1">Try adjusting your filters or upload a new document above.</p>
          </div>
        ) : (
          <div className="doc-table-responsive">
            <table className="doc-table">
              <thead>
                <tr>
                  <th>Document Name</th>
                  <th>Category</th>
                  <th>Format</th>
                  <th>File Size</th>
                  <th>Status & AI State</th>
                  <th>Indexed Data</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocuments.map((doc) => (
                  <tr key={doc.id} className="doc-table-row">
                    <td>
                      <div className="doc-cell-name">
                        <div className={`doc-icon-badge ${doc.fileType.toLowerCase()}`}>
                          {doc.fileType.toUpperCase()}
                        </div>
                        <div>
                          <div className="doc-title-text flex items-center gap-2 flex-wrap">
                            <span 
                              className="cursor-pointer hover:text-blue-400 transition-colors"
                              onClick={() => openDocumentAnalysis(doc)}
                            >
                              {doc.name}
                            </span>
                            {doc.educationInstitution && (
                              <span 
                                className="badge-pill-soft text-[10.5px] py-0.5 px-2 flex items-center gap-1"
                                style={{ color: '#60A5FA', borderColor: 'rgba(96, 165, 250, 0.3)', backgroundColor: 'rgba(52, 120, 246, 0.1)' }}
                                title={`Linked to ${doc.educationInstitution}`}
                              >
                                <Icons.GraduationCap size={11} />
                                <span>{doc.educationInstitution} • {doc.docRoleLabel || 'Education'}</span>
                              </span>
                            )}
                          </div>
                          <div className="doc-date-text">Uploaded {doc.uploadDate}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="doc-category-badge">{doc.category}</span>
                    </td>
                    <td>
                      <span className="font-mono text-xs font-semibold uppercase text-slate-400">
                        .{doc.fileType}
                      </span>
                    </td>
                    <td>
                      <span className="text-xs text-slate-300">{doc.fileSize}</span>
                    </td>
                    <td>
                      {doc.analysisResult ? (
                        <span 
                          className="badge-pill-success text-[10.5px] flex items-center gap-1 cursor-pointer"
                          onClick={() => openDocumentAnalysis(doc)}
                          title="Click to view Gemini AI extracted structured details"
                        >
                          <Icons.Sparkles size={11} />
                          <span>
                            {typeof doc.analysisResult.confidenceScore === 'number'
                              ? `AI Analyzed (${doc.analysisResult.confidenceScore}%)`
                              : 'AI Analyzed'}
                          </span>
                        </span>
                      ) : (
                        <span className={`badge-pill-${doc.status === 'verified' ? 'success' : 'soft'}`}>
                          <Icons.CheckCircle size={12} className="inline mr-1" />
                          {doc.status === 'verified' ? 'Verified' : 'Uploaded'}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="doc-fields-mapped-pill">
                        {doc.fieldsExtracted || 0} fields mapped
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openDocumentAnalysis(doc)}
                          className="icon-action-btn text-blue-400 hover:text-blue-300"
                          title="Open AI Document Intelligence & Understanding"
                        >
                          <Icons.Sparkles size={16} />
                        </button>
                        <button
                          onClick={() => openDocumentAnalysis(doc)}
                          className="icon-action-btn"
                          title="Preview document"
                        >
                          <Icons.Eye size={16} />
                        </button>
                        <button
                          onClick={() => downloadDocument(doc)}
                          className="icon-action-btn"
                          title="Download original file"
                        >
                          <Icons.Download size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(doc)}
                          className="icon-action-btn"
                          style={{ color: 'var(--color-rose-text)' }}
                          title="Delete document"
                        >
                          <Icons.Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Duplicate Document Alert Modal (FEATURE 2) */}
      <Modal
        isOpen={duplicateModal.isOpen}
        onClose={() => setDuplicateModal({ isOpen: false, existingDoc: null, candidateName: '' })}
        title="Duplicate Document Detected"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
            <Icons.AlertCircle size={22} className="text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1.5 text-xs">
              <h4 className="font-semibold text-white text-sm">This document already exists in your Document Vault.</h4>
              <p className="text-slate-300 leading-relaxed text-xs">
                The content hash of <span className="font-mono text-amber-300 font-semibold">{duplicateModal.candidateName}</span> matches an existing verified file in your vault. Checkmate AI prevents storing redundant copies or duplicate profile records.
              </p>
              {duplicateModal.existingDoc && (
                <div className="mt-3 p-3 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="doc-icon-badge pdf text-[10px]">{duplicateModal.existingDoc.fileType?.toUpperCase() || 'DOC'}</span>
                    <div>
                      <span className="font-semibold text-white text-xs block">{duplicateModal.existingDoc.name}</span>
                      <span className="text-[11px] text-slate-400">
                        {duplicateModal.existingDoc.category} • {duplicateModal.existingDoc.fileSize} • Uploaded {duplicateModal.existingDoc.uploadDate}
                      </span>
                    </div>
                  </div>
                  <span className="badge-pill-success text-[10px]">Verified in Vault</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              onClick={() => setDuplicateModal({ isOpen: false, existingDoc: null, candidateName: '' })}
              className="btn-secondary text-xs"
            >
              Dismiss
            </button>
            <button
              onClick={() => {
                const doc = duplicateModal.existingDoc;
                setDuplicateModal({ isOpen: false, existingDoc: null, candidateName: '' });
                if (doc) openDocumentAnalysis(doc);
              }}
              className="btn-primary text-xs flex items-center gap-1.5"
            >
              <Icons.FileText size={14} />
              <span>Open Existing Document</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
