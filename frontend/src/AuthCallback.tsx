import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from './supabaseClient';
import { Loader2, AlertCircle } from 'lucide-react';

export default function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        navigate('/dashboard', { replace: true });
      }
    });

    supabase.auth.getSession().then(({ data: { session }, error: sessionErr }) => {
      if (sessionErr) {
        setError(sessionErr.message);
      } else if (session) {
        navigate('/dashboard', { replace: true });
      } else {
        const params = new URLSearchParams(window.location.search);
        const errorDescription = params.get('error_description') || params.get('error');
        if (errorDescription) {
          setError(errorDescription);
        } else {
          const timer = setTimeout(() => {
            supabase.auth.getSession().then(({ data: { session: retrySession } }) => {
              if (retrySession) {
                navigate('/dashboard', { replace: true });
              } else {
                setError('Authentication timed out. Request a new magic link to continue.');
              }
            });
          }, 5000);
          return () => clearTimeout(timer);
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [navigate]);

  return (
    <div className="min-h-screen bg-[#f4f4f4] text-[#111111] flex flex-col">
      <header className="w-full bg-white border-b border-black/10">
        <div className="max-w-7xl mx-auto px-6 h-[72px] flex items-center justify-between">
          <Link to="/" className="dz-logo text-[#111111]">
            <span className="mark" data-mark="dots" aria-hidden="true" />
            DayZero AI
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <div className="dz-sheet max-w-md w-full p-8 text-center space-y-4">
          {error ? (
            <>
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-red-50 text-red-700 mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-medium text-[#111111]">Authentication Error</h1>
              <p className="text-sm text-[#6b6b6b]">{error}</p>
              <button
                type="button"
                onClick={() => navigate('/login', { replace: true })}
                className="dz-btn-primary w-full justify-center"
              >
                Back to Sign In
              </button>
            </>
          ) : (
            <>
              <Loader2 className="w-8 h-8 text-[#1a4be0] animate-spin mx-auto" />
              <h1 className="text-xl font-medium text-[#111111]">Verifying session</h1>
              <p className="text-sm text-[#6b6b6b]">Establishing your Supabase session and opening workspace...</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
