import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

/**
 * E2E testleri canlı MySQL (XAMPP / antik_db) üzerinde çalışır.
 * Tüm test verileri E2E_TAG ile işaretlenir ve teardown'da silinir.
 */
export const E2E_TAG = 'E2E';
export const E2E_EMAIL_DOMAIN = 'e2e.test';

export const pool = mysql.createPool({
  host: process.env.E2E_DB_HOST || 'localhost',
  user: process.env.E2E_DB_USER || 'root',
  password: process.env.E2E_DB_PASS || '',
  database: process.env.E2E_DB_NAME || 'antik_db',
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0,
  charset: 'utf8mb4',
});

export async function q<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}

export async function tek<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}

/** Benzersiz, çakışmayan telefon numarası (15 hane sınırı içinde, 0 ile başlamaz). */
export function benzersizTelefon(): string {
  const ek = String(Date.now()).slice(-7) + String(Math.floor(Math.random() * 900) + 100);
  return ('5' + ek).slice(0, 15);
}

export function benzersizEmail(prefix = 'aday'): string {
  return `${E2E_TAG.toLowerCase()}_${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}@${E2E_EMAIL_DOMAIN}`;
}

/** Benzersiz 11 haneli T.C. (tc_identity UNIQUE çakışmasını önler). */
export function benzersizTc(): string {
  return ('1' + String(Date.now()).slice(-7) + String(Math.floor(Math.random() * 900) + 100)).slice(0, 11);
}

/** Aktif (onaylı) bir saha personeli oluşturur — vardiya/kadro testleri için hızlı kurulum. */
export async function aktifPersonelYarat(opts: { ad?: string; badge?: string; sifre?: string } = {}) {
  const ad = opts.ad || `${E2E_TAG} Personel`;
  const telefon = benzersizTelefon();
  const email = benzersizEmail('staff');
  const sifre = opts.sifre || 'Test1234';
  const hash = await bcrypt.hash(sifre, 10);
  const res: any = await pool.query(
    `INSERT INTO profiles (first_name, last_name, phone_number, email, password, role, badge_type, kayit_durumu, guven_endeksi)
     VALUES (?, ?, ?, ?, ?, 'staff', ?, 'aktif', 100)`,
    [ad, 'Test', telefon, email, hash, opts.badge || 'Elmas']
  );
  return { id: Number(res[0].insertId), telefon, email, sifre, ad };
}

/** Sabit test admin kimlik bilgileri (global-setup tarafından seed edilir). */
export const ADMIN_CREDS = {
  phone: '5990000001',
  email: `${E2E_TAG.toLowerCase()}_admin@${E2E_EMAIL_DOMAIN}`,
  sifre: 'AdminE2E!234',
};

/** Test admin (rol=admin) kullanıcısını seed eder; varsa şifresini günceller. */
export async function adminSeed() {
  const { phone, email, sifre } = ADMIN_CREDS;
  const hash = await bcrypt.hash(sifre, 10);
  const mevcut = await tek<{ id: number }>('SELECT id FROM admin_users WHERE email = ?', [email]);
  if (mevcut) {
    await pool.query('UPDATE admin_users SET password = ?, role = ? WHERE id = ?', [hash, 'admin', mevcut.id]);
    return { id: mevcut.id, phone, email, sifre };
  }
  const res: any = await pool.query(
    `INSERT INTO admin_users (full_name, email, phone_number, password, role) VALUES (?, ?, ?, ?, 'admin')`,
    [`${E2E_TAG} Admin`, email, phone, hash]
  );
  return { id: Number(res[0].insertId), phone, email, sifre };
}

/** Tüm E2E test verisini temizler (FK sırasına dikkat ederek). */
export async function tumE2eTemizle() {
  const calistir = async (sql: string, params: any[] = []) => {
    try { await pool.query(sql, params); } catch (e) { /* yut: kalıntı temizliğinde hata kritik değil */ }
  };

  // 1) Çocuk tablolar
  await calistir(
    `DELETE m FROM saha_masraflari m
       LEFT JOIN profiles p ON p.id = m.profile_id
       LEFT JOIN ilanlar i ON i.id = m.ilan_id
      WHERE m.aciklama LIKE ? OR p.email LIKE ? OR i.title LIKE ?`,
    [`${E2E_TAG}%`, `%@${E2E_EMAIL_DOMAIN}`, `${E2E_TAG}%`]
  );
  await calistir(
    `DELETE b FROM basvurular b
       LEFT JOIN profiles p ON p.id = b.profile_id
       LEFT JOIN ilanlar i ON i.id = b.ilan_id
      WHERE p.email LIKE ? OR i.title LIKE ?`,
    [`%@${E2E_EMAIL_DOMAIN}`, `${E2E_TAG}%`]
  );
  await calistir(
    `DELETE v FROM ilan_vardiyalari v JOIN ilanlar i ON i.id = v.ilan_id WHERE i.title LIKE ?`,
    [`${E2E_TAG}%`]
  );
  // 2) Ana tablolar
  await calistir(`DELETE FROM ilanlar WHERE title LIKE ?`, [`${E2E_TAG}%`]);
  await calistir(`DELETE FROM profiles WHERE email LIKE ?`, [`%@${E2E_EMAIL_DOMAIN}`]);
  await calistir(`DELETE FROM projeler WHERE proje_adi LIKE ?`, [`${E2E_TAG}%`]);
  await calistir(`DELETE FROM admin_users WHERE email LIKE ?`, [`%@${E2E_EMAIL_DOMAIN}`]);
}

export async function kapat() {
  await pool.end();
}
