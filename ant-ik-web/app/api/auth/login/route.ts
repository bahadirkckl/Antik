import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { db } from '@/app/lib/db';
import { ADMIN_COOKIE, STAFF_COOKIE, SPV_COOKIE } from '@/app/lib/admin-auth';

// Saklanan parola bcrypt hash'i ise bcrypt ile, değilse düz metin karşılaştırması
// (eski/legacy kayıtlarla geriye dönük uyum) ile doğrular.
async function sifreDogru(girilen: string, saklanan: string): Promise<boolean> {
  if (!saklanan) return false;
  if (/^\$2[aby]\$/.test(saklanan)) {
    try {
      return await bcrypt.compare(girilen, saklanan);
    } catch {
      return false;
    }
  }
  return girilen === saklanan;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { phone_number, password } = body;
    // 'admin' (Yönetim) veya 'staff' (Personel) giriş tipi
    const accountType = body.account_type ?? body.accountType ?? 'staff';

    // Tek alan hem telefon hem e-posta olabilir
    const identifierRaw = String(phone_number ?? body.email ?? body.identifier ?? '').trim();
    if (!identifierRaw || !password) {
      return NextResponse.json({ error: 'Lütfen tüm alanları doldurun.' }, { status: 400 });
    }

    // E-posta değilse baştaki '0'ı temizle (telefon formatı)
    const isEmail = identifierRaw.includes('@');
    const identifier = !isEmail && identifierRaw.startsWith('0') ? identifierRaw.substring(1) : identifierRaw;

    // ===================== YÖNETİM GİRİŞİ (admin_users / RBAC) =====================
    if (accountType === 'admin') {
      const [rows]: any = await db.query(
        'SELECT id, full_name, role, password FROM admin_users WHERE phone_number = ? OR email = ? LIMIT 1',
        [identifier, identifierRaw]
      );

      const u = rows?.[0];
      if (!u || !(await sifreDogru(password, u.password))) {
        return NextResponse.json({ error: 'Yönetici bilgileri hatalı!' }, { status: 401 });
      }

      const res = NextResponse.json(
        { success: true, user: { id: u.id, name: u.full_name, role: u.role, panel: 'admin' } },
        { status: 200 }
      );

      res.cookies.set(ADMIN_COOKIE, String(u.id), {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 12, // 12 saat
      });

      return res;
    }

    // ===== DİNAMİK SÜPERVİZÖR GİRİŞİ (projeye özel, tek kullanımlık) =====
    // Kullanıcı adı "spv-..." biçimindedir ve ilanlar.spv_kullanici alanında saklanır.
    // Yalnızca spv_aktif = 1 olan (etkinliği tamamlanmamış) hesaplar geçerlidir.
    if (/^spv-/i.test(identifierRaw)) {
      const [spvRows]: any = await db.query(
        'SELECT id, title, spv_sifre FROM ilanlar WHERE spv_kullanici = ? AND spv_aktif = 1 ORDER BY id DESC LIMIT 1',
        [identifierRaw.toLowerCase()]
      );
      const spv = spvRows?.[0];
      if (!spv || String(spv.spv_sifre) !== String(password)) {
        return NextResponse.json({ error: 'Süpervizör giriş bilgileri hatalı veya bu etkinlik kapanmış!' }, { status: 401 });
      }
      const res = NextResponse.json(
        { success: true, user: { id: `spv-${spv.id}`, name: 'Saha Süpervizörü', role: 'supervizor', dinamikSpv: true, ilanId: spv.id, panel: 'staff' } },
        { status: 200 }
      );
      // Dinamik süpervizör oturumu: ilgili ilanın id'sini ayrı bir cookie'de tutarız.
      res.cookies.set(SPV_COOKIE, String(spv.id), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 });
      // Başka bir oturum varsa temizle (karışmasın)
      res.cookies.set(STAFF_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
      res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
      return res;
    }

    // ===================== PERSONEL GİRİŞİ (profiles) =====================
    const [rows]: any = await db.query(
      'SELECT id, first_name, last_name, role, badge_type, password FROM profiles WHERE phone_number = ? OR email = ? LIMIT 1',
      [identifier, identifierRaw]
    );

    const user = rows?.[0];
    if (!user || !(await sifreDogru(password, user.password))) {
      return NextResponse.json({ error: 'Telefon numarası/e-posta veya şifre hatalı!' }, { status: 401 });
    }

    const res = NextResponse.json(
      {
        success: true,
        user: {
          id: user.id,
          name: `${user.first_name} ${user.last_name}`,
          role: user.role,
          badge: user.badge_type,
          panel: 'staff',
        },
      },
      { status: 200 }
    );

    // Mobil oturumu: giriş yapan profilin id'sini cookie'de tut (mobile-home bunu çözer)
    res.cookies.set(STAFF_COOKIE, String(user.id), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 saat
    });

    return res;
  } catch (error) {
    console.error('Giriş hatası:', error);
    return NextResponse.json({ error: 'Sunucu hatası oluştu.' }, { status: 500 });
  }
}
