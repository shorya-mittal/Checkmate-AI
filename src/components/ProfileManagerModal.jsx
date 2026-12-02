import { useState } from 'react';
import Modal from './Modal';
import Icons from './Icons';
import { useApp } from '../context/AppContext';
import { loadProfileBundle } from '../services/multiProfileStorage';

/**
 * Resize an uploaded optional profile photo to a compact 160x160 JPEG thumbnail
 * so localStorage remains fast and under quota limits.
 */
function resizeAvatarPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Failed reading image file.'));
    reader.readAsDataURL(file);
  });
}

function ProfileManagerContent({
  mode,
  targetMeta,
  profilesCount,
  closeProfileManager,
  createProfile,
  updateProfileMeta,
  deleteProfile,
  showToast
}) {
  const [profileName, setProfileName] = useState(mode === 'edit' && targetMeta ? (targetMeta.profileName || '') : '');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarPhoto, setAvatarPhoto] = useState(mode === 'edit' && targetMeta ? (targetMeta.avatarPhoto || null) : null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a PNG or JPG image for the profile photo.', 'warning');
      return;
    }
    try {
      const dataUrl = await resizeAvatarPhoto(file);
      setAvatarPhoto(dataUrl);
    } catch {
      showToast('Could not load selected image.', 'error');
    }
    e.target.value = '';
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!profileName.trim()) {
      showToast('Please enter a profile name (e.g. My Student Profile).', 'warning');
      return;
    }
    createProfile({
      profileName: profileName.trim(),
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      avatarPhoto
    });
    closeProfileManager();
  };

  const handleEditSubmit = (e) => {
    e.preventDefault();
    if (!targetMeta) return;
    if (!profileName.trim()) {
      showToast('Profile name cannot be empty.', 'warning');
      return;
    }
    updateProfileMeta(targetMeta.id, {
      profileName: profileName.trim(),
      avatarPhoto
    });
    closeProfileManager();
  };

  const handleConfirmDelete = async () => {
    if (!targetMeta) return;
    setIsDeleting(true);
    try {
      await deleteProfile(targetMeta.id);
      closeProfileManager();
    } finally {
      setIsDeleting(false);
    }
  };

  const targetBundle = mode === 'delete' && targetMeta ? loadProfileBundle(targetMeta.id) : null;
  const targetDocCount = targetBundle?.documents?.length || 0;
  const targetAppCount = targetBundle?.completedApplications?.length || 0;
  const isOnlyProfile = profilesCount <= 1;

  if (mode === 'create') {
    return (
      <form onSubmit={handleCreateSubmit} className="space-y-4">
        <p className="text-xs text-slate-400">
          Each profile maintains its own separate Document Vault, education history, completed forms, and SHA-256 duplicate index.
        </p>

        <div className="flex items-center gap-4 p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="w-14 h-14 rounded-full bg-[var(--bg-input)] border border-[var(--border-color)] overflow-hidden flex items-center justify-center flex-shrink-0">
            {avatarPhoto ? (
              <img src={avatarPhoto} alt="Profile preview" className="w-full h-full object-cover" />
            ) : (
              <Icons.User size={24} className="text-slate-400" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-white">Profile Photo (Optional)</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Displayed in the profile switcher</div>
            <div className="flex items-center gap-2 mt-2">
              <label className="btn-secondary text-[11px] py-1 px-2.5 cursor-pointer inline-flex items-center gap-1">
                <Icons.Camera size={12} />
                <span>{avatarPhoto ? 'Change Photo' : 'Upload Photo'}</span>
                <input type="file" accept="image/png,image/jpeg" onChange={handlePhotoChange} className="hidden" />
              </label>
              {avatarPhoto && (
                <button
                  type="button"
                  onClick={() => setAvatarPhoto(null)}
                  className="text-[11px] text-rose-400 hover:text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="form-group">
            <label className="form-label">Profile Name *</label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="e.g. My Student Profile, My Professional Profile"
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Full Legal Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Priya Sharma (optional, can fill later)"
              className="form-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="form-input"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
          <button type="button" onClick={closeProfileManager} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" className="btn-primary text-xs">
            <Icons.Plus size={14} />
            <span>Create Profile</span>
          </button>
        </div>
      </form>
    );
  }

  if (mode === 'edit' && targetMeta) {
    return (
      <form onSubmit={handleEditSubmit} className="space-y-4">
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="w-14 h-14 rounded-full bg-[var(--bg-input)] border border-[var(--border-color)] overflow-hidden flex items-center justify-center flex-shrink-0">
            {avatarPhoto ? (
              <img src={avatarPhoto} alt={targetMeta.profileName} className="w-full h-full object-cover" />
            ) : (
              <Icons.User size={24} className="text-slate-400" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-white">Profile Photo</div>
            <div className="flex items-center gap-2 mt-2">
              <label className="btn-secondary text-[11px] py-1 px-2.5 cursor-pointer inline-flex items-center gap-1">
                <Icons.Camera size={12} />
                <span>{avatarPhoto ? 'Replace Photo' : 'Upload Photo'}</span>
                <input type="file" accept="image/png,image/jpeg" onChange={handlePhotoChange} className="hidden" />
              </label>
              {avatarPhoto && (
                <button
                  type="button"
                  onClick={() => setAvatarPhoto(null)}
                  className="text-[11px] text-rose-400 hover:text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Profile Name *</label>
          <input
            type="text"
            required
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            className="form-input"
            disabled={targetMeta.isDemo}
          />
          {targetMeta.isDemo && (
            <span className="text-[11px] text-slate-400 mt-1 block">
              The Demo Profile keeps its reserved name for classroom identification.
            </span>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
          <button type="button" onClick={closeProfileManager} className="btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" className="btn-primary text-xs">
            <Icons.CheckCircle size={14} />
            <span>Save Changes</span>
          </button>
        </div>
      </form>
    );
  }

  if (mode === 'delete' && targetMeta) {
    return (
      <div className="space-y-4">
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-3">
          <Icons.AlertCircle size={20} className="text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs">
            <h4 className="font-semibold text-white text-sm">
              Permanently delete &ldquo;{targetMeta.profileName}&rdquo;?
            </h4>
            <p className="text-slate-300 leading-relaxed">
              Deleting this profile will permanently remove its profile fields,{' '}
              <strong className="text-rose-200">{targetDocCount} associated document{targetDocCount === 1 ? '' : 's'}</strong>,{' '}
              and <strong className="text-rose-200">{targetAppCount} completed application{targetAppCount === 1 ? '' : 's'}</strong>.
            </p>
            <p className="text-emerald-300/90 text-[11px]">
              Other profiles and their Document Vaults will remain completely untouched.
            </p>
          </div>
        </div>

        {isOnlyProfile && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
            You cannot delete the only remaining profile. Create another profile first before deleting this one.
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
          <button type="button" onClick={closeProfileManager} className="btn-secondary text-xs">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={isOnlyProfile || isDeleting}
            className="btn-primary text-xs !bg-rose-600 hover:!bg-rose-500 disabled:opacity-50"
          >
            <Icons.Trash2 size={14} />
            <span>{isDeleting ? 'Deleting...' : 'Delete Profile & Its Data'}</span>
          </button>
        </div>
      </div>
    );
  }

  return null;
}

export default function ProfileManagerModal() {
  const {
    profiles,
    activeProfileId,
    profileModalState,
    closeProfileManager,
    createProfile,
    updateProfileMeta,
    deleteProfile,
    showToast
  } = useApp();

  const { isOpen, mode, targetProfileId } = profileModalState;
  if (!isOpen) return null;

  const targetMeta = profiles.find(p => p.id === (targetProfileId || activeProfileId)) || profiles[0];
  const modalTitle =
    mode === 'create'
      ? 'Create New Profile'
      : mode === 'edit'
      ? `Edit Profile: ${targetMeta?.profileName || ''}`
      : `Delete Profile: ${targetMeta?.profileName || ''}`;

  return (
    <Modal isOpen={isOpen} onClose={closeProfileManager} title={modalTitle} maxWidth="max-w-lg">
      <ProfileManagerContent
        key={`${mode}-${targetMeta?.id || 'new'}`}
        mode={mode}
        targetMeta={targetMeta}
        profilesCount={profiles.length}
        closeProfileManager={closeProfileManager}
        createProfile={createProfile}
        updateProfileMeta={updateProfileMeta}
        deleteProfile={deleteProfile}
        showToast={showToast}
      />
    </Modal>
  );
}
