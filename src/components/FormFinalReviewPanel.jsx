import Icons from './Icons';
import { maskSensitiveValue } from '../services/sensitiveCrypto';
import {
  categorizeFormField,
  computeDetailedAnalysisSummary,
  formatCleanFieldValue,
  groupFieldsIntoSections,
  isReviewFieldPopulated,
  sanitizeDisplayText
} from '../services/formReviewOrganizer';

export default function FormFinalReviewPanel({
  formTitle,
  targetOrg,
  activeProfileMeta,
  fields = [],
  selectedSources = [],
  documents = [],
  revealedSensitiveIds = {},
  onToggleSensitiveReveal,
  isGeneratingPdf = false,
  onBackToSection,
  onGeneratePdf
}) {
  const summary = computeDetailedAnalysisSummary(fields);
  const groupedSections = groupFieldsIntoSections(fields);

  const missingRequiredFields = fields.filter(f => f.required && !isReviewFieldPopulated(f) && f.status !== 'skipped');
  const skippedFields = fields.filter(f => f.status === 'skipped');

  const declarationField = fields.find(f => f.resolvedSemanticKey === 'declarationAgreed' || f.semanticKey === 'declarationAgreed' || f.id === 'h_declaration_agreed');
  const signatureField = fields.find(f => f.type === 'signature' || f.semanticKey === 'signature');
  const declDateField = fields.find(f => f.resolvedSemanticKey === 'declarationDate' || f.semanticKey === 'declarationDate' || f.id === 'h_declaration_date');

  const declarationConfirmed = declarationField ? isReviewFieldPopulated(declarationField) : true;
  const signatureProvided = signatureField ? isReviewFieldPopulated(signatureField) : true;
  const pdfDisabled = isGeneratingPdf || summary.missingRequiredCount > 0;

  const attachedDocs = documents.filter(d => selectedSources.includes(d.name));

  return (
    <div className="dashboard-card space-y-6">
      {/* Header & Coverage Readiness */}
      <div className="section-card-header flex-wrap gap-3">
        <div>
          <h3 className="card-heading">Step 4: Final Review Before PDF Generation</h3>
          <p className="card-subheading">
            Review every value for <strong>{formTitle}</strong> ({activeProfileMeta?.profileName || 'Active Profile'}) — original blank PDF remains unchanged.
          </p>
        </div>
        <span className={summary.missingRequiredCount === 0 ? 'badge-pill-success' : 'badge-pill-warning'}>
          {summary.missingRequiredCount === 0
            ? `Ready (${summary.matchPercentage}% Filled)`
            : `${summary.missingRequiredCount} Required Remaining`}
        </span>
      </div>

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)]">
          <span className="text-[var(--text-muted)] block">Total Detected</span>
          <span className="text-xl font-bold text-[var(--text-main)]">{summary.totalDetected}</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-emerald-500/25">
          <span className="text-emerald-400 block">Profile Matched</span>
          <span className="text-xl font-bold text-emerald-300">{summary.matchedCount}</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-blue-500/25">
          <span className="text-blue-400 block">User Confirmed</span>
          <span className="text-xl font-bold text-blue-300">{summary.userConfirmedCount}</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)]">
          <span className="text-[var(--text-muted)] block">Intentionally Skipped</span>
          <span className="text-xl font-bold text-[var(--text-main)]">{summary.skippedCount}</span>
        </div>
        <div className={`p-3.5 rounded-2xl bg-[var(--bg-input)] border ${summary.missingRequiredCount > 0 ? 'border-rose-500/40' : 'border-[var(--border-color)]'}`}>
          <span className={summary.missingRequiredCount > 0 ? 'text-rose-300 block' : 'text-[var(--text-muted)] block'}>
            Missing Required
          </span>
          <span className={`text-xl font-bold ${summary.missingRequiredCount > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
            {summary.missingRequiredCount}
          </span>
        </div>
      </div>

      {/* Remaining Missing Required Blocker */}
      {missingRequiredFields.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/35 space-y-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Icons.AlertCircle size={18} className="text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold text-rose-200 text-sm">
                Complete {missingRequiredFields.length} Required Field{missingRequiredFields.length === 1 ? '' : 's'} to Enable PDF Generation
              </h4>
              <p className="text-rose-200/80 mt-0.5">
                Required items cannot be blank or fabricated. Return to the relevant section below to fill them in.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {missingRequiredFields.map(f => {
              const secId = categorizeFormField(f);
              return (
                <div
                  key={f.id}
                  className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-rose-500/25 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-main)] truncate">{sanitizeDisplayText(f.label)}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">Page {f.page || 1}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBackToSection(secId, 'missing_required')}
                    className="btn-outline-sm !text-[11px] !py-1 !px-2.5 flex-shrink-0"
                  >
                    Complete
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Declaration & Signature Status + Selected Attachments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm text-[var(--text-main)]">Declaration &amp; Signature Status</h4>
            <button
              type="button"
              onClick={() => onBackToSection('attachments_declaration', 'all')}
              className="text-[11px] font-semibold text-[#7DB4FF] hover:underline"
            >
              Edit Section
            </button>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between py-1 border-b border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">Declaration Confirmation</span>
              <span className={declarationConfirmed ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>
                {declarationConfirmed ? 'Confirmed by Applicant' : 'Pending Confirmation'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-[var(--border-subtle)]">
              <span className="text-[var(--text-secondary)]">Applicant Signature</span>
              <span className={signatureProvided ? 'text-emerald-300 font-semibold italic' : 'text-rose-300 font-semibold'}>
                {signatureProvided ? sanitizeDisplayText(signatureField?.value) : 'Missing Signature'}
              </span>
            </div>
            {declDateField && (
              <div className="flex items-center justify-between py-1">
                <span className="text-[var(--text-secondary)]">Declaration Date</span>
                <span className="text-[var(--text-main)] font-mono">
                  {sanitizeDisplayText(declDateField.value) || 'Not set'}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm text-[var(--text-main)]">
              Documents Selected for Attachment ({attachedDocs.length + (selectedSources.includes('Profile') ? 1 : 0)})
            </h4>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedSources.includes('Profile') && (
              <span className="badge-pill-indigo">Master Profile ({activeProfileMeta?.profileName})</span>
            )}
            {attachedDocs.length === 0 ? (
              <span className="text-[var(--text-muted)]">No extra Document Vault files selected</span>
            ) : (
              attachedDocs.map(doc => (
                <span key={doc.id} className="badge-pill-soft">
                  {doc.name}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Section-Grouped Values Ready for PDF Insertion */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-sm text-[var(--text-main)]">
            Values Queued for PDF Insertion (By Section)
          </h4>
          <span className="text-[11px] text-[var(--text-muted)]">Target Institution: {targetOrg}</span>
        </div>

        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {groupedSections.map(sec => {
            const populatedInSec = sec.allFields.filter(f => isReviewFieldPopulated(f));
            return (
              <div key={sec.id} className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text-main)]">{sec.title}</span>
                    <span className="badge-pill-soft text-[10px]">
                      {populatedInSec.length}/{sec.allFields.length} Populated
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBackToSection(sec.id, 'all')}
                    className="btn-outline-sm !text-[11px] !py-1 !px-2.5"
                  >
                    <Icons.Edit3 size={11} />
                    <span>Edit Section</span>
                  </button>
                </div>

                {populatedInSec.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)] italic">
                    No populated values in this section.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {populatedInSec.map(f => {
                      const revealed = Boolean(revealedSensitiveIds[f.id]);
                      const cleanVal = formatCleanFieldValue(f, maskSensitiveValue, revealed);
                      return (
                        <div
                          key={f.id}
                          className="px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] text-[var(--text-muted)] truncate">{sanitizeDisplayText(f.label)}</div>
                            <div className={`font-medium truncate ${f.sensitive && !revealed ? 'font-mono text-amber-300' : 'text-emerald-300'}`}>
                              {cleanVal}
                            </div>
                          </div>
                          {f.sensitive && (
                            <button
                              type="button"
                              onClick={() => onToggleSensitiveReveal(f.id)}
                              className="text-[10.5px] text-[var(--text-secondary)] hover:text-white flex-shrink-0"
                            >
                              {revealed ? 'Hide' : 'Reveal'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Intentionally Skipped Optional Fields */}
      {skippedFields.length > 0 && (
        <div className="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-color)] space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-[var(--text-main)]">
              Intentionally Skipped Optional Fields ({skippedFields.length})
            </h4>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {skippedFields.map(f => (
              <span key={f.id} className="badge-pill-slate">
                {sanitizeDisplayText(f.label)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between flex-wrap gap-3 pt-4 border-t border-[var(--border-subtle)]">
        <button type="button" onClick={() => onBackToSection('personal_family', 'all')} className="btn-secondary">
          <Icons.ArrowLeft size={16} />
          <span>Return &amp; Edit Sections</span>
        </button>

        <div className="flex items-center gap-3">
          {summary.missingRequiredCount > 0 && (
            <span className="text-xs text-rose-300 font-medium">
              Complete missing required fields to generate PDF
            </span>
          )}
          <button
            type="button"
            onClick={onGeneratePdf}
            disabled={pdfDisabled}
            className="btn-primary disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Icons.FileCheck size={16} />
            <span>{isGeneratingPdf ? 'Generating Multi-Page Filled PDF...' : 'Generate & Save Filled PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
