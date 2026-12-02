import { useState } from 'react';
import Icons from './Icons';
import { maskSensitiveValue } from '../services/sensitiveCrypto';
import { getAppropriateInputType } from '../services/smartFormProfileLearner';
import {
  categorizeFormField,
  formatCleanFieldValue,
  getFieldReviewStatus,
  isReviewFieldPopulated,
  sanitizeDisplayText
} from '../services/formReviewOrganizer';

const STATUS_BADGE_MAP = {
  matched: {
    label: 'Matched',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
  },
  user_confirmed: {
    label: 'User Confirmed',
    className: 'bg-blue-500/15 text-blue-300 border-blue-500/30'
  },
  needs_review: {
    label: 'Needs Review',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/35'
  },
  missing_required: {
    label: 'Missing Required',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/35'
  },
  missing_optional: {
    label: 'Missing Optional',
    className: 'bg-slate-700/60 text-slate-300 border-slate-600/50'
  },
  skipped: {
    label: 'Skipped',
    className: 'bg-slate-800/80 text-slate-400 border-slate-700/60'
  }
};

function normalizeCleanSource(rawSource = '') {
  const clean = sanitizeDisplayText(rawSource);
  if (!clean) return '';
  if (/^User Entry \(Pending Save Decision\)$/i.test(clean)) return 'User Input (Unsaved)';
  return clean;
}

function isYesNoOptionSet(options = []) {
  if (!Array.isArray(options) || options.length < 2 || options.length > 3) return false;
  const norm = options.map(o => String(o).trim().toLowerCase());
  const allowed = new Set(['yes', 'no', 'maybe']);
  return norm.every(o => allowed.has(o));
}

function isDocumentAttachmentField(field = {}) {
  const key = String(field.resolvedSemanticKey || field.semanticKey || '').toLowerCase();
  const label = String(field.label || '').toLowerCase();
  if (field.type === 'file' || field.type === 'image') return true;
  if (/^att(photo|semesters|degree|other|birth|identity|class10|class12|collegeid|resume|internship)$/i.test(key)) return true;
  return Boolean(field.type === 'checkbox' && /document attachment|supporting doc/i.test(label));
}

export default function FormFieldReviewCard({
  field,
  profile,
  isSensitiveRevealed = false,
  onToggleSensitiveReveal,
  onValueChange,
  onToggleMultiCheckbox,
  onSkipOptional,
  onSavePermissionDecision,
  onAttachDocumentFile,
  inspectSaveCandidateFn,
  savingFieldId = null
}) {
  const reviewStatus = getFieldReviewStatus(field);
  const isPopulated = isReviewFieldPopulated(field);
  const isSkipped = reviewStatus === 'skipped';

  // Open editor automatically for missing or needs-review fields, and collapse matched fields into clean summary cards until Edit is clicked
  const [isEditing, setIsEditing] = useState(
    () => reviewStatus === 'missing_required' || reviewStatus === 'missing_optional' || reviewStatus === 'needs_review'
  );
  const [uploadedSigFileName, setUploadedSigFileName] = useState('');
  const [attachedFileName, setAttachedFileName] = useState('');

  const statusMeta = STATUS_BADGE_MAP[reviewStatus] || STATUS_BADGE_MAP.matched;
  const cleanLabel = sanitizeDisplayText(field.label) || 'Untitled Field';
  const cleanSource = normalizeCleanSource(field.source);
  const cleanReason = sanitizeDisplayText(field.matchExplanation || field.semanticMatchReason);
  const cleanDisplayValue = isPopulated
    ? formatCleanFieldValue(field, maskSensitiveValue, isSensitiveRevealed)
    : '';

  const showEditor = !isSkipped && (isEditing || !isPopulated || reviewStatus === 'needs_review');

  const handleSignatureImageUpload = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setUploadedSigFileName(file.name);
    const derivedSignerName = sanitizeDisplayText(profile?.personal?.fullName) || file.name.replace(/\.[^/.]+$/, '');
    onValueChange(field.id, derivedSignerName);
    e.target.value = '';
  };

  const handleAttachmentUpload = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setAttachedFileName(file.name);
    if (typeof onAttachDocumentFile === 'function') {
      onAttachDocumentFile(field, file);
    } else if (field.type === 'image' || field.type === 'file') {
      onValueChange(field.id, file.name);
    } else if (field.multiSelect) {
      onValueChange(field.id, ['Attached']);
    } else {
      onValueChange(field.id, 'Attached');
    }
    e.target.value = '';
  };

  const isDeclarationField =
    field.resolvedSemanticKey === 'declarationAgreed' ||
    field.semanticKey === 'declarationAgreed' ||
    field.id === 'h_declaration_agreed';
  const renderAsRadio =
    field.type === 'radio' ||
    (!field.multiSelect && Array.isArray(field.options) && isYesNoOptionSet(field.options));
  const supportsFileAttachment = isDocumentAttachmentField(field);

  const sectionId = categorizeFormField(field);
  const cardToneClass =
    reviewStatus === 'missing_required'
      ? 'bg-rose-500/[0.06] border-rose-500/30'
      : reviewStatus === 'needs_review'
        ? 'bg-amber-500/[0.06] border-amber-500/30'
        : isSkipped
          ? 'bg-[var(--bg-input)]/55 border-[var(--border-subtle)] opacity-75'
          : 'bg-[var(--bg-input)] border-[var(--border-color)] hover:border-[var(--color-primary-border)]';

  return (
    <div
      data-field-id={field.id}
      data-section-id={sectionId}
      className={`p-4 rounded-2xl border transition-all ${cardToneClass}`}
    >
      {/* Top Row: Label, Required/Optional, Status Badge & Action Controls */}
      <div className="flex items-start justify-between flex-wrap gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-semibold text-[var(--text-main)]">{cleanLabel}</span>

            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                field.required
                  ? 'bg-rose-500/12 text-rose-300 border-rose-500/25'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border-[var(--border-color)]'
              }`}
            >
              {field.required ? 'Required' : 'Optional'}
            </span>

            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${statusMeta.className}`}>
              {statusMeta.label}
            </span>

            {Number(field.page) > 0 && (
              <span className="text-[10.5px] text-[var(--text-muted)]">Page {field.page}</span>
            )}
          </div>

          {/* Source Info, Matching Explanation & Status Guidance */}
          {isPopulated && (cleanSource || cleanReason) && (
            <div className="space-y-0.5">
              {cleanSource && (
                <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Icons.FileCheck size={12} className="text-emerald-400 flex-shrink-0" />
                  <span>Source: <strong className="text-[var(--text-main)] font-medium">{cleanSource}</strong></span>
                </div>
              )}
              {cleanReason && !cleanReason.includes('->') && (
                <div className="text-[11px] text-[var(--text-muted)]">
                  {cleanReason}
                </div>
              )}
            </div>
          )}

          {!isPopulated && !isSkipped && (
            <div
              className={`text-[11px] font-medium flex items-center gap-1.5 ${
                field.required ? 'text-rose-300' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icons.AlertCircle size={12} className="flex-shrink-0" />
              <span>
                {field.required
                  ? 'Missing required information — provide an answer below before generating the final PDF.'
                  : 'Optional information not found in your profile — enter a value or choose Skip Optional.'}
              </span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {field.sensitive && isPopulated && !isSkipped && (
            <button
              type="button"
              onClick={() => onToggleSensitiveReveal(field.id)}
              className="btn-outline-sm !text-[11px] !py-1 !px-2.5"
            >
              <Icons.Eye size={12} />
              <span>{isSensitiveRevealed ? 'Hide' : 'Reveal'}</span>
            </button>
          )}

          {isPopulated && !isSkipped && (
            <button
              type="button"
              onClick={() => setIsEditing(prev => !prev)}
              className="btn-outline-sm !text-[11px] !py-1 !px-2.5"
            >
              <Icons.Edit3 size={12} />
              <span>{isEditing ? 'Done' : 'Edit'}</span>
            </button>
          )}

          {!field.required && (
            <button
              type="button"
              onClick={() => {
                onSkipOptional(field.id);
                if (!isSkipped) setIsEditing(false);
              }}
              className={`btn-outline-sm !text-[11px] !py-1 !px-2.5 ${
                isSkipped ? '!border-blue-500/40 !text-blue-300' : ''
              }`}
            >
              {isSkipped ? 'Restore Field' : 'Skip Optional'}
            </button>
          )}
        </div>
      </div>

      {/* Skipped Optional State Display */}
      {isSkipped && (
        <div className="mt-2.5 text-[11.5px] text-[var(--text-muted)] italic">
          Intentionally skipped by user — this optional field will be left blank on the PDF.
        </div>
      )}

      {/* Clean Compact Read-Only Value Summary When Not Editing */}
      {!isSkipped && !showEditor && isPopulated && (
        <div className="mt-2.5 px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <span
            className={`text-xs font-medium break-words ${
              field.sensitive && !isSensitiveRevealed ? 'font-mono text-amber-300' : 'text-[var(--text-main)]'
            }`}
          >
            {cleanDisplayValue}
          </span>
          {field.saveDecision === 'saved' && (
            <span className="text-[10.5px] text-emerald-400 flex items-center gap-1 flex-shrink-0">
              <Icons.CheckCircle size={12} />
              <span>Saved to profile</span>
            </span>
          )}
        </div>
      )}

      {/* Interactive Type-Accurate Editor */}
      {showEditor && (
        <div className="mt-3 space-y-2.5">
          {isDeclarationField ? (
            <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={isPopulated}
                onChange={(e) =>
                  onValueChange(
                    field.id,
                    e.target.checked ? (field.options?.[0] || 'I agree and confirm') : ''
                  )
                }
                className="w-4 h-4 rounded cursor-pointer"
                style={{ accentColor: 'var(--color-primary)' }}
              />
              <span className="font-medium text-[var(--text-main)]">
                {field.options?.[0] || 'I confirm and agree to the applicant declaration'}
              </span>
            </label>
          ) : renderAsRadio && Array.isArray(field.options) ? (
            <div role="radiogroup" aria-label={cleanLabel} className="flex items-center gap-2 flex-wrap pt-0.5">
              {field.options.map(opt => {
                const selected = String(field.value || '').toLowerCase() === String(opt).toLowerCase();
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onValueChange(field.id, selected ? '' : opt)}
                    className={`px-3.5 py-1.5 rounded-full text-xs border font-medium transition-all cursor-pointer ${
                      selected
                        ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
                        : 'bg-[var(--bg-secondary)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--color-primary-border)]'
                    }`}
                  >
                    {selected ? '◉ ' : '○ '}
                    {opt}
                  </button>
                );
              })}
            </div>
          ) : field.type === 'dropdown' && Array.isArray(field.options) ? (
            <select
              aria-label={cleanLabel}
              value={String(field.value || '')}
              onChange={(e) => onValueChange(field.id, e.target.value)}
              className="form-select text-xs"
            >
              <option value="">-- Select an option --</option>
              {field.options.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          ) : field.type === 'checkbox' && Array.isArray(field.options) ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap pt-0.5">
                {field.options.map(opt => {
                  const selected = Array.isArray(field.value)
                    ? field.value.some(v => String(v).toLowerCase() === String(opt).toLowerCase())
                    : String(field.value || '').toLowerCase() === String(opt).toLowerCase();
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="checkbox"
                      aria-checked={selected}
                      onClick={() =>
                        field.multiSelect
                          ? onToggleMultiCheckbox(field.id, opt)
                          : onValueChange(field.id, selected ? '' : opt)
                      }
                      className={`px-3.5 py-1.5 rounded-full text-xs border font-medium transition-all cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
                          : 'bg-[var(--bg-secondary)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--color-primary-border)]'
                      }`}
                    >
                      {selected ? '☑ ' : '☐ '}
                      {opt}
                    </button>
                  );
                })}
              </div>
              {supportsFileAttachment && (
                <div className="flex items-center justify-between flex-wrap gap-2 px-3 py-2 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs">
                  <span className="text-[var(--text-secondary)]">
                    {attachedFileName ? `Attached file: ${attachedFileName}` : 'Upload supporting document (optional override)'}
                  </span>
                  <label className="btn-outline-sm !text-[11px] !py-1 !px-2.5 cursor-pointer">
                    <Icons.Upload size={12} />
                    <span>{attachedFileName ? 'Replace File' : 'Upload File'}</span>
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={handleAttachmentUpload} className="hidden" />
                  </label>
                </div>
              )}
            </div>
          ) : field.type === 'textarea' ? (
            <textarea
              aria-label={cleanLabel}
              rows={2}
              value={sanitizeDisplayText(field.value)}
              onChange={(e) => onValueChange(field.id, e.target.value)}
              placeholder={field.required ? 'Enter required details...' : 'Enter optional details...'}
              className="form-textarea text-xs"
            />
          ) : field.type === 'image' || field.type === 'file' ? (
            <div className="flex items-center justify-between flex-wrap gap-2 p-3 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] text-xs">
              <div className="min-w-0 flex-1">
                <div className="text-[var(--text-main)] font-medium truncate">
                  {attachedFileName || sanitizeDisplayText(field.value) || 'No file linked from Vault yet'}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Attach PNG, JPG, or PDF directly to this form field
                </div>
              </div>
              <label className="btn-secondary-sm cursor-pointer flex-shrink-0">
                <Icons.Upload size={13} />
                <span>{sanitizeDisplayText(field.value) ? 'Replace File' : 'Upload File'}</span>
                <input
                  type="file"
                  accept={field.type === 'image' ? 'image/png,image/jpeg' : '.pdf,.jpg,.jpeg,.png'}
                  onChange={handleAttachmentUpload}
                  className="hidden"
                />
              </label>
            </div>
          ) : field.type === 'signature' ? (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  aria-label={cleanLabel}
                  type="text"
                  value={sanitizeDisplayText(field.value)}
                  onChange={(e) => onValueChange(field.id, e.target.value)}
                  placeholder="Type your full signature manually (never auto-generated)"
                  className="form-input text-xs flex-1"
                />
                <label className="btn-secondary-sm cursor-pointer flex-shrink-0">
                  <Icons.Upload size={13} />
                  <span>{uploadedSigFileName ? `Signature: ${uploadedSigFileName}` : 'Upload Signature Image'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleSignatureImageUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {sanitizeDisplayText(field.value) && (
                <div className="px-3.5 py-2 rounded-xl bg-[var(--bg-secondary)] border border-emerald-500/25 flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">Signature Preview:</span>
                  <span className="italic font-serif text-base text-emerald-300">
                    {sanitizeDisplayText(field.value)}
                  </span>
                </div>
              )}
            </div>
          ) : (() => {
            const inputKind = getAppropriateInputType(field);
            const rawStr = sanitizeDisplayText(field.value);
            const isStrictNumber =
              (inputKind === 'number' || (inputKind === 'number_text' && !field.sensitive && /^\d*$/.test(rawStr) && /\byear\b|\bpin\b|postal|zip/i.test(field.label || '')));
            const htmlType = field.sensitive && !isSensitiveRevealed && isPopulated
              ? 'password'
              : isStrictNumber
                ? 'number'
                : (inputKind === 'email' ? 'email' : inputKind === 'tel' ? 'tel' : inputKind === 'date' ? 'date' : 'text');
            return (
              <input
                aria-label={cleanLabel}
                type={htmlType}
                inputMode={isStrictNumber || inputKind === 'number_text' ? 'numeric' : undefined}
                value={
                  field.sensitive && !isSensitiveRevealed && isPopulated
                    ? maskSensitiveValue(rawStr, field.semanticKey)
                    : rawStr
                }
                readOnly={Boolean(field.sensitive && !isSensitiveRevealed && isPopulated)}
                onChange={(e) => onValueChange(field.id, e.target.value)}
                placeholder={
                  inputKind === 'tel'
                    ? 'e.g. +91 98200 00101'
                    : inputKind === 'email'
                      ? 'e.g. name@example.com'
                      : isStrictNumber
                        ? 'Enter numeric value...'
                        : (field.required ? 'Enter required value...' : 'Enter optional value...')
                }
                className="form-input text-xs"
              />
            );
          })()}

          {/* Save-to-Profile Consent Prompt */}
          {field.saveDecision === 'pending' && isPopulated && typeof inspectSaveCandidateFn === 'function' && (() => {
            const info = inspectSaveCandidateFn(field, field.value, profile);
            return (
              <div className="p-3.5 rounded-2xl bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] space-y-2 text-xs">
                <div>
                  <div className="font-semibold text-[var(--text-main)]">
                    Would you like to save this information to your profile for future forms?
                  </div>
                  <div className="text-[11px] text-[#A8C8FF] mt-0.5">
                    Target: <strong>{info.target.sectionLabel}</strong> → <strong>{info.target.fieldLabel}</strong> (Source: User-provided)
                  </div>
                </div>

                {info.isSensitive && (
                  <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-[11px] text-amber-200">
                    <strong>Sensitive Field Notice:</strong> {info.sensitiveNotice}
                  </div>
                )}

                {info.hasConflict && (
                  <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-[11px] text-amber-200">
                    <strong>Conflict Detected:</strong> Profile currently has &ldquo;{info.isSensitive ? maskSensitiveValue(info.existingValue, info.target.fieldKey) : info.existingValue}&rdquo;. Choosing update replaces it in {info.target.sectionLabel}.
                  </div>
                )}

                <div className="flex items-center gap-2 flex-wrap pt-0.5">
                  <button
                    type="button"
                    disabled={savingFieldId === field.id}
                    onClick={() => onSavePermissionDecision(field, 'save', info.hasConflict)}
                    className="btn-primary-sm !text-[11px] !py-1.5 !px-3"
                  >
                    {savingFieldId === field.id
                      ? 'Saving...'
                      : info.hasConflict
                        ? 'Yes, update my profile.'
                        : 'Yes, save to my profile.'}
                  </button>
                  <button
                    type="button"
                    disabled={savingFieldId === field.id}
                    onClick={() => onSavePermissionDecision(field, 'form_only', false)}
                    className="btn-outline-sm !text-[11px] !py-1.5 !px-3"
                  >
                    No, use only for this form.
                  </button>
                </div>
              </div>
            );
          })()}

          {field.saveDecision === 'saved' && (
            <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
              <Icons.CheckCircle size={12} />
              <span>Saved to active profile — will auto-fill future forms.</span>
            </div>
          )}

          {field.saveDecision === 'form_only' && (
            <div className="text-[11px] text-[var(--text-muted)]">
              Using only for this form (not saved to profile).
            </div>
          )}
        </div>
      )}
    </div>
  );
}
