import { test, expect, APIRequestContext } from '@playwright/test';
import { adminContext, yeniContext } from '../helpers/api';
import { tek, aktifPersonelYarat, E2E_TAG } from '../helpers/db';

/**
 * SENARYO 4 — Dinamik Vardiya, Kadrolama ve Gizli Yedek Bildirim
 * - İlan birden çok vardiya kırılımıyla açılır (Kurulum 08:00 / Vestiyer 18:00; saat+yevmiye+kişi).
 * - Personel mobil ilana girer, vardiyaları görür ve birine başvurur (vardiya seçimi zorunlu).
 * - Kurulum kontenjanı dolunca admin [Kadro Tamamlandı] ile statüyü değiştirir → 'Kadrolanan İşler' sekmesine taşınır.
 * - Gizli yedek: İK 'Yedek Çağır' yapınca mobilde Kabul/Reddet teklifi düşer; kabul edilince asil kadroya yazılır.
 */
function bugunIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function vardiyaliIlanYarat(admin: APIRequestContext) {
  const res = await admin.post('/api/ilanlar', {
    data: {
      etkinlikAdi: `${E2E_TAG} Vardiya İlanı`,
      isDetayiOzet: 'E2E test ilanı',
      etkinlikMekani: 'Zorlu PSM',
      calismaSaatAraligi: '',
      haritaKonumLinki: '',
      sahaKurallari: '',
      operasyonTarihi: bugunIso(),
      hedefDataHavuzu: 'ZORLU PSM HAVUZU',
      saatlikUcret: 200,
      yedekKontenjan: 2,
      whatsappGrupLinki: 'https://chat.whatsapp.com/e2eVardiya',
      vardiyalar: [
        { rolAdi: 'Kurulum', baslangic: '08:00', bitis: '14:00', gerekliSayi: 1, yevmiye: 1000 },
        { rolAdi: 'Vestiyer', baslangic: '18:00', bitis: '23:00', gerekliSayi: 2, yevmiye: 1200 },
      ],
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const { ilanId } = await res.json();
  return ilanId as number;
}

test.describe.serial('Vardiya / Kadrolama / Gizli Yedek', () => {
  let ilanId: number;
  let kurulumId: number;
  let vestiyerId: number;

  test('ilan vardiyalarla açılır ve toplam kadro vardiyalardan türetilir (1+2=3)', async () => {
    const admin = await adminContext();
    ilanId = await vardiyaliIlanYarat(admin);

    const vardiyalar = await (await admin.get(`/api/ilanlar?vardiyalar=${ilanId}`)).json();
    expect(vardiyalar).toHaveLength(2);
    kurulumId = vardiyalar.find((v: any) => v.rol_adi === 'Kurulum').id;
    vestiyerId = vardiyalar.find((v: any) => v.rol_adi === 'Vestiyer').id;

    const ilan = await tek<any>('SELECT required_staff_count, hours_interval FROM ilanlar WHERE id = ?', [ilanId]);
    expect(Number(ilan.required_staff_count)).toBe(3);
    // Genel saat aralığı vardiyalardan türetilir (en erken–en geç)
    expect(ilan.hours_interval).toBe('08:00 - 23:00');
    await admin.dispose();
  });

  test('vardiya seçimi zorunludur; geçersiz vardiya reddedilir; geçerli seçim kabul edilir', async () => {
    const personel = await aktifPersonelYarat({ ad: `${E2E_TAG} Basvuran` });
    const ctx = await yeniContext();

    // Vardiya seçilmeden → 400
    const eksik = await ctx.post('/api/basvurular', { data: { profile_id: personel.id, ilan_id: ilanId } });
    expect(eksik.status()).toBe(400);

    // Geçersiz vardiya → 400
    const gecersiz = await ctx.post('/api/basvurular', { data: { profile_id: personel.id, ilan_id: ilanId, vardiya_id: 99999999 } });
    expect(gecersiz.status()).toBe(400);

    // Geçerli vardiya (Kurulum) → 201
    const ok = await ctx.post('/api/basvurular', { data: { profile_id: personel.id, ilan_id: ilanId, vardiya_id: kurulumId } });
    expect(ok.status(), await ok.text()).toBe(201);

    // Başvuru, seçilen vardiya ile kaydedilmeli
    const basvuru = await tek<any>('SELECT vardiya_id, status, assigned_role FROM basvurular WHERE profile_id = ? AND ilan_id = ?', [personel.id, ilanId]);
    expect(Number(basvuru.vardiya_id)).toBe(kurulumId);
    expect(basvuru.assigned_role).toBe('Kurulum');
    await ctx.dispose();
  });

  test('Kurulum kontenjanı dolunca admin [Kadro Tamamlandı] ile statüyü değiştirir', async () => {
    const admin = await adminContext();

    // Kurulum’a başvuran personeli onayla (gerekli_sayi=1 → dolar)
    const basvuru = await tek<any>('SELECT id FROM basvurular WHERE ilan_id = ? AND vardiya_id = ?', [ilanId, kurulumId]);
    const onay = await admin.put('/api/basvurular', { data: { basvuru_id: basvuru.id, yeni_durum: 'approved' } });
    expect(onay.ok()).toBeTruthy();

    // Kurulum vardiyası dolmuş olmalı (approved sayısı == gerekli_sayi)
    const dolu = await tek<any>("SELECT COUNT(*) AS adet FROM basvurular WHERE vardiya_id = ? AND status='approved'", [kurulumId]);
    const gerekli = await tek<any>('SELECT gerekli_sayi FROM ilan_vardiyalari WHERE id = ?', [kurulumId]);
    expect(Number(dolu.adet)).toBe(Number(gerekli.gerekli_sayi));

    // Admin etkinliği 'Kadro Tamamlandı'ya çeker → 'Kadrolanan İşler' sekmesi bu statüyü filtreler
    const durum = await admin.put('/api/ilanlar', { data: { ilan_id: ilanId, aksiyon: 'durum', yeni_durum: 'Kadro Tamamlandı' } });
    expect(durum.ok(), await durum.text()).toBeTruthy();
    const ilan = await tek<any>('SELECT status FROM ilanlar WHERE id = ?', [ilanId]);
    expect(ilan.status).toBe('Kadro Tamamlandı');
    await admin.dispose();
  });

  test('gizli yedek: Yedek Çağır → mobilde teklif düşer → kabul edilince asil olur', async () => {
    const admin = await adminContext();
    const yedek = await aktifPersonelYarat({ ad: `${E2E_TAG} Yedek` });

    // Yedek personel Vestiyer’e YEDEK olarak başvurur
    const ctx = await yeniContext();
    const basvurRes = await ctx.post('/api/basvurular', {
      data: { profile_id: yedek.id, ilan_id: ilanId, vardiya_id: vestiyerId, status: 'backup' },
    });
    expect(basvurRes.status(), await basvurRes.text()).toBe(201);
    const basvuru = await tek<any>('SELECT id, status FROM basvurular WHERE profile_id = ? AND ilan_id = ?', [yedek.id, ilanId]);
    expect(basvuru.status).toBe('backup');

    // İK 'Yedek Çağır' → gizli teklif
    const cagirRes = await admin.put('/api/basvurular', { data: { basvuru_id: basvuru.id, aksiyon: 'yedek_cagir' } });
    expect(cagirRes.ok()).toBeTruthy();
    expect((await tek<any>('SELECT yedek_teklif FROM basvurular WHERE id = ?', [basvuru.id])).yedek_teklif).toBe('teklif');

    // Mobil ekranda gizli Kabul/Reddet teklifi görünür
    const home = await (await ctx.get(`/api/mobile-home?profileId=${yedek.id}`)).json();
    expect(home.yedekTeklif, 'Mobilde yedek teklifi düşmeli').toBeTruthy();
    expect(Number(home.yedekTeklif.basvuruId)).toBe(Number(basvuru.id));

    // Kabul Et → asil kadroya (approved) yazılır
    const kabulRes = await ctx.put('/api/mobile-home', { data: { basvuru_id: basvuru.id, yedek_yaniti: 'kabul' } });
    expect(kabulRes.ok()).toBeTruthy();
    const sonra = await tek<any>('SELECT status, yedek_teklif FROM basvurular WHERE id = ?', [basvuru.id]);
    expect(sonra.status).toBe('approved');
    expect(sonra.yedek_teklif).toBe('kabul');

    await ctx.dispose();
    await admin.dispose();
  });
});
