import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { gecKalmaTara } from '@/app/lib/guven';
import { guvenUyariKontrol } from '@/app/lib/ik-uyari';

// =========================================================================
// GÜVEN ENDEKSİ OTOMASYONLARI
// =========================================================================

// -------------------------------------------------------------------------
// POST: GEÇ KALMA TARAMASI (manuel tetikleme)
// İşin başlama saati geçtiği halde 'alandayim_time' boş olan onaylı personellerden
// guven_endeksi'nden -5 puan düşer. (Detay mantık app/lib/guven.ts içindedir.)
// -------------------------------------------------------------------------
export async function POST() {
  try {
    const cezalandirilan = await gecKalmaTara();
    return NextResponse.json({ success: true, cezalandirilan, dusulen_puan: 5 }, { status: 200 });
  } catch (error) {
    console.error('Geç kalma taraması hatası:', error);
    return NextResponse.json({ error: 'Geç kalma taraması başarısız.', detay: String(error) }, { status: 500 });
  }
}

// -------------------------------------------------------------------------
// PUT: HABERSİZ GELMEDİ
// Admin bir personeli 'Habersiz Gelmedi' olarak işaretler; guven_endeksi'nden -20 düşer.
// Aynı başvuru için tekrar işaretlemede ikinci kez düşmez (saha_durumu guard).
// -------------------------------------------------------------------------
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const basvuru_id = body.basvuru_id ?? body.basvuruId ?? body.id;
    if (!basvuru_id) {
      return NextResponse.json({ error: 'basvuru_id zorunludur.' }, { status: 400 });
    }

    const [rows]: any = await db.query('SELECT profile_id, saha_durumu FROM basvurular WHERE id = ?', [basvuru_id]);
    const kayit = rows?.[0];
    if (!kayit) {
      return NextResponse.json({ error: 'Başvuru bulunamadı.' }, { status: 404 });
    }

    // Zaten 'Habersiz Gelmedi' işaretliyse tekrar puan düşme
    if (kayit.saha_durumu === 'Habersiz Gelmedi') {
      return NextResponse.json({ success: true, message: 'Personel zaten habersiz gelmedi olarak işaretli.', tekrar: true }, { status: 200 });
    }

    await db.query("UPDATE basvurular SET saha_durumu = 'Habersiz Gelmedi' WHERE id = ?", [basvuru_id]);
    await db.query('UPDATE profiles SET guven_endeksi = GREATEST(guven_endeksi - 20, 0) WHERE id = ?', [kayit.profile_id]);

    // Güven 75 altına düştüyse İK alarmı
    await guvenUyariKontrol(kayit.profile_id);

    const [yeni]: any = await db.query('SELECT guven_endeksi FROM profiles WHERE id = ?', [kayit.profile_id]);

    return NextResponse.json(
      { success: true, message: 'Habersiz gelmedi işlendi, güven endeksi -20.', guven_endeksi: yeni?.[0]?.guven_endeksi ?? null },
      { status: 200 }
    );
  } catch (error) {
    console.error('Habersiz gelmedi hatası:', error);
    return NextResponse.json({ error: 'İşlem başarısız.', detay: String(error) }, { status: 500 });
  }
}
