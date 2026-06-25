import { test, expect, Page } from '@playwright/test';
import { tek, benzersizTelefon, benzersizEmail, benzersizTc, E2E_TAG } from '../helpers/db';

/**
 * SENARYO 1 (UI) — Aday Kayıt Formu Görsel Akışı
 * Gerçek tarayıcıda /kayit formunu doldurur:
 *  - IBAN alanına harf yazılamaz, yalnızca TR öneki + sayısal maskeleme uygulanır.
 *  - Sınıf dropdown ve Demirbaş (Siyah Ayakkabı) + Numara seçimi yapılır.
 *  - Gönderim sonrası ekranda "İnsan Kaynaklarımız başvurunuzu değerlendirip..." mesajı çıkar.
 *  - Veritabanına şifresiz (onay_bekliyor) kaydedildiği doğrulanır.
 *
 * Önkoşul: `npx playwright install chromium`
 */

// 1x1 şeffaf PNG — zorunlu profil fotoğrafı alanı için
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

function labelInput(page: Page, label: string) {
  return page.locator(`xpath=//label[normalize-space()=${JSON.stringify(label)}]/following-sibling::input[1]`);
}
function labelSelect(page: Page, label: string) {
  return page.locator(`xpath=//label[normalize-space()=${JSON.stringify(label)}]/following-sibling::select[1]`);
}
// React 19 kontrollü input'larında değer maskeleme/onChange'in gerçekten tetiklenmesi için
// programatik fill yerine gerçek tuş vuruşları (pressSequentially) kullanıyoruz.
async function yaz(page: Page, label: string, deger: string) {
  const inp = labelInput(page, label);
  await inp.click();
  await inp.pressSequentially(deger);
}

test('aday kayıt formu: IBAN maskesi, sınıf + demirbaş, başarı mesajı', async ({ page }) => {
  // Dev modunda /kayit ilk istekte derlenir; yoğun (all) çalışmalarda hidrasyon gecikebilir.
  test.setTimeout(120_000);
  const telefon = benzersizTelefon();
  const email = benzersizEmail('uiaday');

  await page.goto('/kayit');
  await expect(page.getByRole('heading', { name: /Aday Başvuru Formu/ })).toBeVisible({ timeout: 45_000 });

  // HİDRASYON KAPISI: Demirbaş "Siyah Ayakkabı" işaretlenince numara select'i koşullu render olur.
  // Bu, React'in tamamen hidrate olduğunu garanti eder; sonrasında onChange/maskeleme güvenle çalışır.
  const ayakkabiCheck = page.locator('label:has-text("Siyah Ayakkabı") input[type="checkbox"]');
  const ayakkabiSelect = page.locator('xpath=//label[contains(., "Siyah Ayakkabı")]/following-sibling::div[1]//select');
  await expect(async () => {
    await ayakkabiCheck.check();
    await expect(ayakkabiSelect).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  await ayakkabiSelect.selectOption('42');

  await yaz(page, 'Ad *', `${E2E_TAG}UI`);
  await yaz(page, 'Soyad *', 'Aday');
  await yaz(page, 'T.C. Kimlik No *', benzersizTc());
  await yaz(page, 'Telefon *', telefon);
  await yaz(page, 'E-posta *', email);
  await labelInput(page, 'Doğum Tarihi *').fill('2000-05-10'); // type=date programatik fill ile çalışır
  await yaz(page, 'Boy (cm) *', '178');
  await yaz(page, 'Kilo (kg) *', '72');
  await yaz(page, 'Okul *', 'Boğaziçi Üniversitesi');
  await yaz(page, 'Bölüm *', 'Ekonomi');

  // Sınıf dropdown
  await labelSelect(page, 'Sınıf *').selectOption('3. Sınıf');

  // IBAN maskesi: harfler süzülür, sadece rakam kalır (TR öneki sabit)
  const ibanInput = page.getByPlaceholder('0006 2000 0000 0000 0000 0000');
  await ibanInput.click();
  await ibanInput.pressSequentially('TR12ab34cd');
  await expect(ibanInput).toHaveValue('1234'); // harfler temizlendi
  await ibanInput.fill('');
  await ibanInput.pressSequentially('123456789012345678901234'); // 24 hane

  // Zorunlu profil fotoğrafı
  await page.locator('input[type="file"]').setInputFiles({ name: 'aday.png', mimeType: 'image/png', buffer: PNG_1PX });

  await page.getByRole('button', { name: 'Başvuruyu Gönder' }).click();

  // Başarı ekranı + İK mesajı
  await expect(page.getByRole('heading', { name: 'Başvurunuz Alındı!' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/İnsan Kaynaklarımız başvurunuzu değerlendirip/)).toBeVisible();

  // DB: şifresiz, onay_bekliyor, demirbaş + sınıf yazılmış
  const profil = await tek<any>('SELECT password, kayit_durumu, school_class, has_black_shoes, ayakkabi_no, iban FROM profiles WHERE phone_number = ?', [telefon]);
  expect(profil).toBeTruthy();
  expect(profil.password).toBeNull();
  expect(profil.kayit_durumu).toBe('onay_bekliyor');
  expect(profil.school_class).toBe('3. Sınıf');
  expect(Number(profil.has_black_shoes)).toBe(1);
  expect(profil.ayakkabi_no).toBe('42');
  expect(String(profil.iban).startsWith('TR')).toBeTruthy();
});
