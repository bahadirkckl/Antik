import { db } from './db';

/**
 * Otomatik İptal Zinciri:
 * Bir ilanda Asil (approved) bir kadro boşaldığında, o ilana ait status = 'backup'
 * olan EN ESKİ başvuruyu otomatik olarak status = 'approved' (Asil) durumuna geçirir.
 * Promote edilen başvurunun id'sini döner; yedek yoksa null döner.
 */
export async function yedektenAsilAl(ilan_id: number | string | null | undefined): Promise<number | null> {
  if (!ilan_id) return null;

  const [rows]: any = await db.query(
    `SELECT id FROM basvurular
       WHERE ilan_id = ? AND status = 'backup'
       ORDER BY applied_at ASC, id ASC
       LIMIT 1`,
    [ilan_id]
  );

  const enEskiYedek = rows?.[0];
  if (enEskiYedek?.id) {
    await db.query("UPDATE basvurular SET status = 'approved' WHERE id = ?", [enEskiYedek.id]);
    return enEskiYedek.id;
  }
  return null;
}
