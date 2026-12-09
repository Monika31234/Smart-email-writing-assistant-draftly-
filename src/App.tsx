import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { ComparisonState, ComposePage } from './components/ComposePage';
import { DashboardPage, SessionActivityItem } from './components/DashboardPage';
import { HomePage } from './components/HomePage';
import { InboxOrganizerPage } from './components/InboxOrganizerPage';
import { ReplyGeneratorPage } from './components/ReplyGeneratorPage';
import { SavedDraftsPage } from './components/SavedDraftsPage';
import { SidebarNav } from './components/SidebarNav';
import { SubjectLinesPage } from './components/SubjectLinesPage';
import { TemplatesPage } from './components/TemplatesPage';
import { TopNav } from './components/TopNav';
import { WritingTipsPage } from './components/WritingTipsPage';
import { EmailTemplateItem } from './data/templates';
import { EmailExample } from './data/writingTips';
import { auth, clearCachedGmailAccessToken, googleAuthProvider } from './lib/firebase';
import {
  AppPage,
  DraftItem,
  EmailTone,
  GenerationMode,
  SupportedLanguage,
  TransformAction,
} from './types/email';

const PAGE_TO_PATH: Record<AppPage, string> = {
  home: '/draftly',
  dashboard: '/draftly/dashboard',
  compose: '/draftly/compose',
  reply: '/draftly/reply-generator',
  subjects: '/draftly/subject-lines',
  inbox: '/draftly/inbox-organizer',
  templates: '/draftly/templates',
  drafts: '/draftly/saved-drafts',
  tips: '/draftly/writing-tips',
};

function getPageFromPath(pathname: string): AppPage {
  const clean = pathname.toLowerCase().replace(/\/+$/, '');
  if (clean.endsWith('/dashboard')) return 'dashboard';
  if (clean.endsWith('/compose')) return 'compose';
  if (clean.endsWith('/reply-generator') || clean.endsWith('/reply')) return 'reply';
  if (clean.endsWith('/subject-lines') || clean.endsWith('/subjects')) return 'subjects';
  if (clean.endsWith('/inbox-organizer') || clean.endsWith('/inbox')) return 'inbox';
  if (clean.endsWith('/templates')) return 'templates';
  if (clean.endsWith('/saved-drafts') || clean.endsWith('/drafts')) return 'drafts';
  if (clean.endsWith('/writing-tips') || clean.endsWith('/tips')) return 'tips';
  return 'home';
}

const ACTION_LABELS: Record<TransformAction, string> = {
  rewrite: 'Rewrite Email',
  improve: 'Improve Email',
  grammar: 'Fix Grammar',
  tone: 'Change Tone',
  shorten: 'Shorten Email',
  expand: 'Expand Email',
  subject: 'Generate Subject Line',
  translate: 'Translate Email',
  subject_lines: '5 Subject Lines',
};

const REAL_STATS_STORAGE_KEY = 'draftly_real_stats_v1';

interface StoredRealStats {
  generatedCount: number;
  sessionActivity: SessionActivityItem[];
}

function readRealStats(): StoredRealStats {
  try {
    const raw = localStorage.getItem(REAL_STATS_STORAGE_KEY);
    if (!raw) return { generatedCount: 0, sessionActivity: [] };
    const parsed = JSON.parse(raw) as Partial<StoredRealStats>;
    return {
      generatedCount: typeof parsed.generatedCount === 'number' ? parsed.generatedCount : 0,
      sessionActivity: Array.isArray(parsed.sessionActivity) ? parsed.sessionActivity : [],
    };
  } catch {
    return { generatedCount: 0, sessionActivity: [] };
  }
}

export default function App() {
  const [activePage, setActivePageState] = useState<AppPage>(() =>
    getPageFromPath(window.location.pathname)
  );

  const setActivePage = useCallback((page: AppPage) => {
    setActivePageState(page);
    const nextPath = PAGE_TO_PATH[page];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const targetPath = PAGE_TO_PATH[getPageFromPath(window.location.pathname)];
    if (window.location.pathname !== targetPath) {
      window.history.replaceState({}, '', targetPath);
    }
    const handlePopState = () => {
      setActivePageState(getPageFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Restore unsaved compose work-in-progress from sessionStorage
  const readStoredCompose = () => {
    try {
      const raw = sessionStorage.getItem('draftly_compose_wip');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const initialWip = readStoredCompose();

  // Compose & Draft Editor state
  const [recipientRole, setRecipientRole] = useState<string>(initialWip?.recipientRole || 'Faculty');
  const [purpose, setPurpose] = useState<string>(initialWip?.purpose || '');
  const [tone, setTone] = useState<EmailTone>((initialWip?.tone as EmailTone) || 'Formal');
  const [language, setLanguage] = useState<SupportedLanguage>(
    (initialWip?.language as SupportedLanguage) || 'English'
  );
  const [translateLanguage, setTranslateLanguage] = useState<SupportedLanguage>('Hindi');
  const [keyPoints, setKeyPoints] = useState<string>(initialWip?.keyPoints || '');
  const [subject, setSubject] = useState<string>(initialWip?.subject || '');
  const [body, setBody] = useState<string>(initialWip?.body || '');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [generationMode, setGenerationMode] = useState<GenerationMode | null>(null);
  const [useMockMode, setUseMockMode] = useState<boolean>(false);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [transformingAction, setTransformingAction] = useState<TransformAction | null>(null);
  const [comparison, setComparison] = useState<ComparisonState | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);

  // Real user metrics & activity
  const initialStats = readRealStats();
  const [generatedCount, setGeneratedCount] = useState<number>(initialStats.generatedCount);
  const [sessionActivity, setSessionActivity] = useState<SessionActivityItem[]>(
    initialStats.sessionActivity
  );

  // Saved drafts from PostgreSQL
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [draftsLoading, setDraftsLoading] = useState<boolean>(false);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [inboxReplySeed, setInboxReplySeed] = useState<{
    key: number;
    subject: string;
    body: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const recordRealActivity = useCallback((entry: Omit<SessionActivityItem, 'id' | 'timestamp'>) => {
    const newItem: SessionActivityItem = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    };
    setGeneratedCount((prevCount) => {
      const nextCount = prevCount + 1;
      setSessionActivity((prevList) => {
        const nextList = [newItem, ...prevList].slice(0, 15);
        try {
          localStorage.setItem(
            REAL_STATS_STORAGE_KEY,
            JSON.stringify({ generatedCount: nextCount, sessionActivity: nextList })
          );
        } catch {
          // ignore storage quota errors
        }
        return nextList;
      });
      return nextCount;
    });
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        'draftly_compose_wip',
        JSON.stringify({ recipientRole, purpose, tone, language, keyPoints, subject, body })
      );
    } catch {
      // ignore storage quota issues
    }
  }, [recipientRole, purpose, tone, language, keyPoints, subject, body]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Load safe server AI mode status
  useEffect(() => {
    fetch('/api/config/status')
      .then((res) => res.json())
      .then((data) => {
        setAiConfigured(Boolean(data.ai_configured));
        if (!data.ai_configured) setUseMockMode(true);
      })
      .catch(() => setAiConfigured(null));
  }, []);

  const fetchSavedDrafts = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setDrafts([]);
      return;
    }
    setDraftsLoading(true);
    setDraftsError(null);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/drafts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load saved drafts.');
      }
      setDrafts(Array.isArray(data.drafts) ? data.drafts : []);
    } catch (err) {
      setDraftsError(err instanceof Error ? err.message : 'Unable to load drafts.');
    } finally {
      setDraftsLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      fetchSavedDrafts(firebaseUser);
    });
    return () => unsub();
  }, [fetchSavedDrafts]);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleAuthProvider);
      showToast('Signed in successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    clearCachedGmailAccessToken();
    await signOut(auth);
    setDrafts([]);
    showToast('Signed out.');
  };

  const handleCreateEmail = () => {
    setEditingDraftId(null);
    setValidationError(null);
    setSaveSuccessMessage(null);
    setComparison(null);
    setActivePage('compose');
  };

  const handleStartNewDraft = () => {
    setEditingDraftId(null);
    setRecipientRole('Faculty');
    setPurpose('');
    setTone('Formal');
    setLanguage('English');
    setKeyPoints('');
    setSubject('');
    setBody('');
    setGenerationMode(null);
    setComparison(null);
    setValidationError(null);
    setSaveSuccessMessage(null);
    showToast('Started a fresh email draft.');
  };

  const runGenerateRequest = async (params: {
    recipientRole: string;
    purpose: string;
    tone: EmailTone;
    language: SupportedLanguage;
    keyPoints: string;
  }) => {
    setIsGenerating(true);
    setValidationError(null);
    setSaveSuccessMessage(null);
    setComparison(null);

    try {
      const res = await fetch('/api/drafts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientRole: params.recipientRole.trim(),
          purpose: params.purpose.trim(),
          tone: params.tone,
          language: params.language,
          keyPoints: params.keyPoints.trim(),
          useMock: useMockMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Draft generation failed.');
      }

      const generatedSubject = data.subject || '';
      const generatedBody = data.body || '';
      const mode: GenerationMode = data.generation_mode || 'External API';

      setSubject(generatedSubject);
      setBody(generatedBody);
      setGenerationMode(mode);
      recordRealActivity({
        subject: generatedSubject || params.purpose,
        recipientRole: params.recipientRole.trim(),
        tone: `${params.tone} · ${params.language}`,
        actionLabel: 'Generated Draft',
        body: generatedBody,
        purpose: params.purpose.trim(),
      });
      showToast(`Draft generated in ${params.language} for your review.`);
      return true;
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to generate draft right now.'
      );
      return false;
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateDraft = async () => {
    if (!purpose || purpose.trim().length === 0) {
      setValidationError('Draft generation rejected: Purpose is required.');
      return;
    }
    if (!recipientRole || recipientRole.trim().length === 0) {
      setValidationError('Please select or specify a recipient role.');
      return;
    }

    await runGenerateRequest({
      recipientRole,
      purpose,
      tone,
      language,
      keyPoints,
    });
  };

  const handleGenerateFromTemplate = async (params: {
    recipientRole: string;
    purpose: string;
    tone: EmailTone;
    language: SupportedLanguage;
    keyPoints: string;
  }) => {
    setEditingDraftId(null);
    setRecipientRole(params.recipientRole);
    setPurpose(params.purpose);
    setTone(params.tone);
    setLanguage(params.language);
    setKeyPoints(params.keyPoints);
    await runGenerateRequest(params);
    setActivePage('compose');
  };

  const handleOpenTemplateInCompose = (tpl: EmailTemplateItem) => {
    setEditingDraftId(null);
    setRecipientRole(tpl.recipientRole);
    setTone(tpl.tone);
    setLanguage('English');
    setPurpose(tpl.defaultPurpose);
    setKeyPoints(tpl.placeholderKeyPoints);
    setSubject('');
    setBody('');
    setComparison(null);
    setValidationError(null);
    setSaveSuccessMessage(null);
    setActivePage('compose');
    showToast(`${tpl.title} loaded — customize details and click Generate Draft.`);
  };

  const handleTransform = async (
    action: TransformAction,
    overrideBody?: string,
    overrideSubject?: string
  ) => {
    const activeBody = overrideBody !== undefined ? overrideBody : body;
    const activeSubject = overrideSubject !== undefined ? overrideSubject : subject;

    if (!activeBody.trim()) {
      setValidationError(
        action === 'subject'
          ? 'Please add an email body so Draftly can generate a matching subject line.'
          : 'Please generate a draft or paste email text into the editor before running this AI tool.'
      );
      showToast('Paste or generate email text first.');
      return;
    }

    const targetLanguage = action === 'translate' ? translateLanguage : language;
    const actionLabel =
      action === 'translate' ? `Translate to ${targetLanguage}` : ACTION_LABELS[action];

    setTransformingAction(action);
    setValidationError(null);
    setSaveSuccessMessage(null);

    try {
      const res = await fetch('/api/drafts/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          subject: activeSubject,
          body: activeBody,
          tone,
          language: targetLanguage,
          recipientRole: recipientRole.trim() || 'Recipient',
          purpose: purpose.trim(),
          useMock: useMockMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Email transformation failed.');
      }

      const mode: GenerationMode = data.generation_mode || 'External API';
      setComparison({
        actionLabel,
        originalSubject: activeSubject,
        originalBody: activeBody,
        improvedSubject: data.subject || activeSubject,
        improvedBody: data.body || activeBody,
        improvements: Array.isArray(data.improvements) ? data.improvements : [],
        mode,
      });

      recordRealActivity({
        subject: data.subject || activeSubject || purpose || 'Transformed Email',
        recipientRole: recipientRole.trim() || 'Recipient',
        tone: targetLanguage !== 'English' ? `${tone} · ${targetLanguage}` : tone,
        actionLabel,
        body: data.body || activeBody,
        purpose: purpose.trim() || activeSubject || 'Email refinement',
      });
      showToast(`${actionLabel} ready — review Before & After below.`);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to transform draft right now.'
      );
    } finally {
      setTransformingAction(null);
    }
  };

  const handleApplyImproved = () => {
    if (!comparison) return;
    if (comparison.improvedSubject) {
      setSubject(comparison.improvedSubject);
    }
    setBody(comparison.improvedBody);
    setGenerationMode(comparison.mode);
    if (comparison.actionLabel.startsWith('Translate to ')) {
      setLanguage(translateLanguage);
    }
    setComparison(null);
    showToast('Improved version applied to editor.');
  };

  const handleDismissComparison = () => {
    setComparison(null);
    showToast('Kept your original email.');
  };

  const handleDashboardQuickAction = (mode: 'generate' | TransformAction) => {
    setActivePage('compose');
    if (mode === 'generate') {
      handleCreateEmail();
      return;
    }
    if (body.trim()) {
      void handleTransform(mode);
    } else {
      showToast(`Paste an email in the editor or generate one first to run ${ACTION_LABELS[mode]}.`);
    }
  };

  const handleLoadSessionItem = (item: SessionActivityItem) => {
    setEditingDraftId(null);
    setRecipientRole(item.recipientRole);
    setPurpose(item.purpose);
    setSubject(item.subject);
    setBody(item.body);
    setComparison(null);
    setValidationError(null);
    setSaveSuccessMessage(null);
    setActivePage('compose');
    showToast('Loaded draft into editor.');
  };

  const handleSaveDraft = async () => {
    if (!user) {
      await handleSignIn();
      return;
    }
    if (!purpose || purpose.trim().length === 0) {
      setValidationError('Draft generation rejected: Purpose is required.');
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setValidationError('Subject and email body cannot be empty when saving.');
      return;
    }

    setIsSaving(true);
    setValidationError(null);
    setSaveSuccessMessage(null);

    try {
      const token = await user.getIdToken();
      if (editingDraftId) {
        const res = await fetch(`/api/drafts/${editingDraftId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            subject: subject.trim(),
            body: body.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to update draft.');
        setDrafts((prev) =>
          prev.map((d) => (d.id === editingDraftId ? data.draft : d))
        );
        setSaveSuccessMessage('Draft updated in your saved library.');
        showToast('Draft updated.');
      } else {
        const res = await fetch('/api/drafts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            recipientRole: recipientRole.trim() || 'Faculty',
            purpose: purpose.trim(),
            tone,
            keyPoints: keyPoints.trim() || null,
            subject: subject.trim(),
            body: body.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save draft.');
        setEditingDraftId(data.draft.id);
        setDrafts((prev) => [data.draft, ...prev]);
        setSaveSuccessMessage('Draft saved to your personal PostgreSQL library.');
        showToast('Draft saved.');
      }
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveExternalDraftToHistory = async (params: {
    subject: string;
    body: string;
    purpose: string;
    tone: string;
    recipientRole: string;
  }): Promise<boolean> => {
    if (!user) {
      await handleSignIn();
      return false;
    }
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/drafts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipientRole: params.recipientRole,
          purpose: params.purpose,
          tone: params.tone,
          keyPoints: null,
          subject: params.subject,
          body: params.body,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save reply to Draft History.');
      }
      setDrafts((prev) => [data.draft, ...prev]);
      showToast('Saved to Draft History.');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save to Draft History.');
      return false;
    }
  };

  const handleEditSavedDraft = (draft: DraftItem) => {
    setEditingDraftId(draft.id);
    setRecipientRole(draft.recipientRole);
    setPurpose(draft.purpose);
    setTone((draft.tone as EmailTone) || 'Formal');
    setKeyPoints(draft.keyPoints || '');
    setSubject(draft.subject);
    setBody(draft.body);
    setComparison(null);
    setValidationError(null);
    setSaveSuccessMessage(null);
    setActivePage('compose');
  };

  const handleDuplicateDraft = async (id: string) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/drafts/${id}/duplicate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Failed to duplicate draft.');
      return;
    }
    setDrafts((prev) => [data.draft, ...prev]);
    showToast('Draft duplicated.');
  };

  const handleDeleteDraft = async (id: string) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/drafts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Failed to delete draft.');
      return;
    }
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    if (editingDraftId === id) {
      setEditingDraftId(null);
    }
    showToast('Draft deleted.');
  };

  const handleUseExample = (ex: EmailExample) => {
    setEditingDraftId(null);
    setRecipientRole(ex.recipientRole);
    setTone(ex.tone);
    setLanguage('English');
    setPurpose(ex.purpose);
    setKeyPoints(ex.keyPoints);
    setSubject('');
    setBody('');
    setComparison(null);
    setValidationError(null);
    setSaveSuccessMessage(null);
    setActivePage('compose');
    showToast('Example loaded — click Generate Draft to create your personalized version.');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8FA] text-[#402038]">
      <TopNav
        activePage={activePage}
        onNavigate={setActivePage}
        onCreateEmail={handleCreateEmail}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        <SidebarNav
          activePage={activePage}
          onNavigate={setActivePage}
          draftsCount={drafts.length}
          user={user}
          onSignIn={handleSignIn}
          aiConfigured={aiConfigured}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-8 py-6 sm:py-8 bg-[radial-gradient(ellipse_at_top_right,_rgba(248,227,236,0.75),_transparent_50%),radial-gradient(ellipse_at_bottom_left,_rgba(163,61,112,0.07),_transparent_45%)] bg-[#FFF8FA]">
          {/* Always-visible Workspace Options strip on Mobile & Tablet where SidebarNav is collapsed */}
          <nav
            aria-label="Workspace Options"
            className="lg:hidden mb-6 flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'dashboard', label: 'Dashboard' },
                { id: 'compose', label: 'Compose & Translate' },
                { id: 'reply', label: 'AI Reply' },
                { id: 'subjects', label: 'Subject Lines' },
                { id: 'inbox', label: 'Smart Inbox' },
                { id: 'templates', label: 'Templates' },
                { id: 'drafts', label: 'Saved Drafts' },
                { id: 'tips', label: 'Writing Tips' },
              ] as { id: AppPage; label: string }[]
            ).map((opt) => {
              const active = activePage === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActivePage(opt.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#A33D70] text-white border-[#A33D70] shadow-xs'
                      : 'bg-white text-[#402038] border-[#E8C4D4] hover:bg-[#F8E3EC]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </nav>

          {activePage === 'home' && (
            <HomePage
              onGetStarted={() => setActivePage('dashboard')}
              onTryNow={handleCreateEmail}
              onNavigate={setActivePage}
              onQuickPreset={(presetRole, presetTone, presetPurpose) => {
                setEditingDraftId(null);
                setRecipientRole(presetRole);
                setTone(presetTone);
                setLanguage('English');
                setPurpose(presetPurpose);
                setKeyPoints('');
                setSubject('');
                setBody('');
                setComparison(null);
                setValidationError(null);
                setSaveSuccessMessage(null);
                setActivePage('compose');
              }}
              onSelectTemplate={handleOpenTemplateInCompose}
            />
          )}

          {activePage === 'dashboard' && (
            <DashboardPage
              user={user}
              drafts={drafts}
              draftsLoading={draftsLoading}
              generatedCount={generatedCount}
              sessionActivity={sessionActivity}
              onSignIn={handleSignIn}
              onNavigate={setActivePage}
              onQuickAction={handleDashboardQuickAction}
              onEditDraft={handleEditSavedDraft}
              onLoadSessionItem={handleLoadSessionItem}
              onNotify={showToast}
            />
          )}

          {activePage === 'compose' && (
            <ComposePage
              recipientRole={recipientRole}
              purpose={purpose}
              tone={tone}
              language={language}
              translateLanguage={translateLanguage}
              keyPoints={keyPoints}
              subject={subject}
              body={body}
              editingDraftId={editingDraftId}
              generationMode={generationMode}
              useMockMode={useMockMode}
              aiConfigured={aiConfigured}
              isGenerating={isGenerating}
              transformingAction={transformingAction}
              isSaving={isSaving}
              validationError={validationError}
              saveSuccessMessage={saveSuccessMessage}
              comparison={comparison}
              user={user}
              onChangeRecipientRole={(val) => {
                setRecipientRole(val);
                if (validationError) setValidationError(null);
              }}
              onChangePurpose={(val) => {
                setPurpose(val);
                if (validationError && val.trim().length > 0) {
                  setValidationError(null);
                }
              }}
              onChangeTone={setTone}
              onChangeLanguage={setLanguage}
              onChangeTranslateLanguage={setTranslateLanguage}
              onChangeKeyPoints={setKeyPoints}
              onChangeSubject={setSubject}
              onChangeBody={setBody}
              onToggleMockMode={setUseMockMode}
              onGenerate={handleGenerateDraft}
              onTransform={(action) => void handleTransform(action)}
              onOpenSubjectLines={() => setActivePage('subjects')}
              onApplyImproved={handleApplyImproved}
              onDismissComparison={handleDismissComparison}
              onSaveDraft={handleSaveDraft}
              onClearDraft={() => {
                setSubject('');
                setBody('');
                setEditingDraftId(null);
                setGenerationMode(null);
                setComparison(null);
                setSaveSuccessMessage(null);
              }}
              onNewDraft={handleStartNewDraft}
              onApplyPreset={(presetRole, presetTone, presetPurpose, presetPoints) => {
                setEditingDraftId(null);
                setRecipientRole(presetRole);
                setTone(presetTone);
                setLanguage('English');
                setPurpose(presetPurpose);
                setKeyPoints(presetPoints);
                setComparison(null);
                setValidationError(null);
                setSaveSuccessMessage(null);
                showToast('Scenario loaded — review key points or click Generate Draft.');
              }}
              onSignIn={handleSignIn}
              onNotify={showToast}
            />
          )}

          {activePage === 'reply' && (
            <ReplyGeneratorPage
              key={inboxReplySeed ? `seed-${inboxReplySeed.key}` : 'reply-default'}
              user={user}
              useMockMode={useMockMode}
              aiConfigured={aiConfigured}
              onToggleMockMode={setUseMockMode}
              onSignIn={handleSignIn}
              onSaveReplyToHistory={handleSaveExternalDraftToHistory}
              onOpenInCompose={(params) => {
                setEditingDraftId(null);
                setRecipientRole('Colleague');
                setPurpose(params.purpose);
                setTone((params.tone as EmailTone) || 'Professional');
                setSubject(params.subject);
                setBody(params.body);
                setComparison(null);
                setValidationError(null);
                setSaveSuccessMessage(null);
                setActivePage('compose');
                showToast('Reply opened in full Compose & Quality Analyzer.');
              }}
              onRecordActivity={recordRealActivity}
              initialReceivedSubject={inboxReplySeed?.subject}
              initialReceivedBody={inboxReplySeed?.body}
              onNotify={showToast}
            />
          )}

          {activePage === 'subjects' && (
            <SubjectLinesPage
              currentComposeBody={body}
              useMockMode={useMockMode}
              aiConfigured={aiConfigured}
              onToggleMockMode={setUseMockMode}
              onUseSubjectInCompose={(chosenSubject, emailBody) => {
                setSubject(chosenSubject);
                if (emailBody && !body.trim()) {
                  setBody(emailBody);
                }
                if (!purpose.trim()) {
                  setPurpose(chosenSubject);
                }
                setActivePage('compose');
                showToast('Selected subject line applied to Compose editor.');
              }}
              onRecordActivity={recordRealActivity}
              onNotify={showToast}
            />
          )}

          {activePage === 'inbox' && (
            <InboxOrganizerPage
              user={user}
              aiConfigured={aiConfigured}
              onSignIn={handleSignIn}
              onDraftReplyFromEmail={({ subject: incomingSubject, body: incomingBody }) => {
                setInboxReplySeed({
                  key: Date.now(),
                  subject: incomingSubject,
                  body: incomingBody,
                });
                setActivePage('reply');
                showToast('Loaded email into AI Reply Generator.');
              }}
              onNotify={showToast}
            />
          )}

          {activePage === 'templates' && (
            <TemplatesPage
              isGenerating={isGenerating}
              onGenerateFromTemplate={handleGenerateFromTemplate}
              onOpenInCompose={handleOpenTemplateInCompose}
            />
          )}

          {activePage === 'drafts' && (
            <SavedDraftsPage
              drafts={drafts}
              isLoading={draftsLoading}
              error={draftsError}
              user={user}
              onSignIn={handleSignIn}
              onEditDraft={handleEditSavedDraft}
              onDuplicateDraft={handleDuplicateDraft}
              onDeleteDraft={handleDeleteDraft}
              onCreateNew={handleCreateEmail}
              onNotify={showToast}
            />
          )}

          {activePage === 'tips' && (
            <WritingTipsPage onUseExample={handleUseExample} onNotify={showToast} />
          )}
        </main>
      </div>

      <footer className="border-t border-[#F0D7E2] bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6E4D63]">
          <span>
            Draftly — Smart Email Writing Assistant · GLA University · Super 300 Promptathon
          </span>
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => setActivePage('home')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setActivePage('dashboard')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActivePage('compose')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Compose
            </button>
            <button
              type="button"
              onClick={() => setActivePage('reply')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Reply AI
            </button>
            <button
              type="button"
              onClick={() => setActivePage('subjects')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Subject Lines
            </button>
            <button
              type="button"
              onClick={() => setActivePage('inbox')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Smart Inbox
            </button>
            <button
              type="button"
              onClick={() => setActivePage('templates')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Templates
            </button>
            <button
              type="button"
              onClick={() => setActivePage('drafts')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Saved Drafts
            </button>
            <button
              type="button"
              onClick={() => setActivePage('tips')}
              className="hover:text-[#402038] transition-colors cursor-pointer"
            >
              Writing Tips
            </button>
          </div>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#402038] text-white text-xs font-medium rounded-xl shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
