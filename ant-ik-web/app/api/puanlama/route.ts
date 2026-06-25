import { NextResponse } from 'next/server';
import { db } from '@/app/lib/db';
import { adminVarsaYetkiZorunlu } from '@/app/lib/admin-auth';
import { olumsuzPuanKontrol } from '@/app/lib/ik-uyari';

// Tek bir kriter değerini puana çevirir: iyi +3, orta +1, kotu -2
function kriterPuani(deger: unknown): number {
  switch (String(deger || '').toLowerCase()) {
    case 'iyi':
      return 3;
    case 'orta':
      return 1;
    case 'kotu':
      return -2;
    default:
      return 0;
  }
}

// Toplam operasyon puanına göre rütbe belirler
function rozetBelirle(toplam: number): 'Bronz' | 'Gümüş' | 'Altın' | 'Elmas' {
  if (toplam >= 301) return 'Elmas';
  if (toplam >= 121) return 'Altın';
  if (toplam >= 36) return 'Gümüş';
  return 'Bronz'; // 0-35 ve negatifler
}

// Geçerli kriter değeri mi? (kotu/orta/iyi). Değilse null kaydederiz.
function temizKriter(deger: unknown): string | null {
  const v = String(deger || '').toLowerCase();
  return ['kotu', 'orta', 'iyi'].includes(v) ? v : null;
}

// =========================================================================
// GET: Bir başvurunun mevcut puanlama kriterlerini ve net puanını döner
// =========================================================================
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const basvuruId = searchParams.get('basvuruId') ?? searchParams.get('basvuru_id');
    if (!basvuruId) {
      return NextResponse.json({ error: 'basvuruId zorunludur.' }, { status: 400 });
    }

    const [rows]: any = await db.query(
      `SELECT id AS basvuru_id, profile_id, p_kiyafet, p_iletisim, p_disiplin, p_takim, is_net_puan
       FROM basvurular WHERE id = ?`,
      [basvuruId]
    );

    if (!rows || !rows[0]) {
      return NextResponse.json({ error: 'Başvuru bulunamadı.' }, { status: 404 });
    }

    return NextResponse.json(rows[0], { status: 200 });
  } catch (error) {
    console.error('Puanlama GET hatası:', error);
    return NextResponse.json({ error: 'Puanlama verisi çekilemedi.' }, { status: 500 });
  }
}

// =========================================================================
// POST/PUT: 5 kriteri kaydeder, is_net_puan hesaplar,
//           personelin toplam_operasyon_puani ve badge_type değerini günceller
// =========================================================================
async function puanlamaIsle(request: Request) {
  try {
    // RBAC (paylaşımlı uç): admin paneli oturumu varsa Saha Operasyon yetkisi şart;
    // mobil SPV bağlamında (admin cookie yok) izin verilir.
    const yetkiHata = await adminVarsaYetkiZorunlu(request, 'operasyon');
    if (yetkiHata) return yetkiHata;

    const body = await request.json();
    const basvuru_id = body.basvuru_id ?? body.basvuruId ?? body.id;

    if (!basvuru_id) {
      return NextResponse.json({ error: 'basvuru_id zorunludur.' }, { status: 400 });
    }

    // Kriterleri temizle (yalnızca kotu/orta/iyi kabul edilir) — p_uslub kaldırıldı
    const p_kiyafet = temizKriter(body.p_kiyafet);
    const p_iletisim = temizKriter(body.p_iletisim);
    const p_disiplin = temizKriter(body.p_disiplin);
    const p_takim = temizKriter(body.p_takim);

    // Süpervizörün serbest operasyon notu (X Havuzu detayında gösterilir)
    const operasyon_notu =
      body.operasyon_notu !== undefined && body.operasyon_notu !== null && String(body.operasyon_notu).trim() !== ''
        ? String(body.operasyon_notu)
        : null;

    // Net puan: 4 kriter puanı + sabit 10 işe katılım puanı
    const is_net_puan =
      kriterPuani(p_kiyafet) +
      kriterPuani(p_iletisim) +
      kriterPuani(p_disiplin) +
      kriterPuani(p_takim) +
      10;

    // Başvurunun sahibi personeli (profile_id) bul
    const [basvuruRows]: any = await db.query('SELECT profile_id FROM basvurular WHERE id = ?', [basvuru_id]);
    if (!basvuruRows || !basvuruRows[0]) {
      return NextResponse.json({ error: 'Başvuru bulunamadı.' }, { status: 404 });
    }
    const profile_id = basvuruRows[0].profile_id;

    // 1) Bu başvurunun kriterlerini, net puanını ve operasyon notunu kaydet (p_uslub kullanılmıyor)
    await db.query(
      `UPDATE basvurular
         SET p_kiyafet = ?, p_iletisim = ?, p_disiplin = ?, p_takim = ?, is_net_puan = ?, operasyon_notu = ?
       WHERE id = ?`,
      [p_kiyafet, p_iletisim, p_disiplin, p_takim, is_net_puan, operasyon_notu, basvuru_id]
    );

    // 2) Personelin tüm başvurularındaki net puanları topla
    const [toplamRows]: any = await db.query(
      'SELECT COALESCE(SUM(is_net_puan), 0) AS toplam FROM basvurular WHERE profile_id = ?',
      [profile_id]
    );
    const toplam_operasyon_puani = Number(toplamRows?.[0]?.toplam ?? 0);

    // 3) Toplam puana göre rütbeyi belirle
    const yeniRozet = rozetBelirle(toplam_operasyon_puani);

    // 4) Profili güncelle
    await db.query(
      'UPDATE profiles SET toplam_operasyon_puani = ?, badge_type = ? WHERE id = ?',
      [toplam_operasyon_puani, yeniRozet, profile_id]
    );

    // 5) İK ERKEN UYARI: 5+ olumsuz değerlendirme varsa İK paneline alarm düşür
    await olumsuzPuanKontrol(profile_id);

    return NextResponse.json(
      {
        success: true,
        basvuru_id,
        profile_id,
        is_net_puan,
        toplam_operasyon_puani,
        badge_type: yeniRozet,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Puanlama işleme hatası:', error);
    return NextResponse.json({ error: 'Puanlama kaydedilemedi.', detay: String(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return puanlamaIsle(request);
}

export async function PUT(request: Request) {
  return puanlamaIsle(request);
}
