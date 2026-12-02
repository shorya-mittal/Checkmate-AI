import { useState } from 'react';
import Icons from './Icons';
import { getFieldReviewStatus, formatCleanFieldValue } from '../services/formReviewOrganizer';
import { maskSensitiveValue } from '../services/sensitiveCrypto';
import { inspectUserProvidedSaveCandidate } from '../services/smartFormProfileLearner';

function getStatusBadgeMeta(field) {
  if (field.validationError) {
    return { label: 'Portal Error', className: 'badge-pill-warning' };
  }
  const status = getFieldReviewStatus(field);
  switch (status) {
    case 'matched':
      return { label: 'Matched', className: 'badge-pill-success' };
    case 'needs_review':
      return { label: 'Low Confidence — Review', className: 'badge-pill-warning' };
    case 'missing_required':
      return { label: 'Missing Required', className: 'badge-pill-warning' };
    case 'skipped':
      return { label: 'Skipped Optional', className: 'badge-pill-primary' };
    default:
      return { label: 'Optional Missing', className: 'badge-pill-primary' };
  }
}

export default function OnlineFieldReviewCard({
  field,
  activeProfile,
  onUpdateValue,
  onToggleSkip,
  onSaveToProfile
}) {
  const [revealed, setRevealed] = useState(false);
  const [editing, setEditing] = useState(!field.value && field.type !== 'file');
  const [savedNotice, setSavedNotice] = useState('');
  const [allowOverwritePrompt, setAllowOverwritePrompt] = useState(false);

  const badge = getStatusBadgeMeta(field);
  const isSensitive = Boolean(field.isSensitive || /aadhaar|pan|passport|bank|ifsc/i.test(`${field.label} ${field.domName}`));
  const valString = String(field.value || '');
  const displayVal = formatCleanFieldValue(
    { ...field, sensitive: isSensitive },
    maskSensitiveValue,
    revealed
  );

  const saveCandidate = valString.trim()
    ? inspectUserProvidedSaveCandidate(field, field.value, activeProfile || {})
    : null;

  const showSavePrompt =
    Boolean(valString.trim()) &&
    field.type !== 'file' &&
    field.type !== 'declaration' &&
    field.userEdited &&
    !savedNotice;

  const handleSaveClick = (forceOverwrite = false) => {
    if (!onSaveToProfile) return;
    if (saveCandidate?.hasConflict && !forceOverwrite) {
      setAllowOverwritePrompt(true);
      return;
    }
    const res = onSaveToProfile(field, field.value, { allowOverwrite: forceOverwrite });
    if (res?.saved) {
      setAllowOverwritePrompt(false);
      setSavedNotice(`Saved to ${saveCandidate?.target?.sectionLabel || 'Profile'}`);
    }
  };

  const renderControl = () => {
    if (field.type === 'file') {
      return (
        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          {field.value ? (
            <span className="badge-pill-success">Selected: {field.value}</span>
          ) : (
            <span>Configure and approve document in the Document Upload panel below.</span>
          )}
        </div>
      );
    }

    if (field.type === 'yes_no' || field.type === 'yes_no_maybe' || (field.type === 'radio' && field.options?.length > 0)) {
      const opts = field.options?.length > 0
        ? field.options
        : field.type === 'yes_no_maybe'
          ? ['Yes', 'No', 'Maybe']
          : ['Yes', 'No'];
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {opts.map((opt) => {
            const selected = valString.toLowerCase() === String(opt).toLowerCase();
            return (
              <label
                key={opt}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 14px',
                  borderRadius: 999,
                  cursor: 'pointer',
                  background: selected ? 'rgba(62, 139, 255, 0.16)' : 'var(--bg-secondary)',
                  border: selected ? '1px solid var(--color-primary)' : '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem'
                }}
              >
                <input
                  type="radio"
                  name={`online_${field.id}`}
                  value={opt}
                  checked={selected}
                  onChange={() => onUpdateValue(field.id, opt)}
                />
                <span>{opt}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (field.type === 'dropdown' && field.options?.length > 0) {
      return (
        <select
          className="form-select"
          value={valString}
          onChange={(e) => onUpdateValue(field.id, e.target.value)}
        >
          <option value="">Select an option…</option>
          {field.options.map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      );
    }

    if (field.type === 'checkbox' && Array.isArray(field.options) && field.options.length > 0) {
      const currentSelected = valString
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {field.options.map((opt) => {
            const isChecked = currentSelected.some((c) => c.toLowerCase() === String(opt).toLowerCase());
            return (
              <label
                key={opt}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 14px',
                  borderRadius: 12,
                  cursor: 'pointer',
                  background: isChecked ? 'rgba(62, 139, 255, 0.14)' : 'var(--bg-secondary)',
                  border: isChecked ? '1px solid var(--color-primary)' : '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem'
                }}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...currentSelected, opt]
                      : currentSelected.filter((c) => c.toLowerCase() !== String(opt).toLowerCase());
                    onUpdateValue(field.id, next.join(', '));
                  }}
                />
                <span>{opt}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (field.type === 'declaration' || field.type === 'checkbox') {
      const checked = /^(yes|true|confirmed|checked|on)$/i.test(valString.trim());
      return (
        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            padding: '10px 14px',
            borderRadius: 12,
            cursor: 'pointer',
            background: checked ? 'rgba(62, 139, 255, 0.14)' : 'var(--bg-secondary)',
            border: checked ? '1px solid var(--color-primary)' : '1px solid var(--border-color)',
            color: 'var(--text-primary)',
            fontSize: '0.88rem'
          }}
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onUpdateValue(field.id, e.target.checked ? (field.type === 'declaration' ? 'Confirmed' : 'Yes') : '')}
            style={{ marginTop: 3 }}
          />
          <span>{field.questionText || field.label}</span>
        </label>
      );
    }

    if (!editing && valString) {
      return (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: 'var(--bg-input)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-primary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10
          }}
        >
          <span style={{ wordBreak: 'break-word' }}>{displayVal}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            {isSensitive && (
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => setRevealed((prev) => !prev)}
              >
                <Icons.Eye size={14} />
                {revealed ? 'Hide' : 'Reveal'}
              </button>
            )}
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => setEditing(true)}
            >
              <Icons.Edit3 size={14} />
              Edit
            </button>
          </div>
        </div>
      );
    }

    if (field.type === 'textarea') {
      return (
        <textarea
          className="form-input"
          rows={3}
          value={valString}
          placeholder={`Enter ${field.label}`}
          onChange={(e) => onUpdateValue(field.id, e.target.value)}
        />
      );
    }

    const htmlInputType =
      field.type === 'date'
        ? 'date'
        : field.type === 'number'
          ? 'number'
          : field.type === 'email'
            ? 'email'
            : field.type === 'tel'
              ? 'tel'
              : 'text';

    return (
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          type={htmlInputType}
          className="form-input"
          value={valString}
          placeholder={`Enter ${field.label}`}
          onChange={(e) => onUpdateValue(field.id, e.target.value)}
        />
        {valString && editing && (
          <button
            type="button"
            className="btn-outline-sm"
            onClick={() => setEditing(false)}
          >
            Done
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      className="dashboard-card"
      style={{
        padding: 16,
        background: 'var(--bg-card)',
        border: field.validationError
          ? '1px solid var(--color-danger, #ef4444)'
          : '1px solid var(--border-color)'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
            {field.questionText || field.label}
            {field.required && <span style={{ color: 'var(--color-primary)', marginLeft: 4 }}>*</span>}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
            Source: <strong>{field.source || 'Missing'}</strong>
            {field.confidence ? ` • ${Math.round(field.confidence <= 1 ? field.confidence * 100 : field.confidence)}% confidence` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={badge.className}>{badge.label}</span>
          {!field.required && field.type !== 'file' && (
            <button
              type="button"
              className="btn-outline-sm"
              onClick={() => onToggleSkip(field.id)}
            >
              {field.skipped ? 'Unskip' : 'Skip Optional'}
            </button>
          )}
        </div>
      </div>

      {!field.skipped && renderControl()}

      {field.validationError && (
        <div style={{ marginTop: 8, fontSize: '0.82rem', color: '#f87171', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icons.AlertCircle size={14} />
          <span>{field.validationError}</span>
        </div>
      )}

      {showSavePrompt && (
        <div
          style={{
            marginTop: 10,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            fontSize: '0.82rem'
          }}
        >
          <span style={{ color: 'var(--text-secondary)' }}>
            {allowOverwritePrompt
              ? `Profile already has "${saveCandidate?.existingValue}". Replace with "${valString}"?`
              : saveCandidate?.sensitiveNotice || `Save "${field.label}" to your active Checkmate AI profile?`}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {allowOverwritePrompt ? (
              <>
                <button type="button" className="btn-outline-sm" onClick={() => handleSaveClick(true)}>
                  Yes, Overwrite
                </button>
                <button type="button" className="btn-outline-sm" onClick={() => setAllowOverwritePrompt(false)}>
                  Keep Existing
                </button>
              </>
            ) : (
              <button type="button" className="btn-secondary" onClick={() => handleSaveClick(false)}>
                Save to Profile
              </button>
            )}
          </div>
        </div>
      )}

      {savedNotice && (
        <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--color-success, #22c55e)' }}>
          ✓ {savedNotice}
        </div>
      )}
    </div>
  );
}
