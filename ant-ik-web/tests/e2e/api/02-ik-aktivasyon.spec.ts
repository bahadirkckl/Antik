import { test, expect } from '@playwright/test';
import { yeniContext, adminContext, personelContext } from '../helpers/api';
import { tek, benzersizTelefon, benzersizEmail, E2E_TAG } from '../helpers/db';

/**
 * SENARYO 2 — İK Aday İnceleme, Düzenleme, Aktivasyon ve Reddetme
 * - Admin/İK ile aday kaydı görüntülenir.
 * - Dinamik düzenleme (kilo/boy) yapılır.
 * - Aktivasyon: havuz + rütbe + şifre → kullanıcı adı = telefon, şifre = atanan random (hash).
 * - Aktive olan personel kendi telefon + şifresiyle giriş yapabilir.
 * - Reddetme: aday durumu 'reddedildi' olur.
 * - RBAC: oturumsuz erişim 401 döner.
 */
async function adayYarat() {
  const ctx = await yeniContext();
  const telefon = benzersizTelefon();
  const res = await ctx.post('/api/kayit', {
    data: { ad: `${E2E_TAG} Onay`, soyad: 'Adayi', telefon, email: benzersizEmail('aday'), boy: 165, kilo: 55 },
  });
  const body = await res.json();
  await ctx.dispose();
  return { id: body.profileId as number, telefon };
}

test.describe.serial('İK Aday Yönetimi', () => {
  test('oturumsuz aday listesi erişimi engellenir (401)', async () => {
    const ctx = await yeniContext();
    const res = await ctx.get('/api/aday?durum=aday');
    expect(res.status()).toBe(401);
    await ctx.dispose();
  });

  test('aday görüntülenir, düzenlenir ve aktive edilir; personel giriş yapabilir', async () => {
    const aday = await adayYarat();
    const admin = await adminContext();

    // Aday listede görünür
    const listRes = await admin.get('/api/aday?durum=aday&limit=100');
    expect(listRes.ok()).toBeTruthy();
    const list = await listRes.json();
    const kayit = list.adaylar.find((a: any) => a.id === aday.id);
    expect(kayit, 'Aday listede bulunmalı').toBeTruthy();
    expect(kayit.kayit_durumu).toBe('onay_bekliyor');

    // Dinamik düzenleme: kilo/boy güncelle
    const guncelleRes = await admin.put('/api/aday', {
      data: {
        profile_id: aday.id, aksiyon: 'guncelle',
        degerler: { first_name: `${E2E_TAG} Onay`, last_name: 'Adayi', boy: 180, kilo: 78, ingilizce: 'B2' },
      },
    });
    expect(guncelleRes.ok()).toBeTruthy();
    const guncel = await tek<any>('SELECT height_cm, weight_kg FROM profiles WHERE id = ?', [aday.id]);
    expect(Number(guncel.height_cm)).toBe(180);
    expect(Number(guncel.weight_kg)).toBe(78);

    // Aktivasyon: havuz + rütbe + şifre
    const yeniSifre = 'Aktif1234';
    const aktifRes = await admin.put('/api/aday', {
      data: { profile_id: aday.id, aksiyon: 'aktif', havuz: 'MICE HAVUZU', rutbe: 'Elmas', sifre: yeniSifre },
    });
    expect(aktifRes.ok(), await aktifRes.text()).toBeTruthy();
    const aktifBody = await aktifRes.json();
    expect(aktifBody.kayit_durumu).toBe('aktif');
    expect(aktifBody.badge_type).toBe('Elmas');
    // Kullanıcı adı = telefon numarası
    expect(String(aktifBody.kullanici_adi)).toBe(aday.telefon);

    const profil = await tek<any>('SELECT role, kayit_durumu, badge_type, target_pool, password FROM profiles WHERE id = ?', [aday.id]);
    expect(profil.role).toBe('staff');
    expect(profil.kayit_durumu).toBe('aktif');
    expect(profil.badge_type).toBe('Elmas');
    expect(profil.target_pool).toBe('MICE HAVUZU');
    // Şifre düz metin değil, bcrypt hash olarak saklanır
    expect(/^\$2[aby]\$/.test(profil.password)).toBeTruthy();

    // Aktive olan personel kendi telefon + şifresiyle giriş yapabilmeli
    const personel = await personelContext(aday.telefon, yeniSifre);
    const me = await personel.get('/api/mobile-home');
    expect(me.ok()).toBeTruthy();
    await personel.dispose();
    await admin.dispose();
  });

  test('aday reddedildiğinde durumu "reddedildi" olur', async () => {
    const aday = await adayYarat();
    const admin = await adminContext();
    const res = await admin.put('/api/aday', { data: { profile_id: aday.id, aksiyon: 'reddet' } });
    expect(res.ok()).toBeTruthy();
    const profil = await tek<any>('SELECT kayit_durumu FROM profiles WHERE id = ?', [aday.id]);
    expect(profil.kayit_durumu).toBe('reddedildi');
    await admin.dispose();
  });
});
