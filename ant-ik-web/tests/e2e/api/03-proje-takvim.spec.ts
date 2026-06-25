import { test, expect } from '@playwright/test';
import { adminContext, yeniContext } from '../helpers/api';
import { tek, E2E_TAG } from '../helpers/db';

/**
 * SENARYO 3 — Proje Merkezi Aylık Takvim & Silme
 * - Proje eklenir; takvimde renk kodunu belirleyen alanlar (tarih + status) doğrulanır.
 *   Renkler: Taslak→Sarı, Konfirme→Yeşil, İptal→Kırmızı (durum değişimleriyle test edilir).
 * - [Projeyi Sil] → proje veritabanından kalkar ve listede/takvimde görünmez.
 *   (Onay kutusu ve sağ/sol ay gezinme okları UI spec'inde — ui/08-proje-takvim-ui.spec.ts.)
 */
function ayIso(gun: number) {
  const d = new Date();
  const yil = d.getFullYear();
  const ay = d.getMonth();
  const g = new Date(yil, ay, gun);
  return `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, '0')}-${String(g.getDate()).padStart(2, '0')}`;
}

test.describe.serial('Proje Merkezi Takvim', () => {
  test('proje oluşturulur, durum renk kodları değişir ve silinir', async () => {
    const admin = await adminContext();

    // Bu ayın 10–12’sine denk gelen bir proje
    const bas = ayIso(10);
    const bit = ayIso(12);
    const olusturRes = await admin.post('/api/projeler', {
      data: { projeAdi: `${E2E_TAG} Takvim Projesi`, firmaIsmi: 'Test Firma', mekan: 'Zorlu PSM', baslangicTarihi: bas, bitisTarihi: bit, personelIhtiyaci: 50 },
    });
    expect(olusturRes.status(), await olusturRes.text()).toBe(201);
    const { projeId } = await olusturRes.json();

    // Listede görünür + takvim bar verisi (tarih + status='taslak' → SARI)
    const liste = await (await admin.get('/api/projeler')).json();
    const proje = liste.find((p: any) => p.id === projeId);
    expect(proje, 'Proje listede olmalı').toBeTruthy();
    expect(proje.status).toBe('taslak');
    // Tarihler TZ kaymasından bağımsız doğrulanır (DB'de DATE_FORMAT ile)
    const tarihler = await tek<any>(
      "SELECT DATE_FORMAT(baslangic_tarihi, '%Y-%m-%d') AS bas, DATE_FORMAT(bitis_tarihi, '%Y-%m-%d') AS bit FROM projeler WHERE id = ?",
      [projeId]
    );
    expect(tarihler.bas).toBe(bas);
    expect(tarihler.bit).toBe(bit);
    // Bu ay içinde olduğunu doğrula (takvim bu aya yerleştirir)
    const buAy = new Date().getMonth();
    expect(new Date(bas + 'T00:00:00').getMonth()).toBe(buAy);

    // Durum: Konfirme (YEŞİL)
    let durumRes = await admin.put('/api/projeler', { data: { id: projeId, status: 'konfirme' } });
    expect(durumRes.ok()).toBeTruthy();
    expect((await tek<any>('SELECT status FROM projeler WHERE id = ?', [projeId])).status).toBe('konfirme');

    // Durum: İptal (KIRMIZI)
    durumRes = await admin.put('/api/projeler', { data: { id: projeId, status: 'iptal' } });
    expect(durumRes.ok()).toBeTruthy();
    expect((await tek<any>('SELECT status FROM projeler WHERE id = ?', [projeId])).status).toBe('iptal');

    // [Projeyi Sil] → veritabanından ve listeden kalkar
    const silRes = await admin.delete(`/api/projeler?id=${projeId}`);
    expect(silRes.ok(), await silRes.text()).toBeTruthy();
    expect(await tek<any>('SELECT id FROM projeler WHERE id = ?', [projeId])).toBeNull();
    const liste2 = await (await admin.get('/api/projeler')).json();
    expect(liste2.find((p: any) => p.id === projeId)).toBeFalsy();

    await admin.dispose();
  });

  test('oturumsuz proje oluşturma engellenir (401)', async () => {
    const ctx = await yeniContext();
    const res = await ctx.post('/api/projeler', { data: { projeAdi: `${E2E_TAG} Yetkisiz` } });
    expect(res.status()).toBe(401);
    await ctx.dispose();
  });
});
