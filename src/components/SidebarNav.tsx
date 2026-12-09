import React from 'react';
import {
  BookOpen,
  FileText,
  Home,
  Inbox,
  LayoutDashboard,
  LayoutTemplate,
  LogIn,
  MessageSquareReply,
  PenSquare,
  ShieldCheck,
  Type as TypeIcon,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppPage } from '../types/email';

interface SidebarNavProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  draftsCount: number;
  user: User | null;
  onSignIn: () => void;
  aiConfigured: boolean | null;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activePage,
  onNavigate,
  draftsCount,
  user,
  onSignIn,
  aiConfigured,
}) => {
  const items: {
    id: AppPage;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'home',
      label: 'Home Overview',
      icon: <Home className="w-4 h-4" />,
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'compose',
      label: 'Compose & Translate',
      icon: <PenSquare className="w-4 h-4" />,
    },
    {
      id: 'reply',
      label: 'AI Reply Generator',
      icon: <MessageSquareReply className="w-4 h-4" />,
    },
    {
      id: 'subjects',
      label: 'Subject Line Generator',
      icon: <TypeIcon className="w-4 h-4" />,
    },
    {
      id: 'inbox',
      label: 'Smart Inbox Cleaner',
      icon: <Inbox className="w-4 h-4" />,
    },
    {
      id: 'templates',
      label: 'Email Templates',
      icon: <LayoutTemplate className="w-4 h-4" />,
    },
    {
      id: 'drafts',
      label: 'Saved Drafts',
      icon: <FileText className="w-4 h-4" />,
      badge: user ? draftsCount : undefined,
    },
    {
      id: 'tips',
      label: 'Writing Tips',
      icon: <BookOpen className="w-4 h-4" />,
    },
  ];

  return (
    <aside
      aria-label="Workspace Sidebar"
      className="hidden lg:flex flex-col justify-between w-[248px] shrink-0 bg-white/95 backdrop-blur-sm border-r border-[#F0D7E2] min-h-[calc(100vh-4rem)] p-4"
    >
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-bold tracking-wider text-[#A33D70] uppercase">
            Workspace
          </p>
          <nav className="space-y-1.5 pt-1">
            {items.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold rounded-xl transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#F8E3EC] text-[#402038] border border-[#E8C4D4]'
                      : 'text-[#6E4D63] hover:bg-[#FFF8FA] hover:text-[#402038]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span className={isActive ? 'text-[#A33D70]' : 'text-[#8C647E]'}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="text-xs font-mono tabular-nums text-[#402038] bg-white border border-[#E8C4D4] px-2 py-0.5 rounded-md">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 rounded-2xl bg-[#FFF8FA] border border-[#F0D7E2] space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#402038]">
            <ShieldCheck className="w-4 h-4 text-[#A33D70] shrink-0" />
            <span>Draft-Only Safety</span>
          </div>
          <p className="text-xs text-[#6E4D63] leading-relaxed">
            Emails are never sent automatically. Edit, review, and copy every draft manually.
          </p>
        </div>
      </div>

      <div className="space-y-3 pt-4 border-t border-[#F0D7E2]">
        {!user && (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign in to Save Drafts</span>
          </button>
        )}

        <div className="px-2 space-y-1 text-[11px] text-[#6E4D63]">
          <p className="font-semibold text-[#402038]">
            Engine:{' '}
            {aiConfigured === null
              ? 'Checking...'
              : aiConfigured
                ? 'External API (Gemini)'
                : 'Mock Demo Fallback'}
          </p>
          <p>Super 300 Promptathon · GLA University</p>
        </div>
      </div>
    </aside>
  );
};
