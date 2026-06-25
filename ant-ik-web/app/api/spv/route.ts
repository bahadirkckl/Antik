import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';

/**
 * SPV (Süpervizör) Saha Takip API
 * GET ?profile_id=X
 *   Süpervizörün sahadan sorumlu olarak atandığı etkinlikleri kartlar halinde döner.
 *
 * Atama mantığı:
 *   - basvurular.assigned_role içinde 'Süpervizör' / 'SPV' geçen ve status='approved'
 *     olan kayıtların ait olduğu ilanlar SPV'nin sorumlu işleridir.
 *   - Kullanıcının profiles.role = 'supervizor' ise, onayli (approved) tüm işleri de
 *     sorumlu iş sayılır (genel süpervizör).
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const profileId = searchParams.get('profile_id') ?? searchParams.get('profileId');
    const spvIlanId = searchParams.get('spvIlanId') ?? searchParams.get('spv_ilan_id');

    // ===== DİNAMİK SÜPERVİZÖR: tek projeye kapsamlanmış görünüm =====
    if (spvIlanId) {
      const [rows]: any = await db.query(
        `SELECT id, title AS ad, venue AS mekan, event_date AS tarih, hours_interval AS saat,
                firma_ismi AS firma, whatsapp_link
           FROM ilanlar WHERE id = ? AND spv_aktif = 1`,
        [spvIlanId]
      );
      const e = rows?.[0];
      if (!e) return NextResponse.json({ adet: 0, etkinlikler: [] }, { status: 200 });
      const [sayiRows]: any = await db.query(
        "SELECT COUNT(*) AS adet FROM basvurular WHERE ilan_id = ? AND status = 'approved'",
        [e.id]
      );
      return NextResponse.json({
        dinamikSpv: true,
        adet: 1,
        etkinlikler: [{
          id: e.id,
          ad: e.ad || `İlan #${e.id}`,
          mekan: e.mekan || '—',
          firma: e.firma || null,
          tarih: e.tarih ? String(e.tarih).split('T')[0] : '—',
          saat: e.saat || '—',
          whatsapp_link: e.whatsapp_link || null,
          ekip_sayisi: Number(sayiRows?.[0]?.adet ?? 0),
        }],
      }, { status: 200 });
    }

    if (!profileId) {
      return NextResponse.json({ error: 'profile_id zorunludur.' }, { status: 400 });
    }

    const [roleRows]: any = await db.query('SELECT role FROM profiles WHERE id = ?', [profileId]);
    const genelSpv = String(roleRows?.[0]?.role || '').toLowerCase() === 'supervizor';

    // Sorumlu olunan ilanları getir
    const rolKosulu = genelSpv
      ? ''
      : `AND (b.assigned_role LIKE '%pervi%' OR b.assigned_role LIKE '%SPV%' OR b.assigned_role LIKE '%üpervizör%')`;

    const [rows]: any = await db.query(
      `SELECT DISTINCT
          i.id,
          i.title          AS ad,
          i.venue          AS mekan,
          i.event_date     AS tarih,
          i.hours_interval AS saat,
          i.firma_ismi     AS firma,
          i.whatsapp_link  AS whatsapp_link
       FROM basvurular b
       JOIN ilanlar i ON i.id = b.ilan_id
       WHERE b.profile_id = ? AND b.status = 'approved' ${rolKosulu}
       ORDER BY i.event_date DESC, i.id DESC`,
      [profileId]
    );

    const liste = Array.isArray(rows) ? rows : [];

    // Her etkinlik için onaylı ekip sayısını ekle
    const etkinlikler = await Promise.all(
      liste.map(async (e: any) => {
        const [sayiRows]: any = await db.query(
          "SELECT COUNT(*) AS adet FROM basvurular WHERE ilan_id = ? AND status = 'approved'",
          [e.id]
        );
        return {
          id: e.id,
          ad: e.ad || `İlan #${e.id}`,
          mekan: e.mekan || '—',
          firma: e.firma || null,
          tarih: e.tarih ? String(e.tarih).split('T')[0] : '—',
          saat: e.saat || '—',
          whatsapp_link: e.whatsapp_link || null,
          ekip_sayisi: Number(sayiRows?.[0]?.adet ?? 0),
        };
      })
    );

    return NextResponse.json({ profileId, genelSpv, adet: etkinlikler.length, etkinlikler }, { status: 200 });
  } catch (error) {
    console.error('SPV GET hatası:', error);
    return NextResponse.json({ error: 'Süpervizör verileri çekilemedi.', detay: String(error) }, { status: 500 });
  }
}
