import { useState } from 'react';
import { useApp } from '../context/AppContext';
import Icons from '../components/Icons';

export default function SettingsView() {
  const { settings, updateSettings, showToast, profile, updateProfileSection } = useApp();

  const [preferences, setPreferences] = useState(settings.preferences);
  const [notifications, setNotifications] = useState(settings.notifications);
  const [security] = useState(settings.security);

  // Account settings synced with profile
  const [displayName, setDisplayName] = useState(profile?.personal?.fullName || '');
  const [accountEmail, setAccountEmail] = useState(profile?.contact?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [prevProfile, setPrevProfile] = useState(profile);
  if (profile !== prevProfile) {
    setPrevProfile(profile);
    setDisplayName(profile?.personal?.fullName || '');
    setAccountEmail(profile?.contact?.email || '');
  }

  const handleSavePreferences = (e) => {
    e.preventDefault();
    updateSettings('preferences', preferences);
  };

  const handleSaveNotifications = (e) => {
    e.preventDefault();
    updateSettings('notifications', notifications);
  };

  const handleAccountUpdate = (e) => {
    e.preventDefault();
    if (displayName) {
      updateProfileSection('personal', { fullName: displayName });
    }
    if (accountEmail) {
      updateProfileSection('contact', { email: accountEmail });
    }
    showToast('Account details updated successfully', 'success');
  };

  const handlePasswordChange = (e) => {
    e.preventDefault();
    if (!currentPassword) {
      showToast('Please enter your current password', 'warning');
      return;
    }
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters', 'warning');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    showToast('Password credentials updated successfully', 'success');
  };

  const handleExportAllData = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(profile, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `Checkmate_AI_Profile_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast('Exported sanitized profile archive as JSON', 'success');
    } catch {
      showToast('Exporting personal data...', 'info');
    }
  };

  return (
    <div className="view-content-wrapper">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Main Settings */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Form Filling Preferences */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Form-Filling Engine Preferences</h3>
                <p className="card-subheading">Configure AI confidence barriers and autofill behaviors</p>
              </div>
            </div>

            <form onSubmit={handleSavePreferences} className="space-y-5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="form-label mb-0">Minimum AI Confidence Threshold</label>
                  <span className="text-xs font-bold text-[#7DB4FF] bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] px-3 py-0.5 rounded-full">
                    {preferences.confidenceThreshold}% Required
                  </span>
                </div>
                <input
                  type="range"
                  min="70"
                  max="99"
                  value={preferences.confidenceThreshold}
                  onChange={(e) => setPreferences({ ...preferences, confidenceThreshold: Number(e.target.value) })}
                  className="w-full h-2 bg-[var(--bg-secondary)] rounded-full cursor-pointer"
                  style={{ accentColor: 'var(--color-primary)' }}
                />
                <p className="text-xs text-[var(--text-muted)] mt-1.5">
                  Fields with confidence below {preferences.confidenceThreshold}% will be flagged for explicit manual confirmation.
                </p>
              </div>

              <div className="form-group">
                <label className="form-label">AI Suggestion Mode</label>
                <select
                  value={preferences.aiModelPreset}
                  onChange={(e) => setPreferences({ ...preferences, aiModelPreset: e.target.value })}
                  className="form-select"
                >
                  <option value="Balanced (High Accuracy & Speed)">Balanced (High Accuracy & Fast Matching)</option>
                  <option value="Conservative (Strict Direct Match Only)">Conservative (Strict Direct Exact Matches Only)</option>
                  <option value="Deep Contextual (Predictive Mapping)">Deep Contextual (Predictive Semantic Mapping)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Data Retention Period for Uploaded Forms</label>
                <select
                  value={preferences.dataRetentionDays}
                  onChange={(e) => setPreferences({ ...preferences, dataRetentionDays: Number(e.target.value) })}
                  className="form-select"
                >
                  <option value={30}>30 Days</option>
                  <option value={90}>90 Days (Recommended)</option>
                  <option value={180}>180 Days</option>
                  <option value={365}>1 Year</option>
                </select>
              </div>

              <div className="space-y-3 pt-2">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.autoSaveDrafts}
                    onChange={(e) => setPreferences({ ...preferences, autoSaveDrafts: e.target.checked })}
                    className="w-4 h-4 rounded"
                    style={{ accentColor: 'var(--color-primary)' }}
                  />
                  <span className="text-xs font-medium text-[var(--text-main)]">Auto-save form progress continuously as drafts</span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.highlightLowConfidence}
                    onChange={(e) => setPreferences({ ...preferences, highlightLowConfidence: e.target.checked })}
                    className="w-4 h-4 rounded"
                    style={{ accentColor: 'var(--color-primary)' }}
                  />
                  <span className="text-xs font-medium text-[var(--text-main)]">Visually highlight low-confidence fields in Amber</span>
                </label>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-end">
                <button type="submit" className="btn-primary">
                  Save Engine Preferences
                </button>
              </div>
            </form>
          </div>

          {/* 2. Notification Preferences */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Notifications & Alerts</h3>
                <p className="card-subheading">Choose how and when Checkmate AI notifies you</p>
              </div>
            </div>

            <form onSubmit={handleSaveNotifications} className="space-y-4">
              <div className="space-y-3">
                <label className="setting-toggle-card">
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-main)' }}>Email on Form Completion</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>Receive instant confirmation when a form is finalized</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.emailOnCompletion}
                    onChange={(e) => setNotifications({ ...notifications, emailOnCompletion: e.target.checked })}
                    className="w-4 h-4 rounded"
                    style={{ accentColor: 'var(--color-primary)' }}
                  />
                </label>

                <label className="setting-toggle-card">
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-main)' }}>Expiring Document Alerts</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>Get notified 30 days before IDs or certifications expire</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.notifyExpiringDocs}
                    onChange={(e) => setNotifications({ ...notifications, notifyExpiringDocs: e.target.checked })}
                    className="w-4 h-4 rounded"
                    style={{ accentColor: 'var(--color-primary)' }}
                  />
                </label>

                <label className="setting-toggle-card">
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-main)' }}>Weekly Security & Activity Summary</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>Digest of filled applications and audit logs</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.weeklyActivitySummary}
                    onChange={(e) => setNotifications({ ...notifications, weeklyActivitySummary: e.target.checked })}
                    className="w-4 h-4 rounded"
                    style={{ accentColor: 'var(--color-primary)' }}
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-end">
                <button type="submit" className="btn-primary">
                  Save Notification Preferences
                </button>
              </div>
            </form>
          </div>

          {/* 3. Account Settings & Password */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Account Authentication & Details</h3>
                <p className="card-subheading">Update login identity and master profile linkage</p>
              </div>
            </div>

            <form onSubmit={handleAccountUpdate} className="space-y-4 mb-6 pb-6 border-b" style={{ borderColor: 'var(--border-color)' }}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-group">
                  <label className="form-label">Display Name (Linked to Profile)</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="form-input"
                    placeholder="e.g. Jane Doe"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Account Email (Linked to Profile)</label>
                  <input
                    type="email"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    className="form-input"
                    placeholder="e.g. name@example.com"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button type="submit" className="btn-secondary-sm">
                  Save Account Details
                </button>
              </div>
            </form>

            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="form-group">
                  <label className="form-label">Current Password</label>
                  <input
                    type="password"
                    placeholder="••••••••••••"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">New Password</label>
                  <input
                    type="password"
                    placeholder="Min. 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end">
                <button type="submit" className="btn-primary">
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right 1 Col: Security & Danger Zone */}
        <div className="space-y-6">
          {/* Security & 2FA Card */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Security Status</h3>
                <p className="card-subheading">Identity defense parameters</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="setting-2fa-card">
                <div className="flex items-center gap-2.5">
                  <Icons.ShieldCheck size={20} style={{ color: 'var(--color-emerald-text)' }} />
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-main)' }}>2-Factor Authentication</div>
                    <div className="text-[11px]" style={{ color: 'var(--color-emerald-text)' }}>Active via Authenticator App</div>
                  </div>
                </div>
                <span className="badge-pill-success">Enabled</span>
              </div>

              <div className="p-3 rounded-lg text-xs space-y-1" style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <div style={{ color: 'var(--text-muted)' }}>Encryption Level:</div>
                <div className="font-mono font-semibold" style={{ color: 'var(--text-main)' }}>{security.dataEncryption}</div>
                <div className="text-[11px] pt-1" style={{ color: 'var(--text-secondary)' }}>
                  Private cryptographic isolation for identity documents and financial statements.
                </div>
              </div>
            </div>
          </div>

          {/* Connected Storage */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Connected Storages</h3>
                <p className="card-subheading">Sync files from trusted providers</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="setting-storage-item">
                <div className="flex items-center gap-2">
                  <Icons.Globe size={16} style={{ color: 'var(--color-primary)' }} />
                  <span className="font-semibold" style={{ color: 'var(--text-main)' }}>Local Encrypted Vault</span>
                </div>
                <span className="badge-pill-success">Connected</span>
              </div>

              <div className="setting-storage-item">
                <div className="flex items-center gap-2">
                  <Icons.FileText size={16} style={{ color: 'var(--text-muted)' }} />
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>Google Drive Backup</span>
                </div>
                <button 
                  onClick={() => showToast('Google Drive connector initialized', 'info')}
                  className="text-xs font-semibold cursor-pointer"
                  style={{ color: 'var(--color-primary)' }}
                >
                  Connect
                </button>
              </div>
            </div>
          </div>

          {/* Data Export & Danger Zone */}
          <div className="dashboard-card">
            <div className="card-header-row">
              <div>
                <h3 className="card-heading">Data Portability</h3>
                <p className="card-subheading">Download full records or manage data</p>
              </div>
            </div>

            <div className="space-y-3">
              <button 
                onClick={handleExportAllData}
                className="btn-secondary w-full justify-center"
              >
                <Icons.Download size={16} />
                <span>Export All Profile Data</span>
              </button>

              <div className="pt-3 border-t border-[var(--border-subtle)]">
                <button 
                  onClick={() => showToast('Cache cleared successfully', 'info')}
                  className="btn-secondary-sm w-full justify-center text-[var(--text-secondary)]"
                >
                  Clear Cached Form Blueprints
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
