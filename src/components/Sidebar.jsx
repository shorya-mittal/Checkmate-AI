import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import Icons from './Icons';

export default function Sidebar() {
  const { 
    activeTab, 
    setActiveTab, 
    mobileMenuOpen, 
    setMobileMenuOpen, 
    documents, 
    completedApplications,
    profile,
    profileCompleteness,
    profiles,
    activeProfileId,
    activeProfileMeta,
    isDemoMode,
    switchProfile,
    openProfileManager
  } = useApp();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef(null);

  useEffect(() => {
    if (!switcherOpen) return undefined;
    const handleOutside = (e) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target)) {
        setSwitcherOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [switcherOpen]);

  const userInitials = profile?.personal?.fullName?.trim()
    ? profile.personal.fullName.trim().split(/\s+/).map(n => n[0]).slice(0, 2).join('').toUpperCase()
    : (activeProfileMeta?.profileName?.slice(0, 2).toUpperCase() || 'PR');

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Icons.Dashboard },
    { id: 'profile', label: 'My Profile', icon: Icons.User },
    { id: 'documents', label: 'Documents', icon: Icons.FileText, count: documents.length },
    { id: 'form-filler', label: 'Smart Form Filler', icon: Icons.PenTool, badge: 'AI' },
    { id: 'online-automation', label: 'Online Form Automation', icon: Icons.Globe, badge: 'WEB' },
    { id: 'completed', label: 'Completed Applications', icon: Icons.FileCheck, count: completedApplications.length },
    { id: 'settings', label: 'Settings', icon: Icons.Settings }
  ];

  const handleNavClick = (id) => {
    setActiveTab(id);
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <aside className={`sidebar-container ${mobileMenuOpen ? 'open' : ''}`}>
        {/* Logo / Brand Header */}
        <div className="sidebar-brand">
          <div className="brand-logo-icon">
            <Icons.Sparkles size={20} className="text-white" />
          </div>
          <div className="brand-text-block">
            <span className="brand-title">Checkmate <span className="brand-accent">AI</span></span>
            <span className="brand-badge">Intelligent Forms</span>
          </div>
          {mobileMenuOpen && (
            <button 
              className="mobile-close-btn lg:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close sidebar"
            >
              <Icons.X size={18} />
            </button>
          )}
        </div>

        {/* Compact One UI Floating Profile Switcher */}
        <div ref={switcherRef} className="sidebar-profile-switcher">
          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            aria-label="Switch active profile"
            aria-expanded={switcherOpen}
            className={`oneui-profile-pill-btn ${isDemoMode ? 'demo' : ''}`}
          >
            <div className={`oneui-avatar-circle ${isDemoMode ? 'demo' : ''}`}>
              {activeProfileMeta?.avatarPhoto ? (
                <img src={activeProfileMeta.avatarPhoto} alt={activeProfileMeta.profileName} className="w-full h-full object-cover" />
              ) : (
                userInitials
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[13px] font-semibold text-[var(--text-main)] truncate">
                  {activeProfileMeta?.profileName || 'My Personal Profile'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`inline-flex items-center px-2 py-0.2 rounded-full text-[10px] font-semibold ${
                  isDemoMode
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-blue-500/15 text-blue-300'
                }`}>
                  {isDemoMode ? 'Demo' : 'Personal'}
                </span>
              </div>
            </div>
            <Icons.ChevronDown
              size={15}
              className={`text-[var(--text-muted)] flex-shrink-0 transition-transform duration-200 ${switcherOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {/* Floating Rounded Popover Menu */}
          {switcherOpen && (
            <div className="oneui-profile-popover">
              <div className="px-3 py-2 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                Switch Profile
              </div>
              <div className="p-1.5 max-h-60 overflow-y-auto space-y-1">
                {profiles.map((p) => {
                  const isCurrent = p.id === activeProfileId;
                  return (
                    <div
                      key={p.id}
                      className={`oneui-popover-row ${isCurrent ? 'active' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          switchProfile(p.id);
                          setSwitcherOpen(false);
                        }}
                        className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className={`w-7 h-7 rounded-full overflow-hidden flex items-center justify-center text-[10.5px] font-bold flex-shrink-0 ${
                          p.isDemo
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-[var(--bg-secondary)] text-[var(--text-main)] border border-[var(--border-color)]'
                        }`}>
                          {p.avatarPhoto ? (
                            <img src={p.avatarPhoto} alt={p.profileName} className="w-full h-full object-cover" />
                          ) : (
                            p.isDemo ? 'DM' : p.profileName.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-medium text-[var(--text-main)] truncate">
                            {p.profileName}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {p.isDemo ? 'Demo Workspace' : 'Personal Workspace'}
                          </div>
                        </div>
                        {isCurrent && <Icons.Check size={14} className="text-[var(--color-primary)] flex-shrink-0" />}
                      </button>

                      {/* Edit & Delete controls */}
                      <div className="flex items-center gap-0.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSwitcherOpen(false);
                            openProfileManager('edit', p.id);
                          }}
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] rounded-full hover:bg-[var(--bg-secondary)] transition-colors"
                          title={`Edit ${p.profileName}`}
                        >
                          <Icons.Edit3 size={12} />
                        </button>
                        {profiles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSwitcherOpen(false);
                              openProfileManager('delete', p.id);
                            }}
                            className="p-1.5 text-[var(--text-muted)] hover:text-rose-400 rounded-full hover:bg-rose-500/10 transition-colors"
                            title={`Delete ${p.profileName}`}
                          >
                            <Icons.Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-2 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <button
                  type="button"
                  onClick={() => {
                    setSwitcherOpen(false);
                    openProfileManager('create');
                  }}
                  className="w-full py-2 px-3 rounded-full text-[12px] font-semibold text-[#7DB4FF] hover:text-white bg-[var(--color-primary-soft)] hover:bg-[var(--color-primary)] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Icons.Plus size={14} />
                  <span>New Profile</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation list */}
        <div className="sidebar-nav-section">
          <div className="nav-group-label">WORKSPACE</div>
          <nav className="sidebar-nav">
            {navItems.map((item) => {
              const IconComponent = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`nav-item-btn ${isActive ? 'active' : ''}`}
                >
                  <span className="nav-icon-wrap">
                    <IconComponent size={18} />
                  </span>
                  <span className="nav-label">{item.label}</span>
                  
                  {item.badge && (
                    <span className="nav-badge-pill">{item.badge}</span>
                  )}

                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="nav-count-pill">{item.count}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quick Storage & AI Model Status Banner */}
        <div className="sidebar-footer">
          <div className="ai-status-card">
            <div className="ai-status-header">
              <span className="ai-pulse-dot"></span>
              <span className="ai-status-label">Form Engine Active</span>
            </div>
            <p className="ai-status-sub">
              {documents.filter(d => d.status === 'verified' || d.analysisResult).length} of {documents.length} Docs Verified
            </p>
            <div className="ai-meter-track">
              <div className="ai-meter-fill" style={{ width: `${profileCompleteness}%` }}></div>
            </div>
            <div className="ai-meter-caption">
              <span>Profile Ready</span>
              <span>{profileCompleteness}%</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
