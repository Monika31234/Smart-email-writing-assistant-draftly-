import React from 'react';
import {
  ArrowRight,
  Clock,
  Copy,
  FileText,
  Globe,
  LayoutTemplate,
  LogIn,
  MessageSquareReply,
  PenSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SpellCheck,
  Type as TypeIcon,
  Wand2,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppPage, DraftItem, TransformAction } from '../types/email';

export interface SessionActivityItem {
  id: string;
  subject: string;
  recipientRole: string;
  tone: string;
  timestamp: string;
  actionLabel: string;
  body: string;
  purpose: string;
}

interface DashboardPageProps {
  user: User | null;
  drafts: DraftItem[];
  draftsLoading: boolean;
  generatedCount: number;
  sessionActivity: SessionActivityItem[];
  onSignIn: () => void;
  onNavigate: (page: AppPage) => void;
  onQuickAction: (mode: 'generate' | TransformAction) => void;
  onEditDraft: (draft: DraftItem) => void;
  onLoadSessionItem: (item: SessionActivityItem) => void;
  onNotify: (msg: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  user,
  drafts,
  draftsLoading,
  generatedCount,
  sessionActivity,
  onSignIn,
  onNavigate,
  onQuickAction,
  onEditDraft,
  onLoadSessionItem,
  onNotify,
}) => {
  const firstName = user?.displayName
    ? user.displayName.split(' ')[0]
    : user?.email
      ? user.email.split('@')[0]
      : null;

  const lastSavedAt = drafts.length > 0 ? drafts[0].updatedAt : null;
  const lastSessionAt = sessionActivity.length > 0 ? sessionActivity[0].timestamp : null;
  const latestTimestamp = lastSavedAt || lastSessionAt;

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const quickActions: {
    title: string;
    desc: string;
    icon: React.ReactNode;
    action: () => void;
  }[] = [
    {
      title: 'Generate Email',
      desc: 'Create a structured email in 8 languages from role, purpose, and tone.',
      icon: <Sparkles className="w-5 h-5" />,
      action: () => onQuickAction('generate'),
    },
    {
      title: 'AI Reply Generator',
      desc: 'Paste a received email and generate contextual replies or alternatives.',
      icon: <MessageSquareReply className="w-5 h-5" />,
      action: () => onNavigate('reply'),
    },
    {
      title: '5 Subject Line Styles',
      desc: 'Get Professional, Formal, Friendly, Catchy, and Short subject ideas.',
      icon: <TypeIcon className="w-5 h-5" />,
      action: () => onNavigate('subjects'),
    },
    {
      title: 'Smart Inbox & Spam Cleaner',
      desc: 'Connect Gmail read-only, categorize unread mail, and isolate spam or phishing.',
      icon: <ShieldAlert className="w-5 h-5" />,
      action: () => onNavigate('inbox'),
    },
    {
      title: 'Multi-Language Translate',
      desc: 'Translate existing drafts naturally across 8 supported languages.',
      icon: <Globe className="w-5 h-5" />,
      action: () => onQuickAction('translate'),
    },
    {
      title: 'Rewrite Email',
      desc: 'Refresh phrasing and structure while keeping your facts intact.',
      icon: <RefreshCw className="w-5 h-5" />,
      action: () => onQuickAction('rewrite'),
    },
    {
      title: 'Improve Email',
      desc: 'Elevate clarity, flow, and professionalism with side-by-side comparison.',
      icon: <Wand2 className="w-5 h-5" />,
      action: () => onQuickAction('improve'),
    },
    {
      title: 'Grammar Correction',
      desc: 'Fix spelling, punctuation, and tone slips automatically.',
      icon: <SpellCheck className="w-5 h-5" />,
      action: () => onQuickAction('grammar'),
    },
    {
      title: '12 Email Templates',
      desc: 'Start from job, internship, leave, apology, or meeting templates.',
      icon: <LayoutTemplate className="w-5 h-5" />,
      action: () => onNavigate('templates'),
    },
    {
      title: 'Draft History',
      desc: 'Search, preview, duplicate, edit, and manage saved drafts.',
      icon: <FileText className="w-5 h-5" />,
      action: () => onNavigate('drafts'),
    },
  ];

  const handleCopy = async (subject: string, body: string) => {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    onNotify('Email copied to clipboard.');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-12">
      {/* Welcome Banner */}
      <section className="rounded-3xl border border-[#F0D7E2] bg-white shadow-xs p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <p className="text-xs font-bold tracking-wider uppercase text-[#A33D70]">
            Workspace Dashboard
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#402038] [text-wrap:balance]">
            {firstName ? `Welcome back, ${firstName}` : 'Welcome to your Draftly Studio'}
          </h1>
          <p className="text-sm text-[#6E4D63] max-w-2xl">
            Draft, refine, analyze, and organize your academic and professional emails from one focused workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('templates')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Browse Templates</span>
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('generate')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PenSquare className="w-4 h-4" />
            <span>New Email</span>
          </button>
        </div>
      </section>

      {/* Real Statistics Row (Only real user data) */}
      <section aria-label="Workspace Metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#F0D7E2] p-5 space-y-1.5 shadow-xs">
          <p className="text-xs font-semibold text-[#6E4D63]">Emails Generated</p>
          <p className="text-3xl font-extrabold text-[#402038] font-mono tabular-nums">
            {generatedCount}
          </p>
          <p className="text-xs text-[#8C647E]">
            {generatedCount > 0
              ? 'Real AI & transform runs in your browser'
              : 'Generate your first email to track activity'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#F0D7E2] p-5 space-y-1.5 shadow-xs">
          <p className="text-xs font-semibold text-[#6E4D63]">Saved Drafts</p>
          {user ? (
            <>
              <p className="text-3xl font-extrabold text-[#402038] font-mono tabular-nums">
                {draftsLoading ? '—' : drafts.length}
              </p>
              <p className="text-xs text-[#8C647E]">
                Stored privately in PostgreSQL
              </p>
            </>
          ) : (
            <div className="pt-1 space-y-2">
              <p className="text-sm font-semibold text-[#402038]">Sign in required</p>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A33D70] hover:underline cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in with Google to view</span>
              </button>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#F0D7E2] p-5 space-y-1.5 shadow-xs">
          <p className="text-xs font-semibold text-[#6E4D63]">Recent Activity</p>
          <p className="text-lg font-bold text-[#402038] truncate font-mono tabular-nums pt-1">
            {latestTimestamp ? formatDate(latestTimestamp) : 'No activity yet'}
          </p>
          <p className="text-xs text-[#8C647E]">
            {lastSavedAt
              ? `Latest saved: ${drafts[0].tone} tone`
              : lastSessionAt
                ? `Latest action: ${sessionActivity[0].actionLabel}`
                : 'Ready when you start composing'}
          </p>
        </div>
      </section>

      {/* Quick Action Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-[#402038]">Quick Actions</h2>
          <span className="text-xs text-[#6E4D63]">Jump directly to an AI writing tool</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickActions.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={item.action}
              className="group bg-white rounded-2xl border border-[#F0D7E2] hover:border-[#A33D70] p-5 text-left shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-3">
                <span className="w-10 h-10 rounded-xl bg-[#F8E3EC] text-[#A33D70] group-hover:bg-[#A33D70] group-hover:text-white flex items-center justify-center transition-colors">
                  {item.icon}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#402038]">{item.title}</h3>
                  <p className="text-xs text-[#6E4D63] mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A33D70]">
                <span>Open tool</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Email Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#F8E3EC] pb-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#402038]">Recent Email Activity</h2>
              <p className="text-xs text-[#6E4D63]">
                {user
                  ? 'Your latest saved drafts ordered by most recently updated.'
                  : 'Emails generated during this browser session.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('drafts')}
              className="text-xs font-semibold text-[#A33D70] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all drafts
            </button>
          </div>

          {user && drafts.length > 0 ? (
            <div className="divide-y divide-[#F8E3EC]">
              {drafts.slice(0, 5).map((d) => (
                <div key={d.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-[#402038] truncate">{d.subject}</p>
                    <p className="text-xs text-[#6E4D63] flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#A33D70]">{d.recipientRole}</span>
                      <span aria-hidden="true">·</span>
                      <span>{d.tone}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3 h-3" />
                        {formatDate(d.updatedAt)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(d.subject, d.body)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#402038] bg-[#FFF8FA] border border-[#E8C4D4] hover:bg-[#F8E3EC] rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditDraft(d)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-lg cursor-pointer"
                    >
                      <span>Open</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : sessionActivity.length > 0 ? (
            <div className="divide-y divide-[#F8E3EC]">
              {sessionActivity.slice(0, 5).map((item) => (
                <div key={item.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-[#402038] truncate">{item.subject}</p>
                    <p className="text-xs text-[#6E4D63] flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#A33D70]">{item.actionLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.recipientRole}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDate(item.timestamp)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(item.subject, item.body)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#402038] bg-[#FFF8FA] border border-[#E8C4D4] hover:bg-[#F8E3EC] rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadSessionItem(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-lg cursor-pointer"
                    >
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center space-y-3">
              <span className="w-11 h-11 rounded-2xl bg-[#F8E3EC] text-[#A33D70] flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#402038]">No recent email activity yet</p>
                <p className="text-xs text-[#6E4D63] max-w-sm mx-auto">
                  Generate an email or start from a template to see your real drafting activity appear here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onQuickAction('generate')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Create First Email</span>
              </button>
            </div>
          )}
        </div>

        {/* Best-Practice & Safety Sidebar Card */}
        <div className="lg:col-span-4 bg-gradient-to-br from-[#402038] to-[#6E2858] text-white rounded-3xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F8E3EC]">
            <ShieldCheck className="w-4 h-4" />
            <span>Human-in-the-Loop Guarantee</span>
          </div>
          <p className="text-xs text-[#F8E3EC]/90 leading-relaxed">
            Draftly never sends emails automatically or accesses your inbox. Every draft runs through our quality analyzer so you review, refine, and send manually when ready.
          </p>
          <div className="pt-2 space-y-2">
            <button
              type="button"
              onClick={() => onNavigate('tips')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-[#402038] bg-[#FFF8FA] hover:bg-[#F8E3EC] rounded-xl transition-colors cursor-pointer"
            >
              <span>Read Email Writing Tips</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#A33D70]" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
