import { NextResponse } from 'next/server';
import { db } from '../../lib/db';
import { yedektenAsilAl } from '../../lib/yedek';
import { acilIptalUyari, guvenUyariKontrol } from '../../lib/ik-uyari';

/**
 * Acil İptal API
 * POST: Personel sahadan/görevden acil çekilme bildirir.
 *   -> basvurular.status = 'iptal', saha_durumu = 'Acil İptal'
 *   -> Asil (approved) kadro boşaldıysa en eski yedeği otomatik asile yükseltir.
 * GET: Web Saha Operasyon sayfasındaki kırmızı flaşörlü "Acil İptaller" alarmı için
 *   son 24 saat içindeki acil iptalleri listeler.
 */

export async function GET() {
  try {
    const [rows]: any = await db.query(
      `SELECT
          b.id,
          b.ilan_id,
          b.updated_at,
          TIME_FORMAT(b.updated_at, '%H:%i') AS iptal_saati,
          CONCAT(p.first_name, ' ', p.last_name) AS ad_soyad,
          p.phone_number AS telefon,
          p.badge_type AS rozet,
          i.title AS etkinlik_adi,
          i.venue AS mekan
       FROM basvurular b
       LEFT JOIN profiles p ON p.id = b.profile_id
       LEFT JOIN ilanlar i ON i.id = b.ilan_id
       WHERE b.status = 'iptal'
         AND b.updated_at >= (NOW() - INTERVAL 24 HOUR)
       ORDER BY b.updated_at DESC`
    );

    return NextResponse.json({ iptaller: rows ?? [], adet: rows?.length ?? 0 });
  } catch (error) {
    return NextResponse.json({ iptaller: [], adet: 0, error: 'Listelenemedi' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const basvuruId = body.basvuru_id ?? body.basvuruId ?? body.id;

    if (!basvuruId) {
      return NextResponse.json({ error: 'basvuru_id zorunludur' }, { status: 400 });
    }

    const [rows]: any = await db.query(
      'SELECT status, ilan_id, profile_id FROM basvurular WHERE id = ?',
      [basvuruId]
    );
    const eski = rows?.[0];
    if (!eski) {
      return NextResponse.json({ error: 'Başvuru bulunamadı' }, { status: 404 });
    }

    await db.query(
      "UPDATE basvurular SET status = 'iptal', saha_durumu = 'Acil İptal' WHERE id = ?",
      [basvuruId]
    );

    // 48 SAATLİK BAŞVURU ENGELİ + güven düşüşü (DB seviyesinde işaretlenir)
    if (eski.profile_id) {
      await db.query(
        'UPDATE profiles SET son_acil_iptal = NOW(), guven_endeksi = GREATEST(guven_endeksi - 10, 0) WHERE id = ?',
        [eski.profile_id]
      );
      // İK uyarıları (acil iptal bilgisi + güven düşükse görüşme alarmı)
      await acilIptalUyari(eski.profile_id);
      await guvenUyariKontrol(eski.profile_id);
    }

    // Asil bir personel çekildiyse en eski yedeği otomatik asile yükselt
    let yedektenAsil: number | null = null;
    if (eski.status === 'approved') {
      yedektenAsil = await yedektenAsilAl(eski.ilan_id);
    }

    return NextResponse.json({
      success: true,
      message: 'Acil iptal bildirildi. Yönetici anlık olarak bilgilendirildi.',
      yedektenAsil,
    });
  } catch (error) {
    return NextResponse.json({ error: 'İptal bildirilemedi' }, { status: 500 });
  }
}
