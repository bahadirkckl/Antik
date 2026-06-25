'use client';

import { useState, useEffect, useMemo } from 'react';
import Sidebar from '../components/sidebar';
import { useAdminRol } from '../lib/useAdminRol';
import { yazabilir } from '../lib/yetki';

interface Proje {
  id: number;
  proje_adi: string;
  firma_ismi: string | null;
  mekan: string | null;
  baslangic_tarihi: string | null;
  bitis_tarihi: string | null;
  personel_ihtiyaci: number | null;
  spv_ihtiyaci: number | null;
  brief_notlari: string | null;
  status: string;
  ilan_sayisi?: number;
}

const AY_ADLARI = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const HAFTA_GUNLERI = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

// Proje durum renk kodları: Taslak (Sarı), Konfirme (Yeşil), İptal (Kırmızı)
const DURUM_STIL: Record<string, { bar: string; nokta: string; etiket: string; label: string }> = {
  taslak: { bar: 'bg-amber-500/80 hover:bg-amber-500 border-amber-300/50', nokta: 'bg-amber-400', etiket: 'bg-amber-500/15 text-amber-300 border-amber-500/40', label: 'Taslak' },
  konfirme: { bar: 'bg-emerald-500/80 hover:bg-emerald-500 border-emerald-300/50', nokta: 'bg-emerald-400', etiket: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', label: 'Konfirme' },
  iptal: { bar: 'bg-red-500/70 hover:bg-red-500 border-red-300/50', nokta: 'bg-red-400', etiket: 'bg-red-500/15 text-red-300 border-red-500/40', label: 'İptal' },
};

function durumStil(s: string) {
  return DURUM_STIL[(s || 'taslak').toLowerCase()] || DURUM_STIL.taslak;
}

export default function OperasyonMerkezi() {
  const { rol } = useAdminRol();
  const projeOlusturabilir = yazabilir(rol, 'proje');

  const [projeler, setProjeler] = useState<Proje[]>([]);
  const [projeLoading, setProjeLoading] = useState(true);
  const [showProjeModal, setShowProjeModal] = useState(false);
  const [savingProje, setSavingProje] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Takvim (gezinilebilir aylık görünüm)
  const bugun = new Date();
  const [yil, setYil] = useState(bugun.getFullYear());
  const [ay, setAy] = useState(bugun.getMonth()); // 0-11
  const [seciliProje, setSeciliProje] = useState<Proje | null>(null);
  const [durumIslem, setDurumIslem] = useState(false);

  const oncekiAy = () => setAy((m) => { if (m === 0) { setYil((y) => y - 1); return 11; } return m - 1; });
  const sonrakiAy = () => setAy((m) => { if (m === 11) { setYil((y) => y + 1); return 0; } return m + 1; });
  const buguneDon = () => { setYil(bugun.getFullYear()); setAy(bugun.getMonth()); };

  // Proje formu state'leri
  const [pAd, setPAd] = useState('');
  const [pFirma, setPFirma] = useState('');
  const [pMekan, setPMekan] = useState('');
  const [pBas, setPBas] = useState('');
  const [pBit, setPBit] = useState('');
  const [pPersonel, setPPersonel] = useState('');
  const [pSpv, setPSpv] = useState('');
  const [pBrief, setPBrief] = useState('');

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const projeleriGetir = async () => {
    try {
      setProjeLoading(true);
      const res = await fetch('/api/projeler', { cache: 'no-store' });
      const data = await res.json();
      setProjeler(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Projeler çekilemedi:', err);
    } finally {
      setProjeLoading(false);
    }
  };

  useEffect(() => {
    projeleriGetir();
  }, []);

  const handleCreateProje = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pAd.trim()) {
      showToast('error', 'Proje/İş adı zorunludur.');
      return;
    }
    setSavingProje(true);
    try {
      const res = await fetch('/api/projeler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projeAdi: pAd, firmaIsmi: pFirma, mekan: pMekan,
          baslangicTarihi: pBas, bitisTarihi: pBit,
          personelIhtiyaci: pPersonel, spvIhtiyaci: pSpv, briefNotlari: pBrief,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Proje oluşturulamadı.');
      await projeleriGetir();
      setShowProjeModal(false);
      setPAd(''); setPFirma(''); setPMekan(''); setPBas(''); setPBit(''); setPPersonel(''); setPSpv(''); setPBrief('');
      showToast('success', data?.message || 'Proje taslağı oluşturuldu!');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Sistemsel bir hata oluştu.');
    } finally {
      setSavingProje(false);
    }
  };

  // Proje durumunu değiştir (takvim renk kodu güncellenir)
  const projeDurumDegistir = async (id: number, status: string) => {
    setDurumIslem(true);
    try {
      const res = await fetch('/api/projeler', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Durum güncellenemedi.');
      setProjeler((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
      setSeciliProje((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
      showToast('success', `Proje durumu "${durumStil(status).label}" olarak güncellendi.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Durum güncellenemedi.');
    } finally {
      setDurumIslem(false);
    }
  };

  // Projeyi tamamen sil (onay sonrası) — takvimden de kalkar
  const projeSil = async (id: number) => {
    if (!confirm('Bu projeyi tamamen silmek istediğinize emin misiniz? Bu işlem geri alınamaz.')) return;
    setDurumIslem(true);
    try {
      const res = await fetch(`/api/projeler?id=${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Proje silinemedi.');
      setProjeler((prev) => prev.filter((p) => p.id !== id));
      setSeciliProje(null);
      showToast('success', 'Proje silindi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Silme işlemi başarısız.');
    } finally {
      setDurumIslem(false);
    }
  };

  const formatTR = (d: string | null) => {
    if (!d) return '—';
    const iso = String(d).slice(0, 10);
    const [y, m, g] = iso.split('-');
    return g && m && y ? `${g}.${m}.${y}` : iso;
  };

  const parseTarih = (d: string | null) => {
    if (!d) return null;
    const t = new Date(String(d).slice(0, 10) + 'T00:00:00').getTime();
    return isNaN(t) ? null : t;
  };

  // Tarihi atanmamış projeler (takvimde gösterilemez, ayrı listelenir)
  const tarihsizProjeler = useMemo(
    () => projeler.filter((p) => parseTarih(p.baslangic_tarihi) === null && parseTarih(p.bitis_tarihi) === null),
    [projeler]
  );

  // Bir projenin verilen güne denk gelip gelmediği (başlangıç–bitiş aralığı, gün bazlı)
  const projeGuneDenkMi = (p: Proje, gunMs: number) => {
    const bas = parseTarih(p.baslangic_tarihi);
    const bit = parseTarih(p.bitis_tarihi);
    if (bas === null && bit === null) return false;
    const b = bas ?? bit!;
    const e = bit ?? bas!;
    return gunMs >= b && gunMs <= e;
  };

  // Seçili ayın takvim hücreleri (Pazartesi başlangıçlı, 7 sütun)
  const takvimHucreleri = useMemo(() => {
    const ilkGun = new Date(yil, ay, 1);
    const offset = (ilkGun.getDay() + 6) % 7; // Pzt=0 olacak şekilde kaydır
    const gunSayisi = new Date(yil, ay + 1, 0).getDate();
    const hucreSayisi = Math.ceil((offset + gunSayisi) / 7) * 7;
    const hucreler: { tarih: Date | null; gunMs: number; projeler: Proje[] }[] = [];
    for (let i = 0; i < hucreSayisi; i++) {
      const gunNo = i - offset + 1;
      if (gunNo < 1 || gunNo > gunSayisi) {
        hucreler.push({ tarih: null, gunMs: 0, projeler: [] });
        continue;
      }
      const tarih = new Date(yil, ay, gunNo);
      const gunMs = tarih.getTime();
      hucreler.push({ tarih, gunMs, projeler: projeler.filter((p) => projeGuneDenkMi(p, gunMs)) });
    }
    return hucreler;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projeler, yil, ay]);

  const bugunMs = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate()).getTime();

  const stats = [
    { name: 'Aktif Saha Personeli', value: '142', icon: '👥', color: 'border-l-4 border-emerald-500' },
    { name: 'Açık Etkinlik İlanı', value: '5', icon: '📅', color: 'border-l-4 border-blue-500' },
    { name: 'Planlanan Proje', value: String(projeler.length), icon: '🗂️', color: 'border-l-4 border-[#A61F24]', desc: 'Taslak & gelecek işler' },
  ];

  return (
    <div className="min-h-screen bg-[#15181E] text-white flex font-sans">
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto">
        <header className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">⚡ Operasyon Merkezi</h1>
            <p className="text-sm text-gray-500 mt-1">Projeleri aylık takvim üzerinde planlayın; oklarla aylar arasında gezinin ve durumları yönetin.</p>
          </div>
          <button
            onClick={() => setShowProjeModal(true)}
            disabled={!projeOlusturabilir}
            title={!projeOlusturabilir ? 'Bu rol için proje oluşturma yetkisi yok' : undefined}
            className="bg-[#A61F24] hover:bg-[#85181C] text-white text-sm font-bold px-5 py-3 rounded-xl transition-all shadow-lg shadow-[#A61F24]/10 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[#A61F24]"
          >
            + Proje Oluştur
          </button>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {stats.map((stat, index) => (
            <div key={index} className={`bg-[#1C2027] border border-[#2A2F38] p-6 rounded-2xl flex items-center justify-between ${stat.color}`}>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">{stat.name}</p>
                <p className="text-3xl font-bold text-white mt-2 tracking-tight">{stat.value}</p>
                {stat.desc && <p className="text-[11px] text-[#A61F24] mt-1 font-medium">{stat.desc}</p>}
              </div>
              <span className="text-3xl opacity-80">{stat.icon}</span>
            </div>
          ))}
        </section>

        {/* AYLIK DİNAMİK TAKVİM (gezinilebilir) */}
        <section className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-[#262B33] border border-[#363C47] rounded-xl p-1">
                <button onClick={oncekiAy} aria-label="Önceki ay" className="px-3 py-1.5 rounded-lg hover:bg-[#15181E] text-base font-bold">‹</button>
                <span className="px-3 text-base font-bold tabular-nums min-w-[150px] text-center">{AY_ADLARI[ay]} {yil}</span>
                <button onClick={sonrakiAy} aria-label="Sonraki ay" className="px-3 py-1.5 rounded-lg hover:bg-[#15181E] text-base font-bold">›</button>
              </div>
              <button onClick={buguneDon} className="text-xs font-semibold text-gray-300 bg-[#262B33] border border-[#363C47] hover:bg-[#15181E] px-3 py-2 rounded-xl transition-all">Bugün</button>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-gray-400">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" /> Taslak</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-400 inline-block" /> Konfirme</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-red-400 inline-block" /> İptal</span>
            </div>
          </div>

          {projeLoading ? (
            <p className="p-10 text-center text-xs text-gray-500 animate-pulse">Takvim yükleniyor...</p>
          ) : (
            <>
              {/* HAFTA GÜNÜ BAŞLIKLARI */}
              <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                {HAFTA_GUNLERI.map((g) => (
                  <div key={g} className="text-center text-[11px] font-bold text-gray-500 uppercase tracking-wider py-1">{g}</div>
                ))}
              </div>

              {/* GÜN HÜCRELERİ */}
              <div className="grid grid-cols-7 gap-1.5">
                {takvimHucreleri.map((h, i) => {
                  if (!h.tarih) return <div key={`bos-${i}`} className="min-h-[104px] rounded-xl bg-[#15181E]/40 border border-transparent" />;
                  const buMu = h.gunMs === bugunMs;
                  const gosterilen = h.projeler.slice(0, 3);
                  const kalan = h.projeler.length - gosterilen.length;
                  return (
                    <div key={h.gunMs} className={`min-h-[104px] rounded-xl border p-1.5 flex flex-col gap-1 transition-all ${buMu ? 'border-[#A61F24]/60 bg-[#A61F24]/[0.06]' : 'border-[#2E333D] bg-[#262B33]/40'}`}>
                      <span className={`text-[11px] font-bold self-end px-1 ${buMu ? 'text-[#ff6b6f]' : 'text-gray-500'}`}>{h.tarih.getDate()}</span>
                      <div className="flex flex-col gap-1 overflow-hidden">
                        {gosterilen.map((proje) => {
                          const st = durumStil(proje.status);
                          return (
                            <button
                              key={proje.id}
                              type="button"
                              onClick={() => setSeciliProje(proje)}
                              className={`w-full text-left rounded-md border ${st.bar} text-white text-[10px] font-semibold px-1.5 py-1 truncate transition-all hover:ring-2 hover:ring-white/30`}
                              title={`${proje.proje_adi} · ${st.label}`}
                            >
                              {proje.proje_adi}
                            </button>
                          );
                        })}
                        {kalan > 0 && <span className="text-[10px] text-gray-500 pl-1">+{kalan} daha</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* TARİHSİZ PROJELER */}
          {tarihsizProjeler.length > 0 && (
            <div className="mt-5 pt-4 border-t border-[#2E333D]">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-2">📌 Tarih atanmamış projeler</p>
              <div className="flex flex-wrap gap-2">
                {tarihsizProjeler.map((p) => {
                  const st = durumStil(p.status);
                  return (
                    <button key={p.id} onClick={() => setSeciliProje(p)} className={`text-[11px] font-semibold border px-3 py-1.5 rounded-lg ${st.etiket} hover:opacity-80 transition-all`}>
                      {p.proje_adi}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* PROJE DETAY MODALI */}
        {seciliProje && (
          <div className="fixed inset-0 bg-[#15181E]/80 backdrop-blur-sm flex items-center justify-center p-4 z-[60]" onClick={() => setSeciliProje(null)}>
            <div className="bg-[#1C2027] border border-[#363C47] rounded-2xl w-full max-w-lg p-6 relative max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setSeciliProje(null)} className="absolute top-4 right-4 text-gray-500 hover:text-white">✕</button>
              <div className="flex items-start justify-between gap-3 mb-1 pr-6">
                <h2 className="text-xl font-bold">{seciliProje.proje_adi}</h2>
                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-md border shrink-0 ${durumStil(seciliProje.status).etiket}`}>{durumStil(seciliProje.status).label}</span>
              </div>
              {seciliProje.firma_ismi && <p className="text-sm text-gray-400">🏢 {seciliProje.firma_ismi}</p>}

              <div className="grid grid-cols-2 gap-3 mt-5 text-sm">
                <Detay l="📍 Mekan" v={seciliProje.mekan} />
                <Detay l="📢 Canlı Gün/İlan" v={String(seciliProje.ilan_sayisi ?? 0)} />
                <Detay l="📅 Başlangıç" v={formatTR(seciliProje.baslangic_tarihi)} />
                <Detay l="📅 Bitiş" v={formatTR(seciliProje.bitis_tarihi)} />
                <Detay l="👥 Personel" v={seciliProje.personel_ihtiyaci != null ? String(seciliProje.personel_ihtiyaci) : '—'} />
                <Detay l="🎧 SPV" v={seciliProje.spv_ihtiyaci != null ? String(seciliProje.spv_ihtiyaci) : '—'} />
              </div>

              {seciliProje.brief_notlari && (
                <div className="mt-4 bg-[#262B33] border border-[#2E333D] rounded-xl p-3">
                  <p className="text-[11px] font-bold text-gray-500 uppercase mb-1">🗒️ Brief Notları</p>
                  <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap">{seciliProje.brief_notlari}</p>
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-[#2E333D]">
                <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-2">Durum Değiştir</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['taslak', 'konfirme', 'iptal'] as const).map((s) => {
                    const aktif = (seciliProje.status || 'taslak').toLowerCase() === s;
                    const st = DURUM_STIL[s];
                    return (
                      <button
                        key={s}
                        disabled={durumIslem || !projeOlusturabilir}
                        onClick={() => projeDurumDegistir(seciliProje.id, s)}
                        className={`py-2 rounded-lg text-xs font-bold border transition-all disabled:opacity-40 ${aktif ? st.etiket : 'bg-[#262B33] border-[#363C47] text-gray-400 hover:text-white'}`}
                      >
                        {st.label}{aktif ? ' ✓' : ''}
                      </button>
                    );
                  })}
                </div>
                {!projeOlusturabilir && <p className="text-[10px] text-gray-600 mt-2">Durum değiştirmek için yetkiniz yok.</p>}
              </div>

              {/* PROJEYİ SİL */}
              {projeOlusturabilir && (
                <div className="mt-4 pt-4 border-t border-[#2E333D] flex justify-end">
                  <button
                    onClick={() => projeSil(seciliProje.id)}
                    disabled={durumIslem}
                    className="text-xs font-bold bg-red-500/10 hover:bg-red-500/20 border border-red-500/40 text-red-400 px-4 py-2 rounded-lg transition-all disabled:opacity-40"
                  >
                    🗑️ Projeyi Sil
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PROJE OLUŞTUR MODALI */}
        {showProjeModal && (
          <div className="fixed inset-0 bg-[#15181E]/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-[#1C2027] border border-[#363C47] rounded-2xl w-full max-w-2xl p-6 relative max-h-[90vh] overflow-y-auto shadow-2xl">
              <button onClick={() => setShowProjeModal(false)} className="absolute top-4 right-4 text-gray-500 hover:text-white">✕</button>
              <h2 className="text-xl font-bold border-b border-[#2A2F38] pb-3 mb-2">🗂️ Yeni Proje Oluştur (Planlama)</h2>
              <p className="text-xs text-gray-500 mb-5">Gelecek bir işin ana taslağını oluşturun. Canlı günler/vardiyalar daha sonra Etkinlik Yönetimi'nden bu projenin altına açılır.</p>

              <form className="space-y-4" onSubmit={handleCreateProje}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📌 Proje / İş Adı</label>
                    <input type="text" required placeholder="Yaz Festivali 2026" value={pAd} onChange={e => setPAd(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🏢 Firma / Müşteri İsmi</label>
                    <input type="text" placeholder="Zorlu PSM / DBL Eğlence" value={pFirma} onChange={e => setPFirma(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">📍 Mekan / Etkinlik Yeri</label>
                  <input type="text" placeholder="Zorlu PSM" value={pMekan} onChange={e => setPMekan(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📅 Planlanan Başlangıç Tarihi</label>
                    <input type="date" value={pBas} onChange={e => setPBas(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📅 Planlanan Bitiş Tarihi</label>
                    <input type="date" value={pBit} onChange={e => setPBit(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm [color-scheme:dark]" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">👥 Toplam Personel İhtiyacı</label>
                    <input type="number" min={0} placeholder="120" value={pPersonel} onChange={e => setPPersonel(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🎧 Toplam Süpervizör (SPV) İhtiyacı</label>
                    <input type="number" min={0} placeholder="6" value={pSpv} onChange={e => setPSpv(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">🗒️ Toplantı Sonrası Notları & İlk Brief Alanı</label>
                  <textarea rows={5} placeholder="Toplantıda konuşulan özel maddeler, bütçe notları, kıyafet/operasyon kuralları, müşteri beklentileri..." value={pBrief} onChange={e => setPBrief(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl p-3 text-sm leading-relaxed resize-y min-h-[120px]" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowProjeModal(false)} className="bg-[#2E333D] text-gray-400 px-4 py-2 rounded-xl text-sm">İptal</button>
                  <button type="submit" disabled={savingProje} className="bg-[#A61F24] hover:bg-[#85181C] text-white px-5 py-2 rounded-xl text-sm font-bold disabled:opacity-50">
                    {savingProje ? 'Kaydediliyor...' : 'Projeyi Kaydet'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TOAST */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-[70]">
            <div className={`px-5 py-3 rounded-xl border text-sm shadow-2xl ${toast.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
              {toast.type === 'success' ? '✅ ' : '⚠️ '}{toast.message}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Detay({ l, v }: { l: string; v: string | null }) {
  return (
    <div className="bg-[#262B33] border border-[#2E333D] rounded-lg px-3 py-2">
      <p className="text-[10px] text-gray-500 uppercase tracking-wider">{l}</p>
      <p className="text-gray-200 mt-0.5 break-words text-sm">{v || '—'}</p>
    </div>
  );
}
