import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  CopyPlus,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  LogIn,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { DraftItem } from '../types/email';

interface SavedDraftsPageProps {
  drafts: DraftItem[];
  isLoading: boolean;
  error: string | null;
  user: User | null;
  onSignIn: () => void;
  onEditDraft: (draft: DraftItem) => void;
  onDuplicateDraft: (id: string) => Promise<void>;
  onDeleteDraft: (id: string) => Promise<void>;
  onCreateNew: () => void;
  onNotify: (msg: string) => void;
}

type RoleFilter = 'all' | 'faculty' | 'club' | 'admin' | 'sponsor';

export const SavedDraftsPage: React.FC<SavedDraftsPageProps> = ({
  drafts,
  isLoading,
  error,
  user,
  onSignIn,
  onEditDraft,
  onDuplicateDraft,
  onDeleteDraft,
  onCreateNew,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [viewingDraft, setViewingDraft] = useState<DraftItem | null>(null);
  const [confirmDeleteDraft, setConfirmDeleteDraft] = useState<DraftItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredDrafts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drafts.filter((d) => {
      if (roleFilter !== 'all') {
        const roleLower = d.recipientRole.toLowerCase();
        if (roleFilter === 'faculty') {
          if (
            !roleLower.includes('faculty') &&
            !roleLower.includes('professor') &&
            !roleLower.includes('hod')
          ) {
            return false;
          }
        } else if (!roleLower.includes(roleFilter)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        d.subject.toLowerCase().includes(q) ||
        d.recipientRole.toLowerCase().includes(q) ||
        d.purpose.toLowerCase().includes(q) ||
        d.tone.toLowerCase().includes(q) ||
        d.body.toLowerCase().includes(q)
      );
    });
  }, [drafts, search, roleFilter]);

  const formatDate = (iso: string) => {
    try {
      const date = new Date(iso);
      return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const handleCopyDraft = async (draft: DraftItem) => {
    const text = draft.subject.trim()
      ? `Subject: ${draft.subject.trim()}\n\n${draft.body}`
      : draft.body;
    await navigator.clipboard.writeText(text);
    setCopiedId(draft.id);
    onNotify('Draft copied to clipboard.');
    setTimeout(() => {
      setCopiedId((curr) => (curr === draft.id ? null : curr));
    }, 1800);
  };

  const handleDuplicate = async (id: string) => {
    setBusyId(id);
    try {
      await onDuplicateDraft(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteDraft) return;
    const targetId = confirmDeleteDraft.id;
    setBusyId(targetId);
    try {
      await onDeleteDraft(targetId);
      setConfirmDeleteDraft(null);
    } finally {
      setBusyId(null);
    }
  };

  const filterTabs: { id: RoleFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'faculty', label: 'Faculty' },
    { id: 'club', label: 'Club' },
    { id: 'admin', label: 'Admin' },
    { id: 'sponsor', label: 'Sponsor' },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header with subtle campus atmosphere */}
      <div className="relative rounded-3xl overflow-hidden border border-[#F0D7E2] bg-gradient-to-r from-[#FFF8FA] via-[#F8E3EC] to-[#FFF8FA] px-6 py-8 text-center">
        <img
          src="/src/assets/images/hero_campus_backdrop_1796801816803.jpg"
          alt="University library study lounge background"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#FFF8FA]/85 via-[#FFF8FA]/85 to-[#F8E3EC]/90"
        />
        <div className="relative z-10 space-y-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#402038]">
            Saved drafts
          </h1>
          <p className="text-sm sm:text-base text-[#5E3B54]">
            Pick up where you left off, polish your writing, or clear out old drafts.
          </p>
        </div>
      </div>

      {/* Unauthenticated Gate */}
      {!user ? (
        <div className="bg-white rounded-3xl border border-[#F0D7E2] shadow-sm p-10 text-center space-y-4">
          <span className="w-12 h-12 rounded-2xl bg-[#F8E3EC] text-[#A33D70] flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </span>
          <h2 className="text-lg font-bold text-[#402038]">
            Sign in to view your saved drafts
          </h2>
          <p className="text-sm text-[#6E4D63] max-w-md mx-auto">
            Your saved drafts are stored privately in PostgreSQL and isolated to your personal account.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl shadow-xs cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      ) : (
        <>
          {/* Search + Filter Toolbar */}
          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8C647E] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search saved drafts by subject, recipient role, tone, or purpose..."
                    aria-label="Search saved drafts"
                    className="w-full pl-11 pr-4 py-2.5 text-sm bg-white border border-[#E8C4D4] rounded-2xl text-[#402038] placeholder:text-[#9A7A90] focus:outline-none focus:border-[#A33D70] focus:ring-2 focus:ring-[#F8E3EC]"
                  />
                </div>
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-2xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>New Draft</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Filter drafts by recipient"
                  className="inline-flex items-center gap-1 p-1 bg-[#F8E3EC]/70 rounded-xl"
                >
                  {filterTabs.map((tab) => {
                    const active = roleFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRoleFilter(tab.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-white text-[#A33D70] shadow-xs'
                            : 'text-[#6E4D63] hover:text-[#402038]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <span className="text-xs text-[#6E4D63] font-mono tabular-nums">
                  {filteredDrafts.length} of {drafts.length} drafts
                </span>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white rounded-2xl border border-[#F0D7E2] p-5 h-32"
                >
                  <div className="h-4 w-1/2 bg-[#F8E3EC] rounded mb-3" />
                  <div className="h-3 w-1/3 bg-[#FFF8FA] rounded mb-2" />
                  <div className="h-3 w-3/4 bg-[#FFF8FA] rounded" />
                </div>
              ))}
            </div>
          ) : drafts.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#F0D7E2] shadow-sm p-12 text-center space-y-3">
              <span className="w-12 h-12 rounded-2xl bg-[#F8E3EC] text-[#A33D70] flex items-center justify-center mx-auto">
                <FileText className="w-6 h-6" />
              </span>
              <h2 className="text-lg font-bold text-[#402038]">No saved drafts yet</h2>
              <p className="text-sm text-[#6E4D63] max-w-md mx-auto">
                Generate a draft on the Compose page and click Save Draft to store it securely here.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Create First Draft</span>
                </button>
              </div>
            </div>
          ) : filteredDrafts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#F0D7E2] p-8 text-center space-y-2">
              <p className="text-sm text-[#6E4D63]">
                No saved drafts match your current filter or search.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setRoleFilter('all');
                }}
                className="text-xs font-semibold text-[#A33D70] hover:underline cursor-pointer"
              >
                Clear search and filters
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredDrafts.map((draft) => {
                const isBusy = busyId === draft.id;
                const isCopied = copiedId === draft.id;

                return (
                  <article
                    key={draft.id}
                    className="bg-white rounded-2xl border border-[#F0D7E2] shadow-xs hover:shadow-md transition-shadow p-5 flex flex-col gap-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-[#F8E3EC] text-[#A33D70]">
                          <FileText className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <h2 className="text-base font-bold text-[#402038] truncate">
                            {draft.subject}
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6E4D63]">
                            <span className="font-semibold text-[#A33D70]">{draft.recipientRole}</span>
                            <span aria-hidden="true">·</span>
                            <span>{draft.tone}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-md">Purpose: {draft.purpose}</span>
                          </div>
                          <p className="text-sm text-[#5E3B54] line-clamp-2 pt-1">
                            {draft.body}
                          </p>
                        </div>
                      </div>

                      <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#8C647E] whitespace-nowrap shrink-0 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatDate(draft.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pl-0 sm:pl-15">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditDraft(draft)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Open &amp; edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setViewingDraft(draft)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#A33D70]" />
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyDraft(draft)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#402038] bg-white border border-[#E8C4D4] hover:bg-[#FFF8FA] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                          disabled={isBusy}
                          onClick={() => handleDuplicate(draft.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#402038] bg-white border border-[#E8C4D4] hover:bg-[#FFF8FA] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CopyPlus className="w-3.5 h-3.5 text-[#6E4D63]" />
                          )}
                          <span>Duplicate</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteDraft(draft)}
                          aria-label={`Delete draft ${draft.subject}`}
                          className="inline-flex items-center justify-center w-9 h-9 text-[#8C647E] hover:text-red-600 bg-white border border-[#E8C4D4] hover:border-red-200 hover:bg-red-50 rounded-xl transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <span className="sm:hidden text-xs text-[#8C647E] tabular-nums">
                        {formatDate(draft.updatedAt)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* View Draft Modal */}
      {viewingDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-draft-title"
          className="fixed inset-0 z-50 bg-[#402038]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl border border-[#F0D7E2] shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-[#F8E3EC] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#A33D70]">
                  {viewingDraft.recipientRole} · {viewingDraft.tone}
                </p>
                <h3 id="view-draft-title" className="text-lg font-bold text-[#402038] mt-0.5">
                  {viewingDraft.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingDraft(null)}
                aria-label="Close preview"
                className="w-8 h-8 rounded-lg hover:bg-[#FFF8FA] flex items-center justify-center text-[#6E4D63] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-[#6E4D63]">
              <span className="font-semibold text-[#402038]">Purpose:</span> {viewingDraft.purpose}
            </div>

            <div className="flex-1 overflow-y-auto bg-[#FFF8FA] border border-[#F0D7E2] rounded-2xl p-4 text-sm text-[#402038] leading-relaxed whitespace-pre-line">
              {viewingDraft.body}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setViewingDraft(null)}
                className="px-4 py-2 text-xs font-semibold text-[#6E4D63] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleCopyDraft(viewingDraft)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#A33D70]" />
                <span>Copy Email</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingDraft;
                  setViewingDraft(null);
                  onEditDraft(target);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl cursor-pointer"
              >
                Open in Editor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-draft-title"
          className="fixed inset-0 z-50 bg-[#402038]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#F0D7E2] shadow-xl max-w-sm w-full p-6 space-y-4">
            <h3 id="delete-draft-title" className="text-base font-bold text-[#402038]">
              Delete this draft?
            </h3>
            <p className="text-sm text-[#6E4D63]">
              &ldquo;{confirmDeleteDraft.subject}&rdquo; will be permanently deleted from your saved drafts.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDraft(null)}
                className="px-4 py-2 text-xs font-semibold text-[#402038] hover:bg-[#FFF8FA] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmDeleteDraft.id}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                {busyId === confirmDeleteDraft.id ? 'Deleting...' : 'Delete Draft'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
