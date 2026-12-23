import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ShieldCheck, AlertCircle } from 'lucide-react';
import { api, setAuthToken } from '../api';
import type { User } from '../types';
import { EASE_PREMIUM, RippleButton } from './MotionPrimitives';

interface AuthModalProps {
  open: boolean;
  needsAdminSetup: boolean;
  onClose: () => void;
  onAuthenticated: (user: User, isDemo: boolean, needsAdminSetup: boolean) => void;
}

export function AuthModal({ open, needsAdminSetup, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(needsAdminSetup ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        setAuthToken(res.token);
        onAuthenticated(res.user, false, res.needsAdminSetup);
      } else {
        const res = await api.register(name, email, password);
        setAuthToken(res.token);
        onAuthenticated(res.user, false, res.needsAdminSetup);
      }
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.startDemoSession();
      setAuthToken(res.token);
      onAuthenticated(res.user, true, res.needsAdminSetup);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start demo session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040812]/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            className="w-full max-w-md glass-surface rounded-2xl shadow-2xl overflow-hidden"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.26, ease: EASE_PREMIUM }}
          >
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[#477BFF]/15 border border-[#477BFF]/30 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-[#20D5E8]" aria-hidden="true" />
                </span>
                <h2 id="auth-modal-title" className="text-base font-semibold text-white">
                  {mode === 'login' ? 'Sign in to workspace' : 'Create reviewer account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#A6B1C5] hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Close sign in dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {needsAdminSetup && mode === 'register' && (
                <p className="text-xs text-blue-200 bg-[#477BFF]/12 border border-[#477BFF]/30 rounded-lg px-3.5 py-2.5 leading-relaxed">
                  First-run setup: the first account created receives the <strong className="font-semibold text-white">Admin</strong> role with full case management and deletion rights.
                </p>
              )}

              <div className="flex gap-1 p-1 bg-[#080D1B] border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    mode === 'login'
                      ? 'bg-[#172544] text-white shadow-sm'
                      : 'text-[#A6B1C5] hover:text-white'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    mode === 'register'
                      ? 'bg-[#172544] text-white shadow-sm'
                      : 'text-[#A6B1C5] hover:text-white'
                  }`}
                >
                  Register
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-[#A6B1C5] mb-1.5">
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm text-white placeholder:text-slate-500 border border-white/15 rounded-lg bg-[#080D1B] focus:border-[#477BFF]"
                      placeholder="e.g. Priya Nair"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-[#A6B1C5] mb-1.5">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm text-white placeholder:text-slate-500 border border-white/15 rounded-lg bg-[#080D1B] focus:border-[#477BFF]"
                    placeholder="reviewer@institution.edu"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-[#A6B1C5] mb-1.5">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm text-white placeholder:text-slate-500 border border-white/15 rounded-lg bg-[#080D1B] focus:border-[#477BFF]"
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                  />
                </div>

                {error && (
                  <div className="flex items-start gap-2 text-xs text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-lg px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <RippleButton type="submit" disabled={loading} className="w-full py-2.5 text-sm">
                  {loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
                </RippleButton>
              </form>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleDemo}
                  className="w-full py-2 text-xs font-medium text-white bg-white/6 hover:bg-white/12 border border-white/10 rounded-lg transition-colors"
                >
                  Continue with Demo Reviewer session
                </button>
                <p className="text-[11px] text-[#A6B1C5]/80 text-center">
                  Session tokens stay in memory and are cleared on refresh or sign-out.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
