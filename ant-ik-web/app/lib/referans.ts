import { db } from '@/app/lib/db';

/**
 * Benzersiz bir referans kodu üretir (ANTXXXXXX formatında).
 * Veritabanında çakışma olmayana kadar dener.
 */
export async function benzersizReferansKodu(): Promise<string> {
  const harfler = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // okunması zor karakterler (0/O, 1/I) çıkarıldı
  for (let deneme = 0; deneme < 20; deneme++) {
    let kod = 'ANT';
    for (let i = 0; i < 6; i++) kod += harfler[Math.floor(Math.random() * harfler.length)];
    const [rows]: any = await db.query('SELECT id FROM profiles WHERE referans_kodu = ? LIMIT 1', [kod]);
    if (!Array.isArray(rows) || rows.length === 0) return kod;
  }
  // Olası olmayan çakışma durumunda zaman damgalı garanti kod
  return `ANT${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Bir referans koduna karşılık gelen profilin ID'sini döner (yoksa null).
 */
export async function refKoduSahibiId(kod: string | null | undefined): Promise<number | null> {
  const temiz = String(kod || '').trim().toUpperCase();
  if (!temiz) return null;
  const [rows]: any = await db.query('SELECT id FROM profiles WHERE referans_kodu = ? LIMIT 1', [temiz]);
  return rows?.[0]?.id ?? null;
}

/**
 * REFERANS PRİMİ KONTROLÜ
 * Hakedişi onaylanan (muhasebe_onay='onaylandi') bir personel için çalışır.
 * Koşullar:
 *  - Personel sisteme referansla girmiş olmalı (davet_eden_profile_id dolu)
 *  - Daha önce bu personel için prim verilmemiş olmalı (referans_primi_verildi=0)
 *  - Güven endeksi düşmemiş olmalı (>= 100)
 *  - En az 3 başarılı (onaylanmış) işe ulaşmış olmalı
 *  - Davet eden, 3 prim limitine ulaşmamış olmalı
 * Sağlanırsa davet edenin bonus_bakiye havuzuna +250 TL ekler.
 */
export async function referansPrimKontrol(invitedProfileId: number | string) {
  try {
    const [rows]: any = await db.query(
      'SELECT davet_eden_profile_id, referans_primi_verildi, guven_endeksi FROM profiles WHERE id = ?',
      [invitedProfileId]
    );
    const inv = rows?.[0];
    if (!inv) return { awarded: false, reason: 'Profil bulunamadı.' };
    if (!inv.davet_eden_profile_id) return { awarded: false, reason: 'Referansla gelmemiş.' };
    if (Number(inv.referans_primi_verildi) === 1) return { awarded: false, reason: 'Prim daha önce verilmiş.' };
    if (Number(inv.guven_endeksi) < 100) return { awarded: false, reason: 'Güven endeksi düşmüş.' };

    // Başarılı (onaylanmış) iş sayısı
    const [cnt]: any = await db.query(
      "SELECT COUNT(*) AS adet FROM basvurular WHERE profile_id = ? AND status = 'approved' AND muhasebe_onay = 'onaylandi'",
      [invitedProfileId]
    );
    const basariliIs = Number(cnt?.[0]?.adet || 0);
    if (basariliIs < 3) return { awarded: false, reason: `Başarılı iş ${basariliIs}/3.` };

    const inviterId = inv.davet_eden_profile_id;
    const [ip]: any = await db.query('SELECT referans_prim_sayisi FROM profiles WHERE id = ?', [inviterId]);
    const primSayisi = Number(ip?.[0]?.referans_prim_sayisi || 0);

    // Davet eden 3 prim limitine ulaştıysa: bu davetliyi işaretle (tekrar kontrol edilmesin) ama ödeme yapma
    if (primSayisi >= 3) {
      await db.query('UPDATE profiles SET referans_primi_verildi = 1 WHERE id = ?', [invitedProfileId]);
      return { awarded: false, reason: 'Davet eden 3 prim limitine ulaşmış.' };
    }

    // ÖDÜL: Davet edenin havuzuna +250 TL "Referans Primi", sayaç +1, davetli işaretlenir
    await db.query(
      'UPDATE profiles SET bonus_bakiye = bonus_bakiye + 250, referans_prim_sayisi = referans_prim_sayisi + 1 WHERE id = ?',
      [inviterId]
    );
    await db.query('UPDATE profiles SET referans_primi_verildi = 1 WHERE id = ?', [invitedProfileId]);

    return { awarded: true, inviterId, tutar: 250, aciklama: 'Referans Primi', yeniPrimSayisi: primSayisi + 1 };
  } catch (error) {
    console.error('referansPrimKontrol hatası:', error);
    return { awarded: false, reason: 'Hata: ' + String(error) };
  }
}
