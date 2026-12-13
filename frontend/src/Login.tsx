import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, LogIn, UserPlus, CheckCircle2 } from 'lucide-react';
import { supabase } from './supabaseClient';
import { useNavigate, Link } from 'react-router-dom';

type AuthMode = 'signin' | 'signup';

export default function Login() {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [loginMethod, setLoginMethod] = useState<'password' | 'magiclink'>('magiclink');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isSignupSuccess, setIsSignupSuccess] = useState(false);
  const navigate = useNavigate();

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        navigate('/dashboard');
      }
    });
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setIsSignupSuccess(true);
      } else if (loginMethod === 'magiclink') {
        const redirectUrl = `${window.location.origin}/auth/callback`;
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: redirectUrl,
          },
        });
        if (error) throw error;
        setMessage({
          type: 'success',
          text: 'Magic link sent. Check your email inbox to open your workspace.',
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate('/dashboard');
      }
    } catch (err: unknown) {
      const eObj = err as { message?: string; status?: number };
      const errorText = eObj?.status
        ? `${eObj.message ?? 'Authentication failed'} (Status ${eObj.status})`
        : eObj?.message || 'Authentication failed.';
      setMessage({ type: 'error', text: errorText });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f4f4] text-[#111111] flex flex-col">
      {/* Clean top bar */}
      <header className="w-full bg-white border-b border-black/10">
        <div className="max-w-7xl mx-auto px-6 h-[72px] flex items-center justify-between">
          <Link to="/" className="dz-logo text-[#111111]">
            <span className="mark" data-mark="dots" aria-hidden="true" />
            DayZero AI
          </Link>
          <Link to="/" className="text-sm font-medium text-[#6b6b6b] hover:text-[#111111] transition-colors">
            Back to overview
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <p className="dz-mono text-[13px] text-[#1a4be0] font-medium mb-2">
              Workspace access
            </p>
            <h1 className="text-3xl font-medium tracking-tight text-[#111111]">
              {isSignupSuccess
                ? 'Account created'
                : mode === 'signin'
                ? 'Sign in to DayZero AI'
                : 'Create your account'}
            </h1>
            <p className="text-[#6b6b6b] text-sm mt-1.5">
              Access live market signals, evidence memos, and saved startup validations.
            </p>
          </div>

          <div className="dz-sheet p-7 shadow-sm">
            {isSignupSuccess ? (
              <div className="py-4 text-center space-y-5">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#1a4be0]/10 text-[#1a4be0]">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-xl font-medium text-[#111111]">Account ready</h2>
                  <p className="text-sm text-[#6b6b6b] leading-relaxed">
                    Check your inbox if confirmation is enabled, or sign in directly to open the dashboard.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setIsSignupSuccess(false);
                    setMessage(null);
                  }}
                  className="dz-btn-primary w-full justify-center"
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  Go to Sign In
                </button>
              </div>
            ) : (
              <>
                {/* Mode Toggle */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#f4f4f4] border border-black/10 mb-5">
                  {(['signin', 'signup'] as AuthMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMode(m);
                        setMessage(null);
                        setIsSignupSuccess(false);
                      }}
                      className={`py-2 text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        mode === m
                          ? 'bg-white text-[#111111] shadow-xs border border-black/10'
                          : 'text-[#6b6b6b] hover:text-[#111111]'
                      }`}
                    >
                      {m === 'signin' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                      {m === 'signin' ? 'Sign In' : 'Sign Up'}
                    </button>
                  ))}
                </div>

                {/* Method Toggle */}
                {mode === 'signin' && (
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#f4f4f4] mb-6">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('magiclink');
                        setMessage(null);
                      }}
                      className={`py-1.5 text-[13px] font-medium rounded-md transition-colors cursor-pointer ${
                        loginMethod === 'magiclink'
                          ? 'bg-white text-[#111111] border border-black/10'
                          : 'text-[#6b6b6b] hover:text-[#111111]'
                      }`}
                    >
                      Magic Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('password');
                        setMessage(null);
                      }}
                      className={`py-1.5 text-[13px] font-medium rounded-md transition-colors cursor-pointer ${
                        loginMethod === 'password'
                          ? 'bg-white text-[#111111] border border-black/10'
                          : 'text-[#6b6b6b] hover:text-[#111111]'
                      }`}
                    >
                      Password
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="auth-email" className="block text-sm font-medium text-[#111111] mb-1.5">
                      Account email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="dz-input w-full px-3.5 py-2.5"
                    />
                  </div>

                  {(mode === 'signup' || (mode === 'signin' && loginMethod === 'password')) && (
                    <div>
                      <label htmlFor="auth-password" className="block text-sm font-medium text-[#111111] mb-1.5">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="dz-input w-full pl-3.5 pr-11 py-2.5"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b6b6b] hover:text-[#111111] p-1"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {message && (
                    <div
                      role="status"
                      className={`text-sm px-3.5 py-3 rounded-lg border ${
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
                    className="dz-btn-primary w-full justify-center mt-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        Processing...
                      </>
                    ) : mode === 'signin' ? (
                      loginMethod === 'magiclink' ? 'Send Magic Link' : 'Sign In'
                    ) : (
                      'Create Account'
                    )}
                  </button>
                </form>
              </>
            )}
          </div>

          <p className="text-[13px] text-[#6b6b6b] mt-5 text-center">
            Protected via Supabase Auth. Saved validations are isolated per account.
          </p>
        </div>
      </main>
    </div>
  );
}
