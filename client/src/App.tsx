import { lazy, Suspense } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppHeader } from './components/AppHeader.js';
import { PwaStatusBar } from './components/PwaStatusBar.js';
import { AuthProvider } from './lib/auth.js';
import { I18nProvider } from './lib/i18n.js';
import { LowDataProvider, useLowData } from './lib/lowData.js';
import { ThemeProvider } from './lib/theme.js';
import { AboutPage } from './pages/AboutPage.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { LandingPage } from './pages/LandingPage.js';
import { LoginPage } from './pages/LoginPage.js';
import { MatchPage } from './pages/MatchPage.js';
import { OnboardingPage } from './pages/OnboardingPage.js';
import { RegisterPage } from './pages/RegisterPage.js';
import { ResetPage } from './pages/ResetPage.js';
import { StatusPage } from './pages/StatusPage.js';
import { TopicsPage } from './pages/TopicsPage.js';
import { VerifyPage } from './pages/VerifyPage.js';

const DemoPage = lazy(() => import('./pages/DemoPage.js').then((m) => ({ default: m.DemoPage })));
const FacultyPage = lazy(() =>
  import('./pages/FacultyPage.js').then((m) => ({ default: m.FacultyPage })),
);
const FeedbackPage = lazy(() =>
  import('./pages/FeedbackPage.js').then((m) => ({ default: m.FeedbackPage })),
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage.js').then((m) => ({ default: m.HistoryPage })),
);
const RoomPage = lazy(() => import('./pages/RoomPage.js').then((m) => ({ default: m.RoomPage })));
const VivaPage = lazy(() => import('./pages/VivaPage.js').then((m) => ({ default: m.VivaPage })));
const WarmupPage = lazy(() =>
  import('./pages/WarmupPage.js').then((m) => ({ default: m.WarmupPage })),
);
const WordBankPage = lazy(() =>
  import('./pages/WordBankPage.js').then((m) => ({ default: m.WordBankPage })),
);

function RouteFallback() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-ink-muted" role="status">
      Loading page…
    </div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.main
        key={location.pathname}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
      >
        <Suspense fallback={<RouteFallback />}>
          <Routes location={location}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/topics" element={<TopicsPage />} />
            <Route path="/match" element={<MatchPage />} />
            <Route path="/room/:roomId" element={<RoomPage />} />
            <Route path="/feedback/:sessionId" element={<FeedbackPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/viva" element={<VivaPage />} />
            <Route path="/word-bank" element={<WordBankPage />} />
            <Route path="/warmup" element={<WarmupPage />} />
            <Route path="/faculty" element={<FacultyPage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/reset" element={<ResetPage />} />
            <Route path="/verify" element={<VerifyPage />} />
            <Route path="*" element={<LandingPage />} />
          </Routes>
        </Suspense>
      </motion.main>
    </AnimatePresence>
  );
}

function AppShell() {
  const { lowData } = useLowData();
  return (
    <MotionConfig reducedMotion={lowData ? 'always' : 'user'}>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <BrowserRouter>
              <div className="min-h-screen bg-paper text-ink">
                <AppHeader />
                <PwaStatusBar />
                <AnimatedRoutes />
              </div>
            </BrowserRouter>
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export function App() {
  return (
    <LowDataProvider>
      <AppShell />
    </LowDataProvider>
  );
}
