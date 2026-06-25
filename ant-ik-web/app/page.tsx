'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  // 'staff' (Personel) veya 'admin' (Yönetim) giriş sekmelerini tutar
  const [activeTab, setActiveTab] = useState<'staff' | 'admin'>('staff');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (!phone || !password) {
      setError('Lütfen tüm alanları doldurun.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone_number: phone,
          password: password,
          account_type: activeTab === 'admin' ? 'admin' : 'staff'
        })
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Giriş başarısız.');
        setLoading(false);
        return;
      }

      // Yönetim girişi: admin_users üzerinden gelen rol (admin/projeci/finans/ik)
      if (activeTab === 'admin') {
        router.push('/dashboard');
      } else {
        // Personel girişi: yalnızca profiles staff/supervizor hesapları
        if (data.user.role === 'admin') {
          setError('Bu numara yönetici hesabıdır, Yönetim Girişi sekmesini kullanın!');
          setLoading(false);
          return;
        }
        router.push('/mobile');
      }

    } catch (err) {
      console.error(err);
      setError('Sunucuya bağlanırken bir hata oluştu.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] flex flex-col justify-center items-center px-4 py-10 overflow-y-auto">
      <div className="w-full max-w-md bg-[#121214] border border-[#27272a] rounded-2xl p-8 shadow-2xl transition-all relative z-10">
        
        {/* Logo ve Başlık */}
        <div className="text-center mb-6">
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            ANT <span className="text-[#ef4444]">İK</span>
          </h1>
          <p className="text-xs text-gray-400 mt-2">Saha Operasyon ve Personel Yönetim Platformu</p>
        </div>

        {/* Seçenek Sekmeleri (Personel / Yönetim) */}
        <div className="flex bg-[#18181b] p-1 rounded-xl border border-[#27272a] mb-6">
          <button
            type="button"
            onClick={() => { setActiveTab('staff'); setError(''); }}
            className={`flex-1 text-center py-2.5 rounded-lg text-xs font-bold tracking-wider uppercase transition-all ${
              activeTab === 'staff'
                ? 'bg-[#ef4444] text-white shadow-lg shadow-red-500/10'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            🏃‍♂️ Personel Girişi
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('admin'); setError(''); }}
            className={`flex-1 text-center py-2.5 rounded-lg text-xs font-bold tracking-wider uppercase transition-all ${
              activeTab === 'admin'
                ? 'bg-[#ef4444] text-white shadow-lg shadow-red-500/10'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            💼 Yönetim Girişi
          </button>
        </div>

        {/* Hata Mesajı */}
        {error && (
          <div className="mb-4 p-3 bg-red-950/40 border border-red-500/50 text-red-400 rounded-lg text-sm text-center">
            ⚠️ {error}
          </div>
        )}

        {/* Giriş Formu */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">
              Telefon Numarası
            </label>
            <input
              type="text"
              placeholder="05XX XXX XX XX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-[#18181b] border border-[#27272a] focus:border-[#ef4444] rounded-xl px-4 py-3 text-sm text-white outline-none transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">
              Şifre
            </label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#18181b] border border-[#27272a] focus:border-[#ef4444] rounded-xl px-4 py-3 text-sm text-white outline-none transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#ef4444] hover:bg-red-600 disabled:bg-red-800 text-white font-bold py-3 px-4 rounded-xl text-sm transition-all shadow-lg shadow-red-500/10 mt-2"
          >
            {loading ? 'Giriş Yapılıyor...' : `${activeTab === 'staff' ? 'Personel' : 'Yönetim'} Girişi Yap`}
          </button>
        </form>

        {activeTab === 'staff' && (
          <div className="mt-6">
            <div className="flex items-center gap-3 mb-4">
              <span className="h-px flex-1 bg-[#27272a]" />
              <span className="text-[10px] uppercase tracking-wider text-gray-500">Henüz üye değil misiniz?</span>
              <span className="h-px flex-1 bg-[#27272a]" />
            </div>
            <button
              type="button"
              onClick={() => router.push('/kayit')}
              className="relative z-20 w-full bg-[#18181b] hover:bg-[#1f1f23] active:bg-[#1f1f23] border border-[#ef4444]/40 hover:border-[#ef4444] text-[#ef4444] font-bold py-4 px-4 rounded-xl text-sm transition-all cursor-pointer touch-manipulation pointer-events-auto select-none"
            >
              📝 Aday Olarak Başvur / Kayıt Ol
            </button>
          </div>
        )}

      </div>
    </div>
  );
}