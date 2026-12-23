import { useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { motion, useInView } from 'framer-motion';

export const EASE_PREMIUM = [0.16, 1, 0.3, 1] as const;

export const PAGE_TRANSITION = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.28, ease: EASE_PREMIUM },
};

/* ---------- Animated Number Counter ---------- */
interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  className?: string;
}

export function AnimatedCounter({ value, durationMs = 750, className = '' }: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, margin: '-20px' });
  const [display, setDisplay] = useState(0);
  const prevValue = useRef(0);

  useEffect(() => {
    if (!inView) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(value);
      prevValue.current = value;
      return;
    }

    const start = prevValue.current;
    const delta = value - start;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + delta * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevValue.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, inView, durationMs]);

  return (
    <span ref={ref} className={className}>
      {display.toLocaleString()}
    </span>
  );
}

/* ---------- Ripple Button ---------- */
interface RippleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost';
}

export function RippleButton({
  children,
  variant = 'primary',
  className = '',
  onClick,
  ...rest
}: RippleButtonProps) {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number; size: number }[]>([]);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX - rect.left - size / 2;
    const y = e.clientY - rect.top - size / 2;
    const id = Date.now() + Math.random();
    setRipples((prev) => [...prev, { id, x, y, size }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 560);
    onClick?.(e);
  };

  const base =
    variant === 'primary'
      ? 'cta-gradient text-white shadow-sm'
      : variant === 'secondary'
      ? 'bg-[#101A30] text-white border border-white/15 hover:border-[#477BFF]/60 hover:bg-[#15223E]'
      : 'text-[#A6B1C5] hover:text-white hover:bg-white/5';

  return (
    <button
      {...rest}
      onClick={handleClick}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-transform active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${base} ${className}`}
    >
      <span className="relative z-10 inline-flex items-center justify-center gap-2">{children}</span>
      {ripples.map((r) => (
        <span
          key={r.id}
          className="btn-ripple-circle"
          style={{ left: r.x, top: r.y, width: r.size, height: r.size }}
          aria-hidden="true"
        />
      ))}
    </button>
  );
}

/* ---------- Live Glowing AI Hero Waveform + Subtle Particles ---------- */
export function HeroWaveformCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const particles = Array.from({ length: 42 }, (_, i) => ({
      x: (i * 97) % 1000 / 1000,
      y: (i * 53) % 1000 / 1000,
      r: 0.9 + (i % 3) * 0.65,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.00004 + (i % 5) * 0.000015)),
      vy: -0.00003 - (i % 4) * 0.000015,
      alpha: 0.16 + (i % 5) * 0.08,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let t = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Ambient drifting particles
      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = 1;
          if (p.x > 1) p.x = 0;
          if (p.y < 0) p.y = 1;
        }
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.r > 1.8 ? `rgba(32, 213, 232, ${p.alpha})` : `rgba(166, 177, 197, ${p.alpha})`;
        ctx.fill();
      }

      // Layered AI harmonic waveform
      const midY = height * 0.56;
      const waves = [
        { amp: 46, freq: 0.0048, speed: 0.018, color: 'rgba(71, 123, 255, 0.45)', width: 2.2 },
        { amp: 34, freq: 0.0072, speed: -0.013, color: 'rgba(32, 213, 232, 0.42)', width: 1.8 },
        { amp: 24, freq: 0.0095, speed: 0.022, color: 'rgba(139, 92, 246, 0.35)', width: 1.4 },
      ];

      ctx.save();
      for (const w of waves) {
        ctx.beginPath();
        const step = 4;
        for (let x = 0; x <= width; x += step) {
          const norm = x / width;
          const envelope = Math.sin(norm * Math.PI);
          const y =
            midY +
            Math.sin(x * w.freq + t * w.speed * 60) *
              w.amp *
              envelope *
              (0.65 + 0.35 * Math.cos(x * 0.002 - t * 0.9));
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = w.color;
        ctx.lineWidth = w.width;
        ctx.shadowColor = w.color;
        ctx.shadowBlur = 16;
        ctx.stroke();
      }
      ctx.restore();

      if (!prefersReduced) {
        t += 0.016;
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className={`w-full h-full pointer-events-none ${className}`} aria-hidden="true" />;
}

/* ---------- Compact Interactive Audio Waveform Preview ---------- */
interface AudioWaveformBarsProps {
  audioFile?: File | null;
  progress?: number; // 0 to 1
  playing?: boolean;
  barCount?: number;
  height?: number;
  onSeekRatio?: (ratio: number) => void;
}

export function AudioWaveformBars({
  audioFile,
  progress = 0,
  playing = false,
  barCount = 64,
  height = 56,
  onSeekRatio,
}: AudioWaveformBarsProps) {
  const [peaks, setPeaks] = useState<number[]>(() =>
    Array.from({ length: barCount }, (_, i) => {
      const env = Math.sin((i / Math.max(1, barCount - 1)) * Math.PI);
      return 0.22 + Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.19)) * 0.72 * (0.45 + 0.55 * env);
    })
  );

  useEffect(() => {
    if (!audioFile) return;
    let cancelled = false;
    const decode = async () => {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const arrayBuf = await audioFile.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const channel = decoded.getChannelData(0);
        const blockSize = Math.max(1, Math.floor(channel.length / barCount));
        const nextPeaks: number[] = [];
        let max = 0.01;
        for (let i = 0; i < barCount; i++) {
          let sum = 0;
          const start = i * blockSize;
          for (let j = 0; j < blockSize; j++) {
            const v = Math.abs(channel[start + j] || 0);
            if (v > sum) sum = v;
          }
          nextPeaks.push(sum);
          if (sum > max) max = sum;
        }
        await ctx.close();
        if (!cancelled) {
          setPeaks(nextPeaks.map((p) => Math.max(0.12, p / max)));
        }
      } catch {
        // Keep clean fallback harmonic waveform if codec cannot be decoded client-side
      }
    };
    void decode();
    return () => {
      cancelled = true;
    };
  }, [audioFile, barCount]);

  return (
    <div
      className={`flex items-center gap-[3px] w-full select-none ${onSeekRatio ? 'cursor-pointer' : ''}`}
      style={{ height }}
      role={onSeekRatio ? 'slider' : 'img'}
      aria-label="Audio waveform visualization"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      tabIndex={onSeekRatio ? 0 : undefined}
      onClick={(e) => {
        if (!onSeekRatio) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        onSeekRatio(ratio);
      }}
    >
      {peaks.map((peak, idx) => {
        const ratio = idx / Math.max(1, peaks.length - 1);
        const active = ratio <= progress;
        const barHeightPct = Math.max(14, Math.round(peak * 100));
        return (
          <motion.span
            key={idx}
            className="flex-1 rounded-full transition-colors duration-150"
            style={{
              height: `${barHeightPct}%`,
              background: active
                ? 'linear-gradient(180deg, #20D5E8 0%, #477BFF 100%)'
                : 'rgba(166, 177, 197, 0.24)',
            }}
            animate={
              playing && active
                ? { scaleY: [1, 1.18, 0.92, 1] }
                : { scaleY: 1 }
            }
            transition={
              playing && active
                ? { duration: 0.75, repeat: Infinity, delay: (idx % 6) * 0.06, ease: 'easeInOut' }
                : { duration: 0.2 }
            }
          />
        );
      })}
    </div>
  );
}

/* ---------- Speaker Color Accent Helper ---------- */
const SPEAKER_COLORS = [
  { text: 'text-[#60A5FA]', bg: 'bg-[#477BFF]/15', border: 'border-[#477BFF]/35', dot: 'bg-[#477BFF]', hex: '#477BFF' },
  { text: 'text-[#20D5E8]', bg: 'bg-[#20D5E8]/12', border: 'border-[#20D5E8]/35', dot: 'bg-[#20D5E8]', hex: '#20D5E8' },
  { text: 'text-violet-300', bg: 'bg-violet-500/15', border: 'border-violet-400/35', dot: 'bg-violet-400', hex: '#A78BFA' },
  { text: 'text-emerald-300', bg: 'bg-emerald-500/15', border: 'border-emerald-400/35', dot: 'bg-emerald-400', hex: '#34D399' },
  { text: 'text-amber-300', bg: 'bg-amber-500/15', border: 'border-amber-400/35', dot: 'bg-amber-400', hex: '#FBBF24' },
];

export function getSpeakerColor(speakerKey: string) {
  let hash = 0;
  for (let i = 0; i < speakerKey.length; i++) {
    hash = (hash * 31 + speakerKey.charCodeAt(i)) % 997;
  }
  const numMatch = speakerKey.match(/(\d+)$/);
  const idx = numMatch ? Math.max(0, Number(numMatch[1]) - 1) : hash;
  return SPEAKER_COLORS[idx % SPEAKER_COLORS.length];
}
