'use client';

import { usePathname, useRouter } from 'next/navigation';
import { gorunurMenu } from '../lib/yetki';
import { useAdminRol } from '../lib/useAdminRol';

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { me, rol, loading } = useAdminRol();

  // Role göre filtrelenmiş menü öğeleri (oturum yüklenene kadar boş)
  const menuItems = loading || !rol ? [] : gorunurMenu(rol);

  const cikisYap = async () => {
    if (!confirm('Oturumu kapatmak istediğinize emin misiniz?')) return;
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* yine de yönlendir */
    }
    router.replace('/');
  };

  return (
    <aside className="w-64 bg-[#1C2027] border-r border-[#2A2F38] p-6 flex flex-col justify-between h-screen sticky top-0">
      <div className="space-y-8">
        <div className="flex items-center space-x-2">
          <span className="text-xl font-bold tracking-widest text-white">ANT <span className="text-[#A61F24]">İK</span></span>
          <span className="text-[10px] bg-[#2E333D] text-gray-400 px-2 py-0.5 rounded border border-[#363C47]">KOKPİT</span>
        </div>

        <nav className="space-y-2">
          {loading ? (
            <p className="text-xs text-gray-600 px-4">Menü yükleniyor...</p>
          ) : (
            menuItems.map((item) => {
              const isActive = pathname === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => router.push(item.path)}
                  className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-[#262B33] text-white border border-[#363C47]'
                      : 'text-gray-400 hover:text-white hover:bg-[#23272F]'
                  }`}
                >
                  <span>{item.icon}</span> <span>{item.label}</span>
                </button>
              );
            })
          )}
        </nav>
      </div>

      <div className="border-t border-[#2A2F38] pt-4 space-y-3">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-full bg-[#A61F24] flex items-center justify-center font-bold text-sm text-white">
            {me?.full_name?.[0] || 'A'}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{me?.full_name || '—'}</p>
            <p className="text-xs text-gray-500 truncate">{me?.rolEtiket || 'Yetkili'}</p>
          </div>
        </div>
        <button
          onClick={cikisYap}
          className="w-full text-xs font-semibold text-red-400 bg-red-600/10 hover:bg-red-600/20 border border-red-600/30 py-2 rounded-lg transition-all"
        >
          🚪 Çıkış Yap
        </button>
      </div>
    </aside>
  );
}
