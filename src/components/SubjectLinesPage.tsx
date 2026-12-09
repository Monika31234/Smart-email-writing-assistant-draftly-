import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileInput,
  Globe,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Type as TypeIcon,
} from 'lucide-react';
import {
  GenerationMode,
  SUPPORTED_LANGUAGES,
  SubjectLineSuggestion,
  SupportedLanguage,
} from '../types/email';

interface SubjectLinesPageProps {
  currentComposeBody: string;
  useMockMode: boolean;
  aiConfigured: boolean | null;
  onToggleMockMode: (val: boolean) => void;
  onUseSubjectInCompose: (subject: string, emailBody?: string) => void;
  onRecordActivity: (entry: {
    subject: string;
    recipientRole: string;
    tone: string;
    actionLabel: string;
    body: string;
    purpose: string;
  }) => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_EMAIL_FOR_SUBJECTS = `Dear Hiring Manager,

I am writing to express my interest in the Software Engineering Intern role for Summer 2026. Over the past year, I built full-stack web applications using React, TypeScript, and PostgreSQL, including an AI-assisted communication tool used by campus student clubs.

I have attached my resume and would welcome the opportunity to discuss how my skills align with your engineering team.

Sincerely,
[Your Name]`;

export const SubjectLinesPage: React.FC<SubjectLinesPageProps> = ({
  currentComposeBody,
  useMockMode,
  aiConfigured,
  onToggleMockMode,
  onUseSubjectInCompose,
  onRecordActivity,
  onNotify,
}) => {
  const [emailContent, setEmailContent] = useState(currentComposeBody || '');
  const [language, setLanguage] = useState<SupportedLanguage>('English');
  const [suggestions, setSuggestions] = useState<SubjectLineSuggestion[]>([]);
  const [generationMode, setGenerationMode] = useState<GenerationMode | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!emailContent.trim()) {
      setErrorMsg('Please enter or paste your email content to generate subject line suggestions.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/drafts/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'subject_lines',
          body: emailContent.trim(),
          language,
          useMock: useMockMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate subject lines.');
      }

      const list: SubjectLineSuggestion[] = Array.isArray(data.subjectLines)
        ? data.subjectLines
        : [];
      if (list.length === 0) {
        throw new Error('No subject lines were returned. Please try again.');
      }

      setSuggestions(list);
      setSelectedIdx(null);
      setGenerationMode(data.generation_mode || 'External API');
      onRecordActivity({
        subject: list[0].subject,
        recipientRole: 'Subject Lines',
        tone: '5 Styles',
        actionLabel: '5 Subject Lines',
        body: emailContent.trim(),
        purpose: `Subject Line Suggestions (${language})`,
      });
      onNotify('Generated 5 subject line styles.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate subject lines.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async (idx: number, subjectText: string) => {
    await navigator.clipboard.writeText(subjectText);
    setCopiedIdx(idx);
    onNotify('Subject line copied to clipboard.');
    setTimeout(() => {
      setCopiedIdx((curr) => (curr === idx ? null : curr));
    }, 1800);
  };

  const selectedSuggestion = selectedIdx !== null ? suggestions[selectedIdx] : null;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div className="rounded-3xl border border-[#F0D7E2] bg-gradient-to-r from-[#FFF8FA] via-[#F8E3EC] to-[#FFF8FA] p-6 sm:p-8 text-center space-y-2">
        <p className="text-xs font-bold tracking-wider uppercase text-[#A33D70]">
          AI Subject Line Generator
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#402038] [text-wrap:balance]">
          5 Tailored Subject Lines for Any Email
        </h1>
        <p className="text-sm sm:text-base text-[#5E3B54] max-w-2xl mx-auto">
          Paste your email content and generate five context-accurate options in Professional, Formal, Friendly, Catchy, and Short and Clear styles.
        </p>
      </div>

      {/* Email Content Input Card */}
      <section
        aria-label="Email Content for Subject Generation"
        className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F8E3EC]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#402038]">
            <TypeIcon className="w-4 h-4 text-[#A33D70]" />
            <span>Your Email Content</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentComposeBody.trim() && currentComposeBody.trim() !== emailContent.trim() && (
              <button
                type="button"
                onClick={() => {
                  setEmailContent(currentComposeBody);
                  setErrorMsg(null);
                  onNotify('Imported draft from Compose editor.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileInput className="w-3.5 h-3.5 text-[#A33D70]" />
                <span>Import Compose Draft</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEmailContent(SAMPLE_EMAIL_FOR_SUBJECTS);
                setErrorMsg(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-[#402038] bg-[#FFF8FA] border border-[#E8C4D4] hover:bg-[#F8E3EC] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load Sample Email
            </button>
            {emailContent && (
              <button
                type="button"
                onClick={() => {
                  setEmailContent('');
                  setSuggestions([]);
                  setSelectedIdx(null);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#6E4D63] hover:text-[#402038] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="subject-email-content" className="block text-sm font-bold text-[#402038]">
            Paste email body <span className="text-[#A33D70]">*</span>
          </label>
          <textarea
            id="subject-email-content"
            rows={7}
            dir="auto"
            value={emailContent}
            onChange={(e) => {
              setEmailContent(e.target.value);
              if (errorMsg && e.target.value.trim()) setErrorMsg(null);
            }}
            placeholder="Paste or type your email content here..."
            className="w-full px-4 py-3 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-2xl text-[#402038] placeholder:text-[#9A7A90] focus:bg-white focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC] resize-y leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="space-y-1.5">
            <label htmlFor="subject-language" className="flex items-center gap-1.5 text-xs font-bold text-[#402038]">
              <Globe className="w-3.5 h-3.5 text-[#A33D70]" />
              <span>Subject Line Language</span>
            </label>
            <select
              id="subject-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-xl text-[#402038] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC]"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-[#6E4D63] cursor-pointer select-none sm:pb-2.5">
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
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <p className="font-semibold">{errorMsg}</p>
          </div>
        )}

        <div className="pt-2 border-t border-[#F8E3EC] flex flex-wrap items-center justify-end gap-3">
          {suggestions.length > 0 && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#A33D70] ${isGenerating ? 'animate-spin' : ''}`} />
              <span>Regenerate Suggestions</span>
            </button>
          )}
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-60 rounded-xl shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isGenerating ? 'Generating 5 Subject Lines...' : 'Generate Subject Lines'}</span>
          </button>
        </div>
      </section>

      {/* Loading Skeleton State */}
      {isGenerating && (
        <section aria-label="Generating subject lines" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-[#F0D7E2] p-5 space-y-3"
            >
              <div className="h-3 w-24 bg-[#F8E3EC] rounded" />
              <div className="h-5 w-4/5 bg-[#FFF8FA] rounded" />
              <div className="flex justify-end gap-2 pt-2">
                <div className="h-8 w-20 bg-[#FFF8FA] rounded-lg" />
                <div className="h-8 w-24 bg-[#F8E3EC] rounded-lg" />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* 5 Subject Line Suggestion Cards */}
      {!isGenerating && suggestions.length > 0 && (
        <section aria-label="Generated Subject Line Suggestions" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold text-[#402038]">
                Generated Subject Lines ({suggestions.length})
              </h2>
              <p className="text-xs text-[#6E4D63]">
                Pick your favorite style below to copy or apply directly to your Compose draft.
              </p>
            </div>
            {generationMode && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A33D70]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{generationMode}</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suggestions.map((item, idx) => {
              const isSelected = selectedIdx === idx;
              const isCopied = copiedIdx === idx;
              return (
                <article
                  key={item.style}
                  className={`rounded-2xl border p-5 transition-all flex flex-col justify-between gap-4 ${
                    isSelected
                      ? 'bg-[#F8E3EC]/45 border-[#A33D70] shadow-md'
                      : 'bg-white border-[#F0D7E2] hover:border-[#A33D70]/60 shadow-xs'
                  } ${idx === 4 ? 'md:col-span-2' : ''}`}
                >
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#A33D70]">
                      {item.style} · {language}
                    </p>
                    <p dir="auto" className="text-base font-bold text-[#402038] leading-snug">
                      {item.subject}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#F8E3EC]">
                    <button
                      type="button"
                      onClick={() => void handleCopy(idx, item.subject)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#FFF8FA] border border-[#E8C4D4] hover:bg-[#F8E3EC] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-[#A33D70]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#6E4D63]" />
                      )}
                      <span>{isCopied ? 'Copied' : 'Copy'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIdx(idx);
                        onNotify(`Selected "${item.style}" subject line.`);
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-[#402038] text-white'
                          : 'bg-[#A33D70] hover:bg-[#8C315E] text-white'
                      }`}
                    >
                      {isSelected ? <CheckCircle2 className="w-3.5 h-3.5" /> : null}
                      <span>{isSelected ? 'Selected' : 'Select Subject'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {selectedSuggestion && (
            <div className="bg-white rounded-2xl border border-[#A33D70]/50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-[#A33D70]">
                  Selected ({selectedSuggestion.style})
                </p>
                <p dir="auto" className="text-sm font-bold text-[#402038] truncate">
                  {selectedSuggestion.subject}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUseSubjectInCompose(selectedSuggestion.subject, emailContent.trim())}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Use in Compose Editor</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
