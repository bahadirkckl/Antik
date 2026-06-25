import { tumE2eTemizle, kapat } from './helpers/db';

/** Test sonrası tüm E2E verilerini (aday, ilan, vardiya, başvuru, proje, masraf, admin) temizler. */
export default async function globalTeardown() {
  try {
    await tumE2eTemizle();
    console.log('\n[E2E] Temizlik tamam — test verileri silindi.\n');
  } finally {
    await kapat();
  }
}
