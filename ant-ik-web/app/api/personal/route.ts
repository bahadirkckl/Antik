import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { db } from '@/app/lib/db';
import { benzersizReferansKodu, refKoduSahibiId } from '@/app/lib/referans';
import { yetkiZorunlu } from '@/app/lib/admin-auth';

export async function POST(request: Request) {
  try {
    // RBAC: yeni personel ekleme yetkisi (yalnızca İK ve admin)
    const yetki = await yetkiZorunlu(request, 'personel');
    if (yetki.error) return yetki.error;

    // İK ekleme formu artık fotoğraf yükler → multipart/form-data; eski JSON da desteklenir
    const ct = request.headers.get('content-type') || '';
    let body: Record<string, any> = {};
    let fotoUrl: string | null = null;

    if (ct.includes('multipart/form-data')) {
      const form = await request.formData();
      for (const [k, v] of form.entries()) {
        if (k === 'foto' || k === 'photo') continue;
        if (k === 'digerDiller' && typeof v === 'string') {
          try { body[k] = JSON.parse(v); } catch { body[k] = []; }
        } else if (k === 'kiyafetler' && typeof v === 'string') {
          try { body[k] = JSON.parse(v); } catch { body[k] = []; }
        } else {
          body[k] = typeof v === 'string' ? v : '';
        }
      }
      const file = form.get('foto') || form.get('photo');
      if (file && typeof file !== 'string' && (file as File).size > 0) {
        const f = file as File;
        const buf = Buffer.from(await f.arrayBuffer());
        const uzanti = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const adi = `personel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${uzanti}`;
        const dizin = path.join(process.cwd(), 'public', 'uploads');
        await mkdir(dizin, { recursive: true });
        await writeFile(path.join(dizin, adi), buf);
        fotoUrl = `/uploads/${adi}`;
      }
    } else {
      body = await request.json();
      fotoUrl = body.photo_url ?? null;
    }

    if (!fotoUrl) {
      return NextResponse.json({ error: 'Profil fotoğrafı zorunludur.' }, { status: 400 });
    }
    
    const {
      adSoyad,
      cinsiyet,    
      tcKimlik,
      sahaDerecesi,
      hedefHavuz,
      telefon,
      yakinTelefon,
      dogumTarihi, 
      okul,
      okulBolum,   
      okulSınıf,   
      boy,
      kilo,
      ehliyet,
      ingilizce,   // Ana İngilizce seviyesi (Örn: Var/Yok veya İleri/Orta)
      digerDiller, // Ekrandan gelecek olan nesne dizisi: [{ dil: 'Almanca', seviye: 'Orta' }]
      adres,
      mulakatNotu, // Dövme, piercing, diksiyon vb. tüm İK notları buraya gelecek
      kiyafetler,
      password,
      referansKodu // Kullanıcının kayıt olurken girdiği davet kodu (opsiyonel)
    } = body;

    const nameParts = adSoyad.trim().split(' ');
    const lastName = nameParts.length > 1 ? nameParts.pop() : '';
    const firstName = nameParts.join(' ');

    let cleanedPhone = telefon.trim();
    if (cleanedPhone.startsWith('0')) {
      cleanedPhone = cleanedPhone.substring(1);
    }

    // Gelen diller dizisini veri tabanına "Almanca (Orta), Rusça (Başlangıç)" formatında metne çevirip kaydediyoruz
    let languagesString = '';
    if (Array.isArray(digerDiller)) {
      languagesString = digerDiller.map((d: any) => `${d.dil} (${d.seviye})`).join(', ');
    } else {
      languagesString = digerDiller || '';
    }

    // Kıyafet Checkbox Kontrolleri
    const has_black_shoes = kiyafetler.includes('Siyah Ayakkabı') ? 1 : 0;
    const has_black_pants = kiyafetler.includes('Siyah Pantolon') ? 1 : 0;
    const has_white_shirt = kiyafetler.includes('Beyaz Gömlek') ? 1 : 0; 
    const has_black_jacket = kiyafetler.includes('Siyah Ceket') ? 1 : 0; 
    const has_suit = kiyafetler.includes('Takım Elbise') ? 1 : 0;
    const has_jile = kiyafetler.includes('Jile') ? 1 : 0;

    // REFERANS SİSTEMİ: Bu kullanıcıya benzersiz bir kod üret; girilen davet kodunun sahibini bul
    const yeniReferansKodu = await benzersizReferansKodu();
    const davetEdenId = await refKoduSahibiId(referansKodu);

    const [result]: any = await db.query(
      `INSERT INTO profiles (
        phone_number, password, secondary_phone, tc_identity, first_name, last_name, gender,
        role, badge_type, target_pool, birth_date, school, school_department, school_class,
        height_cm, weight_kg, has_driver_license, english_level, other_languages, address, interview_notes,
        has_black_shoes, has_black_pants, has_white_shirt, has_black_jacket, has_suit, has_jile,
        photo_url, referans_kodu, davet_eden_profile_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'staff', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    , [
      cleanedPhone, password, yakinTelefon, tcKimlik, firstName, lastName, cinsiyet,
      sahaDerecesi || 'Bronz', hedefHavuz || 'ZORLU PSM HAVUZU', dogumTarihi || null,
      okul, okulBolum, okulSınıf, boy ? parseInt(boy) : null, kilo ? parseInt(kilo) : null,
      ehliyet || 'Yok', ingilizce || 'Yok', languagesString, adres, mulakatNotu,
      has_black_shoes, has_black_pants, has_white_shirt, has_black_jacket, has_suit, has_jile,
      fotoUrl, yeniReferansKodu, davetEdenId
    ]);

    return NextResponse.json({
      success: true,
      message: 'Personel tüm detaylarıyla başarıyla kaydedildi!',
      userId: result.insertId,
      referans_kodu: yeniReferansKodu,
      davet_eden_profile_id: davetEdenId
    }, { status: 201 });

  } catch (error: any) {
    console.error('Personel kayıt hatası:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ error: 'Bu telefon numarası veya TC Kimlik No ile zaten kayıtlı bir personel var!' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Sistemsel bir hata oluştu.' }, { status: 500 });
  }
}