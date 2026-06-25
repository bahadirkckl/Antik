'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminRol } from './yetki';

export interface AdminMe {
  id: number;
  role: AdminRol;
  full_name: string;
  rolEtiket: string;
}

/**
 * Oturum açmış admin kullanıcısının rolünü getirir.
 * Oturum yoksa giriş ekranına yönlendirir.
 */
export function useAdminRol() {
  const router = useRouter();
  const [me, setMe] = useState<AdminMe | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let iptal = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        // Oturum yok / yetkisiz / route bulunamadı → giriş ekranına dön.
        // (HTML hata sayfası dönerse res.json() patlamasın diye önce ok kontrolü.)
        if (!res.ok) {
          if (!iptal) router.replace('/');
          return;
        }
        // İçerik JSON değilse güvenle yut (HTML hata sayfası vb.)
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          if (!iptal) router.replace('/');
          return;
        }
        const data = await res.json();
        if (!iptal) setMe(data);
      } catch {
        if (!iptal) router.replace('/');
      } finally {
        if (!iptal) setLoading(false);
      }
    })();
    return () => {
      iptal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { me, rol: me?.role ?? null, loading };
}
