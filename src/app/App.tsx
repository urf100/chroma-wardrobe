import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context';
import { TabBar } from './TabBar';
import { t } from '@/i18n';
import { isSeasonId } from '@/content';

const Onboarding = lazy(() => import('@/features/onboarding/Onboarding'));
const MyType = lazy(() => import('@/features/type/MyType'));
const PalettePage = lazy(() => import('@/features/type/PalettePage'));
const AllTypes = lazy(() => import('@/features/type/AllTypes'));
const TypeDetail = lazy(() => import('@/features/type/TypeDetail'));
const Drape = lazy(() => import('@/features/type/Drape'));
const PassCard = lazy(() => import('@/features/type/PassCard'));
const Learn = lazy(() => import('@/features/learn/Learn'));
const TestStart = lazy(() => import('@/features/test/TestStart'));
const Quiz = lazy(() => import('@/features/test/Quiz'));
const Selfie = lazy(() => import('@/features/test/Selfie'));
const Result = lazy(() => import('@/features/test/Result'));
const Shop = lazy(() => import('@/features/shop/Shop'));
const Outfits = lazy(() => import('@/features/outfits/Outfits'));
const LookDetail = lazy(() => import('@/features/outfits/LookDetail'));
const Wardrobe = lazy(() => import('@/features/wardrobe/Wardrobe'));
const ItemEditor = lazy(() => import('@/features/wardrobe/ItemEditor'));
const ShoppingMode = lazy(() => import('@/features/scan/ShoppingMode'));
const Settings = lazy(() => import('@/features/settings/Settings'));
const Shared = lazy(() => import('@/features/type/Shared'));

/** Geteilte Links: https://…/?typ=warm-autumn → Seite „Geteilter Farbtyp“. */
function SharedParamRedirect() {
  const nav = useNavigate();
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('typ');
    if (p && isSeasonId(p)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      nav(`/geteilt/${p}`, { replace: true });
    }
  }, [nav]);
  return null;
}

function Home() {
  const { ready, profile } = useApp();
  if (!ready) return null;
  return <Navigate to={profile.onboarded ? '/typ' : '/start'} replace />;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const immersive = pathname.startsWith('/start') || pathname.startsWith('/test') || pathname.startsWith('/einkaufen');
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Zum Inhalt springen
      </a>
      {children}
      {!immersive && <TabBar />}
    </>
  );
}

function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-live="polite">
      <span className="sr-only">{t('common.loading')}</span>
      <span className="size-8 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden />
    </div>
  );
}

function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="font-display text-3xl">{t('errors.notFound')}</p>
        <a href="#/" className="mt-4 inline-block underline">{t('errors.home')}</a>
      </div>
    </main>
  );
}

export function App() {
  return (
    <AppProvider>
      <HashRouter>
        <SharedParamRedirect />
        <ScrollTop />
        <Shell>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/start" element={<Onboarding />} />
              <Route path="/typ" element={<MyType />} />
              <Route path="/typ/palette" element={<PalettePage />} />
              <Route path="/typ/alle" element={<AllTypes />} />
              <Route path="/typ/info/:id" element={<TypeDetail />} />
              <Route path="/typ/drapieren" element={<Drape />} />
              <Route path="/typ/pass" element={<PassCard />} />
              <Route path="/lernen" element={<Learn />} />
              <Route path="/test" element={<TestStart />} />
              <Route path="/test/selfie" element={<Selfie />} />
              <Route path="/test/quiz" element={<Quiz />} />
              <Route path="/test/ergebnis" element={<Result />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="/outfits" element={<Outfits />} />
              <Route path="/outfits/look/:id" element={<LookDetail />} />
              <Route path="/schrank" element={<Wardrobe />} />
              <Route path="/schrank/neu" element={<ItemEditor />} />
              <Route path="/schrank/:id" element={<ItemEditor />} />
              <Route path="/einkaufen" element={<ShoppingMode />} />
              <Route path="/einstellungen" element={<Settings />} />
              <Route path="/geteilt/:id" element={<Shared />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </Shell>
      </HashRouter>
    </AppProvider>
  );
}
