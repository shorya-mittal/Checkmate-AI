import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Icons from './Icons';

export default function Header() {
  const { 
    activeTab, 
    setActiveTab, 
    setMobileMenuOpen, 
    searchQuery, 
    setSearchQuery, 
    activities,
    profile,
    profiles,
    activeProfileMeta,
    isDemoMode,
    switchProfile,
    switchToDemoProfile
  } = useApp();

  const userInitials = profile?.personal?.fullName?.trim()
    ? profile.personal.fullName.trim().split(/\s+/).map(n => n[0]).slice(0, 2).join('').toUpperCase()
    : (activeProfileMeta?.profileName?.slice(0, 2).toUpperCase() || 'PR');

  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const nonDemoFallback = profiles.find(p => !p.isDemo) || profiles[0];

  const getPageTitle = () => {
    switch (activeTab) {
      case 'dashboard':
        return { title: 'Dashboard Overview', subtitle: 'Monitor document processing and form automation' };
      case 'profile':
        return { title: 'My Information Profile', subtitle: 'Manage verified personal, career, and education data' };
      case 'documents':
        return { title: 'Document Vault', subtitle: 'Upload and manage verifiable documents (PDF, JPG, PNG)' };
      case 'form-filler':
        return { title: 'Smart Form Filler', subtitle: 'AI-assisted form parsing, automated mapping and review' };
      case 'online-automation':
        return { title: 'Online Form Automation', subtitle: 'AI-guided browser automation for supported websites' };
      case 'completed':
        return { title: 'Completed Applications', subtitle: 'View, review, and download finalized submissions' };
      case 'settings':
        return { title: 'Preferences & Settings', subtitle: 'Configure confidence thresholds and account controls' };
      default:
        return { title: 'Checkmate AI', subtitle: 'Intelligent form filling workspace' };
    }
  };

  const pageInfo = getPageTitle();

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          className="mobile-menu-toggle"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open mobile menu"
        >
          <Icons.Menu size={20} />
        </button>

        <div className="header-titles">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="header-page-title">{pageInfo.title}</h1>
            {isDemoMode && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-amber-500/15 text-amber-300 border border-amber-500/25">
                Demo Mode
              </span>
            )}
          </div>
          <p className="header-page-subtitle">{pageInfo.subtitle}</p>
        </div>
      </div>

      <div className="header-right">
        {/* Quick Search */}
        <div className="header-search-box">
          <Icons.Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search forms, docs..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
          {searchQuery && (
            <button 
              className="search-clear-btn"
              onClick={() => setSearchQuery('')}
            >
              <Icons.X size={14} />
            </button>
          )}
        </div>

        {/* Subtle One UI Demo Quick Switch Pill */}
        {isDemoMode ? (
          nonDemoFallback && nonDemoFallback.id !== activeProfileMeta?.id && (
            <button
              type="button"
              onClick={() => switchProfile(nonDemoFallback.id)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-500/12 text-amber-300 border border-amber-500/25 hover:bg-amber-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
              title={`Return to ${nonDemoFallback.profileName}`}
            >
              <Icons.ArrowLeft size={13} />
              <span className="hidden md:inline">Exit Demo</span>
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={switchToDemoProfile}
            className="hidden xl:flex px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)] hover:border-amber-500/35 hover:text-amber-300 items-center gap-1.5 transition-all cursor-pointer"
            title="Switch to Checkmate AI Demo Profile"
          >
            <Icons.Sparkles size={13} className="text-amber-400" />
            <span>Demo</span>
          </button>
        )}

        {/* Notifications Dropdown */}
        <div className="relative">
          <button
            className={`header-icon-btn ${notificationsOpen ? 'active' : ''}`}
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            aria-label="View notifications"
          >
            <Icons.Bell size={18} />
            {activities.length > 0 && <span className="notification-indicator"></span>}
          </button>

          {notificationsOpen && (
            <div className="notification-dropdown">
              <div className="notif-dropdown-header">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm" style={{ color: 'var(--text-main)' }}>Recent Activity</span>
                  <span className="text-xs font-semibold" style={{ color: 'var(--color-primary)' }}>
                    {activeProfileMeta?.profileName}
                  </span>
                </div>
              </div>
              <div className="notif-dropdown-body">
                {activities.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No recent activity in this profile yet.
                  </div>
                ) : (
                  activities.slice(0, 4).map((act) => (
                    <div key={act.id} className="notif-item">
                      <div className="notif-icon-circle">
                        <Icons.FileCheck size={14} style={{ color: 'var(--color-primary)' }} />
                      </div>
                      <div className="notif-text">
                        <div className="notif-title">{act.title}</div>
                        <div className="notif-desc">{act.description}</div>
                        <div className="notif-time">{act.time}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="notif-dropdown-footer">
                <button
                  onClick={() => {
                    setNotificationsOpen(false);
                    setActiveTab('dashboard');
                  }}
                  className="w-full text-center text-xs font-semibold py-1 cursor-pointer"
                  style={{ color: 'var(--color-primary)' }}
                >
                  View all activity in Dashboard
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Active Profile Pill Button */}
        <button 
          onClick={() => setActiveTab('profile')}
          className="header-user-btn"
          title={`Active Profile: ${activeProfileMeta?.profileName || 'My Profile'}`}
        >
          <div className="user-pill-avatar overflow-hidden">
            {activeProfileMeta?.avatarPhoto ? (
              <img src={activeProfileMeta.avatarPhoto} alt={activeProfileMeta.profileName} className="w-full h-full object-cover" />
            ) : (
              userInitials
            )}
          </div>
          <span className="user-pill-name">
            {activeProfileMeta?.profileName || profile?.personal?.fullName || 'My Profile'}
          </span>
          <Icons.ChevronRight size={14} className="text-slate-400" />
        </button>
      </div>
    </header>
  );
}
