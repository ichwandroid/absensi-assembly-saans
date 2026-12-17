import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { BarChart3, LogIn, LogOut, QrCode } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentCheckInForm } from './components/ParentCheckInForm';
import { QrCodeStation } from './components/QrCodeStation';
import { TeacherRecapDashboard } from './components/TeacherRecapDashboard';
import { fetchSchoolRoster, getAssemblyConfig } from './services/attendanceService';
import type { AssemblyConfig, SchoolRoster } from './types/attendance';

type ActiveView = 'form' | 'recap' | 'qr';
type RouteState = { isAdmin: boolean; view: ActiveView; classId?: string };

function getInitialRouteState(): RouteState {
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('tab');
  const classId = params.get('kelas') || undefined;
  const isAdmin =
    window.location.pathname === '/admin' ||
    window.location.pathname.startsWith('/admin/') ||
    viewParam === 'recap' ||
    viewParam === 'qr';

  if (!isAdmin) {
    return { isAdmin: false, view: 'form', classId };
  }
  if (viewParam === 'recap' || viewParam === 'qr' || viewParam === 'form') {
    return { isAdmin: true, view: viewParam === 'form' ? 'recap' : viewParam, classId };
  }
  return { isAdmin: true, view: 'recap', classId };
}

function AppShell() {
  const initial = getInitialRouteState();
  const [isAdminRoute, setIsAdminRoute] = useState(initial.isAdmin);
  const [activeView, setActiveView] = useState<ActiveView>(initial.view);
  const [initialClassId] = useState<string | undefined>(initial.classId);

  const [roster, setRoster] = useState<SchoolRoster | null>(null);
  const [assembly, setAssembly] = useState<AssemblyConfig | null>(null);
  const [loadingInitial, setLoadingInitial] = useState<boolean>(true);
  const [initError, setInitError] = useState<string>('');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const route = getInitialRouteState();
      setIsAdminRoute(route.isAdmin);
      setActiveView(route.view);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!initial.isAdmin) return;
    const url = new URL(window.location.href);
    if (url.pathname !== '/admin') {
      url.pathname = '/admin';
      if (!url.searchParams.get('tab')) {
        url.searchParams.set('tab', initial.view === 'qr' ? 'qr' : 'recap');
      }
      window.history.replaceState({}, '', url.toString());
    }
  }, [initial.isAdmin, initial.view]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoadingInitial(true);
      setInitError('');
      try {
        const loadedRoster = await fetchSchoolRoster();
        const loadedAssembly = await getAssemblyConfig(
          loadedRoster.defaultAssembly.id,
          loadedRoster.defaultAssembly
        );
        if (!cancelled) {
          setRoster(loadedRoster);
          setAssembly(loadedAssembly);
        }
      } catch (err) {
        if (!cancelled) {
          setInitError(
            err instanceof Error ? err.message : 'Gagal memuat data awal aplikasi.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingInitial(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleNavigate = (view: ActiveView) => {
    setActiveView(view);
    const url = new URL(window.location.href);
    if (view === 'form') {
      setIsAdminRoute(false);
      url.pathname = '/';
      url.searchParams.delete('tab');
    } else {
      setIsAdminRoute(true);
      url.pathname = '/admin';
      url.searchParams.set('tab', view);
    }
    window.history.replaceState({}, '', url.toString());
  };

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google. Coba lagi.'
      );
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    await signOut(auth);
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-stone-200 no-print">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('form');
            }}
            className="font-saans text-2xl sm:text-3xl text-emerald-800 tracking-tight whitespace-nowrap shrink-0"
          >
            SAANS
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          {isAdminRoute ? (
            <nav
              aria-label="Navigasi Admin"
              className="hidden md:flex items-center gap-6 text-sm font-medium"
            >
              <button
                type="button"
                onClick={() => handleNavigate('recap')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'recap'
                    ? 'border-emerald-800 text-stone-900 font-semibold'
                    : 'border-transparent text-stone-600 hover:text-stone-900'
                }`}
              >
                Rekap Guru
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('qr')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeView === 'qr'
                    ? 'border-emerald-800 text-stone-900 font-semibold'
                    : 'border-transparent text-stone-600 hover:text-stone-900'
                }`}
              >
                Kode QR
              </button>
            </nav>
          ) : (
            <nav aria-label="Halaman Wali Murid" className="hidden md:flex items-center">
              <span className="text-sm font-medium text-stone-500">Presensi Wali Murid</span>
            </nav>
          )}

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            {isAdminRoute && user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[38px] px-4 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            ) : isAdminRoute ? (
              <button
                type="button"
                onClick={() => {
                  handleNavigate('recap');
                  void handleSignIn();
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-800 text-xs font-semibold text-white hover:bg-emerald-900 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk Guru</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('recap')}
                className="min-h-[38px] px-4 py-1.5 rounded-lg border border-emerald-800 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
              >
                Masuk Admin
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 ${
          isAdminRoute ? 'pb-24 md:pb-12' : 'pb-12'
        }`}
      >
        {authError && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-3"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError('')}
              className="text-red-800 font-semibold underline shrink-0"
            >
              Tutup
            </button>
          </div>
        )}
        {loadingInitial ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-8 space-y-4">
            <div className="h-7 w-64 bg-stone-100 rounded-lg animate-pulse" />
            <div className="h-4 w-96 max-w-full bg-stone-100 rounded-lg animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <div className="h-24 bg-stone-100 rounded-xl animate-pulse" />
              <div className="h-24 bg-stone-100 rounded-xl animate-pulse" />
              <div className="h-24 bg-stone-100 rounded-xl animate-pulse" />
            </div>
          </div>
        ) : initError || !roster || !assembly ? (
          <div className="bg-white border border-red-200 rounded-2xl p-6 text-sm text-red-900 space-y-3">
            <p className="font-semibold">Gagal Memuat Data Sekolah</p>
            <p className="text-xs text-red-700">{initError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-red-800 text-white text-xs font-semibold"
            >
              Coba Lagi
            </button>
          </div>
        ) : activeView === 'form' ? (
          <ParentCheckInForm
            roster={roster}
            assembly={assembly}
            initialClassId={initialClassId}
          />
        ) : activeView === 'qr' ? (
          <QrCodeStation roster={roster} assembly={assembly} />
        ) : (
          <TeacherRecapDashboard
            roster={roster}
            assembly={assembly}
            onAssemblyUpdated={setAssembly}
            user={user}
            authReady={authReady}
            onSignIn={handleSignIn}
          />
        )}
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block border-t border-stone-200 bg-white no-print">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-stone-500">
          <span>
            <span className="font-saans text-sm text-emerald-800 mr-1.5">SAANS</span>
            Sekolah Alam Anak Saleh · Presensi Wali Murid Assembly
          </span>
        </div>
      </footer>
      {isAdminRoute && (
        <nav
          aria-label="Navigasi Admin Mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-12 bg-white/95 backdrop-blur-sm border-t border-stone-200 grid grid-cols-2 no-print"
        >
          <button
            type="button"
            onClick={() => handleNavigate('recap')}
            className={`flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeView === 'recap' ? 'text-emerald-800 font-semibold' : 'text-stone-500'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Rekap</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('qr')}
            className={`flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeView === 'qr' ? 'text-emerald-800 font-semibold' : 'text-stone-500'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>Kode QR</span>
          </button>
        </nav>
      )}

    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
