import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { yedektenAsilAl } from '@/app/lib/yedek';
import { gecKalmaTara } from '@/app/lib/guven';
import { staffIdFromRequest, spvIlanFromRequest } from '@/app/lib/admin-auth';

/**
 * Kademeli Görünüm: Personelin rütbesine göre, ilanın hangi DAKİKA kolonuna
 * bakılacağını döner. Süreler artık her ilanda projeci tarafından dinamik girilir
 * (elmas_sure / altin_sure / gumus_sure / bronz_sure — dakika cinsinden).
 * Dönen değer sabit bir sütun adı whitelist'idir (SQL enjeksiyonuna kapalı).
 */
function badgeSureSutun(badge: string | null | undefined): 'elmas_sure' | 'altin_sure' | 'gumus_sure' | 'bronz_sure' {
  const b = String(badge || '').toLowerCase();
  if (b.includes('elmas')) return 'elmas_sure';
  if (b.includes('altın') || b.includes('altin')) return 'altin_sure';
  if (b.includes('güm') || b.includes('gum')) return 'gumus_sure';
  return 'bronz_sure'; // Bronz ve tanımsızlar
}

// Bir ilanın rol/vardiya kırılımını, her vardiyanın onaylı (asıl) sayısı ve kalan
// kontenjanıyla birlikte döner. Mobil başvuru ekranı bu listeyi gösterir.
async function ilanVardiyalari(ilanId: number | string) {
  const [vRows]: any = await db.query(
    `SELECT v.id, v.rol_adi, v.baslangic, v.bitis, v.gerekli_sayi, v.yevmiye,
            (SELECT COUNT(*) FROM basvurular b WHERE b.vardiya_id = v.id AND b.status = 'approved') AS dolu
       FROM ilan_vardiyalari v WHERE v.ilan_id = ? ORDER BY v.sira ASC, v.id ASC`,
    [ilanId]
  );
  return (Array.isArray(vRows) ? vRows : []).map((v: any) => {
    const gerekli = Number(v.gerekli_sayi) || 0;
    const dolu = Number(v.dolu) || 0;
    return {
      id: v.id,
      rolAdi: v.rol_adi,
      baslangic: v.baslangic,
      bitis: v.bitis,
      saat: `${v.baslangic} - ${v.bitis}`,
      gerekliSayi: gerekli,
      dolu,
      kalan: Math.max(0, gerekli - dolu),
      doldu: gerekli > 0 && dolu >= gerekli,
      yevmiye: Number(v.yevmiye) || 0,
    };
  });
}

export async function GET(request: Request) {
  const fallback = {
    profil: { id: '2', first_name: 'Ahmet', last_name: 'Yılmaz', adSoyad: 'Ahmet Yılmaz', badge_type: 'Elmas', tc_no: '—', phone_number: '—', gender: 'Erkek', role: 'staff', kayit_durumu: 'aktif', photo_url: null, aday_notu: null, guven_endeksi: 100, bonus_bakiye: 0, referans_kodu: '—', istatistik: { konser: 0, lansman: 0, fuar: 0 }, cv: { turler: {} as Record<string, number>, toplamSaat: 0, toplamIs: 0 } },
    finans: { toplamYatacak: 0, toplamYaten: 0, gecmis: [] },
    aktifIlan: { id: 1, etkinlikAdi: 'Aktif İlan Bulunmamaktadır', etkinlikMekani: 'Saha Alanı', calismaSaatAraligi: '—', operasyonTarihi: '', saatlikUcret: 0 as any, gunaydinAktiflikSaati: 3, yoldayimAktiflikSaati: 2, whatsappLink: null as string | null, vardiya: null as any, vardiyalar: [] as any[] },
    basvuruKaydi: null,
    onayliIsler: [] as any[],
    kontenjan_doldu: false
  };

  try {
    // ===== DİNAMİK SÜPERVİZÖR OTURUMU =====
    // ant_spv cookie'si varsa: bu oturum yalnızca o projenin Ekip & Kontrol ekranını görür.
    const spvIlanId = spvIlanFromRequest(request);
    if (spvIlanId) {
      const [ilanRows]: any = await db.query(
        `SELECT id, title AS ad, venue AS mekan, hours_interval AS saat,
                DATE_FORMAT(event_date, '%Y-%m-%d') AS tarih, whatsapp_link, spv_aktif
           FROM ilanlar WHERE id = ?`,
        [spvIlanId]
      );
      const ev = ilanRows?.[0];
      // Etkinlik tamamlandıysa (spv_aktif = 0) erişim kapanır.
      if (!ev || ev.spv_aktif !== 1) {
        return NextResponse.json({ dinamikSpv: true, spvKapali: true });
      }
      return NextResponse.json({
        dinamikSpv: true,
        spvKapali: false,
        spvIlanId: ev.id,
        profil: {
          id: `spv-${ev.id}`, first_name: 'Saha', last_name: 'Süpervizörü', adSoyad: 'Saha Süpervizörü',
          badge_type: 'SPV', role: 'supervizor', kayit_durumu: 'aktif', guven_endeksi: 100,
        },
        spvEtkinlik: { id: ev.id, ad: ev.ad, mekan: ev.mekan, saat: ev.saat, tarih: ev.tarih, whatsapp_link: ev.whatsapp_link ?? null },
      });
    }

    // Geç kalma otomasyonu: işin başlangıcı geçtiği halde alandayim_time boş olanlardan -5 puan
    // (fire-and-forget; ana akışı bloklamasın diye hata yutulur)
    gecKalmaTara().catch(() => {});

    const { searchParams } = new URL(request.url);
    // Oturum cookie'si önceliklidir; böylece giriş yapan kişinin (ör. süpervizör) profili yüklenir.
    const profileId = staffIdFromRequest(request) || searchParams.get('profileId') || '2';

    // 1. Profil Bilgisi (profiles tablosunda gender kolonu yok, varsayılan atıyoruz)
    const [profileRows]: any = await db.query('SELECT id, first_name, last_name, badge_type, phone_number, tc_no, guven_endeksi, bonus_bakiye, referans_kodu, role, kayit_durumu, photo_url, aday_notu FROM profiles WHERE id = ?', [profileId]);
    let profil: any = fallback.profil;
    if (profileRows && profileRows[0]) {
      profil = { ...profileRows[0], role: profileRows[0].role ?? 'staff', adSoyad: `${profileRows[0].first_name} ${profileRows[0].last_name}`, gender: profileRows[0].gender ?? 'Belirtilmemiş', istatistik: { konser: 0, lansman: 0, fuar: 0 } };
    }

    // ONAY DURUMU: Aday (onay_bekliyor / gorusmeye_cagrildi) ise ilanları göremez
    const kayitDurumu = String(profil.kayit_durumu || 'aktif');
    const onayBekliyor = kayitDurumu !== 'aktif' && kayitDurumu !== 'reddedildi';

    // 2. Personelin En Son Yaptığı Başvuru Kaydını ve İlan Bilgisini Çekiyoruz
    const [basvuruRows]: any = await db.query(`
      SELECT b.id as basvuru_id, b.status, b.saha_durumu, b.ilan_id, b.vardiya_id,
             i.title as etkinlikAdi, i.venue as etkinlikMekani, i.hours_interval as calismaSaatAraligi,
             i.event_date as operasyonTarihi, i.hourly_wage as saatlikUcret,
             i.gunaydin_aktiflik_saati AS gunaydinAktiflikSaati, i.yoldayim_aktiflik_saati AS yoldayimAktiflikSaati,
             i.whatsapp_link AS whatsappLink,
             v.rol_adi AS vardiyaRol, v.baslangic AS vardiyaBas, v.bitis AS vardiyaBit, v.yevmiye AS vardiyaYevmiye
      FROM basvurular b
      JOIN ilanlar i ON b.ilan_id = i.id
      LEFT JOIN ilan_vardiyalari v ON b.vardiya_id = v.id
      WHERE b.profile_id = ?
      ORDER BY b.id DESC LIMIT 1
    `, [profileId]);

    let aktifIlan: any = fallback.aktifIlan;
    let basvuruKaydi = null;

    if (basvuruRows && basvuruRows[0]) {
      const data = basvuruRows[0];
      basvuruKaydi = { id: data.basvuru_id, status: data.status, saha_durumu: data.saha_durumu, vardiya_id: data.vardiya_id ?? null };
      // KİŞİ-BAZLI VARDIYA: personel bir vardiya seçtiyse saat aralığı ve yevmiye onun vardiyasından gelir;
      // bu sayede Günaydın/Yoldayım/Alandayım butonları kendi vardiya başlangıcına göre tetiklenir.
      const vardiyaSaat = data.vardiyaBas && data.vardiyaBit ? `${data.vardiyaBas} - ${data.vardiyaBit}` : null;
      aktifIlan = {
        id: data.ilan_id,
        etkinlikAdi: data.etkinlikAdi,
        etkinlikMekani: data.etkinlikMekani,
        calismaSaatAraligi: vardiyaSaat ?? data.calismaSaatAraligi,
        operasyonTarihi: data.operasyonTarihi,
        saatlikUcret: data.saatlikUcret,
        gunaydinAktiflikSaati: Number(data.gunaydinAktiflikSaati ?? 3),
        yoldayimAktiflikSaati: Number(data.yoldayimAktiflikSaati ?? 2),
        whatsappLink: data.whatsappLink ?? null,
        vardiya: data.vardiya_id ? { id: data.vardiya_id, rolAdi: data.vardiyaRol, saat: vardiyaSaat, yevmiye: Number(data.vardiyaYevmiye) || 0 } : null,
        vardiyalar: await ilanVardiyalari(data.ilan_id),
      };
    } else {
      // Hiç başvurusu yoksa: KADEMELİ GÖRÜNÜM — personelin rütbesine göre uygun ilanı getir.
      // İlan, yayınlandıktan sonra rütbenin (dinamik) dakika eşiği geçince görünür.
      // sureSutun sabit bir whitelist değeridir; SQL'e güvenle gömülür.
      const sureSutun = badgeSureSutun(profil.badge_type);
      const [enSonIlan]: any = await db.query(
        `SELECT id, title as etkinlikAdi, venue as etkinlikMekani, hours_interval as calismaSaatAraligi,
                event_date as operasyonTarihi, hourly_wage as saatlikUcret,
                gunaydin_aktiflik_saati as gunaydinAktiflikSaati, yoldayim_aktiflik_saati as yoldayimAktiflikSaati,
                whatsapp_link as whatsappLink
           FROM ilanlar
          WHERE TIMESTAMPDIFF(MINUTE, created_at, NOW()) >= COALESCE(${sureSutun}, 0)
            AND status = 'Başvuru Açık'
            AND event_date >= CURDATE()
          ORDER BY id DESC LIMIT 1`
      );
      if (enSonIlan && enSonIlan[0]) {
        aktifIlan = { ...enSonIlan[0], vardiya: null, vardiyalar: await ilanVardiyalari(enSonIlan[0].id) };
      }
    }

    // 3. Finans ve İstatistik Geçmişi (Çökmeyi önleyen temiz döngü)
    const [tumBasvurular]: any = await db.query('SELECT ilan_id, status, saha_durumu FROM basvurular WHERE profile_id = ?', [profileId]);
    let toplamYatacak = 0; let toplamYaten = 0;
    let konser = 0; let lansman = 0; let fuar = 0;
    const gecmis: any[] = [];

    if (Array.isArray(tumBasvurular)) {
      for (const b of tumBasvurular) {
        const [ilanDetay]: any = await db.query('SELECT title as etkinlikAdi, hourly_wage as saatlikUcret, event_date as operasyonTarihi FROM ilanlar WHERE id = ?', [b.ilan_id]);
        if (ilanDetay && ilanDetay[0]) {
          const ucret = (Number(ilanDetay[0].saatlikUcret) || 150) * 8;
          const ad = ilanDetay[0].etkinlikAdi || 'Saha Görevi';

          if (b.status === 'approved') {
            if (b.saha_durumu === 'Çıkış Yaptım') toplamYaten += ucret;
            else toplamYatacak += ucret;
          }

          const low = ad.toLowerCase();
          if (low.includes('konser') || low.includes('festival') || low.includes('psm')) konser++;
          else if (low.includes('lansman')) lansman++;
          else fuar++;

          gecmis.push({
            etkinlik_adi: ad,
            tarih: ilanDetay[0].operasyonTarihi ? String(ilanDetay[0].operasyonTarihi).split('T')[0] : '2026-06-22',
            ucret: ucret,
            durum: b.saha_durumu === 'Çıkış Yaptım' ? 'Ödendi' : 'Onaylı Hakediş'
          });
        }
      }
    }

    profil.istatistik = { konser, lansman, fuar };

    // 3b. DİNAMİK CV: Onaylanmış (approved) işleri etkinlik_turu bazında say + toplam saat
    const [cvRows]: any = await db.query(
      `SELECT i.etkinlik_turu AS tur,
              COUNT(*) AS adet,
              COALESCE(SUM(b.onaylanan_saat), 0) AS saat
         FROM basvurular b
         JOIN ilanlar i ON b.ilan_id = i.id
        WHERE b.profile_id = ? AND b.status = 'approved'
        GROUP BY i.etkinlik_turu`,
      [profileId]
    );
    const turler: Record<string, number> = { Konser: 0, Festival: 0, Tiyatro: 0, Fuar: 0, Kurumsal: 0 };
    let toplamSaat = 0;
    let toplamIs = 0;
    for (const r of Array.isArray(cvRows) ? cvRows : []) {
      const t = String(r?.tur || 'Diğer');
      const adet = Number(r?.adet) || 0;
      turler[t] = (turler[t] || 0) + adet;
      toplamSaat += Number(r?.saat) || 0;
      toplamIs += adet;
    }
    profil.cv = { turler, toplamSaat, toplamIs };

    // Bonus bakiyesini (Ayın Elemanı ödülleri) profile ekliyoruz
    const bonusBakiye = Number((profil as any).bonus_bakiye) || 0;

    // 4. Takvim İçin: Personelin İK tarafından ONAYLANMIŞ (approved) iş günleri
    // DATE_FORMAT ile saat dilimi kaymasını önlüyoruz, temiz YYYY-MM-DD string dönüyor
    const [onayliRows]: any = await db.query(`
      SELECT b.id as basvuru_id, b.saha_durumu, b.status,
             DATE_FORMAT(i.event_date, '%Y-%m-%d') as tarih,
             i.title as etkinlikAdi, i.venue as etkinlikMekani,
             i.hours_interval as calismaSaatAraligi, i.hourly_wage as saatlikUcret,
             i.whatsapp_link as whatsappLink
      FROM basvurular b
      JOIN ilanlar i ON b.ilan_id = i.id
      WHERE b.profile_id = ? AND b.status = 'approved'
      ORDER BY i.event_date ASC
    `, [profileId]);
    const onayliIsler = Array.isArray(onayliRows) ? onayliRows : [];

    // 5. Aktif ilanın asil kadrosu doldu mu? (approved sayısı >= required_staff_count)
    //    Ayrıca yedek kontenjan da dolduysa başvurular tamamen kapanır.
    let kontenjan_doldu = false;
    let yedek_doldu = false;
    if (aktifIlan?.id) {
      const [ilanInfo]: any = await db.query('SELECT required_staff_count, yedek_kontenjan FROM ilanlar WHERE id = ?', [aktifIlan.id]);
      const [asilSay]: any = await db.query(
        "SELECT COUNT(*) AS adet FROM basvurular WHERE ilan_id = ? AND status = 'approved'",
        [aktifIlan.id]
      );
      const [yedekSay]: any = await db.query(
        "SELECT COUNT(*) AS adet FROM basvurular WHERE ilan_id = ? AND status = 'backup'",
        [aktifIlan.id]
      );
      const gerekli = Number(ilanInfo?.[0]?.required_staff_count ?? 0);
      const yedekKontenjan = Number(ilanInfo?.[0]?.yedek_kontenjan ?? 0);
      const asilSayi = Number(asilSay?.[0]?.adet ?? 0);
      const yedekSayi = Number(yedekSay?.[0]?.adet ?? 0);
      kontenjan_doldu = gerekli > 0 && asilSayi >= gerekli;
      // Asil dolu VE yedek kontenjanı da dolu (ya da yedek tanımlı değil) → tamamen kapalı
      yedek_doldu = kontenjan_doldu && yedekSayi >= yedekKontenjan;
    }

    // GİZLİ YEDEK TEKLİFİ: Personele asil/yedek olduğu gösterilmez. İK/SPV "Yedek Çağır"
    // yaptığında ilgili başvuruda yedek_teklif='teklif' olur ve burada interaktif teklif döner.
    let yedekTeklif: any = null;
    try {
      const [tRows]: any = await db.query(
        `SELECT b.id AS basvuru_id, i.title AS etkinlikAdi, i.venue AS etkinlikMekani,
                i.event_date AS operasyonTarihi, i.hours_interval AS calismaSaatAraligi
           FROM basvurular b JOIN ilanlar i ON b.ilan_id = i.id
          WHERE b.profile_id = ? AND b.yedek_teklif = 'teklif'
          ORDER BY b.id DESC LIMIT 1`,
        [profileId]
      );
      if (tRows && tRows[0]) {
        yedekTeklif = {
          basvuruId: tRows[0].basvuru_id,
          etkinlikAdi: tRows[0].etkinlikAdi,
          etkinlikMekani: tRows[0].etkinlikMekani,
          operasyonTarihi: tRows[0].operasyonTarihi ? String(tRows[0].operasyonTarihi).split('T')[0] : '',
          calismaSaatAraligi: tRows[0].calismaSaatAraligi,
        };
      }
    } catch { yedekTeklif = null; }

    // Aday onay beklerken ilanları/aktif görevleri gizliyoruz
    if (onayBekliyor) {
      return NextResponse.json({
        profil,
        finans: { toplamYatacak: 0, toplamYaten: 0, bonus: 0, gecmis: [] },
        aktifIlan: fallback.aktifIlan,
        basvuruKaydi: null,
        onayliIsler: [],
        kontenjan_doldu: false,
        onayBekliyor: true,
        kayit_durumu: kayitDurumu,
        aday_notu: profil.aday_notu ?? null,
      });
    }

    return NextResponse.json({
      profil,
      finans: { toplamYatacak: toplamYatacak + bonusBakiye, toplamYaten, bonus: bonusBakiye, gecmis },
      aktifIlan,
      basvuruKaydi,
      onayliIsler,
      kontenjan_doldu,
      yedek_doldu,
      yedekTeklif,
      onayBekliyor: false,
      kayit_durumu: kayitDurumu,
    });

  } catch (error) {
    console.error('Global API Error:', error);
    return NextResponse.json(fallback);
  }
}

// Yalnızca saha yoklama bilgisini güncelleyen güvenli metot
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    // Frontend ile tam senkron: basvuru_id ve yeni_saha_durumu beklenir, alternatifleri de tanırız
    const basvuru_id = body.basvuru_id ?? body.basvuruId ?? body.id;
    const yeni_saha_durumu = body.yeni_saha_durumu ?? body.saha_durumu ?? body.durum;
    if (!basvuru_id) return NextResponse.json({ error: 'ID eksik' }, { status: 400 });

    // GİZLİ YEDEK TEKLİFİ YANITI: Personel "Kabul Et"/"Reddet" der.
    if (body.yedek_yaniti) {
      const yanit = String(body.yedek_yaniti) === 'kabul' ? 'kabul' : 'red';
      if (yanit === 'kabul') {
        // Kabul → aktif kadroya (asil) dahil edilir
        await db.query("UPDATE basvurular SET status = 'approved', yedek_teklif = 'kabul' WHERE id = ?", [basvuru_id]);
      } else {
        await db.query("UPDATE basvurular SET yedek_teklif = 'red' WHERE id = ?", [basvuru_id]);
      }
      return NextResponse.json({ success: true, yedek_yaniti: yanit });
    }

    // ÖNEMLİ: status (approved) sütununa ASLA dokunmuyoruz, sadece saha_durumu + aşama zaman damgaları.
    // Türkçe karakter/kodlama farklarına karşı toleranslı kontrol ile ilgili aşamayı tespit ediyoruz.
    const _norm = String(yeni_saha_durumu || '').toLowerCase();
    let asamaKolonu: 'gunaydin_time' | 'yoldayim_time' | 'alandayim_time' | 'cikis_time' | null = null;
    if (_norm.includes('aydın') || _norm.includes('aydin')) asamaKolonu = 'gunaydin_time';
    else if (_norm.includes('yolda')) asamaKolonu = 'yoldayim_time';
    else if (_norm.includes('aland')) asamaKolonu = 'alandayim_time';
    else if (_norm.includes('çık') || _norm.includes('cik') || _norm.includes('ıkış') || _norm.includes('ikis')) asamaKolonu = 'cikis_time';

    // asamaKolonu sabit beyaz listeden gelir, SQL enjeksiyon riski yoktur.
    if (asamaKolonu === 'alandayim_time') {
      // Alandayım = resmi saha check-in: hem aşama saatini hem check_in zaman damgasını tetikliyoruz
      await db.query(
        `UPDATE basvurular SET saha_durumu = ?, alandayim_time = DATE_FORMAT(NOW(), '%H:%i'), checked_in = 1, check_in_time = NOW() WHERE id = ?`,
        [yeni_saha_durumu, basvuru_id]
      );
    } else if (asamaKolonu) {
      await db.query(
        `UPDATE basvurular SET saha_durumu = ?, ${asamaKolonu} = DATE_FORMAT(NOW(), '%H:%i') WHERE id = ?`,
        [yeni_saha_durumu, basvuru_id]
      );
    } else {
      await db.query('UPDATE basvurular SET saha_durumu = ? WHERE id = ?', [yeni_saha_durumu, basvuru_id]);
    }

    // ESNEK ZAMAN BARI: Personel süreyi kaçırıp "Geç Bildir" ile bastıysa,
    // geç dakikayı ilgili kolona yazar. Bu alarm artık İK panelinde DEĞİL,
    // doğrudan Web → Saha Operasyon ekranında canlı gösterilir.
    const gecDakika = Number(body.gec_dakika ?? 0);
    if (gecDakika > 0 && (asamaKolonu === 'gunaydin_time' || asamaKolonu === 'yoldayim_time')) {
      const gecKolon = asamaKolonu === 'gunaydin_time' ? 'gunaydin_gec_dk' : 'yoldayim_gec_dk';
      await db.query(`UPDATE basvurular SET ${gecKolon} = ? WHERE id = ?`, [gecDakika, basvuru_id]);
    }

    return NextResponse.json({ success: true, saha_durumu: yeni_saha_durumu });
  } catch (error) {
    console.error('mobile-home PUT hatası:', error);
    return NextResponse.json({ error: 'Güncellenemedi' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const basvuruId = searchParams.get('basvuruId');

    // İptal öncesi başvurunun durumunu ve ilanını öğreniyoruz (otomatik iptal zinciri için)
    const [rows]: any = await db.query('SELECT status, ilan_id FROM basvurular WHERE id = ?', [basvuruId]);
    const eski = rows?.[0];

    await db.query('DELETE FROM basvurular WHERE id = ?', [basvuruId]);

    // Asil (approved) bir personel iptal edildiyse, en eski yedeği asile yükselt
    let yedektenAsil: number | null = null;
    if (eski?.status === 'approved') {
      yedektenAsil = await yedektenAsilAl(eski.ilan_id);
    }

    return NextResponse.json({ success: true, yedektenAsil });
  } catch (error) { return NextResponse.json({ error: 'Hata' }, { status: 500 }); }
}