import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { yetkiZorunlu } from '@/app/lib/admin-auth';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    // ?vardiyalar=<ilanId> → yalnız o ilanın rol/vardiya kırılımını döner (düzenleme ekranı için)
    const vardiyaIlanId = searchParams.get('vardiyalar');
    if (vardiyaIlanId) {
      const [vRows] = await db.query(
        'SELECT id, rol_adi, baslangic, bitis, gerekli_sayi, yevmiye, sira FROM ilan_vardiyalari WHERE ilan_id = ? ORDER BY sira ASC, id ASC',
        [vardiyaIlanId]
      );
      return NextResponse.json(vRows, { status: 200 });
    }

    const [rows] = await db.query('SELECT * FROM ilanlar ORDER BY id DESC');
    return NextResponse.json(rows, { status: 200 });
  } catch (error) {
    console.error('Veri tabanı hatası:', error);
    return NextResponse.json({ error: 'İlanlar çekilemedi.' }, { status: 500 });
  }
}

// Bir ilanın rol/vardiya dizisini normalize edip kaydeder (önce siler, sonra ekler).
// Dönüş: { toplamKadro, saatAraligi } — toplam asıl kadro ve türetilmiş genel saat aralığı.
type VardiyaGirdi = { rolAdi?: string; rol_adi?: string; baslangic?: string; bitis?: string; gerekliSayi?: any; gerekli_sayi?: any; yevmiye?: any };
async function vardiyalariKaydet(ilanId: number | string, vardiyalar: VardiyaGirdi[]) {
  const temiz = (Array.isArray(vardiyalar) ? vardiyalar : [])
    .map((v) => ({
      rol_adi: String(v.rolAdi ?? v.rol_adi ?? '').trim(),
      baslangic: String(v.baslangic ?? '').trim(),
      bitis: String(v.bitis ?? '').trim(),
      gerekli_sayi: parseInt(String(v.gerekliSayi ?? v.gerekli_sayi ?? 0), 10) || 0,
      yevmiye: parseFloat(String(v.yevmiye ?? 0)) || 0,
    }))
    .filter((v) => v.rol_adi && /^\d{1,2}:\d{2}$/.test(v.baslangic) && /^\d{1,2}:\d{2}$/.test(v.bitis));

  await db.query('DELETE FROM ilan_vardiyalari WHERE ilan_id = ?', [ilanId]);
  if (temiz.length === 0) return { toplamKadro: 0, saatAraligi: null as string | null };

  for (let i = 0; i < temiz.length; i++) {
    const v = temiz[i];
    await db.query(
      'INSERT INTO ilan_vardiyalari (ilan_id, rol_adi, baslangic, bitis, gerekli_sayi, yevmiye, sira) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [ilanId, v.rol_adi, v.baslangic, v.bitis, v.gerekli_sayi, v.yevmiye, i]
    );
  }

  const toplamKadro = temiz.reduce((t, v) => t + v.gerekli_sayi, 0);
  // Genel saat aralığı: en erken başlangıç – en geç bitiş (gec kalma alarmı yine kişi vardiyasına göre hesaplanır)
  const enErken = temiz.map((v) => v.baslangic).sort()[0];
  const enGec = temiz.map((v) => v.bitis).sort().slice(-1)[0];
  return { toplamKadro, saatAraligi: `${enErken} - ${enGec}` };
}

const GECERLI_DURUMLAR = ['Başvuru Açık', 'Saha Aktif', 'Kadro Tamamlandı', 'Geçmiş Etkinlik'];

// Proje adından güvenli, kısa bir slug üretir (Türkçe karakterler sadeleştirilir)
function slugYap(metin: string): string {
  const harita: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u' };
  return String(metin || 'proje')
    .toLowerCase()
    .replace(/[çğıİöşü]/g, (c) => harita[c] || c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'proje';
}

// Projeye özel tek kullanımlık süpervizör giriş kombinasyonu üretir.
// Kullanıcı adı: spv-<projeadi>-<ggaayy> · Şifre: 6 haneli rastgele güvenli sayı
function spvKombinasyonUret(baslik: string, eventDate: any, ilanId: number): { kullanici: string; sifre: string } {
  const d = eventDate ? new Date(eventDate) : new Date();
  const tarih = Number.isNaN(d.getTime())
    ? ''
    : `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getFullYear()).slice(-2)}`;
  const kullanici = `spv-${slugYap(baslik)}-${tarih || ilanId}`;
  const sifre = String(Math.floor(100000 + Math.random() * 900000)); // 6 hane
  return { kullanici, sifre };
}

// İlan güncellemeleri:
//  - aksiyon: 'durum'   → etkinlik durumunu değiştir (Kadro Tamamlandı / Geçmiş Etkinlik / geri al)
//  - aksiyon: 'duzenle' → kadro/saat/tarih gibi alanları düzenle (Geçmiş Etkinlik kilitlidir)
//  - aksiyon yok        → Saha WhatsApp grup linki güncelleme (operasyon paneli)
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const ilan_id = body.ilan_id ?? body.ilanId ?? body.id;
    if (!ilan_id) {
      return NextResponse.json({ error: 'ilan_id zorunludur.' }, { status: 400 });
    }

    const aksiyon = String(body.aksiyon ?? '');

    // ---- DURUM DEĞİŞTİR (Kadro Tamamlandı / Etkinliği Tamamla) ----
    if (aksiyon === 'durum') {
      const yetki = await yetkiZorunlu(request, 'etkinlik');
      if (yetki.error) return yetki.error;

      const yeni = String(body.yeni_durum ?? body.durum ?? '');
      if (!GECERLI_DURUMLAR.includes(yeni)) {
        return NextResponse.json({ error: 'Geçersiz durum.' }, { status: 400 });
      }
      // ETKİNLİĞİ TAMAMLA → projeye özel dinamik süpervizör hesabı otomatik kapatılır.
      if (yeni === 'Geçmiş Etkinlik') {
        await db.query('UPDATE ilanlar SET status = ?, spv_aktif = 0 WHERE id = ?', [yeni, ilan_id]);
      } else {
        await db.query('UPDATE ilanlar SET status = ? WHERE id = ?', [yeni, ilan_id]);
      }
      return NextResponse.json({ success: true, ilan_id, status: yeni }, { status: 200 });
    }

    // ---- DİNAMİK SÜPERVİZÖR GİRİŞİ ÜRET (projeye özel, tek kullanımlık) ----
    if (aksiyon === 'spv-uret') {
      const yetki = await yetkiZorunlu(request, 'operasyon');
      if (yetki.error) return yetki.error;

      const [r]: any = await db.query('SELECT title, event_date, spv_kullanici, spv_sifre, spv_aktif FROM ilanlar WHERE id = ?', [ilan_id]);
      if (!r?.length) return NextResponse.json({ error: 'İlan bulunamadı.' }, { status: 404 });
      const mevcut = r[0];

      // Zaten aktif bir kombinasyon varsa ve yenileme istenmediyse onu döndür.
      const yenile = body.yenile === true || body.yenile === 'true';
      if (mevcut.spv_kullanici && mevcut.spv_aktif === 1 && !yenile) {
        return NextResponse.json({ success: true, ilan_id, kullanici: mevcut.spv_kullanici, sifre: mevcut.spv_sifre, aktif: true }, { status: 200 });
      }

      const { kullanici, sifre } = spvKombinasyonUret(mevcut.title, mevcut.event_date, Number(ilan_id));
      await db.query('UPDATE ilanlar SET spv_kullanici = ?, spv_sifre = ?, spv_aktif = 1 WHERE id = ?', [kullanici, sifre, ilan_id]);
      return NextResponse.json({ success: true, ilan_id, kullanici, sifre, aktif: true, yenilendi: yenile }, { status: 200 });
    }

    // ---- DİNAMİK SÜPERVİZÖR GİRİŞİNİ KAPAT ----
    if (aksiyon === 'spv-kapat') {
      const yetki = await yetkiZorunlu(request, 'operasyon');
      if (yetki.error) return yetki.error;
      await db.query('UPDATE ilanlar SET spv_aktif = 0 WHERE id = ?', [ilan_id]);
      return NextResponse.json({ success: true, ilan_id, aktif: false }, { status: 200 });
    }

    // ---- DÜZENLE (son dakika kadro/saat/tarih revizesi) ----
    if (aksiyon === 'duzenle') {
      const yetki = await yetkiZorunlu(request, 'etkinlik');
      if (yetki.error) return yetki.error;

      const [r]: any = await db.query('SELECT status FROM ilanlar WHERE id = ?', [ilan_id]);
      if (!r?.length) return NextResponse.json({ error: 'İlan bulunamadı.' }, { status: 404 });
      if (r[0].status === 'Geçmiş Etkinlik') {
        return NextResponse.json({ error: 'Tamamlanmış (geçmiş) etkinlikler düzenlenemez.' }, { status: 403 });
      }

      const d = body.degerler ?? body.data ?? {};

      // Vardiyalar gönderildiyse: kırılımı yenile, toplam kadro ve saat aralığını ondan türet.
      let vardiyaSaatAraligi: string | null = null;
      let vardiyaKadro: number | null = null;
      if (Array.isArray(d.vardiyalar)) {
        const sonuc = await vardiyalariKaydet(ilan_id, d.vardiyalar);
        vardiyaSaatAraligi = sonuc.saatAraligi;
        vardiyaKadro = sonuc.toplamKadro > 0 ? sonuc.toplamKadro : null;
      }

      const saatAraligi = vardiyaSaatAraligi
        ?? (d.baslangicSaati && d.bitisSaati ? `${d.baslangicSaati} - ${d.bitisSaati}` : (d.calismaSaatAraligi ?? null));
      const hedefKadroDegeri = vardiyaKadro
        ?? (d.hedefKadro !== undefined && d.hedefKadro !== '' ? parseInt(d.hedefKadro, 10) : null);

      await db.query(
        `UPDATE ilanlar SET
            title = COALESCE(?, title),
            event_date = COALESCE(?, event_date),
            hours_interval = COALESCE(?, hours_interval),
            required_staff_count = COALESCE(?, required_staff_count),
            hourly_wage = COALESCE(?, hourly_wage),
            quota_elmas = COALESCE(?, quota_elmas),
            quota_altin = COALESCE(?, quota_altin),
            quota_gumus = COALESCE(?, quota_gumus),
            quota_bronz = COALESCE(?, quota_bronz),
            yedek_kontenjan = COALESCE(?, yedek_kontenjan)
          WHERE id = ?`,
        [
          d.etkinlikAdi ? String(d.etkinlikAdi) : null,
          d.operasyonTarihi ? String(d.operasyonTarihi) : null,
          saatAraligi,
          hedefKadroDegeri,
          d.saatlikUcret !== undefined && d.saatlikUcret !== '' ? parseFloat(d.saatlikUcret) : null,
          d.kontenjanElmas !== undefined && d.kontenjanElmas !== '' ? parseInt(d.kontenjanElmas, 10) : null,
          d.kontenjanAltin !== undefined && d.kontenjanAltin !== '' ? parseInt(d.kontenjanAltin, 10) : null,
          d.kontenjanGumus !== undefined && d.kontenjanGumus !== '' ? parseInt(d.kontenjanGumus, 10) : null,
          d.kontenjanBronz !== undefined && d.kontenjanBronz !== '' ? parseInt(d.kontenjanBronz, 10) : null,
          d.yedekKontenjan !== undefined && d.yedekKontenjan !== '' ? parseInt(d.yedekKontenjan, 10) : null,
          ilan_id,
        ]
      );
      return NextResponse.json({ success: true, ilan_id }, { status: 200 });
    }

    // ---- VARSAYILAN: WhatsApp grup linki güncelleme (operasyon) ----
    const yetki = await yetkiZorunlu(request, 'operasyon');
    if (yetki.error) return yetki.error;

    const whatsapp_link = body.whatsapp_link ?? body.whatsappLink ?? null;
    await db.query('UPDATE ilanlar SET whatsapp_link = ? WHERE id = ?', [whatsapp_link, ilan_id]);
    return NextResponse.json({ success: true, ilan_id, whatsapp_link }, { status: 200 });
  } catch (error) {
    console.error('İlan güncelleme hatası:', error);
    return NextResponse.json({ error: 'İlan güncellenemedi.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    // RBAC: ilan oluşturma Etkinlik Yönetimi yetkisi gerektirir
    const yetki = await yetkiZorunlu(request, 'etkinlik');
    if (yetki.error) return yetki.error;

    const body = await request.json();
    
    const {
      etkinlikAdi,
      isDetayiOzet,
      etkinlikMekani, // Elle yazılan veya seçilen mekan gelecek
      calismaSaatAraligi,
      operasyonTarihi,
      haritaKonumLinki,
      hedefDataHavuzu,
      sahaKurallari,
      saatlikUcret,
      hedefKadroSayisi,
      // YENİ ALANLAR
      projeId,
      firmaIsmi,
      spvSayisi,
      toplantiNotlari,
      // YENİ RÜTBE KONTENJANLARI
      kontenjanElmas,
      kontenjanAltin,
      kontenjanGumus,
      kontenjanBronz,
      // YEDEK KONTENJAN + KADEMELİ RÜTBE DAKİKALARI (dinamik)
      yedekKontenjan,
      elmasSure,
      altinSure,
      gumusSure,
      bronzSure,
      // DİNAMİK BUTON ZAMANLAMA (etkinlik saatinden kaç saat önce aktif olsun)
      gunaydinAktiflikSaati,
      yoldayimAktiflikSaati,
      // SAHA WHATSAPP GRUP LİNKİ (yalnız kabul edilen personele mobilde gösterilir)
      whatsappGrupLinki,
      // ROL & VARDIYA KIRILIMI (dinamik): [{ rolAdi, baslangic, bitis, gerekliSayi, yevmiye }]
      vardiyalar
    } = body;

    const waLink = String(whatsappGrupLinki || '').trim();
    if (!waLink) {
      return NextResponse.json({ error: 'WhatsApp grup linki zorunludur.' }, { status: 400 });
    }

    // Vardiyalar tanımlandıysa toplam kadro ve genel saat aralığı bunlardan türetilir.
    const vardiyaListesi: VardiyaGirdi[] = Array.isArray(vardiyalar) ? vardiyalar : [];
    const vardiyaToplamKadro = vardiyaListesi.reduce(
      (t, v) => t + (parseInt(String(v.gerekliSayi ?? v.gerekli_sayi ?? 0), 10) || 0),
      0
    );
    const efektifKadro = vardiyaToplamKadro > 0 ? vardiyaToplamKadro : (hedefKadroSayisi ? parseInt(hedefKadroSayisi) : 0);

    const [result]: any = await db.query(
      `INSERT INTO ilanlar (
        title, description, venue, hours_interval, event_date, 
        map_link, target_pool, dress_code, hourly_wage, required_staff_count,
        proje_id, firma_ismi, spv_sayisi, toplanti_notlari,
        quota_elmas, quota_altin, quota_gumus, quota_bronz,
        yedek_kontenjan, elmas_sure, altin_sure, gumus_sure, bronz_sure,
        gunaydin_aktiflik_saati, yoldayim_aktiflik_saati, whatsapp_link, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Başvuru Açık')`
    , [
      etkinlikAdi,
      isDetayiOzet,
      etkinlikMekani,
      calismaSaatAraligi,
      operasyonTarihi,
      haritaKonumLinki,
      hedefDataHavuzu,
      sahaKurallari,
      saatlikUcret ? parseFloat(saatlikUcret) : 0,
      efektifKadro,
      projeId ? parseInt(projeId) : null,
      firmaIsmi || null,
      spvSayisi ? parseInt(spvSayisi) : null,
      toplantiNotlari || null,
      kontenjanElmas ? parseInt(kontenjanElmas) : 0,
      kontenjanAltin ? parseInt(kontenjanAltin) : 0,
      kontenjanGumus ? parseInt(kontenjanGumus) : 0,
      kontenjanBronz ? parseInt(kontenjanBronz) : 0,
      yedekKontenjan ? parseInt(yedekKontenjan) : 0,
      elmasSure !== undefined && elmasSure !== '' ? parseInt(elmasSure) : 0,
      altinSure !== undefined && altinSure !== '' ? parseInt(altinSure) : 10,
      gumusSure !== undefined && gumusSure !== '' ? parseInt(gumusSure) : 20,
      bronzSure !== undefined && bronzSure !== '' ? parseInt(bronzSure) : 30,
      gunaydinAktiflikSaati ? parseInt(gunaydinAktiflikSaati) : 3,
      yoldayimAktiflikSaati ? parseInt(yoldayimAktiflikSaati) : 2,
      waLink
    ]);

    // Rol/vardiya kırılımını kaydet + (vardiya varsa) genel saat aralığını güncelle
    if (vardiyaListesi.length > 0) {
      const { saatAraligi } = await vardiyalariKaydet(result.insertId, vardiyaListesi);
      if (saatAraligi) {
        await db.query('UPDATE ilanlar SET hours_interval = ? WHERE id = ?', [saatAraligi, result.insertId]);
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Rol & vardiya kırılımlı ilan başarıyla yayınlandı!', 
      ilanId: result.insertId 
    }, { status: 201 });

  } catch (error) {
    console.error('İlan oluşturma hatası:', error);
    return NextResponse.json({ error: 'İlan oluşturulamadı.' }, { status: 500 });
  }
}

// İlanı (projeyi) tamamen sil: yanlışlıkla açılan veya iptal olan işler için.
// İlişkili başvurular da temizlenir (yetim kayıt bırakılmaz).
export async function DELETE(request: Request) {
  try {
    const yetki = await yetkiZorunlu(request, 'etkinlik');
    if (yetki.error) return yetki.error;

    const { searchParams } = new URL(request.url);
    const ilanId = searchParams.get('id') ?? searchParams.get('ilan_id') ?? searchParams.get('ilanId');
    if (!ilanId) {
      return NextResponse.json({ error: 'id (ilan_id) zorunludur.' }, { status: 400 });
    }

    await db.query('DELETE FROM basvurular WHERE ilan_id = ?', [ilanId]);
    await db.query('DELETE FROM ilan_vardiyalari WHERE ilan_id = ?', [ilanId]);
    await db.query('DELETE FROM ilanlar WHERE id = ?', [ilanId]);
    return NextResponse.json({ success: true, ilan_id: ilanId }, { status: 200 });
  } catch (error) {
    console.error('İlan silme hatası:', error);
    return NextResponse.json({ error: 'İlan silinemedi.' }, { status: 500 });
  }
}