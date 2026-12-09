import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, CheckCircle2, Copy, XCircle } from 'lucide-react';
import {
  EmailExample,
  PROFESSIONAL_EMAIL_EXAMPLES,
  TONE_SELECTION_GUIDE,
  WRITING_TIP_CARDS,
} from '../data/writingTips';

interface WritingTipsPageProps {
  onUseExample: (example: EmailExample) => void;
  onNotify: (msg: string) => void;
}

const SUBJECT_LINE_PAIRS = [
  {
    weak: 'Question / Help pls',
    strong: 'Clarification on DBMS Lab 4 Submission — [Your Name]',
  },
  {
    weak: 'Meeting',
    strong: 'Request for 15-Minute Project Guidance Meeting This Week',
  },
  {
    weak: 'TechFest sponsorship',
    strong: 'Sponsorship Proposal: GLA TechFest 2026 (500+ Attendees)',
  },
];

const COMMON_MISTAKES = [
  'Writing casual text-message greetings like "Hey sir" or "Hii" to faculty or HODs.',
  'Sending vague subject lines such as "Urgent" or "Assignment" without course/context.',
  'Forgetting to attach mentioned files or omitting your roll number and section.',
  'Using overly demanding phrasing instead of polite availability requests.',
];

type CategoryFilter = 'All' | 'Academic' | 'Campus Club' | 'Administration';

export const WritingTipsPage: React.FC<WritingTipsPageProps> = ({
  onUseExample,
  onNotify,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [copiedExId, setCopiedExId] = useState<string | null>(null);

  const filteredExamples = useMemo(() => {
    if (categoryFilter === 'All') return PROFESSIONAL_EMAIL_EXAMPLES;
    return PROFESSIONAL_EMAIL_EXAMPLES.filter((ex) => ex.category === categoryFilter);
  }, [categoryFilter]);

  const handleCopyExample = async (ex: EmailExample) => {
    await navigator.clipboard.writeText(`Subject: ${ex.subject}\n\n${ex.preview}`);
    setCopiedExId(ex.id);
    onNotify('Example template copied to clipboard.');
    setTimeout(() => {
      setCopiedExId((curr) => (curr === ex.id ? null : curr));
    }, 1800);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-12">
      {/* Editorial Banner Header */}
      <div className="relative rounded-3xl overflow-hidden border border-[#E8C4D4] shadow-md min-h-[230px] flex items-end bg-[#402038]">
        <img
          src="/src/assets/images/tips_editorial_desk_1796801816103.jpg"
          alt="Minimalist study desk with notebook, fountain pen, and laptop"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#402038]/92 via-[#5E234E]/75 to-[#402038]/55"
        />
        <div className="relative z-10 p-7 sm:p-10 space-y-2 text-white">
          <p className="text-xs font-bold tracking-wider text-[#F8E3EC] uppercase">
            Writing Guide
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
            Write emails people want to read
          </h1>
          <p className="text-sm sm:text-base text-[#F8E3EC] max-w-2xl">
            Simple, practical tips to help every message feel clear, respectful, and confident.
          </p>
        </div>
      </div>

      {/* Rose & Plum 2-Column Tip Cards */}
      <section aria-label="Academic Email Etiquette Tips" className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {WRITING_TIP_CARDS.map((card, index) => {
          const isPrimary = index % 2 === 0;
          return (
            <article
              key={card.number}
              className="bg-white rounded-2xl border border-[#F0D7E2] shadow-xs hover:shadow-md transition-shadow p-6 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <span
                  className={`w-10 h-10 rounded-xl text-sm font-bold flex items-center justify-center shrink-0 shadow-xs tabular-nums ${
                    isPrimary ? 'bg-[#A33D70] text-white' : 'bg-[#402038] text-white'
                  }`}
                >
                  {card.number}
                </span>
                <div className="space-y-2">
                  <h2 className="text-base font-bold text-[#402038]">{card.title}</h2>
                  <p className="text-sm text-[#6E4D63] leading-relaxed">{card.description}</p>
                </div>
              </div>

              <div className="bg-[#FFF8FA] border border-[#F0D7E2] rounded-xl p-3.5 text-xs text-[#402038] leading-relaxed ml-0 sm:ml-14">
                <span className="font-bold text-[#A33D70]">{card.exampleLabel} </span>
                <span>{card.exampleText}</span>
              </div>
            </article>
          );
        })}
      </section>

      {/* Subject Line Comparison & Common Mistakes */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#402038]">
              Subject Line Do&apos;s &amp; Don&apos;ts
            </h2>
            <p className="text-xs text-[#6E4D63] mt-0.5">
              Specific subjects help faculty and coordinators prioritize your message immediately.
            </p>
          </div>
          <div className="space-y-3">
            {SUBJECT_LINE_PAIRS.map((pair) => (
              <div
                key={pair.weak}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#FFF8FA] border border-[#F0D7E2] text-xs"
              >
                <div className="flex items-start gap-2 text-rose-700">
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong className="block font-semibold">Avoid</strong>
                    {pair.weak}
                  </span>
                </div>
                <div className="flex items-start gap-2 text-[#402038]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#A33D70]" />
                  <span>
                    <strong className="block font-semibold text-[#A33D70]">Better</strong>
                    {pair.strong}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#F8E3EC]/65 rounded-3xl border border-[#E8C4D4] shadow-xs p-6 space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#402038]">
              Common Mistakes to Avoid
            </h2>
            <p className="text-xs text-[#5E3B54] mt-0.5">
              Quick pre-send checks before you paste your draft into Gmail or Outlook.
            </p>
          </div>
          <ul className="space-y-3 text-xs text-[#402038] leading-relaxed">
            {COMMON_MISTAKES.map((mistake) => (
              <li key={mistake} className="flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-[#A33D70] shrink-0 mt-0.5" />
                <span>{mistake}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Tone Selection Guide */}
      <section aria-label="Tone Selection Guide" className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-[#402038]">Tone Selection Guide</h2>
          <p className="text-sm text-[#6E4D63] mt-0.5">
            Choose the tone that matches your recipient&apos;s role and campus context.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TONE_SELECTION_GUIDE.map((item, idx) => (
            <div
              key={item.tone}
              className={`p-4 rounded-2xl border border-[#F0D7E2] space-y-1.5 ${
                idx % 2 === 0 ? 'bg-[#FFF8FA]' : 'bg-[#F8E3EC]/45'
              }`}
            >
              <p className="text-sm font-bold text-[#402038]">{item.tone}</p>
              <p className="text-xs font-semibold text-[#A33D70]">Best for: {item.bestFor}</p>
              <p className="text-xs text-[#5E3B54] leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Professional Email Examples with Filter Tabs */}
      <section aria-label="Professional Email Examples" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#402038]">
              Professional Email Examples
            </h2>
            <p className="text-sm text-[#6E4D63] mt-0.5">
              Load any example directly into Compose or copy it immediately.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter email examples by category"
            className="inline-flex items-center gap-1 p-1 bg-[#F8E3EC]/70 rounded-xl w-fit"
          >
            {(['All', 'Academic', 'Campus Club', 'Administration'] as CategoryFilter[]).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#A33D70] shadow-xs'
                      : 'text-[#6E4D63] hover:text-[#402038]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {filteredExamples.map((ex) => {
            const isCopied = copiedExId === ex.id;
            return (
              <article
                key={ex.id}
                className="bg-white rounded-2xl border border-[#F0D7E2] shadow-xs p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#A33D70]">
                    {ex.category} · {ex.tone}
                  </p>
                  <h3 className="text-base font-bold text-[#402038]">{ex.title}</h3>
                  <p className="text-xs font-medium text-[#5E3B54]">
                    Subject: {ex.subject}
                  </p>
                  <p className="text-xs text-[#6E4D63] leading-relaxed bg-[#FFF8FA] rounded-xl p-3 border border-[#F0D7E2]">
                    {ex.preview}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUseExample(ex)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Try in Compose</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#A33D70]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyExample(ex)}
                    aria-label={`Copy ${ex.title}`}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-[#402038] bg-white border border-[#E8C4D4] hover:bg-[#FFF8FA] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isCopied ? (
                      <Check className="w-3.5 h-3.5 text-[#A33D70]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#6E4D63]" />
                    )}
                    <span>{isCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
