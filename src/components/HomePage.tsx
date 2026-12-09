import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  Edit3,
  Gauge,
  Globe,
  LayoutTemplate,
  Lightbulb,
  MessageSquareReply,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Type as TypeIcon,
} from 'lucide-react';
import { EMAIL_TEMPLATES, EmailTemplateItem } from '../data/templates';
import { AppPage, EmailTone, RecipientRole } from '../types/email';

interface HomePageProps {
  onGetStarted: () => void;
  onTryNow: () => void;
  onNavigate: (page: AppPage) => void;
  onQuickPreset: (role: RecipientRole, tone: EmailTone, purpose: string) => void;
  onSelectTemplate: (template: EmailTemplateItem) => void;
}

const HERO_IMG = '/src/assets/images/hero_campus_backdrop_1796801816803.jpg';
const STUDENT_IMG = '/src/assets/images/feature_student_writing_1796801816442.jpg';
const CLUB_IMG = '/src/assets/images/feature_campus_club_1796801816385.jpg';

const FAQ_ITEMS = [
  {
    q: 'Does Draftly automatically send emails on my behalf?',
    a: 'No. Draftly strictly generates editable drafts for you to review, refine, copy, and send manually from your own email client.',
  },
  {
    q: 'Can I rewrite or fix grammar in an email I already wrote?',
    a: 'Yes. Paste any draft into the Draft Editor and use Rewrite Email, Fix Grammar, Improve Email, Change Tone, Shorten, or Expand with a side-by-side Before & After view.',
  },
  {
    q: 'How is the Email Quality Analyzer score calculated?',
    a: 'Scores are calculated directly from your actual subject and email body—checking readability, sentence length, greeting/closing structure, clarity, and informal shorthand.',
  },
  {
    q: 'Are my saved email drafts kept private?',
    a: 'Yes. Saved drafts are stored in PostgreSQL and isolated strictly to your signed-in Google account.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  onGetStarted,
  onTryNow,
  onNavigate,
  onQuickPreset,
  onSelectTemplate,
}) => {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const popularTemplates = EMAIL_TEMPLATES.filter((t) => t.popular).slice(0, 6);

  return (
    <div className="space-y-14 pb-10">
      {/* Hero Section */}
      <section className="relative rounded-3xl border border-[#F0D7E2] shadow-md overflow-hidden bg-gradient-to-br from-[#FFF8FA] via-white to-[#F8E3EC]">
        <img
          src={HERO_IMG}
          alt="Sunlit university study atrium with students working on laptops"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-35 pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#FFF8FA]/95 via-[#FFF8FA]/85 to-[#F8E3EC]/75"
        />

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-4">
              <p className="inline-block text-xs font-bold tracking-wider uppercase text-[#A33D70]">
                Draftly · Smart Email Writing Assistant
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#402038] leading-[1.1] [text-wrap:balance]">
                Write Better Emails.{' '}
                <span className="bg-gradient-to-r from-[#A33D70] to-[#6E2858] bg-clip-text text-transparent">
                  Communicate Smarter.
                </span>
              </h1>
              <p className="text-base text-[#5E3B54] leading-relaxed max-w-xl">
                Draftly helps students, club coordinators, and professionals generate clear, well-toned email drafts, refine grammar, compare improvements side-by-side, and save templates securely.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl shadow-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onTryNow}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold text-[#402038] bg-white border border-[#E8C4D4] hover:bg-[#F8E3EC] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#A33D70]" />
                <span>Try Now</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-[#6E4D63] pt-1">
              <span>12 Ready Templates</span>
              <span aria-hidden="true" className="text-[#A33D70]">·</span>
              <span>11 Tones &amp; 8 Languages</span>
              <span aria-hidden="true" className="text-[#A33D70]">·</span>
              <span>AI Reply Generator</span>
              <span aria-hidden="true" className="text-[#A33D70]">·</span>
              <span>5 Subject Styles</span>
              <span aria-hidden="true" className="text-[#A33D70]">·</span>
              <span>Live Quality Analyzer</span>
            </div>
          </div>

          {/* Preview Card */}
          <div className="lg:col-span-6 relative">
            <div className="bg-white rounded-2xl border border-[#F0D7E2] shadow-xl p-6 space-y-5 relative">
              <div className="flex items-center justify-between gap-3 border-b border-[#F8E3EC] pb-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#A33D70] to-[#402038] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Edit3 className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#402038]">New email draft</p>
                    <p className="text-xs font-medium text-[#A33D70]">Professional tone</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#A33D70] whitespace-nowrap shrink-0">
                  Ready to edit
                </span>
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-bold text-[#402038]">
                  Request for project guidance
                </h2>
                <div className="bg-[#FFF8FA] border border-[#F0D7E2] rounded-xl p-4 text-sm text-[#402038] leading-relaxed space-y-3">
                  <p>Dear Professor,</p>
                  <p>
                    I hope you are doing well. I am writing to request your guidance regarding our final year project.
                  </p>
                  <p>
                    Our team would appreciate your feedback on the proposed approach...
                  </p>
                </div>
              </div>

              <div className="sm:absolute sm:-left-6 sm:top-20 bg-white border border-[#E8C4D4] shadow-lg rounded-2xl px-4 py-2.5 flex items-center gap-2.5 w-fit">
                <span className="w-8 h-8 rounded-lg bg-[#F8E3EC] text-[#A33D70] flex items-center justify-center shrink-0">
                  <Lightbulb className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold text-[#402038] whitespace-nowrap">
                  Clear &amp; concise
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Options Strip */}
      <section aria-label="Quick Access Tools" className="bg-white rounded-2xl border border-[#F0D7E2] p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#A33D70]">
            All Draftly Tools
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'compose', label: 'Compose & Translate' },
                { id: 'reply', label: 'AI Reply Generator' },
                { id: 'subjects', label: 'Subject Line Generator' },
                { id: 'inbox', label: 'Smart Inbox & Spam Cleaner' },
                { id: 'templates', label: '12 Email Templates' },
                { id: 'drafts', label: 'Saved Drafts' },
                { id: 'tips', label: 'Writing Tips' },
              ] as { id: AppPage; label: string }[]
            ).map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onNavigate(tool.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#FFF8FA] border border-[#E8C4D4] hover:border-[#A33D70] hover:bg-[#F8E3EC] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{tool.label}</span>
                <ArrowRight className="w-3 h-3 text-[#A33D70]" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Overview Grid (All Original + New Features Preserved) */}
      <section className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-2xl font-extrabold text-[#402038]">
            Everything You Need to Write Better Emails
          </h2>
          <p className="text-sm text-[#6E4D63]">
            Built around real writing workflows—from blank-page generation to replies, multi-language translation, and final grammar polish.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {(
            [
              {
                icon: <Sliders className="w-5 h-5" />,
                title: '11-Tone Adaptive Drafting',
                desc: 'Switch effortlessly between Professional, Formal, Friendly, Persuasive, Confident, Polite, Enthusiastic, or Apologetic.',
                target: 'compose',
              },
              {
                icon: <MessageSquareReply className="w-5 h-5" />,
                title: 'AI Email Reply Generator',
                desc: 'Paste received emails, pick Accept, Decline, Follow Up, or Custom intention, and create alternative replies in seconds.',
                target: 'reply',
              },
              {
                icon: <Globe className="w-5 h-5" />,
                title: '8-Language Writing & Translation',
                desc: 'Draft and translate naturally in English, Hindi, Spanish, French, German, Arabic, Japanese, and Chinese.',
                target: 'compose',
              },
              {
                icon: <TypeIcon className="w-5 h-5" />,
                title: '5-Style Subject Line Generator',
                desc: 'Generate Professional, Formal, Friendly, Catchy, and Short and Clear subject lines tailored to your email.',
                target: 'subjects',
              },
              {
                icon: <ShieldAlert className="w-5 h-5" />,
                title: 'AI Smart Inbox & Spam Cleaner',
                desc: 'Connect Gmail in read-only mode, categorize thousands of unread emails, detect phishing, and clean spam safely.',
                target: 'inbox',
              },
              {
                icon: <ArrowRightLeft className="w-5 h-5" />,
                title: 'Before & After Comparison',
                desc: 'Rewrite, shorten, expand, or fix grammar while inspecting every structural improvement side-by-side.',
                target: 'compose',
              },
              {
                icon: <Gauge className="w-5 h-5" />,
                title: 'Real-Time Quality Analyzer',
                desc: 'Evaluates grammar mechanics, readability, clarity, tone alignment, and paragraph balance with actionable fixes.',
                target: 'compose',
              },
              {
                icon: <LayoutTemplate className="w-5 h-5" />,
                title: '12 Ready-to-Use Templates',
                desc: 'Start quickly with Job Applications, Leave Requests, Meeting Requests, Follow-ups, Apologies, and more.',
                target: 'templates',
              },
              {
                icon: <Sparkles className="w-5 h-5" />,
                title: 'Fact-Safe Generation',
                desc: 'Enforces mandatory email purpose and uses clean placeholders instead of fabricating dates or personal facts.',
                target: 'compose',
              },
              {
                icon: <Shield className="w-5 h-5" />,
                title: 'Private Draft History',
                desc: 'Search, preview, duplicate, edit, and delete your personal email drafts in PostgreSQL with zero auto-sending.',
                target: 'drafts',
              },
            ] as { icon: React.ReactNode; title: string; desc: string; target: AppPage }[]
          ).map((feat, idx) => (
            <button
              key={feat.title}
              type="button"
              onClick={() => onNavigate(feat.target)}
              className="group bg-white border border-[#F0D7E2] hover:border-[#A33D70] rounded-2xl p-6 shadow-xs hover:shadow-md transition-all space-y-3 text-left cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-3">
                <span
                  className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                    idx % 3 === 0
                      ? 'bg-[#F8E3EC] text-[#A33D70]'
                      : idx % 3 === 1
                        ? 'bg-[#A33D70] text-white'
                        : 'bg-[#402038] text-white'
                  }`}
                >
                  {feat.icon}
                </span>
                <h3 className="text-base font-bold text-[#402038]">{feat.title}</h3>
                <p className="text-sm text-[#6E4D63] leading-relaxed">{feat.desc}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A33D70] pt-1">
                <span>Open feature</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Popular Email Templates Section */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-extrabold text-[#402038]">
              Popular Email Templates
            </h2>
            <p className="text-sm text-[#6E4D63] mt-0.5">
              Select a template to customize details and generate immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('templates')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A33D70] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Explore all 12 templates</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {popularTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(tpl)}
              className="group bg-white rounded-2xl border border-[#F0D7E2] hover:border-[#A33D70] p-5 text-left shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#A33D70]">
                  {tpl.category} · {tpl.tone}
                </p>
                <h3 className="text-sm font-bold text-[#402038]">{tpl.title}</h3>
                <p className="text-xs text-[#6E4D63] leading-relaxed">{tpl.description}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A33D70]">
                <span>Use template</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Visual Campus Use-Case Photography Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="group relative rounded-3xl overflow-hidden border border-[#E8C4D4] shadow-md aspect-[4/3] bg-[#402038]">
          <img
            src={STUDENT_IMG}
            alt="College student drafting an academic email on a laptop in a sunlit library"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#402038]/95 via-[#402038]/45 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-6 space-y-3 text-white">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F8E3EC]">
              Students &amp; Researchers
            </p>
            <h3 className="text-xl font-bold leading-snug text-white">
              Respectful Faculty &amp; Academic Requests
            </h3>
            <p className="text-sm text-[#F8E3EC]/90 leading-relaxed">
              Project guidance meetings, lab extensions, and internship inquiries with proper academic salutations.
            </p>
            <button
              type="button"
              onClick={() =>
                onQuickPreset(
                  'Faculty',
                  'Respectful',
                  'Request a 15-minute meeting to discuss final year project feedback'
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#402038] bg-[#FFF8FA] hover:bg-[#F8E3EC] rounded-xl transition-all cursor-pointer shadow-sm"
            >
              <span>Draft Faculty Email</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#A33D70]" />
            </button>
          </div>
        </div>

        <div className="group relative rounded-3xl overflow-hidden border border-[#E8C4D4] shadow-md aspect-[4/3] bg-[#402038]">
          <img
            src={CLUB_IMG}
            alt="Campus club coordinators collaborating around laptops in a modern university studio"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#402038]/95 via-[#5E234E]/45 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-6 space-y-3 text-white">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F8E3EC]">
              Campus Club Coordinators
            </p>
            <h3 className="text-xl font-bold leading-snug text-white">
              Sponsorship Pitches &amp; Event Approvals
            </h3>
            <p className="text-sm text-[#F8E3EC]/90 leading-relaxed">
              Auditorium booking letters, alumni sponsorship decks, and clear volunteer announcements.
            </p>
            <button
              type="button"
              onClick={() =>
                onQuickPreset(
                  'External Sponsor',
                  'Persuasive',
                  'Invite industry partner to sponsor our annual campus hackathon'
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#402038] bg-[#FFF8FA] hover:bg-[#F8E3EC] rounded-xl transition-all cursor-pointer shadow-sm"
            >
              <span>Draft Club Pitch</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#A33D70]" />
            </button>
          </div>
        </div>
      </section>

      {/* How It Works & Benefits */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#F8E3EC]/65 border border-[#E8C4D4] rounded-3xl p-6 sm:p-8 space-y-6">
          <h2 className="text-xl font-extrabold text-[#402038]">How It Works</h2>
          <div className="space-y-4">
            {[
              {
                step: '01',
                badgeClass: 'bg-[#A33D70] text-white',
                title: 'Choose a Template or Enter Your Purpose',
                desc: 'Pick a recipient role, enter your specific purpose, or start from one of 12 templates.',
              },
              {
                step: '02',
                badgeClass: 'bg-[#6E2858] text-white',
                title: 'Select Tone, Refine & Compare',
                desc: 'Generate your draft, then run Rewrite, Fix Grammar, or Change Tone with Before & After comparison.',
              },
              {
                step: '03',
                badgeClass: 'bg-[#402038] text-white',
                title: 'Check Quality, Save & Copy Manually',
                desc: 'Verify readability and structure scores, save to Draft History, and copy into your mail client.',
              },
            ].map((item) => (
              <div key={item.step} className="flex items-start gap-4 bg-white rounded-2xl p-4 border border-[#F0D7E2] shadow-xs">
                <span className={`w-10 h-10 rounded-xl text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${item.badgeClass}`}>
                  {item.step}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#402038]">{item.title}</h3>
                  <p className="text-sm text-[#6E4D63] mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-gradient-to-br from-[#402038] via-[#5B274D] to-[#7D3161] text-white rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-lg">
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold text-white">
              Benefits of Using Draftly
            </h2>
            <ul className="space-y-3 text-sm text-[#F8E3EC]">
              {[
                'Eliminates blank-page hesitation before emailing faculty or recruiters.',
                'Prevents overly casual phrasing in official applications.',
                'Catches grammar slips and long run-on sentences before sending.',
                'Stores reusable drafts privately for fast follow-ups.',
                'Zero automatic sending—you remain 100% in control.',
              ].map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F8E3EC] shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={onGetStarted}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-[#402038] bg-[#FFF8FA] hover:bg-[#F8E3EC] rounded-xl transition-all cursor-pointer shadow-sm"
          >
            <span>Open Workspace Dashboard</span>
            <ArrowRight className="w-4 h-4 text-[#A33D70]" />
          </button>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section aria-label="Frequently Asked Questions" className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-[#402038]">
            Frequently Asked Questions
          </h2>
          <p className="text-sm text-[#6E4D63] mt-0.5">
            Quick answers about privacy, AI drafting, and quality checks.
          </p>
        </div>

        <div className="divide-y divide-[#F8E3EC]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={item.q} className="py-3.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left text-sm font-bold text-[#402038] hover:text-[#A33D70] transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 text-[#A33D70] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2 text-sm text-[#6E4D63] leading-relaxed pr-6">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
