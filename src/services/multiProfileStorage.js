/**
 * Multi-Profile Storage & Migration Service for ApplyIQ
 *
 * Manages:
 * - Multiple isolated user profiles with custom names and optional photos
 * - Safe backward migration of existing localStorage profile & documents into "My Personal Profile"
 * - Automatic provisioning of the isolated "ApplyIQ Demo Profile"
 * - Complete isolation of profile data, Document Vault metadata, completed applications, and activity history
 */

import {
  PROFILE_STORAGE_KEY,
  createBlankProfile,
  loadProfileFromStorage,
  saveProfileToStorage
} from './profileStorage.js';
import {
  STORAGE_DOCUMENTS_KEY,
  loadDocumentsMetadata,
  saveDocumentsMetadata,
  enforceCanonicalDocuments
} from './documentStorage.js';
import {
  DEMO_PROFILE_ID,
  DEMO_PROFILE_NAME,
  createDemoProfileData
} from '../data/demoProfileData.js';
import {
  encryptSensitiveVault,
  decryptSensitiveVault,
  deleteSensitiveVault,
  extractSensitiveSection
} from './sensitiveCrypto.js';

export const PROFILES_REGISTRY_KEY = 'applyiq_profiles_registry_v1';
export const MIGRATION_BACKUP_KEY = 'applyiq_migration_backup_v1';
export const DEFAULT_PERSONAL_PROFILE_ID = 'profile-personal-default';

export const getProfileDataKey = (profileId) => `applyiq_profile_data_${profileId}`;
export const getProfileDocsKey = (profileId) => `applyiq_profile_docs_${profileId}`;
export const getProfileAppsKey = (profileId) => `applyiq_profile_apps_${profileId}`;
export const getProfileActsKey = (profileId) => `applyiq_profile_acts_${profileId}`;
export const getProfileDemoFormsKey = (profileId) => `applyiq_profile_demo_forms_${profileId}`;

function hasLocalStorage() {
  return typeof window !== 'undefined' && Boolean(window.localStorage);
}

/**
 * Reads or initializes the multi-profile registry, performing safe one-time migration
 * for pre-existing ApplyIQ users so zero data is ever lost.
 *
 * @param {Object} [legacyFallbacks] Optional fallback arrays for brand-new installs
 * @returns {{ activeProfileId: string, profiles: Array, migratedFromLegacy: boolean }}
 */
export function initializeMultiProfileStore(legacyFallbacks = {}) {
  if (!hasLocalStorage()) {
    const demoMeta = {
      id: DEMO_PROFILE_ID,
      profileName: DEMO_PROFILE_NAME,
      isDemo: true,
      avatarPhoto: null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    const defaultMeta = {
      id: DEFAULT_PERSONAL_PROFILE_ID,
      profileName: 'My Personal Profile',
      isDemo: false,
      avatarPhoto: null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    return {
      activeProfileId: DEFAULT_PERSONAL_PROFILE_ID,
      profiles: [defaultMeta, demoMeta],
      migratedFromLegacy: false
    };
  }

  const rawRegistry = window.localStorage.getItem(PROFILES_REGISTRY_KEY);
  if (rawRegistry) {
    try {
      const parsed = JSON.parse(rawRegistry);
      if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        // Ensure Demo Profile exists in registry so classroom demos are always accessible
        const hasDemo = parsed.profiles.some(p => p.id === DEMO_PROFILE_ID);
        let registryChanged = false;
        let profiles = parsed.profiles.map((p) => {
          if (p.id === DEMO_PROFILE_ID && p.isDemo && p.profileName !== DEMO_PROFILE_NAME) {
            registryChanged = true;
            return { ...p, profileName: DEMO_PROFILE_NAME };
          }
          return p;
        });
        if (!hasDemo) {
          seedDemoStorageIfMissing();
          profiles = [
            ...profiles,
            {
              id: DEMO_PROFILE_ID,
              profileName: DEMO_PROFILE_NAME,
              isDemo: true,
              avatarPhoto: null,
              createdAt: Date.now(),
              updatedAt: Date.now()
            }
          ];
          registryChanged = true;
        }
        if (registryChanged) {
          saveRegistry({ activeProfileId: parsed.activeProfileId, profiles });
        }

        const activeExists = profiles.some(p => p.id === parsed.activeProfileId);
        const activeProfileId = activeExists ? parsed.activeProfileId : profiles[0].id;
        return { activeProfileId, profiles, migratedFromLegacy: false };
      }
    } catch (err) {
      console.warn('Checkmate AI: Corrupted profiles registry, recovering safely...', err);
    }
  }

  // --- SAFE ONE-TIME MIGRATION FROM LEGACY SINGLE-PROFILE STORAGE ---
  const legacyProfileRaw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
  const legacyDocsRaw = window.localStorage.getItem(STORAGE_DOCUMENTS_KEY);

  // Save rollback backup of raw legacy data before migrating
  if (legacyProfileRaw || legacyDocsRaw) {
    try {
      window.localStorage.setItem(
        MIGRATION_BACKUP_KEY,
        JSON.stringify({
          migratedAt: new Date().toISOString(),
          legacyProfileRaw: legacyProfileRaw ? JSON.parse(legacyProfileRaw) : null,
          legacyDocsRaw: legacyDocsRaw ? JSON.parse(legacyDocsRaw) : null
        })
      );
    } catch (err) {
      console.warn('Checkmate AI: Could not write migration backup:', err);
    }
  }

  const migratedProfile = legacyProfileRaw
    ? loadProfileFromStorage(PROFILE_STORAGE_KEY)
    : createBlankProfile();

  const legacyDocs = legacyDocsRaw
    ? loadDocumentsMetadata([], STORAGE_DOCUMENTS_KEY)
    : (Array.isArray(legacyFallbacks.documents) ? legacyFallbacks.documents : []);

  const migratedDocs = legacyDocs.map(doc => ({
    ...doc,
    profileId: DEFAULT_PERSONAL_PROFILE_ID
  }));

  const migratedApps = Array.isArray(legacyFallbacks.completedApplications)
    ? legacyFallbacks.completedApplications
    : [];
  const migratedActs = Array.isArray(legacyFallbacks.activities)
    ? legacyFallbacks.activities
    : [];

  // Persist migrated data into "My Personal Profile" scoped keys
  saveProfileToStorage(migratedProfile, getProfileDataKey(DEFAULT_PERSONAL_PROFILE_ID));
  saveDocumentsMetadata(migratedDocs, getProfileDocsKey(DEFAULT_PERSONAL_PROFILE_ID));
  saveProfileApplications(DEFAULT_PERSONAL_PROFILE_ID, migratedApps);
  saveProfileActivities(DEFAULT_PERSONAL_PROFILE_ID, migratedActs);

  // Provision isolated "Checkmate AI Demo Profile"
  seedDemoStorageIfMissing(true);

  const now = Date.now();
  const initialProfiles = [
    {
      id: DEFAULT_PERSONAL_PROFILE_ID,
      profileName: 'My Personal Profile',
      isDemo: false,
      avatarPhoto: null,
      createdAt: now,
      updatedAt: now
    },
    {
      id: DEMO_PROFILE_ID,
      profileName: DEMO_PROFILE_NAME,
      isDemo: true,
      avatarPhoto: null,
      createdAt: now,
      updatedAt: now
    }
  ];

  saveRegistry({
    activeProfileId: DEFAULT_PERSONAL_PROFILE_ID,
    profiles: initialProfiles
  });

  return {
    activeProfileId: DEFAULT_PERSONAL_PROFILE_ID,
    profiles: initialProfiles,
    migratedFromLegacy: Boolean(legacyProfileRaw || legacyDocsRaw)
  };
}

export function saveRegistry(registry) {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(PROFILES_REGISTRY_KEY, JSON.stringify(registry));
    return true;
  } catch (err) {
    console.error('Checkmate AI: Failed saving profiles registry:', err);
    return false;
  }
}

export function seedDemoStorageIfMissing(forceOverwrite = false) {
  if (!hasLocalStorage()) return createDemoProfileData();
  const existingData = window.localStorage.getItem(getProfileDataKey(DEMO_PROFILE_ID));
  if (existingData && !forceOverwrite) {
    return loadProfileBundle(DEMO_PROFILE_ID);
  }

  const demo = createDemoProfileData();
  saveProfileToStorage(demo.profile, getProfileDataKey(DEMO_PROFILE_ID));
  encryptSensitiveVault(DEMO_PROFILE_ID, extractSensitiveSection(demo.profile)).catch(() => {});
  saveDocumentsMetadata(demo.documents, getProfileDocsKey(DEMO_PROFILE_ID));
  saveProfileApplications(DEMO_PROFILE_ID, demo.completedApplications);
  saveProfileActivities(DEMO_PROFILE_ID, demo.activities);
  return demo;
}

/**
 * Persists a profile cleanly: masked/sanitized data goes to plain localStorage,
 * while full sensitive identity & bank numbers are AES-GCM encrypted separately.
 */
export async function saveProfileSecurely(profileId, profileObj) {
  const ok = saveProfileToStorage(profileObj, getProfileDataKey(profileId));
  await encryptSensitiveVault(profileId, extractSensitiveSection(profileObj)).catch(() => {});
  return ok;
}

/**
 * Hydrates decrypted AES-GCM sensitive fields into an in-memory profile object.
 */
export async function hydrateProfileSensitiveData(profileId, baseProfile) {
  const decrypted = await decryptSensitiveVault(profileId);
  if (!decrypted) {
    // If Demo Profile hasn't been encrypted in current keystore yet, hydrate from demo defaults
    if (profileId === DEMO_PROFILE_ID) {
      const demo = createDemoProfileData();
      await encryptSensitiveVault(DEMO_PROFILE_ID, extractSensitiveSection(demo.profile));
      const mergedIdentity = { ...(baseProfile.identity || {}) };
      Object.entries(demo.profile.identity || {}).forEach(([k, v]) => {
        if (!mergedIdentity[k] && v) {
          mergedIdentity[k] = v;
        }
      });
      return {
        ...baseProfile,
        identity: mergedIdentity,
        other: {
          ...(baseProfile.other || {}),
          bankAccountNumber: baseProfile.other?.bankAccountNumber || demo.profile.other.bankAccountNumber,
          ifscCode: baseProfile.other?.ifscCode || demo.profile.other.ifscCode
        }
      };
    }
    return baseProfile;
  }

  return {
    ...baseProfile,
    identity: {
      ...(baseProfile.identity || {}),
      ...(decrypted.identity || {})
    },
    other: {
      ...(baseProfile.other || {}),
      bankAccountNumber: decrypted.financial?.bankAccountNumber || baseProfile.other?.bankAccountNumber || '',
      ifscCode: decrypted.financial?.ifscCode || baseProfile.other?.ifscCode || ''
    }
  };
}

const LEGACY_FAKE_APP_IDS = new Set([
  'demo-app-1',
  'demo-app-2',
  'demo-app-3',
  'app-101',
  'app-102',
  'app-103',
  'app-104',
  'app-105'
]);

const LEGACY_FAKE_ACTIVITY_IDS = new Set([
  'demo-act-1',
  'demo-act-2',
  'act-1',
  'act-2',
  'act-3',
  'act-4',
  'act-5'
]);

export function loadProfileApplications(profileId) {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(getProfileAppsKey(profileId));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter(item => item && !LEGACY_FAKE_APP_IDS.has(item.id));
    if (cleaned.length !== parsed.length) {
      saveProfileApplications(profileId, cleaned);
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveProfileApplications(profileId, apps) {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(getProfileAppsKey(profileId), JSON.stringify(Array.isArray(apps) ? apps : []));
    return true;
  } catch {
    return false;
  }
}

export function loadProfileActivities(profileId) {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(getProfileActsKey(profileId));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter(item => item && !LEGACY_FAKE_ACTIVITY_IDS.has(item.id));
    if (cleaned.length !== parsed.length) {
      saveProfileActivities(profileId, cleaned);
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveProfileActivities(profileId, activities) {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(getProfileActsKey(profileId), JSON.stringify(Array.isArray(activities) ? activities : []));
    return true;
  } catch {
    return false;
  }
}

export function loadProfileDemoForms(profileId) {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(getProfileDemoFormsKey(profileId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProfileDemoForms(profileId, forms) {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(getProfileDemoFormsKey(profileId), JSON.stringify(Array.isArray(forms) ? forms : []));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the complete isolated data bundle for a specific profileId.
 */
export function loadProfileBundle(profileId) {
  if (profileId === DEMO_PROFILE_ID && hasLocalStorage() && !window.localStorage.getItem(getProfileDataKey(DEMO_PROFILE_ID))) {
    return seedDemoStorageIfMissing(true);
  }

  if (!hasLocalStorage()) {
    if (profileId === DEMO_PROFILE_ID) return createDemoProfileData();
    return {
      profile: createBlankProfile(),
      documents: [],
      completedApplications: [],
      activities: []
    };
  }

  const profile = loadProfileFromStorage(getProfileDataKey(profileId));
  const rawDocs = loadDocumentsMetadata([], getProfileDocsKey(profileId));
  const { canonicalDocuments } = enforceCanonicalDocuments(
    rawDocs.map(d => ({ ...d, profileId }))
  );
  const completedApplications = loadProfileApplications(profileId);
  const activities = loadProfileActivities(profileId);

  return {
    profile,
    documents: canonicalDocuments,
    completedApplications,
    activities
  };
}

/**
 * Creates a brand-new isolated profile with optional starter details and photo.
 */
export function createProfileRecord(registry, { profileName, fullName = '', email = '', phone = '', avatarPhoto = null }) {
  const cleanName = String(profileName || '').trim() || 'New Profile';
  const id = `profile-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const now = Date.now();

  const starterProfile = createBlankProfile();
  if (fullName.trim()) starterProfile.personal.fullName = fullName.trim();
  if (email.trim()) starterProfile.contact.email = email.trim();
  if (phone.trim()) starterProfile.contact.phone = phone.trim();

  const meta = {
    id,
    profileName: cleanName,
    isDemo: false,
    avatarPhoto: avatarPhoto || null,
    createdAt: now,
    updatedAt: now
  };

  const starterActivity = [];

  saveProfileToStorage(starterProfile, getProfileDataKey(id));
  saveDocumentsMetadata([], getProfileDocsKey(id));
  saveProfileApplications(id, []);
  saveProfileActivities(id, starterActivity);

  const updatedProfiles = [...(registry.profiles || []), meta];
  const nextRegistry = {
    activeProfileId: id,
    profiles: updatedProfiles
  };
  saveRegistry(nextRegistry);

  return {
    meta,
    registry: nextRegistry,
    bundle: {
      profile: starterProfile,
      documents: [],
      completedApplications: [],
      activities: starterActivity
    }
  };
}

/**
 * Updates profile display name or optional avatar photo in registry.
 */
export function updateProfileRegistryMeta(registry, profileId, updates = {}) {
  const nextProfiles = (registry.profiles || []).map(p => {
    if (p.id !== profileId) return p;
    return {
      ...p,
      ...(updates.profileName !== undefined ? { profileName: String(updates.profileName).trim() || p.profileName } : {}),
      ...(updates.avatarPhoto !== undefined ? { avatarPhoto: updates.avatarPhoto } : {}),
      updatedAt: Date.now()
    };
  });

  const nextRegistry = { ...registry, profiles: nextProfiles };
  saveRegistry(nextRegistry);
  return nextRegistry;
}

/**
 * Deletes a profile and removes ONLY its scoped localStorage data, returning its docIds
 * so the caller can also purge its IndexedDB binaries without affecting any other profile.
 */
export function deleteProfileRecord(registry, profileId) {
  const profiles = registry.profiles || [];
  if (profiles.length <= 1) {
    return {
      success: false,
      error: 'Cannot delete the only remaining profile. Create another profile first.'
    };
  }

  const target = profiles.find(p => p.id === profileId);
  if (!target) {
    return { success: false, error: 'Profile not found.' };
  }

  // Collect document IDs belonging solely to the deleted profile for IndexedDB cleanup
  const profileDocs = hasLocalStorage()
    ? loadDocumentsMetadata([], getProfileDocsKey(profileId))
    : [];
  const docIdsToDelete = profileDocs.map(d => d.id).filter(Boolean);

  if (hasLocalStorage()) {
    window.localStorage.removeItem(getProfileDataKey(profileId));
    window.localStorage.removeItem(getProfileDocsKey(profileId));
    window.localStorage.removeItem(getProfileAppsKey(profileId));
    window.localStorage.removeItem(getProfileActsKey(profileId));
    window.localStorage.removeItem(getProfileDemoFormsKey(profileId));
    window.localStorage.removeItem(getProfileOnlineSessionKey(profileId));
    deleteSensitiveVault(profileId);
  }

  const remainingProfiles = profiles.filter(p => p.id !== profileId);
  let nextActiveId = registry.activeProfileId;
  if (nextActiveId === profileId) {
    const preferred = remainingProfiles.find(p => !p.isDemo) || remainingProfiles[0];
    nextActiveId = preferred.id;
  }

  const nextRegistry = {
    activeProfileId: nextActiveId,
    profiles: remainingProfiles
  };
  saveRegistry(nextRegistry);

  return {
    success: true,
    deletedProfile: target,
    docIdsToDelete,
    registry: nextRegistry
  };
}

export function getProfileOnlineSessionKey(profileId) {
  return `applyiq_online_session_${profileId}`;
}

/**
 * Persists an active online automation draft/recovery snapshot strictly scoped to `profileId`.
 */
export function saveOnlineSessionSnapshot(profileId, snapshot) {
  if (!hasLocalStorage() || !profileId || !snapshot) return;
  try {
    window.localStorage.setItem(
      getProfileOnlineSessionKey(profileId),
      JSON.stringify({
        ...snapshot,
        profileId,
        savedAt: new Date().toISOString()
      })
    );
  } catch (err) {
    console.warn('Checkmate AI: Failed saving online session snapshot:', err);
  }
}

export function loadOnlineSessionSnapshot(profileId) {
  if (!hasLocalStorage() || !profileId) return null;
  try {
    const raw = window.localStorage.getItem(getProfileOnlineSessionKey(profileId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.profileId && parsed.profileId !== profileId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearOnlineSessionSnapshot(profileId) {
  if (!hasLocalStorage() || !profileId) return;
  try {
    window.localStorage.removeItem(getProfileOnlineSessionKey(profileId));
  } catch {
    // Ignore storage cleanup error
  }
}
