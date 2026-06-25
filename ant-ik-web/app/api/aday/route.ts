import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { db } from '@/app/lib/db';
import { yetkiZorunlu } from '@/app/lib/admin-auth';

const GECERLI_HAVUZLAR = ['ZORLU PSM HAVUZU', 'MICE HAVUZU', 'IFM HAVUZU', 'X HAVUZU'];
const GECERLI_RUTBELER = ['Elmas', 'Altın', 'Gümüş', 'Bronz'];

// =========================================================================
// ADAY PERSONEL YÖNETİMİ (yalnızca İK + Admin)
// GET: Dışarıdan kayıt olmuş adayları (kayit_durumu) sayfalı listeler.
// PUT: Aday için aksiyon — 'cagir' (görüşmeye çağır), 'aktif' (Bronz üye yap), 'reddet'.
// =========================================================================

export async function GET(request: Request) {
  try {
    const yetki = await yetkiZorunlu(request, 'personel');
    if (yetki.error) return yetki.error;

    const { searchParams } = new URL(request.url);
    const durum = searchParams.get('durum') || 'aday'; // 'aday' = onay_bekliyor + gorusmeye_cagrildi
    const q = (searchParams.get('q') || '').trim();
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const offset = (page - 1) * limit;

    const kosullar: string[] = [];
    const params: any[] = [];

    if (durum === 'aday') {
      kosullar.push("kayit_durumu IN ('onay_bekliyor','gorusmeye_cagrildi')");
    } else if (['onay_bekliyor', 'gorusmeye_cagrildi', 'aktif', 'reddedildi'].includes(durum)) {
      kosullar.push('kayit_durumu = ?');
      params.push(durum);
    }

    if (q) {
      kosullar.push("(CONCAT(first_name,' ',last_name) LIKE ? OR phone_number LIKE ? OR tc_no LIKE ? OR email LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    const whereSql = kosullar.length ? `WHERE ${kosullar.join(' AND ')}` : '';

    const [sayiRows]: any = await db.query(`SELECT COUNT(*) AS total FROM profiles ${whereSql}`, params);
    const total = Number(sayiRows?.[0]?.total ?? 0);

    const [rows]: any = await db.query(
      `SELECT id, first_name, last_name, phone_number, email, tc_no, gender,
              birth_date, height_cm, weight_kg,
              school, school_department, school_class, has_driver_license, ehliyet_sinifi,
              english_level, ikinci_dil, other_languages, address, iban, target_pool,
              has_black_shoes, ayakkabi_no, has_black_jacket, ceket_beden, has_suit, takim_beden, has_jile, jile_beden,
              photo_url, kayit_durumu, aday_notu, interview_notes, kayit_tarihi, badge_type
         FROM profiles
         ${whereSql}
         ORDER BY kayit_tarihi DESC, id DESC
         LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const adaylar = (Array.isArray(rows) ? rows : []).map((r: any) => ({
      id: r.id,
      first_name: r.first_name || '',
      last_name: r.last_name || '',
      adSoyad: `${r.first_name || ''} ${r.last_name || ''}`.trim(),
      telefon: r.phone_number || '—',
      email: r.email || null,
      tc: r.tc_no || '—',
      cinsiyet: r.gender || '—',
      dogumTarihi: r.birth_date ? String(r.birth_date).split('T')[0] : null,
      boy: r.height_cm ?? null,
      kilo: r.weight_kg ?? null,
      okul: r.school || null,
      bolum: r.school_department || null,
      sinif: r.school_class || null,
      ehliyet: r.has_driver_license || 'Yok',
      ehliyetSinifi: r.ehliyet_sinifi || null,
      ingilizce: r.english_level || 'Yok',
      ikinciDil: r.ikinci_dil || r.other_languages || null,
      adres: r.address || null,
      iban: r.iban || null,
      havuz: r.target_pool || null,
      demirbas: {
        siyahAyakkabi: !!r.has_black_shoes, ayakkabiNo: r.ayakkabi_no || null,
        ceket: !!r.has_black_jacket, ceketBeden: r.ceket_beden || null,
        takimElbise: !!r.has_suit, takimBeden: r.takim_beden || null,
        jile: !!r.has_jile, jileBeden: r.jile_beden || null,
      },
      photo_url: r.photo_url || null,
      kayit_durumu: r.kayit_durumu,
      aday_notu: r.aday_notu || null,
      interview_notes: r.interview_notes || null,
      kayit_tarihi: r.kayit_tarihi ? String(r.kayit_tarihi).replace('T', ' ').slice(0, 16) : null,
      badge_type: r.badge_type,
    }));

    return NextResponse.json({
      adaylar,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasMore: offset + adaylar.length < total,
    });
  } catch (error) {
    console.error('Aday GET hatası:', error);
    return NextResponse.json({ error: 'Adaylar listelenemedi.', detay: String(error) }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const yetki = await yetkiZorunlu(request, 'personel');
    if (yetki.error) return yetki.error;

    const body = await request.json();
    const profile_id = body.profile_id ?? body.profileId ?? body.id;
    const aksiyon = String(body.aksiyon ?? body.action ?? '');
    const not = body.not ?? body.aday_notu ?? null;

    if (!profile_id || !aksiyon) {
      return NextResponse.json({ error: 'profile_id ve aksiyon zorunludur.' }, { status: 400 });
    }

    if (aksiyon === 'cagir') {
      // Ofis görüşmesine çağır (bildirim: mobilde uyarı olarak görünür)
      await db.query(
        "UPDATE profiles SET kayit_durumu = 'gorusmeye_cagrildi', aday_notu = ? WHERE id = ?",
        [not ? String(not) : 'Ofis görüşmesi için sizinle iletişime geçeceğiz.', profile_id]
      );
      return NextResponse.json({ success: true, kayit_durumu: 'gorusmeye_cagrildi' });
    }

    // GÜNCELLE: İK mülakat esnasında adayın bilgilerini düzenler
    if (aksiyon === 'guncelle') {
      const d = body.degerler ?? body.data ?? {};
      const ehliyet = String(d.ehliyet ?? 'Yok') === 'Var' ? 'Var' : 'Yok';
      const db_ = d.demirbas ?? {};
      const bool01 = (v: any) => (v === true || v === 1 || v === '1' ? 1 : 0);
      const siyahAyakkabi = bool01(db_.siyahAyakkabi);
      const ceket = bool01(db_.ceket);
      const takimElbise = bool01(db_.takimElbise);
      const jile = bool01(db_.jile);
      await db.query(
        `UPDATE profiles SET
            first_name = ?, last_name = ?, email = ?, tc_no = ?, gender = ?, birth_date = ?,
            height_cm = ?, weight_kg = ?,
            school = ?, school_department = ?, school_class = ?,
            has_driver_license = ?, ehliyet_sinifi = ?,
            english_level = ?, ikinci_dil = ?, other_languages = ?,
            address = ?, iban = ?, interview_notes = ?,
            has_black_shoes = ?, ayakkabi_no = ?, has_black_jacket = ?, ceket_beden = ?,
            has_suit = ?, takim_beden = ?, has_jile = ?, jile_beden = ?
          WHERE id = ?`,
        [
          String(d.first_name ?? '').trim() || null,
          String(d.last_name ?? '').trim() || null,
          String(d.email ?? '').trim() || null,
          String(d.tc ?? '').trim() || null,
          String(d.cinsiyet ?? '').trim() || null,
          d.dogumTarihi || null,
          d.boy ? parseInt(String(d.boy), 10) || null : null,
          d.kilo ? parseInt(String(d.kilo), 10) || null : null,
          String(d.okul ?? '').trim() || null,
          String(d.bolum ?? '').trim() || null,
          String(d.sinif ?? '').trim() || null,
          ehliyet,
          ehliyet === 'Var' ? (String(d.ehliyetSinifi ?? '').trim() || null) : null,
          String(d.ingilizce ?? 'Yok').trim() || 'Yok',
          String(d.ikinciDil ?? '').trim() || null,
          String(d.ikinciDil ?? '').trim() || null,
          String(d.adres ?? '').trim() || null,
          String(d.iban ?? '').replace(/\s+/g, '').toUpperCase() || null,
          String(d.interview_notes ?? '').trim() || null,
          siyahAyakkabi,
          siyahAyakkabi ? (String(db_.ayakkabiNo ?? '').trim() || null) : null,
          ceket,
          ceket ? (String(db_.ceketBeden ?? '').trim() || null) : null,
          takimElbise,
          takimElbise ? (String(db_.takimBeden ?? '').trim() || null) : null,
          jile,
          jile ? (String(db_.jileBeden ?? '').trim() || null) : null,
          profile_id,
        ]
      );
      return NextResponse.json({ success: true, message: 'Aday bilgileri güncellendi.' });
    }

    // AKTİVASYON: havuz + rütbe + (kullanıcı adı = telefon) + şifre ile hesabı aç
    if (aksiyon === 'aktif') {
      const havuz = GECERLI_HAVUZLAR.includes(String(body.havuz)) ? String(body.havuz) : 'ZORLU PSM HAVUZU';
      const rutbe = GECERLI_RUTBELER.includes(String(body.rutbe)) ? String(body.rutbe) : 'Bronz';
      const sifre = String(body.sifre ?? '').trim();
      if (sifre.length < 4) {
        return NextResponse.json({ error: 'Aktivasyon için en az 4 karakterli bir şifre belirleyin.' }, { status: 400 });
      }
      const sifreHash = await bcrypt.hash(sifre, 10);
      await db.query(
        `UPDATE profiles
            SET kayit_durumu = 'aktif', role = 'staff', badge_type = ?, target_pool = ?,
                password = ?, aday_notu = NULL
          WHERE id = ?`,
        [rutbe, havuz, sifreHash, profile_id]
      );
      // Kullanıcı adı = telefon numarası (profiles.phone_number zaten bu)
      const [pr]: any = await db.query('SELECT phone_number FROM profiles WHERE id = ?', [profile_id]);
      return NextResponse.json({
        success: true,
        kayit_durumu: 'aktif',
        badge_type: rutbe,
        havuz,
        kullanici_adi: pr?.[0]?.phone_number ?? null,
      });
    }

    if (aksiyon === 'reddet') {
      await db.query("UPDATE profiles SET kayit_durumu = 'reddedildi' WHERE id = ?", [profile_id]);
      return NextResponse.json({ success: true, kayit_durumu: 'reddedildi' });
    }

    return NextResponse.json({ error: 'Geçersiz aksiyon.' }, { status: 400 });
  } catch (error) {
    console.error('Aday PUT hatası:', error);
    return NextResponse.json({ error: 'İşlem başarısız.', detay: String(error) }, { status: 500 });
  }
}
