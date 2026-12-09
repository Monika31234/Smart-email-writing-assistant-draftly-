import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  EMAIL_TEMPLATES,
  EmailTemplateItem,
  TemplateCategory,
} from '../data/templates';
import { EmailTone, SUPPORTED_LANGUAGES, SupportedLanguage } from '../types/email';

interface TemplatesPageProps {
  isGenerating: boolean;
  onGenerateFromTemplate: (params: {
    recipientRole: string;
    purpose: string;
    tone: EmailTone;
    language: SupportedLanguage;
    keyPoints: string;
  }) => Promise<void>;
  onOpenInCompose: (template: EmailTemplateItem) => void;
}

const TEMPLATE_TONES: EmailTone[] = [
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
];

export const TemplatesPage: React.FC<TemplatesPageProps> = ({
  isGenerating,
  onGenerateFromTemplate,
  onOpenInCompose,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | TemplateCategory>('All');
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplateItem | null>(null);

  const [roleInput, setRoleInput] = useState('');
  const [toneInput, setToneInput] = useState<EmailTone>('Professional');
  const [languageInput, setLanguageInput] = useState<SupportedLanguage>('English');
  const [purposeInput, setPurposeInput] = useState('');
  const [keyPointsInput, setKeyPointsInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EMAIL_TEMPLATES.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.recipientRole.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  const handleSelectTemplate = (tpl: EmailTemplateItem) => {
    setSelectedTemplate(tpl);
    setRoleInput(tpl.recipientRole);
    setToneInput(tpl.tone);
    setLanguageInput('English');
    setPurposeInput(tpl.defaultPurpose);
    setKeyPointsInput(tpl.placeholderKeyPoints);
    setFormError(null);
  };

  const handleSubmitTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purposeInput.trim()) {
      setFormError('Draft generation rejected: Purpose is required.');
      return;
    }
    setFormError(null);
    await onGenerateFromTemplate({
      recipientRole: roleInput.trim() || 'Recipient',
      purpose: purposeInput.trim(),
      tone: toneInput,
      language: languageInput,
      keyPoints: keyPointsInput.trim(),
    });
    setSelectedTemplate(null);
  };

  const categories: ('All' | TemplateCategory)[] = [
    'All',
    'Career',
    'Academic',
    'Workplace',
    'Business',
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div className="rounded-3xl border border-[#F0D7E2] bg-gradient-to-r from-[#FFF8FA] via-[#F8E3EC] to-[#FFF8FA] p-6 sm:p-8 text-center space-y-2">
        <p className="text-xs font-bold tracking-wider uppercase text-[#A33D70]">
          Template Gallery
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#402038] [text-wrap:balance]">
          Ready-to-Use Email Templates
        </h1>
        <p className="text-sm sm:text-base text-[#5E3B54] max-w-2xl mx-auto">
          Choose a scenario, customize your details and tone, and let Draftly generate a personalized draft ready for review.
        </p>
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C647E] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates (e.g. Internship, Apology, Follow-up)..."
            aria-label="Search email templates"
            className="w-full pl-11 pr-4 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-2xl text-[#402038] placeholder:text-[#9A7A90] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC]"
          />
        </div>

        <div
          role="tablist"
          aria-label="Template categories"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F8E3EC]/70 rounded-xl w-fit"
        >
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

      {/* Templates Grid */}
      {filteredTemplates.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#F0D7E2] p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#402038]">
            No templates match &ldquo;{search}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategory('All');
            }}
            className="text-xs font-semibold text-[#A33D70] hover:underline cursor-pointer"
          >
            Show all 12 templates
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTemplates.map((tpl) => (
            <article
              key={tpl.id}
              className="bg-white rounded-2xl border border-[#F0D7E2] hover:border-[#A33D70] shadow-xs hover:shadow-md transition-all p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#A33D70] flex items-center gap-2">
                  <span>{tpl.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{tpl.tone}</span>
                </div>
                <h2 className="text-base font-bold text-[#402038]">{tpl.title}</h2>
                <p className="text-xs text-[#6E4D63] leading-relaxed">
                  {tpl.description}
                </p>
                <p className="text-[11px] text-[#8C647E]">
                  Default recipient: {tpl.recipientRole}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[#F8E3EC]">
                <button
                  type="button"
                  onClick={() => handleSelectTemplate(tpl)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Customize &amp; Generate</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInCompose(tpl)}
                  title="Open template directly in Compose"
                  className="inline-flex items-center justify-center px-3 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5 text-[#A33D70]" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Template Customizer Modal */}
      {selectedTemplate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-modal-title"
          className="fixed inset-0 z-50 bg-[#402038]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitTemplate}
            className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xl max-w-xl w-full p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#F8E3EC] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#A33D70]">
                  {selectedTemplate.category} Template
                </p>
                <h3 id="template-modal-title" className="text-lg font-bold text-[#402038]">
                  {selectedTemplate.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTemplate(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg hover:bg-[#FFF8FA] flex items-center justify-center text-[#6E4D63] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="tpl-role" className="block text-xs font-bold text-[#402038]">
                  Recipient Role
                </label>
                <input
                  id="tpl-role"
                  type="text"
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] focus:bg-white focus:outline-none focus:border-[#A33D70]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tpl-tone" className="block text-xs font-bold text-[#402038]">
                  Desired Tone
                </label>
                <select
                  id="tpl-tone"
                  value={toneInput}
                  onChange={(e) => setToneInput(e.target.value as EmailTone)}
                  className="w-full px-3 py-2 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] focus:bg-white focus:outline-none focus:border-[#A33D70]"
                >
                  {TEMPLATE_TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tpl-language" className="block text-xs font-bold text-[#402038]">
                  Language
                </label>
                <select
                  id="tpl-language"
                  value={languageInput}
                  onChange={(e) => setLanguageInput(e.target.value as SupportedLanguage)}
                  className="w-full px-3 py-2 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] focus:bg-white focus:outline-none focus:border-[#A33D70]"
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
              <label htmlFor="tpl-purpose" className="block text-xs font-bold text-[#402038]">
                Email Purpose <span className="text-[#A33D70]">*</span>
              </label>
              <input
                id="tpl-purpose"
                type="text"
                value={purposeInput}
                onChange={(e) => setPurposeInput(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] focus:bg-white focus:outline-none focus:border-[#A33D70]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tpl-points" className="block text-xs font-bold text-[#402038]">
                Customize Key Details
              </label>
              <textarea
                id="tpl-points"
                rows={4}
                value={keyPointsInput}
                onChange={(e) => setKeyPointsInput(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] focus:bg-white focus:outline-none focus:border-[#A33D70] resize-y"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#F8E3EC]">
              <button
                type="button"
                onClick={() => {
                  const target = selectedTemplate;
                  setSelectedTemplate(null);
                  onOpenInCompose({
                    ...target,
                    defaultPurpose: purposeInput,
                    placeholderKeyPoints: keyPointsInput,
                    tone: toneInput,
                  });
                }}
                className="px-4 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl cursor-pointer"
              >
                Edit in Compose
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-60 rounded-xl cursor-pointer"
              >
                {isGenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isGenerating ? 'Generating...' : 'Generate Email with AI'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
