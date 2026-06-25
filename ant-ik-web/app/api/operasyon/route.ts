import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { referansPrimKontrol } from '@/app/lib/referans';
import { yetkiZorunlu, adminFromRequest } from '@/app/lib/admin-auth';

// =========================================================================
// ADMIN OPERASYON PANELİ
// GET: Bir ilana ait ONAYLI (approved) personelleri saha zaman damgaları,
//      onaylanan saat ve muhasebe onay durumlarıyla birlikte listeler.
// =========================================================================
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ilanId = searchParams.get('ilanId') ?? searchParams.get('ilan_id');

    if (!ilanId) {
      return NextResponse.json({ error: 'ilanId (ilan_id) parametresi zorunludur.' }, { status: 400 });
    }

    const [rows]: any = await db.query(
      `SELECT
         b.id            AS basvuru_id,
         b.profile_id,
         b.status,
         b.saha_durumu,
         b.gunaydin_time,
         b.yoldayim_time,
         b.alandayim_time,
         b.cikis_time,
         b.gunaydin_gec_dk,
         b.yoldayim_gec_dk,
         b.onaylanan_saat,
         b.muhasebe_onay,
         b.total_earning,
         b.p_kiyafet,
         b.p_iletisim,
         b.p_disiplin,
         b.p_takim,
         b.is_net_puan,
         b.operasyon_notu,
         b.gec_kalma_cezasi,
         p.first_name,
         p.last_name,
         p.badge_type   AS rozet,
         p.phone_number AS telefon,
         p.tc_no        AS tc,
         b.vardiya_id,
         v.rol_adi      AS vardiya_rol,
         v.baslangic    AS vardiya_bas,
         v.bitis        AS vardiya_bit,
         v.yevmiye      AS vardiya_yevmiye,
         (
           STR_TO_DATE(
             CONCAT(DATE(i.event_date), ' ', COALESCE(NULLIF(v.baslangic, ''), TRIM(SUBSTRING_INDEX(i.hours_interval, '-', 1)))),
             '%Y-%m-%d %H:%i'
           ) < NOW()
           AND (b.alandayim_time IS NULL OR b.alandayim_time = '')
         )              AS gec_kaldi
       FROM basvurular b
       JOIN profiles p ON b.profile_id = p.id
       JOIN ilanlar i ON b.ilan_id = i.id
       LEFT JOIN ilan_vardiyalari v ON b.vardiya_id = v.id
       WHERE b.ilan_id = ? AND b.status = 'approved'
       ORDER BY COALESCE(v.sira, 999), v.baslangic, b.id ASC`,
      [ilanId]
    );

    const personeller = (Array.isArray(rows) ? rows : []).map((r: any) => ({
      basvuru_id: r?.basvuru_id,
      personel_id: r?.profile_id,
      adSoyad: `${r?.first_name || ''} ${r?.last_name || ''}`.trim() || 'İsimsiz Personel',
      rozet: r?.rozet || 'Saha Personeli',
      telefon: r?.telefon || '—',
      tc: r?.tc || '—',
      saha_durumu: r?.saha_durumu || 'Yok',
      gunaydin_time: r?.gunaydin_time || null,
      yoldayim_time: r?.yoldayim_time || null,
      alandayim_time: r?.alandayim_time || null,
      cikis_time: r?.cikis_time || null,
      gunaydin_gec_dk: Number(r?.gunaydin_gec_dk) || 0,
      yoldayim_gec_dk: Number(r?.yoldayim_gec_dk) || 0,
      onaylanan_saat: r?.onaylanan_saat ?? null,
      muhasebe_onay: r?.muhasebe_onay || 'bekliyor',
      total_earning: r?.total_earning ?? 0,
      p_kiyafet: r?.p_kiyafet ?? null,
      p_iletisim: r?.p_iletisim ?? null,
      p_disiplin: r?.p_disiplin ?? null,
      p_takim: r?.p_takim ?? null,
      is_net_puan: r?.is_net_puan ?? null,
      operasyon_notu: r?.operasyon_notu ?? '',
      gec_kaldi: Number(r?.gec_kaldi) === 1,
      vardiya_id: r?.vardiya_id ?? null,
      vardiya_rol: r?.vardiya_rol ?? null,
      vardiya_saat: r?.vardiya_bas && r?.vardiya_bit ? `${r.vardiya_bas} - ${r.vardiya_bit}` : null,
      vardiya_bas: r?.vardiya_bas ?? null,
      vardiya_yevmiye: Number(r?.vardiya_yevmiye) || 0,
    }));

    // Projeye özel dinamik süpervizör giriş kombinasyonu — yalnızca yönetim (admin cookie) görür.
    let supervizor: any = null;
    const admin = await adminFromRequest(request);
    if (admin) {
      const [sRows]: any = await db.query('SELECT spv_kullanici, spv_sifre, spv_aktif FROM ilanlar WHERE id = ?', [ilanId]);
      const s = sRows?.[0];
      if (s) supervizor = { kullanici: s.spv_kullanici || null, sifre: s.spv_sifre || null, aktif: s.spv_aktif === 1 };
    }

    return NextResponse.json({ ilanId, adet: personeller.length, personeller, supervizor }, { status: 200 });
  } catch (error) {
    console.error('Operasyon GET hatası:', error);
    return NextResponse.json({ error: 'Operasyon verileri çekilemedi.', detay: String(error) }, { status: 500 });
  }
}

// =========================================================================
// PUT: Yönetici bir personelin onaylanan_saat bilgisini değiştirir ve
//      muhasebe_onay durumunu 'onaylandi' olarak günceller.
// =========================================================================
export async function PUT(request: Request) {
  try {
    // RBAC: hakediş/muhasebe onayı yalnızca Finans (ve admin) rolünde
    const yetki = await yetkiZorunlu(request, 'hakedis');
    if (yetki.error) return yetki.error;

    const body = await request.json();
    const basvuru_id = body.basvuru_id ?? body.basvuruId ?? body.id;
    const onaylanan_saat = body.onaylanan_saat ?? body.onaylananSaat;
    // Yönetici aksini belirtmedikçe muhasebe onayını 'onaylandi' yapıyoruz
    const muhasebe_onay = body.muhasebe_onay ?? 'onaylandi';

    if (!basvuru_id) {
      return NextResponse.json({ error: 'basvuru_id zorunludur.' }, { status: 400 });
    }

    // enum yalnızca 'bekliyor' / 'onaylandi' kabul eder; güvenlik için doğruluyoruz
    const guvenliOnay = muhasebe_onay === 'bekliyor' ? 'bekliyor' : 'onaylandi';
    const saat = onaylanan_saat === undefined || onaylanan_saat === null || onaylanan_saat === ''
      ? null
      : Number(onaylanan_saat);

    await db.query(
      'UPDATE basvurular SET onaylanan_saat = ?, muhasebe_onay = ? WHERE id = ?',
      [saat, guvenliOnay, basvuru_id]
    );

    // REFERANS PRİMİ: Hakediş onaylandıysa, bu personel 3 başarılı işe ulaştı mı ve
    // güven endeksi düşmedi mi diye kontrol et; uygunsa davet edene +250 TL prim yansıt.
    let referansPrim: any = null;
    if (guvenliOnay === 'onaylandi') {
      const [bRows]: any = await db.query('SELECT profile_id FROM basvurular WHERE id = ?', [basvuru_id]);
      const personelId = bRows?.[0]?.profile_id;
      if (personelId) {
        referansPrim = await referansPrimKontrol(personelId);
      }
    }

    return NextResponse.json(
      { success: true, basvuru_id, onaylanan_saat: saat, muhasebe_onay: guvenliOnay, referansPrim },
      { status: 200 }
    );
  } catch (error) {
    console.error('Operasyon PUT hatası:', error);
    return NextResponse.json({ error: 'Güncelleme başarısız.', detay: String(error) }, { status: 500 });
  }
}

// =========================================================================
// PATCH: Süpervizör/İK yalnızca operasyon (yönetici) notunu kaydeder.
//        Puanlamadan bağımsız çalışır; basvurular.operasyon_notu güncellenir.
// =========================================================================
export async function PATCH(request: Request) {
  try {
    // RBAC: yönetici/operasyon notu kaydetme Saha Operasyon yetkisi gerektirir
    const yetki = await yetkiZorunlu(request, 'operasyon');
    if (yetki.error) return yetki.error;

    const body = await request.json();
    const basvuru_id = body.basvuru_id ?? body.basvuruId ?? body.id;
    const operasyon_notu = body.operasyon_notu ?? body.operasyonNotu ?? body.not ?? '';

    if (!basvuru_id) {
      return NextResponse.json({ error: 'basvuru_id zorunludur.' }, { status: 400 });
    }

    await db.query('UPDATE basvurular SET operasyon_notu = ? WHERE id = ?', [
      operasyon_notu ? String(operasyon_notu) : null,
      basvuru_id,
    ]);

    return NextResponse.json({ success: true, basvuru_id, operasyon_notu }, { status: 200 });
  } catch (error) {
    console.error('Operasyon notu kaydetme hatası:', error);
    return NextResponse.json({ error: 'Not kaydedilemedi.', detay: String(error) }, { status: 500 });
  }
}
