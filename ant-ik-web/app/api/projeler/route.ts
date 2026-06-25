import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { yetkiZorunlu } from '@/app/lib/admin-auth';

// Proje Merkezi: gelecekteki ana projeleri (taslak/planlama) listeler.
// Her projenin altında, Etkinlik Yönetimi'nden canlı günler/vardiyalar (ilanlar) açılır.
export async function GET() {
  try {
    const [rows]: any = await db.query(
      `SELECT
         p.*,
         (SELECT COUNT(*) FROM ilanlar i WHERE i.proje_id = p.id) AS ilan_sayisi
       FROM projeler p
       ORDER BY p.id DESC`
    );
    return NextResponse.json(Array.isArray(rows) ? rows : [], { status: 200 });
  } catch (error) {
    console.error('Projeler çekilemedi:', error);
    return NextResponse.json({ error: 'Projeler çekilemedi.' }, { status: 500 });
  }
}

const GECERLI_PROJE_DURUMLARI = ['taslak', 'konfirme', 'iptal'];

// Proje durumunu günceller (Taslak / Konfirme / İptal) — takvim renk kodları buna bağlı.
export async function PUT(request: Request) {
  try {
    const yetki = await yetkiZorunlu(request, 'proje');
    if (yetki.error) return yetki.error;

    const body = await request.json();
    const id = body.id ?? body.proje_id ?? body.projeId;
    const status = String(body.status ?? body.durum ?? '').toLowerCase().trim();

    if (!id) return NextResponse.json({ error: 'Proje id zorunludur.' }, { status: 400 });
    if (!GECERLI_PROJE_DURUMLARI.includes(status)) {
      return NextResponse.json({ error: 'Geçersiz proje durumu.' }, { status: 400 });
    }

    await db.query('UPDATE projeler SET status = ? WHERE id = ?', [status, id]);
    return NextResponse.json({ success: true, id, status }, { status: 200 });
  } catch (error) {
    console.error('Proje durumu güncellenemedi:', error);
    return NextResponse.json({ error: 'Proje durumu güncellenemedi.' }, { status: 500 });
  }
}

// Yanlışlıkla açılan / iptal olan projeyi tamamen siler.
// Projeye bağlı ilanların proje_id bağı kopartılır (ilanlar silinmez).
export async function DELETE(request: Request) {
  try {
    const yetki = await yetkiZorunlu(request, 'proje');
    if (yetki.error) return yetki.error;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') ?? searchParams.get('proje_id') ?? searchParams.get('projeId');
    if (!id) return NextResponse.json({ error: 'Proje id zorunludur.' }, { status: 400 });

    await db.query('UPDATE ilanlar SET proje_id = NULL WHERE proje_id = ?', [id]);
    await db.query('DELETE FROM projeler WHERE id = ?', [id]);
    return NextResponse.json({ success: true, id }, { status: 200 });
  } catch (error) {
    console.error('Proje silme hatası:', error);
    return NextResponse.json({ error: 'Proje silinemedi.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    // RBAC: proje oluşturma yetkisi
    const yetki = await yetkiZorunlu(request, 'proje');
    if (yetki.error) return yetki.error;

    const body = await request.json();

    const proje_adi = body.projeAdi ?? body.proje_adi ?? body.ad;
    if (!proje_adi || String(proje_adi).trim() === '') {
      return NextResponse.json({ error: 'Proje/İş adı zorunludur.' }, { status: 400 });
    }

    const firma_ismi = body.firmaIsmi ?? body.firma_ismi ?? null;
    const mekan = body.mekan ?? body.etkinlikMekani ?? null;
    const baslangic_tarihi = body.baslangicTarihi ?? body.baslangic_tarihi ?? null;
    const bitis_tarihi = body.bitisTarihi ?? body.bitis_tarihi ?? null;
    const personel_ihtiyaci =
      body.personelIhtiyaci ?? body.personel_ihtiyaci ?? null;
    const spv_ihtiyaci = body.spvIhtiyaci ?? body.spv_ihtiyaci ?? null;
    const brief_notlari = body.briefNotlari ?? body.brief_notlari ?? null;

    const [result]: any = await db.query(
      `INSERT INTO projeler (
        proje_adi, firma_ismi, mekan, baslangic_tarihi, bitis_tarihi,
        personel_ihtiyaci, spv_ihtiyaci, brief_notlari, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'taslak')`,
      [
        proje_adi,
        firma_ismi || null,
        mekan || null,
        baslangic_tarihi || null,
        bitis_tarihi || null,
        personel_ihtiyaci ? parseInt(personel_ihtiyaci) : null,
        spv_ihtiyaci ? parseInt(spv_ihtiyaci) : null,
        brief_notlari || null,
      ]
    );

    return NextResponse.json(
      { success: true, message: 'Proje taslağı başarıyla oluşturuldu!', projeId: result.insertId },
      { status: 201 }
    );
  } catch (error) {
    console.error('Proje oluşturma hatası:', error);
    return NextResponse.json({ error: 'Proje oluşturulamadı.' }, { status: 500 });
  }
}
