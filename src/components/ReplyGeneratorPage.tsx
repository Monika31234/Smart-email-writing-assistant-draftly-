import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Globe,
  Loader2,
  LogIn,
  MessageSquareReply,
  Pencil,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  GenerationMode,
  ReplyIntention,
  ReplyTone,
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
} from '../types/email';

interface ReplyVersion {
  subject: string;
  body: string;
  mode: GenerationMode;
  intention: ReplyIntention;
  tone: ReplyTone;
  language: SupportedLanguage;
}

interface ReplyGeneratorPageProps {
  user: User | null;
  useMockMode: boolean;
  aiConfigured: boolean | null;
  onToggleMockMode: (val: boolean) => void;
  onSignIn: () => void;
  onSaveReplyToHistory: (params: {
    subject: string;
    body: string;
    purpose: string;
    tone: string;
    recipientRole: string;
  }) => Promise<boolean>;
  onOpenInCompose: (params: {
    subject: string;
    body: string;
    purpose: string;
    tone: string;
  }) => void;
  onRecordActivity: (entry: {
    subject: string;
    recipientRole: string;
    tone: string;
    actionLabel: string;
    body: string;
    purpose: string;
  }) => void;
  initialReceivedSubject?: string;
  initialReceivedBody?: string;
  onNotify: (msg: string) => void;
}

const REPLY_INTENTIONS: ReplyIntention[] = [
  'Accept',
  'Decline',
  'Request More Information',
  'Thank You',
  'Apologize',
  'Follow Up',
  'Confirm Meeting',
  'Custom Reply',
];

const REPLY_TONES: ReplyTone[] = [
  'Professional',
  'Formal',
  'Friendly',
  'Polite',
  'Confident',
  'Casual',
];

const SAMPLE_RECEIVED_EMAIL = `Dear Student,

We reviewed your project proposal for the Smart Campus Sustainability Tracker and would like to invite your team to present a 10-minute demo this Thursday at 3:00 PM in Seminar Hall B.

Please confirm your team's availability and let us know if you require a projector or HDMI adapter.

Best regards,
Dr. Ananya Sharma
Faculty Coordinator, Innovation Cell`;

export const ReplyGeneratorPage: React.FC<ReplyGeneratorPageProps> = ({
  user,
  useMockMode,
  aiConfigured,
  onToggleMockMode,
  onSignIn,
  onSaveReplyToHistory,
  onOpenInCompose,
  onRecordActivity,
  initialReceivedSubject,
  initialReceivedBody,
  onNotify,
}) => {
  const [receivedSubject, setReceivedSubject] = useState(initialReceivedSubject || '');
  const [receivedEmail, setReceivedEmail] = useState(initialReceivedBody || '');
  const [replyIntention, setReplyIntention] = useState<ReplyIntention>('Accept');
  const [tone, setTone] = useState<ReplyTone>('Professional');
  const [language, setLanguage] = useState<SupportedLanguage>('English');
  const [additionalContext, setAdditionalContext] = useState('');

  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [generationMode, setGenerationMode] = useState<GenerationMode | null>(null);
  const [versions, setVersions] = useState<ReplyVersion[]>([]);
  const [activeVersionIdx, setActiveVersionIdx] = useState<number>(0);

  const [isEditingUnlocked, setIsEditingUnlocked] = useState<boolean>(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingAlt, setIsGeneratingAlt] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const editorBodyRef = useRef<HTMLTextAreaElement | null>(null);

  const generateReply = async (alternative: boolean) => {
    if (!receivedEmail.trim()) {
      setErrorMsg('Please paste the email you received before generating a reply.');
      return;
    }

    if (alternative) {
      setIsGeneratingAlt(true);
    } else {
      setIsGenerating(true);
    }
    setErrorMsg(null);
    setSaveSuccess(null);

    try {
      const res = await fetch('/api/drafts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'reply',
          receivedSubject: receivedSubject.trim(),
          receivedEmail: receivedEmail.trim(),
          replyIntention,
          tone,
          language,
          additionalContext: additionalContext.trim(),
          alternative,
          previousReply: alternative ? replyBody.trim() : '',
          useMock: useMockMode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate email reply.');
      }

      const nextSubject = data.subject || `Re: ${receivedSubject.trim() || 'Your Email'}`;
      const nextBody = data.body || '';
      const modeLabel: GenerationMode = data.generation_mode || 'External API';

      setReplySubject(nextSubject);
      setReplyBody(nextBody);
      setGenerationMode(modeLabel);
      setIsEditingUnlocked(true);

      const newVersion: ReplyVersion = {
        subject: nextSubject,
        body: nextBody,
        mode: modeLabel,
        intention: replyIntention,
        tone,
        language,
      };

      if (alternative) {
        setVersions((prev) => {
          const updated = [...prev, newVersion];
          setActiveVersionIdx(updated.length - 1);
          return updated;
        });
        onNotify('Generated an alternative reply version.');
      } else {
        setVersions([newVersion]);
        setActiveVersionIdx(0);
        onNotify('Reply generated for your review.');
      }

      onRecordActivity({
        subject: nextSubject,
        recipientRole: 'Email Reply',
        tone,
        actionLabel: alternative ? 'Alternative Reply' : `Reply (${replyIntention})`,
        body: nextBody,
        purpose: `Reply (${replyIntention}): ${receivedSubject.trim() || receivedEmail.trim().slice(0, 70)}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate reply right now.');
    } finally {
      setIsGenerating(false);
      setIsGeneratingAlt(false);
    }
  };

  const handleSelectVersion = (idx: number) => {
    const target = versions[idx];
    if (!target) return;
    setActiveVersionIdx(idx);
    setReplySubject(target.subject);
    setReplyBody(target.body);
    setGenerationMode(target.mode);
  };

  const handleCopyReply = async () => {
    if (!replyBody.trim() && !replySubject.trim()) return;
    const text = replySubject.trim()
      ? `Subject: ${replySubject.trim()}\n\n${replyBody}`
      : replyBody;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    onNotify('Reply copied to clipboard.');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveToHistory = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    if (!replySubject.trim() || !replyBody.trim()) {
      setErrorMsg('Please generate or enter a reply subject and body before saving.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setSaveSuccess(null);
    try {
      const ok = await onSaveReplyToHistory({
        subject: replySubject.trim(),
        body: replyBody.trim(),
        purpose: `Reply (${replyIntention})${receivedSubject.trim() ? ` · ${receivedSubject.trim()}` : ''}`,
        tone,
        recipientRole: 'Email Reply',
      });
      if (ok) {
        setSaveSuccess('Reply saved to your Draft History.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleEnableEditFocus = () => {
    setIsEditingUnlocked(true);
    setTimeout(() => editorBodyRef.current?.focus(), 0);
  };

  const isBusy = isGenerating || isGeneratingAlt;
  const hasReply = replyBody.trim().length > 0 || replySubject.trim().length > 0;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div className="rounded-3xl border border-[#F0D7E2] bg-gradient-to-r from-[#FFF8FA] via-[#F8E3EC] to-[#FFF8FA] p-6 sm:p-8 text-center space-y-2">
        <p className="text-xs font-bold tracking-wider uppercase text-[#A33D70]">
          AI Email Reply Generator
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#402038] [text-wrap:balance]">
          Craft Context-Aware Email Replies
        </h1>
        <p className="text-sm sm:text-base text-[#5E3B54] max-w-2xl mx-auto">
          Paste the email you received, pick your reply intention, tone, and output language, and generate accurate, editable replies in seconds.
        </p>
      </div>

      {/* Input Panel */}
      <section
        aria-label="Received Email & Reply Preferences"
        className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F8E3EC]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#402038]">
            <MessageSquareReply className="w-4 h-4 text-[#A33D70]" />
            <span>Step 1 · Paste Received Email</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setReceivedSubject('Invitation: Smart Campus Sustainability Demo');
                setReceivedEmail(SAMPLE_RECEIVED_EMAIL);
                setReplyIntention('Accept');
                setAdditionalContext('Team is available Thursday at 3:00 PM; we will need an HDMI adapter.');
                setErrorMsg(null);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load Sample Email
            </button>
            {receivedEmail && (
              <button
                type="button"
                onClick={() => {
                  setReceivedSubject('');
                  setReceivedEmail('');
                  setAdditionalContext('');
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

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="received-subject" className="block text-xs font-bold text-[#402038]">
              Received Email Subject <span className="text-[#8C647E] font-normal">(Optional)</span>
            </label>
            <input
              id="received-subject"
              type="text"
              dir="auto"
              value={receivedSubject}
              onChange={(e) => setReceivedSubject(e.target.value)}
              placeholder="e.g. Invitation to Project Review Meeting"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-xl text-[#402038] placeholder:text-[#9A7A90] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="received-email" className="block text-sm font-bold text-[#402038]">
              Email You Received <span className="text-[#A33D70]">*</span>
            </label>
            <textarea
              id="received-email"
              rows={7}
              dir="auto"
              value={receivedEmail}
              onChange={(e) => {
                setReceivedEmail(e.target.value);
                if (errorMsg && e.target.value.trim()) setErrorMsg(null);
              }}
              placeholder="Paste the full email message you received here..."
              className="w-full px-4 py-3 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-2xl text-[#402038] placeholder:text-[#9A7A90] focus:bg-white focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC] resize-y leading-relaxed"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="reply-intention" className="block text-xs font-bold text-[#402038]">
              Reply Intention
            </label>
            <select
              id="reply-intention"
              value={replyIntention}
              onChange={(e) => setReplyIntention(e.target.value as ReplyIntention)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-xl text-[#402038] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC]"
            >
              {REPLY_INTENTIONS.map((intent) => (
                <option key={intent} value={intent}>
                  {intent}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reply-tone" className="block text-xs font-bold text-[#402038]">
              Reply Tone
            </label>
            <select
              id="reply-tone"
              value={tone}
              onChange={(e) => setTone(e.target.value as ReplyTone)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-xl text-[#402038] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC]"
            >
              {REPLY_TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reply-language" className="flex items-center gap-1.5 text-xs font-bold text-[#402038]">
              <Globe className="w-3.5 h-3.5 text-[#A33D70]" />
              <span>Output Language</span>
            </label>
            <select
              id="reply-language"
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
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reply-context" className="block text-xs font-bold text-[#402038]">
            Additional Instructions or Context <span className="text-[#8C647E] font-normal">(Optional)</span>
          </label>
          <textarea
            id="reply-context"
            rows={2}
            dir="auto"
            value={additionalContext}
            onChange={(e) => setAdditionalContext(e.target.value)}
            placeholder="e.g. Mention availability after 3 PM, confirm attachment, or politely explain schedule conflict..."
            className="w-full px-4 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-xl text-[#402038] placeholder:text-[#9A7A90] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC] resize-y"
          />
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

        <div className="pt-2 border-t border-[#F8E3EC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
            disabled={isBusy}
            onClick={() => void generateReply(false)}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-60 rounded-xl shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isGenerating ? 'Generating Reply...' : 'Generate Reply'}</span>
          </button>
        </div>
      </section>

      {/* Generated Reply Editor */}
      <section
        aria-label="Generated Reply Editor"
        className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F8E3EC] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#402038]">Generated Reply Editor</h2>
            <p className="text-xs text-[#6E4D63]">
              Review, edit, generate alternatives, copy, or save your reply directly into Draft History.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {generationMode && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A33D70]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{generationMode}</span>
              </span>
            )}
            {versions.length > 0 && (
              <div
                role="tablist"
                aria-label="Reply versions"
                className="inline-flex items-center gap-1 p-1 bg-[#F8E3EC]/70 rounded-xl"
              >
                {versions.map((_, idx) => {
                  const active = idx === activeVersionIdx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectVersion(idx)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        active ? 'bg-white text-[#A33D70] shadow-xs' : 'text-[#6E4D63] hover:text-[#402038]'
                      }`}
                    >
                      v{idx + 1}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {saveSuccess && (
          <div
            role="status"
            className="flex items-center gap-2 p-3 rounded-xl bg-[#F8E3EC] border border-[#E8C4D4] text-sm text-[#402038]"
          >
            <CheckCircle2 className="w-4 h-4 text-[#A33D70] shrink-0" />
            <span>{saveSuccess}</span>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="reply-output-subject" className="block text-xs font-semibold text-[#6E4D63] mb-1.5">
              Reply Subject
            </label>
            <input
              id="reply-output-subject"
              type="text"
              dir="auto"
              readOnly={!isEditingUnlocked}
              value={replySubject}
              onChange={(e) => setReplySubject(e.target.value)}
              placeholder="Generated reply subject will appear here..."
              className="w-full px-4 py-2.5 text-sm font-medium bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] placeholder:text-[#9A7A90] focus:bg-white focus:outline-none focus:border-[#A33D70]"
            />
          </div>

          <div>
            <label htmlFor="reply-output-body" className="block text-xs font-semibold text-[#6E4D63] mb-1.5">
              Reply Body
            </label>
            <textarea
              ref={editorBodyRef}
              id="reply-output-body"
              rows={9}
              dir="auto"
              readOnly={!isEditingUnlocked}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder="Your context-aware AI email reply will appear here..."
              className="w-full px-4 py-3 text-sm leading-relaxed bg-[#FFF8FA] border border-[#E8C4D4] rounded-2xl text-[#402038] placeholder:text-[#9A7A90] focus:bg-white focus:outline-none focus:border-[#A33D70] resize-y"
            />
          </div>
        </div>

        {!user && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8E3EC]/60 border border-[#E8C4D4] text-xs text-[#402038]">
            <span>Sign in with Google to save generated replies in your PostgreSQL Draft History.</span>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 font-semibold text-[#A33D70] bg-white border border-[#E8C4D4] hover:bg-[#FFF8FA] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-[#F8E3EC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!hasReply || isBusy}
              onClick={handleEnableEditFocus}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#FFF8FA] border border-[#E8C4D4] hover:bg-[#F8E3EC] disabled:opacity-45 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5 text-[#A33D70]" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              disabled={!receivedEmail.trim() || isBusy}
              onClick={() => void generateReply(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] disabled:opacity-45 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#A33D70] ${isGenerating ? 'animate-spin' : ''}`} />
              <span>Regenerate</span>
            </button>

            <button
              type="button"
              disabled={!hasReply || isBusy}
              onClick={() => void generateReply(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-white border border-[#E8C4D4] hover:border-[#A33D70] hover:bg-[#FFF8FA] disabled:opacity-45 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isGeneratingAlt ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A33D70]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#A33D70]" />
              )}
              <span>{isGeneratingAlt ? 'Creating Alternative...' : 'Alternative Version'}</span>
            </button>

            {hasReply && (
              <button
                type="button"
                onClick={() =>
                  onOpenInCompose({
                    subject: replySubject,
                    body: replyBody,
                    purpose: `Reply (${replyIntention})${receivedSubject ? `: ${receivedSubject}` : ''}`,
                    tone,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#6E4D63] hover:text-[#402038] hover:bg-[#FFF8FA] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Open in Full Editor</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={!hasReply || isSaving}
              onClick={() => void handleSaveToHistory()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-45 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>Save to Draft History</span>
            </button>

            <button
              type="button"
              disabled={!hasReply}
              onClick={() => void handleCopyReply()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#402038] hover:bg-[#2E1528] disabled:opacity-45 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#F8E3EC]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
