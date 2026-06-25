import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';

// =========================================================================
// X HAVUZU (Riskli Personel)
// - profileId YOKSA: en az bir kriterde 'kotu' alan personelleri gruplayıp,
//   toplam 'Kötü' geri bildirim sayısıyla birlikte listeler.
// - profileId VARSA: o personelin kötü puan aldığı işleri (ilan adı, kriterler,
//   süpervizör operasyon_notu) detaylı listeler.
// =========================================================================
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const profileId = searchParams.get('profileId') ?? searchParams.get('profile_id');

    // Bir satırdaki 'kotu' kriter sayısını veren SQL ifadesi
    const kotuSayac =
      "((b.p_kiyafet='kotu') + (b.p_iletisim='kotu') + (b.p_disiplin='kotu') + (b.p_takim='kotu'))";
    const enAzBirKotu =
      "(b.p_kiyafet='kotu' OR b.p_iletisim='kotu' OR b.p_disiplin='kotu' OR b.p_takim='kotu')";

    // ----- DETAY GÖRÜNÜMÜ -----
    if (profileId) {
      const [detayRows]: any = await db.query(
        `SELECT b.id AS basvuru_id, b.ilan_id,
                i.title AS etkinlikAdi,
                DATE_FORMAT(i.event_date, '%d.%m.%Y') AS tarih,
                b.p_kiyafet, b.p_iletisim, b.p_disiplin, b.p_takim,
                ${kotuSayac} AS kotu_sayisi,
                b.is_net_puan,
                b.operasyon_notu
           FROM basvurular b
           JOIN ilanlar i ON b.ilan_id = i.id
          WHERE b.profile_id = ? AND ${enAzBirKotu}
          ORDER BY b.id DESC`,
        [profileId]
      );

      const isler = (Array.isArray(detayRows) ? detayRows : []).map((r: any) => {
        // Hangi kriterlerde 'kotu' aldığını okunur listeye çeviriyoruz
        const kotuKriterler: string[] = [];
        if (r?.p_kiyafet === 'kotu') kotuKriterler.push('Görünüş/Kıyafet');
        if (r?.p_iletisim === 'kotu') kotuKriterler.push('İletişim');
        if (r?.p_disiplin === 'kotu') kotuKriterler.push('Disiplin');
        if (r?.p_takim === 'kotu') kotuKriterler.push('Takım Çalışması');

        return {
          basvuru_id: r?.basvuru_id,
          ilan_id: r?.ilan_id,
          etkinlikAdi: r?.etkinlikAdi || 'İsimsiz İş',
          tarih: r?.tarih || '—',
          kotu_sayisi: Number(r?.kotu_sayisi ?? 0),
          kotu_kriterler: kotuKriterler,
          is_net_puan: r?.is_net_puan ?? null,
          operasyon_notu: r?.operasyon_notu || null,
        };
      });

      // Personelin temel bilgisi
      const [profilRows]: any = await db.query(
        'SELECT id, first_name, last_name, badge_type, phone_number, tc_no, toplam_operasyon_puani FROM profiles WHERE id = ?',
        [profileId]
      );
      const pr = profilRows?.[0];
      const personel = pr
        ? {
            profile_id: pr.id,
            adSoyad: `${pr.first_name || ''} ${pr.last_name || ''}`.trim() || 'İsimsiz Personel',
            rozet: pr.badge_type || 'Bronz',
            telefon: pr.phone_number || '—',
            tc: pr.tc_no || '—',
            toplam_operasyon_puani: pr.toplam_operasyon_puani ?? 0,
          }
        : null;

      const toplamKotu = isler.reduce((acc, x) => acc + (x.kotu_sayisi || 0), 0);

      return NextResponse.json({ personel, toplam_kotu: toplamKotu, riskli_is_sayisi: isler.length, isler }, { status: 200 });
    }

    // ----- LİSTE GÖRÜNÜMÜ -----
    const [rows]: any = await db.query(
      `SELECT b.profile_id,
              p.first_name, p.last_name, p.badge_type, p.phone_number, p.tc_no,
              p.english_level, p.ikinci_dil,
              SUM(${kotuSayac}) AS toplam_kotu,
              COUNT(*) AS riskli_is_sayisi
         FROM basvurular b
         JOIN profiles p ON b.profile_id = p.id
        WHERE ${enAzBirKotu}
        GROUP BY b.profile_id, p.first_name, p.last_name, p.badge_type, p.phone_number, p.tc_no, p.english_level, p.ikinci_dil
        ORDER BY toplam_kotu DESC, riskli_is_sayisi DESC`
    );

    const riskliPersoneller = (Array.isArray(rows) ? rows : []).map((r: any) => ({
      profile_id: r?.profile_id,
      adSoyad: `${r?.first_name || ''} ${r?.last_name || ''}`.trim() || 'İsimsiz Personel',
      rozet: r?.badge_type || 'Bronz',
      telefon: r?.phone_number || '—',
      tc: r?.tc_no || '—',
      ingilizce: r?.english_level || '',
      ikinci_dil: r?.ikinci_dil || '',
      toplam_kotu: Number(r?.toplam_kotu ?? 0),
      riskli_is_sayisi: Number(r?.riskli_is_sayisi ?? 0),
    }));

    return NextResponse.json({ adet: riskliPersoneller.length, personeller: riskliPersoneller }, { status: 200 });
  } catch (error) {
    console.error('X Havuzu API hatası:', error);
    return NextResponse.json({ error: 'Riskli personel verisi çekilemedi.', detay: String(error) }, { status: 500 });
  }
}
