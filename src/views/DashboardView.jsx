import { useApp } from '../context/AppContext';
import Icons from '../components/Icons';

export default function DashboardView() {
  const { 
    setActiveTab, 
    documents, 
    completedApplications, 
    activities, 
    profile,
    profileCompleteness,
    profiles,
    activeProfileMeta,
    isDemoMode,
    switchProfile,
    switchToDemoProfile,
    resetDemoProfile,
    openProfileManager,
    tryDemoForm
  } = useApp();

  const isFirstTimeUser = !profile?.personal?.fullName?.trim();
  const nonDemoProfile = profiles?.find(p => !p.isDemo);
  const verifiedDocsCount = documents.filter(d => d.status === 'verified' || d.analysisResult).length;
  const approvedAppsCount = completedApplications.filter(a => a.status === 'Approved').length;

  const stats = [
    {
      id: 'docs',
      label: 'Uploaded Documents',
      value: documents.length,
      change: documents.length === 0
        ? 'No documents yet'
        : `${verifiedDocsCount} verified • ${documents.length - verifiedDocsCount} pending`,
      icon: Icons.FileText,
      iconColor: 'icon-tint-indigo',
      actionTab: 'documents'
    },
    {
      id: 'forms',
      label: 'Completed Forms',
      value: completedApplications.length,
      change: completedApplications.length === 0
        ? 'No completed forms yet'
        : `${approvedAppsCount} approved • ${completedApplications.length} saved`,
      icon: Icons.FileCheck,
      iconColor: 'icon-tint-emerald',
      actionTab: 'completed'
    },
    {
      id: 'time',
      label: 'Hours Saved',
      value: '—',
      change: 'Not tracked',
      icon: Icons.Clock,
      iconColor: 'icon-tint-sky',
      actionTab: 'form-filler'
    },
    {
      id: 'profile',
      label: 'Profile Completeness',
      value: `${profileCompleteness}%`,
      change: profileCompleteness >= 80 ? 'Profile fully ready' : profileCompleteness > 0 ? `${profileCompleteness}% configured` : 'Setup required',
      icon: Icons.ShieldCheck,
      iconColor: 'icon-tint-violet',
      actionTab: 'profile'
    }
  ];

  const onboardingSteps = [
    {
      id: 1,
      title: 'Complete Personal & Contact Profile',
      desc: 'Ensure your verified legal name, address, and contact info are accurate.',
      status: profileCompleteness >= 50 ? 'completed' : 'ready',
      action: () => setActiveTab('profile'),
      actionText: profileCompleteness >= 50 ? 'Review Profile' : 'Start Setup'
    },
    {
      id: 2,
      title: 'Upload Official Documents',
      desc: 'Add government IDs, resume, paystubs, or transcripts to build your source vault.',
      status: documents.length > 0 ? 'completed' : 'ready',
      action: () => setActiveTab('documents'),
      actionText: 'Manage Vault'
    },
    {
      id: 3,
      title: 'Autofill Your First Blank Form',
      desc: 'Select a form template or upload a blank PDF to let AI map your fields in seconds.',
      status: completedApplications.length > 0 ? 'completed' : 'ready',
      action: () => setActiveTab('form-filler'),
      actionText: 'Launch Form Filler'
    },
    {
      id: 4,
      title: 'Verify & Export Completed Applications',
      desc: 'Review mapped fields, confirm source citations, and download finalized files.',
      status: completedApplications.length > 0 ? 'completed' : 'pending',
      action: () => setActiveTab('completed'),
      actionText: 'Browse Submissions'
    }
  ];
  const completedOnboardingCount = onboardingSteps.filter(s => s.status === 'completed').length;

  return (
    <div className="view-content-wrapper">
      {/* Compact One UI Active Profile Context Bar */}
      {isDemoMode ? (
        <div className="oneui-context-strip demo">
          <div className="flex items-center gap-3 min-w-0">
            <div className="oneui-avatar-circle demo">
              {activeProfileMeta?.avatarPhoto ? (
                <img src={activeProfileMeta.avatarPhoto} alt={activeProfileMeta.profileName} className="w-full h-full object-cover" />
              ) : (
                'AD'
              )}
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="text-sm font-semibold text-[var(--text-main)] truncate">
                {profile?.personal?.fullName || activeProfileMeta?.profileName || 'Aarav Deshmukh'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25">
                Demo Mode
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={tryDemoForm}
              className="btn-primary-sm"
              title="Open the Checkmate AI Comprehensive Student Application Form"
            >
              <Icons.PenTool size={13} />
              <span>Try Demo Form</span>
            </button>
            <button
              type="button"
              onClick={resetDemoProfile}
              className="btn-secondary-sm"
              title="Restore Demo Profile back to clean initial state"
            >
              <Icons.RotateCcw size={13} />
              <span>Reset</span>
            </button>
            {nonDemoProfile && (
              <button
                type="button"
                onClick={() => switchProfile(nonDemoProfile.id)}
                className="btn-outline-sm"
              >
                <Icons.ArrowLeft size={13} />
                <span>Switch to {nonDemoProfile.profileName}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="oneui-context-strip">
          <div className="flex items-center gap-3 min-w-0">
            <div className="oneui-avatar-circle">
              {activeProfileMeta?.avatarPhoto ? (
                <img src={activeProfileMeta.avatarPhoto} alt={activeProfileMeta.profileName} className="w-full h-full object-cover" />
              ) : (
                (activeProfileMeta?.profileName?.slice(0, 2).toUpperCase() || 'PR')
              )}
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="text-sm font-semibold text-[var(--text-main)] truncate">
                {activeProfileMeta?.profileName || 'My Personal Profile'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/25">
                Personal
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => openProfileManager('create')}
              className="btn-secondary-sm"
            >
              <Icons.Plus size={13} />
              <span>New Profile</span>
            </button>
            <button
              type="button"
              onClick={switchToDemoProfile}
              className="btn-outline-sm hover:!border-amber-500/35 hover:!text-amber-300"
            >
              <Icons.Sparkles size={13} className="text-amber-400" />
              <span>Demo Mode</span>
            </button>
          </div>
        </div>
      )}

      {/* Welcome Banner */}
      <div className="welcome-banner">
        <div className="welcome-text-col">
          <div className="welcome-badge">
            <Icons.Sparkles size={14} />
            <span>AI Automated Form Intelligence</span>
          </div>
          <h2 className="welcome-heading">
            {isFirstTimeUser ? 'Welcome to Checkmate AI!' : `Welcome back, ${profile.personal.fullName}`}
          </h2>
          <p className="welcome-subtext">
            {isFirstTimeUser
              ? 'Complete your profile once to enable instant, verified auto-filling on blank job, lease, or university application forms.'
              : documents.length === 0
                ? 'Upload your first official document in the Document Vault to begin automated form filling.'
                : `Your document vault holds ${documents.length} document${documents.length === 1 ? '' : 's'} (${verifiedDocsCount} verified) ready to auto-populate application forms.`}
          </p>
        </div>

        <div className="welcome-actions-col">
          {isFirstTimeUser ? (
            <button 
              onClick={() => setActiveTab('profile')}
              className="btn-primary"
            >
              <Icons.User size={18} />
              <span>Set Up Master Profile</span>
            </button>
          ) : (
            <button 
              onClick={() => setActiveTab('form-filler')}
              className="btn-primary"
            >
              <Icons.Zap size={18} />
              <span>Fill New Form</span>
            </button>
          )}
          <button 
            onClick={() => setActiveTab('documents')}
            className="btn-secondary"
          >
            <Icons.Upload size={18} />
            <span>Upload Document</span>
          </button>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div 
              key={stat.id} 
              className="stat-card"
              onClick={() => setActiveTab(stat.actionTab)}
              role="button"
              tabIndex={0}
            >
              <div className="stat-card-top">
                <span className="stat-label">{stat.label}</span>
                <div className={`stat-icon-wrapper ${stat.iconColor}`}>
                  <Icon size={20} />
                </div>
              </div>
              <div className="stat-value">{stat.value}</div>
              <div className="stat-change-row">
                <span className="stat-badge-trend">
                  <Icons.ArrowRight size={12} className="inline mr-1 text-emerald-400" />
                  {stat.change}
                </span>
                <span className="stat-subtext">View details</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Two-Column Layout */}
      <div className="dashboard-columns-grid">
        {/* Left Column: Quick Actions + Getting Started Guide */}
        <div className="space-y-6">
          {/* Quick Actions Card */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Quick Actions</h3>
                <p className="card-subheading">Common form filling workflows</p>
              </div>
            </div>

            <div className="quick-actions-grid">
              <button 
                onClick={isDemoMode ? tryDemoForm : () => setActiveTab('form-filler')}
                className="quick-action-tile highlight"
              >
                <div className="tile-icon-box accent">
                  <Icons.PenTool size={20} />
                </div>
                <div className="tile-info">
                  <span className="tile-title">{isDemoMode ? 'Try Demo Form' : 'Start Smart Form'}</span>
                  <span className="tile-desc">
                    {isDemoMode ? '5-Page Comprehensive Demo Application' : 'Upload blank PDF or pick template'}
                  </span>
                </div>
                <Icons.ChevronRight size={18} className="tile-arrow" />
              </button>

              <button 
                onClick={() => setActiveTab('documents')}
                className="quick-action-tile"
              >
                <div className="tile-icon-box blue">
                  <Icons.Upload size={20} />
                </div>
                <div className="tile-info">
                  <span className="tile-title">Upload New Document</span>
                  <span className="tile-desc">Scan ID, Resume, Transcripts</span>
                </div>
                <Icons.ChevronRight size={18} className="tile-arrow" />
              </button>

              <button 
                onClick={() => setActiveTab('profile')}
                className="quick-action-tile"
              >
                <div className="tile-icon-box">
                  <Icons.User size={20} />
                </div>
                <div className="tile-info">
                  <span className="tile-title">Edit Master Profile</span>
                  <span className="tile-desc">Update contact, jobs, & education</span>
                </div>
                <Icons.ChevronRight size={18} className="tile-arrow" />
              </button>

              <button 
                onClick={() => setActiveTab('completed')}
                className="quick-action-tile"
              >
                <div className="tile-icon-box emerald">
                  <Icons.FileCheck size={20} />
                </div>
                <div className="tile-info">
                  <span className="tile-title">Completed Applications</span>
                  <span className="tile-desc">Download signed PDF exports</span>
                </div>
                <Icons.ChevronRight size={18} className="tile-arrow" />
              </button>
            </div>
          </div>

          {/* Getting Started Guide Checklist */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Getting Started with Checkmate AI</h3>
                <p className="card-subheading">Follow these steps to unlock 1-click form automation</p>
              </div>
              <span className="badge-pill-soft">{completedOnboardingCount} of {onboardingSteps.length} Completed</span>
            </div>

            <div className="onboarding-steps-list">
              {onboardingSteps.map((step) => (
                <div key={step.id} className="onboarding-step-item">
                  <div className="step-status-indicator">
                    {step.status === 'completed' ? (
                      <div className="step-icon-done">
                        <Icons.CheckCircle size={18} />
                      </div>
                    ) : step.status === 'ready' ? (
                      <div className="step-icon-active">
                        <span>{step.id}</span>
                      </div>
                    ) : (
                      <div className="step-icon-pending">
                        <span>{step.id}</span>
                      </div>
                    )}
                  </div>

                  <div className="step-content">
                    <h4 className="step-title">{step.title}</h4>
                    <p className="step-desc">{step.desc}</p>
                  </div>

                  <div className="step-action">
                    <button 
                      onClick={step.action}
                      className={`btn-sm ${step.status === 'ready' ? 'btn-primary-sm' : 'btn-outline-sm'}`}
                    >
                      {step.actionText}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Recent Activity Feed & Quick Document Summary */}
        <div className="space-y-6">
          {/* Recent Activity Card */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Recent Activity</h3>
                <p className="card-subheading">Audited form events and document indexing</p>
              </div>
              <button 
                onClick={() => setActiveTab('completed')}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--color-primary)' }}
              >
                View History
              </button>
            </div>

            {activities.length === 0 ? (
              <div className="empty-state-card py-6 text-center">
                <p className="text-sm font-medium text-slate-300">No activity yet</p>
                <p className="text-xs text-slate-400 mt-1">
                  Real actions such as uploading documents, analyzing files, updating your profile, or completing forms will appear here.
                </p>
              </div>
            ) : (
              <div className="activity-timeline">
                {activities.slice(0, 5).map((act, index, visibleList) => (
                  <div key={act.id || index} className="activity-item">
                    <div className="activity-dot-line">
                      <div className="activity-circle"></div>
                      {index < visibleList.length - 1 && <div className="activity-line"></div>}
                    </div>
                    <div className="activity-details">
                      <div className="activity-header-line">
                        <span className="activity-title">{act.title}</span>
                        <span className="activity-time">{act.time}</span>
                      </div>
                      <p className="activity-desc">{act.description}</p>
                      {act.badge && (
                        <span className={`activity-chip ${act.badgeColor || 'slate'}`}>
                          {act.badge}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Source Vault Quick Snapshot */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Document Vault</h3>
                <p className="card-subheading">Stored files available for form auto-filling</p>
              </div>
              <button 
                onClick={() => setActiveTab('documents')}
                className="text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--color-primary)' }}
              >
                All Documents ({documents.length})
              </button>
            </div>

            {documents.length === 0 ? (
              <div className="empty-state-card py-6 text-center">
                <p className="text-sm font-medium text-slate-300">No documents uploaded yet</p>
                <p className="text-xs text-slate-400 mt-1">
                  Upload PDF, JPG, or PNG documents to inspect and verify fields.
                </p>
              </div>
            ) : (
              <div className="vault-preview-list">
                {documents.slice(0, 3).map((doc) => {
                  const isVerified = doc.status === 'verified' || Boolean(doc.analysisResult);
                  return (
                    <div key={doc.id} className="vault-mini-item">
                      <div className="vault-file-badge uppercase">{doc.fileType}</div>
                      <div className="vault-file-info">
                        <div className="vault-file-name truncate">{doc.name}</div>
                        <div className="vault-file-meta">
                          {doc.category} • {doc.fieldsExtracted || 0} fields extracted
                        </div>
                      </div>
                      <span className={isVerified ? 'badge-pill-success' : 'badge-pill-soft'}>
                        {doc.analysisResult ? 'Analyzed' : isVerified ? 'Verified' : 'Uploaded'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
