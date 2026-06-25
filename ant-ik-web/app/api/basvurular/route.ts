import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { yedektenAsilAl } from '@/app/lib/yedek';
import { yetkiZorunlu } from '@/app/lib/admin-auth';

// =========================================================================
// 1. MOTOR: Personelin Mobil Uygulamadan İlana Başvuru Yapması (POST)
// =========================================================================
export async function POST(request: Request) {
  try {
    const body = await request.json();
    // Frontend ile tam senkron: hem profile_id/ilan_id hem de alternatif isimleri kabul ediyoruz
    const profile_id = body.profile_id ?? body.profileId ?? body.personel_id;
    const ilan_id = body.ilan_id ?? body.ilanId;
    const vardiya_id = body.vardiya_id ?? body.vardiyaId ?? null;

    if (!profile_id || !ilan_id) {
      return NextResponse.json({ error: 'Eksik parametre gönderildi.' }, { status: 400 });
    }

    // ROL & VARDIYA: İlanın vardiyaları varsa, başvuran geçerli bir vardiya seçmek zorundadır.
    const [vardiyaSayRows]: any = await db.query(
      'SELECT COUNT(*) AS adet FROM ilan_vardiyalari WHERE ilan_id = ?',
      [ilan_id]
    );
    const ilanVardiyaliMi = Number(vardiyaSayRows?.[0]?.adet ?? 0) > 0;
    if (ilanVardiyaliMi) {
      if (!vardiya_id) {
        return NextResponse.json({ error: 'Lütfen bir rol/vardiya seçin.' }, { status: 400 });
      }
      const [vRows]: any = await db.query(
        'SELECT id, rol_adi, gerekli_sayi FROM ilan_vardiyalari WHERE id = ? AND ilan_id = ?',
        [vardiya_id, ilan_id]
      );
      if (!vRows?.length) {
        return NextResponse.json({ error: 'Seçilen vardiya bu ilana ait değil.' }, { status: 400 });
      }
    }

    // GÜVEN ENDEKSİ + 48 SAAT ACİL İPTAL ENGELİ KONTROLÜ
    const [guvenRows]: any = await db.query(
      'SELECT guven_endeksi, son_acil_iptal, TIMESTAMPDIFF(HOUR, son_acil_iptal, NOW()) AS iptalUstuSaat FROM profiles WHERE id = ?',
      [profile_id]
    );
    const guvenEndeksi = Number(guvenRows?.[0]?.guven_endeksi ?? 100);
    if (guvenEndeksi < 60) {
      return NextResponse.json(
        { error: `Güven endeksiniz (${guvenEndeksi}) 60 puanın altında olduğu için başvuru yapamazsınız.`, guven_endeksi: guvenEndeksi },
        { status: 403 }
      );
    }

    // 48 SAATLİK BAŞVURU ENGELİ: acil iptal bildiren personel 48 saat başvuramaz
    const sonIptal = guvenRows?.[0]?.son_acil_iptal;
    const iptalUstuSaat = guvenRows?.[0]?.iptalUstuSaat;
    if (sonIptal && iptalUstuSaat !== null && Number(iptalUstuSaat) < 48) {
      const kalan = 48 - Number(iptalUstuSaat);
      return NextResponse.json(
        { error: `Acil iptal bildirdiğiniz için ${kalan} saat boyunca yeni işe başvuramazsınız.`, kalan_saat: kalan },
        { status: 403 }
      );
    }

    // Personelin bu ilana daha önce başvurup başvurmadığını kontrol ediyoruz
    const [existing]: any = await db.query(
      'SELECT id FROM basvurular WHERE profile_id = ? AND ilan_id = ?',
      [profile_id, ilan_id]
    );

    if (existing.length > 0) {
      return NextResponse.json({ error: 'Bu ilana zaten başvuru yaptınız!' }, { status: 400 });
    }

    // Asil kadro doluysa frontend 'backup' (yedek) gönderir; aksi halde 'pending'
    const istenenDurum = body.status ?? (body.yedek ? 'backup' : 'pending');
    const durum = ['pending', 'backup'].includes(String(istenenDurum)) ? istenenDurum : 'pending';

    // YEDEK KONTENJAN SINIRI: yedek olarak başvuruluyorsa, ilanın yedek kontenjanı dolmamış olmalı
    if (durum === 'backup') {
      const [ilanRows]: any = await db.query('SELECT yedek_kontenjan FROM ilanlar WHERE id = ?', [ilan_id]);
      const yedekKontenjan = Number(ilanRows?.[0]?.yedek_kontenjan ?? 0);
      const [yedekSay]: any = await db.query(
        "SELECT COUNT(*) AS adet FROM basvurular WHERE ilan_id = ? AND status = 'backup'",
        [ilan_id]
      );
      const yedekSayi = Number(yedekSay?.[0]?.adet ?? 0);
      if (yedekSayi >= yedekKontenjan) {
        return NextResponse.json(
          { error: 'Bu ilanın asil ve yedek kadrosu tamamen dolmuştur.' },
          { status: 409 }
        );
      }
    }

    // Seçilen vardiyanın rol adı assigned_role olarak da saklanır (saha listelerinde gruplama için)
    let rolAdi = 'Saha Personeli';
    if (vardiya_id) {
      const [vr]: any = await db.query('SELECT rol_adi FROM ilan_vardiyalari WHERE id = ?', [vardiya_id]);
      if (vr?.[0]?.rol_adi) rolAdi = String(vr[0].rol_adi);
    }

    await db.query(
      'INSERT INTO basvurular (profile_id, ilan_id, vardiya_id, status, assigned_role) VALUES (?, ?, ?, ?, ?)',
      [profile_id, ilan_id, vardiya_id || null, durum, rolAdi]
    );

    return NextResponse.json(
      {
        success: true,
        message: durum === 'backup' ? 'Yedek listesine eklendiniz.' : 'Başvuru başarıyla alındı.',
        durum,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error('Başvuru hatası (POST):', error);
    return NextResponse.json({ error: 'Başvuru esnasında sunucu hatası oluştu.' }, { status: 500 });
  }
}

// =========================================================================
// 2. MOTOR: İK Paneli İçin Başvuranları Listeleme (GET) - TAM GÜVENLİ VE HATA GEÇİRMEZ
// =========================================================================
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ilanId = searchParams.get('ilanId');

    if (!ilanId) {
      return NextResponse.json({ error: 'İlan ID belirtilmedi.' }, { status: 400 });
    }

    // Sadece başvuruları en yalın haliyle çekiyoruz (JOIN kullanmıyoruz ki SQL sütun adlarından çökmesin)
    const [basvurularRows]: any = await db.query(
      'SELECT id, profile_id, status, yedek_teklif, created_at FROM basvurular WHERE ilan_id = ? ORDER BY id ASC',
      [ilanId]
    );

    const tamamlanmisListesi = [];

    // Her bir başvuru için personelin profilini veritabanından tek tek ve güvenle arıyoruz
    for (const basvuru of basvurularRows) {
      try {
        const [profileRows]: any = await db.query(
          'SELECT first_name, last_name, badge_type, phone_number, tc_no FROM profiles WHERE id = ?',
          [basvuru.profile_id]
        );

        // Profil bulunduysa verileri eşleştiriyoruz, yoksa anonim personel diyoruz (Çökmeyi önler)
        const profil = profileRows[0] || {
          first_name: 'Bilinmeyen',
          last_name: 'Personel',
          badge_type: 'Saha Personeli',
          phone_number: '—',
          tc_no: '—'
        };

        // Saat ve dakika formatlamasını en garanti string metoduyla yapıyoruz
        let saatDakika = '--:--';
        if (basvuru.created_at) {
          const d = new Date(basvuru.created_at);
          if (!isNaN(d.getTime())) {
            const saat = String(d.getHours()).padStart(2, '0');
            const dakika = String(d.getMinutes()).padStart(2, '0');
            saatDakika = `${saat}:${dakika}`;
          }
        }

        tamamlanmisListesi.push({
          basvuru_id: basvuru.id,
          basvuru_durumu: basvuru.status || 'pending',
          yedek_teklif: basvuru.yedek_teklif || 'yok',
          basvuru_zamani: saatDakika,
          personel_id: basvuru.profile_id,
          adSoyad: `${profil.first_name || ''} ${profil.last_name || ''}`.trim() || 'İsimsiz Personel',
          rozet: profil.badge_type || 'Saha Personeli',
          telefon: profil.phone_number || '—',
          tc: profil.tc_no || '—'
        });

      } catch (profilHatasi) {
        console.error('Tekil profil çekme hatası, işleme devam ediliyor:', profilHatasi);
      }
    }

    return NextResponse.json(tamamlanmisListesi, { status: 200 });

  } catch (error) {
    console.error('Kritik Başvuru API Hatası (GET):', error);
    // 500 fırlatmak yerine hatayı json olarak arayüze fırlatıyoruz ki frontend beyaz ekrana düşmesin
    return NextResponse.json({ error: 'Sistemsel bir hata oluştu ama sunucu ayakta.', detay: String(error) }, { status: 200 });
  }
}

// =========================================================================
// 3. MOTOR: İK'nın Personeli Onaylama veya Reddetme Süreci (PUT)
// =========================================================================
export async function PUT(request: Request) {
  try {
    // RBAC: başvuru onay/red işlemi Etkinlik Yönetimi yetkisi gerektirir
    const yetki = await yetkiZorunlu(request, 'etkinlik');
    if (yetki.error) return yetki.error;

    const govde = await request.json();
    const { basvuru_id, yeni_durum, aksiyon } = govde; // yeni_durum: 'approved' / 'rejected' / 'pending'

    if (!basvuru_id) {
      return NextResponse.json({ error: 'Eksik bilgi gönderildi.' }, { status: 400 });
    }

    // GİZLİ YEDEK ÇAĞIR: Yedek personele aktif kadro teklifi gönderir (mobilde Kabul/Reddet kartı)
    if (aksiyon === 'yedek_cagir') {
      await db.query("UPDATE basvurular SET yedek_teklif = 'teklif' WHERE id = ?", [basvuru_id]);
      return NextResponse.json({ success: true, message: 'Yedek personele kadro teklifi gönderildi.' }, { status: 200 });
    }

    if (!yeni_durum) {
      return NextResponse.json({ error: 'Eksik bilgi gönderildi.' }, { status: 400 });
    }

    // Güncelleme öncesi mevcut durumu ve ilanı al (otomatik iptal zinciri için)
    const [rows]: any = await db.query('SELECT status, ilan_id FROM basvurular WHERE id = ?', [basvuru_id]);
    const eski = rows?.[0];

    await db.query('UPDATE basvurular SET status = ? WHERE id = ?', [yeni_durum, basvuru_id]);

    // Asil (approved) bir personel iptal/red edildiyse en eski yedeği asile yükselt
    let yedektenAsil: number | null = null;
    if (eski?.status === 'approved' && yeni_durum !== 'approved') {
      yedektenAsil = await yedektenAsilAl(eski.ilan_id);
    }

    return NextResponse.json(
      { success: true, message: 'Başvuru durumu başarıyla güncellendi!', yedektenAsil },
      { status: 200 }
    );
  } catch (error) {
    console.error('Başvuru güncelleme hatası (PUT):', error);
    return NextResponse.json({ error: 'Durum güncellenirken bir hata oluştu.' }, { status: 500 });
  }
}