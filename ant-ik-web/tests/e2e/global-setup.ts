import { adminSeed, tumE2eTemizle, pool } from './helpers/db';

/**
 * Test çalışmadan önce:
 *  - Veritabanı erişilebilir mi kontrol et (XAMPP MySQL açık olmalı).
 *  - Önceki çalışmalardan kalan E2E verilerini temizle.
 *  - Sabit test admin (rol=admin) kullanıcısını seed et.
 */
export default async function globalSetup() {
  try {
    await pool.query('SELECT 1');
  } catch (e) {
    throw new Error(
      'MySQL bağlantısı kurulamadı. XAMPP MySQL servisinin çalıştığından emin olun (antik_db). Hata: ' + String(e)
    );
  }

  await tumE2eTemizle();
  const admin = await adminSeed();
  console.log(`\n[E2E] Hazırlık tamam · test admin: ${admin.email}\n`);
}
