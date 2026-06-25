import { test, expect } from '@playwright/test';
import { yeniContext } from '../helpers/api';
import { tek, benzersizTelefon, benzersizEmail, benzersizTc, E2E_TAG } from '../helpers/db';

/**
 * SENARYO 1 — Genişletilmiş Aday Kayıt & Form Validasyon
 * - Şifresiz dış kayıt tamamlanır, başarı mesajı doğrulanır.
 * - IBAN'ın TR + sayısal olarak kaydedildiği doğrulanır.
 * - Sınıf (dropdown) ve Demirbaş (Siyah Ayakkabı/Ceket/Takım/Jile) + Beden/Numara
 *   alanlarının veritabanına eksiksiz yazıldığı doğrulanır.
 */
test.describe('Aday Kayıt & Form Validasyon', () => {
  test('şifresiz kayıt + IBAN + demirbaş beden alanları DB’ye eksiksiz yazılır', async () => {
    const ctx = await yeniContext();
    const telefon = benzersizTelefon();
    const email = benzersizEmail('aday');
    const ibanNum = '120006200000' + '6789012345'; // 22 hane → TR + 24 hane formatına yakın sayısal
    const payload = {
      ad: `${E2E_TAG} Aday`,
      soyad: 'Validasyon',
      telefon,
      email,
      tcKimlik: benzersizTc(),
      cinsiyet: 'Kadın',
      boy: 170,
      kilo: 60,
      okul: 'İstanbul Üniversitesi',
      bolum: 'İşletme',
      sinif: '3. Sınıf',
      ehliyet: 'Var',
      ehliyetSinifi: 'B',
      ingilizce: 'C1',
      iban: 'TR' + ibanNum,
      adres: 'Kadıköy / İstanbul',
      // Demirbaş kalıpları + beden/numara
      siyahAyakkabi: '1', ayakkabiNo: '42',
      ceket: '1', ceketBeden: '50',
      takimElbise: '1', takimBeden: '52',
      jile: '1', jileBeden: 'L',
    };

    const res = await ctx.post('/api/kayit', { data: payload });
    expect(res.status(), await res.text()).toBe(201);
    const body = await res.json();
    expect(body.success).toBeTruthy();
    expect(body.kayit_durumu).toBe('onay_bekliyor');
    // Başvuru sonrası ekran mesajı
    expect(body.message).toContain('İnsan Kaynaklarımız başvurunuzu değerlendirip');

    const profil = await tek<any>('SELECT * FROM profiles WHERE id = ?', [body.profileId]);
    expect(profil).toBeTruthy();

    // Şifresiz kayıt: password NULL olmalı
    expect(profil.password).toBeNull();
    expect(profil.kayit_durumu).toBe('onay_bekliyor');

    // IBAN: TR ile başlayan, boşluksuz, büyük harf
    expect(String(profil.iban).startsWith('TR')).toBeTruthy();
    expect(profil.iban).toBe(('TR' + ibanNum));
    expect(/\s/.test(profil.iban)).toBeFalsy();

    // Sınıf dropdown değeri
    expect(profil.school_class).toBe('3. Sınıf');

    // Demirbaş checkbox + beden/numara eşleşmeleri
    expect(Number(profil.has_black_shoes)).toBe(1);
    expect(profil.ayakkabi_no).toBe('42');
    expect(Number(profil.has_black_jacket)).toBe(1);
    expect(profil.ceket_beden).toBe('50');
    expect(Number(profil.has_suit)).toBe(1);
    expect(profil.takim_beden).toBe('52');
    expect(Number(profil.has_jile)).toBe(1);
    expect(profil.jile_beden).toBe('L');

    await ctx.dispose();
  });

  test('işaretlenmeyen demirbaş kalıbının beden alanı NULL kalır', async () => {
    const ctx = await yeniContext();
    const res = await ctx.post('/api/kayit', {
      data: {
        ad: `${E2E_TAG} Aday`, soyad: 'Kismi', telefon: benzersizTelefon(), email: benzersizEmail('aday'),
        sinif: '1. Sınıf',
        siyahAyakkabi: '1', ayakkabiNo: '40',
        // ceket işaretli değil → ceketBeden gönderilse de NULL kalmalı
        ceket: '0', ceketBeden: '99',
      },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    const profil = await tek<any>('SELECT has_black_shoes, ayakkabi_no, has_black_jacket, ceket_beden FROM profiles WHERE id = ?', [body.profileId]);
    expect(Number(profil.has_black_shoes)).toBe(1);
    expect(profil.ayakkabi_no).toBe('40');
    expect(Number(profil.has_black_jacket)).toBe(0);
    expect(profil.ceket_beden).toBeNull();
    await ctx.dispose();
  });
});
