import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { db } from '@/app/lib/db';

// =========================================================================
// SAHA MASRAF YÖNETİM SİSTEMİ
// POST  : Masraf ekle (personel -> onay_bekliyor, süpervizör kendi -> onaylandi)
// GET   : ?basvuruId= (SPV accordion) | ?profileId= (kendi masrafları) |
//         ?finans=1 (onaylı masraflar -> Finans paneli) | ?ilanId= (etkinlik tümü)
// PUT   : Süpervizör onay/red (aksiyon: 'onayla' | 'reddet')
// =========================================================================

export async function POST(request: Request) {
  try {
    const ct = request.headers.get('content-type') || '';
    let veri: Record<string, any> = {};
    let fisUrl: string | null = null;

    if (ct.includes('multipart/form-data')) {
      const form = await request.formData();
      for (const [k, v] of form.entries()) {
        if (k === 'fis' || k === 'photo' || k === 'foto') continue;
        veri[k] = typeof v === 'string' ? v : '';
      }
      const file = form.get('fis') || form.get('foto') || form.get('photo');
      if (file && typeof file !== 'string' && (file as File).size > 0) {
        const f = file as File;
        const buf = Buffer.from(await f.arrayBuffer());
        const uzanti = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
        const adi = `fis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${uzanti}`;
        const dizin = path.join(process.cwd(), 'public', 'uploads');
        await mkdir(dizin, { recursive: true });
        await writeFile(path.join(dizin, adi), buf);
        fisUrl = `/uploads/${adi}`;
      }
    } else {
      veri = await request.json();
      fisUrl = veri.fis_url ?? null;
    }

    const profile_id = veri.profile_id ?? veri.profileId;
    const tutar = Number(veri.tutar ?? veri.amount ?? 0);
    const aciklama = String(veri.aciklama ?? veri.description ?? '').trim();
    const ilan_id = veri.ilan_id ?? veri.ilanId ?? null;
    const basvuru_id = veri.basvuru_id ?? veri.basvuruId ?? null;

    if (!profile_id || !tutar || tutar <= 0 || !aciklama) {
      return NextResponse.json({ error: 'Tutar ve açıklama zorunludur.' }, { status: 400 });
    }

    // Girişi yapan kişinin rolünü DB'den doğrula (güvenlik): süpervizör ise kendi masrafı otomatik onaylı
    const [rolRows]: any = await db.query('SELECT role FROM profiles WHERE id = ?', [profile_id]);
    const rol = String(rolRows?.[0]?.role || 'staff');
    const supervizorMu = rol === 'supervizor';

    const durum = supervizorMu ? 'onaylandi' : 'onay_bekliyor';
    const onaylayan_id = supervizorMu ? profile_id : null;

    const [result]: any = await db.query(
      `INSERT INTO saha_masraflari
         (profile_id, ilan_id, basvuru_id, tutar, aciklama, fis_url, giren_rol, durum, onaylayan_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [profile_id, ilan_id, basvuru_id, tutar, aciklama, fisUrl, rol, durum, onaylayan_id]
    );

    return NextResponse.json(
      {
        success: true,
        masraf_id: result.insertId,
        durum,
        message: supervizorMu
          ? 'Masrafınız Süpervizör Onaylı olarak işlendi ve finansa iletildi.'
          : 'Masrafınız kaydedildi, süpervizör onayına gönderildi.',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Masraf POST hatası:', error);
    return NextResponse.json({ error: 'Masraf kaydedilemedi.', detay: String(error) }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const basvuruId = searchParams.get('basvuruId') ?? searchParams.get('basvuru_id');
    const profileId = searchParams.get('profileId') ?? searchParams.get('profile_id');
    const ilanId = searchParams.get('ilanId') ?? searchParams.get('ilan_id');
    const finans = searchParams.get('finans');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '100', 10)));
    const offset = (page - 1) * limit;

    let whereSql = '';
    const params: any[] = [];

    if (finans === '1') {
      // Finans paneli: yalnızca onaylanmış masraflar (SPV onaylı + SPV kendi)
      whereSql = "WHERE m.durum = 'onaylandi'";
    } else if (basvuruId) {
      whereSql = 'WHERE m.basvuru_id = ?';
      params.push(basvuruId);
    } else if (profileId) {
      whereSql = 'WHERE m.profile_id = ?';
      params.push(profileId);
    } else if (ilanId) {
      whereSql = 'WHERE m.ilan_id = ?';
      params.push(ilanId);
    }

    const [sayiRows]: any = await db.query(`SELECT COUNT(*) AS total FROM saha_masraflari m ${whereSql}`, params);
    const total = Number(sayiRows?.[0]?.total ?? 0);

    const [rows]: any = await db.query(
      `SELECT m.id, m.profile_id, m.ilan_id, m.basvuru_id, m.tutar, m.aciklama, m.fis_url,
              m.giren_rol, m.durum, m.onaylayan_id,
              DATE_FORMAT(m.created_at, '%Y-%m-%d %H:%i') AS tarih,
              CONCAT(p.first_name, ' ', p.last_name) AS adSoyad,
              p.iban AS iban,
              i.title AS etkinlikAdi
         FROM saha_masraflari m
         LEFT JOIN profiles p ON p.id = m.profile_id
         LEFT JOIN ilanlar i ON i.id = m.ilan_id
         ${whereSql}
         ORDER BY m.created_at DESC
         LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return NextResponse.json({
      masraflar: Array.isArray(rows) ? rows : [],
      total,
      page,
      limit,
      hasMore: offset + (Array.isArray(rows) ? rows.length : 0) < total,
    });
  } catch (error) {
    console.error('Masraf GET hatası:', error);
    return NextResponse.json({ masraflar: [], total: 0, error: 'Listelenemedi.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const masraf_id = body.masraf_id ?? body.masrafId ?? body.id;
    const aksiyon = String(body.aksiyon ?? body.action ?? '');
    const onaylayan_id = body.onaylayan_id ?? body.onaylayanId ?? null;

    if (!masraf_id || !['onayla', 'reddet'].includes(aksiyon)) {
      return NextResponse.json({ error: 'masraf_id ve geçerli aksiyon zorunludur.' }, { status: 400 });
    }

    const durum = aksiyon === 'onayla' ? 'onaylandi' : 'reddedildi';
    await db.query('UPDATE saha_masraflari SET durum = ?, onaylayan_id = ? WHERE id = ?', [durum, onaylayan_id, masraf_id]);

    return NextResponse.json({ success: true, durum });
  } catch (error) {
    console.error('Masraf PUT hatası:', error);
    return NextResponse.json({ error: 'İşlem başarısız.' }, { status: 500 });
  }
}
