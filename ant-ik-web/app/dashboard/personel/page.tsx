'use client';

import { useState, useEffect, useCallback } from 'react';
import Sidebar from '../../components/sidebar';
import { useAdminRol } from '../../lib/useAdminRol';
import { yazabilir, sayfaErisebilir } from '../../lib/yetki';

export default function PersonelHavuzu() {
  const { rol } = useAdminRol();
  const personelEkleyebilir = yazabilir(rol, 'personel');
  const ikErisimi = sayfaErisebilir(rol, 'aday'); // aday sayfası erişimi = İK/Admin

  // --- İK ERKEN UYARI SİSTEMİ ---
  const [ikUyarilar, setIkUyarilar] = useState<any[]>([]);
  const [ikUyariLoading, setIkUyariLoading] = useState(false);

  const ikUyarilariGetir = useCallback(async () => {
    if (!ikErisimi) return;
    setIkUyariLoading(true);
    try {
      const res = await fetch('/api/ik-uyari?durum=acik', { cache: 'no-store' });
      const data = await res.json();
      setIkUyarilar(Array.isArray(data?.uyarilar) ? data.uyarilar : []);
    } catch {
      setIkUyarilar([]);
    } finally {
      setIkUyariLoading(false);
    }
  }, [ikErisimi]);

  useEffect(() => { ikUyarilariGetir(); }, [ikUyarilariGetir]);

  const ikUyariGuncelle = async (id: number, durum: 'goruldu' | 'cozuldu') => {
    try {
      await fetch('/api/ik-uyari', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, durum }),
      });
      ikUyarilariGetir();
    } catch { /* sessiz geç */ }
  };
  const [showModal, setShowModal] = useState(false);
  const [selectedPool, setSelectedPool] = useState('ZORLU PSM HAVUZU');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStaff, setSelectedStaff] = useState<any>(null);

  // --- GELİŞMİŞ ÇOKLU FİLTRE ALANLARI ---
  const [filterTc, setFilterTc] = useState('');
  const [filterTelefon, setFilterTelefon] = useState('');
  const [filterDerece, setFilterDerece] = useState('Tümü');
  const [filterIngilizce, setFilterIngilizce] = useState('Tümü');
  const [filterDil2, setFilterDil2] = useState('');

  const filtreSifirla = () => {
    setSearchTerm(''); setFilterTc(''); setFilterTelefon(''); setFilterDerece('Tümü');
    setFilterIngilizce('Tümü'); setFilterDil2('');
  };

  // --- X HAVUZU (Riskli Personel) gömülü filtre ---
  const [xHavuzuMode, setXHavuzuMode] = useState(false);
  const [riskliler, setRiskliler] = useState<any[]>([]);
  const [riskliLoading, setRiskliLoading] = useState(false);
  const [expandedRiskli, setExpandedRiskli] = useState<number | null>(null);
  const [riskliDetaylar, setRiskliDetaylar] = useState<Record<number, { loading: boolean; isler: any[] }>>({});

  // --- YENİ PERSONEL FORM STATE'LERİ ---
  const [isim, setIsim] = useState('');
  const [tc, setTc] = useState('');
  const [telefon, setTelefon] = useState('');
  const [yakinTelefon, setYakinTelefon] = useState('');
  const [adres, setAdres] = useState('');
  const [cinsiyet, setCinsiyet] = useState('Erkek');
  const [okul, setOkul] = useState('');
  const [okulBolum, setOkulBolum] = useState('');
  const [okulSinif, setOkulSinif] = useState('Mezun');
  const [dogumTarihi, setDogumTarihi] = useState('');
  const [boy, setBoy] = useState('');
  const [kilo, setKilo] = useState('');
  
  // Seçmeli Özellikler
  const [derece, setDerece] = useState('Bronz');
  const [hedefHavuz, setHedefHavuz] = useState('ZORLU PSM HAVUZU');
  const [ehliyet, setEhliyet] = useState('Yok');
  const [ingilizce, setIngilizce] = useState('Yok');

  // Çoklu diller — her biri seviyesiyle birlikte { dil, seviye }
  const [digerDiller, setDigerDiller] = useState<{ dil: string; seviye: string }[]>([]);
  const [dilInput, setDilInput] = useState('');
  const [dilSeviye, setDilSeviye] = useState('Başlangıç');

  // İK mülakat / görüşme notu
  const [mulakatNotu, setMulakatNotu] = useState('');
  
  // Kıyafet Demirbaş Checkbox'ları
  const [siyahAyakkabi, setSiyahAyakkabi] = useState(false);
  const [siyahPantolon, setSiyahPantolon] = useState(false);
  const [takimElbise, setTakimElbise] = useState(false);
  const [jile, setJile] = useState(false);
  const [beyazGomlek, setBeyazGomlek] = useState(false);
  const [siyahCeket, setSiyahCeket] = useState(false);

  // İK'nın belirleyeceği giriş şifresi + kayıt durumu + toast
  const [password, setPassword] = useState('');
  // Profil fotoğrafı (zorunlu) — dış kayıttaki gibi ana profile işlenir
  const [foto, setFoto] = useState<File | null>(null);
  const [fotoOnizleme, setFotoOnizleme] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Karışık görünen ama okunması kolay (I, O, 0, 1 hariç) rastgele şifre üretici
  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let pwd = '';
    for (let i = 0; i < 8; i++) {
      pwd += chars[Math.floor(Math.random() * chars.length)];
    }
    return pwd;
  };

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Modalı açarken otomatik bir başlangıç şifresi üret (İK isterse değiştirir)
  const openCreateModal = () => {
    setPassword(generatePassword());
    setShowModal(true);
  };

  // Çoklu dil + seviye etiketi ekleme / çıkarma
  const dilEkle = (dil: string, seviye: string) => {
    const temiz = dil.trim();
    if (!temiz) return;
    setDigerDiller(prev =>
      prev.some(d => d.dil.toLowerCase() === temiz.toLowerCase())
        ? prev
        : [...prev, { dil: temiz, seviye }]
    );
    setDilInput('');
    setDilSeviye('Başlangıç');
  };
  const dilCikar = (dil: string) => {
    setDigerDiller(prev => prev.filter(d => d.dil !== dil));
  };

  // Takvim seçicinin ISO değerini (yyyy-mm-dd) gg.aa.yyyy formatına çevirir
  const formatDateTR = (iso: string) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  };

  // --- SİMÜLASYON PERSONEL DATASI ---
  const [personeller, setPersoneller] = useState<any[]>([
    { 
      id: 1, isim: 'Ahmet Yılmaz', tc: '12345678902', telefon: '0532 123 45 67', yakinTelefon: '0533 111 22 33',
      adres: 'Kadıköy, İstanbul', okul: 'Marmara Üniversitesi', yas: '22', boy: '180', kilo: '75',
      derece: 'Elmas', guven: 98, havuz: 'ZORLU PSM HAVUZU', status: 'Saha Aktif',
      ehliyet: 'B Sınıfı', ingilizce: 'C1', ikinci_dil: 'Almanca (Orta)', digerDil: 'Almanca (Orta)',
      kiyafetler: ['Siyah Ayakkabı', 'Siyah Pantolon', 'Takım Elbise']
    },
    { 
      id: 2, isim: 'Melis Kaya', tc: '98765432104', telefon: '0543 987 65 43', yakinTelefon: '0542 444 55 66',
      adres: 'Beşiktaş, İstanbul', okul: 'İstanbul Üniversitesi', yas: '21', boy: '172', kilo: '58',
      derece: 'Altın', guven: 85, havuz: 'MICE HAVUZU', status: 'İzinli',
      ehliyet: 'Yok', ingilizce: 'B2', ikinci_dil: 'Fransızca (Başlangıç)', digerDil: 'Fransızca (Başlangıç)',
      kiyafetler: ['Siyah Ayakkabı', 'Siyah Pantolon', 'Jile']
    },
    { 
      id: 3, isim: 'Can Demir', tc: '45678912306', telefon: '0555 444 33 22', yakinTelefon: '0554 999 88 77',
      adres: 'Üsküdar, İstanbul', okul: 'Yıldız Teknik Üniversitesi', yas: '23', boy: '185', kilo: '82',
      derece: 'Gümüş', guven: 72, havuz: 'IFM HAVUZU', status: 'Beklemede',
      ehliyet: 'B Sınıfı', ingilizce: 'A2', ikinci_dil: 'Yok', digerDil: 'Yok',
      kiyafetler: ['Siyah Pantolon']
    },
    { 
      id: 4, isim: 'Batuhan Can', tc: '78912345608', telefon: '0531 555 66 77', yakinTelefon: '0532 888 99 00',
      adres: 'Avcılar, İstanbul', okul: 'İstanbul Aydın Üniversitesi', yas: '19', boy: '175', kilo: '70',
      derece: 'Bronz', guven: 100, havuz: 'ZORLU PSM HAVUZU', status: 'Beklemede',
      ehliyet: 'Yok', ingilizce: 'Yok', ikinci_dil: 'Yok', digerDil: 'Yok',
      kiyafetler: ['Siyah Ayakkabı']
    }
  ]);

  const norm = (s: any) => String(s ?? '').toLowerCase().trim();

  // Bir kaydın ikinci dil/diğer dil bilgisini tek metne indirger (normal + riskli uyumlu)
  const ikinciDilMetni = (p: any) => {
    if (p?.ikinci_dil) return String(p.ikinci_dil);
    if (typeof p?.digerDil === 'string' && p.digerDil !== 'Yok') return p.digerDil;
    if (Array.isArray(p?.digerDiller)) return p.digerDiller.map((d: any) => `${d.dil} ${d.seviye}`).join(' ');
    return '';
  };

  // Hem genel listede hem de Olumsuz Personeller listesinde çalışan ortak filtre.
  // Kayıtta olmayan (boş/placeholder) alanlar için ilgili kriter atlanır (esnek).
  const filtreGecer = (p: any) => {
    const ad = p?.isim ?? p?.adSoyad ?? '';
    const tc = p?.tc ?? '';
    const tel = p?.telefon ?? '';
    const derece = p?.derece ?? p?.rozet ?? '';
    const ing = p?.ingilizce ?? '';
    const dil2 = ikinciDilMetni(p);

    // Ad Soyad
    if (searchTerm.trim() && !norm(ad).includes(norm(searchTerm))) return false;
    // T.C. (boş/—  ise atla)
    if (filterTc.trim() && !(norm(tc) === '' || tc === '—') && !norm(tc).includes(norm(filterTc))) return false;
    // Telefon (boş/— ise atla)
    if (filterTelefon.trim() && !(norm(tel) === '' || tel === '—') && !norm(tel).includes(norm(filterTelefon))) return false;
    // Saha Derecesi / Rozet
    if (filterDerece !== 'Tümü' && norm(derece) !== norm(filterDerece)) return false;
    // İngilizce Düzeyi (CEFR). Var/Yok gibi placeholder değerlerde kriter atlanır.
    if (filterIngilizce !== 'Tümü') {
      const placeholder = ['', 'var', 'yok', '—', '-'].includes(norm(ing));
      if (!placeholder && !norm(ing).includes(norm(filterIngilizce))) return false;
    }
    // 2. Dil (boşsa atla)
    if (filterDil2.trim() && norm(dil2) !== '' && !norm(dil2).includes(norm(filterDil2))) return false;
    return true;
  };

  // Genel liste: önce havuz, sonra ortak filtre
  const filteredStaff = personeller.filter(p => p.havuz === selectedPool && filtreGecer(p));
  // Olumsuz personeller listesi: aynı ortak filtre
  const filteredRiskliler = riskliler.filter((r: any) => filtreGecer(r));

  // İK Ofis Mülakat Form Kaydı — verileri /api/personal ucuna POST eder
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!password.trim()) {
      showToast('error', 'Personel için bir giriş şifresi belirlemelisiniz.');
      return;
    }

    if (!foto) {
      showToast('error', 'Profil fotoğrafı zorunludur. Lütfen personelin fotoğrafını yükleyin.');
      return;
    }

    const kiyafetListesi = [];
    if (siyahAyakkabi) kiyafetListesi.push('Siyah Ayakkabı');
    if (siyahPantolon) kiyafetListesi.push('Siyah Pantolon');
    if (takimElbise) kiyafetListesi.push('Takım Elbise');
    if (jile) kiyafetListesi.push('Jile');
    if (beyazGomlek) kiyafetListesi.push('Beyaz Gömlek');
    if (siyahCeket) kiyafetListesi.push('Siyah Ceket');

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('adSoyad', isim);
      fd.append('tcKimlik', tc);
      fd.append('sahaDerecesi', derece);
      fd.append('hedefHavuz', hedefHavuz);
      fd.append('telefon', telefon);
      fd.append('yakinTelefon', yakinTelefon);
      fd.append('cinsiyet', cinsiyet);
      fd.append('dogumTarihi', formatDateTR(dogumTarihi));
      fd.append('boy', boy);
      fd.append('kilo', kilo);
      fd.append('okul', okul);
      fd.append('okulBolum', okulBolum);
      fd.append('okulSınıf', okulSinif);
      fd.append('ehliyet', ehliyet);
      fd.append('ingilizce', ingilizce);
      fd.append('digerDiller', JSON.stringify(digerDiller));
      fd.append('adres', adres);
      fd.append('kiyafetler', JSON.stringify(kiyafetListesi));
      fd.append('mulakatNotu', mulakatNotu);
      fd.append('password', password);
      fd.append('foto', foto);

      const res = await fetch('/api/personal', {
        method: 'POST',
        body: fd,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || 'Personel kaydedilemedi.');
      }

      // Başarılı: listeyi anlık güncellemek için yerel state'e de ekleyelim
      const newStaff = {
        id: data?.userId ?? Date.now(),
        isim, tc, telefon, yakinTelefon, adres, cinsiyet, okul, okulBolum, okulSinif,
        dogumTarihi: formatDateTR(dogumTarihi), boy, kilo,
        derece,
        guven: 100,
        havuz: hedefHavuz,
        status: 'Beklemede',
        ehliyet, ingilizce, digerDiller, mulakatNotu,
        kiyafetler: kiyafetListesi,
      };
      setPersoneller([newStaff, ...personeller]);

      setShowModal(false);

      // Formu Sıfırla
      setIsim(''); setTc(''); setTelefon(''); setYakinTelefon(''); setAdres(''); setCinsiyet('Erkek'); setOkul(''); setOkulBolum(''); setOkulSinif('Mezun'); setDogumTarihi(''); setBoy(''); setKilo('');
      setDerece('Bronz'); setHedefHavuz('ZORLU PSM HAVUZU'); setEhliyet('Yok'); setIngilizce('Yok'); setDigerDiller([]); setDilInput(''); setDilSeviye('Başlangıç');
      setSiyahAyakkabi(false); setSiyahPantolon(false); setTakimElbise(false); setJile(false); setBeyazGomlek(false); setSiyahCeket(false);
      setMulakatNotu(''); setPassword('');
      setFoto(null); setFotoOnizleme(null);

      showToast('success', data?.message || `Mülakat onaylandı! ${isim} ${hedefHavuz} grubuna kaydedildi.`);
    } catch (err) {
      console.error('Personel kayıt isteği başarısız:', err);
      showToast('error', err instanceof Error ? err.message : 'Sistemsel bir hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  // --- X HAVUZU: Riskli personelleri (olumsuz geri bildirim) aynı liste içinde gösterir ---
  const xHavuzunuYukle = async () => {
    const yeniMod = !xHavuzuMode;
    setXHavuzuMode(yeniMod);
    setSelectedStaff(null);
    setExpandedRiskli(null);
    if (yeniMod && riskliler.length === 0) {
      setRiskliLoading(true);
      try {
        const res = await fetch('/api/x-havuzu', { cache: 'no-store' });
        const data = await res.json();
        setRiskliler(Array.isArray(data?.personeller) ? data.personeller : []);
      } catch (e) {
        console.error('X Havuzu çekilemedi:', e);
      } finally {
        setRiskliLoading(false);
      }
    }
  };

  const riskliDetayAc = async (profile_id: number) => {
    if (expandedRiskli === profile_id) { setExpandedRiskli(null); return; }
    setExpandedRiskli(profile_id);
    if (riskliDetaylar[profile_id] && !riskliDetaylar[profile_id].loading) return;
    setRiskliDetaylar(prev => ({ ...prev, [profile_id]: { loading: true, isler: [] } }));
    try {
      const res = await fetch(`/api/x-havuzu?profileId=${profile_id}`, { cache: 'no-store' });
      const data = await res.json();
      setRiskliDetaylar(prev => ({ ...prev, [profile_id]: { loading: false, isler: Array.isArray(data?.isler) ? data.isler : [] } }));
    } catch (e) {
      console.error('Riskli detay çekilemedi:', e);
      setRiskliDetaylar(prev => ({ ...prev, [profile_id]: { loading: false, isler: [] } }));
    }
  };

  // --- HAVUZLAR ARASI TRANSFER FONKSİYONU ---
  const handleTransferPool = (id: number, yeniHavuz: string) => {
    const updated = personeller.map(p => {
      if (p.id === id) {
        return { ...p, havuz: yeniHavuz };
      }
      return p;
    });
    setPersoneller(updated);
    
    // Sağ taraftaki detay kartını ve seçili personeli de güncelle
    if (selectedStaff && selectedStaff.id === id) {
      setSelectedStaff({ ...selectedStaff, havuz: yeniHavuz });
    }
    
    alert(`Personel başarıyla ${yeniHavuz} grubuna aktarıldı!`);
  };

  return (
    <div className="min-h-screen bg-[#15181E] text-white flex font-sans">
      <Sidebar />

      <main className="flex-1 p-8 overflow-y-auto">
        {/* HEADER */}
        <header className="mb-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">👥 Personel Havuzu Kontrolü</h1>
            <p className="text-sm text-gray-500 mt-1">4 farklı kademe (Bronz, Gümüş, Altın, Elmas) yönetimi ve havuzlar arası anlık personel transferi.</p>
          </div>
          <button 
            onClick={openCreateModal}
            disabled={!personelEkleyebilir}
            title={!personelEkleyebilir ? 'Bu rol için personel ekleme yetkisi yok' : undefined}
            className="bg-[#A61F24] hover:bg-[#85181C] text-white text-sm font-bold px-5 py-3 rounded-xl transition-all shadow-lg shadow-[#A61F24]/10 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[#A61F24]"
          >
            + Mülakat Sonucu Yeni Personel Ekle
          </button>
        </header>

        {/* ===== İK ERKEN UYARI SİSTEMİ (yalnız İK + Admin) ===== */}
        {ikErisimi && ikUyarilar.length > 0 && (
          <section className="bg-red-950/20 border border-red-500/30 rounded-2xl p-5 mb-8">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-red-300 flex items-center gap-2">
                🚨 İK Erken Uyarı Sistemi
                <span className="text-[10px] bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full">{ikUyarilar.length}</span>
              </h3>
              <button onClick={ikUyarilariGetir} className="text-[11px] text-gray-400 hover:text-white">↻ Yenile</button>
            </div>
            <div className="space-y-2">
              {ikUyarilar.map((u) => {
                const renk = u.tur === 'guven_dusuk' ? 'amber' : u.tur === 'olumsuz_puan' ? 'red' : u.tur === 'gec_bildirim' ? 'amber' : 'blue';
                const etiket = u.tur === 'guven_dusuk' ? 'Görüşme Gerekli' : u.tur === 'olumsuz_puan' ? 'Olumsuz Performans' : u.tur === 'gec_bildirim' ? 'Geç Bildirim' : 'Acil İptal';
                return (
                  <div key={u.id} className={`flex items-center gap-3 bg-[#1C2027] border rounded-xl px-4 py-3 ${u.durum === 'yeni' ? 'border-red-500/40' : 'border-[#2A2F38]'}`}>
                    <span className={`text-[10px] font-bold px-2 py-1 rounded-md shrink-0 ${renk === 'amber' ? 'bg-amber-500/15 text-amber-300' : renk === 'red' ? 'bg-red-500/15 text-red-300' : 'bg-blue-500/15 text-blue-300'}`}>{etiket}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-200 truncate">{u.mesaj}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">📞 {u.telefon || '—'} • {u.tarih}{u.durum === 'yeni' && <span className="text-red-400 font-bold ml-2">● YENİ</span>}</p>
                    </div>
                    {u.durum === 'yeni' && (
                      <button onClick={() => ikUyariGuncelle(u.id, 'goruldu')} className="text-[11px] font-bold text-gray-300 border border-[#363C47] hover:border-[#3E4552] px-3 py-1.5 rounded-lg transition-all shrink-0">Görüldü</button>
                    )}
                    <button onClick={() => ikUyariGuncelle(u.id, 'cozuldu')} className="text-[11px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-lg transition-all shrink-0">✓ Çözüldü</button>
                  </div>
                );
              })}
            </div>
            {ikUyariLoading && <p className="text-[11px] text-gray-500 mt-2">Yükleniyor...</p>}
          </section>
        )}

        {/* ===== GELİŞMİŞ ÇOKLU FİLTRELEME PANELİ (hem genel hem olumsuz listede çalışır) ===== */}
        <section className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-5 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-gray-200 flex items-center gap-2">🔎 Gelişmiş Filtreleme</h3>
            <button onClick={filtreSifirla} className="text-[11px] font-bold text-gray-400 hover:text-white border border-[#363C47] hover:border-[#3E4552] px-3 py-1.5 rounded-lg transition-all">
              ↺ Filtreleri Temizle
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Ad Soyad</label>
              <input type="text" placeholder="İsim ara..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#A61F24]" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">T.C. Kimlik No</label>
              <input type="text" inputMode="numeric" placeholder="11 haneli..." value={filterTc} onChange={e => setFilterTc(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#A61F24]" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Telefon Numarası</label>
              <input type="text" inputMode="tel" placeholder="05XX..." value={filterTelefon} onChange={e => setFilterTelefon(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#A61F24]" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Saha Derecesi / Rozet</label>
              <select value={filterDerece} onChange={e => setFilterDerece(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#A61F24]">
                {['Tümü', 'Elmas', 'Altın', 'Gümüş', 'Bronz'].map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">İngilizce Düzeyi</label>
              <select value={filterIngilizce} onChange={e => setFilterIngilizce(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#A61F24]">
                {['Tümü', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(l => <option key={l} value={l}>{l === 'Tümü' ? 'Tümü' : l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">2. Dil Düzeyi</label>
              <input type="text" placeholder="Almanca, Rusça..." value={filterDil2} onChange={e => setFilterDil2(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#A61F24]" />
            </div>
          </div>
        </section>

        {/* 4 BÜYÜK DATA HAVUZU SEKMELERI */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {['ZORLU PSM HAVUZU', 'MICE HAVUZU', 'IFM HAVUZU', 'X HAVUZU'].map((pool) => (
            <button
              key={pool}
              onClick={() => { setSelectedPool(pool); setSelectedStaff(null); }}
              className={`p-4 rounded-xl text-xs font-bold tracking-wider transition-all border text-center ${
                selectedPool === pool 
                  ? 'bg-[#A61F24] border-[#A61F24] text-white shadow-lg shadow-[#A61F24]/10' 
                  : 'bg-[#1C2027] border-[#2A2F38] text-gray-400 hover:text-white hover:border-[#363C47]'
              }`}
            >
              {pool}
            </button>
          ))}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* SOL TARAF: PERSONEL LİSTESİ */}
          <div className="lg:col-span-2 bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6">
            <div className="flex justify-between items-center mb-4 gap-3">
              <h3 className="font-bold text-gray-200 text-base">
                {xHavuzuMode ? '🚩 Olumsuz Personeller' : selectedPool}
              </h3>
              <button
                onClick={xHavuzunuYukle}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all whitespace-nowrap ${
                  xHavuzuMode
                    ? 'bg-[#2E333D] border-[#3E4552] text-gray-300 hover:text-white'
                    : 'bg-red-500/15 border-red-500/40 text-red-300 hover:bg-red-500/25'
                }`}
              >
                {xHavuzuMode ? '← Normal Listeye Dön' : '🚩 Olumsuz Personelleri Göster'}
              </button>
            </div>

            {xHavuzuMode ? (
              /* ===== X HAVUZU: Riskli Personel Listesi (accordion) ===== */
              <div className="border border-[#2E333D] rounded-xl overflow-hidden text-sm">
                {riskliLoading ? (
                  <p className="p-8 text-center text-xs text-gray-500 animate-pulse">Riskli personeller yükleniyor...</p>
                ) : filteredRiskliler.length === 0 ? (
                  <p className="p-8 text-center text-xs text-gray-600">{riskliler.length === 0 ? '✅ Olumsuz sicili olan personel bulunmuyor.' : '🔎 Filtrelerle eşleşen olumsuz personel yok.'}</p>
                ) : (
                  filteredRiskliler.map((r: any) => {
                    const acik = expandedRiskli === r.profile_id;
                    const detay = riskliDetaylar[r.profile_id];
                    return (
                      <div key={r.profile_id} className="border-b border-[#2E333D] last:border-none">
                        <button
                          onClick={() => riskliDetayAc(r.profile_id)}
                          className={`w-full flex items-center gap-3 p-4 text-left transition-all ${acik ? 'bg-[#23272F]' : 'hover:bg-[#23272F]'}`}
                        >
                          <div className="w-9 h-9 rounded-full bg-red-500/20 text-red-300 flex items-center justify-center font-bold text-xs shrink-0">
                            {r.adSoyad?.[0] || '?'}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-white truncate">{r.adSoyad}</p>
                            <p className="text-[11px] text-cyan-400 font-semibold uppercase">{r.rozet}</p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold px-3 py-1.5 rounded-full shrink-0">
                            🚩 {r.toplam_kotu} Olumsuz Bildirim
                          </span>
                          <span className="text-gray-500 text-sm w-5 text-center shrink-0">{acik ? '▾' : '▸'}</span>
                        </button>

                        {acik && (
                          <div className="bg-[#181B21] border-t border-[#2A2F38] px-4 py-3">
                            {!detay || detay.loading ? (
                              <p className="text-xs text-gray-500 py-2">Sicil kaydı yükleniyor...</p>
                            ) : detay.isler.length === 0 ? (
                              <p className="text-xs text-gray-600 py-2">Detaylı olumsuz kayıt bulunamadı.</p>
                            ) : (
                              <div className="space-y-2.5">
                                {detay.isler.map((is: any) => (
                                  <div key={is.basvuru_id} className="bg-[#1C2027] border border-[#2E333D] rounded-lg p-3">
                                    <p className="text-xs font-bold text-white mb-1.5">
                                      <span className="font-mono text-gray-400">{is.tarih}</span> · {is.etkinlikAdi}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {(is.kotu_kriterler || []).map((k: string) => (
                                        <span key={k} className="text-[11px] font-semibold bg-red-500/10 border border-red-500/25 text-red-300 px-2 py-0.5 rounded">
                                          {k}: Kötü
                                        </span>
                                      ))}
                                    </div>
                                    {is.operasyon_notu ? (
                                      <p className="mt-2 pt-2 border-t border-[#2E333D] text-xs text-gray-300 italic">🗒️ "{is.operasyon_notu}"</p>
                                    ) : (
                                      <p className="mt-1.5 text-[11px] text-gray-600">Süpervizör notu girilmemiş.</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
            <div className="border border-[#2E333D] rounded-xl overflow-hidden text-sm">
              <div className="bg-[#262B33] p-4 font-semibold grid grid-cols-5 text-gray-400 border-b border-[#2E333D] text-xs">
                <div>Ad Soyad</div>
                <div className="text-center">Saha Derecesi</div>
                <div className="text-center">Güven Faktörü</div>
                <div className="text-center">İletişim</div>
                <div className="text-right">Aksiyon</div>
              </div>

              {filteredStaff.length > 0 ? (
                filteredStaff.map(p => (
                  <div key={p.id} className="p-4 grid grid-cols-5 border-b border-[#2E333D] last:border-none hover:bg-[#23272F] items-center transition-all">
                    <div className="font-semibold text-white">{p.isim}</div>
                    <div className="text-center">
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                        p.derece === 'Elmas' ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' :
                        p.derece === 'Altın' ? 'bg-amber-400/10 text-amber-400 border-amber-400/20' :
                        p.derece === 'Gümüş' ? 'bg-slate-400/10 text-slate-300 border-slate-400/20' :
                        'bg-orange-500/10 text-orange-400 border-orange-500/20'
                      }`}>
                        🛡️ {p.derece}
                      </span>
                    </div>
                    <div className="text-center font-mono font-bold text-emerald-400">%{p.guven}</div>
                    <div className="text-center text-xs text-gray-400 font-mono">{p.telefon}</div>
                    <div className="text-right">
                      <button 
                        onClick={() => setSelectedStaff(p)}
                        className="bg-[#2E333D] hover:bg-[#3A4150] border border-[#3E4552] text-gray-300 text-xs px-3 py-1.5 rounded-lg transition-all"
                      >
                        📂 İncele / Aktar
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="p-8 text-center text-xs text-gray-600">Bu havuzda personel bulunamadı.</p>
              )}
            </div>
            )}
          </div>

          {/* SAĞ TARAF: DETAYLI PERSONEL KARTI VE HAVUZ AKTARMA */}
          <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6 min-h-[400px]">
            <h3 className="text-sm font-bold text-gray-400 mb-4 border-b border-[#2A2F38] pb-2 uppercase tracking-wider">📋 Mülakat & Dosya Detayları</h3>
            {selectedStaff ? (
              <div className="space-y-5 text-xs">
                <div className="flex items-center space-x-3 bg-[#262B33] p-3 rounded-xl border border-[#2E333D]">
                  <div className="w-10 h-10 rounded-full bg-[#A61F24] flex items-center justify-center font-bold text-sm text-white">
                    {selectedStaff.isim[0]}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{selectedStaff.isim}</h4>
                    <p className="text-[11px] text-gray-400">Şu Anki Grubu: <span className="text-[#A61F24] font-bold">{selectedStaff.havuz}</span></p>
                  </div>
                </div>

                {/* 🔄 HIZLI HAVUZ DEĞİŞTİRME SEÇENEĞİ */}
                <div className="bg-[#262B33] p-3 rounded-xl border border-dashed border-[#3E4552]">
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-2">🔄 Farklı Havuza Transfer Et</label>
                  <select 
                    value={selectedStaff.havuz}
                    onChange={(e) => handleTransferPool(selectedStaff.id, e.target.value)}
                    className="w-full bg-[#15181E] border border-[#363C47] rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#A61F24]"
                  >
                    <option value="ZORLU PSM HAVUZU">ZORLU PSM HAVUZU</option>
                    <option value="MICE HAVUZU">MICE HAVUZU</option>
                    <option value="IFM HAVUZU">IFM HAVUZU</option>
                    <option value="X HAVUZU">X HAVUZU</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3 bg-[#262B33] p-3 rounded-xl text-gray-400">
                  <p><strong>{selectedStaff.dogumTarihi ? '🎂 Doğum:' : 'Yaş:'}</strong> {selectedStaff.dogumTarihi ? selectedStaff.dogumTarihi : `${selectedStaff.yas} Yaş`}</p>
                  <p><strong>Fizik:</strong> {selectedStaff.boy}cm / {selectedStaff.kilo}kg</p>
                  {selectedStaff.cinsiyet && <p><strong>⚧ Cinsiyet:</strong> {selectedStaff.cinsiyet}</p>}
                  <p className="col-span-2"><strong>🎓 Okul:</strong> {selectedStaff.okul}{selectedStaff.okulBolum ? ` — ${selectedStaff.okulBolum}` : ''}{selectedStaff.okulSinif ? ` (${selectedStaff.okulSinif})` : ''}</p>
                </div>

                <div className="space-y-1.5 text-gray-400">
                  <p><strong>📞 Personel Tel:</strong> <span className="text-white font-mono">{selectedStaff.telefon}</span></p>
                  <p><strong>🚨 Yakını Tel:</strong> <span className="text-white font-mono">{selectedStaff.yakinTelefon}</span></p>
                  <p><strong>📍 Açık Adres:</strong> <span className="text-white">{selectedStaff.adres}</span></p>
                  <p><strong>🚗 Ehliyet:</strong> <span className="text-white">{selectedStaff.ehliyet}</span></p>
                  <p><strong>🗣️ Diller:</strong> <span className="text-white">{selectedStaff.ingilizce}{Array.isArray(selectedStaff.digerDiller) ? (selectedStaff.digerDiller.length ? ` / ${selectedStaff.digerDiller.map((d: { dil: string; seviye: string }) => `${d.dil} (${d.seviye})`).join(', ')}` : '') : (selectedStaff.digerDil ? ` / ${selectedStaff.digerDil}` : '')}</span></p>
                </div>

                <div>
                  <p className="text-gray-500 font-semibold mb-2 uppercase text-[10px]">👔 Kıyafet Demirbaş Mevcudiyeti</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedStaff.kiyafetler.map((k: string, idx: number) => (
                      <span key={idx} className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] px-2 py-0.5 rounded">✓ {k}</span>
                    ))}
                  </div>
                </div>

                {selectedStaff.mulakatNotu && (
                  <div>
                    <p className="text-gray-500 font-semibold mb-2 uppercase text-[10px]">📝 İK Görüşme Notu</p>
                    <p className="bg-[#262B33] border border-[#2E333D] rounded-xl p-3 text-gray-300 leading-relaxed whitespace-pre-wrap">{selectedStaff.mulakatNotu}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-gray-600 text-center mt-24">Havuzdan bir personelin "İncele / Aktar" butonuna basarak transfer işlemlerini yapabilirsiniz.</p>
            )}
          </div>
        </div>

        {/* FORM MODAL */}
        {showModal && (
          <div className="fixed inset-0 bg-[#15181E]/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-[#1C2027] border border-[#363C47] rounded-2xl w-full max-w-2xl p-6 relative max-h-[90vh] overflow-y-auto shadow-2xl">
              <button onClick={() => setShowModal(false)} className="absolute top-4 right-4 text-gray-500 hover:text-white text-xl">✕</button>
              <h2 className="text-xl font-bold border-b border-[#2A2F38] pb-3 mb-6">📝 Ofis Mülakatı Onaylı Yeni Personel Kaydı</h2>
              
              <form className="space-y-4" onSubmit={handleCreateStaff}>

                {/* PROFİL FOTOĞRAFI (ZORUNLU) */}
                <div className="flex items-center gap-4 bg-[#262B33] border border-[#363C47] rounded-xl p-4">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#15181E] border border-[#363C47] flex items-center justify-center shrink-0">
                    {fotoOnizleme ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={fotoOnizleme} alt="Önizleme" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-2xl text-gray-600">👤</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">📷 Profil Fotoğrafı <span className="text-[#A61F24]">*</span></label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setFoto(f);
                        setFotoOnizleme(f ? URL.createObjectURL(f) : null);
                      }}
                      className="w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#A61F24]/20 file:text-[#ff6b6f] file:text-xs file:font-semibold"
                    />
                    <p className="text-[10px] text-gray-600 mt-1">Personelin ana profiline işlenir. Eklemek zorunludur.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Ad Soyad</label>
                    <input type="text" required placeholder="Ahmet Yılmaz" value={isim} onChange={e => setIsim(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#A61F24]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">TC Kimlik No</label>
                    <input type="text" required maxLength={11} placeholder="11 Haneli TC" value={tc} onChange={e => setTc(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#A61F24]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Atanacak Saha Derecesi</label>
                    <select value={derece} onChange={e => setDerece(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white font-bold text-amber-400 focus:outline-none">
                      <option value="Bronz">🥉 Bronz (Sıfır Başlangıç)</option>
                      <option value="Gümüş">🥈 Gümüş (Orta Seviye)</option>
                      <option value="Altın">🥇 Altın (Tecrübeli / Kıdemli)</option>
                      <option value="Elmas">💎 Elmas (Saha Şefi Adayı)</option>
                    </select>
                  </div>
                </div>

                {/* CİNSİYET SEÇİMİ */}
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">⚧ Cinsiyet</label>
                  <div className="grid grid-cols-2 gap-3">
                    {['Erkek', 'Kadın'].map(secenek => (
                      <label
                        key={secenek}
                        className={`flex items-center justify-center gap-2 cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all select-none ${
                          cinsiyet === secenek
                            ? 'bg-[#A61F24]/15 border-[#A61F24] text-white'
                            : 'bg-[#262B33] border-[#363C47] text-gray-400 hover:border-[#3E4552]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="cinsiyet"
                          value={secenek}
                          checked={cinsiyet === secenek}
                          onChange={e => setCinsiyet(e.target.value)}
                          className="accent-[#A61F24]"
                        />
                        <span>{secenek === 'Erkek' ? '👨 Erkek' : '👩 Kadın'}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* HANGİ HAVUZA EKLENECEĞİ SEÇİMİ */}
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">📌 Ekleneceği Hedef Veri Havuzu</label>
                  <select value={hedefHavuz} onChange={e => setHedefHavuz(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white font-bold text-[#A61F24] focus:outline-none">
                    <option value="ZORLU PSM HAVUZU">ZORLU PSM HAVUZU</option>
                    <option value="MICE HAVUZU">MICE HAVUZU</option>
                    <option value="IFM HAVUZU">IFM HAVUZU</option>
                    <option value="X HAVUZU">X HAVUZU</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Personel Telefon No</label>
                    <input type="tel" required placeholder="05XX XXX XX XX" value={telefon} onChange={e => setTelefon(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#A61F24]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Kritik Durum Yakını Telefon</label>
                    <input type="tel" required placeholder="Acil Durum Yakını" value={yakinTelefon} onChange={e => setYakinTelefon(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#A61F24]" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">🎂 Doğum Tarihi</label>
                    <input type="date" required value={dogumTarihi} onChange={e => setDogumTarihi(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#A61F24] [color-scheme:dark]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Boy (cm)</label>
                    <input type="number" required placeholder="178" value={boy} onChange={e => setBoy(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Kilo (kg)</label>
                    <input type="number" required placeholder="70" value={kilo} onChange={e => setKilo(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">🎓 Okul</label>
                    <input type="text" placeholder="Marmara Üni." value={okul} onChange={e => setOkul(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#A61F24]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">📚 Bölüm</label>
                    <input type="text" placeholder="İşletme" value={okulBolum} onChange={e => setOkulBolum(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#A61F24]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">🏷️ Sınıf</label>
                    <select value={okulSinif} onChange={e => setOkulSinif(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#A61F24]">
                      <option value="1">1. Sınıf</option>
                      <option value="2">2. Sınıf</option>
                      <option value="3">3. Sınıf</option>
                      <option value="4">4. Sınıf</option>
                      <option value="Hazırlık">Hazırlık</option>
                      <option value="Mezun">Mezun</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">🚗 Ehliyet</label>
                    <select value={ehliyet} onChange={e => setEhliyet(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none">
                      <option value="Yok">Yok</option>
                      <option value="B Sınıfı">B Sınıfı</option>
                      <option value="A Sınıfı">A Sınıfı</option>
                      <option value="B/A Sınıfları">B/A Sınıfları</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">🗣️ İngilizce</label>
                    <select value={ingilizce} onChange={e => setIngilizce(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none">
                      <option value="Yok">Yok</option>
                      <option value="Başlangıç">Başlangıç Seviyesi</option>
                      <option value="Orta Düzey">Orta Düzey</option>
                      <option value="İleri Düzey">İleri Düzey</option>
                    </select>
                  </div>
                </div>

                {/* 🌐 ÇOKLU DİĞER DİLLER + SEVİYE (ETİKET YAPISI) */}
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">🌐 Diğer Diller ve Seviyeleri</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={dilInput}
                      onChange={e => setDilInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          dilEkle(dilInput, dilSeviye);
                        }
                      }}
                      placeholder="Dil yazın (örn: Almanca)"
                      className="flex-1 bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#A61F24]"
                    />
                    <select
                      value={dilSeviye}
                      onChange={e => setDilSeviye(e.target.value)}
                      className="bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#A61F24] sm:w-40"
                    >
                      <option value="Başlangıç">Başlangıç</option>
                      <option value="Orta">Orta</option>
                      <option value="İleri">İleri</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => dilEkle(dilInput, dilSeviye)}
                      className="bg-[#2E333D] hover:bg-[#3A4150] border border-[#3E4552] text-gray-300 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all whitespace-nowrap"
                    >
                      + Ekle
                    </button>
                  </div>

                  {/* Seçilen dil + seviye etiketleri */}
                  {digerDiller.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {digerDiller.map(item => (
                        <span key={item.dil} className="flex items-center gap-1.5 bg-[#A61F24]/10 text-[#A61F24] border border-[#A61F24]/30 text-xs font-semibold px-3 py-1 rounded-full">
                          {item.dil} <span className="text-[#A61F24]/70 font-normal">({item.seviye})</span>
                          <button type="button" onClick={() => dilCikar(item.dil)} className="hover:text-white transition-all">✕</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">📍 Açık Adres</label>
                  <input type="text" required placeholder="İlçe, Mahalle..." value={adres} onChange={e => setAdres(e.target.value)} className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none" />
                </div>

                {/* 🔐 İK TARAFINDAN BELİRLENEN MOBİL GİRİŞ ŞİFRESİ */}
                <div className="bg-[#262B33] border border-dashed border-[#A61F24]/40 p-4 rounded-xl">
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-2 tracking-wider">🔐 Mobil Uygulama Giriş Şifresi</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Personel giriş şifresi"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className="flex-1 bg-[#15181E] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white font-mono tracking-widest focus:outline-none focus:border-[#A61F24]"
                    />
                    <button
                      type="button"
                      onClick={() => setPassword(generatePassword())}
                      className="bg-[#2E333D] hover:bg-[#3A4150] border border-[#3E4552] text-gray-300 text-xs font-semibold px-4 rounded-xl transition-all whitespace-nowrap"
                    >
                      🎲 Rastgele Üret
                    </button>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-2">Bu şifre personele iletilecek; mobil uygulamaya telefon numarası + bu şifre ile giriş yapacaktır.</p>
                </div>

                <div className="bg-[#262B33] border border-[#2E333D] p-4 rounded-xl">
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-3 tracking-wider">👔 Kıyafet Demirbaşları</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <label className="flex items-center space-x-3 cursor-pointer text-sm text-gray-300 select-none">
                      <input type="checkbox" checked={siyahAyakkabi} onChange={e => setSiyahAyakkabi(e.target.checked)} className="w-4 h-4 rounded text-[#A61F24] focus:ring-0" />
                      <span>Siyah Ayakkabı</span>
                    </label>
                    <label className="flex items-center space-x-3 cursor-pointer text-sm text-gray-300 select-none">
                      <input type="checkbox" checked={siyahPantolon} onChange={e => setSiyahPantolon(e.target.checked)} className="w-4 h-4 rounded text-[#A61F24] focus:ring-0" />
                      <span>Siyah Pantolon</span>
                    </label>
                    <label className="flex items-center space-x-3 cursor-pointer text-sm text-gray-300 select-none">
                      <input type="checkbox" checked={takimElbise} onChange={e => setTakimElbise(e.target.checked)} className="w-4 h-4 rounded text-[#A61F24] focus:ring-0" />
                      <span>Takım Elbise</span>
                    </label>
                    <label className="flex items-center space-x-3 cursor-pointer text-sm text-gray-300 select-none">
                      <input type="checkbox" checked={jile} onChange={e => setJile(e.target.checked)} className="w-4 h-4 rounded text-[#A61F24] focus:ring-0" />
                      <span>Jile</span>
                    </label>
                    <label className="flex items-center space-x-3 cursor-pointer text-sm text-gray-300 select-none">
                      <input type="checkbox" checked={beyazGomlek} onChange={e => setBeyazGomlek(e.target.checked)} className="w-4 h-4 rounded text-[#A61F24] focus:ring-0" />
                      <span>Beyaz Gömlek</span>
                    </label>
                    <label className="flex items-center space-x-3 cursor-pointer text-sm text-gray-300 select-none">
                      <input type="checkbox" checked={siyahCeket} onChange={e => setSiyahCeket(e.target.checked)} className="w-4 h-4 rounded text-[#A61F24] focus:ring-0" />
                      <span>Siyah Ceket</span>
                    </label>
                  </div>
                </div>

                {/* 📝 İK MÜLAKAT VE GÖRÜŞME NOTLARI */}
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-2 tracking-wider">📝 İK Mülakat ve Görüşme Notları (Dövme, Piercing, Fiziksel Notlar vb.)</label>
                  <textarea
                    rows={4}
                    value={mulakatNotu}
                    onChange={e => setMulakatNotu(e.target.value)}
                    placeholder="Örn: Sağ kolda küçük dövme mevcut, kapatılabilir. Diksiyon temiz. Piercing yok. Genel saha izlenimi olumlu..."
                    className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-[#A61F24] resize-none leading-relaxed"
                  />
                </div>

                <div className="pt-4 flex justify-end space-x-3 border-t border-[#2A2F38]">
                  <button type="button" onClick={() => setShowModal(false)} disabled={saving} className="bg-[#2E333D] text-gray-400 px-5 py-2.5 rounded-xl text-sm disabled:opacity-50">İptal</button>
                  <button type="submit" disabled={saving} className="bg-[#A61F24] hover:bg-[#85181C] text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-[#A61F24]/10 disabled:opacity-60 disabled:cursor-not-allowed transition-all">
                    {saving ? 'Hesap Yaratılıyor...' : 'Mülakatı Onayla ve Hesabı Yarat'}
                  </button>
                </div>

              </form>
            </div>
          </div>
        )}

        {/* 🔔 TOAST BİLDİRİMİ */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-[60] animate-fadeIn">
            <div className={`flex items-start gap-3 max-w-sm px-5 py-4 rounded-xl border shadow-2xl backdrop-blur-sm ${
              toast.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}>
              <span className="text-lg leading-none">{toast.type === 'success' ? '✅' : '⚠️'}</span>
              <p className="text-sm font-medium leading-snug">{toast.message}</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}