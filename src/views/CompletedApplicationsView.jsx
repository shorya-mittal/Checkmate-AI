import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Icons from '../components/Icons';
import Modal from '../components/Modal';
import { getDocumentFile } from '../services/documentStorage';

export default function CompletedApplicationsView() {
  const { 
    completedApplications, 
    deleteApplication, 
    setActiveTab, 
    showToast 
  } = useApp();

  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAppModal, setSelectedAppModal] = useState(null);

  const statuses = ['All', 'Submitted', 'Approved', 'Ready to Download', 'Draft'];

  const scoredApps = completedApplications.filter(
    a => typeof a.matchAccuracy === 'number' && !Number.isNaN(a.matchAccuracy)
  );
  const avgCoverageLabel = scoredApps.length > 0
    ? `${(scoredApps.reduce((sum, a) => sum + a.matchAccuracy, 0) / scoredApps.length).toFixed(1)}%`
    : '—';

  const filteredApps = completedApplications.filter(app => {
    const matchesStatus = statusFilter === 'All' || app.status === statusFilter;
    const matchesSearch = app.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          app.organization.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          app.referenceCode.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Approved':
        return <span className="badge-pill-success"><Icons.CheckCircle size={12} className="inline mr-1" /> Approved</span>;
      case 'Submitted':
        return <span className="badge-pill-indigo"><Icons.Clock size={12} className="inline mr-1" /> Submitted</span>;
      case 'Ready to Download':
        return <span className="badge-pill-soft"><Icons.Download size={12} className="inline mr-1" /> Ready</span>;
      case 'Draft':
      default:
        return <span className="badge-pill-slate">Draft</span>;
    }
  };

  const handleDownload = async (app) => {
    try {
      if (app.generatedDocId) {
        const record = await getDocumentFile(app.generatedDocId);
        if (record?.blob) {
          const url = URL.createObjectURL(record.blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = record.name || `${app.title.replace(/\s+/g, '_')}_FILLED.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2500);
          showToast(`Downloaded ${a.download}`, 'success');
          return;
        }
      }
      const summaryText = `Checkmate AI Completed Application Summary\nTitle: ${app.title}\nOrganization: ${app.organization}\nReference: ${app.referenceCode}\nFields Populated: ${app.fieldsFilled}\nSummary: ${app.summary}\n`;
      const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${app.title.replace(/\s+/g, '_')}_Summary.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      showToast(`Downloaded application record for ${app.title}`, 'success');
    } catch {
      showToast('Could not export application file.', 'error');
    }
  };

  return (
    <div className="view-content-wrapper">
      {/* Top Banner & Metrics */}
      <div className="completed-header-card">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-main)]">Application Submissions &amp; Archive</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Historical repository of all AI-filled, reviewed, and finalized applications
            </p>
          </div>

          <button 
            onClick={() => setActiveTab('form-filler')}
            className="btn-primary"
          >
            <Icons.PenTool size={16} />
            <span>Fill New Application</span>
          </button>
        </div>

        {/* Quick Metrics */}
        <div className="completed-metrics-row">
          <div className="metric-box">
            <span className="metric-label">Total Applications</span>
            <span className="metric-val">{completedApplications.length}</span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Avg Field Coverage</span>
            <span className="metric-val text-emerald-400">{avgCoverageLabel}</span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Approved Submissions</span>
            <span className="metric-val text-[#7DB4FF]">
              {completedApplications.filter(a => a.status === 'Approved').length}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Estimated Time Saved</span>
            <span className="metric-val">—</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="doc-filter-bar">
        <div className="doc-search-box">
          <Icons.Search size={16} className="text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Search by title, organization, or reference code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="doc-search-input"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-[var(--text-muted)] hover:text-[var(--text-main)]">
              <Icons.X size={14} />
            </button>
          )}
        </div>

        <div className="doc-filter-controls">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] uppercase">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="doc-select-filter"
            >
              {statuses.map(st => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Applications Listing Cards */}
      <div className="space-y-4">
        {completedApplications.length === 0 ? (
          <div className="dashboard-card text-center py-12">
            <Icons.FileCheck size={40} className="text-slate-400 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-slate-200">No completed forms yet</h4>
            <p className="text-xs text-slate-400 mt-1">
              Complete an application in Smart Form Filler to save and review it here.
            </p>
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="dashboard-card text-center py-12">
            <Icons.FileCheck size={40} className="text-slate-400 mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-slate-200">No applications match your criteria</h4>
            <p className="text-xs text-slate-400 mt-1">Try clearing your search query or status filter.</p>
          </div>
        ) : (
          filteredApps.map((app) => (
            <div key={app.id} className="completed-app-card">
              <div className="app-card-left">
                <div className="app-card-icon-box">
                  <Icons.FileCheck size={22} className="text-[#7DB4FF]" />
                </div>

                <div className="app-card-details">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="app-card-title">{app.title}</h3>
                    {getStatusBadge(app.status)}
                    <span className="app-type-pill">{app.type}</span>
                  </div>

                  <div className="app-meta-line">
                    <span className="font-medium text-[var(--text-main)]">{app.organization}</span>
                    <span>•</span>
                    <span>Ref: <strong className="font-mono text-[var(--text-secondary)]">{app.referenceCode}</strong></span>
                    <span>•</span>
                    <span>Submitted: {app.submissionDate}</span>
                  </div>

                  <p className="app-card-summary">{app.summary}</p>
                </div>
              </div>

              <div className="app-card-right">
                <div className="app-accuracy-block">
                  <span className="accuracy-percent">
                    {typeof app.matchAccuracy === 'number' ? `${app.matchAccuracy}%` : '—'}
                  </span>
                  <span className="accuracy-label">{app.fieldsFilled || 0} fields populated</span>
                </div>

                <div className="app-card-actions">
                  <button
                    onClick={() => setSelectedAppModal(app)}
                    className="btn-outline-sm"
                    title="View Form Details"
                  >
                    <Icons.Eye size={15} />
                    <span>View Form</span>
                  </button>

                  <button
                    onClick={() => handleDownload(app)}
                    className="btn-primary-sm"
                    title="Download Final PDF"
                  >
                    <Icons.Download size={15} />
                    <span>Download</span>
                  </button>

                  <button
                    onClick={() => deleteApplication(app.id)}
                    className="icon-action-btn text-rose-400 hover:bg-rose-500/15"
                    title="Delete record"
                  >
                    <Icons.Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Application Details Modal */}
      {selectedAppModal && (
        <Modal
          isOpen={!!selectedAppModal}
          onClose={() => setSelectedAppModal(null)}
          title={`Application Details: ${selectedAppModal.title}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4">
            <div className="modal-info-box">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Organization:</span>
                  <span className="font-medium" style={{ color: 'var(--text-main)' }}>{selectedAppModal.organization}</span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Tracking Reference:</span>
                  <span className="font-mono font-medium" style={{ color: '#60A5FA' }}>{selectedAppModal.referenceCode}</span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Submission Date:</span>
                  <span className="font-medium" style={{ color: 'var(--text-main)' }}>{selectedAppModal.submissionDate}</span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>Status:</span>
                  <span className="font-semibold" style={{ color: 'var(--text-main)' }}>{selectedAppModal.status}</span>
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>Overview</h4>
              <p className="modal-summary-box">
                {selectedAppModal.summary}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Audit Trail & Sources Mapped
              </h4>
              <div className="p-3 rounded-lg text-xs space-y-2" style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Total Fields Populated:</span>
                  <span className="font-semibold" style={{ color: 'var(--text-main)' }}>{selectedAppModal.fieldsFilled || 0} Fields</span>
                </div>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Cross-Referenced Source Docs:</span>
                  <span className="font-semibold" style={{ color: 'var(--text-main)' }}>{selectedAppModal.sourceDocsCount ?? 0} Files</span>
                </div>
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Record ID:</span>
                  <span className="font-mono" style={{ color: 'var(--text-muted)' }}>{selectedAppModal.id}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <button onClick={() => setSelectedAppModal(null)} className="btn-secondary">
                Close
              </button>
              <button 
                onClick={() => {
                  handleDownload(selectedAppModal);
                  setSelectedAppModal(null);
                }} 
                className="btn-primary"
              >
                <Icons.Download size={15} />
                <span>Download Signed PDF</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
