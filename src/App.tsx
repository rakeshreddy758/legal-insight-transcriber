import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Menu, Upload } from 'lucide-react';
import { api, setAuthToken } from './api';
import { AuthModal } from './components/AuthModal';
import { EASE_PREMIUM, PAGE_TRANSITION, RippleButton } from './components/MotionPrimitives';
import { NotificationsPopover } from './components/NotificationsPopover';
import { Sidebar } from './components/Sidebar';
import { ContradictionsView } from './views/ContradictionsView';
import { DashboardView } from './views/DashboardView';
import { EvidenceView } from './views/EvidenceView';
import { LandingPage } from './views/LandingPage';
import { LegalInsightsView } from './views/LegalInsightsView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';
import { SpeakersView } from './views/SpeakersView';
import { TranscriptionsView } from './views/TranscriptionsView';
import { UploadAudioView } from './views/UploadAudioView';
import type {
  CaseDetailPayload,
  CaseRecord,
  DashboardSummary,
  NavSection,
  ReportRecord,
  ServiceStatus,
  User,
} from './types';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  upload: 'Upload Audio',
  transcriptions: 'Transcriptions',
  speakers: 'Speaker Analysis',
  insights: 'Legal Insights',
  evidence: 'Evidence Analysis',
  contradictions: 'Contradiction Detection',
  reports: 'Reports',
  settings: 'Settings',
};

const CASE_SCOPED_SECTIONS: NavSection[] = [
  'transcriptions',
  'speakers',
  'insights',
  'evidence',
  'contradictions',
  'reports',
];

export default function App() {
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !new URLSearchParams(window.location.search).has('autostart');
  });
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');
  const [caseDetail, setCaseDetail] = useState<CaseDetailPayload | null>(null);
  const [allReports, setAllReports] = useState<ReportRecord[]>([]);
  const [serviceStatus, setServiceStatus] = useState<ServiceStatus | null>(null);

  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [caseLoading, setCaseLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  // Auth State (Bearer token held strictly in memory via src/api.ts)
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [enterWorkspaceOnAuth, setEnterWorkspaceOnAuth] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const [dash, caseList, reportsList, status] = await Promise.all([
        api.getDashboard(),
        api.getCases(),
        api.getReports(),
        api.getSystemStatus(),
      ]);
      setSummary(dash);
      setCases(caseList);
      setAllReports(reportsList);
      setServiceStatus(status);
      setSelectedCaseId((prev) => {
        if (prev && caseList.some((c) => c.id === prev)) return prev;
        const featured = caseList.find((c) => c.id === 'case-demo-101');
        return featured?.id || caseList[0]?.id || '';
      });
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Failed to connect to backend API.');
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadCaseDetail = useCallback(async (caseId: string) => {
    if (!caseId) {
      setCaseDetail(null);
      return;
    }
    setCaseLoading(true);
    try {
      const detail = await api.getCaseDetail(caseId);
      setCaseDetail(detail);
    } catch {
      setCaseDetail(null);
    } finally {
      setCaseLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData();
    api
      .getMe()
      .then((me) => {
        setUser(me.user);
        setIsDemoSession(me.isDemoSession);
        setNeedsAdminSetup(me.needsAdminSetup);
      })
      .catch(() => {
        // Ignore initial auth check error
      });
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (selectedCaseId) {
      void loadCaseDetail(selectedCaseId);
    } else {
      setCaseDetail(null);
    }
  }, [selectedCaseId, loadCaseDetail]);

  const handleSelectCase = (caseId: string, navigateTo?: NavSection) => {
    setSelectedCaseId(caseId);
    if (navigateTo) setActiveSection(navigateTo);
  };

  const handleRefreshCaseAndDashboard = useCallback(() => {
    void loadWorkspaceData();
    if (selectedCaseId) void loadCaseDetail(selectedCaseId);
  }, [loadWorkspaceData, loadCaseDetail, selectedCaseId]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout network issue
    }
    setAuthToken(null);
    setUser(null);
    setIsDemoSession(false);
  };

  const handleEnterWorkspace = (targetSection: 'dashboard' | 'upload' | 'transcriptions' = 'dashboard') => {
    setActiveSection(targetSection);
    setShowLanding(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showCaseSelector = CASE_SCOPED_SECTIONS.includes(activeSection) && cases.length > 0;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {showLanding ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.28, ease: EASE_PREMIUM }}
          >
            <LandingPage
              user={user}
              onEnterWorkspace={handleEnterWorkspace}
              onOpenLogin={() => {
                setEnterWorkspaceOnAuth(true);
                setAuthModalOpen(true);
              }}
            />
          </motion.div>
        ) : (
          <motion.div
            key="workspace"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE_PREMIUM }}
            className="min-h-screen flex bg-[#080D1B] text-white relative"
          >
            {/* Subtle Ambient Grid & Corner Glow */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
              <div className="absolute inset-0 bg-grid-pattern opacity-45" />
              <div className="absolute -top-40 right-0 w-[520px] h-[520px] rounded-full bg-[#477BFF]/10 blur-[130px]" />
              <div className="absolute bottom-0 left-1/4 w-[460px] h-[460px] rounded-full bg-[#20D5E8]/6 blur-[140px]" />
            </div>

            <Sidebar
              activeSection={activeSection}
              onSelect={setActiveSection}
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
              mobileOpen={mobileMenuOpen}
              onCloseMobile={() => setMobileMenuOpen(false)}
              onBackToLanding={() => {
                setShowLanding(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              user={user}
              isDemoSession={isDemoSession}
              onOpenAuth={() => {
                setEnterWorkspaceOnAuth(false);
                setAuthModalOpen(true);
              }}
              onLogout={handleLogout}
              pendingJobsCount={summary?.processingRecordings || 0}
            />

            <div className="relative z-10 flex-1 flex flex-col min-w-0">
              {/* Sticky Dark Glass Top Bar */}
              <header className="h-16 glass-nav px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(true)}
                    className="p-2 -ml-1 rounded-lg text-[#A6B1C5] hover:text-white hover:bg-white/8 lg:hidden cursor-pointer"
                    aria-label="Open navigation menu"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                  <div className="flex items-center gap-2 text-sm min-w-0">
                    <span className="hidden sm:inline text-[#8492AE] whitespace-nowrap">
                      Legal Insight Transcriber
                    </span>
                    <span className="hidden sm:inline text-white/20" aria-hidden="true">
                      /
                    </span>
                    <span className="font-semibold text-white truncate">
                      {SECTION_LABELS[activeSection]}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                  {showCaseSelector && (
                    <div className="hidden md:flex items-center gap-2">
                      <label htmlFor="header-case-select" className="text-xs font-medium text-[#8492AE] whitespace-nowrap">
                        Case
                      </label>
                      <select
                        id="header-case-select"
                        value={selectedCaseId}
                        onChange={(e) => setSelectedCaseId(e.target.value)}
                        className="max-w-[260px] px-3 py-1.5 text-xs font-medium bg-[#101A30] border border-white/15 rounded-lg text-white truncate cursor-pointer"
                      >
                        {cases.map((c) => (
                          <option key={c.id} value={c.id} className="bg-[#0C1426] text-white">
                            {c.caseNumber} — {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <NotificationsPopover summary={summary} onNavigate={setActiveSection} />

                  {activeSection !== 'upload' && activeSection !== 'dashboard' && (
                    <RippleButton
                      type="button"
                      onClick={() => setActiveSection('upload')}
                      className="px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Upload</span>
                    </RippleButton>
                  )}
                </div>
              </header>

              {/* Mobile Case Selector Bar when inside case-scoped tabs */}
              {showCaseSelector && (
                <div className="md:hidden px-4 py-2.5 bg-[#0A1124] border-b border-white/8 flex items-center gap-2">
                  <label htmlFor="mobile-case-select" className="text-xs font-medium text-[#A6B1C5] shrink-0">
                    Case:
                  </label>
                  <select
                    id="mobile-case-select"
                    value={selectedCaseId}
                    onChange={(e) => setSelectedCaseId(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#101A30] border border-white/15 rounded-md text-white"
                  >
                    {cases.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#0C1426] text-white">
                        {c.caseNumber} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Main Viewport with Framer Motion Transitions */}
              <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1400px] w-full mx-auto">
                <AnimatePresence mode="wait">
                  <motion.div key={activeSection} {...PAGE_TRANSITION}>
                    {activeSection === 'dashboard' && (
                      <DashboardView
                        summary={summary}
                        loading={dashboardLoading}
                        error={dashboardError}
                        user={user}
                        onSelectCase={handleSelectCase}
                        onNavigate={setActiveSection}
                      />
                    )}

                    {activeSection === 'upload' && (
                      <UploadAudioView
                        serviceStatus={serviceStatus}
                        onCaseCreatedAndReady={(caseId, nav) => {
                          void loadWorkspaceData();
                          setSelectedCaseId(caseId);
                          void loadCaseDetail(caseId);
                          if (nav) setActiveSection(nav);
                        }}
                        onRefreshDashboard={() => void loadWorkspaceData()}
                      />
                    )}

                    {activeSection === 'transcriptions' && (
                      <TranscriptionsView
                        detail={caseDetail}
                        loading={caseLoading}
                        onRefreshCase={handleRefreshCaseAndDashboard}
                      />
                    )}

                    {activeSection === 'speakers' && (
                      <SpeakersView
                        detail={caseDetail}
                        loading={caseLoading}
                        onRefreshCase={handleRefreshCaseAndDashboard}
                      />
                    )}

                    {activeSection === 'insights' && (
                      <LegalInsightsView
                        detail={caseDetail}
                        loading={caseLoading}
                        onRefreshCase={handleRefreshCaseAndDashboard}
                        onNavigate={setActiveSection}
                      />
                    )}

                    {activeSection === 'evidence' && (
                      <EvidenceView
                        detail={caseDetail}
                        loading={caseLoading}
                        onRefreshCase={handleRefreshCaseAndDashboard}
                      />
                    )}

                    {activeSection === 'contradictions' && (
                      <ContradictionsView
                        detail={caseDetail}
                        loading={caseLoading}
                        onRefreshCase={handleRefreshCaseAndDashboard}
                      />
                    )}

                    {activeSection === 'reports' && (
                      <ReportsView
                        detail={caseDetail}
                        allReports={allReports}
                        onRefreshReports={() => void loadWorkspaceData()}
                      />
                    )}

                    {activeSection === 'settings' && (
                      <SettingsView
                        serviceStatus={serviceStatus}
                        cases={cases}
                        user={user}
                        onOpenAuth={() => {
                          setEnterWorkspaceOnAuth(false);
                          setAuthModalOpen(true);
                        }}
                        onCaseDeleted={() => {
                          void loadWorkspaceData();
                        }}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </main>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthModal
        open={authModalOpen}
        needsAdminSetup={needsAdminSetup}
        onClose={() => {
          setAuthModalOpen(false);
          setEnterWorkspaceOnAuth(false);
        }}
        onAuthenticated={(u, demo, adminNeeded) => {
          setUser(u);
          setIsDemoSession(demo);
          setNeedsAdminSetup(adminNeeded);
          if (enterWorkspaceOnAuth) {
            setShowLanding(false);
            setEnterWorkspaceOnAuth(false);
          }
        }}
      />
    </MotionConfig>
  );
}
