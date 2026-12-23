import { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';
import type { DashboardSummary, NavSection } from '../types';
import { EASE_PREMIUM } from './MotionPrimitives';

interface NotificationsPopoverProps {
  summary: DashboardSummary | null;
  onNavigate: (section: NavSection) => void;
}

export function NotificationsPopover({ summary, onNavigate }: NotificationsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [seenCount, setSeenCount] = useState(0);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const items: { id: string; title: string; detail: string; section: NavSection; icon: typeof Bell; color: string }[] = [];

  if (summary) {
    if (summary.processingRecordings > 0) {
      items.push({
        id: 'proc',
        title: `${summary.processingRecordings} recording(s) in queue`,
        detail: 'View active asynchronous analysis pipeline status.',
        section: 'upload',
        icon: FileText,
        color: 'text-[#20D5E8]',
      });
    }
    if (summary.totalContradictions > 0) {
      items.push({
        id: 'con',
        title: `${summary.totalContradictions} potential contradictions flagged`,
        detail: 'Review side-by-side statement comparisons for context.',
        section: 'contradictions',
        icon: AlertTriangle,
        color: 'text-amber-300',
      });
    }
    if (summary.totalReports > 0) {
      items.push({
        id: 'rep',
        title: `${summary.totalReports} PDF report(s) ready`,
        detail: 'Download structured case briefings from Reports.',
        section: 'reports',
        icon: CheckCircle2,
        color: 'text-teal-300',
      });
    }
  }

  const unread = Math.max(0, items.length - seenCount);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setSeenCount(items.length);
        }}
        className="relative p-2 rounded-lg text-[#A6B1C5] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
        aria-label={`Notifications (${unread} unread)`}
        aria-expanded={open}
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span
            className="w-2 h-2 rounded-full bg-[#20D5E8] shadow-[0_0_8px_#20D5E8] absolute top-1.5 right-1.5"
            aria-hidden="true"
          />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.2, ease: EASE_PREMIUM }}
            className="absolute right-0 mt-2 w-80 glass-surface rounded-xl shadow-2xl overflow-hidden z-50"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-white">Workspace Activity</h3>
              <span className="text-[11px] font-mono text-[#A6B1C5]">{items.length} items</span>
            </div>
            {items.length === 0 ? (
              <p className="p-4 text-xs text-[#A6B1C5]">All caught up — no active alerts.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(item.section);
                          setOpen(false);
                        }}
                        className="w-full px-4 py-3 text-left flex items-start gap-3 hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${item.color}`} aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white">{item.title}</p>
                          <p className="text-[11px] text-[#A6B1C5] mt-0.5 leading-relaxed">{item.detail}</p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
