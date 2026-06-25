'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useAdminRol } from '../lib/useAdminRol';
import { pathErisebilir } from '../lib/yetki';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { loading, rol } = useAdminRol();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#15181E] flex items-center justify-center text-sm text-gray-500">
        Yetki doğrulanıyor...
      </div>
    );
  }

  // Oturum var ama bu sayfaya erişim yetkisi yoksa 403
  if (rol && !pathErisebilir(rol, pathname)) {
    return (
      <div className="min-h-screen bg-[#15181E] flex items-center justify-center px-6">
        <div className="max-w-md w-full bg-[#1C2027] border border-red-500/30 rounded-2xl p-8 text-center">
          <div className="text-4xl mb-3">🔒</div>
          <h1 className="text-lg font-bold text-white">403 — Erişim Engellendi</h1>
          <p className="text-sm text-gray-400 mt-2">
            Bu sayfayı görüntüleme yetkiniz bulunmuyor. Rolünüz: <span className="text-gray-200 font-semibold">{rol}</span>
          </p>
          <button
            onClick={() => router.replace('/dashboard')}
            className="mt-5 bg-[#A61F24] hover:bg-[#8c1a1f] text-white text-sm font-bold px-5 py-2.5 rounded-xl transition-all"
          >
            Proje Merkezine Dön
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
