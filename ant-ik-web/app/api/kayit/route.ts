import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { db } from '@/app/lib/db';
import { benzersizReferansKodu, refKoduSahibiId } from '@/app/lib/referans';

// =========================================================================
// DIŞ KAYIT (Aday Personel) — herkese açık, oturum gerektirmez.
// Yeni aday 'onay_bekliyor' durumunda kaydedilir; İK onayına kadar
// mobil uygulamada ilanları göremez.
// multipart/form-data (fotoğraf) veya application/json kabul eder.
// =========================================================================
export async function POST(request: Request) {
  try {
    const ct = request.headers.get('content-type') || '';
    let veri: Record<string, any> = {};
    let fotoUrl: string | null = null;

    if (ct.includes('multipart/form-data')) {
      const form = await request.formData();
      for (const [k, v] of form.entries()) {
        if (k === 'foto' || k === 'photo') continue;
        veri[k] = typeof v === 'string' ? v : '';
      }
      const file = form.get('foto') || form.get('photo');
      if (file && typeof file !== 'string' && (file as File).size > 0) {
        const f = file as File;
        const buf = Buffer.from(await f.arrayBuffer());
        const uzanti = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const adi = `aday_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${uzanti}`;
        const dizin = path.join(process.cwd(), 'public', 'uploads');
        await mkdir(dizin, { recursive: true });
        await writeFile(path.join(dizin, adi), buf);
        fotoUrl = `/uploads/${adi}`;
      }
    } else {
      veri = await request.json();
      fotoUrl = veri.photo_url ?? veri.foto ?? null;
    }

    const ad = (veri.ad ?? veri.first_name ?? '').toString().trim();
    const soyad = (veri.soyad ?? veri.last_name ?? '').toString().trim();
    const telefonRaw = (veri.telefon ?? veri.phone_number ?? '').toString().trim();
    const telefon = telefonRaw.startsWith('0') ? telefonRaw.substring(1) : telefonRaw;
    const email = (veri.email ?? '').toString().trim() || null;

    // NOT: Aday başvurusunda ŞİFRE alınmaz. Hesap, İK aktivasyonunda şifre tanımlanarak açılır.
    if (!ad || !soyad || !telefon || !email) {
      return NextResponse.json({ error: 'Ad, soyad, telefon ve e-posta zorunludur.' }, { status: 400 });
    }

    // Telefon zaten kayıtlı mı?
    const [varMi]: any = await db.query('SELECT id FROM profiles WHERE phone_number = ?', [telefon]);
    if (varMi?.length) {
      return NextResponse.json({ error: 'Bu telefon numarası ile zaten bir kayıt var.' }, { status: 409 });
    }

    const refKodu = await benzersizReferansKodu();

    // Davet kodu girilmişse davet edenin id'sini bul
    let davetEden: number | null = null;
    const girilenRef = (veri.referansKodu ?? veri.referans_kodu ?? '').toString().trim();
    if (girilenRef) {
      davetEden = await refKoduSahibiId(girilenRef);
    }

    const iban = (veri.iban ?? veri.IBAN ?? '').toString().trim().replace(/\s+/g, '').toUpperCase() || null;

    // İngilizce seviyesi: A1..C2 veya 'Yok'
    const ingilizceSeviye = (veri.ingilizce ?? veri.english_level ?? 'Yok').toString().trim() || 'Yok';

    // 2. dil işaretliyse "Almanca (B2)" formatında kaydedilir
    const ikinciDilVar = String(veri.ikinciDilVar ?? '') === '1' || veri.ikinciDilVar === true;
    const ikinciDilAd = (veri.ikinciDil ?? '').toString().trim();
    const ikinciDilSeviye = (veri.ikinciDilSeviye ?? '').toString().trim();
    const ikinciDilMetni = ikinciDilVar && ikinciDilAd
      ? `${ikinciDilAd}${ikinciDilSeviye ? ` (${ikinciDilSeviye})` : ''}`
      : null;

    // Fiziksel & demirbaş
    const boy = veri.boy ? parseInt(String(veri.boy), 10) || null : null;
    const kilo = veri.kilo ? parseInt(String(veri.kilo), 10) || null : null;

    // Eğitim
    const okul = (veri.okul ?? veri.school ?? '').toString().trim() || null;
    const bolum = (veri.bolum ?? veri.school_department ?? '').toString().trim() || null;
    const sinif = (veri.sinif ?? veri.school_class ?? '').toString().trim() || null;

    // Ehliyet
    const ehliyet = (veri.ehliyet ?? '').toString().trim() === 'Var' ? 'Var' : 'Yok';
    const ehliyetSinifi = ehliyet === 'Var' ? ((veri.ehliyetSinifi ?? '').toString().trim() || null) : null;

    // Demirbaş kalıpları (Siyah Ayakkabı / Ceket / Takım Elbise / Jile) + beden/numara
    const ondalik = (v: any) => String(v ?? '') === '1' || v === true || v === 1;
    const siyahAyakkabi = ondalik(veri.siyahAyakkabi) ? 1 : 0;
    const ceket = ondalik(veri.ceket) ? 1 : 0;
    const takimElbise = ondalik(veri.takimElbise) ? 1 : 0;
    const jile = ondalik(veri.jile) ? 1 : 0;
    const ayakkabiNo = siyahAyakkabi ? ((veri.ayakkabiNo ?? '').toString().trim() || null) : null;
    const ceketBeden = ceket ? ((veri.ceketBeden ?? '').toString().trim() || null) : null;
    const takimBeden = takimElbise ? ((veri.takimBeden ?? '').toString().trim() || null) : null;
    const jileBeden = jile ? ((veri.jileBeden ?? '').toString().trim() || null) : null;

    const [result]: any = await db.query(
      `INSERT INTO profiles
        (first_name, last_name, phone_number, email, password, tc_no, tc_identity,
         birth_date, gender, height_cm, weight_kg,
         school, school_department, school_class, has_driver_license, ehliyet_sinifi,
         english_level, ikinci_dil, other_languages, address, iban,
         has_black_shoes, ayakkabi_no, has_black_jacket, ceket_beden, has_suit, takim_beden, has_jile, jile_beden,
         photo_url, role, badge_type, kayit_durumu, referans_kodu, davet_eden_profile_id)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'staff', 'Bronz', 'onay_bekliyor', ?, ?)`,
      [
        ad,
        soyad,
        telefon,
        email,
        veri.tcKimlik ?? veri.tc_no ?? null,
        veri.tcKimlik ?? veri.tc_identity ?? null,
        veri.dogumTarihi ?? veri.birth_date ?? null,
        veri.cinsiyet ?? veri.gender ?? null,
        boy,
        kilo,
        okul,
        bolum,
        sinif,
        ehliyet,
        ehliyetSinifi,
        ingilizceSeviye,
        ikinciDilMetni,
        ikinciDilMetni,
        veri.adres ?? veri.address ?? null,
        iban,
        siyahAyakkabi,
        ayakkabiNo,
        ceket,
        ceketBeden,
        takimElbise,
        takimBeden,
        jile,
        jileBeden,
        fotoUrl,
        refKodu,
        davetEden,
      ]
    );

    return NextResponse.json(
      {
        success: true,
        message: 'İnsan Kaynaklarımız başvurunuzu değerlendirip sizinle iletişime geçecek ve görüşmeye çağıracaktır. Teşekkür ederiz.',
        profileId: result.insertId,
        kayit_durumu: 'onay_bekliyor',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Dış kayıt hatası:', error);
    return NextResponse.json({ error: 'Kayıt sırasında bir hata oluştu.', detay: String(error) }, { status: 500 });
  }
}
