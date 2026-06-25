import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';

// =========================================================================
// AYIN ELEMANI ALGORİTMASI (ADMIN)
// GET : İçinde bulunulan ay boyunca (etkinlik tarihi bu ayda olan) onaylı
//       işlerden is_net_puan toplamı en yüksek personeli ve sıralamayı getirir.
// POST: İK kazananı onayladığında personelin bonus bakiyesine ödülü ekler ve
//       ayin_elemanı_sayisi alanını 1 artırır.
// =========================================================================

export async function GET() {
  try {
    const [rows]: any = await db.query(
      `SELECT
         b.profile_id,
         p.first_name,
         p.last_name,
         p.badge_type                      AS rozet,
         p.\`ayin_elemanı_sayisi\`           AS ayin_elemani_sayisi,
         SUM(b.is_net_puan)                AS toplam_puan,
         COUNT(*)                          AS is_sayisi,
         COALESCE(SUM(b.onaylanan_saat),0) AS toplam_saat
       FROM basvurular b
       JOIN profiles p ON b.profile_id = p.id
       JOIN ilanlar  i ON b.ilan_id    = i.id
       WHERE b.status = 'approved'
         AND YEAR(i.event_date)  = YEAR(CURDATE())
         AND MONTH(i.event_date) = MONTH(CURDATE())
       GROUP BY b.profile_id
       ORDER BY toplam_puan DESC, is_sayisi DESC
       LIMIT 20`
    );

    const liste = (Array.isArray(rows) ? rows : []).map((r: any, idx: number) => ({
      sira: idx + 1,
      profile_id: r?.profile_id,
      adSoyad: `${r?.first_name || ''} ${r?.last_name || ''}`.trim() || 'İsimsiz Personel',
      rozet: r?.rozet || 'Bronz',
      toplam_puan: Number(r?.toplam_puan) || 0,
      is_sayisi: Number(r?.is_sayisi) || 0,
      toplam_saat: Number(r?.toplam_saat) || 0,
      ayin_elemani_sayisi: Number(r?.ayin_elemani_sayisi) || 0,
    }));

    const aylar = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const now = new Date();

    return NextResponse.json(
      { ay: `${aylar[now.getMonth()]} ${now.getFullYear()}`, kazanan: liste[0] ?? null, siralama: liste },
      { status: 200 }
    );
  } catch (error) {
    console.error('Ayın elemanı GET hatası:', error);
    return NextResponse.json({ error: 'Ayın elemanı listesi alınamadı.', detay: String(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const profile_id = body.profile_id ?? body.profileId;
    // İK farklı bir bonus girmezse varsayılan ödül 1000 ₺
    const bonus = Number(body.bonus ?? body.bonus_tutari ?? 1000);

    if (!profile_id) {
      return NextResponse.json({ error: 'profile_id zorunludur.' }, { status: 400 });
    }
    if (!Number.isFinite(bonus) || bonus <= 0) {
      return NextResponse.json({ error: 'Geçerli bir bonus tutarı giriniz.' }, { status: 400 });
    }

    // Bonusu bakiyeye ekle ve ayın elemanı sayacını 1 artır
    await db.query(
      'UPDATE profiles SET bonus_bakiye = bonus_bakiye + ?, `ayin_elemanı_sayisi` = `ayin_elemanı_sayisi` + 1 WHERE id = ?',
      [bonus, profile_id]
    );

    const [yeni]: any = await db.query(
      'SELECT bonus_bakiye, `ayin_elemanı_sayisi` AS ayin_elemani_sayisi FROM profiles WHERE id = ?',
      [profile_id]
    );

    return NextResponse.json(
      {
        success: true,
        message: `Ayın elemanı ödülü uygulandı (+${bonus} ₺ bonus).`,
        profile_id,
        bonus,
        bonus_bakiye: Number(yeni?.[0]?.bonus_bakiye) || 0,
        ayin_elemani_sayisi: Number(yeni?.[0]?.ayin_elemani_sayisi) || 0,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Ayın elemanı POST hatası:', error);
    return NextResponse.json({ error: 'Ödül uygulanamadı.', detay: String(error) }, { status: 500 });
  }
}
