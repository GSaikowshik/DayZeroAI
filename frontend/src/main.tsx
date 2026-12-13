import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from "@vercel/analytics/react"
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
import LandingPage from './LandingPage.tsx'

const App = lazy(() => import('./App.tsx'))
const AuthCallback = lazy(() => import('./AuthCallback.tsx'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#f4f4f4] flex items-center justify-center text-sm text-[#6b6b6b] font-mono">
            Loading workspace...
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/dashboard" element={<App />} />
          <Route path="/login" element={<LandingPage initialAuthMode="signin" />} />
          <Route path="/register" element={<LandingPage initialAuthMode="signup" />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
    <Analytics />
  </StrictMode>,
)
