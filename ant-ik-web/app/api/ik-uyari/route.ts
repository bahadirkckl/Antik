import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { yetkiZorunlu } from '@/app/lib/admin-auth';

// =========================================================================
// İK ERKEN UYARI PANELİ (İK + Admin)
// GET: Açık (yeni/goruldu) uyarıları listeler.
// PUT: Uyarı durumunu günceller (goruldu / cozuldu).
// =========================================================================

export async function GET(request: Request) {
  try {
    const yetki = await yetkiZorunlu(request, 'personel');
    if (yetki.error) return yetki.error;

    const { searchParams } = new URL(request.url);
    const durum = searchParams.get('durum') || 'acik'; // acik = yeni + goruldu

    // NOT: 'gec_bildirim' (geç kalma alarmı) artık İK panelinde DEĞİL, doğrudan
    // Web → Saha Operasyon ekranında canlı flaşör uyarılarıyla yönetilir.
    let whereSql = "WHERE u.durum IN ('yeni','goruldu') AND u.tur <> 'gec_bildirim'";
    const params: any[] = [];
    if (['yeni', 'goruldu', 'cozuldu'].includes(durum)) {
      whereSql = "WHERE u.durum = ? AND u.tur <> 'gec_bildirim'";
      params.push(durum);
    }

    const [rows]: any = await db.query(
      `SELECT u.id, u.profile_id, u.tur, u.mesaj, u.deger, u.durum,
              DATE_FORMAT(u.created_at, '%Y-%m-%d %H:%i') AS tarih,
              p.phone_number AS telefon, p.guven_endeksi AS guven, p.badge_type AS rozet
         FROM ik_uyarilari u
         LEFT JOIN profiles p ON p.id = u.profile_id
         ${whereSql}
         ORDER BY (u.durum = 'yeni') DESC, u.created_at DESC`,
      params
    );

    const [sayi]: any = await db.query("SELECT COUNT(*) AS yeni FROM ik_uyarilari WHERE durum = 'yeni'");

    return NextResponse.json({ uyarilar: Array.isArray(rows) ? rows : [], yeniSayi: Number(sayi?.[0]?.yeni ?? 0) });
  } catch (error) {
    console.error('İK uyarı GET hatası:', error);
    return NextResponse.json({ uyarilar: [], yeniSayi: 0, error: 'Listelenemedi.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const yetki = await yetkiZorunlu(request, 'personel');
    if (yetki.error) return yetki.error;

    const body = await request.json();
    const id = body.id ?? body.uyari_id;
    const durum = String(body.durum ?? '');
    if (!id || !['goruldu', 'cozuldu'].includes(durum)) {
      return NextResponse.json({ error: 'id ve geçerli durum zorunludur.' }, { status: 400 });
    }
    await db.query('UPDATE ik_uyarilari SET durum = ? WHERE id = ?', [durum, id]);
    return NextResponse.json({ success: true, durum });
  } catch (error) {
    console.error('İK uyarı PUT hatası:', error);
    return NextResponse.json({ error: 'Güncellenemedi.' }, { status: 500 });
  }
}
