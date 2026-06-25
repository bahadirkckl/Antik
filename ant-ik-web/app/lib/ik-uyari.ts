import { db } from '@/app/lib/db';

// =========================================================================
// İK ERKEN UYARI SİSTEMİ
// ik_uyarilari tablosuna otomatik uyarı düşürür. UNIQUE(profile_id, tur, durum)
// sayesinde aynı tür için açık (yeni) tek bir uyarı tutulur (INSERT IGNORE).
// =========================================================================

async function adSoyad(profileId: number): Promise<string> {
  try {
    const [r]: any = await db.query('SELECT first_name, last_name FROM profiles WHERE id = ?', [profileId]);
    const p = r?.[0];
    return p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() : `#${profileId}`;
  } catch {
    return `#${profileId}`;
  }
}

async function uyariEkle(profileId: number, tur: 'guven_dusuk' | 'olumsuz_puan' | 'acil_iptal' | 'gec_bildirim', mesaj: string, deger: number | null) {
  // durum varsayılan 'yeni'; UNIQUE çakışmasında sessizce atlar
  await db.query(
    "INSERT IGNORE INTO ik_uyarilari (profile_id, tur, mesaj, deger, durum) VALUES (?, ?, ?, ?, 'yeni')",
    [profileId, tur, mesaj, deger]
  );
}

// Geç bildirim uyarısını en güncel bilgiyle tazeler (rolling). UNIQUE çakışmasında
// mesaj/değer/tarih güncellenir ve uyarı tekrar 'yeni' durumuna çekilir.
async function uyariTazele(profileId: number, tur: 'gec_bildirim', mesaj: string, deger: number | null) {
  await db.query(
    `INSERT INTO ik_uyarilari (profile_id, tur, mesaj, deger, durum)
       VALUES (?, ?, ?, ?, 'yeni')
     ON DUPLICATE KEY UPDATE mesaj = VALUES(mesaj), deger = VALUES(deger), created_at = NOW()`,
    [profileId, tur, mesaj, deger]
  );
}

// Personel Günaydın/Yoldayım bildirimini süre geçtikten sonra yaptığında İK'ya uyarı düşür
export async function gecBildirimUyari(profileId: number, asama: string, gecDakika: number): Promise<void> {
  try {
    if (!profileId || !Number.isFinite(gecDakika) || gecDakika <= 0) return;
    const isim = await adSoyad(profileId);
    await uyariTazele(
      profileId,
      'gec_bildirim',
      `${isim} — "${asama}" bildirimini ${gecDakika} dk geç yaptı.`,
      gecDakika
    );
  } catch (e) {
    console.error('gecBildirimUyari hatası:', e);
  }
}

// Güven endeksi 75 ve altına düştüğünde İK'ya 'Görüşme Gerekli' alarmı düşür
export async function guvenUyariKontrol(profileId: number): Promise<void> {
  try {
    const [r]: any = await db.query('SELECT guven_endeksi FROM profiles WHERE id = ?', [profileId]);
    const guven = Number(r?.[0]?.guven_endeksi ?? 100);
    if (guven <= 75) {
      const isim = await adSoyad(profileId);
      await uyariEkle(profileId, 'guven_dusuk', `${isim} — Güven puanı ${guven}. Uyarı / Görüşme gerekli.`, guven);
    }
  } catch (e) {
    console.error('guvenUyariKontrol hatası:', e);
  }
}

// Personel toplamda 5+ olumsuz (kotu) puan/not aldıysa İK'ya uyarı düşür
export async function olumsuzPuanKontrol(profileId: number): Promise<void> {
  try {
    const [r]: any = await db.query(
      `SELECT COUNT(*) AS adet FROM basvurular
        WHERE profile_id = ?
          AND (p_kiyafet = 'kotu' OR p_iletisim = 'kotu' OR p_disiplin = 'kotu' OR p_takim = 'kotu')`,
      [profileId]
    );
    const adet = Number(r?.[0]?.adet ?? 0);
    if (adet >= 5) {
      const isim = await adSoyad(profileId);
      await uyariEkle(profileId, 'olumsuz_puan', `${isim} — ${adet} kez olumsuz değerlendirme aldı. İnceleme gerekli.`, adet);
    }
  } catch (e) {
    console.error('olumsuzPuanKontrol hatası:', e);
  }
}

// Acil iptal bildirimi sonrası İK'ya bilgi uyarısı düşür
export async function acilIptalUyari(profileId: number): Promise<void> {
  try {
    const isim = await adSoyad(profileId);
    await uyariEkle(profileId, 'acil_iptal', `${isim} — Göreve son anda acil iptal bildirdi. 48 saat başvuru engeli uygulandı.`, null);
  } catch (e) {
    console.error('acilIptalUyari hatası:', e);
  }
}
