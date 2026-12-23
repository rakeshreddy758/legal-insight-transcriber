import { motion } from 'framer-motion';
import {
  Scale,
  ArrowRight,
  AudioLines,
  Users,
  GitCompareArrows,
  FileDown,
  ShieldCheck,
  Sparkles,
  FolderSearch,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  AudioWaveformBars,
  EASE_PREMIUM,
  HeroWaveformCanvas,
  RippleButton,
} from '../components/MotionPrimitives';
import type { User } from '../types';

interface LandingPageProps {
  onEnterWorkspace: (targetSection?: 'dashboard' | 'upload' | 'transcriptions') => void;
  onOpenLogin: () => void;
  user: User | null;
}

const FEATURES = [
  {
    icon: AudioLines,
    title: 'Speaker-Aware Transcription',
    desc: 'Converts lengthy courtroom audio into verbatim, timestamped turns while preserving the original raw recording transcript.',
    accent: 'text-[#477BFF]',
    glow: 'group-hover:border-[#477BFF]/45',
  },
  {
    icon: Users,
    title: 'Human-Verified Diarization',
    desc: 'Separates distinct speakers neutrally. Legal roles default to Unknown so reviewers assign Judge, Counsel, or Witness accurately.',
    accent: 'text-[#20D5E8]',
    glow: 'group-hover:border-[#20D5E8]/45',
  },
  {
    icon: FolderSearch,
    title: 'Entity & Evidence Extraction',
    desc: 'Surfaces persons, statutes, dates, financial claims, exhibits, and recordings with verbatim quotes and exact timestamps.',
    accent: 'text-violet-400',
    glow: 'group-hover:border-violet-400/45',
  },
  {
    icon: GitCompareArrows,
    title: 'Contradiction Detection',
    desc: 'Compares statements side by side, distinguishing possible factual contradictions from differences in perspective or missing context.',
    accent: 'text-[#477BFF]',
    glow: 'group-hover:border-[#477BFF]/45',
  },
  {
    icon: Sparkles,
    title: 'Traceable Legal Insights',
    desc: 'Synthesizes executive summaries, key dates, unanswered questions, and human review checklists grounded strictly in the record.',
    accent: 'text-violet-400',
    glow: 'group-hover:border-violet-400/45',
  },
  {
    icon: FileDown,
    title: '12-Section PDF Reporting',
    desc: 'Exports structured academic-grade PDF briefings with transcripts, confidence notes, human review logs, and responsible-AI disclaimers.',
    accent: 'text-[#20D5E8]',
    glow: 'group-hover:border-[#20D5E8]/45',
  },
];

const PIPELINE_STEPS = [
  { num: '01', label: 'Audio Upload & Validation', sub: 'MP3, WAV, M4A, OGG, WebM, FLAC' },
  { num: '02', label: 'Speech Recognition', sub: 'Verbatim ASR with Gemini 3.5 Transcribe' },
  { num: '03', label: 'Diarization & Structuring', sub: 'Neutral speaker turns & timestamps' },
  { num: '04', label: 'Entities & Evidence', sub: 'Quote-grounded legal extraction' },
  { num: '05', label: 'Contradiction Review', sub: 'Side-by-side statement comparisons' },
  { num: '06', label: 'Insights & PDF Report', sub: 'Structured summary & human audit' },
];

export function LandingPage({ onEnterWorkspace, onOpenLogin, user }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#080D1B] text-white relative overflow-x-clip">
      {/* Background atmospheric glow orbs & subtle grid */}
      <div className="fixed inset-0 bg-grid-pattern opacity-60 pointer-events-none" aria-hidden="true" />
      <div
        className="fixed -top-40 -left-40 w-[560px] h-[560px] rounded-full bg-[#477BFF]/16 blur-[130px] pointer-events-none orb-float"
        aria-hidden="true"
      />
      <div
        className="fixed top-1/3 -right-48 w-[520px] h-[520px] rounded-full bg-[#20D5E8]/12 blur-[140px] pointer-events-none orb-float-delayed"
        aria-hidden="true"
      />
      <div
        className="fixed bottom-0 left-1/3 w-[480px] h-[360px] rounded-full bg-violet-600/12 blur-[130px] pointer-events-none"
        aria-hidden="true"
      />

      {/* Sticky Glassmorphic Navbar */}
      <header className="sticky top-0 z-40 glass-nav">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="w-8 h-8 rounded-lg cta-gradient flex items-center justify-center shadow-[0_0_20px_-4px_rgba(71,123,255,0.7)]">
              <Scale className="w-4 h-4 text-white" />
            </span>
            <span className="font-display text-[15.5px] font-semibold tracking-tight text-white">
              Legal Insight
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A6B1C5]" aria-label="Landing Navigation">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#technology" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Technology
            </a>
            <a href="#about" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              About
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={user ? () => onEnterWorkspace('dashboard') : onOpenLogin}
              className="px-4 py-2 text-xs font-semibold text-white bg-white/8 hover:bg-white/14 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? 'Open Workspace' : 'Login'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative min-h-[calc(100vh-4rem)] flex items-center py-16 sm:py-24">
        <div className="absolute inset-0 pointer-events-none opacity-85">
          <HeroWaveformCanvas />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 w-full grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Headline & CTAs */}
          <motion.div
            className="lg:col-span-7 space-y-6"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE_PREMIUM }}
          >
            <h1 className="text-[clamp(2.5rem,5.2vw,4.35rem)] font-bold leading-[1.06] tracking-tight text-white">
              Intelligence Beyond{' '}
              <span className="bg-gradient-to-r from-[#477BFF] via-[#20D5E8] to-violet-400 bg-clip-text text-transparent">
                the Transcript.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#A6B1C5] leading-relaxed max-w-2xl">
              Legal Insight Transcriber transforms lengthy courtroom recordings into speaker-aware, timestamped transcripts with extracted legal entities, evidence references, contradiction comparisons, and structured PDF briefings.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <RippleButton
                onClick={() => onEnterWorkspace('dashboard')}
                className="px-6 py-3 text-sm font-semibold rounded-xl"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </RippleButton>
              <RippleButton
                variant="secondary"
                onClick={() => onEnterWorkspace('upload')}
                className="px-6 py-3 text-sm font-semibold rounded-xl"
              >
                Upload Recording
              </RippleButton>
            </div>

            <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#A6B1C5]/85">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#20D5E8]" aria-hidden="true" />
                Timestamped quotes on every insight
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#477BFF]" aria-hidden="true" />
                Human-in-the-loop speaker verification
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" aria-hidden="true" />
                Synthetic demo cases ready
              </span>
            </div>
          </motion.div>

          {/* Right Column: Floating Glassmorphism Workspace Preview */}
          <div className="lg:col-span-5 relative">
            <motion.div
              className="glass-surface rounded-2xl p-5 sm:p-6 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.65)] space-y-5 relative z-10"
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.12, ease: EASE_PREMIUM }}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <p className="text-xs font-mono text-[#20D5E8]">CV-2026-0418</p>
                  <p className="text-sm font-semibold text-white">Evidentiary Hearing Excerpt</p>
                </div>
                <span className="text-[11px] font-medium text-[#A6B1C5]">00:05:12</span>
              </div>

              <AudioWaveformBars progress={0.44} playing barCount={44} height={46} />

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/8">
                  <p className="font-semibold text-[#60A5FA] mb-1">
                    00:00:30 · Speaker 2 – Lawyer
                  </p>
                  <p className="text-[#A6B1C5] leading-relaxed">
                    &ldquo;Exhibit B bears a signature dated January 14, 2026 under Section 7.3.&rdquo;
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.04] border border-white/8">
                  <p className="font-semibold text-[#20D5E8] mb-1">
                    00:01:06 · Speaker 3 (Role unknown)
                  </p>
                  <p className="text-[#A6B1C5] leading-relaxed">
                    &ldquo;The maintenance vendor did not finish servicing Unit C-4 until January 17, 2026.&rdquo;
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Floating mini glass card — bottom left */}
            <motion.div
              className="hidden sm:flex items-center gap-3 glass-surface rounded-xl px-4 py-3 shadow-xl max-w-[260px] absolute -bottom-7 -left-8 z-20"
              initial={{ opacity: 0, x: -16, y: 12 }}
              animate={{ opacity: 1, x: 0, y: [0, -6, 0] }}
              transition={{
                opacity: { duration: 0.5, delay: 0.35 },
                x: { duration: 0.5, delay: 0.35 },
                y: { duration: 5.5, repeat: Infinity, ease: 'easeInOut' },
              }}
            >
              <span className="w-8 h-8 rounded-lg bg-violet-500/18 border border-violet-400/35 flex items-center justify-center shrink-0">
                <GitCompareArrows className="w-4 h-4 text-violet-300" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">Date Discrepancy Flagged</p>
                <p className="text-[11px] text-[#A6B1C5]">Jan 14 vs. Jan 17 · Missing context</p>
              </div>
            </motion.div>

            {/* Floating mini glass card — top right */}
            <motion.div
              className="hidden sm:flex items-center gap-2.5 glass-surface rounded-xl px-3.5 py-2.5 shadow-xl absolute -top-5 -right-4 z-20"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: [0, 5, 0] }}
              transition={{
                opacity: { duration: 0.5, delay: 0.45 },
                y: { duration: 6.2, repeat: Infinity, ease: 'easeInOut' },
              }}
            >
              <Clock className="w-3.5 h-3.5 text-[#20D5E8]" />
              <span className="text-[11.5px] font-medium text-white">9 Entities Indexed</span>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="relative py-24 border-t border-white/8">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <motion.div
            className="max-w-2xl space-y-3"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, ease: EASE_PREMIUM }}
          >
            <p className="text-xs font-semibold text-[#20D5E8] tracking-wide uppercase">
              Capabilities
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-white">
              Precision review for lengthy legal recordings
            </h2>
            <p className="text-sm sm:text-base text-[#A6B1C5] leading-relaxed">
              Built for transparency and human verification — every extracted finding links directly to its source quote and timestamp.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <motion.article
                  key={feat.title}
                  className={`group gradient-border-card rounded-2xl p-6 space-y-4 ${feat.glow}`}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.42, delay: idx * 0.06, ease: EASE_PREMIUM }}
                  whileHover={{ y: -4 }}
                >
                  <span className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center">
                    <Icon className={`w-5 h-5 ${feat.accent}`} aria-hidden="true" />
                  </span>
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-white">{feat.title}</h3>
                    <p className="text-sm text-[#A6B1C5] leading-relaxed">{feat.desc}</p>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Technology Pipeline Section */}
      <section id="technology" className="relative py-24 border-t border-white/8 bg-[#0A1022]/70">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <motion.div
            className="max-w-2xl space-y-3"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, ease: EASE_PREMIUM }}
          >
            <p className="text-xs font-semibold text-[#477BFF] tracking-wide uppercase">
              Technology
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-white">
              End-to-end asynchronous analysis pipeline
            </h2>
            <p className="text-sm sm:text-base text-[#A6B1C5] leading-relaxed">
              Combines React, TypeScript, Tailwind CSS, Framer Motion, Gemini speech transcription & structured reasoning, plus a full FastAPI + PostgreSQL + Redis/Celery deployment package in <code className="font-mono text-[#20D5E8]">/backend</code>.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PIPELINE_STEPS.map((step, i) => (
              <motion.div
                key={step.num}
                className="glass-surface rounded-xl p-5 flex items-start gap-4"
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: i * 0.05, ease: EASE_PREMIUM }}
              >
                <span className="font-mono text-sm font-semibold text-[#20D5E8] tabular-nums shrink-0 mt-0.5">
                  {step.num}
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-white">{step.label}</h3>
                  <p className="text-xs text-[#A6B1C5] mt-1">{step.sub}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* About / Responsible AI Section */}
      <section id="about" className="relative py-24 border-t border-white/8">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            className="lg:col-span-7 space-y-5"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, ease: EASE_PREMIUM }}
          >
            <p className="text-xs font-semibold text-violet-400 tracking-wide uppercase">
              Responsible AI & Capstone Purpose
            </p>
            <h2 className="text-3xl font-bold text-white">
              Designed to assist legal reviewers — never replace judgment
            </h2>
            <p className="text-sm sm:text-base text-[#A6B1C5] leading-relaxed">
              Legal Insight Transcriber is a B.Tech final-year capstone project built around strict evidentiary discipline: AI-generated outputs are labeled with qualitative confidence cues, speaker roles stay unassigned until verified by a human, missing data explicitly reads <span className="text-white font-medium">&ldquo;Not found in transcript.&rdquo;</span>, and all demonstration cases are synthetic.
            </p>
            <div className="pt-2">
              <RippleButton
                onClick={() => onEnterWorkspace('transcriptions')}
                className="px-6 py-3 text-sm font-semibold rounded-xl"
              >
                Explore Demo Workspace
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </RippleButton>
            </div>
          </motion.div>

          <motion.div
            className="lg:col-span-5 ai-accent-panel rounded-2xl p-6 space-y-4"
            initial={{ opacity: 0, scale: 0.97 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, ease: EASE_PREMIUM }}
          >
            <div className="flex items-center gap-2.5 text-white font-semibold text-sm">
              <ShieldCheck className="w-5 h-5 text-[#20D5E8]" aria-hidden="true" />
              Core Safeguards
            </div>
            <ul className="space-y-2.5 text-xs text-[#C7D2E5] leading-relaxed">
              <li>• Server-side API handling; credentials are never exposed in client bundles.</li>
              <li>• Path-confined audio uploads with MIME & size validation.</li>
              <li>• Server-hashed credentials with in-memory Bearer token sessions.</li>
              <li>• Full case deletion and human review note auditing.</li>
            </ul>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/8 py-8 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#A6B1C5]/80">
          <p>Legal Insight Transcriber · AI-assisted review only, not legal advice.</p>
          <button
            type="button"
            onClick={() => onEnterWorkspace('dashboard')}
            className="text-[#20D5E8] hover:text-white transition-colors font-medium cursor-pointer"
          >
            Go to Dashboard →
          </button>
        </div>
      </footer>
    </div>
  );
}
