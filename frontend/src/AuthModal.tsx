import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from './supabaseClient';

export type AuthModalMode = 'signin' | 'signup';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
  onSuccess?: () => void;
}

export function AuthModal({
  isOpen,
  initialMode = 'signin',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [useMagicLink, setUseMagicLink] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isSignupSuccess, setIsSignupSuccess] = useState(false);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setUseMagicLink(false);
    setMessage(null);
    setIsSignupSuccess(false);
    const t = setTimeout(() => emailInputRef.current?.focus(), 40);
    return () => clearTimeout(t);
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setUseMagicLink(false);
    setMessage(null);
    setIsSignupSuccess(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          onClose();
          if (onSuccess) onSuccess();
          else navigate('/dashboard');
          return;
        }
        setIsSignupSuccess(true);
      } else if (useMagicLink) {
        const redirectUrl = `${window.location.origin}/auth/callback`;
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: redirectUrl },
        });
        if (error) throw error;
        setMessage({
          type: 'success',
          text: 'One-click login link sent. Check your inbox to open your workspace.',
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onClose();
        if (onSuccess) onSuccess();
        else navigate('/dashboard');
      }
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setMessage({
        type: 'error',
        text: eObj?.message || 'Unable to sign in. Please check your details and try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[430px] bg-white rounded-2xl border border-black/15 shadow-2xl overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 bg-[#fafafa]">
          <div className="dz-logo text-[#111111]">
            <span className="mark" data-mark="dots" aria-hidden="true" />
            <span className="font-medium text-sm">DayZero AI</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-lg text-[#6b6b6b] hover:text-[#111111] hover:bg-black/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 sm:p-7">
          {isSignupSuccess ? (
            <div className="py-3 text-center space-y-4">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#1a4be0]/10 text-[#1a4be0]">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 id="auth-modal-title" className="text-xl font-medium text-[#111111]">
                  Account created
                </h2>
                <p className="text-sm text-[#6b6b6b] leading-relaxed">
                  Check <strong className="font-medium text-[#111111]">{email}</strong> if email verification is enabled, or sign in right away.
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="dz-btn-primary w-full justify-center"
              >
                Continue to Sign in
              </button>
            </div>
          ) : (
            <>
              <div className="mb-5">
                <h2 id="auth-modal-title" className="text-2xl font-medium tracking-tight text-[#111111]">
                  {mode === 'signin' ? 'Sign in to workspace' : 'Create free account'}
                </h2>
                <p className="text-sm text-[#6b6b6b] mt-1">
                  {mode === 'signin'
                    ? 'Open your saved startup validations, market signals, and unit economics.'
                    : 'Run live market validations and keep every report saved privately.'}
                </p>
              </div>

              {/* Clean underline mode switcher */}
              <div className="flex border-b border-black/10 mb-5" role="tablist">
                {(
                  [
                    { id: 'signin' as AuthModalMode, label: 'Sign in' },
                    { id: 'signup' as AuthModalMode, label: 'Register' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={mode === tab.id}
                    onClick={() => switchMode(tab.id)}
                    className={`flex-1 pb-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                      mode === tab.id
                        ? 'border-[#1a4be0] text-[#111111]'
                        : 'border-transparent text-[#6b6b6b] hover:text-[#111111]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="modal-auth-email" className="block text-sm font-medium text-[#111111] mb-1.5">
                    Email address
                  </label>
                  <input
                    ref={emailInputRef}
                    id="modal-auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="dz-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>

                {(mode === 'signup' || !useMagicLink) && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="modal-auth-password" className="block text-sm font-medium text-[#111111]">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setUseMagicLink(true);
                            setMessage(null);
                          }}
                          className="text-xs font-medium text-[#1a4be0] hover:underline cursor-pointer"
                        >
                          Email login link instead
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="modal-auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                        className="dz-input w-full pl-3.5 pr-10 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6b6b6b] hover:text-[#111111] p-1 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'signin' && useMagicLink && (
                  <div className="flex items-center justify-between text-xs bg-[#f4f4f4] px-3 py-2 rounded-lg border border-black/8">
                    <span className="text-[#404040] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#1a4be0]" />
                      Passwordless one-click link to inbox
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUseMagicLink(false);
                        setMessage(null);
                      }}
                      className="font-medium text-[#1a4be0] hover:underline cursor-pointer shrink-0 ml-2"
                    >
                      Use password
                    </button>
                  </div>
                )}

                {message && (
                  <div
                    role="status"
                    className={`text-sm px-3.5 py-2.5 rounded-lg border ${
                      message.type === 'error'
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    {message.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="dz-btn-primary w-full justify-center h-11 text-sm font-medium mt-1"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      {mode === 'signup' ? 'Creating account...' : useMagicLink ? 'Sending link...' : 'Signing in...'}
                    </>
                  ) : mode === 'signup' ? (
                    'Create free account'
                  ) : useMagicLink ? (
                    'Send login link'
                  ) : (
                    'Sign in'
                  )}
                </button>
              </form>

              <p className="text-xs text-[#6b6b6b] mt-5 text-center">
                {mode === 'signin' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="text-[#1a4be0] font-medium hover:underline cursor-pointer"
                    >
                      Register free
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="text-[#1a4be0] font-medium hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
