'use client';

import { useState, useEffect, Fragment } from 'react';
import Sidebar from '../../components/sidebar';
import { useAdminRol } from '../../lib/useAdminRol';
import { yazabilir } from '../../lib/yetki';

interface OperasyonPersonel {
  basvuru_id: number;
  personel_id: number;
  adSoyad: string;
  rozet: string;
  telefon: string;
  tc: string;
  saha_durumu: string;
  gunaydin_time: string | null;
  yoldayim_time: string | null;
  alandayim_time: string | null;
  cikis_time: string | null;
  gunaydin_gec_dk?: number;
  yoldayim_gec_dk?: number;
  onaylanan_saat: number | null;
  muhasebe_onay: string;
  total_earning: number | string;
  p_kiyafet: string | null;
  p_iletisim: string | null;
  p_disiplin: string | null;
  p_takim: string | null;
  is_net_puan: number | null;
  gec_kaldi?: boolean;
  vardiya_id?: number | null;
  vardiya_rol?: string | null;
  vardiya_saat?: string | null;
  vardiya_bas?: string | null;
  vardiya_yevmiye?: number;
}

type KriterKey = 'p_kiyafet' | 'p_iletisim' | 'p_disiplin' | 'p_takim';
type KriterDeger = 'kotu' | 'orta' | 'iyi' | '';

// Puanlama formundaki 4 kriter (Üslup kaldırıldı)
const KRITERLER: { key: KriterKey; label: string }[] = [
  { key: 'p_kiyafet', label: 'Görünüş, Kılık Kıyafet' },
  { key: 'p_iletisim', label: 'İletişim Becerisi' },
  { key: 'p_disiplin', label: 'Çalışma Disiplini' },
  { key: 'p_takim', label: 'Takım Çalışması' },
];

// Personelin anlık saha aşaması (canlı takip sekmeleri için)
function asamaBul(p: any): 'geciken' | 'alanda' | 'yolda' | 'gunaydin' | 'bekliyor' {
  if (p?.saha_durumu === 'Habersiz Gelmedi' || p?.gec_kaldi === true) return 'geciken';
  if (p?.alandayim_time) return 'alanda';
  if (p?.yoldayim_time) return 'yolda';
  if (p?.gunaydin_time) return 'gunaydin';
  return 'bekliyor';
}

const SECENEKLER: { val: 'kotu' | 'orta' | 'iyi'; label: string; aktif: string }[] = [
  { val: 'kotu', label: 'Kötü', aktif: 'bg-red-500/20 border-red-500/60 text-red-300' },
  { val: 'orta', label: 'Orta', aktif: 'bg-amber-500/20 border-amber-500/60 text-amber-300' },
  { val: 'iyi', label: 'İyi', aktif: 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300' },
];

interface EtkinlikKart {
  id: number | string;
  ad: string;
  mekan: string;
  tarih: string;
  durum: string;
  whatsapp_link: string | null;
}

export default function SahaOperasyon() {
  const { rol } = useAdminRol();
  const operasyonYazabilir = yazabilir(rol, 'operasyon'); // puanlama, not, whatsapp
  const hakedisYazabilir = yazabilir(rol, 'hakedis');     // muhasebe/hakediş onayı
  const [etkinlikler, setEtkinlikler] = useState<EtkinlikKart[]>([]);
  const [kartLoading, setKartLoading] = useState(true);

  const [selectedEtkinlik, setSelectedEtkinlik] = useState<EtkinlikKart | null>(null);
  const [personeller, setPersoneller] = useState<OperasyonPersonel[]>([]);
  const [loading, setLoading] = useState(false);

  const [saatInputs, setSaatInputs] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [noShowId, setNoShowId] = useState<number | null>(null);
  // Accordion: hangi personelin detay/puanlama paneli açık
  const [acikPersonel, setAcikPersonel] = useState<number | null>(null);
  // Canlı saha takip sekmesi (durum bazlı filtre)
  const [opTab, setOpTab] = useState<'tumu' | 'alanda' | 'yolda' | 'geciken'>('tumu');
  // Performans: aynı anda render edilen satır sayısı (lazy)
  const [gosterSayi, setGosterSayi] = useState(50);
  // Yönetici operasyon notu (her başvuru için)
  const [notInputs, setNotInputs] = useState<Record<number, string>>({});

  // Puanlama formu: her başvuru için 4 kriter seçimi + mühür durumu
  const [puanInputs, setPuanInputs] = useState<Record<number, Record<KriterKey, KriterDeger>>>({});
  const [puanlananId, setPuanlananId] = useState<number | null>(null);
  const [notKaydedenId, setNotKaydedenId] = useState<number | null>(null);
  const [muhurluSet, setMuhurluSet] = useState<Set<number>>(new Set());

  // Saha tarafından (süpervizör) onaylanan masraflar — Finans öncesi denetim listesi
  const [onayliMasraflar, setOnayliMasraflar] = useState<any[]>([]);

  // 🎧 Projeye özel dinamik süpervizör giriş kombinasyonu
  const [supervizor, setSupervizor] = useState<{ kullanici: string | null; sifre: string | null; aktif: boolean } | null>(null);
  const [spvUreten, setSpvUreten] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // 🚨 Mobilden gelen canlı acil iptaller (alarm beslemesi)
  const [acilIptaller, setAcilIptaller] = useState<any[]>([]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Acil iptalleri çek ve 15 sn'de bir tazele (mobil iptalini anlık yakala)
  useEffect(() => {
    const cek = async () => {
      try {
        const res = await fetch('/api/acil-iptal', { cache: 'no-store' });
        const data = await res.json();
        setAcilIptaller(Array.isArray(data?.iptaller) ? data.iptaller : []);
      } catch (e) {
        /* alarm beslemesi sessizce başarısız olabilir */
      }
    };
    cek();
    const id = setInterval(cek, 15000);
    return () => clearInterval(id);
  }, []);

  // Etkinlik kartlarını çek
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/ilanlar', { cache: 'no-store' });
        const data = await res.json();
        const liste: EtkinlikKart[] = (Array.isArray(data) ? data : []).map((row: any) => ({
          id: row?.id,
          ad: row?.title ?? row?.etkinlikAdi ?? `İlan #${row?.id}`,
          mekan: row?.venue ?? row?.etkinlikMekani ?? '—',
          tarih: row?.event_date ? String(row.event_date).split('T')[0] : '—',
          durum: row?.status ?? 'Başvuru Açık',
          whatsapp_link: row?.whatsapp_link ?? null,
        }));
        setEtkinlikler(liste);
      } catch (e) {
        console.error('Etkinlikler çekilemedi:', e);
      } finally {
        setKartLoading(false);
      }
    })();
  }, []);

  // Seçili etkinliğin saha onaylı masraflarını çek (Finans öncesi denetim)
  const onayliMasraflariGetir = async (ilanId: number) => {
    try {
      const res = await fetch(`/api/masraf?ilanId=${ilanId}&limit=200`, { cache: 'no-store' });
      const data = await res.json();
      const liste = Array.isArray(data?.masraflar) ? data.masraflar : [];
      setOnayliMasraflar(liste.filter((m: any) => m.durum === 'onaylandi'));
    } catch {
      setOnayliMasraflar([]);
    }
  };

  const etkinlikAc = async (etkinlik: EtkinlikKart) => {
    setSelectedEtkinlik(etkinlik);
    setPersoneller([]);
    setOnayliMasraflar([]);
    setSupervizor(null);
    onayliMasraflariGetir(Number(etkinlik.id));
    setLoading(true);
    try {
      const res = await fetch(`/api/operasyon?ilanId=${etkinlik.id}`, { cache: 'no-store' });
      const data = await res.json();
      const liste: OperasyonPersonel[] = Array.isArray(data?.personeller) ? data.personeller : [];
      setPersoneller(liste);
      setSupervizor(data?.supervizor ?? null);
      const initialSaat: Record<number, string> = {};
      const initialPuan: Record<number, Record<KriterKey, KriterDeger>> = {};
      const initialNot: Record<number, string> = {};
      const muhurlu = new Set<number>();
      liste.forEach((p) => {
        initialSaat[p.basvuru_id] =
          p.onaylanan_saat !== null && p.onaylanan_saat !== undefined ? String(p.onaylanan_saat) : '8';
        initialNot[p.basvuru_id] = (p as any).operasyon_notu ?? '';
        initialPuan[p.basvuru_id] = {
          p_kiyafet: (p.p_kiyafet as KriterDeger) ?? '',
          p_iletisim: (p.p_iletisim as KriterDeger) ?? '',
          p_disiplin: (p.p_disiplin as KriterDeger) ?? '',
          p_takim: (p.p_takim as KriterDeger) ?? '',
        };
        // Daha önce en az bir kriter girilmişse mühürlü kabul ediyoruz
        if (p.p_kiyafet || p.p_iletisim || p.p_disiplin || p.p_takim) muhurlu.add(p.basvuru_id);
      });
      setSaatInputs(initialSaat);
      setPuanInputs(initialPuan);
      setNotInputs(initialNot);
      setMuhurluSet(muhurlu);
    } catch (e) {
      console.error('Operasyon verileri çekilemedi:', e);
      setPersoneller([]);
      showToast('error', 'Personel verileri çekilemedi.');
    } finally {
      setLoading(false);
    }
  };

  // Canlı saha tazeleme: yalnızca anlık alanları (durum/saat/gecikme) günceller,
  // kullanıcının açık formdaki saat/puan/not girişlerini EZMEZ.
  const sahaTazele = async () => {
    if (!selectedEtkinlik) return;
    try {
      const res = await fetch(`/api/operasyon?ilanId=${selectedEtkinlik.id}`, { cache: 'no-store' });
      const data = await res.json();
      const liste: OperasyonPersonel[] = Array.isArray(data?.personeller) ? data.personeller : [];
      setPersoneller((prev) => {
        const m = new Map(liste.map((x) => [x.basvuru_id, x]));
        return prev.map((p) => {
          const y = m.get(p.basvuru_id);
          if (!y) return p;
          return {
            ...p,
            saha_durumu: y.saha_durumu,
            gunaydin_time: y.gunaydin_time, yoldayim_time: y.yoldayim_time,
            alandayim_time: y.alandayim_time, cikis_time: y.cikis_time,
            gunaydin_gec_dk: y.gunaydin_gec_dk, yoldayim_gec_dk: y.yoldayim_gec_dk,
            gec_kaldi: y.gec_kaldi,
          };
        });
      });
    } catch { /* sessiz */ }
  };

  // Detay açıkken sahayı 20 sn'de bir tazele (canlı geç kalma alarmı)
  useEffect(() => {
    if (!selectedEtkinlik) return;
    const id = setInterval(sahaTazele, 20000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEtkinlik]);

  // 🎧 Projeye özel dinamik süpervizör giriş kombinasyonu üret / yenile
  const spvUret = async (yenile = false) => {
    if (!selectedEtkinlik) return;
    if (yenile && !confirm('Mevcut süpervizör şifresi geçersiz olacak ve yeni bir kombinasyon üretilecek. Devam edilsin mi?')) return;
    setSpvUreten(true);
    try {
      const res = await fetch('/api/ilanlar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ilan_id: selectedEtkinlik.id, aksiyon: 'spv-uret', yenile }),
      });
      const data = await res.json();
      if (res.ok) {
        setSupervizor({ kullanici: data.kullanici, sifre: data.sifre, aktif: true });
        showToast('success', yenile ? 'Yeni süpervizör giriş kombinasyonu üretildi.' : 'Süpervizör giriş kombinasyonu hazır.');
      } else {
        showToast('error', data?.error || 'Kombinasyon üretilemedi.');
      }
    } catch {
      showToast('error', 'Sunucuya ulaşılamadı.');
    } finally {
      setSpvUreten(false);
    }
  };

  const spvKapat = async () => {
    if (!selectedEtkinlik) return;
    if (!confirm('Bu projenin süpervizör erişimi kapatılacak. Onaylıyor musunuz?')) return;
    setSpvUreten(true);
    try {
      const res = await fetch('/api/ilanlar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ilan_id: selectedEtkinlik.id, aksiyon: 'spv-kapat' }),
      });
      if (res.ok) {
        setSupervizor((s) => (s ? { ...s, aktif: false } : s));
        showToast('success', 'Süpervizör erişimi kapatıldı.');
      } else {
        showToast('error', 'Erişim kapatılamadı.');
      }
    } catch {
      showToast('error', 'Sunucuya ulaşılamadı.');
    } finally {
      setSpvUreten(false);
    }
  };

  const panoyaKopyala = async (metin: string) => {
    try { await navigator.clipboard.writeText(metin); showToast('success', 'Panoya kopyalandı.'); }
    catch { showToast('error', 'Kopyalanamadı.'); }
  };

  const handleHakedisOnayla = async (basvuru_id: number) => {
    setSavingId(basvuru_id);
    const saat = saatInputs[basvuru_id];
    try {
      const res = await fetch('/api/operasyon', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          basvuru_id,
          onaylanan_saat: saat === '' ? null : Number(saat),
          muhasebe_onay: 'onaylandi',
        }),
      });
      if (res.ok) {
        setPersoneller((prev) =>
          prev.map((p) =>
            p.basvuru_id === basvuru_id
              ? { ...p, muhasebe_onay: 'onaylandi', onaylanan_saat: saat === '' ? null : Number(saat) }
              : p
          )
        );
        showToast('success', 'Hakediş onaylandı ve muhasebeye iletildi.');
      } else {
        showToast('error', 'Onay başarısız, tekrar deneyin.');
      }
    } catch (e) {
      console.error(e);
      showToast('error', 'Sunucuya ulaşılamadı.');
    } finally {
      setSavingId(null);
    }
  };

  const handleHabersizGelmedi = async (basvuru_id: number) => {
    if (!confirm('Bu personel "Habersiz Gelmedi" olarak işaretlenecek ve güven endeksinden 20 puan düşülecek. Onaylıyor musunuz?'))
      return;
    setNoShowId(basvuru_id);
    try {
      const res = await fetch('/api/guven', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id }),
      });
      const data = await res.json();
      if (res.ok) {
        setPersoneller((prev) =>
          prev.map((p) => (p.basvuru_id === basvuru_id ? { ...p, saha_durumu: 'Habersiz Gelmedi' } : p))
        );
        showToast(
          'success',
          data?.tekrar
            ? 'Personel zaten habersiz gelmedi olarak işaretliydi.'
            : `Habersiz gelmedi işlendi · Güven endeksi: ${data?.guven_endeksi ?? '—'}`
        );
      } else {
        showToast('error', data?.error || 'İşlem başarısız.');
      }
    } catch (e) {
      console.error(e);
      showToast('error', 'Sunucuya ulaşılamadı.');
    } finally {
      setNoShowId(null);
    }
  };

  const kriterSec = (basvuru_id: number, key: KriterKey, val: 'kotu' | 'orta' | 'iyi') => {
    setPuanInputs((prev) => ({
      ...prev,
      [basvuru_id]: {
        p_kiyafet: prev[basvuru_id]?.p_kiyafet ?? '',
        p_iletisim: prev[basvuru_id]?.p_iletisim ?? '',
        p_disiplin: prev[basvuru_id]?.p_disiplin ?? '',
        p_takim: prev[basvuru_id]?.p_takim ?? '',
        [key]: val,
      },
    }));
  };

  const puanlamaKaydet = async (basvuru_id: number) => {
    const secimler = puanInputs[basvuru_id];
    if (!secimler || KRITERLER.some((k) => !secimler[k.key])) {
      showToast('error', 'Lütfen 4 kriterin tamamını seçin.');
      return;
    }
    setPuanlananId(basvuru_id);
    try {
      const res = await fetch('/api/puanlama', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id, ...secimler, operasyon_notu: notInputs[basvuru_id] ?? '' }),
      });
      const data = await res.json();
      if (res.ok) {
        setPersoneller((prev) =>
          prev.map((p) =>
            p.basvuru_id === basvuru_id
              ? { ...p, is_net_puan: data?.is_net_puan ?? p.is_net_puan, rozet: data?.badge_type ?? p.rozet }
              : p
          )
        );
        setMuhurluSet((prev) => new Set(prev).add(basvuru_id));
        showToast('success', `Puan mühürlendi · Net: ${data?.is_net_puan} · Yeni rütbe: ${data?.badge_type}`);
      } else {
        showToast('error', data?.error || 'Puanlama kaydedilemedi.');
      }
    } catch (e) {
      console.error(e);
      showToast('error', 'Sunucuya ulaşılamadı.');
    } finally {
      setPuanlananId(null);
    }
  };

  // Yönetici notunu puanlamadan bağımsız kaydeder (basvurular.operasyon_notu)
  const notKaydet = async (basvuru_id: number) => {
    setNotKaydedenId(basvuru_id);
    try {
      const res = await fetch('/api/operasyon', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id, operasyon_notu: notInputs[basvuru_id] ?? '' }),
      });
      const data = await res.json();
      if (res.ok) {
        setPersoneller((prev) =>
          prev.map((p) => (p.basvuru_id === basvuru_id ? { ...p, operasyon_notu: notInputs[basvuru_id] ?? '' } : p))
        );
        showToast('success', 'Yönetici notu kaydedildi.');
      } else {
        showToast('error', data?.error || 'Not kaydedilemedi.');
      }
    } catch (e) {
      console.error(e);
      showToast('error', 'Sunucuya ulaşılamadı.');
    } finally {
      setNotKaydedenId(null);
    }
  };

  const SaatRozet = ({ etiket, deger, renk }: { etiket: string; deger: string | null; renk: string }) => (
    <div className="flex flex-col items-center px-2.5 py-1.5 rounded-lg bg-[#262B33] border border-[#2E333D] min-w-[76px]">
      <span className="text-[9px] uppercase tracking-wider text-gray-500">{etiket}</span>
      <span className={`text-sm font-mono font-bold ${deger ? renk : 'text-gray-600'}`}>{deger || '--:--'}</span>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#15181E] text-white font-sans">
      <Sidebar />

      <main className="flex-1 p-8 overflow-x-hidden">
        {/* TOAST */}
        {toast && (
          <div
            className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-xl text-sm font-semibold shadow-2xl border ${
              toast.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-red-500/15 border-red-500/40 text-red-300'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* ===== ACİL İPTALLER & KRİTİK SAHA ALARMLARI (flaşörlü) ===== */}
        <div className="mb-6 rounded-2xl border border-red-500/40 bg-red-500/[0.06] overflow-hidden">
          <div className="flex items-center gap-2 px-5 py-3 border-b border-red-500/20 bg-red-500/10">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75 animate-ping"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
            </span>
            <h3 className="text-sm font-bold text-red-400 tracking-wider uppercase animate-pulse">🚨 Acil İptaller & Kritik Saha Alarmları</h3>
            {acilIptaller.length > 0 && (
              <span className="ml-auto text-[11px] font-bold bg-red-500/25 text-red-300 px-2.5 py-0.5 rounded-full">{acilIptaller.length} aktif uyarı</span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4">
            {acilIptaller.length === 0 ? (
              <div className="md:col-span-3 bg-[#141A17] border border-emerald-500/25 p-3.5 rounded-xl text-xs text-gray-400 text-center">
                <strong className="text-emerald-400">✓ Aktif acil iptal yok.</strong> Son 24 saatte sahadan acil çekilme bildirimi alınmadı.
              </div>
            ) : (
              acilIptaller.map((it: any) => (
                <div key={it.id} className="bg-[#1F1416] border border-red-500/30 p-3.5 rounded-xl text-xs text-gray-300">
                  <div className="flex items-center justify-between mb-1">
                    <strong className="text-red-400">⛔ Acil İptal</strong>
                    <span className="text-[10px] text-red-300/70 font-mono">{it.iptal_saati ?? '--:--'}</span>
                  </div>
                  <span className="font-bold text-white">{it.ad_soyad ?? 'Bilinmeyen Personel'}</span>
                  <span className="text-gray-500"> ({it.rozet ?? '—'})</span>
                  <p className="mt-0.5 text-gray-400">
                    {(it.etkinlik_adi ?? 'Etkinlik')} • {(it.mekan ?? '—')} görevinden çekildi. Yedek kadrodan otomatik atama tetiklendi.
                  </p>
                  {it.telefon && <p className="mt-1 text-[11px] text-gray-500">📞 {it.telefon}</p>}
                </div>
              ))
            )}
          </div>
        </div>

        {!selectedEtkinlik ? (
          /* ======================= KART GÖRÜNÜMÜ ======================= */
          <>
            <header className="mb-8">
              <h1 className="text-2xl font-bold tracking-tight">⏱️ Saha Operasyon Takibi</h1>
              <p className="text-sm text-gray-500 mt-1">
                Ekibi kurulmuş bir etkinliğe tıklayarak saha saatlerini ve hakedişleri yönetin.
              </p>
            </header>

            {kartLoading ? (
              <div className="p-12 text-center text-sm text-gray-500">Etkinlikler yükleniyor...</div>
            ) : etkinlikler.length === 0 ? (
              <div className="p-12 text-center text-sm text-gray-600">Görüntülenecek etkinlik bulunmuyor.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {etkinlikler.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => etkinlikAc(e)}
                    className="text-left bg-[#1C2027] border border-[#2A2F38] hover:border-[#A61F24]/50 rounded-2xl p-5 transition-all hover:bg-[#23272F] group"
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-[#A61F24]/15 text-[#ff5b60] border border-[#A61F24]/30 px-2 py-0.5 rounded-md">
                        {e.durum}
                      </span>
                      {e.whatsapp_link && <span className="text-[#25D366] text-sm" title="WhatsApp linki var">💬</span>}
                    </div>
                    <h3 className="text-base font-bold leading-tight group-hover:text-white">{e.ad}</h3>
                    <p className="text-xs text-gray-500 mt-2">📍 {e.mekan}</p>
                    <p className="text-xs text-gray-500 mt-1 font-mono">📅 {e.tarih}</p>
                    <p className="text-[11px] text-[#A61F24] font-semibold mt-3 group-hover:underline">
                      Saha takibini aç →
                    </p>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          /* ======================= DETAY GÖRÜNÜMÜ ======================= */
          <>
            <header className="mb-6">
              <button
                onClick={() => setSelectedEtkinlik(null)}
                className="text-xs text-gray-400 hover:text-white mb-3 inline-flex items-center gap-1"
              >
                ← Tüm Etkinlikler
              </button>
              <h1 className="text-2xl font-bold tracking-tight">{selectedEtkinlik.ad}</h1>
              <p className="text-sm text-gray-500 mt-1">
                📍 {selectedEtkinlik.mekan} • 📅 {selectedEtkinlik.tarih}
              </p>
            </header>

            {/* SAHA WHATSAPP GRUP LİNKİ — Artık Etkinlik Yönetimi'nde tanımlanır (salt-okunur) */}
            <div className="bg-[#1C2027] border border-[#25D366]/20 rounded-2xl p-4 mb-6 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#25D366]">💬 Saha WhatsApp Grubu</p>
                <p className="text-[11px] text-gray-500 mt-1">
                  {selectedEtkinlik.whatsapp_link
                    ? 'Etkinlik açılışında tanımlandı · Kabul edilen personele mobilde gösterilir.'
                    : 'Bu etkinlik için link Etkinlik Yönetimi sayfasında tanımlanmamış.'}
                </p>
              </div>
              {selectedEtkinlik.whatsapp_link && (
                <a
                  href={selectedEtkinlik.whatsapp_link}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 bg-[#25D366] hover:opacity-90 text-black text-sm font-bold px-4 py-2.5 rounded-xl transition-all"
                >
                  Grubu Aç ↗
                </a>
              )}
            </div>

            {/* ===== 🎧 PROJEYE ÖZEL DİNAMİK SÜPERVİZÖR GİRİŞİ (tek kullanımlık) ===== */}
            <div className="bg-[#1C2027] border border-[#A61F24]/25 rounded-2xl p-5 mb-6">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#ff6b6f]">🎧 Süpervizör Saha Erişimi</p>
                  <p className="text-[11px] text-gray-500 mt-1">Bu projeye özel, tek kullanımlık giriş bilgisi. O günkü süpervizöre iletin. Etkinlik tamamlandığında otomatik kapanır.</p>
                </div>
                {supervizor?.aktif && supervizor.kullanici && (
                  <span className="shrink-0 text-[10px] font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-2.5 py-1 rounded-lg">● Aktif</span>
                )}
              </div>

              {!supervizor?.kullanici || !supervizor?.aktif ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <p className="text-xs text-gray-500 flex-1">
                    {supervizor?.kullanici && !supervizor.aktif
                      ? 'Bu etkinliğin süpervizör erişimi kapalı. Yeniden üreterek aktifleştirebilirsiniz.'
                      : 'Henüz bir süpervizör giriş kombinasyonu üretilmedi.'}
                  </p>
                  <button
                    onClick={() => spvUret(false)}
                    disabled={spvUreten || !operasyonYazabilir}
                    title={!operasyonYazabilir ? 'Salt-okunur: üretme yetkiniz yok' : undefined}
                    className="shrink-0 bg-[#A61F24] hover:bg-[#8c1a1f] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {spvUreten ? 'Üretiliyor...' : '🔐 Süpervizör Girişi Üret'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-[#15181E] border border-[#2A2F38] rounded-xl px-4 py-3">
                      <p className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Kullanıcı Adı</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-mono font-bold text-white break-all">{supervizor.kullanici}</span>
                        <button onClick={() => panoyaKopyala(supervizor.kullanici || '')} className="shrink-0 text-[11px] text-gray-400 hover:text-white border border-[#363C47] rounded-lg px-2 py-1">📋</button>
                      </div>
                    </div>
                    <div className="bg-[#15181E] border border-[#2A2F38] rounded-xl px-4 py-3">
                      <p className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Şifre</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-lg font-mono font-extrabold tracking-[0.2em] text-emerald-300">{supervizor.sifre}</span>
                        <button onClick={() => panoyaKopyala(supervizor.sifre || '')} className="shrink-0 text-[11px] text-gray-400 hover:text-white border border-[#363C47] rounded-lg px-2 py-1">📋</button>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => spvUret(true)} disabled={spvUreten || !operasyonYazabilir} className="text-[11px] font-bold text-amber-300 border border-amber-500/40 hover:bg-amber-500/10 px-3 py-1.5 rounded-lg transition-all disabled:opacity-40">🎲 Yeni Şifre Üret</button>
                    <button onClick={spvKapat} disabled={spvUreten || !operasyonYazabilir} className="text-[11px] font-bold text-red-300 border border-red-500/40 hover:bg-red-500/10 px-3 py-1.5 rounded-lg transition-all disabled:opacity-40">⛔ Erişimi Kapat</button>
                    <span className="text-[10px] text-gray-600 ml-auto">Süpervizör bu bilgilerle mobilden yalnızca bu projenin Ekip & Kontrol ekranını görür.</span>
                  </div>
                </div>
              )}
            </div>

            {/* ===== ⏰ CANLI GEÇ KALMA / BİLDİRİM ALARMI (flaşörlü) ===== */}
            {(() => {
              const gecKaldiList = personeller.filter((p) => p.gec_kaldi === true && p.saha_durumu !== 'Habersiz Gelmedi');
              const gecBildirimList = personeller.filter((p) => (p.gunaydin_gec_dk || 0) > 0 || (p.yoldayim_gec_dk || 0) > 0);
              if (gecKaldiList.length === 0 && gecBildirimList.length === 0) return null;
              const kritik = gecKaldiList.length > 0;
              const renk = kritik ? 'red' : 'amber';
              const waTel = (t: string) => `https://wa.me/90${String(t || '').replace(/\D/g, '').slice(-10)}`;
              return (
                <div className={`mb-6 rounded-2xl border overflow-hidden ${kritik ? 'border-red-500/40 bg-red-500/[0.06]' : 'border-amber-500/40 bg-amber-500/[0.06]'}`}>
                  <div className={`flex items-center gap-2 px-5 py-3 border-b ${kritik ? 'border-red-500/20 bg-red-500/10' : 'border-amber-500/20 bg-amber-500/10'}`}>
                    <span className="relative flex h-2.5 w-2.5">
                      <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${kritik ? 'bg-red-500' : 'bg-amber-500'}`}></span>
                      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${kritik ? 'bg-red-500' : 'bg-amber-500'}`}></span>
                    </span>
                    <h3 className={`text-sm font-bold tracking-wider uppercase animate-pulse ${kritik ? 'text-red-400' : 'text-amber-400'}`}>⏰ Saha Geç Kalma / Bildirim Alarmı</h3>
                    <span className={`ml-auto text-[11px] font-bold px-2.5 py-0.5 rounded-full ${kritik ? 'bg-red-500/25 text-red-300' : 'bg-amber-500/25 text-amber-300'}`}>{gecKaldiList.length + gecBildirimList.length} uyarı</span>
                  </div>
                  <div className="p-4 space-y-3">
                    {gecKaldiList.length > 0 && (
                      <div>
                        <p className="text-[11px] font-bold text-red-300 mb-2">🔴 Bildirim Yok / İş saati geçti ({gecKaldiList.length})</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {gecKaldiList.map((p) => (
                            <div key={p.basvuru_id} className="flex items-center gap-2 bg-[#1F1416] border border-red-500/30 rounded-xl px-3 py-2">
                              <span className="flex-1 min-w-0 text-xs font-bold text-white truncate">{p.adSoyad}</span>
                              <span className="text-[10px] text-red-300/80 font-mono">{p.telefon}</span>
                              <a href={`tel:${p.telefon}`} className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-blue-500/15 border border-blue-500/40 text-blue-300">📞</a>
                              <a href={waTel(p.telefon)} target="_blank" rel="noreferrer" className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-[#25D366]/15 border border-[#25D366]/40 text-[#25D366]">💬</a>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {gecBildirimList.length > 0 && (
                      <div>
                        <p className="text-[11px] font-bold text-amber-300 mb-2">🟡 Geç Bildirim Yaptı ({gecBildirimList.length})</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {gecBildirimList.map((p) => (
                            <div key={p.basvuru_id} className="flex items-center gap-2 bg-[#1F1B12] border border-amber-500/30 rounded-xl px-3 py-2">
                              <span className="flex-1 min-w-0 text-xs font-bold text-white truncate">{p.adSoyad}</span>
                              <span className="text-[10px] text-amber-300/90 font-semibold whitespace-nowrap">
                                {(p.gunaydin_gec_dk || 0) > 0 && `☀️ ${p.gunaydin_gec_dk} dk`}
                                {(p.gunaydin_gec_dk || 0) > 0 && (p.yoldayim_gec_dk || 0) > 0 && ' · '}
                                {(p.yoldayim_gec_dk || 0) > 0 && `🚗 ${p.yoldayim_gec_dk} dk`}
                              </span>
                              <a href={`tel:${p.telefon}`} className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg bg-blue-500/15 border border-blue-500/40 text-blue-300">📞</a>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* ===== SAHA TARAFINDAN ONAYLANAN MASRAFLAR (Finans öncesi denetim) ===== */}
            <div className="bg-[#1C2027] border border-amber-500/20 rounded-2xl p-5 mb-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-amber-300">💸 Saha Tarafından Onaylanan Masraflar</h3>
                <span className="text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-lg">
                  Toplam: ₺{onayliMasraflar.reduce((t, m) => t + Number(m.tutar || 0), 0).toLocaleString('tr-TR')}
                </span>
              </div>
              {onayliMasraflar.length === 0 ? (
                <p className="text-xs text-gray-600">Bu etkinlik için süpervizör tarafından onaylanmış masraf bulunmuyor.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-gray-500 border-b border-[#2A2F38]">
                        <th className="py-2 pr-3 font-semibold">Personel</th>
                        <th className="py-2 pr-3 font-semibold">Masraf Türü / Açıklama</th>
                        <th className="py-2 pr-3 font-semibold text-right">Tutar</th>
                        <th className="py-2 font-semibold text-center">Fiş</th>
                      </tr>
                    </thead>
                    <tbody>
                      {onayliMasraflar.map((m) => (
                        <tr key={m.id} className="border-b border-[#23272F]/60 last:border-0">
                          <td className="py-2.5 pr-3 font-semibold text-white">{m.adSoyad || '—'}</td>
                          <td className="py-2.5 pr-3 text-gray-300">{m.aciklama || '—'}</td>
                          <td className="py-2.5 pr-3 text-right font-bold text-emerald-300">₺{Number(m.tutar || 0).toLocaleString('tr-TR')}</td>
                          <td className="py-2.5 text-center">
                            {m.fis_url ? (
                              <a href={m.fis_url} target="_blank" rel="noreferrer" className="text-blue-400 underline">📎 Gör</a>
                            ) : (
                              <span className="text-gray-600">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[10px] text-gray-600 mt-3">Bu liste, süpervizörün mobilden onayladığı masraflardan otomatik beslenir. Finans entegrasyonu ileride buradaki veriden beslenecektir.</p>
            </div>

            {/* ===== CANLI SAYAÇ KARTI (Kriz Yönetimi) ===== */}
            {(() => {
              const sayac = { gunaydin: 0, yolda: 0, alanda: 0, geciken: 0 };
              for (const p of personeller) {
                const a = asamaBul(p);
                if (a === 'gunaydin') sayac.gunaydin++;
                else if (a === 'yolda') sayac.yolda++;
                else if (a === 'alanda') sayac.alanda++;
                else if (a === 'geciken') sayac.geciken++;
              }
              const kartlar = [
                { k: 'Toplam Kadro', v: personeller.length, cls: 'text-white', bg: 'bg-[#262B33] border-[#363C47]' },
                { k: '☀️ Günaydın', v: sayac.gunaydin, cls: 'text-amber-300', bg: 'bg-amber-500/10 border-amber-500/30' },
                { k: '🚗 Yolda', v: sayac.yolda, cls: 'text-blue-300', bg: 'bg-blue-500/10 border-blue-500/30' },
                { k: '📍 Alanda', v: sayac.alanda, cls: 'text-emerald-300', bg: 'bg-emerald-500/10 border-emerald-500/30' },
                { k: '⏰ Geciken/Eksik', v: sayac.geciken, cls: 'text-red-300', bg: 'bg-red-500/10 border-red-500/40' },
              ];
              return (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
                  {kartlar.map((c) => (
                    <div key={c.k} className={`border rounded-2xl px-4 py-3 ${c.bg}`}>
                      <p className={`text-2xl font-extrabold ${c.cls}`}>{c.v}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wider">{c.k}</p>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* KABUL EDİLEN PERSONELLER */}
            <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#2A2F38] flex items-center gap-2 overflow-x-auto">
                {([
                  { id: 'tumu', label: `Tümü (${personeller.length})` },
                  { id: 'alanda', label: `Alandakiler (${personeller.filter((p) => asamaBul(p) === 'alanda').length})` },
                  { id: 'yolda', label: `Yoldakiler (${personeller.filter((p) => asamaBul(p) === 'yolda').length})` },
                  { id: 'geciken', label: `Gecikenler (${personeller.filter((p) => asamaBul(p) === 'geciken').length})` },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { setOpTab(t.id); setGosterSayi(50); }}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all border ${
                      opTab === t.id
                        ? t.id === 'geciken' ? 'bg-red-500/20 border-red-500/50 text-red-300' : 'bg-[#A61F24]/20 border-[#A61F24]/50 text-white'
                        : 'bg-[#262B33] border-[#363C47] text-gray-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="p-12 text-center text-sm text-gray-500">Yükleniyor...</div>
              ) : personeller.length === 0 ? (
                <div className="p-12 text-center text-sm text-gray-600">
                  📭 Bu etkinliğe kabul edilmiş (approved) personel bulunmuyor.
                </div>
              ) : (() => {
                const filtreli = personeller.filter((p) => opTab === 'tumu' || asamaBul(p) === opTab);
                const gosterilen = filtreli.slice(0, gosterSayi);
                if (filtreli.length === 0) {
                  return <div className="p-10 text-center text-sm text-gray-600">Bu sekmede personel yok.</div>;
                }
                // ROL & VARDIYA: en az bir personel vardiya seçtiyse liste vardiyaya göre gruplanır
                const vardiyaliMi = gosterilen.some((p) => p.vardiya_id);
                return (
                <div className="divide-y divide-[#2A2F38]">
                  {gosterilen.map((p, idx) => {
                    const onayli = p.muhasebe_onay === 'onaylandi';
                    const gecKaldi = p.gec_kaldi === true && p.saha_durumu !== 'Habersiz Gelmedi';
                    const habersiz = p.saha_durumu === 'Habersiz Gelmedi';
                    const acik = acikPersonel === p.basvuru_id;
                    const muhurlu = muhurluSet.has(p.basvuru_id);
                    const secimler = puanInputs[p.basvuru_id];
                    // Vardiya grubu başlığı: önceki personelden farklı vardiyaya geçildiğinde göster
                    const onceki = idx > 0 ? gosterilen[idx - 1] : null;
                    const grupBasligi = vardiyaliMi && (idx === 0 || (onceki?.vardiya_id ?? null) !== (p.vardiya_id ?? null));
                    const grupSayi = grupBasligi ? gosterilen.filter((x) => (x.vardiya_id ?? null) === (p.vardiya_id ?? null)).length : 0;
                    return (
                      <Fragment key={p.basvuru_id}>
                      {grupBasligi && (
                        <div className="bg-[#15181E] border-y border-[#2A2F38] px-6 py-2.5 flex items-center justify-between sticky top-0 z-10">
                          <span className="text-xs font-bold text-[#ff8a8e] uppercase tracking-wider">
                            🧩 {p.vardiya_rol || 'Vardiya Atanmamış'}{p.vardiya_saat ? ` · 🕒 ${p.vardiya_saat}` : ''}
                          </span>
                          <span className="text-[11px] text-gray-500 font-semibold">{grupSayi} kişi</span>
                        </div>
                      )}
                      <div
                        className={`transition-all ${
                          onayli
                            ? 'border-l-2 border-emerald-500'
                            : gecKaldi
                            ? 'border-l-2 border-red-500'
                            : 'border-l-2 border-transparent'
                        }`}
                      >
                        {/* ===== KAPALI BAŞLIK: numara + isim + (geciken için) hızlı arama ikonları ===== */}
                        <div className={`w-full flex items-center gap-2 pr-4 transition-all ${acik ? 'bg-[#23272F]' : 'hover:bg-[#23272F]'}`}>
                        <button
                          onClick={() => setAcikPersonel(acik ? null : p.basvuru_id)}
                          className="flex-1 min-w-0 flex items-center gap-3 pl-6 py-4 text-left"
                        >
                          <span className="w-8 h-8 rounded-lg bg-[#262B33] border border-[#363C47] flex items-center justify-center font-mono font-bold text-sm text-gray-300 shrink-0">
                            {idx + 1}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-bold truncate">{idx + 1}. {p.adSoyad}</span>
                            <span className="block text-[11px] text-gray-400 font-mono">📞 {p.telefon || '—'}</span>
                          </span>
                          {onayli && (
                            <span className="hidden sm:inline-flex items-center gap-1 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold px-2 py-1 rounded-md">✓ Onaylı</span>
                          )}
                          {habersiz && (
                            <span className="hidden sm:inline-flex items-center gap-1 bg-red-500/15 border border-red-500/40 text-red-300 text-[10px] font-bold px-2 py-1 rounded-md">⚠️ Habersiz</span>
                          )}
                          {gecKaldi && (
                            <span className="hidden sm:inline-flex items-center gap-1 bg-red-500/15 border border-red-500/40 text-red-300 text-[10px] font-bold px-2 py-1 rounded-md animate-pulse">⏰ Geç Kaldı</span>
                          )}
                          {((p.gunaydin_gec_dk || 0) > 0 || (p.yoldayim_gec_dk || 0) > 0) && (
                            <span className="hidden sm:inline-flex items-center gap-1 bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-bold px-2 py-1 rounded-md" title="Personel günaydın/yoldayım bildirimini geç yaptı">
                              🟡 {(p.gunaydin_gec_dk || 0) > 0 ? `☀️${p.gunaydin_gec_dk}dk` : ''}{(p.gunaydin_gec_dk || 0) > 0 && (p.yoldayim_gec_dk || 0) > 0 ? ' ' : ''}{(p.yoldayim_gec_dk || 0) > 0 ? `🚗${p.yoldayim_gec_dk}dk` : ''}
                            </span>
                          )}
                          {muhurlu && (
                            <span className="hidden sm:inline-flex items-center text-[10px] font-bold text-emerald-300">🔒</span>
                          )}
                          <span className="text-gray-500 text-sm w-5 text-center shrink-0">{acik ? '▾' : '▸'}</span>
                        </button>
                        {/* Hızlı iletişim: accordion kapalıyken de tek tıkla ara / WhatsApp */}
                        <a href={`tel:${p.telefon}`} title="Hemen Ara" onClick={(e) => e.stopPropagation()} className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-blue-500/15 border border-blue-500/40 text-blue-300 hover:bg-blue-500/25 transition-all">📞</a>
                        <a href={`https://wa.me/90${String(p.telefon || '').replace(/\D/g, '').slice(-10)}`} target="_blank" rel="noreferrer" title="WhatsApp" onClick={(e) => e.stopPropagation()} className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-[#25D366]/15 border border-[#25D366]/40 text-[#25D366] hover:bg-[#25D366]/25 transition-all">💬</a>
                        </div>

                        {/* ===== AÇILIR DETAY: saatler + hakediş + puanlama + yönetici notu ===== */}
                        {acik && (
                          <div className="px-6 pb-5 pt-1">
                            {gecKaldi && (
                              <div className="mb-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-red-300 bg-red-500/20 border border-red-500/40 px-2.5 py-1 rounded-lg">
                                ⏰ İş saati geçti · Alana giriş yapılmadı
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-4">
                              {/* SAHA SAATLERİ */}
                              <div className="flex items-center gap-2 flex-wrap">
                                <SaatRozet etiket="☀️ Günaydın" deger={p.gunaydin_time} renk="text-amber-400" />
                                <SaatRozet etiket="🚗 Yoldayım" deger={p.yoldayim_time} renk="text-blue-400" />
                                <SaatRozet etiket="📍 Alandayım" deger={p.alandayim_time} renk="text-emerald-400" />
                                <SaatRozet etiket="🚪 Çıkış" deger={p.cikis_time} renk="text-red-400" />
                              </div>

                              {/* ONAYLANAN SAAT */}
                              <div className="flex flex-col items-center">
                                <label className="text-[9px] uppercase tracking-wider text-gray-500 mb-1">Onaylanan Saat</label>
                                <input
                                  type="number"
                                  min={0}
                                  step={0.5}
                                  value={saatInputs[p.basvuru_id] ?? ''}
                                  disabled={onayli || !hakedisYazabilir}
                                  onChange={(e) => setSaatInputs((prev) => ({ ...prev, [p.basvuru_id]: e.target.value }))}
                                  className="w-20 text-center bg-[#262B33] border border-[#363C47] rounded-lg px-2 py-2 text-sm font-mono font-bold focus:outline-none focus:border-[#A61F24] disabled:opacity-60"
                                  placeholder="8"
                                />
                              </div>

                              {/* HAKEDİŞ + HABERSİZ */}
                              <div className="min-w-[150px] flex flex-col items-end gap-2 ml-auto">
                                {onayli ? (
                                  <span className="inline-flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold px-4 py-2.5 rounded-xl">✓ Hakediş Onaylı</span>
                                ) : (
                                  <button
                                    onClick={() => handleHakedisOnayla(p.basvuru_id)}
                                    disabled={savingId === p.basvuru_id || !hakedisYazabilir}
                                    title={!hakedisYazabilir ? 'Hakediş onayı yalnızca Finans rolünde mevcut' : undefined}
                                    className="bg-[#A61F24] hover:bg-[#8c1a1f] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    {savingId === p.basvuru_id ? 'Onaylanıyor...' : '✓ Hakedişi Onayla'}
                                  </button>
                                )}
                                {habersiz ? (
                                  <span className="inline-flex items-center gap-1.5 bg-red-500/15 border border-red-500/40 text-red-300 text-[11px] font-bold px-3 py-1.5 rounded-lg">⚠️ Habersiz Gelmedi (-20)</span>
                                ) : (
                                  <button
                                    onClick={() => handleHabersizGelmedi(p.basvuru_id)}
                                    disabled={noShowId === p.basvuru_id || !operasyonYazabilir}
                                    title={!operasyonYazabilir ? 'Salt-okunur: işaretleme yetkiniz yok' : undefined}
                                    className="text-[11px] font-bold text-red-400 hover:text-red-300 border border-red-500/30 hover:border-red-500/60 px-3 py-1.5 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    {noShowId === p.basvuru_id ? 'İşleniyor...' : '⚠️ Habersiz Gelmedi'}
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* PERFORMANS PUANLAMA + YÖNETİCİ NOTU */}
                            <div className="mt-4 pt-4 border-t border-[#2E333D]">
                              <div className="flex items-center justify-between mb-3">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">📋 Performans Puanlama</span>
                                {muhurlu && (
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 rounded-lg">
                                    🔒 Mühürlendi
                                    {p.is_net_puan != null && <span className="font-mono">· Net {p.is_net_puan}</span>}
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {KRITERLER.map((k) => (
                                  <div key={k.key} className="flex items-center justify-between gap-3 bg-[#23272F] border border-[#2E333D] rounded-xl px-3 py-2">
                                    <span className="text-xs text-gray-300">{k.label}</span>
                                    <div className="flex gap-1.5 shrink-0">
                                      {SECENEKLER.map((s) => {
                                        const aktif = secimler?.[k.key] === s.val;
                                        return (
                                          <button
                                            key={s.val}
                                            type="button"
                                            disabled={muhurlu || !operasyonYazabilir}
                                            onClick={() => kriterSec(p.basvuru_id, k.key, s.val)}
                                            className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all disabled:cursor-not-allowed ${
                                              aktif ? s.aktif : 'bg-[#262B33] border-[#363C47] text-gray-500 hover:text-gray-300 disabled:opacity-60'
                                            }`}
                                          >
                                            {s.label}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {/* OPERASYON / YÖNETİCİ NOTU */}
                              <div className="mt-4 pt-4 border-t border-[#2E333D]">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">🗒️ Operasyon / Yönetici Notu</label>
                                <textarea
                                  rows={3}
                                  value={notInputs[p.basvuru_id] ?? ''}
                                  onChange={(e) => setNotInputs((prev) => ({ ...prev, [p.basvuru_id]: e.target.value }))}
                                  placeholder="Süpervizör/İK özel notu: saha performansı, davranış, kılık-kıyafet, dikkat edilecek hususlar... (X Havuzu sicilinde de görünür)"
                                  className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-3 py-2 text-xs text-white leading-relaxed focus:outline-none focus:border-[#A61F24] resize-y min-h-[80px]"
                                />
                                <div className="flex justify-end mt-2">
                                  <button
                                    onClick={() => notKaydet(p.basvuru_id)}
                                    disabled={notKaydedenId === p.basvuru_id || !operasyonYazabilir}
                                    title={!operasyonYazabilir ? 'Salt-okunur: not kaydetme yetkiniz yok' : undefined}
                                    className="text-[11px] font-bold bg-[#2E333D] hover:bg-[#3A4150] border border-[#3E4552] text-gray-200 px-4 py-2 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    {notKaydedenId === p.basvuru_id ? 'Kaydediliyor...' : '💾 Notu Kaydet'}
                                  </button>
                                </div>
                              </div>

                              <div className="flex justify-end mt-3">
                                {muhurlu ? (
                                  <button
                                    onClick={() => setMuhurluSet((prev) => { const n = new Set(prev); n.delete(p.basvuru_id); return n; })}
                                    className="text-[11px] text-gray-400 hover:text-white border border-[#363C47] hover:border-[#3E4552] px-3 py-1.5 rounded-lg transition-all"
                                  >
                                    ✎ Düzenle
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => puanlamaKaydet(p.basvuru_id)}
                                    disabled={puanlananId === p.basvuru_id || !operasyonYazabilir}
                                    title={!operasyonYazabilir ? 'Salt-okunur: puanlama yetkiniz yok' : undefined}
                                    className="bg-[#A61F24] hover:bg-[#8c1a1f] text-white text-xs font-bold px-4 py-2 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    {puanlananId === p.basvuru_id ? 'Mühürleniyor...' : '🔒 Puanı Mühürle'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                      </Fragment>
                    );
                  })}
                  {filtreli.length > gosterilen.length && (
                    <button
                      onClick={() => setGosterSayi((n) => n + 50)}
                      className="w-full py-3 text-xs font-semibold text-gray-300 bg-[#23272F] hover:bg-[#2A2F38] transition-all"
                    >
                      ↓ Daha Fazla Göster ({filtreli.length - gosterilen.length} kişi daha)
                    </button>
                  )}
                </div>
                );
              })()}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
