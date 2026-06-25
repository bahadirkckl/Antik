import { test, expect, APIRequestContext } from '@playwright/test';
import { adminContext, yeniContext, spvContext } from '../helpers/api';
import { tek, aktifPersonelYarat, E2E_TAG } from '../helpers/db';

/**
 * SENARYO 5 — Dinamik Süpervizör Girişi & Saha Alarm Sistemleri
 * - Sistem projeye özel benzersiz SPV kullanıcı/şifre üretir; bu hesapla mobil giriş yapılır.
 * - SPV oturumunda normal personel ekranı tamamen gizlenir; sadece o işe özel Ekip/Kontrol gelir.
 * - Saat limitini kaçıran (alandayım yok) personel için Saha Operasyon'da Geç Kalma Alarmı (gec_kaldi) tetiklenir.
 * - Süreyi kaçıran personel 'Geç Bildir' ile bastığında geç dakika kaydedilir (sarı buton mantığı).
 * - Personel masrafı SPV ekranında kırmızı alarm verir; SPV onaylayınca operasyon panelindeki
 *   onaylanan masraf toplamına yansır.
 * - [Etkinliği Tamamla] → SPV şifresi anında deaktif olur, girişler engellenir.
 */
function bugunIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function sahaIlaniYarat(admin: APIRequestContext) {
  const res = await admin.post('/api/ilanlar', {
    data: {
      etkinlikAdi: `${E2E_TAG} Saha Operasyon`,
      isDetayiOzet: 'E2E saha ilanı',
      etkinlikMekani: 'Saha Alanı',
      calismaSaatAraligi: '',
      haritaKonumLinki: '',
      sahaKurallari: '',
      operasyonTarihi: bugunIso(),
      hedefDataHavuzu: 'ZORLU PSM HAVUZU',
      saatlikUcret: 200,
      whatsappGrupLinki: 'https://chat.whatsapp.com/e2eSaha',
      // Başlangıç bugünün başında → alandayım yoksa geç kalma alarmı tetiklenir
      vardiyalar: [{ rolAdi: 'Saha', baslangic: '00:01', bitis: '23:59', gerekliSayi: 5, yevmiye: 1500 }],
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).ilanId as number;
}

test.describe.serial('Dinamik SPV & Saha Alarmları', () => {
  let ilanId: number;
  let basvuruId: number;
  let personelId: number;
  let spvKullanici: string;
  let spvSifre: string;

  test('onaylı personel + geç kalma alarmı (gec_kaldi) tetiklenir', async () => {
    const admin = await adminContext();
    ilanId = await sahaIlaniYarat(admin);
    const vardiya = await tek<any>('SELECT id FROM ilan_vardiyalari WHERE ilan_id = ?', [ilanId]);

    const personel = await aktifPersonelYarat({ ad: `${E2E_TAG} Saha` });
    personelId = personel.id;
    const ctx = await yeniContext();
    const basvur = await ctx.post('/api/basvurular', { data: { profile_id: personel.id, ilan_id: ilanId, vardiya_id: vardiya.id } });
    expect(basvur.status()).toBe(201);
    const b = await tek<any>('SELECT id FROM basvurular WHERE profile_id = ? AND ilan_id = ?', [personel.id, ilanId]);
    basvuruId = b.id;

    // İK personeli onaylar (asil kadro)
    const onay = await admin.put('/api/basvurular', { data: { basvuru_id: basvuruId, yeni_durum: 'approved' } });
    expect(onay.ok()).toBeTruthy();

    // Saha Operasyon: başlangıç saati geçtiği ve alandayım olmadığı için gec_kaldi = true
    const op = await (await admin.get(`/api/operasyon?ilanId=${ilanId}`)).json();
    const kisi = op.personeller.find((p: any) => p.personel_id === personelId);
    expect(kisi, 'Onaylı personel operasyon listesinde olmalı').toBeTruthy();
    expect(kisi.gec_kaldi).toBe(true);

    await ctx.dispose();
    await admin.dispose();
  });

  test("'Geç Bildir' geç dakikayı kaydeder (sarı buton mantığı)", async () => {
    const admin = await adminContext();
    const ctx = await yeniContext();
    // Personel süreyi kaçırıp Günaydın'a geç basar (gec_dakika)
    const res = await ctx.put('/api/mobile-home', { data: { basvuru_id: basvuruId, yeni_saha_durumu: 'Günaydın', gec_dakika: 15 } });
    expect(res.ok()).toBeTruthy();

    const op = await (await admin.get(`/api/operasyon?ilanId=${ilanId}`)).json();
    const kisi = op.personeller.find((p: any) => p.personel_id === personelId);
    expect(kisi.gunaydin_gec_dk).toBe(15);
    await ctx.dispose();
    await admin.dispose();
  });

  test('SPV üretilir; SPV oturumu normal ekranı gizler ve sadece o işe kapsamlanır', async () => {
    const admin = await adminContext();
    const uret = await admin.put('/api/ilanlar', { data: { ilan_id: ilanId, aksiyon: 'spv-uret' } });
    expect(uret.ok(), await uret.text()).toBeTruthy();
    const sp = await uret.json();
    expect(sp.kullanici).toMatch(/^spv-/);
    expect(String(sp.sifre)).toHaveLength(6);
    spvKullanici = sp.kullanici;
    spvSifre = String(sp.sifre);

    // Hatalı şifre → 401
    const hatali = await spvContext(spvKullanici, '000000');
    expect(hatali.res.status()).toBe(401);
    await hatali.ctx.dispose();

    // Doğru bilgilerle giriş → oturum
    const { ctx: spvCtx, res } = await spvContext(spvKullanici, spvSifre);
    expect(res.ok(), await res.text()).toBeTruthy();

    // mobile-home SPV oturumu: normal personel ekranı gizli, sadece SPV görünümü
    const home = await (await spvCtx.get('/api/mobile-home')).json();
    expect(home.dinamikSpv).toBe(true);
    expect(home.spvKapali).toBe(false);
    expect(home.profil.role).toBe('supervizor');
    expect(Number(home.spvEtkinlik.id)).toBe(ilanId);
    // Normal personel alanları gelmemeli
    expect(home.onayliIsler).toBeUndefined();
    expect(home.aktifIlan).toBeUndefined();

    // SPV kapsamlı görünüm: sadece kendi etkinliği + ekip sayısı
    const spvVeri = await (await spvCtx.get(`/api/spv?spvIlanId=${ilanId}`)).json();
    expect(spvVeri.adet).toBe(1);
    expect(Number(spvVeri.etkinlikler[0].id)).toBe(ilanId);
    expect(spvVeri.etkinlikler[0].ekip_sayisi).toBeGreaterThanOrEqual(1);

    await spvCtx.dispose();
    await admin.dispose();
  });

  test('masraf kırmızı alarm → SPV onayı → operasyon panelinde onaylanan masraf toplamı', async () => {
    const ctx = await yeniContext();
    // Personel masraf girer → onay_bekliyor (SPV ekranında kırmızı alarm)
    const masrafRes = await ctx.post('/api/masraf', {
      data: { profile_id: personelId, ilan_id: ilanId, basvuru_id: basvuruId, tutar: 350, aciklama: `${E2E_TAG} Taksi Masrafı` },
    });
    expect(masrafRes.status(), await masrafRes.text()).toBe(201);
    const masraf = await masrafRes.json();
    expect(masraf.durum).toBe('onay_bekliyor');

    // SPV ekranı kırmızı alarmı bu bekleyen masraftan üretir
    const bekleyen = await (await ctx.get(`/api/masraf?basvuruId=${basvuruId}`)).json();
    const kayit = bekleyen.masraflar.find((m: any) => m.id === masraf.masraf_id);
    expect(kayit.durum).toBe('onay_bekliyor');

    // SPV onaylar
    const onay = await ctx.put('/api/masraf', { data: { masraf_id: masraf.masraf_id, aksiyon: 'onayla' } });
    expect(onay.ok()).toBeTruthy();

    // Operasyon paneli "Onaylanan Masraflar" → ilanId bazlı onaylı toplam yansır
    const tumMasraf = await (await ctx.get(`/api/masraf?ilanId=${ilanId}`)).json();
    const onayli = tumMasraf.masraflar.filter((m: any) => m.durum === 'onaylandi');
    const toplam = onayli.reduce((t: number, m: any) => t + Number(m.tutar), 0);
    expect(onayli.length).toBeGreaterThanOrEqual(1);
    expect(toplam).toBeGreaterThanOrEqual(350);
    await ctx.dispose();
  });

  test('[Etkinliği Tamamla] → SPV şifresi deaktif olur, girişler engellenir', async () => {
    const admin = await adminContext();
    const tamamla = await admin.put('/api/ilanlar', { data: { ilan_id: ilanId, aksiyon: 'durum', yeni_durum: 'Geçmiş Etkinlik' } });
    expect(tamamla.ok()).toBeTruthy();
    expect(Number((await tek<any>('SELECT spv_aktif FROM ilanlar WHERE id = ?', [ilanId])).spv_aktif)).toBe(0);

    // Artık SPV girişi reddedilir (401)
    const tekrar = await spvContext(spvKullanici, spvSifre);
    expect(tekrar.res.status()).toBe(401);
    await tekrar.ctx.dispose();
    await admin.dispose();
  });
});
