'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

const SEVIYELER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const DILLER = ['Almanca', 'Fransızca', 'Rusça', 'Arapça', 'İspanyolca', 'İtalyanca', 'Çince', 'Japonca', 'Farsça'];
const EHLIYET_SINIFLARI = ['B', 'A', 'A2', 'C', 'D', 'E'];
const SINIF_SECENEKLERI = ['1. Sınıf', '2. Sınıf', '3. Sınıf', '4. Sınıf', 'Mezun', 'Yüksek Lisans'];

// Demirbaş kalıpları ve her birine özel beden/numara seçenekleri
const AYAKKABI_NO = Array.from({ length: 10 }, (_, i) => String(36 + i)); // 36-45
const CEKET_BEDEN = Array.from({ length: 9 }, (_, i) => String(42 + i * 2)); // 42-58
const JILE_BEDEN = ['S', 'M', 'L', 'XL', 'XXL'];

const KALIPLAR = [
  { key: 'siyahAyakkabi', sizeKey: 'ayakkabiNo', label: 'Siyah Ayakkabı', emoji: '👞', sizeLabel: 'Numara', sizes: AYAKKABI_NO },
  { key: 'ceket', sizeKey: 'ceketBeden', label: 'Ceket', emoji: '🧥', sizeLabel: 'Beden', sizes: CEKET_BEDEN },
  { key: 'takimElbise', sizeKey: 'takimBeden', label: 'Takım Elbise', emoji: '🤵', sizeLabel: 'Beden', sizes: CEKET_BEDEN },
  { key: 'jile', sizeKey: 'jileBeden', label: 'Jile', emoji: '🦺', sizeLabel: 'Beden', sizes: JILE_BEDEN },
] as const;

export default function DisKayitFormu() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [basarili, setBasarili] = useState(false);
  const [hata, setHata] = useState('');
  const [fotoOnizleme, setFotoOnizleme] = useState<string | null>(null);

  const [form, setForm] = useState({
    ad: '', soyad: '', telefon: '', email: '', tcKimlik: '', dogumTarihi: '', cinsiyet: 'Erkek',
    boy: '', kilo: '',
    okul: '', bolum: '', sinif: '1. Sınıf',
    ehliyet: 'Yok', ehliyetSinifi: 'B',
    ingilizce: 'Yok', ikinciDil: 'Almanca', ikinciDilSeviye: 'A1',
    iban: '', adres: '', referansKodu: '',
  });
  const [foto, setFoto] = useState<File | null>(null);
  const [ikinciDilVar, setIkinciDilVar] = useState(false);

  // Demirbaş kalıpları: sahip olunan + beden/numara
  const [demirbas, setDemirbas] = useState<Record<string, string | boolean>>({
    siyahAyakkabi: false, ayakkabiNo: '',
    ceket: false, ceketBeden: '',
    takimElbise: false, takimBeden: '',
    jile: false, jileBeden: '',
  });

  const guncelle = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  // IBAN: TR sabit önek, kullanıcı yalnızca 24 haneli sayısal kısmı girer
  const ibanDegis = (v: string) => {
    const sadeceRakam = v.replace(/\D/g, '').slice(0, 24);
    guncelle('iban', sadeceRakam);
  };

  const kalipTikle = (key: string, sizeKey: string, checked: boolean) => {
    setDemirbas((p) => ({ ...p, [key]: checked, ...(checked ? {} : { [sizeKey]: '' }) }));
  };

  const fotoSec = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setFoto(f);
    setFotoOnizleme(f ? URL.createObjectURL(f) : null);
  };

  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    setHata('');

    if (!foto) { setHata('Profil fotoğrafı zorunludur.'); return; }
    const zorunlu: [string, string][] = [
      ['ad', 'Ad'], ['soyad', 'Soyad'], ['telefon', 'Telefon'], ['email', 'E-posta'],
      ['tcKimlik', 'T.C. Kimlik No'], ['dogumTarihi', 'Doğum Tarihi'],
      ['boy', 'Boy'], ['kilo', 'Kilo'],
      ['okul', 'Okul'], ['bolum', 'Bölüm'], ['sinif', 'Sınıf'],
    ];
    for (const [k, label] of zorunlu) {
      if (!String((form as any)[k]).trim()) { setHata(`${label} alanı zorunludur.`); return; }
    }
    if (!/^\d{11}$/.test(form.tcKimlik)) { setHata('T.C. Kimlik No 11 haneli olmalıdır.'); return; }
    if (!/^\d{24}$/.test(form.iban)) {
      setHata("Geçerli bir Garanti Bankası IBAN'ı giriniz (TR sonrası 24 rakam).");
      return;
    }
    // Tiklenen kalıbın bedeni seçilmiş olmalı
    for (const k of KALIPLAR) {
      if (demirbas[k.key] && !String(demirbas[k.sizeKey] || '').trim()) {
        setHata(`${k.label} için ${k.sizeLabel.toLowerCase()} seçiniz.`);
        return;
      }
    }

    setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      fd.set('iban', `TR${form.iban}`);
      fd.set('ikinciDilVar', ikinciDilVar ? '1' : '0');
      if (!ikinciDilVar) { fd.set('ikinciDil', ''); fd.set('ikinciDilSeviye', ''); }
      if (form.ehliyet !== 'Var') fd.set('ehliyetSinifi', '');
      // Demirbaş
      Object.entries(demirbas).forEach(([k, v]) => fd.append(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v)));
      fd.append('foto', foto);

      const res = await fetch('/api/kayit', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        setHata(data.error || 'Kayıt başarısız.');
        setLoading(false);
        return;
      }
      setBasarili(true);
    } catch {
      setHata('Sunucuya bağlanırken hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  if (basarili) {
    return (
      <div className="min-h-screen bg-[#15181E] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-[#1C2027] border border-emerald-500/30 rounded-2xl p-8 text-center">
          <div className="text-5xl mb-3">✅</div>
          <h1 className="text-xl font-bold text-white">Başvurunuz Alındı!</h1>
          <p className="text-sm text-gray-300 mt-4 leading-relaxed">
            İnsan Kaynaklarımız başvurunuzu değerlendirip sizinle iletişime geçecek ve görüşmeye çağıracaktır. Teşekkür ederiz.
          </p>
          <button onClick={() => router.push('/')} className="mt-6 bg-[#A61F24] hover:bg-[#8c1a1f] text-white text-sm font-bold px-6 py-2.5 rounded-xl transition-all touch-manipulation">
            Giriş Ekranına Dön
          </button>
        </div>
      </div>
    );
  }

  const inputCls = 'w-full bg-[#262B33] border border-[#363C47] focus:border-[#A61F24] rounded-xl px-4 py-2.5 text-sm text-white outline-none transition-all';
  const lblCls = 'block text-xs font-semibold text-gray-300 mb-1.5';

  return (
    <div className="min-h-screen bg-[#15181E] py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-extrabold text-white">ANT <span className="text-[#A61F24]">İK</span> · Aday Başvuru Formu</h1>
          <p className="text-sm text-gray-500 mt-2">Saha personeli ekibimize katılmak için bilgilerinizi eksiksiz doldurun. Başvurunuz İK onayından sonra aktifleşir.</p>
        </div>

        {hata && (
          <div className="mb-5 p-3 bg-red-950/40 border border-red-500/50 text-red-400 rounded-lg text-sm text-center">⚠️ {hata}</div>
        )}

        <form onSubmit={gonder} className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6 space-y-6">
          {/* FOTOĞRAF */}
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-[#262B33] border border-[#363C47] overflow-hidden flex items-center justify-center shrink-0">
              {fotoOnizleme ? <img src={fotoOnizleme} alt="önizleme" className="w-full h-full object-cover" /> : <span className="text-2xl">📷</span>}
            </div>
            <div>
              <label className={lblCls}>Profil Fotoğrafı *</label>
              <input type="file" accept="image/*" onChange={fotoSec} className="text-xs text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#A61F24] file:text-white file:text-xs file:font-semibold" />
            </div>
          </div>

          {/* KİŞİSEL & İLETİŞİM */}
          <div>
            <p className="text-xs font-bold text-[#A61F24] uppercase tracking-wider mb-3">👤 Kişisel & İletişim</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className={lblCls}>Ad *</label><input value={form.ad} onChange={(e) => guncelle('ad', e.target.value)} className={inputCls} /></div>
              <div><label className={lblCls}>Soyad *</label><input value={form.soyad} onChange={(e) => guncelle('soyad', e.target.value)} className={inputCls} /></div>
              <div><label className={lblCls}>T.C. Kimlik No *</label><input inputMode="numeric" maxLength={11} value={form.tcKimlik} onChange={(e) => guncelle('tcKimlik', e.target.value.replace(/\D/g, ''))} className={`${inputCls} font-mono`} /></div>
              <div><label className={lblCls}>Telefon *</label><input value={form.telefon} onChange={(e) => guncelle('telefon', e.target.value)} placeholder="05XX XXX XX XX" className={inputCls} /></div>
              <div><label className={lblCls}>E-posta *</label><input type="email" value={form.email} onChange={(e) => guncelle('email', e.target.value)} className={inputCls} /></div>
              <div><label className={lblCls}>Doğum Tarihi *</label><input type="date" value={form.dogumTarihi} onChange={(e) => guncelle('dogumTarihi', e.target.value)} className={inputCls} /></div>
              <div>
                <label className={lblCls}>Cinsiyet</label>
                <select value={form.cinsiyet} onChange={(e) => guncelle('cinsiyet', e.target.value)} className={inputCls}>
                  <option>Erkek</option><option>Kadın</option>
                </select>
              </div>
            </div>
          </div>

          {/* FİZİKSEL ÖZELLİKLER */}
          <div>
            <p className="text-xs font-bold text-[#A61F24] uppercase tracking-wider mb-3">📏 Fiziksel Özellikler</p>
            <div className="grid grid-cols-2 gap-4">
              <div><label className={lblCls}>Boy (cm) *</label><input inputMode="numeric" value={form.boy} onChange={(e) => guncelle('boy', e.target.value.replace(/\D/g, ''))} placeholder="175" className={inputCls} /></div>
              <div><label className={lblCls}>Kilo (kg) *</label><input inputMode="numeric" value={form.kilo} onChange={(e) => guncelle('kilo', e.target.value.replace(/\D/g, ''))} placeholder="70" className={inputCls} /></div>
            </div>
          </div>

          {/* DEMİRBAŞ / KIYAFET KALIPLARI */}
          <div>
            <p className="text-xs font-bold text-[#A61F24] uppercase tracking-wider mb-1">🧰 Demirbaş / Kıyafet Kalıpları</p>
            <p className="text-[11px] text-gray-500 mb-3">Sahip olduğunuz kalıpları işaretleyin; işaretlediğinizde beden/numara seçimi açılır.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {KALIPLAR.map((k) => {
                const secili = Boolean(demirbas[k.key]);
                return (
                  <div key={k.key} className={`rounded-xl border p-3 transition-all ${secili ? 'bg-[#A61F24]/10 border-[#A61F24]/40' : 'bg-[#262B33]/40 border-[#363C47]'}`}>
                    <label className="flex items-center gap-3 cursor-pointer select-none">
                      <input type="checkbox" checked={secili} onChange={(e) => kalipTikle(k.key, k.sizeKey, e.target.checked)} className="w-4 h-4 accent-[#A61F24]" />
                      <span className="text-sm font-semibold text-gray-200">{k.emoji} {k.label}</span>
                    </label>
                    {secili && (
                      <div className="mt-3">
                        <label className="block text-[11px] font-semibold text-gray-400 mb-1">{k.sizeLabel} *</label>
                        <select
                          value={String(demirbas[k.sizeKey] || '')}
                          onChange={(e) => setDemirbas((p) => ({ ...p, [k.sizeKey]: e.target.value }))}
                          className="w-full bg-[#15181E] border border-[#363C47] focus:border-[#A61F24] rounded-lg px-3 py-2 text-sm text-white outline-none"
                        >
                          <option value="">{k.sizeLabel} seçiniz…</option>
                          {k.sizes.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* EĞİTİM */}
          <div>
            <p className="text-xs font-bold text-[#A61F24] uppercase tracking-wider mb-3">🎓 Eğitim</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div><label className={lblCls}>Okul *</label><input value={form.okul} onChange={(e) => guncelle('okul', e.target.value)} className={inputCls} /></div>
              <div><label className={lblCls}>Bölüm *</label><input value={form.bolum} onChange={(e) => guncelle('bolum', e.target.value)} className={inputCls} /></div>
              <div>
                <label className={lblCls}>Sınıf *</label>
                <select value={form.sinif} onChange={(e) => guncelle('sinif', e.target.value)} className={inputCls}>
                  {SINIF_SECENEKLERI.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* EHLİYET */}
          <div>
            <p className="text-xs font-bold text-[#A61F24] uppercase tracking-wider mb-3">🚗 Ehliyet</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={lblCls}>Ehliyet Var mı? *</label>
                <select value={form.ehliyet} onChange={(e) => guncelle('ehliyet', e.target.value)} className={inputCls}>
                  <option value="Yok">Yok</option>
                  <option value="Var">Var</option>
                </select>
              </div>
              {form.ehliyet === 'Var' && (
                <div>
                  <label className={lblCls}>Ehliyet Sınıfı *</label>
                  <select value={form.ehliyetSinifi} onChange={(e) => guncelle('ehliyetSinifi', e.target.value)} className={inputCls}>
                    {EHLIYET_SINIFLARI.map((s) => <option key={s} value={s}>{s} Sınıfı</option>)}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* DİL YETKİNLİKLERİ */}
          <div>
            <p className="text-xs font-bold text-[#A61F24] uppercase tracking-wider mb-3">🗣️ Dil Yetkinlikleri</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={lblCls}>İngilizce Seviyesi *</label>
                <select value={form.ingilizce} onChange={(e) => guncelle('ingilizce', e.target.value)} className={inputCls}>
                  <option value="Yok">Yok</option>
                  {SEVIYELER.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="bg-[#262B33]/40 border border-[#363C47] rounded-xl p-4 mt-4">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input type="checkbox" checked={ikinciDilVar} onChange={(e) => setIkinciDilVar(e.target.checked)} className="w-4 h-4 accent-[#A61F24]" />
                <span className="text-sm font-semibold text-gray-200">2. Dil Var mı?</span>
              </label>
              {ikinciDilVar && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                  <div>
                    <label className={lblCls}>2. Dil Seçiniz</label>
                    <select value={form.ikinciDil} onChange={(e) => guncelle('ikinciDil', e.target.value)} className={inputCls}>
                      {DILLER.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={lblCls}>2. Dil Seviyesi</label>
                    <select value={form.ikinciDilSeviye} onChange={(e) => guncelle('ikinciDilSeviye', e.target.value)} className={inputCls}>
                      {SEVIYELER.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ÖDEME & ADRES */}
          <div>
            <p className="text-xs font-bold text-[#A61F24] uppercase tracking-wider mb-3">💳 Ödeme & Adres</p>
            <div className="space-y-4">
              <div>
                <label className={lblCls}>IBAN (Hakediş ödemeleri için) *</label>
                <div className="flex items-stretch rounded-xl overflow-hidden border border-[#363C47] focus-within:border-[#A61F24] transition-all">
                  <span className="bg-[#15181E] text-gray-300 font-mono font-bold text-sm px-3 flex items-center border-r border-[#363C47] select-none">TR</span>
                  <input
                    inputMode="numeric"
                    value={form.iban}
                    onChange={(e) => ibanDegis(e.target.value)}
                    placeholder="0006 2000 0000 0000 0000 0000"
                    maxLength={24}
                    className="flex-1 bg-[#262B33] px-4 py-2.5 text-sm text-white font-mono tracking-wider outline-none"
                  />
                </div>
                <div className="mt-2 flex items-start gap-2 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                  <span className="text-amber-400 text-sm leading-none mt-0.5">⚠️</span>
                  <p className="text-[11px] text-amber-300/90 leading-relaxed">
                    <span className="font-bold">Önemli Not:</span> Ödemelerin sorunsuz yapılabilmesi için <span className="font-bold">Garanti Bankası IBAN'ı</span> girilmesi zorunludur. (TR sonrası 24 rakam)
                  </p>
                </div>
              </div>
              <div><label className={lblCls}>Adres</label><textarea rows={2} value={form.adres} onChange={(e) => guncelle('adres', e.target.value)} className={inputCls} /></div>
              <div><label className={lblCls}>Referans Kodu (varsa)</label><input value={form.referansKodu} onChange={(e) => guncelle('referansKodu', e.target.value)} className={inputCls} /></div>
            </div>
          </div>

          <button type="submit" disabled={loading} className="w-full bg-[#A61F24] hover:bg-[#8c1a1f] active:bg-[#8c1a1f] disabled:opacity-50 text-white font-bold py-4 rounded-xl text-sm transition-all touch-manipulation">
            {loading ? 'Gönderiliyor...' : 'Başvuruyu Gönder'}
          </button>
          <p className="text-center text-xs text-gray-600">
            Zaten hesabınız var mı? <button type="button" onClick={() => router.push('/')} className="text-[#ff6b6f] font-semibold">Giriş yapın</button>
          </p>
        </form>
      </div>
    </div>
  );
}
