// =========================================================================
// ROL BAZLI YETKİLENDİRME (RBAC) — Saf izin matrisi
// Hem client (Sidebar, sayfalar) hem server (route handlers) tarafından
// kullanılabilir; bu dosya yalnızca saf fonksiyon/sabit içerir.
// =========================================================================

export type AdminRol = 'admin' | 'projeci' | 'finans' | 'ik';

// Dashboard sayfa yolları (anahtar -> path)
export const SAYFA_YOLLARI = {
  dashboard: '/dashboard',
  etkinlik: '/dashboard/etkinlik',
  personel: '/dashboard/personel',
  aday: '/dashboard/aday',
  operasyon: '/dashboard/operasyon',
  finans: '/dashboard/finans',
} as const;

export type SayfaAnahtar = keyof typeof SAYFA_YOLLARI;

// Yazma (ekle/sil/değiştir) yetki alanları
export type YetkiAlan =
  | 'proje'        // projeler oluşturma (Proje Merkezi)
  | 'etkinlik'     // ilan oluşturma/düzenleme (Etkinlik Yönetimi)
  | 'operasyon'    // puanlama, yönetici notu, whatsapp linki
  | 'hakedis'      // muhasebe/hakediş onayı (Finans işi)
  | 'personel';    // yeni personel ekleme / havuz düzenleme

// Her rolün ERİŞEBİLECEĞİ sayfalar
const SAYFA_ERISIM: Record<AdminRol, SayfaAnahtar[]> = {
  admin: ['dashboard', 'etkinlik', 'personel', 'aday', 'operasyon', 'finans'],
  projeci: ['dashboard', 'etkinlik', 'personel', 'operasyon'],
  // Aday Personel Yönetimi yalnızca İK ve Admin'e açık
  ik: ['dashboard', 'etkinlik', 'personel', 'aday', 'operasyon'],
  // Finans tüm sayfaları görüntüleyebilir (finans dışı sayfalarda salt-okunur)
  finans: ['dashboard', 'etkinlik', 'personel', 'operasyon', 'finans'],
};

// Her rolün YAZMA yetkisi olan alanlar
const YAZMA_IZIN: Record<AdminRol, YetkiAlan[]> = {
  admin: ['proje', 'etkinlik', 'operasyon', 'hakedis', 'personel'],
  projeci: ['proje', 'etkinlik', 'operasyon'], // personel EKLEME yok, hakediş yok
  ik: ['proje', 'etkinlik', 'operasyon', 'personel'], // hakediş yok, finans yok
  finans: ['hakedis'], // yalnızca finans/hakediş; diğer her şey salt-okunur
};

// Sol menüde gösterilecek sıralı öğeler
export const MENU_OGELERI: { anahtar: SayfaAnahtar; path: string; label: string; icon: string }[] = [
  { anahtar: 'dashboard', path: SAYFA_YOLLARI.dashboard, label: 'Proje Merkezi', icon: '⚡' },
  { anahtar: 'etkinlik', path: SAYFA_YOLLARI.etkinlik, label: 'Etkinlik Yönetimi', icon: '📅' },
  { anahtar: 'personel', path: SAYFA_YOLLARI.personel, label: 'Personel Havuzu', icon: '👥' },
  { anahtar: 'aday', path: SAYFA_YOLLARI.aday, label: 'Aday Personel', icon: '🆕' },
  { anahtar: 'operasyon', path: SAYFA_YOLLARI.operasyon, label: 'Saha Operasyon', icon: '⏱️' },
  { anahtar: 'finans', path: SAYFA_YOLLARI.finans, label: 'Finans & Hakediş', icon: '💰' },
];

export const ROL_ETIKET: Record<AdminRol, string> = {
  admin: 'Sistem Yöneticisi',
  projeci: 'Proje Sorumlusu',
  finans: 'Finans Sorumlusu',
  ik: 'İK Sorumlusu',
};

function gecerliRol(rol: unknown): AdminRol | null {
  return rol === 'admin' || rol === 'projeci' || rol === 'finans' || rol === 'ik' ? rol : null;
}

// Rol bir sayfaya erişebilir mi?
export function sayfaErisebilir(rol: unknown, anahtar: SayfaAnahtar): boolean {
  const r = gecerliRol(rol);
  if (!r) return false;
  return SAYFA_ERISIM[r].includes(anahtar);
}

// Path'e göre sayfa erişim kontrolü
export function pathErisebilir(rol: unknown, path: string): boolean {
  const giris = (Object.entries(SAYFA_YOLLARI) as [SayfaAnahtar, string][])
    .filter(([, p]) => path === p || path.startsWith(p + '/'))
    // En uzun eşleşen path'i seç (örn /dashboard/finans, /dashboard'dan önce)
    .sort((a, b) => b[1].length - a[1].length)[0];
  if (!giris) return false;
  return sayfaErisebilir(rol, giris[0]);
}

// Rol bir alanda yazma (ekle/sil/değiştir) yapabilir mi?
export function yazabilir(rol: unknown, alan: YetkiAlan): boolean {
  const r = gecerliRol(rol);
  if (!r) return false;
  return YAZMA_IZIN[r].includes(alan);
}

// Menüde gösterilecek öğeler (role göre filtrelenmiş)
export function gorunurMenu(rol: unknown) {
  return MENU_OGELERI.filter((m) => sayfaErisebilir(rol, m.anahtar));
}
