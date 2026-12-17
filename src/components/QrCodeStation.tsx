import React, { useMemo, useRef, useState } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, Printer } from 'lucide-react';
import type { AssemblyConfig, SchoolRoster } from '../types/attendance';

interface QrCodeStationProps {
  roster: SchoolRoster;
  assembly: AssemblyConfig;
}

export const QrCodeStation: React.FC<QrCodeStationProps> = ({ roster, assembly }) => {
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [copied, setCopied] = useState<boolean>(false);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);

  const levels = useMemo(() => {
    const uniqueLevels = new Set<string>();
    for (const cls of roster.classes) {
      const level = cls.level.match(/\d+/)?.[0] || cls.level.trim();
      if (level) uniqueLevels.add(level);
    }
    return Array.from(uniqueLevels).sort(
      (a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10)
    );
  }, [roster.classes]);

  const selectedLevel = useMemo(
    () => (selectedClassFilter === 'all' ? '' : selectedClassFilter),
    [selectedClassFilter]
  );

  const qrTargetUrl = useMemo(() => {
    const baseUrl = window.location.origin;
    if (!selectedLevel) {
      return baseUrl;
    }
    return `${baseUrl}/?kelas=${encodeURIComponent(selectedLevel)}`;
  }, [selectedLevel]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrTargetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    const suffix = selectedClassFilter === 'all' ? 'semua-kelas' : selectedClassFilter;
    link.download = `qr-assembly-saans-${suffix}.png`;
    link.click();
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Configuration Controls */}
      <aside className="lg:col-span-5 space-y-6 no-print">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-stone-900 text-balance">
              QR Code Presensi Assembly
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              Unduh atau cetak poster QR Code ini untuk dipasang di meja registrasi atau pintu masuk
              lokasi Assembly.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="qr-class-scope"
              className="block text-xs font-semibold text-stone-700"
            >
              Target Tautan QR Code
            </label>
            <select
              id="qr-class-scope"
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              <option value="all">Semua Kelas (QR Utama Sekolah)</option>
              {levels.map((level) => (
                <option key={level} value={level}>
                  Kelas {level}
                </option>
              ))}
            </select>
            <p className="text-xs text-stone-500">
              Pilih satu kelas untuk mendapatkan enam QR per level 1–6. Setelah pemindaian,
              wali murid memilih rombel sendiri.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-stone-700">Tautan Form Kehadiran</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={qrTargetUrl}
                aria-label="Tautan QR Code"
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-mono-tabular text-stone-700"
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Tersalin' : 'Salin'}</span>
              </button>
            </div>
          </div>

          <div className="border-t border-stone-200 pt-5 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Poster QR</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Unduh PNG</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Printable Poster Preview */}
      <section className="lg:col-span-7 flex justify-center">
        <div className="w-full max-w-lg bg-white border border-stone-200 rounded-2xl p-8 sm:p-10 text-center space-y-6 print-only-area">
          <div className="space-y-1.5">
            <p className="font-saans text-4xl text-emerald-800 tracking-tight">SAANS</p>
            <p className="text-sm font-semibold text-stone-700">{roster.schoolName}</p>
          </div>

          <div className="border-t border-b border-stone-200 py-4 space-y-1">
            <h2 className="text-xl font-bold text-stone-900">{assembly.title}</h2>
            <p className="text-xs text-stone-600">
              {assembly.dateLabel} · {assembly.location}
            </p>
            {selectedLevel && (
              <p className="text-sm font-semibold text-emerald-800 pt-1">
                Kelas {selectedLevel}
              </p>
            )}
          </div>

          <div className="flex justify-center py-2">
            <div className="p-5 bg-white border border-stone-200 rounded-2xl inline-block">
              <QRCodeSVG
                value={qrTargetUrl}
                size={220}
                level="H"
                fgColor="#1c1917"
                bgColor="#ffffff"
              />
            </div>
          </div>

          {/* Hidden high-res canvas for PNG export */}
          <div ref={canvasWrapperRef} className="hidden" aria-hidden="true">
            <QRCodeCanvas
              value={qrTargetUrl}
              size={600}
              level="H"
              includeMargin
              fgColor="#1c1917"
              bgColor="#ffffff"
            />
          </div>

          <div className="space-y-2 text-left bg-stone-50 border border-stone-200 rounded-xl p-4">
            <p className="text-xs font-bold text-stone-800">Cara Mengisi Kehadiran:</p>
            <ol className="text-xs text-stone-600 space-y-1">
              <li>1. Arahkan kamera HP / pemindai QR ke kode di atas.</li>
              <li>2. Pilih rombel dan nama siswa ananda.</li>
              <li>3. Konfirmasi kehadiran (Mama, Papa, atau Diwakilkan) lalu kirim.</li>
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
};
