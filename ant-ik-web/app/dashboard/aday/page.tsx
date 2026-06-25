'use client';

import { useState, useEffect, useCallback } from 'react';
import Sidebar from '../../components/sidebar';

interface Demirbas {
  siyahAyakkabi: boolean; ayakkabiNo: string | null;
  ceket: boolean; ceketBeden: string | null;
  takimElbise: boolean; takimBeden: string | null;
  jile: boolean; jileBeden: string | null;
}

interface Aday {
  id: number;
  first_name: string;
  last_name: string;
  adSoyad: string;
  telefon: string;
  email: string | null;
  tc: string;
  cinsiyet: string;
  dogumTarihi: string | null;
  boy: number | null;
  kilo: number | null;
  demirbas: Demirbas;
  okul: string | null;
  bolum: string | null;
  sinif: string | null;
  ehliyet: string;
  ehliyetSinifi: string | null;
  ingilizce: string;
  ikinciDil: string | null;
  adres: string | null;
  iban: string | null;
  havuz: string | null;
  photo_url: string | null;
  kayit_durumu: string;
  aday_notu: string | null;
  interview_notes: string | null;
  kayit_tarihi: string | null;
  badge_type: string;
}

const DURUM_ETIKET: Record<string, { label: string; cls: string }> = {
  onay_bekliyor: { label: 'Onay Bekliyor', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  gorusmeye_cagrildi: { label: 'Görüşmeye Çağrıldı', cls: 'bg-blue-500/15 text-blue-300 border-blue-500/40' },
  aktif: { label: 'Aktif Üye', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  reddedildi: { label: 'Reddedildi', cls: 'bg-red-500/15 text-red-300 border-red-500/40' },
};

const HAVUZLAR = ['ZORLU PSM HAVUZU', 'MICE HAVUZU', 'IFM HAVUZU', 'X HAVUZU'];
const RUTBELER = ['Elmas', 'Altın', 'Gümüş', 'Bronz'];
const SEVIYELER = ['Yok', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LIMIT = 20;

const AYAKKABI_NO = Array.from({ length: 10 }, (_, i) => String(36 + i));
const CEKET_BEDEN = Array.from({ length: 9 }, (_, i) => String(42 + i * 2));
const JILE_BEDEN = ['S', 'M', 'L', 'XL', 'XXL'];
const KALIPLAR = [
  { key: 'siyahAyakkabi', sizeKey: 'ayakkabiNo', label: 'Siyah Ayakkabı', emoji: '👞', sizeLabel: 'No', sizes: AYAKKABI_NO },
  { key: 'ceket', sizeKey: 'ceketBeden', label: 'Ceket', emoji: '🧥', sizeLabel: 'Beden', sizes: CEKET_BEDEN },
  { key: 'takimElbise', sizeKey: 'takimBeden', label: 'Takım Elbise', emoji: '🤵', sizeLabel: 'Beden', sizes: CEKET_BEDEN },
  { key: 'jile', sizeKey: 'jileBeden', label: 'Jile', emoji: '🦺', sizeLabel: 'Beden', sizes: JILE_BEDEN },
] as const;

function demirbasOzet(d: Demirbas | undefined): string {
  if (!d) return '—';
  const parcalar: string[] = [];
  if (d.siyahAyakkabi) parcalar.push(`Siyah Ayakkabı (${d.ayakkabiNo || '?'})`);
  if (d.ceket) parcalar.push(`Ceket (${d.ceketBeden || '?'})`);
  if (d.takimElbise) parcalar.push(`Takım Elbise (${d.takimBeden || '?'})`);
  if (d.jile) parcalar.push(`Jile (${d.jileBeden || '?'})`);
  return parcalar.length ? parcalar.join(' · ') : 'Yok';
}

export default function AdayPersonelYonetimi() {
  const [adaylar, setAdaylar] = useState<Aday[]>([]);
  const [loading, setLoading] = useState(true);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [durum, setDurum] = useState('aday');
  const [q, setQ] = useState('');
  const [acik, setAcik] = useState<number | null>(null);
  const [islemId, setIslemId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; msg: string } | null>(null);

  // Düzenleme
  const [duzenleId, setDuzenleId] = useState<number | null>(null);
  const [df, setDf] = useState<Partial<Aday>>({});

  // Aktivasyon penceresi
  const [aktAday, setAktAday] = useState<Aday | null>(null);
  const [aktHavuz, setAktHavuz] = useState(HAVUZLAR[0]);
  const [aktRutbe, setAktRutbe] = useState('Bronz');
  const [aktSifre, setAktSifre] = useState('');

  const showToast = (ok: boolean, msg: string) => {
    setToast({ ok, msg });
    setTimeout(() => setToast(null), 4500);
  };

  const getir = useCallback(async (sayfa: number, ekle: boolean) => {
    if (ekle) setYukleniyor(true); else setLoading(true);
    try {
      const res = await fetch(`/api/aday?durum=${durum}&q=${encodeURIComponent(q)}&page=${sayfa}&limit=${LIMIT}`, { cache: 'no-store' });
      const data = await res.json();
      const liste: Aday[] = Array.isArray(data?.adaylar) ? data.adaylar : [];
      setAdaylar((prev) => (ekle ? [...prev, ...liste] : liste));
      setHasMore(Boolean(data?.hasMore));
      setTotal(Number(data?.total ?? 0));
      setPage(sayfa);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setYukleniyor(false);
    }
  }, [durum, q]);

  useEffect(() => {
    const t = setTimeout(() => getir(1, false), 300);
    return () => clearTimeout(t);
  }, [getir]);

  const cagir = async (id: number) => {
    const not = prompt('Ofis görüşmesi için adaya iletilecek not (isteğe bağlı):', 'Ofis görüşmesi için sizinle iletişime geçeceğiz.');
    if (not === null) return;
    setIslemId(id);
    try {
      const res = await fetch('/api/aday', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile_id: id, aksiyon: 'cagir', not }),
      });
      if (res.ok) { showToast(true, '📞 Aday ofis görüşmesine çağrıldı.'); getir(1, false); }
      else { const d = await res.json(); showToast(false, d.error || 'İşlem başarısız.'); }
    } catch { showToast(false, 'Bağlantı hatası.'); }
    finally { setIslemId(null); }
  };

  const reddet = async (id: number) => {
    if (!confirm('Bu adayın başvurusunu reddetmek istediğinize emin misiniz?')) return;
    setIslemId(id);
    try {
      const res = await fetch('/api/aday', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile_id: id, aksiyon: 'reddet' }),
      });
      if (res.ok) { showToast(true, 'Aday reddedildi.'); getir(1, false); }
      else { const d = await res.json(); showToast(false, d.error || 'İşlem başarısız.'); }
    } catch { showToast(false, 'Bağlantı hatası.'); }
    finally { setIslemId(null); }
  };

  // ---- Düzenleme ----
  const duzenleBaslat = (a: Aday) => { setDuzenleId(a.id); setDf({ ...a }); };
  const duzenleIptal = () => { setDuzenleId(null); setDf({}); };
  const dfSet = (k: keyof Aday, v: any) => setDf((p) => ({ ...p, [k]: v }));
  const dfDemirbasSet = (key: string, sizeKey: string, checked: boolean) =>
    setDf((p) => ({ ...p, demirbas: { ...(p.demirbas as Demirbas), [key]: checked, ...(checked ? {} : { [sizeKey]: null }) } as Demirbas }));
  const dfDemirbasSize = (sizeKey: string, val: string) =>
    setDf((p) => ({ ...p, demirbas: { ...(p.demirbas as Demirbas), [sizeKey]: val } as Demirbas }));

  const duzenleKaydet = async (id: number) => {
    setIslemId(id);
    try {
      const res = await fetch('/api/aday', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile_id: id, aksiyon: 'guncelle', degerler: df }),
      });
      if (res.ok) { showToast(true, '💾 Aday bilgileri güncellendi.'); setDuzenleId(null); getir(1, false); }
      else { const d = await res.json(); showToast(false, d.error || 'Güncellenemedi.'); }
    } catch { showToast(false, 'Bağlantı hatası.'); }
    finally { setIslemId(null); }
  };

  // ---- Aktivasyon ----
  const aktivasyonAc = (a: Aday) => {
    setAktAday(a);
    setAktHavuz(a.havuz && HAVUZLAR.includes(a.havuz) ? a.havuz : HAVUZLAR[0]);
    setAktRutbe('Bronz');
    setAktSifre('');
  };
  const rastgeleSifre = () => {
    const harf = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const kucuk = 'abcdefghijkmnpqrstuvwxyz';
    const rakam = '23456789';
    const hepsi = harf + kucuk + rakam;
    let s = harf[Math.floor(Math.random() * harf.length)] + rakam[Math.floor(Math.random() * rakam.length)];
    for (let i = 0; i < 6; i++) s += hepsi[Math.floor(Math.random() * hepsi.length)];
    setAktSifre(s);
  };
  const aktivasyonOnayla = async () => {
    if (!aktAday) return;
    if (aktSifre.trim().length < 4) { showToast(false, 'En az 4 karakterli bir şifre belirleyin.'); return; }
    setIslemId(aktAday.id);
    try {
      const res = await fetch('/api/aday', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile_id: aktAday.id, aksiyon: 'aktif', havuz: aktHavuz, rutbe: aktRutbe, sifre: aktSifre.trim() }),
      });
      const d = await res.json();
      if (res.ok) {
        showToast(true, `✅ Hesap aktif edildi. Kullanıcı adı: ${d.kullanici_adi || aktAday.telefon}`);
        setAktAday(null);
        getir(1, false);
      } else { showToast(false, d.error || 'Aktivasyon başarısız.'); }
    } catch { showToast(false, 'Bağlantı hatası.'); }
    finally { setIslemId(null); }
  };

  const inp = 'w-full bg-[#262B33] border border-[#363C47] focus:border-[#A61F24] rounded-lg px-3 py-2 text-xs text-white outline-none';

  return (
    <div className="flex bg-[#15181E] text-white min-h-screen font-sans">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
        {toast && (
          <div className={`fixed top-5 right-5 z-[70] px-4 py-3 rounded-xl text-sm font-semibold border ${toast.ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300'}`}>
            {toast.msg}
          </div>
        )}

        <header className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">🆕 Aday Personel Yönetimi</h1>
          <p className="text-sm text-gray-500 mt-1">Başvuran adayları inceleyin, mülakatta bilgilerini düzenleyin, görüşmeye çağırın veya havuz/rütbe/şifre belirleyerek aktive edin.</p>
        </header>

        {/* FİLTRE + ARAMA */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="🔎 Ad, telefon, T.C. veya e-posta ara..."
            className="flex-1 bg-[#1C2027] border border-[#2A2F38] focus:border-[#A61F24] rounded-xl px-4 py-2.5 text-sm outline-none"
          />
          <select value={durum} onChange={(e) => setDurum(e.target.value)} className="bg-[#1C2027] border border-[#2A2F38] rounded-xl px-4 py-2.5 text-sm outline-none">
            <option value="aday">Bekleyen + Çağrılan</option>
            <option value="onay_bekliyor">Onay Bekleyen</option>
            <option value="gorusmeye_cagrildi">Görüşmeye Çağrılan</option>
            <option value="aktif">Aktif Üyeler</option>
            <option value="reddedildi">Reddedilenler</option>
          </select>
        </div>

        <p className="text-xs text-gray-500 mb-3">Toplam <span className="font-bold text-gray-300">{total}</span> kayıt</p>

        {loading ? (
          <div className="p-12 text-center text-sm text-gray-500">Yükleniyor...</div>
        ) : adaylar.length === 0 ? (
          <div className="p-12 text-center text-sm text-gray-600 bg-[#1C2027] border border-[#2A2F38] rounded-2xl">📭 Kriterlere uygun aday bulunamadı.</div>
        ) : (
          <div className="space-y-2.5">
            {adaylar.map((a) => {
              const isAcik = acik === a.id;
              const et = DURUM_ETIKET[a.kayit_durumu] || DURUM_ETIKET.onay_bekliyor;
              const bekliyor = a.kayit_durumu === 'onay_bekliyor' || a.kayit_durumu === 'gorusmeye_cagrildi';
              const duzende = duzenleId === a.id;
              return (
                <div key={a.id} className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl overflow-hidden">
                  <button onClick={() => setAcik(isAcik ? null : a.id)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#23272F] transition-all">
                    <div className="w-11 h-11 rounded-full bg-[#262B33] border border-[#363C47] overflow-hidden flex items-center justify-center shrink-0">
                      {a.photo_url ? <img src={a.photo_url} alt="" className="w-full h-full object-cover" /> : <span className="text-sm font-bold text-gray-400">{a.adSoyad?.[0] || '?'}</span>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{a.adSoyad || 'İsimsiz Aday'}</p>
                      <p className="text-[11px] text-gray-500 font-mono">📞 {a.telefon} {a.kayit_tarihi && <span className="text-gray-600">• {a.kayit_tarihi}</span>}</p>
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md border ${et.cls}`}>{et.label}</span>
                    <span className="text-gray-500 text-sm w-5 text-center">{isAcik ? '▾' : '▸'}</span>
                  </button>

                  {isAcik && (
                    <div className="px-4 pb-4 pt-1 border-t border-[#23272F]">
                      {!duzende ? (
                        <>
                          {/* GÖRÜNTÜLEME */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs mt-3">
                            <Bilgi l="E-posta" v={a.email} />
                            <Bilgi l="T.C." v={a.tc} />
                            <Bilgi l="Cinsiyet" v={a.cinsiyet} />
                            <Bilgi l="Doğum" v={a.dogumTarihi} />
                            <Bilgi l="Boy" v={a.boy ? `${a.boy} cm` : null} />
                            <Bilgi l="Kilo" v={a.kilo ? `${a.kilo} kg` : null} />
                            <Bilgi l="Okul" v={a.okul} />
                            <Bilgi l="Bölüm" v={a.bolum} />
                            <Bilgi l="Sınıf" v={a.sinif} />
                            <Bilgi l="Ehliyet" v={a.ehliyet === 'Var' ? `Var${a.ehliyetSinifi ? ` (${a.ehliyetSinifi})` : ''}` : 'Yok'} />
                            <Bilgi l="İngilizce" v={a.ingilizce} />
                            <Bilgi l="2. Dil" v={a.ikinciDil} />
                            <Bilgi l="IBAN" v={a.iban} />
                            <Bilgi l="Mevcut Havuz" v={a.havuz} />
                            <Bilgi l="Adres" v={a.adres} />
                          </div>
                          <div className="mt-3 bg-[#15181E] border border-[#23272F] rounded-lg p-2.5">
                            <p className="text-[10px] font-bold text-[#ff6b6f] uppercase mb-1">🧰 Demirbaş / Kıyafet Kalıpları</p>
                            <p className="text-xs text-gray-200">{demirbasOzet(a.demirbas)}</p>
                          </div>
                          {a.aday_notu && (
                            <div className="mt-3 bg-[#15181E] border border-[#23272F] rounded-lg p-2.5">
                              <p className="text-[10px] font-bold text-blue-400 uppercase mb-1">İK Notu / Görüşme Mesajı</p>
                              <p className="text-xs text-gray-300">{a.aday_notu}</p>
                            </div>
                          )}
                          {a.interview_notes && (
                            <div className="mt-2 bg-[#15181E] border border-[#23272F] rounded-lg p-2.5">
                              <p className="text-[10px] font-bold text-amber-400 uppercase mb-1">Mülakat Notları</p>
                              <p className="text-xs text-gray-300 whitespace-pre-wrap">{a.interview_notes}</p>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 mt-4">
                            <button onClick={() => duzenleBaslat(a)} className="text-xs font-bold bg-[#262B33] border border-[#363C47] text-gray-200 px-4 py-2 rounded-lg hover:border-[#A61F24] transition-all">✏️ Düzenle</button>
                            {bekliyor && (
                              <>
                                <button onClick={() => cagir(a.id)} disabled={islemId === a.id} className="text-xs font-bold bg-blue-600/15 border border-blue-500/40 text-blue-300 px-4 py-2 rounded-lg hover:bg-blue-600/25 transition-all disabled:opacity-50">📞 Ofis Görüşmesine Çağır</button>
                                <button onClick={() => aktivasyonAc(a)} disabled={islemId === a.id} className="text-xs font-bold bg-emerald-600 border border-emerald-500 text-white px-4 py-2 rounded-lg hover:bg-emerald-500 transition-all disabled:opacity-50">✅ Onayla & Aktive Et</button>
                                <button onClick={() => reddet(a.id)} disabled={islemId === a.id} className="text-xs font-bold bg-red-600/15 border border-red-500/40 text-red-300 px-4 py-2 rounded-lg hover:bg-red-600/25 transition-all disabled:opacity-50">✕ Başvuruyu Reddet</button>
                              </>
                            )}
                          </div>
                        </>
                      ) : (
                        /* DÜZENLEME FORMU */
                        <div className="mt-3 space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                            <Alan l="Ad"><input value={df.first_name ?? ''} onChange={(e) => dfSet('first_name', e.target.value)} className={inp} /></Alan>
                            <Alan l="Soyad"><input value={df.last_name ?? ''} onChange={(e) => dfSet('last_name', e.target.value)} className={inp} /></Alan>
                            <Alan l="E-posta"><input value={df.email ?? ''} onChange={(e) => dfSet('email', e.target.value)} className={inp} /></Alan>
                            <Alan l="T.C."><input value={df.tc ?? ''} onChange={(e) => dfSet('tc', e.target.value)} className={`${inp} font-mono`} /></Alan>
                            <Alan l="Cinsiyet">
                              <select value={df.cinsiyet ?? 'Erkek'} onChange={(e) => dfSet('cinsiyet', e.target.value)} className={inp}><option>Erkek</option><option>Kadın</option></select>
                            </Alan>
                            <Alan l="Doğum Tarihi"><input type="date" value={df.dogumTarihi ?? ''} onChange={(e) => dfSet('dogumTarihi', e.target.value)} className={inp} /></Alan>
                            <Alan l="Boy (cm)"><input inputMode="numeric" value={df.boy ?? ''} onChange={(e) => dfSet('boy', e.target.value.replace(/\D/g, ''))} className={inp} /></Alan>
                            <Alan l="Kilo (kg)"><input inputMode="numeric" value={df.kilo ?? ''} onChange={(e) => dfSet('kilo', e.target.value.replace(/\D/g, ''))} className={inp} /></Alan>
                            <Alan l="Okul"><input value={df.okul ?? ''} onChange={(e) => dfSet('okul', e.target.value)} className={inp} /></Alan>
                            <Alan l="Bölüm"><input value={df.bolum ?? ''} onChange={(e) => dfSet('bolum', e.target.value)} className={inp} /></Alan>
                            <Alan l="Sınıf">
                              <select value={df.sinif ?? '1. Sınıf'} onChange={(e) => dfSet('sinif', e.target.value)} className={inp}>
                                {['1. Sınıf', '2. Sınıf', '3. Sınıf', '4. Sınıf', 'Mezun', 'Yüksek Lisans'].map((s) => <option key={s} value={s}>{s}</option>)}
                              </select>
                            </Alan>
                            <Alan l="Ehliyet">
                              <select value={df.ehliyet ?? 'Yok'} onChange={(e) => dfSet('ehliyet', e.target.value)} className={inp}><option>Yok</option><option>Var</option></select>
                            </Alan>
                            {df.ehliyet === 'Var' && (
                              <Alan l="Ehliyet Sınıfı"><input value={df.ehliyetSinifi ?? ''} onChange={(e) => dfSet('ehliyetSinifi', e.target.value)} placeholder="B / A / C..." className={inp} /></Alan>
                            )}
                            <Alan l="İngilizce">
                              <select value={df.ingilizce ?? 'Yok'} onChange={(e) => dfSet('ingilizce', e.target.value)} className={inp}>{SEVIYELER.map((s) => <option key={s} value={s}>{s}</option>)}</select>
                            </Alan>
                            <Alan l="2. Dil"><input value={df.ikinciDil ?? ''} onChange={(e) => dfSet('ikinciDil', e.target.value)} placeholder="Almanca (B2)" className={inp} /></Alan>
                            <Alan l="IBAN"><input value={df.iban ?? ''} onChange={(e) => dfSet('iban', e.target.value.toUpperCase())} className={`${inp} font-mono`} /></Alan>
                          </div>
                          {/* DEMİRBAŞ DÜZENLEME */}
                          <div>
                            <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1.5">🧰 Demirbaş / Kıyafet Kalıpları</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {KALIPLAR.map((k) => {
                                const dd = (df.demirbas || {}) as Demirbas;
                                const secili = Boolean((dd as any)[k.key]);
                                return (
                                  <div key={k.key} className={`rounded-lg border p-2.5 ${secili ? 'bg-[#A61F24]/10 border-[#A61F24]/40' : 'bg-[#262B33] border-[#363C47]'}`}>
                                    <label className="flex items-center gap-2 cursor-pointer select-none">
                                      <input type="checkbox" checked={secili} onChange={(e) => dfDemirbasSet(k.key, k.sizeKey, e.target.checked)} className="w-4 h-4 accent-[#A61F24]" />
                                      <span className="text-xs font-semibold text-gray-200">{k.emoji} {k.label}</span>
                                    </label>
                                    {secili && (
                                      <select value={String((dd as any)[k.sizeKey] || '')} onChange={(e) => dfDemirbasSize(k.sizeKey, e.target.value)} className="w-full mt-2 bg-[#15181E] border border-[#363C47] rounded-lg px-2 py-1.5 text-xs text-white outline-none">
                                        <option value="">{k.sizeLabel} seç…</option>
                                        {k.sizes.map((s) => <option key={s} value={s}>{s}</option>)}
                                      </select>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          <Alan l="Adres"><textarea rows={2} value={df.adres ?? ''} onChange={(e) => dfSet('adres', e.target.value)} className={inp} /></Alan>
                          <Alan l="Mülakat Notları"><textarea rows={2} value={df.interview_notes ?? ''} onChange={(e) => dfSet('interview_notes', e.target.value)} placeholder="Mülakat değerlendirmeniz..." className={inp} /></Alan>

                          <div className="flex gap-2">
                            <button onClick={() => duzenleKaydet(a.id)} disabled={islemId === a.id} className="text-xs font-bold bg-[#A61F24] hover:bg-[#8c1a1f] text-white px-4 py-2 rounded-lg transition-all disabled:opacity-50">💾 Kaydet</button>
                            <button onClick={duzenleIptal} className="text-xs font-bold bg-[#262B33] border border-[#363C47] text-gray-300 px-4 py-2 rounded-lg transition-all">İptal</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {hasMore && (
              <button onClick={() => getir(page + 1, true)} disabled={yukleniyor} className="w-full mt-3 bg-[#1C2027] border border-[#2A2F38] hover:bg-[#23272F] text-sm font-semibold text-gray-300 py-3 rounded-xl transition-all disabled:opacity-50">
                {yukleniyor ? 'Yükleniyor...' : '↓ Daha Fazla Yükle'}
              </button>
            )}
          </div>
        )}
      </main>

      {/* AKTİVASYON PENCERESİ */}
      {aktAday && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
          <div className="w-full max-w-md bg-[#1C2027] border border-emerald-500/40 rounded-2xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Aday Aktivasyonu</h3>
            <p className="text-xs text-gray-400 mt-1">
              <span className="font-bold text-emerald-300">{aktAday.adSoyad}</span> için havuz, rütbe ve şifre belirleyin. Onaylandığında hesap aktifleşir.
            </p>

            <div className="space-y-4 mt-5">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">🏊 Havuz Seçimi</label>
                <select value={aktHavuz} onChange={(e) => setAktHavuz(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white outline-none">
                  {HAVUZLAR.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">🏅 Rütbe / Seviye</label>
                <div className="grid grid-cols-4 gap-2">
                  {RUTBELER.map((r) => (
                    <button key={r} type="button" onClick={() => setAktRutbe(r)} className={`py-2 rounded-lg text-xs font-bold border transition-all ${aktRutbe === r ? 'bg-[#A61F24] border-[#A61F24] text-white' : 'bg-[#262B33] border-[#363C47] text-gray-400 hover:text-white'}`}>{r}</button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">👤 Kullanıcı Adı (otomatik = telefon)</label>
                <input value={aktAday.telefon} readOnly className="w-full bg-[#15181E] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-gray-400 font-mono outline-none" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1.5">🔑 Şifre</label>
                <div className="flex gap-2">
                  <input value={aktSifre} onChange={(e) => setAktSifre(e.target.value)} placeholder="Şifre girin veya üretin" className="flex-1 bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white font-mono outline-none" />
                  <button type="button" onClick={rastgeleSifre} className="bg-[#262B33] border border-[#363C47] hover:border-[#A61F24] text-gray-200 text-xs font-bold px-3 rounded-xl whitespace-nowrap transition-all">🎲 Üret</button>
                </div>
                <p className="text-[10px] text-gray-600 mt-1">Personel bu şifre ve telefon numarasıyla giriş yapacaktır.</p>
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button onClick={() => setAktAday(null)} className="flex-1 bg-[#262B33] border border-[#363C47] text-gray-300 text-sm font-bold py-2.5 rounded-xl transition-all">Vazgeç</button>
              <button onClick={aktivasyonOnayla} disabled={islemId === aktAday.id} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold py-2.5 rounded-xl transition-all disabled:opacity-50">
                {islemId === aktAday.id ? '...' : '✅ Hesabı Aktif Et'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Bilgi({ l, v }: { l: string; v: string | null }) {
  return (
    <div>
      <p className="text-[10px] text-gray-500 uppercase tracking-wider">{l}</p>
      <p className="text-gray-200 mt-0.5 break-words">{v || '—'}</p>
    </div>
  );
}

function Alan({ l, children }: { l: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">{l}</p>
      {children}
    </div>
  );
}
