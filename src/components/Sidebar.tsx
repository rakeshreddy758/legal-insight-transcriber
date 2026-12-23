import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Upload,
  FileText,
  Users,
  Sparkles,
  FolderSearch,
  GitCompareArrows,
  FileDown,
  Settings,
  Scale,
  X,
  LogIn,
  LogOut,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { NavSection, User } from '../types';
import { EASE_PREMIUM } from './MotionPrimitives';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onBackToLanding: () => void;
  user: User | null;
  isDemoSession: boolean;
  onOpenAuth: () => void;
  onLogout: () => void;
  pendingJobsCount?: number;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'upload', label: 'Upload Audio', icon: Upload },
  { id: 'transcriptions', label: 'Transcriptions', icon: FileText },
  { id: 'speakers', label: 'Speaker Analysis', icon: Users },
  { id: 'insights', label: 'Legal Insights', icon: Sparkles },
  { id: 'evidence', label: 'Evidence Analysis', icon: FolderSearch },
  { id: 'contradictions', label: 'Contradiction Detection', icon: GitCompareArrows },
  { id: 'reports', label: 'Reports', icon: FileDown },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeSection,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onBackToLanding,
  user,
  isDemoSession,
  onOpenAuth,
  onLogout,
  pendingJobsCount = 0,
}: SidebarProps) {
  const handleSelect = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#040812]/75 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 bg-[#0A1124] text-[#C7D2E5] flex flex-col border-r border-white/8 transition-[transform,width] duration-250 ease-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 lg:z-auto lg:shrink-0 ${
          collapsed ? 'w-[76px]' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Primary Navigation"
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/8 shrink-0 gap-2">
          <button
            type="button"
            onClick={onBackToLanding}
            title="Return to Landing Page"
            className={`flex items-center gap-2.5 text-left min-w-0 cursor-pointer ${
              collapsed ? 'mx-auto' : ''
            }`}
          >
            <span className="w-8 h-8 rounded-lg cta-gradient text-white flex items-center justify-center shrink-0 shadow-[0_0_16px_-4px_rgba(71,123,255,0.7)]">
              <Scale className="w-4 h-4" />
            </span>
            {!collapsed && (
              <span className="font-display text-[15px] font-semibold tracking-tight text-white truncate">
                Legal Insight
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-md text-[#A6B1C5] hover:text-white hover:bg-white/10 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={`relative w-full flex items-center ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-3'
                } py-2.5 rounded-lg text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                  active ? 'text-white' : 'text-[#A6B1C5] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ duration: 0.25, ease: EASE_PREMIUM }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#477BFF]/22 via-[#477BFF]/12 to-[#20D5E8]/8 border border-[#477BFF]/35"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      active ? 'text-[#20D5E8]' : 'text-[#8492AE]'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.id === 'upload' && pendingJobsCount > 0 && (
                  <span className="relative z-10 font-mono text-[11px] tabular-nums text-[#20D5E8]">
                    {pendingJobsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Collapse Toggle (Desktop) */}
        <div className="hidden lg:flex px-3 pb-2 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center' : 'gap-2 px-3'
            } py-2 rounded-lg text-xs font-medium text-[#A6B1C5] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer`}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>

        {/* Auth / Reviewer Footer */}
        <div className="p-3.5 border-t border-white/8 space-y-3 shrink-0">
          {!collapsed && (
            <p className="text-[11px] leading-relaxed text-[#8492AE]">
              AI-assisted review tool. Not legal advice.
            </p>
          )}

          {user ? (
            <div className="space-y-2 pt-1">
              <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'} min-w-0`}>
                <ShieldCheck className="w-4 h-4 text-[#20D5E8] shrink-0" aria-hidden="true" />
                {!collapsed && (
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{user.name}</p>
                    <p className="text-[11px] text-[#8492AE] truncate">
                      {user.role}
                      {isDemoSession ? ' · Demo' : ''}
                    </p>
                  </div>
                )}
              </div>
              {!collapsed && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#C7D2E5] hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign out
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              title={collapsed ? 'Sign in / Register' : undefined}
              className={`w-full flex items-center justify-center gap-2 ${
                collapsed ? 'p-2.5' : 'px-3 py-2'
              } rounded-lg text-xs font-semibold cta-gradient text-white cursor-pointer`}
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!collapsed && <span>Sign in / Register</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
