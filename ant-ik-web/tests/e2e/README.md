# ANT İK — Kapsamlı E2E (Uçtan Uca) Test Altyapısı

Bu klasör, sistemin tüm kritik fonksiyonlarını tek komutla test eden Playwright tabanlı bir
otomatik test altyapısıdır. Testler **gerçek API uçları + canlı MySQL (antik_db)** üzerinde
uçtan uca çalışır; UI senaryoları ise gerçek Chromium tarayıcısında koşar.

## Önkoşullar

1. **XAMPP MySQL açık** olmalı (`antik_db` veritabanı). Bağlantı varsayılanı: `localhost / root / şifresiz`.
   Farklıysa ortam değişkenleriyle geçersiz kılın: `E2E_DB_HOST`, `E2E_DB_USER`, `E2E_DB_PASS`, `E2E_DB_NAME`.
2. Bağımlılıklar kurulu olmalı: `npm install`
3. (Yalnızca UI testleri için) tarayıcı: `npx playwright install chromium`

> Uygulama sunucusunu **elle başlatmanıza gerek yoktur.** Playwright, test başlarken `npm run dev`'i
> otomatik ayağa kaldırır (port 3000). Zaten çalışan bir sunucu varsa onu yeniden kullanır.

## Tek Komutla Çalıştırma

```bash
# Tüm backend (API + DB) senaryoları — ana komut, tarayıcı gerektirmez
npm run test:e2e

# Sadece UI (tarayıcı) senaryoları — önce: npx playwright install chromium
npm run test:e2e:ui

# Hepsi birden (API + UI)
npm run test:e2e:all

# HTML raporu aç
npm run test:e2e:report
```

## Raporları Görme

- Çalışma sırasında terminalde **canlı `list` çıktısı** akar (✓/✗ her test).
- Bitince ayrıntılı HTML rapor `playwright-report/` altına yazılır:

```bash
npm run test:e2e:report
```

Komut tarayıcıda; her testin adımlarını, sürelerini ve hata durumunda **trace** (zaman tüneli
+ ekran görüntüsü + ağ) kayıtlarını gösterir.

## Test Verisi & Temizlik

- Tüm test kayıtları `E2E` etiketiyle (isim öneki) ve `@e2e.test` e-posta alan adıyla işaretlenir.
- **global-setup**: DB erişimini doğrular, eski E2E verilerini temizler, sabit bir test admin'i (rol=admin) seed eder.
- **global-teardown**: Üretilen tüm aday/ilan/vardiya/başvuru/proje/masraf/admin kayıtlarını siler.
- Gerçek (canlı) verilere dokunulmaz.

## Kapsanan Senaryolar

| Dosya | Senaryo |
|-------|---------|
| `api/01-aday-kayit.spec.ts` | Şifresiz dış kayıt, başarı mesajı, IBAN (TR+sayısal), sınıf dropdown, demirbaş + beden/numara DB doğrulaması |
| `api/02-ik-aktivasyon.spec.ts` | İK aday görüntüleme/düzenleme (kilo-boy), havuz+rütbe+şifre aktivasyonu (kullanıcı adı=telefon, şifre=bcrypt), personel girişi, reddetme, RBAC 401 |
| `api/03-proje-takvim.spec.ts` | Proje oluşturma + takvim bar verisi (tarih+durum renk kodları), durum geçişleri (Taslak/Konfirme/İptal), Projeyi Sil |
| `api/04-vardiya-kadro-yedek.spec.ts` | Çok vardiyalı ilan (kadro türetme), vardiya seçim zorunluluğu, kontenjan dolumu + Kadro Tamamlandı, gizli yedek çağır → mobil teklif → kabul → asil |
| `api/05-spv-saha-alarm.spec.ts` | Dinamik SPV üretimi+giriş, normal ekranın gizlenmesi, geç kalma alarmı (gec_kaldi), Geç Bildir, masraf kırmızı alarm → SPV onay → operasyon toplamı, Etkinliği Tamamla → SPV deaktif |
| `ui/06-aday-form-ui.spec.ts` | Tarayıcıda kayıt formu: IBAN maske davranışı, sınıf+demirbaş seçimi, başarı ekranı mesajı |

### Görsel (UI) davranışların kapsamı hakkında not

Aşağıdaki görsel detaylar API süitinde **veriyi üreten mantık seviyesinde** doğrulanır
(takvim bar rengini belirleyen `status`, flaşörlü alarmı tetikleyen `gec_kaldi`, sarı "Geç Bildir"i
besleyen `gunaydin_gec_dk`, SPV ekran kısıtını belirleyen `dinamikSpv/spvKapali`); kayıt formunun
görsel akışı ise `ui/` projesinde gerçek tarayıcıda test edilir. Yeni UI spec'leri `tests/e2e/ui/`
altına eklenebilir.

## Ortam Değişkenleri (opsiyonel)

| Değişken | Varsayılan |
|----------|-----------|
| `E2E_PORT` | `3000` |
| `E2E_BASE_URL` | `http://127.0.0.1:3000` |
| `E2E_DB_HOST` | `localhost` |
| `E2E_DB_USER` | `root` |
| `E2E_DB_PASS` | (boş) |
| `E2E_DB_NAME` | `antik_db` |
