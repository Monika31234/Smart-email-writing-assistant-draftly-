import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Briefcase,
  CheckCircle2,
  CheckSquare,
  Clock,
  CreditCard,
  Inbox,
  KeyRound,
  Link2Off,
  Loader2,
  MailCheck,
  MailOpen,
  MessageSquareReply,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Tag,
  Trash2,
  Unplug,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  authorizeGmailPopup,
  clearCachedGmailAccessToken,
  getCachedGmailAccessToken,
} from '../lib/firebase';
import {
  GmailConnectionState,
  INBOX_CATEGORIES_LIST,
  InboxCategory,
  InboxScanState,
  ScannedEmailItem,
} from '../types/email';

interface InboxOrganizerPageProps {
  user: User | null;
  aiConfigured: boolean | null;
  onSignIn: () => void;
  onDraftReplyFromEmail: (params: {
    subject: string;
    body: string;
  }) => void;
  onNotify: (msg: string) => void;
}

type CategoryFilter = 'All' | 'Not Spam' | InboxCategory;
type SortMode = 'date_desc' | 'date_asc' | 'sender_asc' | 'confidence_desc';
type WorkspaceTab = 'organizer' | 'spam_cleaner';

const CATEGORY_META: Record<
  InboxCategory,
  { badgeClass: string; icon: React.ReactNode; shortLabel: string }
> = {
  Primary: {
    badgeClass: 'bg-[#F8E3EC] text-[#402038] border-[#E8C4D4]',
    icon: <Inbox className="w-3.5 h-3.5" />,
    shortLabel: 'Primary',
  },
  Important: {
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    icon: <Star className="w-3.5 h-3.5" />,
    shortLabel: 'Important',
  },
  'Work & Business': {
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    icon: <Briefcase className="w-3.5 h-3.5" />,
    shortLabel: 'Work & Business',
  },
  Personal: {
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    icon: <UserIcon className="w-3.5 h-3.5" />,
    shortLabel: 'Personal',
  },
  'Finance & Bills': {
    badgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
    icon: <CreditCard className="w-3.5 h-3.5" />,
    shortLabel: 'Finance & Bills',
  },
  Updates: {
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
    icon: <Clock className="w-3.5 h-3.5" />,
    shortLabel: 'Updates',
  },
  Promotions: {
    badgeClass: 'bg-purple-50 text-purple-900 border-purple-200',
    icon: <Tag className="w-3.5 h-3.5" />,
    shortLabel: 'Promotions',
  },
  Social: {
    badgeClass: 'bg-pink-50 text-pink-900 border-pink-200',
    icon: <Users className="w-3.5 h-3.5" />,
    shortLabel: 'Social',
  },
  Spam: {
    badgeClass: 'bg-orange-50 text-orange-900 border-orange-200',
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
    shortLabel: 'Spam',
  },
  'Suspicious / Phishing': {
    badgeClass: 'bg-red-50 text-red-900 border-red-300',
    icon: <ShieldAlert className="w-3.5 h-3.5" />,
    shortLabel: 'Suspicious / Phishing',
  },
};

export const InboxOrganizerPage: React.FC<InboxOrganizerPageProps> = ({
  user,
  aiConfigured,
  onSignIn,
  onDraftReplyFromEmail,
  onNotify,
}) => {
  const [connection, setConnection] = useState<GmailConnectionState>({
    connected: false,
    gmailEmail: null,
    grantedScope: 'none',
    aiConsent: false,
    hasActiveToken: false,
    connectedAt: null,
  });
  const [scan, setScan] = useState<InboxScanState>({
    status: 'idle',
    totalEstimated: 0,
    scannedCount: 0,
    remainingEstimate: 0,
    aiMode: 'gemini',
    hasMore: false,
    lastError: null,
    updatedAt: null,
  });
  const [emails, setEmails] = useState<ScannedEmailItem[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Privacy & Consent Controls
  const [readConsentChecked, setReadConsentChecked] = useState(false);
  const [aiConsentChecked, setAiConsentChecked] = useState(false);
  const [preferredAiMode, setPreferredAiMode] = useState<'gemini' | 'local'>(
    aiConfigured === false ? 'local' : 'gemini'
  );
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  // Scanning loop control
  const [isScanningLoop, setIsScanningLoop] = useState(false);
  const pauseRequestedRef = useRef(false);

  // Organizer & Spam Management UI state
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('organizer');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('date_desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewEmailId, setPreviewEmailId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Dialog states
  const [trashConfirmIds, setTrashConfirmIds] = useState<string[] | null>(null);
  const [isTrashing, setIsTrashing] = useState(false);
  const [modifyScopeModalOpen, setModifyScopeModalOpen] = useState(false);
  const [modifyScopePendingIds, setModifyScopePendingIds] = useState<string[]>([]);
  const [isGrantingModify, setIsGrantingModify] = useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);
  const [isMarkingNotSpam, setIsMarkingNotSpam] = useState(false);

  const authFetch = useCallback(
    async (path: string, options: RequestInit = {}) => {
      if (!user) throw new Error('Please sign in first.');
      const idToken = await user.getIdToken();
      const res = await fetch(path, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          ...(options.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || 'Request failed') as Error & { code?: string };
        err.code = data.code;
        throw err;
      }
      return data;
    },
    [user]
  );

  const applySnapshot = useCallback(
    (data: {
      connection?: GmailConnectionState;
      scan?: InboxScanState;
      emails?: ScannedEmailItem[];
    }) => {
      if (data.connection) setConnection(data.connection);
      if (data.scan) {
        setScan(data.scan);
        setPreferredAiMode(data.scan.aiMode);
      }
      if (Array.isArray(data.emails)) {
        setEmails(data.emails);
      }
    },
    []
  );

  const loadInboxStatus = useCallback(async () => {
    if (!user) return;
    setLoadingStatus(true);
    try {
      const data = await authFetch('/api/inbox/status');
      applySnapshot(data);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load inbox status.');
    } finally {
      setLoadingStatus(false);
    }
  }, [user, authFetch, applySnapshot]);

  useEffect(() => {
    if (user) {
      void loadInboxStatus();
    } else {
      setConnection({
        connected: false,
        gmailEmail: null,
        grantedScope: 'none',
        aiConsent: false,
        hasActiveToken: false,
        connectedAt: null,
      });
      setEmails([]);
    }
  }, [user, loadInboxStatus]);

  const handleConnectGmail = async (includeModify = false) => {
    if (!readConsentChecked || !aiConsentChecked) {
      setErrorBanner('Please review and accept both privacy consent checkboxes before connecting Gmail.');
      return;
    }
    setIsConnecting(true);
    setErrorBanner(null);

    try {
      const oauthResult = await authorizeGmailPopup({
        includeModifyScope: includeModify,
        loginHint: user?.email || undefined,
      });

      const idToken = await oauthResult.user.getIdToken();
      const res = await fetch('/api/inbox/connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          accessToken: oauthResult.accessToken,
          aiConsent: true,
          aiMode: preferredAiMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to connect Gmail account.');
      }

      applySnapshot(data);
      onNotify(`Connected Gmail (${data.connection?.gmailEmail || 'Read-Only'}) securely.`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Gmail connection was cancelled or failed.'
      );
    } finally {
      setIsConnecting(false);
    }
  };

  const handleReconnectActiveSession = async () => {
    setIsConnecting(true);
    setErrorBanner(null);
    try {
      const existingToken = getCachedGmailAccessToken();
      let accessToken = existingToken;
      if (!accessToken) {
        const oauthResult = await authorizeGmailPopup({
          includeModifyScope: connection.grantedScope === 'readonly,modify',
          loginHint: connection.gmailEmail || user?.email || undefined,
        });
        accessToken = oauthResult.accessToken;
      }

      const data = await authFetch('/api/inbox/connect', {
        method: 'POST',
        body: JSON.stringify({
          accessToken,
          aiConsent: true,
          aiMode: preferredAiMode,
        }),
      });
      applySnapshot(data);
      onNotify('Gmail session re-authorized. You can scan or resume anytime.');
    } catch (err) {
      clearCachedGmailAccessToken();
      setErrorBanner(err instanceof Error ? err.message : 'Unable to reconnect Gmail session.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectGmail = async (clearData: boolean) => {
    setIsDisconnecting(true);
    pauseRequestedRef.current = true;
    setIsScanningLoop(false);
    try {
      const data = await authFetch('/api/inbox/disconnect', {
        method: 'POST',
        body: JSON.stringify({ clearData }),
      });
      clearCachedGmailAccessToken();
      applySnapshot(data);
      setSelectedIds(new Set());
      setPreviewEmailId(null);
      setDisconnectModalOpen(false);
      onNotify(
        clearData
          ? 'Gmail disconnected, token revoked, and scanned inbox data cleared.'
          : 'Gmail disconnected and OAuth access revoked.'
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Disconnect failed.');
    } finally {
      setIsDisconnecting(false);
    }
  };

  const runBatchLoop = useCallback(async () => {
    setIsScanningLoop(true);
    pauseRequestedRef.current = false;
    setErrorBanner(null);

    try {
      while (!pauseRequestedRef.current) {
        const data = await authFetch('/api/inbox/scan/batch', { method: 'POST' });
        applySnapshot(data);
        if (data.scan?.status !== 'scanning' || !data.scan?.hasMore) {
          if (data.scan?.status === 'completed') {
            onNotify(`Scan complete — ${data.scan.scannedCount} unread email(s) analyzed.`);
          }
          break;
        }
        // Gentle pause between batches to respect Gmail API quotas
        await new Promise((r) => setTimeout(r, 450));
      }
    } catch (err) {
      const typed = err as Error & { code?: string };
      setErrorBanner(typed.message || 'Scanning paused due to an error.');
      if (typed.code === 'GMAIL_REAUTH_REQUIRED') {
        clearCachedGmailAccessToken();
        setConnection((prev) => ({ ...prev, hasActiveToken: false }));
      }
    } finally {
      setIsScanningLoop(false);
    }
  }, [authFetch, applySnapshot, onNotify]);

  const handleStartScan = async (reset: boolean) => {
    setErrorBanner(null);
    try {
      const data = await authFetch('/api/inbox/scan/start', {
        method: 'POST',
        body: JSON.stringify({ reset, aiMode: preferredAiMode }),
      });
      applySnapshot(data);
      await runBatchLoop();
    } catch (err) {
      const typed = err as Error & { code?: string };
      setErrorBanner(typed.message || 'Could not start unread email scan.');
      if (typed.code === 'GMAIL_REAUTH_REQUIRED') {
        setConnection((prev) => ({ ...prev, hasActiveToken: false }));
      }
    }
  };

  const handlePauseScan = async () => {
    pauseRequestedRef.current = true;
    setIsScanningLoop(false);
    try {
      const data = await authFetch('/api/inbox/scan/pause', { method: 'POST' });
      applySnapshot(data);
      onNotify('Scanning paused. Progress saved — resume anytime.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to pause scan.');
    }
  };

  const handleResumeScan = async () => {
    setErrorBanner(null);
    try {
      const data = await authFetch('/api/inbox/scan/resume', { method: 'POST' });
      applySnapshot(data);
      await runBatchLoop();
    } catch (err) {
      const typed = err as Error & { code?: string };
      setErrorBanner(typed.message || 'Unable to resume scan.');
      if (typed.code === 'GMAIL_REAUTH_REQUIRED') {
        setConnection((prev) => ({ ...prev, hasActiveToken: false }));
      }
    }
  };

  const handleChangeCategory = async (emailId: string, nextCategory: InboxCategory) => {
    try {
      const wasSpam = emails.find((e) => e.id === emailId)?.category === 'Spam' ||
        emails.find((e) => e.id === emailId)?.category === 'Suspicious / Phishing';
      const data = await authFetch(`/api/inbox/emails/${emailId}/category`, {
        method: 'PATCH',
        body: JSON.stringify({
          category: nextCategory,
          markNotSpam: wasSpam && nextCategory !== 'Spam' && nextCategory !== 'Suspicious / Phishing',
        }),
      });
      setEmails((prev) => prev.map((e) => (e.id === emailId ? data.email : e)));
      onNotify(`Category updated to "${nextCategory}".`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update category.');
    }
  };

  const handleMarkNotSpam = async (ids: string[], targetCategory: InboxCategory = 'Primary') => {
    if (ids.length === 0) return;
    setIsMarkingNotSpam(true);
    try {
      const data = await authFetch('/api/inbox/emails/not-spam', {
        method: 'POST',
        body: JSON.stringify({ ids, newCategory: targetCategory }),
      });
      const updatedMap = new Map<string, ScannedEmailItem>(
        (data.emails as ScannedEmailItem[]).map((item) => [item.id, item])
      );
      setEmails((prev) => prev.map((e) => updatedMap.get(e.id) || e));
      setSelectedIds(new Set());
      onNotify(`Marked ${data.updatedCount} email(s) as Not Spam (${targetCategory}).`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to mark emails as Not Spam.');
    } finally {
      setIsMarkingNotSpam(false);
    }
  };

  const handleRequestTrash = (ids: string[]) => {
    if (ids.length === 0) return;
    if (connection.grantedScope !== 'readonly,modify') {
      setModifyScopePendingIds(ids);
      setModifyScopeModalOpen(true);
      return;
    }
    setTrashConfirmIds(ids);
  };

  const handleAuthorizeModifyScope = async () => {
    setIsGrantingModify(true);
    setErrorBanner(null);
    try {
      const oauthResult = await authorizeGmailPopup({
        includeModifyScope: true,
        loginHint: connection.gmailEmail || user?.email || undefined,
      });

      const data = await authFetch('/api/inbox/connect', {
        method: 'POST',
        body: JSON.stringify({
          accessToken: oauthResult.accessToken,
          aiConsent: true,
          aiMode: preferredAiMode,
        }),
      });
      applySnapshot(data);

      if (data.connection?.grantedScope === 'readonly,modify') {
        setModifyScopeModalOpen(false);
        onNotify('Trash permission granted. Confirm the emails to move to Gmail Trash.');
        if (modifyScopePendingIds.length > 0) {
          setTrashConfirmIds(modifyScopePendingIds);
          setModifyScopePendingIds([]);
        }
      } else {
        setErrorBanner(
          'Google returned a read-only token. To allow moving confirmed spam to Gmail Trash, add the https://www.googleapis.com/auth/gmail.modify scope in your Google Cloud / AI Studio OAuth configuration.'
        );
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Could not grant additional Gmail modify permission.'
      );
    } finally {
      setIsGrantingModify(false);
    }
  };

  const handleConfirmMoveToTrash = async () => {
    if (!trashConfirmIds || trashConfirmIds.length === 0) return;
    setIsTrashing(true);
    setErrorBanner(null);
    try {
      const data = await authFetch('/api/inbox/emails/trash', {
        method: 'POST',
        body: JSON.stringify({ ids: trashConfirmIds, confirmed: true }),
      });
      const trashedSet = new Set<string>(data.trashedIds || []);
      setEmails((prev) => prev.filter((e) => !trashedSet.has(e.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        trashedSet.forEach((id) => next.delete(id));
        return next;
      });
      if (previewEmailId && trashedSet.has(previewEmailId)) {
        setPreviewEmailId(null);
      }
      setTrashConfirmIds(null);
      onNotify(`Moved ${data.trashedCount} confirmed spam email(s) to Gmail Trash.`);
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === 'MODIFY_SCOPE_REQUIRED') {
        setModifyScopePendingIds(trashConfirmIds);
        setTrashConfirmIds(null);
        setModifyScopeModalOpen(true);
      } else {
        setErrorBanner(typed.message || 'Unable to move emails to Gmail Trash.');
        setTrashConfirmIds(null);
      }
    } finally {
      setIsTrashing(false);
    }
  };

  // Real category counts derived strictly from scanned PostgreSQL emails
  const stats = useMemo(() => {
    const counts: Record<InboxCategory, number> = {
      Primary: 0,
      'Work & Business': 0,
      Personal: 0,
      Promotions: 0,
      Social: 0,
      Updates: 0,
      'Finance & Bills': 0,
      Important: 0,
      Spam: 0,
      'Suspicious / Phishing': 0,
    };
    let notSpamCount = 0;
    for (const email of emails) {
      counts[email.category] = (counts[email.category] || 0) + 1;
      if (email.markedNotSpam) notSpamCount++;
    }
    return { counts, notSpamCount, total: emails.length };
  }, [emails]);

  const visibleEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = emails.filter((e) => {
      if (workspaceTab === 'spam_cleaner') {
        if (categoryFilter === 'Spam' || categoryFilter === 'Suspicious / Phishing') {
          if (e.category !== categoryFilter) return false;
        } else if (categoryFilter === 'Not Spam') {
          if (!e.markedNotSpam) return false;
        } else {
          if (e.category !== 'Spam' && e.category !== 'Suspicious / Phishing') return false;
        }
      } else {
        if (categoryFilter === 'Not Spam') {
          if (!e.markedNotSpam) return false;
        } else if (categoryFilter !== 'All' && e.category !== categoryFilter) {
          return false;
        }
      }

      if (!q) return true;
      return (
        e.senderName.toLowerCase().includes(q) ||
        e.senderEmail.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        e.explanation.toLowerCase().includes(q) ||
        e.snippet.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'date_asc') {
        return new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime();
      }
      if (sortMode === 'sender_asc') {
        return a.senderName.localeCompare(b.senderName);
      }
      if (sortMode === 'confidence_desc') {
        return b.confidence - a.confidence;
      }
      return new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime();
    });
  }, [emails, workspaceTab, categoryFilter, searchQuery, sortMode]);

  const previewEmail = useMemo(
    () => emails.find((e) => e.id === previewEmailId) || visibleEmails[0] || null,
    [emails, previewEmailId, visibleEmails]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const visibleSet = visibleEmails.map((e) => e.id);
    const allSelected = visibleSet.length > 0 && visibleSet.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        visibleSet.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        visibleSet.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  const progressPct =
    scan.totalEstimated > 0
      ? Math.min(100, Math.round((scan.scannedCount / scan.totalEstimated) * 100))
      : scan.status === 'completed' && scan.scannedCount > 0
        ? 100
        : 0;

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

  const selectedTrashSamples = useMemo(() => {
    if (!trashConfirmIds) return [];
    const idSet = new Set(trashConfirmIds);
    return emails.filter((e) => idSet.has(e.id));
  }, [trashConfirmIds, emails]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Header & Connection Status Bar */}
      <section className="rounded-3xl border border-[#F0D7E2] bg-white shadow-xs p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-bold tracking-wider uppercase text-[#A33D70]">
            AI Smart Inbox Organizer &amp; Spam Cleaner
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#402038] [text-wrap:balance]">
            Organize Unread Gmail &amp; Clean Spam Safely
          </h1>
          <p className="text-sm text-[#6E4D63] max-w-2xl">
            Scans unread Gmail batches in read-only mode without marking emails as read, categorizes messages with AI confidence explanations, and isolates phishing or spam safely.
          </p>
        </div>

        {user && connection.connected && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-[#FFF8FA] border border-[#E8C4D4] text-xs space-y-0.5">
              <p className="font-bold text-[#402038] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{connection.gmailEmail}</span>
              </p>
              <p className="text-[11px] text-[#6E4D63]">
                Access:{' '}
                <strong className="text-[#A33D70]">
                  {connection.grantedScope === 'readonly,modify'
                    ? 'Read + Move to Trash'
                    : 'Read-Only (Safe Scan)'}
                </strong>
              </p>
            </div>

            {!connection.hasActiveToken && (
              <button
                type="button"
                disabled={isConnecting}
                onClick={() => void handleReconnectActiveSession()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl cursor-pointer"
              >
                {isConnecting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span>Reconnect Session</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDisconnectModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl cursor-pointer"
            >
              <Unplug className="w-3.5 h-3.5 text-[#A33D70]" />
              <span>Disconnect</span>
            </button>
          </div>
        )}
      </section>

      {errorBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <p className="font-medium">{errorBanner}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="text-red-700 hover:text-red-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Gate 1: Draftly Account Sign-In */}
      {!user ? (
        <section className="bg-white rounded-3xl border border-[#F0D7E2] shadow-sm p-8 sm:p-10 text-center space-y-4">
          <span className="w-12 h-12 rounded-2xl bg-[#F8E3EC] text-[#A33D70] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </span>
          <h2 className="text-xl font-extrabold text-[#402038]">
            Sign in to Connect Your Gmail Safely
          </h2>
          <p className="text-sm text-[#6E4D63] max-w-lg mx-auto">
            Your categorized inbox metadata and scan progress are stored privately in PostgreSQL per account. Sign in first to review privacy disclosures and connect Gmail.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-3 px-5 py-2.5 text-sm font-semibold text-[#402038] bg-white border border-[#E8C4D4] hover:bg-[#FFF8FA] rounded-xl shadow-xs cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>Sign in with Google</span>
          </button>
        </section>
      ) : loadingStatus ? (
        <div className="bg-white rounded-3xl border border-[#F0D7E2] p-10 text-center space-y-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#A33D70] mx-auto" />
          <p className="text-sm text-[#6E4D63]">Loading Smart Inbox status...</p>
        </div>
      ) : !connection.connected ? (
        /* Gate 2: Explicit Privacy Disclosure & Gmail Consent Flow */
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#F0D7E2] shadow-sm p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#A33D70]">
                Step 1 · Privacy &amp; Consent
              </p>
              <h2 className="text-xl font-extrabold text-[#402038]">
                Connect Gmail with Read-Only Protection
              </h2>
              <p className="text-sm text-[#6E4D63]">
                Before connecting, review exactly how Draftly accesses and analyzes your unread emails.
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFF8FA] border border-[#F0D7E2] p-4 space-y-3 text-xs text-[#402038] leading-relaxed">
              <p className="font-bold text-[#A33D70]">What data is processed &amp; how it stays safe:</p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#A33D70] shrink-0 mt-0.5" />
                  <span>
                    <strong>Read-only initially:</strong> Connects with <code>gmail.readonly</code> only. Unread emails are never marked as read, modified, or sent.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#A33D70] shrink-0 mt-0.5" />
                  <span>
                    <strong>Fields inspected:</strong> Sender name/address, Reply-To header, Subject, Received date, Gmail labels, and sanitized plain-text preview (up to 2,200 chars).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#A33D70] shrink-0 mt-0.5" />
                  <span>
                    <strong>Zero link or attachment execution:</strong> Suspicious links are extracted strictly as non-clickable text strings for phishing checks.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#A33D70] shrink-0 mt-0.5" />
                  <span>
                    <strong>Backend-encrypted session token:</strong> OAuth tokens are encrypted in server memory and never stored in browser localStorage or exposed back to client code.
                  </span>
                </li>
              </ul>
            </div>

            {/* AI Processing Preference */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#402038]">Choose Classification Engine:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPreferredAiMode('gemini')}
                  disabled={aiConfigured === false}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    preferredAiMode === 'gemini'
                      ? 'border-[#A33D70] bg-[#F8E3EC]/60'
                      : 'border-[#E8C4D4] bg-white hover:bg-[#FFF8FA]'
                  } disabled:opacity-50`}
                >
                  <p className="text-xs font-bold text-[#402038]">Gemini AI Categorizer</p>
                  <p className="text-[11px] text-[#6E4D63] mt-1">
                    Deep context analysis distinguishing legitimate promotions from spam &amp; phishing.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setPreferredAiMode('local')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    preferredAiMode === 'local'
                      ? 'border-[#A33D70] bg-[#F8E3EC]/60'
                      : 'border-[#E8C4D4] bg-white hover:bg-[#FFF8FA]'
                  }`}
                >
                  <p className="text-xs font-bold text-[#402038]">Local Heuristic Analyzer</p>
                  <p className="text-[11px] text-[#6E4D63] mt-1">
                    Categorizes on server using rules &amp; phishing patterns without external AI transmission.
                  </p>
                </button>
              </div>
            </div>

            {/* Explicit Consent Checkboxes */}
            <div className="space-y-3 pt-1">
              <label className="flex items-start gap-3 text-xs text-[#402038] cursor-pointer">
                <input
                  type="checkbox"
                  checked={readConsentChecked}
                  onChange={(e) => setReadConsentChecked(e.target.checked)}
                  className="mt-0.5 rounded border-[#D8B4C6] text-[#A33D70] focus:ring-[#A33D70]"
                />
                <span>
                  I consent to Draftly accessing my unread Gmail messages in <strong>read-only mode</strong> without marking them as read.
                </span>
              </label>

              <label className="flex items-start gap-3 text-xs text-[#402038] cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiConsentChecked}
                  onChange={(e) => setAiConsentChecked(e.target.checked)}
                  className="mt-0.5 rounded border-[#D8B4C6] text-[#A33D70] focus:ring-[#A33D70]"
                />
                <span>
                  {preferredAiMode === 'gemini'
                    ? 'I understand and consent to sending email metadata and sanitized plain-text previews to Draftly’s Gemini AI service for categorization and phishing detection.'
                    : 'I understand and consent to server-side local heuristic analysis of my unread email metadata and previews.'}
                </span>
              </label>
            </div>

            <div className="pt-2 border-t border-[#F8E3EC] flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[#8C647E]">
                Disconnect &amp; revoke access anytime with one click.
              </p>

              <button
                type="button"
                disabled={isConnecting || !readConsentChecked || !aiConsentChecked}
                onClick={() => void handleConnectGmail(false)}
                className="inline-flex items-center gap-3 px-5 py-2.5 text-sm font-semibold text-[#402038] bg-white border border-[#E8C4D4] hover:border-[#A33D70] hover:bg-[#FFF8FA] disabled:opacity-45 disabled:cursor-not-allowed rounded-xl shadow-xs transition-all cursor-pointer"
              >
                {isConnecting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#A33D70]" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                )}
                <span>{isConnecting ? 'Connecting Gmail...' : 'Sign in with Google (Read-Only)'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-gradient-to-br from-[#402038] to-[#6E2858] text-white rounded-3xl p-6 sm:p-7 space-y-4 shadow-md">
            <h3 className="text-lg font-extrabold text-white">10 Smart Categories</h3>
            <p className="text-xs text-[#F8E3EC]/90 leading-relaxed">
              Every unread email is analyzed for sender authenticity, link safety, intent, and promotional signals—separating routine newsletters from genuine spam and phishing attempts.
            </p>
            <div className="flex flex-wrap gap-2">
              {INBOX_CATEGORIES_LIST.map((cat) => (
                <span
                  key={cat}
                  className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-white/15 text-[#F8E3EC] border border-white/15"
                >
                  {cat}
                </span>
              ))}
            </div>
            {emails.length > 0 && (
              <p className="text-xs text-[#F8E3EC] pt-2 border-t border-white/15">
                You have {emails.length} previously scanned email(s) saved. Reconnect Gmail to continue scanning or manage Trash.
              </p>
            )}
          </div>
        </section>
      ) : (
        /* Connected Workspace */
        <>
          {/* Scanner Progress & Controls Card */}
          <section className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-extrabold text-[#402038]">
                    Unread Email Scanner
                  </h2>
                  <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-lg bg-[#F8E3EC] text-[#A33D70]">
                    {isScanningLoop
                      ? 'Scanning batches...'
                      : scan.status === 'paused'
                        ? 'Paused'
                        : scan.status === 'completed'
                          ? 'Completed'
                          : 'Ready'}
                  </span>
                  <span className="text-xs text-[#6E4D63]">
                    · Engine: <strong>{preferredAiMode === 'gemini' ? 'Gemini AI' : 'Local Rules'}</strong>
                  </span>
                </div>
                <p className="text-xs text-[#6E4D63]">
                  Paginated batch processing handles thousands of unread messages while leaving them <strong>UNREAD</strong> in Gmail.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Scanner AI engine"
                  disabled={isScanningLoop}
                  value={preferredAiMode}
                  onChange={(e) => setPreferredAiMode(e.target.value as 'gemini' | 'local')}
                  className="px-3 py-2 text-xs font-semibold bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038]"
                >
                  <option value="gemini" disabled={aiConfigured === false}>
                    Gemini AI Analysis
                  </option>
                  <option value="local">Local Heuristic Mode</option>
                </select>

                {isScanningLoop ? (
                  <button
                    type="button"
                    onClick={() => void handlePauseScan()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#402038] hover:bg-[#2E1528] rounded-xl cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Scan</span>
                  </button>
                ) : scan.status === 'paused' || scan.hasMore ? (
                  <>
                    <button
                      type="button"
                      disabled={!connection.hasActiveToken}
                      onClick={() => void handleResumeScan()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-50 rounded-xl cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume Scan</span>
                    </button>
                    <button
                      type="button"
                      disabled={!connection.hasActiveToken}
                      onClick={() => void handleStartScan(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] disabled:opacity-50 rounded-xl cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#A33D70]" />
                      <span>Fresh Rescan</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!connection.hasActiveToken}
                    onClick={() => void handleStartScan(scan.status === 'completed')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-50 rounded-xl shadow-xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{emails.length > 0 ? 'Rescan Unread Inbox' : 'Scan Unread Emails'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live Progress Bar & Metrics */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-[#402038]">
                <span>
                  Scanned: <strong>{scan.scannedCount}</strong>
                  {scan.totalEstimated > 0 ? ` / ~${scan.totalEstimated} unread` : ''}
                </span>
                <span>
                  Remaining est.: <strong>{scan.remainingEstimate}</strong> · {progressPct}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#F8E3EC] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#A33D70] to-[#402038] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </section>

          {/* Smart Dashboard Real Statistics */}
          <section aria-label="Smart Inbox Statistics" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              {
                label: 'Unread Scanned',
                value: stats.total,
                filter: 'All' as CategoryFilter,
                tab: 'organizer' as WorkspaceTab,
                accent: 'text-[#402038]',
              },
              {
                label: 'Important',
                value: stats.counts.Important,
                filter: 'Important' as CategoryFilter,
                tab: 'organizer' as WorkspaceTab,
                accent: 'text-amber-800',
              },
              {
                label: 'Work & Business',
                value: stats.counts['Work & Business'],
                filter: 'Work & Business' as CategoryFilter,
                tab: 'organizer' as WorkspaceTab,
                accent: 'text-indigo-800',
              },
              {
                label: 'Personal',
                value: stats.counts.Personal,
                filter: 'Personal' as CategoryFilter,
                tab: 'organizer' as WorkspaceTab,
                accent: 'text-emerald-800',
              },
              {
                label: 'Promotions',
                value: stats.counts.Promotions,
                filter: 'Promotions' as CategoryFilter,
                tab: 'organizer' as WorkspaceTab,
                accent: 'text-purple-800',
              },
              {
                label: 'Spam Detected',
                value: stats.counts.Spam,
                filter: 'Spam' as CategoryFilter,
                tab: 'spam_cleaner' as WorkspaceTab,
                accent: 'text-orange-800',
              },
              {
                label: 'Suspicious / Phish',
                value: stats.counts['Suspicious / Phishing'],
                filter: 'Suspicious / Phishing' as CategoryFilter,
                tab: 'spam_cleaner' as WorkspaceTab,
                accent: 'text-red-700',
              },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => {
                  setWorkspaceTab(card.tab);
                  setCategoryFilter(card.filter);
                  setSelectedIds(new Set());
                }}
                className="bg-white rounded-2xl border border-[#F0D7E2] hover:border-[#A33D70] p-4 text-left shadow-xs transition-all cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-[#6E4D63] truncate">{card.label}</p>
                <p className={`text-2xl font-extrabold font-mono tabular-nums mt-1 ${card.accent}`}>
                  {card.value}
                </p>
              </button>
            ))}
          </section>

          {/* Workspace Mode Switcher: Inbox Organizer vs Spam Cleaner */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F8E3EC]/70 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setWorkspaceTab('organizer');
                  setCategoryFilter('All');
                  setSelectedIds(new Set());
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  workspaceTab === 'organizer'
                    ? 'bg-white text-[#A33D70] shadow-xs'
                    : 'text-[#6E4D63] hover:text-[#402038]'
                }`}
              >
                <MailOpen className="w-3.5 h-3.5" />
                <span>Smart Inbox Organizer ({stats.total})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceTab('spam_cleaner');
                  setCategoryFilter('All');
                  setSelectedIds(new Set());
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  workspaceTab === 'spam_cleaner'
                    ? 'bg-white text-[#A33D70] shadow-xs'
                    : 'text-[#6E4D63] hover:text-[#402038]'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>
                  Spam &amp; Phishing Cleaner ({stats.counts.Spam + stats.counts['Suspicious / Phishing']})
                </span>
              </button>
            </div>

            {workspaceTab === 'spam_cleaner' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const highConfidenceSpam = visibleEmails
                      .filter((e) => e.category === 'Spam' && e.confidence >= 80)
                      .map((e) => e.id);
                    setSelectedIds(new Set(highConfidenceSpam));
                    onNotify(`Selected ${highConfidenceSpam.length} high-confidence spam email(s).`);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl cursor-pointer"
                >
                  Select Confirmed Spam ({visibleEmails.filter((e) => e.category === 'Spam').length})
                </button>
              </div>
            )}
          </div>

          {/* 3-Pane Email Organization Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Category Navigation Sidebar */}
            <aside className="lg:col-span-3 bg-white rounded-2xl border border-[#F0D7E2] p-3.5 space-y-1.5 shadow-xs">
              <p className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#A33D70]">
                {workspaceTab === 'spam_cleaner' ? 'Threat Views' : 'Categories'}
              </p>

              {(workspaceTab === 'spam_cleaner'
                ? ([
                    { id: 'All', label: 'All Spam & Suspicious', count: stats.counts.Spam + stats.counts['Suspicious / Phishing'] },
                    { id: 'Spam', label: 'Detected Spam', count: stats.counts.Spam },
                    { id: 'Suspicious / Phishing', label: 'Suspicious / Phishing', count: stats.counts['Suspicious / Phishing'] },
                    { id: 'Not Spam', label: 'Marked Not Spam', count: stats.notSpamCount },
                  ] as { id: CategoryFilter; label: string; count: number }[])
                : ([
                    { id: 'All', label: 'All Scanned Unread', count: stats.total },
                    ...INBOX_CATEGORIES_LIST.map((c) => ({
                      id: c as CategoryFilter,
                      label: c,
                      count: stats.counts[c],
                    })),
                  ] as { id: CategoryFilter; label: string; count: number }[])
              ).map((item) => {
                const active = categoryFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(item.id);
                      setSelectedIds(new Set());
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F8E3EC] text-[#402038] border border-[#E8C4D4]'
                        : 'text-[#6E4D63] hover:bg-[#FFF8FA] hover:text-[#402038]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-white border border-[#E8C4D4] text-[#402038]">
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </aside>

            {/* Center: Search, Sort, Bulk Bar, Email Rows */}
            <section className="lg:col-span-5 bg-white rounded-2xl border border-[#F0D7E2] shadow-xs overflow-hidden flex flex-col">
              <div className="p-3.5 border-b border-[#F8E3EC] space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#8C647E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search sender, subject, or AI reason..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038] focus:bg-white focus:outline-none focus:border-[#A33D70]"
                    />
                  </div>
                  <div className="relative shrink-0">
                    <select
                      aria-label="Sort emails"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                      className="pl-2.5 pr-6 py-2 text-xs font-semibold bg-[#FFF8FA] border border-[#E8C4D4] rounded-xl text-[#402038]"
                    >
                      <option value="date_desc">Newest first</option>
                      <option value="date_asc">Oldest first</option>
                      <option value="sender_asc">Sender A–Z</option>
                      <option value="confidence_desc">Confidence high–low</option>
                    </select>
                  </div>
                </div>

                {/* Bulk Selection Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#402038] hover:text-[#A33D70] cursor-pointer"
                  >
                    {visibleEmails.length > 0 && visibleEmails.every((e) => selectedIds.has(e.id)) ? (
                      <CheckSquare className="w-4 h-4 text-[#A33D70]" />
                    ) : (
                      <Square className="w-4 h-4 text-[#8C647E]" />
                    )}
                    <span>
                      {selectedIds.size > 0
                        ? `${selectedIds.size} selected`
                        : `Select all (${visibleEmails.length})`}
                    </span>
                  </button>

                  {selectedIds.size > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isMarkingNotSpam}
                        onClick={() => void handleMarkNotSpam(Array.from(selectedIds), 'Primary')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-lg cursor-pointer"
                      >
                        <MailCheck className="w-3.5 h-3.5 text-[#A33D70]" />
                        <span>Not Spam</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestTrash(Array.from(selectedIds))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Move to Trash ({selectedIds.size})</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {visibleEmails.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <ArrowUpDown className="w-6 h-6 text-[#A33D70]/60 mx-auto" />
                  <p className="text-sm font-bold text-[#402038]">
                    {emails.length === 0
                      ? 'No unread emails scanned yet'
                      : 'No emails match this category or search'}
                  </p>
                  <p className="text-xs text-[#6E4D63]">
                    {emails.length === 0
                      ? 'Click "Scan Unread Emails" above to fetch and categorize unread messages.'
                      : 'Switch category filters or clear your search query.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#F8E3EC] max-h-[680px] overflow-y-auto">
                  {visibleEmails.map((email) => {
                    const isSelected = selectedIds.has(email.id);
                    const isActive = previewEmail?.id === email.id;
                    const meta = CATEGORY_META[email.category] || CATEGORY_META.Primary;
                    return (
                      <div
                        key={email.id}
                        className={`p-3.5 flex items-start gap-3 transition-colors ${
                          isActive ? 'bg-[#F8E3EC]/45' : 'hover:bg-[#FFF8FA]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(email.id)}
                          aria-label={`Select email ${email.subject}`}
                          className="mt-1 rounded border-[#D8B4C6] text-[#A33D70] focus:ring-[#A33D70] cursor-pointer"
                        />

                        <button
                          type="button"
                          onClick={() => setPreviewEmailId(email.id)}
                          className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#402038] truncate">
                              {email.senderName}
                            </span>
                            <span className="text-[11px] text-[#8C647E] shrink-0 tabular-nums">
                              {formatDate(email.receivedAt)}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-[#402038] truncate">
                            {email.subject}
                          </p>
                          <p className="text-[11px] text-[#6E4D63] line-clamp-1">
                            {email.explanation}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md border ${meta.badgeClass}`}
                            >
                              {meta.icon}
                              <span>{email.category}</span>
                            </span>
                            <span className="text-[10px] font-mono font-semibold text-[#8C647E]">
                              {email.confidence}% conf.
                            </span>
                            {email.manualCategory && (
                              <span className="text-[10px] font-semibold text-[#A33D70]">
                                · Manual
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right: Safe Email Preview & Manual Classification Panel */}
            <section className="lg:col-span-4 bg-white rounded-2xl border border-[#F0D7E2] shadow-xs p-5 space-y-4">
              {!previewEmail ? (
                <div className="py-16 text-center space-y-2">
                  <MailOpen className="w-7 h-7 text-[#A33D70]/60 mx-auto" />
                  <p className="text-sm font-bold text-[#402038]">Select an email to inspect</p>
                  <p className="text-xs text-[#6E4D63]">
                    Preview sender details, AI reasoning, security signals, or change category.
                  </p>
                </div>
              ) : (
                <>
                  {previewEmail.category === 'Suspicious / Phishing' && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-900">
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Phishing / Suspicious Warning</p>
                        <p className="mt-0.5">
                          Links are disabled and shown strictly as plain text. Do not share credentials or open unverified URLs.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1 border-b border-[#F8E3EC] pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[#402038] leading-snug">
                        {previewEmail.subject}
                      </h3>
                      <span className="text-[11px] font-mono font-bold text-[#A33D70] shrink-0">
                        {previewEmail.confidence}%
                      </span>
                    </div>
                    <p className="text-xs text-[#402038] font-semibold">
                      From: {previewEmail.senderName}{' '}
                      <span className="font-normal text-[#6E4D63]">&lt;{previewEmail.senderEmail}&gt;</span>
                    </p>
                    <p className="text-[11px] text-[#8C647E]">
                      Received: {formatDate(previewEmail.receivedAt)} · Unread preserved
                    </p>
                  </div>

                  {/* AI Explanation & Manual Category Override */}
                  <div className="rounded-xl bg-[#FFF8FA] border border-[#F0D7E2] p-3.5 space-y-2.5">
                    <p className="text-[11px] font-bold text-[#A33D70] uppercase tracking-wider">
                      AI Classification Reason
                    </p>
                    <p className="text-xs text-[#402038] leading-relaxed">
                      {previewEmail.explanation}
                    </p>

                    {previewEmail.spamSignals.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {previewEmail.spamSignals.map((sig) => (
                          <span
                            key={sig}
                            className="px-2 py-0.5 text-[10px] font-semibold rounded bg-red-50 text-red-800 border border-red-200"
                          >
                            {sig}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#F0D7E2] flex items-center justify-between gap-2">
                      <label htmlFor="manual-category-select" className="text-[11px] font-bold text-[#402038]">
                        Override Category:
                      </label>
                      <select
                        id="manual-category-select"
                        value={previewEmail.category}
                        onChange={(e) =>
                          void handleChangeCategory(previewEmail.id, e.target.value as InboxCategory)
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#E8C4D4] rounded-lg text-[#402038]"
                      >
                        {INBOX_CATEGORIES_LIST.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Plain-text Safe Body Preview */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#6E4D63]">
                      Safe Plain-Text Preview (No Auto-Loaded Images or Links)
                    </p>
                    <div className="bg-[#FFF8FA] border border-[#F0D7E2] rounded-xl p-3.5 text-xs text-[#402038] leading-relaxed whitespace-pre-line max-h-56 overflow-y-auto">
                      {previewEmail.bodyPreview}
                    </div>
                  </div>

                  {previewEmail.suspiciousLinks.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1">
                      <p className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                        <Link2Off className="w-3.5 h-3.5" />
                        <span>Flagged Links (Non-Clickable Text)</span>
                      </p>
                      <ul className="space-y-1 text-[11px] font-mono text-amber-950 break-all">
                        {previewEmail.suspiciousLinks.map((lnk) => (
                          <li key={lnk}>{lnk}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Actions for current email */}
                  <div className="pt-2 border-t border-[#F8E3EC] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {(previewEmail.category === 'Spam' ||
                        previewEmail.category === 'Suspicious / Phishing') && (
                        <button
                          type="button"
                          disabled={isMarkingNotSpam}
                          onClick={() => void handleMarkNotSpam([previewEmail.id], 'Primary')}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl cursor-pointer"
                        >
                          <MailCheck className="w-3.5 h-3.5 text-[#A33D70]" />
                          <span>Not Spam</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRequestTrash([previewEmail.id])}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Move to Trash</span>
                      </button>
                    </div>

                    {previewEmail.category !== 'Spam' &&
                      previewEmail.category !== 'Suspicious / Phishing' && (
                        <button
                          type="button"
                          onClick={() =>
                            onDraftReplyFromEmail({
                              subject: previewEmail.subject,
                              body: previewEmail.bodyPreview,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#A33D70] bg-white border border-[#E8C4D4] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
                        >
                          <MessageSquareReply className="w-3.5 h-3.5" />
                          <span>Draft Reply</span>
                        </button>
                      )}
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}

      {/* Bulk Move to Gmail Trash Confirmation Dialog */}
      {trashConfirmIds && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="trash-confirm-title"
          className="fixed inset-0 z-50 bg-[#402038]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div>
                <h3 id="trash-confirm-title" className="text-base font-bold text-[#402038]">
                  Move {trashConfirmIds.length} email{trashConfirmIds.length === 1 ? '' : 's'} to Gmail Trash?
                </h3>
                <p className="text-xs text-[#6E4D63] mt-1">
                  Confirmed emails will be moved to your Gmail Trash folder (never permanently deleted).
                </p>
              </div>
            </div>

            <div className="bg-[#FFF8FA] border border-[#F0D7E2] rounded-xl p-3 space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {selectedTrashSamples.slice(0, 6).map((item) => (
                <p key={item.id} className="truncate text-[#402038]">
                  <strong>{item.senderName}:</strong> {item.subject}
                </p>
              ))}
              {selectedTrashSamples.length > 6 && (
                <p className="text-[#8C647E]">
                  ...and {selectedTrashSamples.length - 6} more selected email(s)
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTrashConfirmIds(null)}
                className="px-4 py-2 text-xs font-semibold text-[#402038] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isTrashing}
                onClick={() => void handleConfirmMoveToTrash()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-xl cursor-pointer"
              >
                {isTrashing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Move {trashConfirmIds.length} to Trash</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incremental Trash Permission Explanation Modal */}
      {modifyScopeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modify-scope-title"
          className="fixed inset-0 z-50 bg-[#402038]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase text-[#A33D70]">Additional Permission Required</p>
                <h3 id="modify-scope-title" className="text-lg font-extrabold text-[#402038]">
                  Authorize Gmail Trash Permission
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModifyScopeModalOpen(false)}
                className="text-[#6E4D63] hover:text-[#402038] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-[#5E3B54] space-y-2.5 leading-relaxed bg-[#FFF8FA] border border-[#F0D7E2] rounded-2xl p-4">
              <p>
                Your initial Gmail connection uses strict <strong>read-only access</strong> (<code>gmail.readonly</code>) so Draftly can scan and categorize unread mail without changing anything in your mailbox.
              </p>
              <p>
                Moving <strong>{modifyScopePendingIds.length} selected email(s)</strong> to Gmail Trash requires the <code>gmail.modify</code> permission. Draftly will still <strong>never permanently delete</strong> emails or send mail on your behalf.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModifyScopeModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#6E4D63] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
              >
                Keep Read-Only
              </button>
              <button
                type="button"
                disabled={isGrantingModify}
                onClick={() => void handleAuthorizeModifyScope()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] disabled:opacity-50 rounded-xl cursor-pointer"
              >
                {isGrantingModify && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Authorize Trash Permission</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Disconnect & Revoke Confirmation Modal */}
      {disconnectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="disconnect-title"
          className="fixed inset-0 z-50 bg-[#402038]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 id="disconnect-title" className="text-base font-bold text-[#402038]">
              Disconnect Gmail &amp; Revoke Access?
            </h3>
            <p className="text-xs text-[#6E4D63] leading-relaxed">
              Draftly will revoke your active Google OAuth token and stop all scanning. Choose whether to keep your categorized report or wipe all scanned email records.
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDisconnectModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-[#6E4D63] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDisconnecting}
                onClick={() => void handleDisconnectGmail(false)}
                className="px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl cursor-pointer"
              >
                Disconnect (Keep Report)
              </button>
              <button
                type="button"
                disabled={isDisconnecting}
                onClick={() => void handleDisconnectGmail(true)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                {isDisconnecting ? 'Disconnecting...' : 'Disconnect & Wipe Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
