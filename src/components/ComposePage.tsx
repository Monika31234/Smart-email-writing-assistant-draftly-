import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  FilePlus2,
  Gauge,
  Globe,
  Languages,
  Loader2,
  LogIn,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  SpellCheck,
  Type as TypeIcon,
  Wand2,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  EmailTone,
  GenerationMode,
  RecipientRole,
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
  TransformAction,
} from '../types/email';
import { analyzeEmailQuality } from '../utils/emailAnalyzer';

export interface ComparisonState {
  actionLabel: string;
  originalSubject: string;
  originalBody: string;
  improvedSubject: string;
  improvedBody: string;
  improvements: string[];
  mode: GenerationMode;
}

interface ComposePageProps {
  recipientRole: string;
  purpose: string;
  tone: EmailTone;
  language: SupportedLanguage;
  translateLanguage: SupportedLanguage;
  keyPoints: string;
  subject: string;
  body: string;
  editingDraftId: string | null;
  generationMode: GenerationMode | null;
  useMockMode: boolean;
  aiConfigured: boolean | null;
  isGenerating: boolean;
  transformingAction: TransformAction | null;
  isSaving: boolean;
  validationError: string | null;
  saveSuccessMessage: string | null;
  comparison: ComparisonState | null;
  user: User | null;
  onChangeRecipientRole: (val: string) => void;
  onChangePurpose: (val: string) => void;
  onChangeTone: (val: EmailTone) => void;
  onChangeLanguage: (val: SupportedLanguage) => void;
  onChangeTranslateLanguage: (val: SupportedLanguage) => void;
  onChangeKeyPoints: (val: string) => void;
  onChangeSubject: (val: string) => void;
  onChangeBody: (val: string) => void;
  onToggleMockMode: (val: boolean) => void;
  onGenerate: () => void;
  onTransform: (action: TransformAction) => void;
  onOpenSubjectLines: () => void;
  onApplyImproved: () => void;
  onDismissComparison: () => void;
  onSaveDraft: () => void;
  onClearDraft: () => void;
  onNewDraft: () => void;
  onApplyPreset: (role: RecipientRole, tone: EmailTone, purpose: string, keyPoints: string) => void;
  onSignIn: () => void;
  onNotify: (msg: string) => void;
}

const RECIPIENT_OPTIONS: RecipientRole[] = [
  'Faculty',
  'Club Member',
  'Administrative Staff',
  'External Sponsor',
  'Professor',
  'HOD',
  'Club Coordinator',
  'University Administration',
  'Hiring Manager',
  'Colleague',
  'Client',
  'Other',
];

const TONE_OPTIONS: EmailTone[] = [
  'Professional',
  'Formal',
  'Friendly',
  'Casual',
  'Persuasive',
  'Confident',
  'Polite',
  'Enthusiastic',
  'Apologetic',
  'Respectful',
  'Urgent',
];

const QUICK_PRESETS: {
  label: string;
  role: RecipientRole;
  tone: EmailTone;
  purpose: string;
  keyPoints: string;
}[] = [
  {
    label: 'Project guidance',
    role: 'Faculty',
    tone: 'Respectful',
    purpose: 'Request a 15-minute meeting to review our final-year project milestone',
    keyPoints: 'Completed prototype backend\nNeed feedback on evaluation plan\nAvailable Tue/Thu afternoons',
  },
  {
    label: 'Assignment extension',
    role: 'Professor',
    tone: 'Formal',
    purpose: 'Request a 48-hour extension for the upcoming lab assignment submission',
    keyPoints: 'Completed initial implementation\nFacing unexpected health recovery\nCommitted to submitting by Friday 5 PM',
  },
  {
    label: 'Club sponsorship',
    role: 'External Sponsor',
    tone: 'Persuasive',
    purpose: 'Invite organization to sponsor our university tech fest hackathon',
    keyPoints: 'Expected 400+ engineering student participants\nBrand visibility & workshop slot\nSponsorship deck ready to share',
  },
  {
    label: 'Internship application',
    role: 'Hiring Manager',
    tone: 'Enthusiastic',
    purpose: 'Apply for a software engineering summer internship and highlight relevant projects',
    keyPoints: 'Final-year Computer Engineering student\nBuilt full-stack web apps with React & PostgreSQL\nResume attached for review',
  },
];

export const ComposePage: React.FC<ComposePageProps> = ({
  recipientRole,
  purpose,
  tone,
  language,
  translateLanguage,
  keyPoints,
  subject,
  body,
  editingDraftId,
  generationMode,
  useMockMode,
  aiConfigured,
  isGenerating,
  transformingAction,
  isSaving,
  validationError,
  saveSuccessMessage,
  comparison,
  user,
  onChangeRecipientRole,
  onChangePurpose,
  onChangeTone,
  onChangeLanguage,
  onChangeTranslateLanguage,
  onChangeKeyPoints,
  onChangeSubject,
  onChangeBody,
  onToggleMockMode,
  onGenerate,
  onTransform,
  onOpenSubjectLines,
  onApplyImproved,
  onDismissComparison,
  onSaveDraft,
  onClearDraft,
  onNewDraft,
  onApplyPreset,
  onSignIn,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedImproved, setCopiedImproved] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [showAnalyzer, setShowAnalyzer] = useState(true);

  const editorSectionRef = useRef<HTMLElement | null>(null);
  const comparisonSectionRef = useRef<HTMLElement | null>(null);
  const wasGeneratingRef = useRef(false);
  const prevComparisonRef = useRef<ComparisonState | null>(null);

  useEffect(() => {
    if (wasGeneratingRef.current && !isGenerating && body.trim().length > 0) {
      editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    wasGeneratingRef.current = isGenerating;
  }, [isGenerating, body]);

  useEffect(() => {
    if (!prevComparisonRef.current && comparison) {
      comparisonSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    prevComparisonRef.current = comparison;
  }, [comparison]);

  const hasDraft = subject.trim().length > 0 || body.trim().length > 0;
  const hasBody = body.trim().length > 0;
  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;
  const charCount = body.length;

  const qualityReport = useMemo(
    () => analyzeEmailQuality(subject, body, tone),
    [subject, body, tone]
  );

  const isPresetRole = RECIPIENT_OPTIONS.includes(recipientRole as RecipientRole);
  const selectValue = isPresetRole ? recipientRole : 'Other';

  const handleCopyEmail = async () => {
    if (!body.trim() && !subject.trim()) return;
    const text = subject.trim() ? `Subject: ${subject.trim()}\n\n${body}` : body;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    onNotify('Email copied to clipboard. Paste it into your mail client to send manually.');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyImproved = async () => {
    if (!comparison) return;
    const text = comparison.improvedSubject
      ? `Subject: ${comparison.improvedSubject}\n\n${comparison.improvedBody}`
      : comparison.improvedBody;
    await navigator.clipboard.writeText(text);
    setCopiedImproved(true);
    onNotify('Improved email copied to clipboard.');
    setTimeout(() => setCopiedImproved(false), 1800);
  };

  const handleShortcutKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isGenerating) {
      e.preventDefault();
      onGenerate();
    }
  };

  const quickTools: {
    id: TransformAction;
    label: string;
    tooltip: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'rewrite',
      label: 'Rewrite Email',
      tooltip: 'Rewrite your current email clearly while preserving facts',
      icon: <RefreshCw className="w-3.5 h-3.5" />,
    },
    {
      id: 'improve',
      label: 'Improve Email',
      tooltip: 'Enhance flow, clarity, and professionalism',
      icon: <Wand2 className="w-3.5 h-3.5" />,
    },
    {
      id: 'grammar',
      label: 'Fix Grammar',
      tooltip: 'Correct grammar, spelling, and punctuation errors',
      icon: <SpellCheck className="w-3.5 h-3.5" />,
    },
    {
      id: 'tone',
      label: `Apply ${tone} Tone`,
      tooltip: `Adapt the current draft to match the selected ${tone} tone`,
      icon: <Sliders className="w-3.5 h-3.5" />,
    },
    {
      id: 'shorten',
      label: 'Shorten Email',
      tooltip: 'Make the email concise and easier to scan',
      icon: <Minimize2 className="w-3.5 h-3.5" />,
    },
    {
      id: 'expand',
      label: 'Expand Email',
      tooltip: 'Add helpful context and polite transitions',
      icon: <Maximize2 className="w-3.5 h-3.5" />,
    },
    {
      id: 'subject',
      label: 'Generate Subject Line',
      tooltip: 'Create a sharp subject line from your email body',
      icon: <TypeIcon className="w-3.5 h-3.5" />,
    },
  ];

  const isBusy = isGenerating || transformingAction !== null;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      {/* Page Heading */}
      <div className="relative rounded-3xl overflow-hidden border border-[#F0D7E2] bg-gradient-to-r from-[#FFF8FA] via-[#F8E3EC] to-[#FFF8FA] px-6 py-8 text-center shadow-xs">
        <img
          src="/src/assets/images/tips_editorial_desk_1796801816103.jpg"
          alt="Minimalist study desk with laptop and linen notebook"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#FFF8FA]/88 via-[#F8E3EC]/80 to-[#FFF8FA]/88"
        />
        <div className="relative z-10 space-y-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#402038] [text-wrap:balance]">
            What would you like to{' '}
            <span className="text-[#A33D70]">write?</span>
          </h1>
          <p className="text-sm sm:text-base text-[#5E3B54]">
            Generate a fresh draft, transform tone or length, compare before &amp; after, and verify quality before copying.
          </p>
        </div>
      </div>

      {/* Compose Form Card */}
      <section
        aria-label="Compose Email Form"
        onKeyDown={handleShortcutKeyDown}
        className="bg-white rounded-3xl border border-[#F0D7E2] shadow-sm p-6 sm:p-8 space-y-6"
      >
        {/* Quick Scenario Starters */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F8E3EC]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#6E4D63] mr-1">Quick fill:</span>
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onApplyPreset(preset.role, preset.tone, preset.purpose, preset.keyPoints)
                }
                className="px-3 py-1.5 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onNewDraft}
            title="Reset all fields for a fresh email"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#6E4D63] hover:text-[#402038] hover:bg-[#FFF8FA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Generate New Email</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Recipient Role Dropdown */}
          <div className="space-y-2">
            <label
              htmlFor="recipient-role"
              className="block text-sm font-bold text-[#402038]"
            >
              Who are you writing to? <span className="text-[#A33D70]">*</span>
            </label>
            <select
              id="recipient-role"
              value={selectValue}
              onChange={(e) => {
                const val = e.target.value;
                onChangeRecipientRole(val === 'Other' ? '' : val);
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-xl text-[#402038] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC] transition-all"
            >
              {RECIPIENT_OPTIONS.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
            {selectValue === 'Other' && (
              <input
                type="text"
                value={recipientRole}
                onChange={(e) => onChangeRecipientRole(e.target.value)}
                placeholder="Specify recipient role (e.g. Lab Instructor)"
                aria-label="Custom recipient role"
                className="w-full px-3.5 py-2 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] placeholder:text-[#9A7A90] focus:bg-white focus:outline-none focus:border-[#A33D70]"
              />
            )}
          </div>

          {/* Mandatory Purpose Input */}
          <div className="space-y-2">
            <label
              htmlFor="email-purpose"
              className="block text-sm font-bold text-[#402038]"
            >
              Email purpose <span className="text-[#A33D70]">*</span>
            </label>
            <input
              id="email-purpose"
              type="text"
              dir="auto"
              value={purpose}
              onChange={(e) => onChangePurpose(e.target.value)}
              placeholder="e.g. Request project guidance"
              aria-invalid={Boolean(validationError)}
              className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-xl text-[#402038] placeholder:text-[#9A7A90] focus:outline-none focus:ring-2 transition-all ${
                validationError
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-100'
                  : 'border-[#E8C4D4] focus:border-[#A33D70] focus:ring-[#F8E3EC]'
              }`}
            />
          </div>

          {/* Multi-Language Output Selector */}
          <div className="space-y-2">
            <label
              htmlFor="output-language"
              className="flex items-center gap-1.5 text-sm font-bold text-[#402038]"
            >
              <Globe className="w-3.5 h-3.5 text-[#A33D70]" />
              <span>Output language</span>
            </label>
            <select
              id="output-language"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as SupportedLanguage)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-xl text-[#402038] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC] transition-all"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Inline Validation Error */}
        {validationError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{validationError}</p>
            </div>
          </div>
        )}

        {/* Advanced Tone Selector */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="block text-sm font-bold text-[#402038]">
              Choose a tone
            </span>
            <span className="text-xs text-[#6E4D63]">
              Applies when generating or clicking &ldquo;Apply Tone&rdquo; below
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {TONE_OPTIONS.map((label) => {
              const selected = tone === label;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChangeTone(label)}
                  className={`flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-all text-left cursor-pointer ${
                    selected
                      ? 'border-[#A33D70] bg-[#F8E3EC] text-[#402038] shadow-xs'
                      : 'border-[#E8C4D4] bg-white text-[#6E4D63] hover:bg-[#FFF8FA] hover:text-[#402038]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                      selected ? 'border-[#A33D70]' : 'border-[#D8B4C6]'
                    }`}
                  >
                    {selected && (
                      <span className="w-2 h-2 rounded-full bg-[#A33D70]" />
                    )}
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Key Points Textarea */}
        <div className="space-y-2">
          <label
            htmlFor="key-points"
            className="block text-sm font-semibold text-[#402038]"
          >
            Key points to include <span className="text-[#8C647E] font-normal">(Optional)</span>
          </label>
          <textarea
            id="key-points"
            rows={3}
            dir="auto"
            value={keyPoints}
            onChange={(e) => onChangeKeyPoints(e.target.value)}
            placeholder={
              'Add important details you want mentioned...\n• Project topic and current progress\n• Preferred meeting days or dates'
            }
            className="w-full px-4 py-3 text-sm bg-white border border-[#E8C4D4] rounded-2xl text-[#402038] placeholder:text-[#9A7A90] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC] resize-y leading-relaxed"
          />
        </div>

        {/* Generation Mode Selector & Primary Generate Button */}
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#F8E3EC]">
          <label className="inline-flex items-center gap-2.5 text-xs text-[#6E4D63] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useMockMode || aiConfigured === false}
              disabled={aiConfigured === false}
              onChange={(e) => onToggleMockMode(e.target.checked)}
              className="rounded border-[#D8B4C6] text-[#A33D70] focus:ring-[#A33D70]"
            />
            <span>
              {aiConfigured === false
                ? 'Mock Generator active (API key not configured)'
                : 'Use labelled Mock Generator (demo mode)'}
            </span>
          </label>

          <button
            type="button"
            onClick={onGenerate}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-60 disabled:cursor-not-allowed rounded-xl shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isGenerating ? 'Generating Draft...' : 'Generate Draft'}</span>
          </button>
        </div>
      </section>

      {/* Draft Editor + Quick AI Actions */}
      <section
        ref={editorSectionRef}
        aria-label="Draft Editor"
        className="bg-white rounded-3xl border border-[#F0D7E2] shadow-sm p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F8E3EC] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#402038]">
              {editingDraftId ? 'Editing Saved Draft' : 'Draft Editor & AI Quick Tools'}
            </h2>
            <p className="text-xs text-[#6E4D63] mt-0.5">
              Edit freely, run any quick AI action below, or paste existing text to rewrite and check quality.
            </p>
          </div>

          <div className="flex items-center gap-4">
            {generationMode && (
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  generationMode === 'External API' ? 'text-[#A33D70]' : 'text-[#7C4B16]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Mode: {generationMode}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAnalyzer((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#402038] bg-[#FFF8FA] border border-[#E8C4D4] hover:bg-[#F8E3EC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gauge className="w-3.5 h-3.5 text-[#A33D70]" />
              <span>{showAnalyzer ? 'Hide Quality Check' : 'Quality Check'}</span>
            </button>
          </div>
        </div>

        {/* Quick AI Actions Bar */}
        <div className="p-3.5 rounded-2xl bg-[#FFF8FA] border border-[#F0D7E2] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#402038]">Quick AI Actions</span>
            {!hasBody && (
              <span className="text-[11px] text-[#8C647E]">
                Generate a draft or paste email text below to unlock transforms &amp; translation
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {quickTools.map((tool) => {
              const runningThis = transformingAction === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  title={tool.tooltip}
                  disabled={isBusy}
                  onClick={() => onTransform(tool.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#402038] bg-white border border-[#E8C4D4] hover:border-[#A33D70] hover:bg-[#F8E3EC] disabled:opacity-50 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {runningThis ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A33D70]" />
                  ) : (
                    <span className="text-[#A33D70]">{tool.icon}</span>
                  )}
                  <span>{runningThis ? 'Working...' : tool.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onOpenSubjectLines}
              title="Open the 5-Style AI Subject Line Generator with your draft"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#A33D70] bg-[#F8E3EC] border border-[#E8C4D4] hover:bg-[#F1CEDD] rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>5 Subject Styles</span>
            </button>
          </div>

          {/* Multi-Language Translation Bar */}
          <div className="pt-2.5 border-t border-[#F0D7E2] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#5E3B54]">
              <Languages className="w-4 h-4 text-[#A33D70] shrink-0" />
              <span className="font-semibold text-[#402038]">Translate draft to:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Target translation language"
                value={translateLanguage}
                onChange={(e) => onChangeTranslateLanguage(e.target.value as SupportedLanguage)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#E8C4D4] rounded-xl text-[#402038] focus:outline-none focus:border-[#A33D70]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onTransform('translate')}
                title={`Translate your current email naturally into ${translateLanguage}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {transformingAction === 'translate' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
                <span>
                  {transformingAction === 'translate'
                    ? 'Translating...'
                    : `Translate to ${translateLanguage}`}
                </span>
              </button>
            </div>
          </div>
        </div>

        {saveSuccessMessage && (
          <div
            role="status"
            className="flex items-center gap-2 p-3 rounded-xl bg-[#F8E3EC] border border-[#E8C4D4] text-sm text-[#402038]"
          >
            <CheckCircle2 className="w-4 h-4 text-[#A33D70] shrink-0" />
            <span>{saveSuccessMessage}</span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label
              htmlFor="editor-subject"
              className="block text-xs font-semibold text-[#6E4D63] mb-1.5"
            >
              Email Subject
            </label>
            <input
              id="editor-subject"
              type="text"
              dir="auto"
              value={subject}
              onChange={(e) => onChangeSubject(e.target.value)}
              placeholder="Generated email subject will appear here..."
              className="w-full px-4 py-2.5 text-sm font-medium bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] placeholder:text-[#9A7A90] focus:bg-white focus:outline-none focus:border-[#A33D70]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="editor-body"
                className="block text-xs font-semibold text-[#6E4D63]"
              >
                Email Body
              </label>
              <span className="text-xs text-[#8C647E] font-mono tabular-nums">
                {wordCount} words · {charCount} chars
              </span>
            </div>
            <textarea
              id="editor-body"
              rows={11}
              dir="auto"
              value={body}
              onChange={(e) => onChangeBody(e.target.value)}
              placeholder="Generate a draft above or paste any email text here to rewrite, translate, fix grammar, or analyze quality..."
              className="w-full px-4 py-3 text-sm leading-relaxed bg-[#FFF8FA] border border-[#E8C4D4] rounded-2xl text-[#402038] placeholder:text-[#9A7A90] focus:bg-white focus:outline-none focus:border-[#A33D70] resize-y"
            />
          </div>
        </div>

        {/* Auth Prompt when unauthenticated */}
        {!user && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8E3EC]/60 border border-[#E8C4D4] text-xs text-[#402038]">
            <span>
              Sign in with Google to save and manage your personal drafts in PostgreSQL.
            </span>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 font-semibold text-[#A33D70] bg-white border border-[#E8C4D4] hover:bg-[#FFF8FA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          </div>
        )}

        {/* Editor Action Buttons */}
        <div className="pt-3 border-t border-[#F8E3EC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              disabled={!hasDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#6E4D63] hover:text-[#402038] hover:bg-[#FFF8FA] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Draft</span>
            </button>

            <button
              type="button"
              onClick={onGenerate}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#A33D70] ${isGenerating ? 'animate-spin' : ''}`} />
              <span>Regenerate</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onSaveDraft}
              disabled={!hasDraft || isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-45 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" />
              )}
              <span>{editingDraftId ? 'Update Draft' : 'Save Draft'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyEmail}
              disabled={!hasDraft}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#402038] hover:bg-[#2E1528] disabled:opacity-45 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#F8E3EC]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Email</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Before & After Email Comparison Panel */}
      {comparison && (
        <section
          ref={comparisonSectionRef}
          aria-label="Before and After Email Comparison"
          className="bg-white rounded-3xl border-2 border-[#A33D70]/35 shadow-md p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F8E3EC] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#F8E3EC] text-[#A33D70] flex items-center justify-center shrink-0">
                <ArrowRightLeft className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-[#402038]">
                  Before &amp; After Comparison ({comparison.actionLabel})
                </h3>
                <p className="text-xs text-[#6E4D63]">
                  Review highlighted improvements before applying to your active draft ({comparison.mode})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onDismissComparison}
                className="px-3.5 py-2 text-xs font-semibold text-[#6E4D63] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
              >
                Keep Original
              </button>
              <button
                type="button"
                onClick={handleCopyImproved}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl cursor-pointer"
              >
                {copiedImproved ? <Check className="w-3.5 h-3.5 text-[#A33D70]" /> : <Copy className="w-3.5 h-3.5 text-[#A33D70]" />}
                <span>{copiedImproved ? 'Copied' : 'Copy Improved'}</span>
              </button>
              <button
                type="button"
                onClick={onApplyImproved}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Use Improved Version</span>
              </button>
            </div>
          </div>

          {/* Highlighted Improvements */}
          {comparison.improvements.length > 0 && (
            <div className="bg-[#FFF8FA] border border-[#F0D7E2] rounded-2xl p-4 space-y-2">
              <p className="text-xs font-bold text-[#A33D70]">What was improved</p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#402038]">
                {comparison.improvements.map((imp) => (
                  <li key={imp} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A33D70] shrink-0 mt-0.5" />
                    <span>{imp}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Side-by-Side Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#F0D7E2] bg-[#FFF8FA] p-4 space-y-2">
              <p className="text-xs font-bold text-[#6E4D63]">Original Email</p>
              {comparison.originalSubject && (
                <p dir="auto" className="text-xs font-semibold text-[#402038]">
                  Subject: {comparison.originalSubject}
                </p>
              )}
              <div dir="auto" className="text-xs sm:text-sm text-[#5E3B54] leading-relaxed whitespace-pre-line max-h-72 overflow-y-auto pr-1">
                {comparison.originalBody}
              </div>
            </div>

            <div className="rounded-2xl border border-[#A33D70]/40 bg-[#F8E3EC]/35 p-4 space-y-2">
              <p className="text-xs font-bold text-[#A33D70]">AI Improved Email</p>
              {comparison.improvedSubject && (
                <p dir="auto" className="text-xs font-semibold text-[#402038]">
                  Subject: {comparison.improvedSubject}
                </p>
              )}
              <div dir="auto" className="text-xs sm:text-sm text-[#402038] leading-relaxed whitespace-pre-line max-h-72 overflow-y-auto pr-1">
                {comparison.improvedBody}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Email Quality Analyzer Panel */}
      {showAnalyzer && (
        <section
          aria-label="Email Quality Analyzer"
          className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F8E3EC] pb-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#F8E3EC] text-[#A33D70] flex items-center justify-center shrink-0">
                <Gauge className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-[#402038]">
                  Email Quality Analyzer
                </h3>
                <p className="text-xs text-[#6E4D63]">
                  Live structural, grammar, readability, and tone diagnostics computed directly from your draft.
                </p>
              </div>
            </div>

            {qualityReport && (
              <div className="text-right">
                <p className="text-2xl font-extrabold text-[#402038] font-mono tabular-nums">
                  {qualityReport.overallScore}/100
                </p>
                <p className="text-xs font-semibold text-[#A33D70]">
                  {qualityReport.gradeLabel}
                </p>
              </div>
            )}
          </div>

          {!qualityReport ? (
            <p className="text-xs text-[#6E4D63] py-2">
              Start typing or generate an email above to inspect live grammar, readability, clarity, and structure feedback.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-3">
                {qualityReport.dimensions.map((dim) => (
                  <div key={dim.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#402038]">
                        {dim.label}{' '}
                        <span className="font-normal text-[#8C647E]">· {dim.note}</span>
                      </span>
                      <span className="font-mono font-bold text-[#A33D70] tabular-nums">
                        {dim.score}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F8E3EC] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#A33D70] to-[#402038] transition-all duration-300"
                        style={{ width: `${dim.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-5 bg-[#FFF8FA] border border-[#F0D7E2] rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#402038]">Actionable Suggestions</p>
                <ul className="space-y-2 text-xs text-[#5E3B54] leading-relaxed">
                  {qualityReport.suggestions.map((tip) => (
                    <li key={tip} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#A33D70] shrink-0 mt-0.5" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Clear Confirmation Dialog */}
      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-dialog-title"
          className="fixed inset-0 z-50 bg-[#402038]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#F0D7E2] shadow-xl max-w-sm w-full p-6 space-y-4">
            <h3 id="clear-dialog-title" className="text-base font-bold text-[#402038]">
              Clear current draft?
            </h3>
            <p className="text-sm text-[#6E4D63]">
              This will clear the subject and body currently in the editor. Saved drafts in your library will not be affected.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#402038] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearDraft();
                  setConfirmClearOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                Clear Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
