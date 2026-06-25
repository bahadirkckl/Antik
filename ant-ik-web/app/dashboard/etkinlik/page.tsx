'use client';

import { useState, useEffect } from 'react';
import Sidebar from '../../components/sidebar';
import { useAdminRol } from '../../lib/useAdminRol';
import { yazabilir } from '../../lib/yetki';

// Tabloda gösterdiğimiz ilanın standart (normalize edilmiş) hali
interface Ilan {
  id: number | string;
  ad: string;
  onayBekleyen: number;
  ekip: string;
  durum: string;
  grup: string;
  tarih: string | null;
  hedefKadro: number;
  saatlikUcret: number;
  saatAraligi: string;
  kontenjanElmas: number;
  kontenjanAltin: number;
  kontenjanGumus: number;
  kontenjanBronz: number;
  yedekKontenjan: number;
}

function trTarih(d: unknown): string | null {
  if (!d) return null;
  const iso = String(d).slice(0, 10);
  const [y, m, g] = iso.split('-');
  return g && m && y ? `${g}.${m}.${y}` : iso;
}

// API/veri tabanından gelen ham satırı tablonun beklediği şekle çeviriyoruz.
function normalizeIlan(row: Record<string, unknown>, index: number): Ilan {
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const value = row[key];
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return undefined;
  };

  const ekipHazir = pick('ekip', 'ekip_sayisi', 'kadro');
  const hedefKadro = Number(pick('required_staff_count', 'hedef_kadro', 'hedefKadroSayisi') ?? 0);

  return {
    id: (pick('id', 'ilan_id') as number | string) ?? index,
    ad: String(pick('ad', 'etkinlik_adi', 'baslik', 'isim', 'ilan_adi', 'title') ?? 'İsimsiz İlan'),
    onayBekleyen: Number(pick('onayBekleyen', 'onay_bekleyen', 'bekleyen') ?? 0),
    ekip: String(ekipHazir ?? (hedefKadro ? `0/${hedefKadro}` : '0/0')),
    durum: String(pick('durum', 'status') ?? 'Başvuru Açık'),
    grup: String(pick('grup', 'havuz', 'data_havuzu', 'hedef_havuz', 'target_pool') ?? ''),
    tarih: trTarih(pick('event_date', 'operasyon_tarihi', 'tarih')),
    hedefKadro,
    saatlikUcret: Number(pick('hourly_wage', 'saatlik_ucret') ?? 0),
    saatAraligi: String(pick('hours_interval', 'calisma_saat_araligi') ?? ''),
    kontenjanElmas: Number(pick('quota_elmas') ?? 0),
    kontenjanAltin: Number(pick('quota_altin') ?? 0),
    kontenjanGumus: Number(pick('quota_gumus') ?? 0),
    kontenjanBronz: Number(pick('quota_bronz') ?? 0),
    yedekKontenjan: Number(pick('yedek_kontenjan') ?? 0),
  };
}

export default function EtkinlikYonetimi() {
  const { rol } = useAdminRol();
  const etkinlikYazabilir = yazabilir(rol, 'etkinlik');
  const [showModal, setShowModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Bağlı ana projeler (Proje Merkezi'nden gelen taslaklar)
  const [projeler, setProjeler] = useState<any[]>([]);
  const [projeId, setProjeId] = useState('');

  // Yeni İlan Form State'leri
  const [firmaIsmi, setFirmaIsmi] = useState('');
  const [toplantiNotlari, setToplantiNotlari] = useState('');
  const [etkinlikAdi, setEtkinlikAdi] = useState('');
  const [mekan, setMekan] = useState('Zorlu PSM');
  const [saat, setSaat] = useState('');
  const [baslangicSaati, setBaslangicSaati] = useState('');
  const [bitisSaati, setBitisSaati] = useState('');
  const [gunaydinAktiflikSaati, setGunaydinAktiflikSaati] = useState('3');
  const [yoldayimAktiflikSaati, setYoldayimAktiflikSaati] = useState('2');
  const [whatsappGrupLinki, setWhatsappGrupLinki] = useState('');
  const [konumLink, setKonumLink] = useState('');
  const [kurallar, setKurallar] = useState('');
  const [havuzSecimi, setHavuzSecimi] = useState('ZORLU PSM HAVUZU');
  const [isOzeti, setIsOzeti] = useState('');
  const [operasyonTarihi, setOperasyonTarihi] = useState('');
  const [saatlikUcret, setSaatlikUcret] = useState('');
  const [hedefKadro, setHedefKadro] = useState('');

  // Rütbe bazlı kadro kontenjanları
  const [kontenjanElmas, setKontenjanElmas] = useState('');
  const [kontenjanAltin, setKontenjanAltin] = useState('');
  const [kontenjanGumus, setKontenjanGumus] = useState('');
  const [kontenjanBronz, setKontenjanBronz] = useState('');

  // Yedek personel kontenjanı (asile ek olarak kabul edilebilecek yedek sayısı)
  const [yedekKontenjan, setYedekKontenjan] = useState('');

  // Kademeli ilan: her rütbenin ilanı kaç DAKİKA sonra göreceği (dinamik)
  const [elmasSure, setElmasSure] = useState('0');
  const [altinSure, setAltinSure] = useState('10');
  const [gumusSure, setGumusSure] = useState('20');
  const [bronzSure, setBronzSure] = useState('30');

  // ROL & VARDIYA KIRILIMI (dinamik): toplam kadro buradan türetilir
  type VardiyaSatir = { rolAdi: string; baslangic: string; bitis: string; gerekliSayi: string; yevmiye: string };
  const bosVardiya = (): VardiyaSatir => ({ rolAdi: '', baslangic: '', bitis: '', gerekliSayi: '', yevmiye: '' });
  const [vardiyalar, setVardiyalar] = useState<VardiyaSatir[]>([]);
  const vardiyaEkle = () => setVardiyalar((p) => [...p, bosVardiya()]);
  const vardiyaSil = (i: number) => setVardiyalar((p) => p.filter((_, idx) => idx !== i));
  const vardiyaSet = (i: number, alan: keyof VardiyaSatir, deger: string) =>
    setVardiyalar((p) => p.map((v, idx) => (idx === i ? { ...v, [alan]: deger } : v)));
  const vardiyaToplamKadro = vardiyalar.reduce((t, v) => t + (parseInt(v.gerekliSayi) || 0), 0);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Mevcut Etkinlikler
  const [mevcutEtkinlikler, setMevcutEtkinlikler] = useState<Ilan[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Seçili ilan + o ilana başvuran personeller
  const [selectedIlan, setSelectedIlan] = useState<Ilan | null>(null);
  const [basvuranlar, setBasvuranlar] = useState<any[]>([]);
  const [basvuruLoading, setBasvuruLoading] = useState(false);
  const [basvuruError, setBasvuruError] = useState<string | null>(null);
  const [onaylanan, setOnaylanan] = useState<number | null>(null);

  // Her ilan için onay bekleyen başvuru sayısı haritası
  const [onayBekleyenMap, setOnayBekleyenMap] = useState<Record<string, number>>({});

  // Sekme: aktif (Başvuru Açık/Saha Aktif) | kadro (Kadro Tamamlandı) | gecmis (Geçmiş Etkinlik)
  const [aktifSekme, setAktifSekme] = useState<'aktif' | 'kadro' | 'gecmis'>('aktif');
  const [durumIslem, setDurumIslem] = useState<number | string | null>(null);
  const [silIslem, setSilIslem] = useState<number | string | null>(null);

  // Düzenle modalı
  const [editIlan, setEditIlan] = useState<Ilan | null>(null);
  const [editForm, setEditForm] = useState({
    etkinlikAdi: '', operasyonTarihi: '', baslangicSaati: '', bitisSaati: '',
    hedefKadro: '', saatlikUcret: '', kontenjanElmas: '', kontenjanAltin: '', kontenjanGumus: '', kontenjanBronz: '', yedekKontenjan: '',
  });
  const [editSaving, setEditSaving] = useState(false);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Her ilan için başvuruları çekip 'pending' durumundakileri tam eşleşmeyle sayar
  const hesaplaOnayBekleyenler = async (liste: Ilan[]) => {
    const sonuc: Record<string, number> = {};
    try {
      await Promise.all(
        liste.map(async (job) => {
          try {
            const r = await fetch(`/api/basvurular?ilanId=${job.id}`);
            if (!r.ok) return;
            const d = await r.json();
            
            if (Array.isArray(d)) {
              const bekleyenSayisi = d.filter((b: any) => b.basvuru_durumu === 'pending').length;
              sonuc[String(job.id)] = bekleyenSayisi;
            }
          } catch (e) {
            console.error('Tekil ilan sayım hatası:', e);
          }
        })
      );
      setOnayBekleyenMap(sonuc);
    } catch (err) {
      console.error('Genel sayım hatası:', err);
    }
  };

  // İlanları API'den çeker
  const ilanlariGetir = async () => {
    try {
      setLoading(true);
      setFetchError(null);

      const res = await fetch('/api/ilanlar');
      if (!res.ok) {
        throw new Error(`Sunucu hatası (${res.status})`);
      }

      const data = await res.json();
      const liste = Array.isArray(data) ? data : [];
      const normalize = liste.map((row, i) => normalizeIlan(row, i));
      setMevcutEtkinlikler(normalize);
      
      await hesaplaOnayBekleyenler(normalize);
    } catch (err) {
      console.error('İlanlar çekilemedi:', err);
      setFetchError('İlanlar veri tabanından çekilemedi. Bağlantıyı kontrol edin.');
    } finally {
      setLoading(false);
    }
  };

  // Proje Merkezi'nde oluşturulan ana projeleri çeker (ilan bağlama için)
  const projeleriGetir = async () => {
    try {
      const res = await fetch('/api/projeler', { cache: 'no-store' });
      const data = await res.json();
      setProjeler(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Projeler çekilemedi:', err);
    }
  };

  // Proje seçilince firma/mekan gibi alanları o projeden ön-doldur
  const projeSec = (id: string) => {
    setProjeId(id);
    const p = projeler.find((x) => String(x.id) === String(id));
    if (p) {
      if (p.firma_ismi) setFirmaIsmi(p.firma_ismi);
      if (p.mekan) setMekan(p.mekan);
      if (p.brief_notlari && !toplantiNotlari) setToplantiNotlari(p.brief_notlari);
    }
  };

  useEffect(() => {
    ilanlariGetir();
    projeleriGetir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // İlanları sekmeye göre ayır
  const aktifIlanlar = mevcutEtkinlikler.filter((j) => j.durum === 'Başvuru Açık' || j.durum === 'Saha Aktif');
  const kadroIlanlar = mevcutEtkinlikler.filter((j) => j.durum === 'Kadro Tamamlandı');
  const gecmisIlanlar = mevcutEtkinlikler.filter((j) => j.durum === 'Geçmiş Etkinlik');

  const sekmeListesi: Ilan[] =
    aktifSekme === 'kadro' ? kadroIlanlar : aktifSekme === 'gecmis' ? gecmisIlanlar : aktifIlanlar;

  const goruntulenen = sekmeListesi.filter((j) => j.ad.toLowerCase().includes(searchTerm.toLowerCase()));

  // Etkinlik durumunu değiştir (Kadro Tamamlandı / Geçmiş Etkinlik / geri al)
  const etkinlikDurumDegistir = async (job: Ilan, yeniDurum: string) => {
    setDurumIslem(job.id);
    try {
      const res = await fetch('/api/ilanlar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ilan_id: job.id, aksiyon: 'durum', yeni_durum: yeniDurum }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Durum güncellenemedi.');
      setMevcutEtkinlikler((prev) => prev.map((j) => (j.id === job.id ? { ...j, durum: yeniDurum } : j)));
      showToast('success', yeniDurum === 'Kadro Tamamlandı' ? 'Kadro tamamlandı olarak işaretlendi.' : yeniDurum === 'Geçmiş Etkinlik' ? 'Etkinlik tamamlandı ve arşive taşındı.' : 'Durum güncellendi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setDurumIslem(null);
    }
  };

  // İlanı (projeyi) tamamen sil — onay sonrası
  const ilanSil = async (job: Ilan) => {
    if (!confirm(`"${job.ad}" projesini tamamen silmek istediğinize emin misiniz?\n\nBu işlem geri alınamaz; ilana ait tüm başvurular da silinir.`)) return;
    setSilIslem(job.id);
    try {
      const res = await fetch(`/api/ilanlar?id=${job.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Proje silinemedi.');
      setMevcutEtkinlikler((prev) => prev.filter((j) => j.id !== job.id));
      if (selectedIlan?.id === job.id) setSelectedIlan(null);
      showToast('success', 'Proje kalıcı olarak silindi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Silme işlemi başarısız.');
    } finally {
      setSilIslem(null);
    }
  };

  // Düzenle modalını aç
  const editAc = (job: Ilan) => {
    const [bas, bit] = (job.saatAraligi || '').split(' - ');
    setEditForm({
      etkinlikAdi: job.ad,
      operasyonTarihi: job.tarih ? job.tarih.split('.').reverse().join('-') : '',
      baslangicSaati: (bas || '').trim(),
      bitisSaati: (bit || '').trim(),
      hedefKadro: String(job.hedefKadro || ''),
      saatlikUcret: String(job.saatlikUcret || ''),
      kontenjanElmas: String(job.kontenjanElmas || ''),
      kontenjanAltin: String(job.kontenjanAltin || ''),
      kontenjanGumus: String(job.kontenjanGumus || ''),
      kontenjanBronz: String(job.kontenjanBronz || ''),
      yedekKontenjan: String(job.yedekKontenjan || ''),
    });
    setEditIlan(job);
  };

  const editKaydet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editIlan) return;
    setEditSaving(true);
    try {
      const res = await fetch('/api/ilanlar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ilan_id: editIlan.id, aksiyon: 'duzenle', degerler: editForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Güncellenemedi.');
      await ilanlariGetir();
      setEditIlan(null);
      showToast('success', 'İlan başarıyla güncellendi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Güncellenemedi.');
    } finally {
      setEditSaving(false);
    }
  };

  const toplamKontenjan =
    (parseInt(kontenjanElmas) || 0) +
    (parseInt(kontenjanAltin) || 0) +
    (parseInt(kontenjanGumus) || 0) +
    (parseInt(kontenjanBronz) || 0);
  const vardiyaModu = vardiyalar.length > 0;
  // Vardiya tanımlandıysa toplam kadro otomatik vardiyalardan türetilir; aksi halde elle girilen hedef kadro.
  const hedonKadroSayi = vardiyaModu ? vardiyaToplamKadro : (parseInt(hedefKadro) || 0);
  const kontenjanEslesiyor = toplamKontenjan === hedonKadroSayi;

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();

    // Vardiya modunda her satır eksiksiz olmalı (rol + saat + sayı)
    if (vardiyaModu) {
      const eksik = vardiyalar.find((v) => !v.rolAdi.trim() || !v.baslangic || !v.bitis || (parseInt(v.gerekliSayi) || 0) <= 0);
      if (eksik) {
        showToast('error', 'Her vardiya için rol adı, başlangıç-bitiş saati ve personel sayısı zorunludur.');
        return;
      }
    }

    if (!kontenjanEslesiyor) {
      showToast('error', `Rütbe dağılımı toplamı (${toplamKontenjan}) toplam kadro (${hedonKadroSayi}) ile eşleşmiyor.`);
      return;
    }

    if (!whatsappGrupLinki.trim()) {
      showToast('error', 'WhatsApp grup linki zorunludur. Kabul edilen personel bu link ile sahaya dahil olur.');
      return;
    }

    // Başlangıç ve bitiş saatinden çalışma saat aralığını oluştur (örn: "18:00 - 01:00")
    const saatAraligi =
      baslangicSaati && bitisSaati
        ? `${baslangicSaati} - ${bitisSaati}`
        : (baslangicSaati || bitisSaati || saat);

    setSaving(true);
    try {
      const res = await fetch('/api/ilanlar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projeId,
          firmaIsmi,
          toplantiNotlari,
          etkinlikAdi,
          etkinlikMekani: mekan,
          calismaSaatAraligi: saatAraligi,
          baslangicSaati,
          bitisSaati,
          haritaKonumLinki: konumLink,
          hedefDataHavuzu: havuzSecimi,
          sahaKurallari: kurallar,
          isDetayiOzet: isOzeti,
          saatlikUcret,
          hedefKadroSayisi: vardiyaModu ? String(hedonKadroSayi) : hedefKadro,
          operasyonTarihi,
          vardiyalar: vardiyaModu ? vardiyalar : [],
          kontenjanElmas,
          kontenjanAltin,
          kontenjanGumus,
          kontenjanBronz,
          yedekKontenjan,
          elmasSure,
          altinSure,
          gumusSure,
          bronzSure,
          gunaydinAktiflikSaati,
          yoldayimAktiflikSaati,
          whatsappGrupLinki,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'İlan oluşturulamadı.');

      await ilanlariGetir();
      setShowModal(false);

      setProjeId('');
      setFirmaIsmi('');
      setToplantiNotlari('');
      setEtkinlikAdi('');
      setMekan('Zorlu PSM');
      setSaat('');
      setBaslangicSaati('');
      setBitisSaati('');
      setGunaydinAktiflikSaati('3');
      setYoldayimAktiflikSaati('2');
      setWhatsappGrupLinki('');
      setKonumLink('');
      setKurallar('');
      setHavuzSecimi('ZORLU PSM HAVUZU');
      setIsOzeti('');
      setOperasyonTarihi('');
      setSaatlikUcret('');
      setHedefKadro('');
      setKontenjanElmas('');
      setKontenjanAltin('');
      setKontenjanGumus('');
      setKontenjanBronz('');
      setYedekKontenjan('');
      setElmasSure('0'); setAltinSure('10'); setGumusSure('20'); setBronzSure('30');
      setVardiyalar([]);

      showToast('success', data?.message || `İlan yayınlandı!`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Sistemsel bir hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  const handleExcelExport = (etkinlikAdi: string) => {
    alert(`${etkinlikAdi} için İK Personel Dağılım Excel'i indiriliyor...`);
  };

  const ilanSec = async (job: Ilan) => {
    setSelectedIlan(job);
    setBasvuranlar([]);
    setBasvuruError(null);
    setBasvuruLoading(true);
    try {
      const res = await fetch(`/api/basvurular?ilanId=${job.id}`);
      if (!res.ok) throw new Error(`Sunucu hatası (${res.status})`);
      
      const data = await res.json();
      setBasvuranlar(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Başvurular çekilemedi:', err);
      setBasvuruError('Başvuran personeller şu an çekilemedi.');
    } finally {
      setBasvuruLoading(false);
    }
  };

  // Dinamik Durum Değiştirici: Hem onaylar hem de onayı geri çeker
  const durumDegistir = async (basvuruId: number, hedefDurum: 'approved' | 'pending') => {
    setOnaylanan(basvuruId);
    try {
      const res = await fetch('/api/basvurular', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id: basvuruId, yeni_durum: hedefDurum }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Durum güncellenemedi.');

      // Yerel listedeki durumu güncelle
      setBasvuranlar(prev =>
        prev.map(b => (b.basvuru_id === basvuruId ? { ...b, basvuru_durumu: hedefDurum } : b))
      );

      // Ana tablodaki sayacı dinamik olarak arttır veya azalt
      if (selectedIlan) {
        setOnayBekleyenMap(prev => {
          const key = String(selectedIlan.id);
          const mevcut = prev[key] ?? 0;
          const yeniDeger = hedefDurum === 'pending' ? mevcut + 1 : Math.max(0, mevcut - 1);
          return { ...prev, [key]: yeniDeger };
        });
      }

      showToast('success', hedefDurum === 'approved' ? 'Personel onaylandı.' : 'Onay iptal edildi, beklemeye alındı.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'İşlem esnasında hata oluştu.');
    } finally {
      setOnaylanan(null);
    }
  };

  // GİZLİ YEDEK ÇAĞIR: Yedek personele mobilden "Kabul/Reddet" teklifi düşürür
  const yedekCagir = async (basvuruId: number) => {
    setOnaylanan(basvuruId);
    try {
      const res = await fetch('/api/basvurular', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id: basvuruId, aksiyon: 'yedek_cagir' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Teklif gönderilemedi.');
      setBasvuranlar(prev =>
        prev.map(b => (b.basvuru_id === basvuruId ? { ...b, yedek_teklif: 'teklif' } : b))
      );
      showToast('success', 'Yedek personele kadro teklifi gönderildi.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'İşlem esnasında hata oluştu.');
    } finally {
      setOnaylanan(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#15181E] text-white flex font-sans">
      <Sidebar />

      <main className="flex-1 p-8 overflow-y-auto">
        <header className="mb-10 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">📅 Etkinlik Yönetimi</h1>
            <p className="text-sm text-gray-500 mt-1">Yeni ilanlar açarak mobil uygulamaya fırlatın, kadro dağılımlarını ve geçmiş iş arşivini yönetin.</p>
          </div>
          <button 
            onClick={() => setShowModal(true)}
            disabled={!etkinlikYazabilir}
            title={!etkinlikYazabilir ? 'Bu rol için ilan oluşturma yetkisi yok' : undefined}
            className="bg-[#A61F24] hover:bg-[#85181C] text-white text-sm font-semibold px-5 py-3 rounded-xl transition-all shadow-lg shadow-[#A61F24]/10 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[#A61F24]"
          >
            + Yeni İlan Oluştur
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-10">
          {/* TABLO ALANI */}
          <section className="lg:col-span-2 bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <h3 className="text-lg font-bold tracking-tight text-gray-200">⚡ Etkinlik Planlamaları <span className="text-xs font-normal text-gray-500">(satıra tıklayın)</span></h3>
              <div className="relative w-full sm:w-56">
                <span className="absolute left-3 top-2 text-gray-500 text-xs">🔍</span>
                <input type="text" placeholder="Etkinlik ara..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#A61F24]" />
              </div>
            </div>

            {/* SEKMELER */}
            <div className="flex gap-1.5 mb-4 bg-[#15181E] border border-[#2E333D] rounded-xl p-1">
              {([
                { k: 'aktif', l: '📣 Aktif İlanlar', n: aktifIlanlar.length },
                { k: 'kadro', l: '✅ Kadrolanan İşler', n: kadroIlanlar.length },
                { k: 'gecmis', l: '🗄️ Geçmiş Etkinlikler', n: gecmisIlanlar.length },
              ] as const).map((s) => (
                <button
                  key={s.k}
                  onClick={() => { setAktifSekme(s.k); setSelectedIlan(null); }}
                  className={`flex-1 text-xs font-bold py-2 rounded-lg transition-all ${aktifSekme === s.k ? 'bg-[#A61F24] text-white' : 'text-gray-400 hover:text-white hover:bg-[#23272F]'}`}
                >
                  {s.l} <span className={`ml-1 px-1.5 py-0.5 rounded-md text-[10px] ${aktifSekme === s.k ? 'bg-black/25' : 'bg-[#262B33]'}`}>{s.n}</span>
                </button>
              ))}
            </div>

            <div className="border border-[#2E333D] rounded-xl overflow-hidden text-sm">
              <div className="bg-[#262B33] p-4 font-semibold grid grid-cols-[2fr_1fr_1fr_2.2fr] border-b border-[#2E333D] text-gray-400 text-xs">
                <div>Etkinlik Adı</div>
                <div className="text-center">{aktifSekme === 'aktif' ? 'Onay Bekleyen' : 'Tarih'}</div>
                <div className="text-center">Ekip</div>
                <div className="text-right">İşlemler</div>
              </div>

              {loading ? (
                <p className="p-8 text-center text-xs text-gray-500 animate-pulse">İlanlar yükleniyor...</p>
              ) : fetchError ? (
                <p className="p-8 text-center text-xs text-red-400">{fetchError}</p>
              ) : goruntulenen.length === 0 ? (
                <p className="p-8 text-center text-xs text-gray-600">
                  {aktifSekme === 'kadro' ? 'Kadrosu tamamlanmış iş yok.' : aktifSekme === 'gecmis' ? 'Geçmiş etkinlik arşivi boş.' : 'Aktif ilan bulunmuyor.'}
                </p>
              ) : (
                goruntulenen.map(job => {
                  return (
                    <div
                      key={job.id}
                      onClick={() => ilanSec(job)}
                      className={`p-4 grid grid-cols-[2fr_1fr_1fr_2.2fr] border-b border-[#2E333D] last:border-none hover:bg-[#23272F] items-center transition-all cursor-pointer ${
                        selectedIlan?.id === job.id ? 'bg-[#23272F] ring-1 ring-inset ring-[#A61F24]/40' : ''
                      }`}
                    >
                      <div className="font-semibold text-white text-sm min-w-0">
                        <span className="truncate block">{job.ad}</span>
                        <span className="block text-[11px] font-normal text-gray-500 mt-0.5">{job.grup}</span>
                      </div>
                      <div className="text-center">
                        {aktifSekme === 'aktif' ? (
                          (() => {
                            const bekleyen = onayBekleyenMap[String(job.id)] ?? 0;
                            return bekleyen > 0 ? (
                              <span className="bg-[#A61F24]/15 text-[#ff5b60] px-2 py-1 rounded-full text-[11px] font-bold border border-[#A61F24]/30 animate-pulse">{bekleyen} Bekliyor</span>
                            ) : (<span className="text-gray-600 text-xs">—</span>);
                          })()
                        ) : (
                          <span className="text-gray-400 text-xs font-mono">{job.tarih || '—'}</span>
                        )}
                      </div>
                      <div className="text-center font-mono text-gray-300 text-xs">{job.ekip}</div>
                      <div className="text-right flex flex-wrap gap-1.5 justify-end" onClick={(e) => e.stopPropagation()}>
                        {/* AKTİF: Düzenle + Kadro Tamamlandı */}
                        {aktifSekme === 'aktif' && (
                          <>
                            <button onClick={() => editAc(job)} disabled={!etkinlikYazabilir} title={!etkinlikYazabilir ? 'Yetkiniz yok' : undefined} className="bg-[#2E333D] hover:bg-[#3A4150] border border-[#3E4552] text-gray-200 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-all disabled:opacity-40">✏️ Düzenle</button>
                            <button onClick={() => etkinlikDurumDegistir(job, 'Kadro Tamamlandı')} disabled={!etkinlikYazabilir || durumIslem === job.id} className="bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition-all disabled:opacity-40">{durumIslem === job.id ? '...' : '✅ Kadro Tamamlandı'}</button>
                          </>
                        )}
                        {/* KADRO TAMAM: Düzenle (hâlâ aktif) + Etkinliği Tamamla */}
                        {aktifSekme === 'kadro' && (
                          <>
                            <button onClick={() => editAc(job)} disabled={!etkinlikYazabilir} title="Firma son dakika değişikliği için düzenleme açık" className="bg-[#2E333D] hover:bg-[#3A4150] border border-amber-500/40 text-amber-300 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-all disabled:opacity-40">✏️ Düzenle</button>
                            <button onClick={() => etkinlikDurumDegistir(job, 'Geçmiş Etkinlik')} disabled={!etkinlikYazabilir || durumIslem === job.id} className="bg-[#A61F24] hover:bg-[#85181C] text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition-all disabled:opacity-40">{durumIslem === job.id ? '...' : '🏁 Etkinliği Tamamla'}</button>
                          </>
                        )}
                        {/* GEÇMİŞ: kilitli */}
                        {aktifSekme === 'gecmis' && (
                          <span className="text-[11px] text-gray-500 bg-[#15181E] border border-[#2E333D] px-2.5 py-1.5 rounded-lg">🔒 Kilitli</span>
                        )}
                        <button onClick={() => handleExcelExport(job.ad)} className="bg-[#2E333D] hover:bg-[#3A4150] border border-[#3E4552] text-gray-300 text-[11px] px-2.5 py-1.5 rounded-lg transition-all">📥</button>
                        <button
                          onClick={() => ilanSil(job)}
                          disabled={!etkinlikYazabilir || silIslem === job.id}
                          title={!etkinlikYazabilir ? 'Yetkiniz yok' : 'Projeyi tamamen sil'}
                          className="bg-red-500/10 hover:bg-red-500/20 border border-red-500/40 text-red-400 text-[11px] px-2.5 py-1.5 rounded-lg transition-all disabled:opacity-40"
                        >{silIslem === job.id ? '...' : '🗑️'}</button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* DETAY PANELİ */}
          <aside className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6 min-h-[400px]">
            <h3 className="text-sm font-bold text-gray-400 mb-4 border-b border-[#2A2F38] pb-3 uppercase tracking-wider">👥 Başvuran Personeller</h3>

            {!selectedIlan ? (
              <p className="text-xs text-gray-600 text-center mt-24">Satırlardan birine tıklayarak personelleri görüntüleyin.</p>
            ) : (
              <>
                <div className="bg-[#262B33] border border-[#2E333D] rounded-xl p-3 mb-4">
                  <p className="text-sm font-bold text-white">{selectedIlan.ad}</p>
                  <p className="text-[11px] text-[#A61F24] font-semibold mt-0.5">{selectedIlan.grup}</p>
                </div>

                {basvuruLoading ? (
                  <p className="text-center text-xs text-gray-500 animate-pulse mt-8">Yükleniyor...</p>
                ) : basvuruError ? (
                  <p className="text-center text-xs text-red-400 mt-8">{basvuruError}</p>
                ) : basvuranlar.length === 0 ? (
                  <p className="text-center text-xs text-gray-600 mt-8">Henüz başvuru yok.</p>
                ) : (
                  <div className="space-y-3">
                    {basvuranlar.map(b => {
                      const onayli = b.basvuru_durumu === 'approved';
                      const yedek = b.basvuru_durumu === 'backup';
                      const teklifDurum = b.yedek_teklif || 'yok';
                      return (
                        <div key={b.basvuru_id} className="bg-[#262B33] border border-[#2E333D] rounded-xl p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative shrink-0">
                                <div className="w-10 h-10 rounded-full bg-[#A61F24] flex items-center justify-center font-bold text-sm text-white">
                                  {b.adSoyad?.[0] ?? '?'}
                                </div>
                                {onayli && <span className="w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#262B33] absolute -bottom-0.5 -right-0.5" />}
                              </div>
                              <p className="text-sm font-semibold text-white truncate">{b.adSoyad}</p>
                            </div>

                            {/* HOVER EFEKTLİ AKILLI BUTON ALANI */}
                            {onayli ? (
                              <button
                                onClick={() => durumDegistir(b.basvuru_id, 'pending')}
                                disabled={onaylanan === b.basvuru_id || !etkinlikYazabilir}
                                title={!etkinlikYazabilir ? 'Salt-okunur: değişiklik yetkiniz yok' : undefined}
                                className="group text-[11px] font-bold text-emerald-400 bg-emerald-500/10 hover:bg-red-500/10 border border-emerald-500/20 hover:border-red-500/30 px-3 py-1.5 rounded-lg whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <span className="group-hover:hidden">✓ Onaylandı</span>
                                <span className="hidden group-hover:inline text-red-400">Onayı Kaldır</span>
                              </button>
                            ) : yedek ? (
                              teklifDurum === 'kabul' ? (
                                <span className="text-[11px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-lg whitespace-nowrap">✓ Kadroya Katıldı</span>
                              ) : teklifDurum === 'red' ? (
                                <button
                                  onClick={() => yedekCagir(b.basvuru_id)}
                                  disabled={onaylanan === b.basvuru_id || !etkinlikYazabilir}
                                  title={!etkinlikYazabilir ? 'Salt-okunur: yetkiniz yok' : undefined}
                                  className="text-[11px] font-bold text-red-300 bg-red-500/10 hover:bg-amber-500/15 border border-red-500/30 px-3 py-1.5 rounded-lg whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  {onaylanan === b.basvuru_id ? '...' : '✕ Reddetti · Tekrar Çağır'}
                                </button>
                              ) : teklifDurum === 'teklif' ? (
                                <button
                                  onClick={() => yedekCagir(b.basvuru_id)}
                                  disabled={onaylanan === b.basvuru_id || !etkinlikYazabilir}
                                  className="text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-lg whitespace-nowrap transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  {onaylanan === b.basvuru_id ? '...' : '⏳ Teklif Gönderildi'}
                                </button>
                              ) : (
                                <button
                                  onClick={() => yedekCagir(b.basvuru_id)}
                                  disabled={onaylanan === b.basvuru_id || !etkinlikYazabilir}
                                  title={!etkinlikYazabilir ? 'Salt-okunur: yetkiniz yok' : 'Yedek personele aktif kadro teklifi gönder'}
                                  className="text-xs font-bold text-white bg-amber-600 hover:bg-amber-500 px-3 py-1.5 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  {onaylanan === b.basvuru_id ? '...' : '📣 Yedek Çağır'}
                                </button>
                              )
                            ) : (
                              <button
                                onClick={() => durumDegistir(b.basvuru_id, 'approved')}
                                disabled={onaylanan === b.basvuru_id || !etkinlikYazabilir}
                                title={!etkinlikYazabilir ? 'Salt-okunur: onaylama yetkiniz yok' : undefined}
                                className="text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                {onaylanan === b.basvuru_id ? '...' : '✓ Onayla'}
                              </button>
                            )}
                          </div>

                          <div className="mt-3 pl-1 space-y-1 text-[11px] text-gray-400">
                            <p>🆔 <span className="text-gray-500">TC:</span> <span className="text-gray-200 font-mono">{b.tc || '—'}</span></p>
                            <p>📞 <span className="text-gray-500">Telefon:</span> <span className="text-gray-200 font-mono">{b.telefon || '—'}</span></p>
                            <p>🛡️ <span className="text-gray-500">Rütbe:</span> <span className="text-gray-200 font-semibold">{b.rozet || 'Saha Personeli'}</span></p>
                          </div>

                          <div className="mt-2.5 pt-2.5 border-t border-[#2E333D] flex items-center gap-1.5">
                            <span className="text-[11px] text-gray-500">🕒 Başvuru Saati:</span>
                            <span className="text-[11px] font-bold text-[#A61F24] bg-[#A61F24]/10 border border-[#A61F24]/20 px-2 py-0.5 rounded-md font-mono">{b.basvuru_zamani || '--:--'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </aside>
        </div>

        {/* DÜZENLE MODALI (Kadro Tamam durumunda da aktif kalır) */}
        {editIlan && (
          <div className="fixed inset-0 bg-[#15181E]/80 backdrop-blur-sm flex items-center justify-center p-4 z-[55]">
            <div className="bg-[#1C2027] border border-[#363C47] rounded-2xl w-full max-w-xl p-6 relative max-h-[90vh] overflow-y-auto shadow-2xl">
              <button onClick={() => setEditIlan(null)} className="absolute top-4 right-4 text-gray-500 hover:text-white">✕</button>
              <h2 className="text-xl font-bold border-b border-[#2A2F38] pb-3 mb-2">✏️ İlanı Düzenle</h2>
              <p className="text-xs text-gray-500 mb-5">Firma son dakika sayı/saat değişikliği yaparsa buradan revize edin. {editIlan.durum === 'Kadro Tamamlandı' && <span className="text-amber-400 font-semibold">Bu iş "Kadro Tamam" durumunda olsa da düzenleme açıktır.</span>}</p>

              <form className="space-y-4" onSubmit={editKaydet}>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">📌 İşin Adı</label>
                  <input type="text" required value={editForm.etkinlikAdi} onChange={(e) => setEditForm((p) => ({ ...p, etkinlikAdi: e.target.value }))} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📅 Tarih</label>
                    <input type="date" value={editForm.operasyonTarihi} onChange={(e) => setEditForm((p) => ({ ...p, operasyonTarihi: e.target.value }))} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-3 py-2.5 text-sm [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🕒 Başlangıç</label>
                    <input type="time" value={editForm.baslangicSaati} onChange={(e) => setEditForm((p) => ({ ...p, baslangicSaati: e.target.value }))} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-3 py-2.5 text-sm [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🕓 Bitiş</label>
                    <input type="time" value={editForm.bitisSaati} onChange={(e) => setEditForm((p) => ({ ...p, bitisSaati: e.target.value }))} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-3 py-2.5 text-sm [color-scheme:dark]" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">👥 Personel İhtiyacı</label>
                    <input type="number" min={0} value={editForm.hedefKadro} onChange={(e) => setEditForm((p) => ({ ...p, hedefKadro: e.target.value }))} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">💸 Saatlik Ücret (₺)</label>
                    <input type="number" min={0} value={editForm.saatlikUcret} onChange={(e) => setEditForm((p) => ({ ...p, saatlikUcret: e.target.value }))} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                </div>
                <div className="bg-[#262B33] border border-[#2E333D] rounded-xl p-4">
                  <p className="text-xs font-semibold text-gray-400 mb-2">🎖️ Rütbe Bazlı Kadro</p>
                  <div className="grid grid-cols-4 gap-2">
                    <input type="number" min={0} placeholder="Elmas" value={editForm.kontenjanElmas} onChange={(e) => setEditForm((p) => ({ ...p, kontenjanElmas: e.target.value }))} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    <input type="number" min={0} placeholder="Altın" value={editForm.kontenjanAltin} onChange={(e) => setEditForm((p) => ({ ...p, kontenjanAltin: e.target.value }))} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    <input type="number" min={0} placeholder="Gümüş" value={editForm.kontenjanGumus} onChange={(e) => setEditForm((p) => ({ ...p, kontenjanGumus: e.target.value }))} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    <input type="number" min={0} placeholder="Bronz" value={editForm.kontenjanBronz} onChange={(e) => setEditForm((p) => ({ ...p, kontenjanBronz: e.target.value }))} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">🔄 Yedek Kontenjan</label>
                  <input type="number" min={0} value={editForm.yedekKontenjan} onChange={(e) => setEditForm((p) => ({ ...p, yedekKontenjan: e.target.value }))} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setEditIlan(null)} className="bg-[#2E333D] text-gray-400 px-4 py-2 rounded-xl text-sm">İptal</button>
                  <button type="submit" disabled={editSaving} className="bg-[#A61F24] hover:bg-[#85181C] text-white px-5 py-2 rounded-xl text-sm font-bold disabled:opacity-50">{editSaving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL FORMU */}
        {showModal && (
          <div className="fixed inset-0 bg-[#15181E]/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-[#1C2027] border border-[#363C47] rounded-2xl w-full max-w-2xl p-6 relative max-h-[90vh] overflow-y-auto">
              <button onClick={() => setShowModal(false)} className="absolute top-4 right-4 text-gray-500 hover:text-white">✕</button>
              <h2 className="text-xl font-bold border-b border-[#2A2F38] pb-3 mb-6">📣 Yeni Saha İlanı Yayınla</h2>
              <form className="space-y-4" onSubmit={handleCreateAd}>
                {/* BAĞLI ANA PROJE */}
                <div className="bg-[#262B33] border border-[#A61F24]/30 rounded-xl p-4">
                  <label className="block text-xs font-semibold text-gray-400 mb-2">🗂️ Bağlı Ana Proje</label>
                  <select
                    value={projeId}
                    onChange={e => projeSec(e.target.value)}
                    className="w-full bg-[#15181E] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm"
                  >
                    <option value="">— Bağımsız ilan (projesiz) —</option>
                    {projeler.map((p) => (
                      <option key={p.id} value={p.id}>{p.proje_adi}{p.firma_ismi ? ` · ${p.firma_ismi}` : ''}</option>
                    ))}
                  </select>
                  <p className="text-[10.5px] text-gray-500 mt-2 leading-relaxed">
                    Bu ilan, seçilen ana projenin <span className="text-gray-300 font-semibold">canlı bir günü/vardiyası</span> olarak açılır. O güne özel mekan/saat ve asil personel + SPV kontenjanı girip mobil uygulamaya ilan olarak fırlatın.
                  </p>
                </div>

                {/* GENEL BİLGİLER */}
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff6b6f]">1 · Genel Bilgiler</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📌 İşin Adı</label>
                    <input type="text" required placeholder="Teoman Konseri Saha Ekibi" value={etkinlikAdi} onChange={e => setEtkinlikAdi(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🏢 Firma / Müşteri İsmi</label>
                    <input type="text" placeholder="Zorlu PSM / DBL Eğlence" value={firmaIsmi} onChange={e => setFirmaIsmi(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📍 Mekan / Etkinlik Yeri</label>
                    <input type="text" required placeholder="Zorlu PSM Turkcell Sahnesi" value={mekan} onChange={e => setMekan(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🗺️ Harita Konum Linki</label>
                    <input type="url" placeholder="https://maps..." value={konumLink} onChange={e => setKonumLink(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                </div>

                {/* TARİH & SAAT */}
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff6b6f] pt-1">2 · Tarih &amp; Saat</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📅 Operasyon Tarihi</label>
                    <input type="date" required value={operasyonTarihi} onChange={e => setOperasyonTarihi(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🕒 Başlangıç Saati {vardiyaModu && <span className="text-gray-600 normal-case font-normal">(vardiyalardan türetilir)</span>}</label>
                    <input type="time" required={!vardiyaModu} disabled={vardiyaModu} value={baslangicSaati} onChange={e => setBaslangicSaati(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm [color-scheme:dark] disabled:opacity-40" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🕓 Bitiş Saati {vardiyaModu && <span className="text-gray-600 normal-case font-normal">(vardiyalardan türetilir)</span>}</label>
                    <input type="time" required={!vardiyaModu} disabled={vardiyaModu} value={bitisSaati} onChange={e => setBitisSaati(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm [color-scheme:dark] disabled:opacity-40" />
                  </div>
                </div>

                {/* ROL & VARDIYA KIRILIMI (DİNAMİK) */}
                <div className="flex items-center justify-between pt-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff6b6f]">🧩 Rol &amp; Vardiya Kırılımı <span className="text-gray-600 normal-case font-normal">(opsiyonel)</span></p>
                  <button type="button" onClick={vardiyaEkle} className="bg-[#A61F24]/15 hover:bg-[#A61F24]/25 border border-[#A61F24]/40 text-[#ff8a8e] text-[11px] font-bold px-3 py-1.5 rounded-lg transition-all">+ Vardiya/Rol Ekle</button>
                </div>
                {vardiyalar.length === 0 ? (
                  <p className="text-[11px] text-gray-600 -mt-1">Farklı rol/saat kırılımları (Kurulum, Vestiyer, Karşılama vb.) için vardiya ekleyin. Eklerseniz toplam kadro ve genel saat aralığı bu vardiyalardan otomatik hesaplanır.</p>
                ) : (
                  <div className="space-y-2">
                    {vardiyalar.map((v, i) => (
                      <div key={i} className="bg-[#262B33] border border-[#2E333D] rounded-xl p-3 grid grid-cols-1 sm:grid-cols-[1.6fr_0.9fr_0.9fr_0.8fr_1fr_auto] gap-2 items-end">
                        <div>
                          {i === 0 && <label className="block text-[10px] font-semibold text-gray-500 mb-1">Rol / Departman</label>}
                          <input type="text" placeholder="Kurulum, Vestiyer..." value={v.rolAdi} onChange={(e) => vardiyaSet(i, 'rolAdi', e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg px-2.5 py-2 text-xs" />
                        </div>
                        <div>
                          {i === 0 && <label className="block text-[10px] font-semibold text-gray-500 mb-1">Başlangıç</label>}
                          <input type="time" value={v.baslangic} onChange={(e) => vardiyaSet(i, 'baslangic', e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg px-2 py-2 text-xs [color-scheme:dark]" />
                        </div>
                        <div>
                          {i === 0 && <label className="block text-[10px] font-semibold text-gray-500 mb-1">Bitiş</label>}
                          <input type="time" value={v.bitis} onChange={(e) => vardiyaSet(i, 'bitis', e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg px-2 py-2 text-xs [color-scheme:dark]" />
                        </div>
                        <div>
                          {i === 0 && <label className="block text-[10px] font-semibold text-gray-500 mb-1">Kişi</label>}
                          <input type="number" min={1} placeholder="10" value={v.gerekliSayi} onChange={(e) => vardiyaSet(i, 'gerekliSayi', e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg px-2 py-2 text-xs" />
                        </div>
                        <div>
                          {i === 0 && <label className="block text-[10px] font-semibold text-gray-500 mb-1">Yevmiye (₺)</label>}
                          <input type="number" min={0} placeholder="1200" value={v.yevmiye} onChange={(e) => vardiyaSet(i, 'yevmiye', e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg px-2 py-2 text-xs" />
                        </div>
                        <button type="button" onClick={() => vardiyaSil(i)} title="Vardiyayı sil" className="bg-red-500/10 hover:bg-red-500/20 border border-red-500/40 text-red-400 text-xs px-2.5 py-2 rounded-lg transition-all">🗑️</button>
                      </div>
                    ))}
                    <p className="text-[11px] text-emerald-400/90 font-semibold">Toplam kadro (vardiyalardan): {vardiyaToplamKadro} kişi</p>
                  </div>
                )}

                {/* DİNAMİK BUTON ZAMANLAMA */}
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff6b6f] pt-1">⏱️ Dinamik Buton Zamanlama (Saha)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">☀️ "Günaydın/Başla" kaç saat önce açılsın?</label>
                    <input type="number" min={1} max={24} value={gunaydinAktiflikSaati} onChange={e => setGunaydinAktiflikSaati(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                    <p className="text-[10px] text-gray-600 mt-1">Etkinlik saatinden X saat önce açılır, 1 saat kala kilitlenir.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">🚗 "Yoldayım" kaç saat önce açılsın?</label>
                    <input type="number" min={1} max={24} value={yoldayimAktiflikSaati} onChange={e => setYoldayimAktiflikSaati(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                    <p className="text-[10px] text-gray-600 mt-1">Etkinlik saatinden Y saat önce açılır, etkinlik saatine kadar aktif kalır.</p>
                  </div>
                </div>

                {/* SAHA WHATSAPP GRUP LİNKİ (ZORUNLU) */}
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#25D366] pt-1">💬 Saha WhatsApp Grup Linki</p>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">WhatsApp Grup Davet Linki <span className="text-[#A61F24]">*</span></label>
                  <input
                    type="url"
                    required
                    placeholder="https://chat.whatsapp.com/..."
                    value={whatsappGrupLinki}
                    onChange={e => setWhatsappGrupLinki(e.target.value)}
                    className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm"
                  />
                  <p className="text-[10px] text-gray-600 mt-1">Bu link yalnızca İK tarafından işe kabul edilen personelin mobil "Bugün" ekranında görünür. Aday/onaysız personel göremez.</p>
                </div>

                {/* KADRO & ÜCRET */}
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff6b6f] pt-1">3 · Kadro &amp; Ücret</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">👥 Personel İhtiyacı (Asil Kadro) {vardiyaModu && <span className="text-gray-600 normal-case font-normal">(vardiyalardan)</span>}</label>
                    <input type="number" min={0} required={!vardiyaModu} disabled={vardiyaModu} placeholder="40" value={vardiyaModu ? String(vardiyaToplamKadro) : hedefKadro} onChange={e => setHedefKadro(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm disabled:opacity-60" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">💸 Saatlik Ücret (₺)</label>
                    <input type="number" min={0} required placeholder="250" value={saatlikUcret} onChange={e => setSaatlikUcret(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  </div>
                </div>
                <p className="text-[11px] text-gray-500 -mt-1">🎧 Süpervizör artık ilana başvurmaz. Etkinlik için <span className="text-gray-300 font-semibold">tek kullanımlık SPV giriş kombinasyonu</span>, Saha Operasyon ekranından üretilir.</p>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">🎯 Data Havuzu</label>
                  <select value={havuzSecimi} onChange={e => setHavuzSecimi(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm">
                    <option value="MICE HAVUZU">MICE HAVUZU</option>
                    <option value="ZORLU PSM HAVUZU">ZORLU PSM HAVUZU</option>
                    <option value="IFM HAVUZU">IFM HAVUZU</option>
                  </select>
                </div>
                <div className="bg-[#262B33] border border-[#2E333D] rounded-xl p-4 space-y-3">
                  <div className="flex justify-between text-xs font-semibold text-gray-400">
                    <span>🎖️ Rütbe Bazlı Kadro Dağılımı</span>
                    <span className={kontenjanEslesiyor ? 'text-emerald-400' : 'text-amber-400'}>{toplamKontenjan} / {hedonKadroSayi}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <input type="number" min={0} placeholder="Elmas" value={kontenjanElmas} onChange={e => setKontenjanElmas(e.target.value)} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    <input type="number" min={0} placeholder="Altın" value={kontenjanAltin} onChange={e => setKontenjanAltin(e.target.value)} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    <input type="number" min={0} placeholder="Gümüş" value={kontenjanGumus} onChange={e => setKontenjanGumus(e.target.value)} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    <input type="number" min={0} placeholder="Bronz" value={kontenjanBronz} onChange={e => setKontenjanBronz(e.target.value)} className="bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                  </div>
                </div>

                {/* YEDEK PERSONEL KONTENJANI */}
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">🔄 Yedek Personel Kontenjanı</label>
                  <input type="number" min={0} placeholder="Örn: 2" value={yedekKontenjan} onChange={e => setYedekKontenjan(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm" />
                  <p className="text-[10px] text-gray-600 mt-1">Asil kadroya ek olarak kabul edilebilecek yedek sayısı. Örn: Asil 40 + Yedek 2 = toplam 42 kişi seçilebilir.</p>
                </div>

                {/* KADEMELİ İLAN: RÜTBE GÖRÜNÜM DAKİKALARI */}
                <div className="bg-[#262B33] border border-[#2E333D] rounded-xl p-4 space-y-3">
                  <p className="text-xs font-semibold text-gray-400">⏱️ Kademeli İlan Açılış Süreleri (dakika)</p>
                  <p className="text-[10px] text-gray-600 -mt-1">İlan yayınlandıktan kaç dakika sonra hangi rütbenin göreceğini belirleyin. Örn: Elmas 0 (anında), Altın 10 dk, Gümüş 20 dk, Bronz 30 dk sonra.</p>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] text-cyan-300 mb-1">💎 Elmas</label>
                      <input type="number" min={0} value={elmasSure} onChange={e => setElmasSure(e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    </div>
                    <div>
                      <label className="block text-[10px] text-amber-300 mb-1">🥇 Altın</label>
                      <input type="number" min={0} value={altinSure} onChange={e => setAltinSure(e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    </div>
                    <div>
                      <label className="block text-[10px] text-gray-300 mb-1">🥈 Gümüş</label>
                      <input type="number" min={0} value={gumusSure} onChange={e => setGumusSure(e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    </div>
                    <div>
                      <label className="block text-[10px] text-orange-300 mb-1">🥉 Bronz</label>
                      <input type="number" min={0} value={bronzSure} onChange={e => setBronzSure(e.target.value)} className="w-full bg-[#15181E] border border-[#363C47] rounded-lg p-2 text-xs" />
                    </div>
                  </div>
                </div>

                {/* BRİEF & NOTLAR */}
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff6b6f] pt-1">4 · Brief &amp; Notlar</p>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-2">🗒️ Toplantı Sonrası Notları &amp; Brief Alanı</label>
                  <textarea rows={5} placeholder="Kıyafet kuralı (siyah takım, beyaz gömlek...), telsiz dağıtımı, toplanma saati, operasyonel detaylar, dikkat edilecek hususlar..." value={toplantiNotlari} onChange={e => setToplantiNotlari(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl p-3 text-sm leading-relaxed resize-y min-h-[120px]" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📋 Saha Kuralları</label>
                    <textarea rows={3} value={kurallar} onChange={e => setKurallar(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl p-3 text-sm resize-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 mb-2">📦 Görev Dağılım Özeti</label>
                    <textarea rows={3} required value={isOzeti} onChange={e => setIsOzeti(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl p-3 text-sm resize-none" />
                  </div>
                </div>
                <div className="flex justify-end space-x-2 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="bg-[#2E333D] text-gray-400 px-4 py-2 rounded-xl text-sm">İptal</button>
                  <button type="submit" className="bg-[#A61F24] text-white px-5 py-2 rounded-xl text-sm font-bold">Yayınla</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TOAST */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-[60]">
            <div className={`px-5 py-3 rounded-xl border text-sm shadow-2xl ${toast.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
              {toast.type === 'success' ? '✅ ' : '⚠️ '}{toast.message}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}