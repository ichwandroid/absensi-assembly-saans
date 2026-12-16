import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <p className="font-saans text-2xl text-emerald-800">SAANS</p>
              <h1 className="text-lg font-semibold text-stone-900">
                Terjadi Gangguan Koneksi atau Akses Data
              </h1>
            </div>
            <p className="text-sm text-stone-600 leading-relaxed">
              Aplikasi mendeteksi gangguan saat memproses data Firestore. Silakan muat ulang halaman
              atau periksa izin akses akun Anda.
            </p>
            <pre className="text-xs font-mono-tabular bg-stone-100 text-stone-700 p-3 rounded-xl overflow-x-auto max-h-40">
              {this.state.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-medium hover:bg-emerald-900 transition-colors"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
