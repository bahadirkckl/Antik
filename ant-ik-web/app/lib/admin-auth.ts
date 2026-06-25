import { NextResponse } from 'next/server';
import { db } from './db';
import { AdminRol, YetkiAlan, yazabilir } from './yetki';

export const ADMIN_COOKIE = 'ant_admin';
export const STAFF_COOKIE = 'ant_staff';
// Projeye özel dinamik süpervizör oturumu: ilgili ilan id'sini taşır.
export const SPV_COOKIE = 'ant_spv';

// Mobil (personel/süpervizör) oturumunda giriş yapan profil id'sini cookie'den çözer.
export function staffIdFromRequest(request: Request): string | null {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)ant_staff=([^;]+)/);
  if (!m) return null;
  const id = decodeURIComponent(m[1]);
  return /^\d+$/.test(id) ? id : null;
}

// Dinamik süpervizör oturumunda erişilen ilan (etkinlik) id'sini cookie'den çözer.
export function spvIlanFromRequest(request: Request): string | null {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)ant_spv=([^;]+)/);
  if (!m) return null;
  const id = decodeURIComponent(m[1]);
  return /^\d+$/.test(id) ? id : null;
}

export interface AdminUser {
  id: number;
  role: AdminRol;
  full_name: string;
}

// İstek başlığındaki cookie'den oturum açmış admin kullanıcısını çözer.
export async function adminFromRequest(request: Request): Promise<AdminUser | null> {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)ant_admin=([^;]+)/);
  if (!m) return null;

  const id = decodeURIComponent(m[1]);
  if (!id || !/^\d+$/.test(id)) return null;

  try {
    const [rows]: any = await db.query(
      'SELECT id, role, full_name FROM admin_users WHERE id = ?',
      [id]
    );
    const u = rows?.[0];
    if (!u) return null;
    return { id: u.id, role: u.role as AdminRol, full_name: u.full_name };
  } catch {
    return null;
  }
}

/**
 * Route handler'larda yazma yetkisini zorunlu kılar.
 * Yetki varsa { user } döner; yoksa { error: NextResponse(403/401) } döner.
 */
export async function yetkiZorunlu(
  request: Request,
  alan: YetkiAlan
): Promise<{ user: AdminUser; error: null } | { user: null; error: NextResponse }> {
  const user = await adminFromRequest(request);
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: 'Oturum bulunamadı. Lütfen giriş yapın.' }, { status: 401 }),
    };
  }
  if (!yazabilir(user.role, alan)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: 'Bu işlem için yetkiniz bulunmuyor.', rol: user.role, alan },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

/**
 * Paylaşılan uçlar için (örn. /api/puanlama hem mobil SPV hem admin paneli kullanır):
 * - Admin cookie'si YOKSA (mobil bağlam) izin verir.
 * - Admin cookie'si VARSA ilgili alanda yazma yetkisi şarttır, yoksa 403.
 */
export async function adminVarsaYetkiZorunlu(
  request: Request,
  alan: YetkiAlan
): Promise<NextResponse | null> {
  const user = await adminFromRequest(request);
  if (!user) return null; // mobil/oturumsuz bağlam — engelleme
  if (!yazabilir(user.role, alan)) {
    return NextResponse.json(
      { error: 'Bu işlem için yetkiniz bulunmuyor.', rol: user.role, alan },
      { status: 403 }
    );
  }
  return null;
}
