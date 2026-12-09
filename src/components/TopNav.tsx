import React, { useState } from 'react';
import { LogIn, LogOut, Mail, Menu, Sparkles, X } from 'lucide-react';
import { User } from 'firebase/auth';
import { AppPage } from '../types/email';

interface TopNavProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onCreateEmail: () => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activePage,
  onNavigate,
  onCreateEmail,
  user,
  authLoading,
  onSignIn,
  onSignOut,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: AppPage; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'compose', label: 'Compose' },
    { id: 'reply', label: 'Reply AI' },
    { id: 'subjects', label: 'Subjects' },
    { id: 'inbox', label: 'Smart Inbox' },
    { id: 'templates', label: 'Templates' },
    { id: 'drafts', label: 'Drafts' },
    { id: 'tips', label: 'Tips' },
  ];

  const handleSelect = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F0D7E2]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Clean single-line Brand Lockup */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A33D70] rounded-lg"
        >
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#A33D70] to-[#402038] flex items-center justify-center text-white shadow-sm shrink-0">
            <Mail className="w-4.5 h-4.5" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-[#402038] whitespace-nowrap font-[family-name:var(--font-display)]">
            Draftly
          </span>
        </button>

        {/* Zone 2: Clean Typographic Navigation Links */}
        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-2.5 lg:gap-4 xl:gap-5">
          {navItems.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`relative py-2 text-xs lg:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#A33D70]'
                    : 'text-[#6E4D63] hover:text-[#402038]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-gradient-to-r from-[#A33D70] to-[#402038]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action & Account Control */}
        <div className="flex items-center gap-2.5 shrink-0">
          {!authLoading &&
            (user ? (
              <div className="hidden sm:flex items-center gap-2 pr-1">
                <span className="text-xs font-semibold text-[#402038] max-w-[140px] truncate">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#A33D70] hover:bg-[#F8E3EC] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#A33D70]" />
                <span>Sign In</span>
              </button>
            ))}

          <button
            type="button"
            onClick={() => {
              onCreateEmail();
              setMobileMenuOpen(false);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#A33D70] hover:bg-[#8C315E] rounded-xl shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Create Email</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#402038] hover:bg-[#F8E3EC] rounded-xl transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#F0D7E2] bg-white px-4 py-3 space-y-2">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full text-left px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors ${
                    isActive
                      ? 'bg-[#F8E3EC] text-[#A33D70] font-semibold'
                      : 'text-[#402038] hover:bg-[#FFF8FA]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-[#F0D7E2]">
            {user ? (
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-xs text-[#6E4D63] truncate">
                  Signed in as {user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-xs font-semibold text-[#A33D70] hover:text-[#402038] px-2 py-1"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSignIn();
                  setMobileMenuOpen(false);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#402038] bg-[#F8E3EC] hover:bg-[#F1CEDD] rounded-xl"
              >
                <LogIn className="w-3.5 h-3.5 text-[#A33D70]" />
                <span>Sign In with Google</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
