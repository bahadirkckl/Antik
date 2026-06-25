import { db } from '@/app/lib/db';
import { guvenUyariKontrol } from '@/app/lib/ik-uyari';

/**
 * GEÇ KALMA OTOMASYONU
 * İşin başlama saati (event_date + hours_interval'in başlangıç saati) geçtiği halde
 * 'alandayim_time' alanı boş olan onaylı (approved) personellerin guven_endeksi'nden
 * otomatik 5 puan düşer. Tekrar cezalandırmayı önlemek için 'gec_kalma_cezasi' bayrağı
 * kullanılır. Güven endeksi 0'ın altına düşmez.
 *
 * @returns Cezalandırılan personel sayısı
 */
export async function gecKalmaTara(): Promise<number> {
  try {
    const [adaylar]: any = await db.query(
      `SELECT b.id AS basvuru_id, b.profile_id
         FROM basvurular b
         JOIN ilanlar i ON b.ilan_id = i.id
        WHERE b.status = 'approved'
          AND (b.alandayim_time IS NULL OR b.alandayim_time = '')
          AND b.gec_kalma_cezasi = 0
          AND STR_TO_DATE(
                CONCAT(DATE(i.event_date), ' ', TRIM(SUBSTRING_INDEX(i.hours_interval, '-', 1))),
                '%Y-%m-%d %H:%i'
              ) < NOW()`
    );

    const liste = Array.isArray(adaylar) ? adaylar : [];
    for (const a of liste) {
      await db.query('UPDATE profiles SET guven_endeksi = GREATEST(guven_endeksi - 5, 0) WHERE id = ?', [a.profile_id]);
      await db.query('UPDATE basvurular SET gec_kalma_cezasi = 1 WHERE id = ?', [a.basvuru_id]);
      // Güven 75 altına düştüyse İK alarmı
      await guvenUyariKontrol(a.profile_id);
    }
    return liste.length;
  } catch (error) {
    console.error('gecKalmaTara hatası:', error);
    return 0;
  }
}
