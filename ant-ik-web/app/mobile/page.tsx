'use client';

import { useState, useEffect, useRef, Fragment } from 'react';

// Personelin anlık saha aşaması (SPV canlı takip sekmeleri için)
function spvAsama(p: any): 'geciken' | 'alanda' | 'yolda' | 'gunaydin' | 'bekliyor' {
  if (p?.saha_durumu === 'Habersiz Gelmedi' || p?.gec_kaldi === true) return 'geciken';
  if (p?.alandayim_time) return 'alanda';
  if (p?.yoldayim_time) return 'yolda';
  if (p?.gunaydin_time) return 'gunaydin';
  return 'bekliyor';
}

export default function MobileApplication() {
  const [activeTab, setActiveTab] = useState<'home' | 'today' | 'spv' | 'finance' | 'profile'>('home');
  const [apiData, setApiData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [updatingDurum, setUpdatingDurum] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  // Giriş yapan profilin id'si oturum cookie'sinden (mobile-home) çözülür ve apiData'dan okunur.
  const oturumProfileId = (): string => String(apiData?.profil?.id ?? '');

  // Dinamik buton pencerelerinin canlı güncellenmesi için 30 sn'de bir yeniden render
  const [, setNowTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNowTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const kodKopyala = async (kod: string) => {
    try {
      await navigator.clipboard.writeText(kod);
      showToast('📋 Referans kodu kopyalandı!');
    } catch {
      showToast('Kopyalanamadı, kodu manuel seçin.');
    }
  };

  const handleLogout = async () => {
    if (!confirm('Oturumu kapatmak istediğinize emin misiniz?')) return;
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch { /* yine de yönlendir */ }
    window.location.href = '/';
  };

  const mobilVerileriGetir = async () => {
    try {
      const res = await fetch('/api/mobile-home', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setApiData(data);
      }
    } catch (e) {
      console.error('Veri yükleme hatası:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    mobilVerileriGetir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // ===================== SPV (SÜPERVİZÖR) SAHA TAKİP =====================
  const [spvEtkinlikler, setSpvEtkinlikler] = useState<any[]>([]);
  const [spvLoading, setSpvLoading] = useState(false);
  const [spvSelected, setSpvSelected] = useState<any | null>(null);
  const [spvEkip, setSpvEkip] = useState<any[]>([]);
  const [spvEkipLoading, setSpvEkipLoading] = useState(false);
  const [spvAcik, setSpvAcik] = useState<number | null>(null); // accordion: açık basvuru_id
  const [spvSekme, setSpvSekme] = useState<'ekip' | 'kontrol'>('ekip'); // SPV iki ekran: Ekip / Kontrol
  const [secilenVardiya, setSecilenVardiya] = useState<number | null>(null); // Başvuru için seçilen rol/vardiya
  const [spvPuan, setSpvPuan] = useState<Record<number, Record<string, string>>>({});
  const [spvNot, setSpvNot] = useState<Record<number, string>>({});
  const [spvKaydedenId, setSpvKaydedenId] = useState<number | null>(null);

  // ===================== SAHA MASRAF YÖNETİMİ =====================
  const [masrafModal, setMasrafModal] = useState<{ basvuru_id: number | null; ilan_id: number | null } | null>(null);
  const [masrafTutar, setMasrafTutar] = useState('');
  const [masrafAciklama, setMasrafAciklama] = useState('');
  const [masrafFis, setMasrafFis] = useState<File | null>(null);
  const [masrafKaydediliyor, setMasrafKaydediliyor] = useState(false);
  const [spvMasraflar, setSpvMasraflar] = useState<Record<number, any[]>>({});
  const [masrafIslemId, setMasrafIslemId] = useState<number | null>(null);

  const masrafKaydet = async () => {
    const tutar = Number(masrafTutar);
    if (!tutar || tutar <= 0 || !masrafAciklama.trim()) {
      showToast('⚠️ Tutar ve açıklama zorunludur.');
      return;
    }
    setMasrafKaydediliyor(true);
    try {
      const fd = new FormData();
      fd.append('profile_id', oturumProfileId());
      if (masrafModal?.basvuru_id) fd.append('basvuru_id', String(masrafModal.basvuru_id));
      if (masrafModal?.ilan_id) fd.append('ilan_id', String(masrafModal.ilan_id));
      fd.append('tutar', String(tutar));
      fd.append('aciklama', masrafAciklama.trim());
      if (masrafFis) fd.append('fis', masrafFis);
      const res = await fetch('/api/masraf', { method: 'POST', body: fd });
      const data = await res.json();
      if (res.ok) {
        showToast(data.durum === 'onaylandi' ? '✅ Masraf onaylı işlendi.' : '✅ Masraf süpervizör onayına gönderildi.');
        setMasrafModal(null);
        setMasrafTutar(''); setMasrafAciklama(''); setMasrafFis(null);
      } else {
        showToast('⚠️ ' + (data.error || 'Masraf kaydedilemedi.'));
      }
    } catch {
      showToast('⚠️ Bağlantı hatası.');
    } finally {
      setMasrafKaydediliyor(false);
    }
  };

  const spvMasrafGetir = async (basvuruId: number) => {
    try {
      const res = await fetch(`/api/masraf?basvuruId=${basvuruId}`, { cache: 'no-store' });
      const data = await res.json();
      setSpvMasraflar((p) => ({ ...p, [basvuruId]: Array.isArray(data?.masraflar) ? data.masraflar : [] }));
    } catch { /* sessiz geç */ }
  };

  const masrafOnayla = async (masrafId: number, aksiyon: 'onayla' | 'reddet', basvuruId: number) => {
    setMasrafIslemId(masrafId);
    try {
      const res = await fetch('/api/masraf', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masraf_id: masrafId, aksiyon, onaylayan_id: oturumProfileId() }),
      });
      if (res.ok) {
        showToast(aksiyon === 'onayla' ? '✅ Masraf onaylandı.' : 'Masraf reddedildi.');
        spvMasrafGetir(basvuruId);
      } else showToast('⚠️ İşlem başarısız.');
    } catch {
      showToast('⚠️ Bağlantı hatası.');
    } finally {
      setMasrafIslemId(null);
    }
  };

  const spvEtkinlikleriGetir = async () => {
    setSpvLoading(true);
    try {
      // Dinamik (projeye özel) süpervizör oturumunda tek ilana kapsamlanır.
      const url = apiData?.dinamikSpv && apiData?.spvIlanId
        ? `/api/spv?spvIlanId=${apiData.spvIlanId}`
        : `/api/spv?profile_id=${oturumProfileId()}`;
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      setSpvEtkinlikler(Array.isArray(data?.etkinlikler) ? data.etkinlikler : []);
    } catch (e) {
      console.error('SPV etkinlikleri çekilemedi:', e);
    } finally {
      setSpvLoading(false);
    }
  };

  const spvEtkinlikAc = async (etkinlik: any) => {
    setSpvSelected(etkinlik);
    setSpvEkip([]);
    setSpvAcik(null);
    setSpvEkipLoading(true);
    try {
      const res = await fetch(`/api/operasyon?ilanId=${etkinlik.id}`, { cache: 'no-store' });
      const data = await res.json();
      const liste = Array.isArray(data?.personeller) ? data.personeller : [];
      setSpvEkip(liste);
      // Mevcut puan/not değerlerini forma yükle
      const puanInit: Record<number, Record<string, string>> = {};
      const notInit: Record<number, string> = {};
      for (const p of liste) {
        puanInit[p.basvuru_id] = {
          p_kiyafet: p.p_kiyafet || '',
          p_iletisim: p.p_iletisim || '',
          p_disiplin: p.p_disiplin || '',
          p_takim: p.p_takim || '',
        };
        notInit[p.basvuru_id] = p.operasyon_notu || '';
      }
      setSpvPuan(puanInit);
      setSpvNot(notInit);

      // Etkinlik geneli masrafları tek seferde çek → Ekip ekranındaki kırmızı alarm için
      try {
        const mres = await fetch(`/api/masraf?ilanId=${etkinlik.id}&limit=200`, { cache: 'no-store' });
        const mdata = await mres.json();
        const grup: Record<number, any[]> = {};
        for (const m of (Array.isArray(mdata?.masraflar) ? mdata.masraflar : [])) {
          const bid = Number(m.basvuru_id);
          if (!bid) continue;
          (grup[bid] = grup[bid] || []).push(m);
        }
        setSpvMasraflar(grup);
      } catch { /* masraf alarmı sessiz geç */ }
    } catch (e) {
      console.error('SPV ekip çekilemedi:', e);
      showToast('⚠️ Ekip listesi yüklenemedi.');
    } finally {
      setSpvEkipLoading(false);
    }
  };

  // Bir personelin onay bekleyen masraf talebi var mı? (Ekip ekranı kırmızı alarmı)
  const spvBekleyenMasrafVar = (basvuruId: number) =>
    (spvMasraflar[basvuruId] || []).some((m: any) => m.durum === 'onay_bekliyor');

  const spvPuanSec = (basvuruId: number, kriter: string, deger: string) => {
    setSpvPuan((p) => ({ ...p, [basvuruId]: { ...(p[basvuruId] || {}), [kriter]: deger } }));
  };

  const spvKaydet = async (basvuruId: number) => {
    setSpvKaydedenId(basvuruId);
    try {
      const puan = spvPuan[basvuruId] || {};
      const res = await fetch('/api/puanlama', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          basvuru_id: basvuruId,
          p_kiyafet: puan.p_kiyafet || '',
          p_iletisim: puan.p_iletisim || '',
          p_disiplin: puan.p_disiplin || '',
          p_takim: puan.p_takim || '',
          operasyon_notu: spvNot[basvuruId] || '',
        }),
      });
      if (res.ok) {
        showToast('✅ Puanlama ve not kaydedildi.');
        spvEtkinlikAc(spvSelected); // listeyi tazele
      } else {
        showToast('⚠️ Kaydedilemedi, tekrar deneyin.');
      }
    } catch (e) {
      console.error(e);
      showToast('⚠️ Bağlantı hatası.');
    } finally {
      setSpvKaydedenId(null);
    }
  };

  useEffect(() => {
    // Süpervizör girişinde, sekme 'spv' olmasa bile etkinlikleri otomatik yükle
    const rol = String(apiData?.profil?.role || '').toLowerCase();
    const spvMu = ['supervizor', 'süpervizör', 'supervisor', 'spv'].includes(rol);
    if (activeTab === 'spv' || spvMu) spvEtkinlikleriGetir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, apiData]);

  // Süpervizöre ait etkinlikler yüklenince ilk etkinliği otomatik seç (iki ekranlı sade yapı)
  useEffect(() => {
    if (spvEtkinlikler.length > 0 && !spvSelected) spvEtkinlikAc(spvEtkinlikler[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spvEtkinlikler]);

  const handleIlanBasvuru = async (ilanId: number) => {
    // Güven endeksi 60'ın altındaysa başvuruyu daha istek atmadan engelle (puan personele gösterilmez)
    const guven = Number(apiData?.profil?.guven_endeksi ?? 100);
    if (guven < 60) {
      showToast('⛔ Başvurularınız şu an geçici olarak kapalıdır. Detay için İK ile görüşün.');
      return;
    }

    // ROL & VARDIYA: İlanın vardiyaları varsa personel bir tanesini seçmek zorundadır.
    const vardiyaList: any[] = Array.isArray(apiData?.aktifIlan?.vardiyalar) ? apiData.aktifIlan.vardiyalar : [];
    let yedek = false;
    if (vardiyaList.length > 0) {
      if (!secilenVardiya) {
        showToast('ℹ️ Lütfen başvurmak istediğiniz vardiyayı/rolü seçin.');
        return;
      }
      const sv = vardiyaList.find((v) => v.id === secilenVardiya);
      if (sv?.doldu) {
        const onay = window.confirm('⚠️ Bu vardiyanın asil kontenjanı dolmuştur. Yedek listesine eklenmeyi onaylıyor musunuz?');
        if (!onay) return;
        yedek = true;
      }
    } else if (apiData?.kontenjan_doldu) {
      // Vardiyasız (klasik) ilan: asil kadro dolduysa yedek onayı al
      const onay = window.confirm('⚠️ Asil kadro dolmuştur, Yedek Listesine eklenmeyi onaylıyor musunuz?');
      if (!onay) return;
      yedek = true;
    }
    try {
      const res = await fetch('/api/basvurular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile_id: oturumProfileId(), ilan_id: ilanId, vardiya_id: secilenVardiya, status: yedek ? 'backup' : 'pending' })
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        showToast(yedek ? '🔄 Yedek listesine eklendiniz.' : '✅ Başvuru yapıldı!');
        setSecilenVardiya(null);
        mobilVerileriGetir();
      } else {
        showToast(data?.error || 'Başvuru yapılamadı.');
      }
    } catch (err) { console.error(err); showToast('Bağlantı hatası.'); }
  };

  const handleBasvuruIptal = async (basvuruId: number) => {
    if (!confirm('Başvuruyu geri çekmek istediğinize emin misiniz?')) return;
    try {
      const res = await fetch(`/api/mobile-home?basvuruId=${basvuruId}`, { method: 'DELETE' });
      if (res.ok) { alert('Başvuru iptal edildi.'); mobilVerileriGetir(); }
    } catch (err) { console.error(err); }
  };

  // 🚨 ACİL İPTAL: görevden anlık çekilme bildirimi (web alarmını tetikler)
  const [acilGonderiliyor, setAcilGonderiliyor] = useState(false);
  const handleAcilIptal = async (basvuruId: number) => {
    if (!basvuruId) return;
    if (!confirm('🚨 ACİL İPTAL BİLDİRİMİ\n\nBu görevden çekildiğinizi yöneticiye ANINDA bildireceksiniz. Bu işlem güven endeksinizi olumsuz etkileyebilir.\n\nDevam etmek istediğinize emin misiniz?')) return;
    setAcilGonderiliyor(true);
    try {
      const res = await fetch('/api/acil-iptal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id: basvuruId }),
      });
      if (res.ok) {
        showToast('🚨 Acil iptal bildirildi. Yönetici bilgilendirildi.');
        mobilVerileriGetir();
      } else {
        showToast('⚠️ İptal bildirilemedi, tekrar deneyin.');
      }
    } catch (err) {
      console.error(err);
      showToast('⚠️ Bağlantı hatası.');
    } finally {
      setAcilGonderiliyor(false);
    }
  };

  // --- 5 SANİYELİK GERİ AL (UNDO) MEKANİZMASI ---
  const [pendingDurum, setPendingDurum] = useState<{ durum: string; prev: string; basvuruId: number; gecDakika: number } | null>(null);
  const [undoKalan, setUndoKalan] = useState(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Butona basınca: yerel olarak hemen uygula, 5 sn boyunca geri alınabilir, sonra backend'e yaz.
  // gecDakika > 0 ise personel süreyi kaçırmış demektir (Geç Bildir) → İK'ya uyarı düşer.
  const sahaDurumuSec = (durum: string, gecDakika = 0) => {
    if (!apiData?.basvuruKaydi?.id) {
      showToast('Aktif başvuru kaydı bulunamadı.');
      return;
    }
    if (pendingDurum) return; // bekleyen bir aksiyon varken yeni basışı engelle

    const prev = apiData.basvuruKaydi.saha_durumu || 'Yok';
    const basvuruId = apiData.basvuruKaydi.id;

    // Optimistik: status'a (approved) dokunmadan sadece saha_durumu
    setApiData((p: any) => (p ? { ...p, basvuruKaydi: { ...p.basvuruKaydi, saha_durumu: durum } } : p));
    setPendingDurum({ durum, prev, basvuruId, gecDakika });
    setUndoKalan(5);

    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = setInterval(() => {
      setUndoKalan((k) => {
        if (k <= 1) {
          if (tickRef.current) clearInterval(tickRef.current);
          tickRef.current = null;
          commitDurum(durum, basvuruId, gecDakika);
          return 0;
        }
        return k - 1;
      });
    }, 1000);
  };

  // 5 sn dolunca veya manuel onayla: backend'e kalıcı yaz
  const commitDurum = async (durum: string, basvuruId: number, gecDakika = 0) => {
    setPendingDurum(null);
    setUpdatingDurum(true);
    try {
      const res = await fetch('/api/mobile-home', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id: basvuruId, yeni_saha_durumu: durum, gec_dakika: gecDakika })
      });
      if (res.ok) showToast(gecDakika > 0 ? `🟡 Geç bildirim kaydedildi (${gecDakika} dk): ${durum}` : `✅ Durum kaydedildi: ${durum}`);
      else showToast('⚠️ Güncellenemedi, tekrar deneyin.');
    } catch (err) {
      console.error(err);
      showToast('⚠️ Bağlantı hatası.');
    } finally {
      mobilVerileriGetir();
      setUpdatingDurum(false);
    }
  };

  // Geri Al: zamanlayıcıyı iptal et, yerel durumu eski haline döndür, backend'e hiç yazma
  const geriAl = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    const p = pendingDurum;
    setPendingDurum(null);
    setUndoKalan(0);
    if (p) setApiData((d: any) => (d ? { ...d, basvuruKaydi: { ...d.basvuruKaydi, saha_durumu: p.prev } } : d));
    showToast('↩️ İşlem geri alındı.');
  };

  // GİZLİ YEDEK TEKLİFİ: Personel mobilden "Kabul Et" / "Reddet" der
  const [yedekYanitliyor, setYedekYanitliyor] = useState(false);
  const yedekYanitla = async (basvuruId: number, yanit: 'kabul' | 'red') => {
    setYedekYanitliyor(true);
    try {
      const res = await fetch('/api/mobile-home', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id: basvuruId, yedek_yaniti: yanit }),
      });
      if (res.ok) showToast(yanit === 'kabul' ? '🚀 Kadroya dahil oldunuz!' : 'Talep reddedildi.');
      else showToast('⚠️ İşlem tamamlanamadı, tekrar deneyin.');
    } catch {
      showToast('⚠️ Bağlantı hatası.');
    } finally {
      mobilVerileriGetir();
      setYedekYanitliyor(false);
    }
  };

  // SÜPERVİZÖR MANUEL ALANA AL (GPS BY-PASS): GPS/internet sorunu nedeniyle "Alandayım"a
  // basamayan personeli süpervizör doğrudan Alanda durumuna çeker.
  const [manuelAlinan, setManuelAlinan] = useState<number | null>(null);
  const spvManuelAlanaAl = async (basvuruId: number) => {
    setManuelAlinan(basvuruId);
    try {
      const res = await fetch('/api/mobile-home', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ basvuru_id: basvuruId, yeni_saha_durumu: 'Alandayım' }),
      });
      if (res.ok) {
        showToast('📍 Personel manuel olarak Alanda işaretlendi.');
        if (spvSelected) spvEtkinlikAc(spvSelected);
      } else showToast('⚠️ İşlem başarısız, tekrar deneyin.');
    } catch {
      showToast('⚠️ Bağlantı hatası.');
    } finally {
      setManuelAlinan(null);
    }
  };

  // Bileşen kaldırılırsa zamanlayıcıyı temizle
  useEffect(() => () => { if (tickRef.current) clearInterval(tickRef.current); }, []);

  if (loading || !apiData) {
    return <div className="min-h-screen bg-[#15181E] flex items-center justify-center text-xs text-gray-500 font-sans">Ant İK Yükleniyor...</div>;
  }

  // DİNAMİK SÜPERVİZÖR — etkinlik tamamlandı: erişim otomatik kapandı.
  if (apiData.spvKapali) {
    return (
      <div className="min-h-screen bg-[#15181E] flex items-center justify-center px-6 text-center font-sans">
        <div className="max-w-sm w-full bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-8">
          <div className="text-5xl mb-3">🏁</div>
          <h1 className="text-lg font-bold text-white">Etkinlik Tamamlandı</h1>
          <p className="text-sm text-gray-400 mt-3 leading-relaxed">
            Bu projeye özel süpervizör erişiminiz operasyon tamamlandığı için kapatılmıştır. Yeni bir görev için operasyon yöneticinizle iletişime geçin.
          </p>
          <button onClick={handleLogout} className="mt-6 w-full bg-[#A61F24] hover:bg-[#8c1a1f] text-white text-sm font-bold py-3 rounded-xl transition-all">
            Çıkış Yap
          </button>
        </div>
      </div>
    );
  }

  const { profil, finans, aktifIlan, basvuruKaydi } = apiData;
  const isSpv = ['supervizor', 'süpervizör', 'supervisor', 'spv'].includes(String(profil?.role || '').toLowerCase());
  const hasBasvuru = basvuruKaydi !== null && basvuruKaydi !== undefined;
  const isOnayli = hasBasvuru && basvuruKaydi.status === 'approved';
  const isYedek = hasBasvuru && basvuruKaydi.status === 'backup';
  const kontenjanDoldu = apiData.kontenjan_doldu === true;
  const yedekDoldu = apiData.yedek_doldu === true;
  // Aday onay süreci: İK onaylayana kadar ilanlar gizli
  const onayBekliyor = apiData.onayBekliyor === true;
  const adayNotu = apiData.aday_notu as string | null;
  const gorusmeyeCagrildi = String(apiData.kayit_durumu || '') === 'gorusmeye_cagrildi';

  // --- GÜVEN ENDEKSİ ---
  const guvenEndeksi = Number(profil?.guven_endeksi ?? 100);
  const dusukGuven = guvenEndeksi < 60;

  // --- SEKTÖREL CV ---
  const cvTurler: Record<string, number> = profil?.cv?.turler ?? {};
  const cvSaat = Number(profil?.cv?.toplamSaat || 0);
  const cvToplamIs = Number(profil?.cv?.toplamIs || 0);

  // Minimal skor widget'ları: etkinlik türleri + toplam saat (yan yana sade kutucuklar)
  const cvWidgetler: { ad: string; deger: string }[] = Object.entries(cvTurler)
    .filter(([, adet]) => Number(adet) > 0)
    .map(([ad, adet]) => ({ ad, deger: String(adet) }));
  if (cvWidgetler.length === 0) {
    cvWidgetler.push({ ad: 'Konser', deger: '0' }, { ad: 'Festival', deger: '0' });
  }
  cvWidgetler.push({ ad: 'Toplam Saat', deger: String(cvSaat) });

  // --- AYIN ELEMANI ÖDÜLÜ (bonus bakiyeye eklendiyse) ---
  const ayinElemaniOdulu = Number(finans?.bonus || 0) > 0;

  // --- REFERANS KODU ---
  const referansKodu = String(profil?.referans_kodu || '—');

  // --- TAKVİM: bugünden itibaren ileriye dönük 14 gün ---
  const toYmd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const haftaGunleri = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const aylar = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const bugunStr = toYmd(new Date());
  const gunler = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return d;
  });
  const onayliIsler: any[] = Array.isArray(apiData.onayliIsler) ? apiData.onayliIsler : [];
  const gunIsiBul = (ymd: string) => onayliIsler.find((x) => x?.tarih === ymd);
  const seciliIs = gunIsiBul(selectedDate);

  return (
    <div className="min-h-screen bg-[#15181E] text-white font-sans flex items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#15181E] min-h-screen sm:min-h-[800px] sm:rounded-[40px] shadow-2xl overflow-hidden flex flex-col relative pb-20 border-none sm:border-[8px] sm:border-[#2A2F38]">

        {/* TOAST */}
        {toast && (
          <div className="absolute top-3 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
            <div className="bg-[#262B33] border border-[#363C47] text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-xl animate-pulse">
              {toast}
            </div>
          </div>
        )}

        {/* GİZLİ YEDEK TEKLİFİ — İNTERAKTİF ACİL KADRO TALEBİ (personel) */}
        {!isSpv && apiData?.yedekTeklif && (
          <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm px-5">
            <div className="w-full max-w-sm bg-[#1C2027] border border-[#A61F24]/50 rounded-3xl p-6 shadow-2xl ring-1 ring-[#A61F24]/30">
              <div className="text-center">
                <div className="text-3xl mb-2">🚨</div>
                <h3 className="text-base font-bold text-white">Acil Kadro Talebi</h3>
                <p className="text-xs text-gray-400 mt-1 leading-relaxed">
                  <span className="text-[#E0686C] font-bold">{apiData.yedekTeklif.etkinlikAdi}</span> etkinliği için acil kadro talebi var. Katılmak istiyor musunuz?
                </p>
              </div>
              <div className="bg-[#15181E] border border-[#2A2F38] rounded-xl p-3 mt-4 space-y-1 text-[11px] text-gray-400">
                <p>📍 <span className="text-gray-200">{apiData.yedekTeklif.etkinlikMekani || '—'}</span></p>
                <p>📅 <span className="text-gray-200">{apiData.yedekTeklif.operasyonTarihi || '—'}</span> • 🕒 <span className="text-gray-200">{apiData.yedekTeklif.calismaSaatAraligi || '—'}</span></p>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-5">
                <button
                  onClick={() => yedekYanitla(apiData.yedekTeklif.basvuruId, 'red')}
                  disabled={yedekYanitliyor}
                  className="bg-[#2E333D] border border-[#363C47] text-gray-300 text-sm font-bold py-3 rounded-xl transition-all disabled:opacity-40"
                >
                  Reddet
                </button>
                <button
                  onClick={() => yedekYanitla(apiData.yedekTeklif.basvuruId, 'kabul')}
                  disabled={yedekYanitliyor}
                  className="bg-[#A61F24] hover:bg-[#8E1A1F] text-white text-sm font-bold py-3 rounded-xl transition-all disabled:opacity-40 shadow-[0_0_14px_rgba(166,31,36,0.35)]"
                >
                  {yedekYanitliyor ? '...' : 'Kabul Et'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* BAR */}
        <div className="p-4 pt-6 flex justify-between items-center border-b border-[#262B33] bg-[#15181E]/60 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-[#A61F24] flex items-center justify-center font-bold text-xs">{profil.first_name?.[0] || 'A'}</div>
            <div>
              <p className="text-xs font-bold">{profil.adSoyad}</p>
              <p className="text-[10px] text-cyan-400 font-semibold uppercase">{profil.badge_type} RÜTBE</p>
            </div>
          </div>
          <span className="text-[10px] bg-[#262B33] px-2 py-1 rounded-md text-gray-400 font-mono">Ant İK v2.0</span>
        </div>

        {/* PANELS */}
        <div className="flex-1 p-4 overflow-y-auto">
          
          {/* HOME */}
          {!isSpv && activeTab === 'home' && onayBekliyor && (
            <div className="space-y-4">
              <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-6 text-center mt-8">
                <div className="text-4xl mb-2">⏳</div>
                <h3 className="text-base font-extrabold text-amber-300">
                  {gorusmeyeCagrildi ? 'Ofis Görüşmesine Davet Edildiniz!' : 'Başvurunuz İnceleniyor'}
                </h3>
                <p className="text-xs text-amber-200/80 mt-2 leading-relaxed">
                  {gorusmeyeCagrildi
                    ? 'İK ekibimiz sizinle ofis görüşmesi yapmak istiyor. Lütfen sizinle iletişime geçilmesini bekleyin.'
                    : 'İK ekibimiz başvurunuzu değerlendiriyor. Üyeliğiniz onaylanana kadar saha ilanları görüntülenmez. Bu süreçte profil bilgilerinizi güncel tutun.'}
                </p>
                {adayNotu && (
                  <div className="mt-4 bg-[#1C2027] border border-amber-500/30 rounded-xl p-3 text-left">
                    <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1">İK Notu</p>
                    <p className="text-xs text-gray-300 leading-relaxed">{adayNotu}</p>
                  </div>
                )}
              </div>
              <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-4 text-center">
                <p className="text-[11px] text-gray-500">Durumunuz: <span className="font-bold text-amber-400">Onay Bekliyor</span></p>
              </div>
            </div>
          )}

          {/* HOME */}
          {!isSpv && activeTab === 'home' && !onayBekliyor && (
            <div className="space-y-4">
              {/* DİNAMİK 14 GÜNLÜK TAKVİM */}
              <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-4">
                <p className="text-xs font-bold text-gray-400 mb-3 uppercase tracking-wider">📅 Yaklaşan 14 Gün</p>
                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {gunler.map((d) => {
                    const ymd = toYmd(d);
                    const gunIs = gunIsiBul(ymd);
                    const secili = ymd === selectedDate;
                    const bugun = ymd === bugunStr;
                    return (
                      <button
                        key={ymd}
                        onClick={() => setSelectedDate(ymd)}
                        className={`flex-shrink-0 w-12 py-2 rounded-xl border text-center transition-all ${
                          gunIs
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.15)]'
                            : 'bg-[#262B33] border-[#2E333D] text-gray-400 hover:bg-[#2A2F38]'
                        } ${secili ? 'ring-2 ring-[#A61F24]' : ''}`}
                      >
                        <span className="block text-[9px] uppercase opacity-70">{haftaGunleri[d.getDay()]}</span>
                        <span className="block text-sm font-bold font-mono">{d.getDate()}</span>
                        <span className="block text-[8px] text-gray-500">{aylar[d.getMonth()]}</span>
                        {gunIs ? (
                          <span className="block text-[8px] text-emerald-400 mt-0.5">●</span>
                        ) : (
                          <span className="block text-[8px] mt-0.5 opacity-0">●</span>
                        )}
                        {bugun && <span className="block text-[7px] text-[#A61F24] font-bold">bugün</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SEÇİLEN GÜN DETAYI: onaylı görev varsa Saat/Mekan + WhatsApp */}
              {seciliIs ? (
                <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-md uppercase">✅ Onaylı Görev</span>
                    <span className="text-[10px] text-gray-500 font-mono">{seciliIs.tarih}</span>
                  </div>
                  <h4 className="text-base font-bold">{seciliIs.etkinlikAdi}</h4>
                  <div className="text-xs text-gray-300 space-y-1.5">
                    <p>🕒 Saat: <span className="font-semibold text-white">{seciliIs.calismaSaatAraligi || '—'}</span></p>
                    <p>📍 Mekan: <span className="font-semibold text-white">{seciliIs.etkinlikMekani || '—'}</span></p>
                    <p>💸 Ücret: <span className="font-semibold text-white">{seciliIs.saatlikUcret} ₺/saat</span></p>
                  </div>
                  {seciliIs.whatsappLink ? (
                    <a href={seciliIs.whatsappLink} target="_blank" rel="noreferrer" className="block w-full bg-[#25D366] text-black font-bold text-xs text-center py-3 rounded-xl uppercase tracking-wider transition-all hover:opacity-90">
                      💬 WhatsApp Grubuna Katıl
                    </a>
                  ) : (
                    <p className="text-[10px] text-gray-600 text-center">Grup linki henüz tanımlanmadı.</p>
                  )}
                </div>
              ) : (
                <div className="bg-[#1C2027] border border-[#2A2F38] rounded-xl p-4 text-center text-xs text-gray-600">
                  📭 <span className="font-mono">{selectedDate}</span> için planlanmış onaylı görev yok.
                </div>
              )}

              {/* SAHA AÇIK İLANLARI */}
              {(() => {
                const vardiyalar: any[] = Array.isArray(aktifIlan?.vardiyalar) ? aktifIlan.vardiyalar : [];
                const vardiyaliMi = vardiyalar.length > 0;
                return (
                  <div>
                    <p className="text-xs font-bold text-gray-400 mb-3 uppercase tracking-wider">📢 Saha Açık İlanları</p>
                    <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-4 space-y-3">
                      <div className="flex justify-between items-start gap-3">
                        <div>
                          <p className="text-sm font-bold text-white">{aktifIlan.etkinlikAdi}</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">📍 {aktifIlan.etkinlikMekani} • 🕒 {aktifIlan.calismaSaatAraligi}</p>
                          {!hasBasvuru && yedekDoldu && !dusukGuven && !vardiyaliMi && (
                            <p className="text-[10px] text-red-400 font-semibold mt-1">⛔ Asil ve yedek kadro tamamen doldu</p>
                          )}
                          {!hasBasvuru && kontenjanDoldu && !yedekDoldu && !dusukGuven && !vardiyaliMi && (
                            <p className="text-[10px] text-amber-400 font-semibold mt-1">⚠️ Asil kadro doldu · Yedek alınıyor</p>
                          )}
                          {!hasBasvuru && dusukGuven && (
                            <p className="text-[10px] text-amber-400 font-semibold mt-1">ℹ️ Başvurularınız geçici olarak kapalı · İK ile görüşün</p>
                          )}
                        </div>
                        {hasBasvuru && (isOnayli ? (
                          <span className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold px-3 py-2 rounded-xl whitespace-nowrap">🚀 Ekibe Alındınız!</span>
                        ) : (
                          <button onClick={() => handleBasvuruIptal(basvuruKaydi.id)} className="bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold px-3 py-2 rounded-xl whitespace-nowrap">Başvuruldu (İptal)</button>
                        ))}
                      </div>

                      {/* VARDIYA SEÇİMİ — yalnız henüz başvurmamış personele */}
                      {!hasBasvuru && vardiyaliMi && (
                        <div className="space-y-2 pt-1">
                          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">🧩 Rol / Vardiya Seç (tek seçim)</p>
                          {vardiyalar.map((v) => {
                            const secili = secilenVardiya === v.id;
                            const dolu = v.doldu;
                            return (
                              <button
                                key={v.id}
                                onClick={() => !dusukGuven && setSecilenVardiya(secili ? null : v.id)}
                                disabled={dusukGuven}
                                className={`w-full text-left rounded-xl border px-3 py-2.5 transition-all disabled:opacity-50 ${
                                  secili
                                    ? 'bg-[#A61F24]/15 border-[#A61F24]/60 ring-1 ring-[#A61F24]/40'
                                    : dolu
                                    ? 'bg-[#15181E] border-amber-500/30'
                                    : 'bg-[#262B33] border-[#2E333D] hover:border-[#3A4150]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-white truncate">{secili ? '🔘 ' : '⚪ '}{v.rolAdi}</p>
                                    <p className="text-[11px] text-gray-400 mt-0.5">🕒 {v.saat} • 💸 {v.yevmiye} ₺ yevmiye</p>
                                  </div>
                                  <span className={`text-[10px] font-bold px-2 py-1 rounded-md whitespace-nowrap ${dolu ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                                    {dolu ? 'Asil doldu' : `${v.kalan} kişilik yer`}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* VARDIYASIZ (klasik) ilan: tek ücret satırı */}
                      {!hasBasvuru && !vardiyaliMi && (
                        <p className="text-[11px] text-gray-400">💸 {aktifIlan.saatlikUcret} ₺/saat</p>
                      )}

                      {/* BAŞVUR BUTONU */}
                      {!hasBasvuru && (
                        <button
                          onClick={() => handleIlanBasvuru(aktifIlan.id)}
                          disabled={dusukGuven || (!vardiyaliMi && yedekDoldu) || (vardiyaliMi && !secilenVardiya)}
                          className={`w-full text-xs font-bold px-4 py-3 rounded-xl transition-all disabled:cursor-not-allowed ${
                            dusukGuven || (!vardiyaliMi && yedekDoldu)
                              ? 'bg-[#2E333D] border border-red-500/30 text-red-400/70'
                              : (vardiyaliMi && !secilenVardiya)
                              ? 'bg-[#2E333D] border border-[#3A4150] text-gray-500'
                              : kontenjanDoldu && !vardiyaliMi
                              ? 'bg-amber-500/15 border border-amber-500/40 text-amber-300'
                              : 'bg-[#A61F24] text-white'
                          }`}
                        >
                          {dusukGuven ? '🔒 Başvuru Kapalı' : (!vardiyaliMi && yedekDoldu) ? '⛔ Kadro Doldu' : (vardiyaliMi && !secilenVardiya) ? 'Önce bir vardiya seçin' : (!vardiyaliMi && kontenjanDoldu) ? 'Yedek Başvur' : 'Seçili Vardiyaya Başvur'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TODAY */}
          {!isSpv && activeTab === 'today' && (
            <div className="space-y-4">
              {!isOnayli ? (
                <div className="text-center mt-32 text-gray-600 text-xs bg-[#1C2027] border border-[#2A2F38] rounded-xl p-6">
                  📭 Bugün için onaylanmış bir saha göreviniz bulunmuyor. Ana sayfadan ilanlara başvurabilirsiniz.
                </div>
              ) : (
                <>
                  {aktifIlan.whatsappLink ? (
                    <a href={aktifIlan.whatsappLink} target="_blank" rel="noreferrer" className="block w-full bg-[#25D366] text-black font-bold text-xs text-center py-3 rounded-xl uppercase tracking-wider transition-all hover:opacity-90">
                      💬 Saha WhatsApp Grubuna Giriş Yap
                    </a>
                  ) : (
                    <div className="w-full bg-[#1C2027] border border-[#2A2F38] text-gray-500 text-[11px] text-center py-3 rounded-xl">Saha WhatsApp grup linki henüz girilmedi.</div>
                  )}

                  <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-4 mt-2">
                    <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-md uppercase">Aktif Görev</span>
                    <h4 className="text-base font-bold mt-1">{aktifIlan.etkinlikAdi}</h4>
                    {aktifIlan.vardiya?.rolAdi && (
                      <p className="text-[11px] text-[#ff8a8e] font-semibold mt-1">🧩 Vardiyanız: {aktifIlan.vardiya.rolAdi} {aktifIlan.vardiya.yevmiye ? `• ${aktifIlan.vardiya.yevmiye} ₺ yevmiye` : ''}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-0.5">📍 Mekan: {aktifIlan.etkinlikMekani} • Saat: {aktifIlan.calismaSaatAraligi}</p>
                  </div>

                  {/* DİNAMİK + SIRALI BUTON SİSTEMİ: Günaydın -> Yoldayım -> Alandayım -> Çıkış */}
                  {(() => {
                    const adimlar = [
                      { durum: 'Günaydın', icon: '☀️' },
                      { durum: 'Yoldayım', icon: '🚗' },
                      { durum: 'Alandayım', icon: '📍' },
                      { durum: 'Çıkış Yaptım', icon: '🚪' },
                    ];
                    const sira = adimlar.map((a) => a.durum);
                    const kesinDurum = pendingDurum ? pendingDurum.prev : (basvuruKaydi?.saha_durumu || 'Yok');
                    const tamamIndex = sira.indexOf(kesinDurum);

                    // Etkinlik başlangıç zamanını çöz (event_date + saat aralığının başı)
                    const H = 3600 * 1000;
                    const X = Number(aktifIlan?.gunaydinAktiflikSaati ?? 3);
                    const Y = Number(aktifIlan?.yoldayimAktiflikSaati ?? 2);
                    let eventStart: number | null = null;
                    try {
                      const ymd = String(aktifIlan?.operasyonTarihi || '').slice(0, 10);
                      const ilkSaat = String(aktifIlan?.calismaSaatAraligi || '').split('-')[0].trim();
                      const m = ilkSaat.match(/(\d{1,2}):(\d{2})/);
                      if (ymd && m) {
                        const d = new Date(`${ymd}T${m[1].padStart(2, '0')}:${m[2]}:00`);
                        if (!isNaN(d.getTime())) eventStart = d.getTime();
                      }
                    } catch { eventStart = null; }
                    const now = Date.now();

                    // Her adımın zaman penceresi (yalnız Günaydın & Yoldayım zaman kilitli)
                    const pencere = (i: number): { from: number | null; until: number | null } => {
                      if (eventStart == null) return { from: null, until: null };
                      if (i === 0) return { from: eventStart - X * H, until: eventStart - 1 * H }; // Günaydın
                      if (i === 1) return { from: eventStart - Y * H, until: eventStart };          // Yoldayım
                      return { from: eventStart - Y * H, until: null };                              // Alandayım / Çıkış
                    };

                    // Adım durumlarını hesapla: done | pressable | lateable | early | locked
                    // ESNEK ZAMAN BARI: Süre dolduğunda buton kilitlenmez; 'lateable' (sarı, "Geç Bildir")
                    // olur ve personel yine de basabilir. Bir sonraki adım yine de sıradadır.
                    const durumlar: ('done' | 'pressable' | 'lateable' | 'early' | 'locked')[] = adimlar.map(() => 'locked');
                    for (let i = 0; i <= tamamIndex; i++) durumlar[i] = 'done';
                    for (let i = tamamIndex + 1; i < adimlar.length; i++) {
                      const { from, until } = pencere(i);
                      const erken = from != null && now < from;
                      if (erken) { durumlar[i] = 'early'; break; }       // henüz açılmadı → sonrakiler kilitli
                      const doldu = until != null && now >= until;
                      durumlar[i] = doldu ? 'lateable' : 'pressable';    // süre doldu → geç bildirilebilir (sarı)
                      break;                                              // sıradaki tek aktif adım
                    }
                    // Geç bildirim dakikası: 'until' penceresinden bu yana geçen dakika
                    const gecDk = (i: number) => {
                      const { until } = pencere(i);
                      if (until == null || now < until) return 0;
                      return Math.max(1, Math.round((now - until) / 60000));
                    };
                    const saatMetni = (i: number) => {
                      const { from } = pencere(i);
                      if (from == null) return '';
                      const d = new Date(from);
                      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    };

                    return (
                      <div className="grid grid-cols-2 gap-3">
                        {adimlar.map(({ durum, icon }, i) => {
                          const bekliyor = pendingDurum?.durum === durum;
                          const st = durumlar[i];
                          const tamam = st === 'done';
                          const sirada = st === 'pressable';
                          const gecBildir = st === 'lateable';
                          const erken = st === 'early';
                          const disabled = updatingDurum || pendingDurum !== null || !(sirada || gecBildir);
                          const gd = gecBildir ? gecDk(i) : 0;
                          return (
                            <button
                              key={durum}
                              onClick={() => sahaDurumuSec(durum, gecBildir ? gd : 0)}
                              disabled={disabled}
                              className={`relative overflow-hidden p-4 rounded-xl text-center border transition-all disabled:cursor-not-allowed ${
                                bekliyor
                                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                                  : tamam
                                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300 ring-1 ring-emerald-500/40'
                                    : sirada
                                      ? 'bg-[#A61F24]/15 border-[#A61F24]/60 text-white hover:bg-[#A61F24]/25 shadow-[0_0_10px_rgba(166,31,36,0.2)] ring-1 ring-[#A61F24]/40 animate-pulse'
                                      : gecBildir
                                        ? 'bg-amber-500/15 border-amber-500/60 text-amber-300 hover:bg-amber-500/25 ring-1 ring-amber-500/40'
                                        : 'bg-[#15181E] border-[#23272F] text-gray-600'
                              }`}
                            >
                              <span className="text-lg">{bekliyor ? '⏳' : tamam ? '✅' : sirada ? icon : gecBildir ? '🟡' : erken ? '⏰' : '🔒'}</span>
                              <span className="text-xs font-bold block mt-1">{gecBildir && !bekliyor ? 'Geç Bildir' : durum}</span>
                              {tamam && <span className="text-[9px] block mt-0.5 text-emerald-400">● Tamamlandı</span>}
                              {sirada && !bekliyor && <span className="text-[9px] block mt-0.5 text-[#E0686C]">● Şimdi yapılabilir</span>}
                              {gecBildir && !bekliyor && <span className="text-[9px] block mt-0.5 text-amber-400/90">⚠ {gd} dk geç · yine de bildir</span>}
                              {erken && <span className="text-[9px] block mt-0.5 text-gray-500">{saatMetni(i)}'de açılır</span>}
                              {st === 'locked' && !bekliyor && <span className="text-[9px] block mt-0.5 text-gray-600">● Kilitli</span>}
                              {bekliyor && <span className="text-[9px] block mt-0.5 text-amber-400">● {undoKalan} sn içinde kesinleşir</span>}
                              {bekliyor && (
                                <span className="absolute left-0 bottom-0 h-1 bg-amber-400 transition-[width] duration-1000 ease-linear" style={{ width: `${(undoKalan / 5) * 100}%` }} />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* GERİ AL (UNDO) BANNERI + GERİ SAYIM BARI */}
                  {pendingDurum && (
                    <div className="bg-amber-500/10 border border-amber-500/40 rounded-xl px-4 py-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-xs">
                          <span className="font-bold text-amber-300">"{pendingDurum.durum}"</span>
                          <span className="text-amber-200/80"> kaydediliyor · </span>
                          <span className="font-mono font-bold text-amber-300">{undoKalan} sn</span>
                        </div>
                        <button
                          onClick={geriAl}
                          className="bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold px-4 py-2 rounded-lg transition-all whitespace-nowrap"
                        >
                          ↩️ Geri Al
                        </button>
                      </div>
                      {/* 5 saniyelik dolu geri sayım barı */}
                      <div className="h-1.5 w-full bg-amber-500/20 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full transition-[width] duration-1000 ease-linear"
                          style={{ width: `${(undoKalan / 5) * 100}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-amber-200/70">Süre dolduğunda işlem otomatik olarak kaydedilecek. İptal için "Geri Al"a basın.</p>
                    </div>
                  )}

                  <div className="bg-[#262B33] rounded-xl p-3 text-center text-xs">
                    Saha Durumu: <span className="font-bold text-[#A61F24]">{basvuruKaydi?.saha_durumu || 'Yok'}</span>
                  </div>

                  {/* 💸 MASRAF EKLE */}
                  <button
                    onClick={() => { setMasrafModal({ basvuru_id: basvuruKaydi?.id ?? null, ilan_id: aktifIlan?.id ?? null }); setMasrafTutar(''); setMasrafAciklama(''); setMasrafFis(null); }}
                    className="w-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs py-3 rounded-xl transition-all hover:bg-amber-500/25"
                  >
                    💸 Saha Masrafı Ekle (Taksi, Otopark vb.)
                  </button>

                  {/* 🚨 ACİL DURUM / İPTAL BİLDİRİMİ */}
                  <div className="mt-6 pt-4 border-t border-[#2A2F38]">
                    <button
                      onClick={() => handleAcilIptal(basvuruKaydi.id)}
                      disabled={acilGonderiliyor || pendingDurum !== null}
                      className="w-full bg-red-600/15 border border-red-600/50 text-red-400 font-bold text-xs py-3.5 rounded-xl uppercase tracking-wider transition-all hover:bg-red-600/25 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      🚨 {acilGonderiliyor ? 'Bildiriliyor...' : 'Acil İptal Bildir'}
                    </button>
                    <p className="text-[10px] text-gray-600 text-center mt-2">
                      Sahaya çıkamayacaksanız yöneticiyi anında bilgilendirin. Bu işlem güven endeksinizi etkileyebilir.
                    </p>
                  </div>
                </>
              )}
            </div>
          )}

          {/* FINANCE */}
          {!isSpv && activeTab === 'finance' && (
            <div className="space-y-4">
              {/* AYIN ELEMANI ÖDÜL ROZETİ */}
              {ayinElemaniOdulu && (
                <div className="rounded-2xl p-4 border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-transparent shadow-[0_0_10px_rgba(245,158,11,0.12)] relative overflow-hidden">
                  <div className="absolute -top-4 -right-3 text-5xl opacity-20 select-none">🏆</div>
                  <p className="text-sm font-extrabold text-amber-300 flex items-center gap-2">
                    🏆 Ayın Elemanı Ödülü Bakiyenize Eklenmiştir!
                  </p>
                  <p className="text-[11px] text-amber-200/80 mt-1">
                    Bu ayki üstün performansınız için <span className="font-bold">+{finans.bonus} ₺</span> bonus hesabınıza tanımlandı. Tebrikler! 🎉
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-4">
                  <p className="text-[10px] font-bold text-gray-500 uppercase">Yatacak Bakiye</p>
                  <p className="text-xl font-mono font-bold text-amber-400 mt-1">{finans.toplamYatacak} ₺</p>
                </div>
                <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-4">
                  <p className="text-[10px] font-bold text-gray-500 uppercase">Toplam Yatan</p>
                  <p className="text-xl font-mono font-bold text-emerald-400 mt-1">{finans.toplamYaten ?? finans.toplamYatan ?? 0} ₺</p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">🗂️ Kazanç Geçmişi</p>
                {finans.gecmis?.map((item: any, i: number) => (
                  <div key={i} className="bg-[#1C2027] border border-[#2A2F38] rounded-xl p-3 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-white">{item.etkinlik_adi}</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">{item.tarih}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-gray-200">{item.ucret} ₺</p>
                      <p className="text-[9px] font-semibold text-emerald-400">{item.durum}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PROFILE */}
          {!isSpv && activeTab === 'profile' && (
            <div className="space-y-3.5">
              {/* ÜST KİMLİK: Fotoğraf + İsim + soft Rütbe + ince güven barı */}
              <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 shrink-0 rounded-full bg-[#262B33] border border-[#363C47] flex items-center justify-center text-2xl font-extrabold text-gray-200">
                    {profil.first_name?.[0] || profil.adSoyad?.[0] || 'A'}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-white truncate">{profil.adSoyad}</h2>
                    <span className="inline-block mt-1.5 text-[10px] font-semibold text-gray-300 bg-white/5 border border-white/10 px-2.5 py-0.5 rounded-full uppercase tracking-wide">
                      {profil.badge_type} Rütbe
                    </span>
                  </div>
                </div>

                {/* Güven faktörü personele gösterilmez (gizlilik). Yalnız başvuru kapalıysa nötr bilgi. */}
                {dusukGuven && (
                  <p className="text-[10px] text-amber-400/90 mt-4">ℹ️ Başvurularınız şu an geçici olarak kapalıdır. Detay için İK ile görüşün.</p>
                )}
              </div>

              {/* KİŞİSEL BİLGİLER — düz sade liste */}
              <div className="divide-y divide-[#23272F] px-1">
                <div className="flex justify-between py-2.5 text-xs">
                  <span className="text-gray-500">TC Kimlik</span>
                  <span className="font-mono text-gray-300">{profil.tc_no}</span>
                </div>
                <div className="flex justify-between py-2.5 text-xs">
                  <span className="text-gray-500">Telefon</span>
                  <span className="font-mono text-gray-300">{profil.phone_number}</span>
                </div>
                <div className="flex justify-between py-2.5 text-xs">
                  <span className="text-gray-500">Cinsiyet</span>
                  <span className="text-gray-300">{profil.gender}</span>
                </div>
                <div className="flex justify-between py-2.5 text-xs">
                  <span className="text-gray-500">Toplam Görev</span>
                  <span className="text-gray-300">{cvToplamIs}</span>
                </div>
              </div>

              {/* MİNİMAL SKOR WIDGET'LARI — yan yana sade gri çerçeveli kutucuklar */}
              <div className="grid grid-cols-3 gap-2">
                {cvWidgetler.map((w) => (
                  <div key={w.ad} className="bg-[#1A1D23] border border-[#2A2F38] rounded-xl py-2.5 px-2 text-center">
                    <p className="text-base font-bold text-gray-200 leading-none">{w.deger}</p>
                    <p className="text-[9px] text-gray-500 mt-1 truncate">{w.ad}</p>
                  </div>
                ))}
              </div>

              {/* REFERANS KODU — tek satırlık kibar bileşen (Çıkış'ın hemen üstünde) */}
              <div className="flex items-center justify-between gap-3 bg-[#1C2027] border border-[#2A2F38] rounded-xl px-3.5 py-2.5 mt-1">
                <div className="min-w-0">
                  <span className="text-[10px] text-gray-500 block">Referans Kodun</span>
                  <span className="text-sm font-mono font-bold tracking-wider text-gray-200 select-all">{referansKodu}</span>
                </div>
                <button
                  onClick={() => kodKopyala(referansKodu)}
                  disabled={referansKodu === '—'}
                  className="shrink-0 text-[11px] font-semibold text-gray-300 bg-[#262B33] hover:bg-[#2E333D] border border-[#363C47] px-3 py-2 rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  📋 Kopyala
                </button>
              </div>

              {/* HESAPTAN ÇIKIŞ YAP */}
              <button
                onClick={handleLogout}
                className="w-full bg-red-600/15 hover:bg-red-600/25 border border-red-600/40 text-red-400 text-sm font-bold py-3 rounded-2xl transition-all"
              >
                🚪 Hesaptan Çıkış Yap
              </button>
            </div>
          )}

          {/* SPV SAHA OPERASYON — Sade iki ekran: 👥 Ekip / 📊 Kontrol */}
          {isSpv && (
            <div className="space-y-4">
              {spvLoading ? (
                <div className="text-center text-xs text-gray-500 py-10">Etkinlikler yükleniyor...</div>
              ) : spvEtkinlikler.length === 0 ? (
                <div className="text-center text-xs text-gray-600 bg-[#1C2027] border border-[#2A2F38] rounded-xl p-6">
                  📭 Şu an sorumlu olduğunuz aktif bir saha görevi bulunmuyor.
                </div>
              ) : (
                <>
                  {/* ETKİNLİK BAŞLIĞI (+ birden fazla görev varsa seçici) */}
                  <div className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">{spvSelected?.ad || '—'}</h3>
                        <p className="text-[11px] text-gray-500 mt-0.5">📍 {spvSelected?.mekan} • ⏰ {spvSelected?.saat}</p>
                      </div>
                      {spvSelected?.whatsapp_link && (
                        <a href={spvSelected.whatsapp_link} target="_blank" rel="noreferrer" title="Saha WhatsApp Grubu" className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-[#25D366]/15 border border-[#25D366]/40 text-[#25D366] text-lg">💬</a>
                      )}
                    </div>
                    {spvEtkinlikler.length > 1 && (
                      <select
                        value={spvSelected?.id ?? ''}
                        onChange={(e) => { const ev = spvEtkinlikler.find((x) => String(x.id) === e.target.value); if (ev) { setSpvAcik(null); spvEtkinlikAc(ev); } }}
                        className="mt-3 w-full bg-[#15181E] border border-[#2A2F38] rounded-lg px-3 py-2 text-xs text-gray-200 outline-none"
                      >
                        {spvEtkinlikler.map((ev) => (
                          <option key={ev.id} value={ev.id}>{ev.ad} • {ev.saat} ({ev.ekip_sayisi} kişi)</option>
                        ))}
                      </select>
                    )}
                  </div>

                  {spvEkipLoading ? (
                    <div className="text-center text-xs text-gray-500 py-8">Ekip yükleniyor...</div>
                  ) : spvEkip.length === 0 ? (
                    <div className="text-center text-xs text-gray-600 bg-[#1C2027] border border-[#2A2F38] rounded-xl p-5">Bu görevde onaylı personel bulunmuyor.</div>
                  ) : spvSekme === 'ekip' ? (
                    /* ===================== 👥 EKİP EKRANI ===================== */
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">👥 Ekip ({spvEkip.length} kişi)</p>
                        <button
                          onClick={() => { setMasrafModal({ basvuru_id: null, ilan_id: spvSelected?.id ?? null }); setMasrafTutar(''); setMasrafAciklama(''); setMasrafFis(null); }}
                          className="text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg"
                        >💸 Masrafım</button>
                      </div>

                      {spvEkip.map((p, idx) => {
                        const acik = spvAcik === p.basvuru_id;
                        const alarm = spvBekleyenMasrafVar(p.basvuru_id);
                        const puan = spvPuan[p.basvuru_id] || {};
                        // Vardiya grubu başlığı (ekip vardiyaya göre sıralı gelir)
                        const vardiyaliMi = spvEkip.some((x: any) => x.vardiya_id);
                        const oncekiV = idx > 0 ? spvEkip[idx - 1] : null;
                        const grupBasligi = vardiyaliMi && (idx === 0 || (oncekiV?.vardiya_id ?? null) !== (p.vardiya_id ?? null));
                        const kriterler = [
                          { key: 'p_kiyafet', label: 'Görünüş, Kılık Kıyafet' },
                          { key: 'p_iletisim', label: 'İletişim Becerisi' },
                          { key: 'p_disiplin', label: 'Çalışma Disiplini' },
                          { key: 'p_takim', label: 'Takım Çalışması' },
                        ];
                        const secenekler = [
                          { val: 'kotu', label: 'Kötü', aktif: 'bg-red-500/20 border-red-500/60 text-red-300' },
                          { val: 'orta', label: 'Orta', aktif: 'bg-amber-500/20 border-amber-500/60 text-amber-300' },
                          { val: 'iyi', label: 'İyi', aktif: 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300' },
                        ];
                        return (
                          <Fragment key={p.basvuru_id}>
                          {grupBasligi && (
                            <div className="flex items-center justify-between px-1 pt-2 pb-1">
                              <span className="text-[11px] font-bold text-[#ff8a8e] uppercase tracking-wider">🧩 {p.vardiya_rol || 'Vardiya Yok'}{p.vardiya_saat ? ` · ${p.vardiya_saat}` : ''}</span>
                              <span className="text-[10px] text-gray-500">{spvEkip.filter((x: any) => (x.vardiya_id ?? null) === (p.vardiya_id ?? null)).length} kişi</span>
                            </div>
                          )}
                          <div className={`rounded-xl overflow-hidden border transition-all ${alarm ? 'border-red-500/60 bg-red-500/[0.07]' : 'border-[#2A2F38] bg-[#1C2027]'}`}>
                            {/* SATIR: isim + tıklanabilir telefon (kırmızı = bekleyen masraf) */}
                            <div className="w-full flex items-center gap-2 px-3.5 py-3">
                              <button
                                onClick={() => { const yeni = acik ? null : p.basvuru_id; setSpvAcik(yeni); if (yeni && !spvMasraflar[p.basvuru_id]) spvMasrafGetir(p.basvuru_id); }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <span className={`flex items-center gap-1.5 text-sm font-bold truncate ${alarm ? 'text-red-400' : 'text-white'}`}>
                                  {alarm && <span className="text-[10px]">🔴</span>}
                                  <span className="truncate">{idx + 1}. {p.adSoyad}</span>
                                </span>
                                {alarm && <span className="block text-[10px] text-red-400/80 mt-0.5">Onay bekleyen masraf talebi var</span>}
                              </button>
                              <a
                                href={`tel:${p.telefon}`}
                                onClick={(ev) => ev.stopPropagation()}
                                className="shrink-0 flex items-center gap-1 text-[11px] font-mono text-blue-300 bg-blue-500/10 border border-blue-500/30 px-2.5 py-1.5 rounded-lg"
                              >📞 {p.telefon}</a>
                              <button
                                onClick={() => { const yeni = acik ? null : p.basvuru_id; setSpvAcik(yeni); if (yeni && !spvMasraflar[p.basvuru_id]) spvMasrafGetir(p.basvuru_id); }}
                                className={`text-xs transition-transform shrink-0 text-gray-500 ${acik ? 'rotate-180' : ''}`}
                              >▾</button>
                            </div>

                            {/* AÇILAN PANEL: manuel alana al + masraf onayı + 4 kriter + operasyon notu */}
                            {acik && (
                              <div className="px-3.5 pb-4 pt-1 border-t border-[#23272F] space-y-4">
                                {/* 📍 MANUEL ALANA AL (GPS BY-PASS) — yalnız süpervizör görür */}
                                {spvAsama(p) === 'alanda' ? (
                                  <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2 text-[11px] text-emerald-300 font-semibold">
                                    📍 Alanda {p.alandayim_time ? `· ${p.alandayim_time}` : ''}
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => spvManuelAlanaAl(p.basvuru_id)}
                                    disabled={manuelAlinan === p.basvuru_id}
                                    className="w-full flex items-center justify-center gap-2 bg-[#A61F24]/15 hover:bg-[#A61F24]/25 border border-[#A61F24]/50 text-white text-[11px] font-bold py-2.5 rounded-lg transition-all disabled:opacity-40"
                                  >
                                    {manuelAlinan === p.basvuru_id ? '...' : '📍 Manuel Alana Al (GPS By-pass)'}
                                  </button>
                                )}
                                <p className="text-[9px] text-gray-600 -mt-2">GPS/internet sorunu yaşayan personeli doğrudan "Alanda" durumuna çeker.</p>

                                {/* 💸 PERSONEL MASRAFLARI (Süpervizör Onay) */}
                                {(() => {
                                  const mlist = spvMasraflar[p.basvuru_id] || [];
                                  if (mlist.length === 0) return null;
                                  return (
                                    <div className="space-y-2">
                                      <p className="text-[11px] font-bold text-amber-300">💸 Masraf Talepleri ({mlist.length})</p>
                                      {mlist.map((m: any) => (
                                        <div key={m.id} className="bg-[#15181E] border border-[#23272F] rounded-lg p-2.5">
                                          <div className="flex items-center justify-between">
                                            <span className="text-sm font-bold text-white">₺{Number(m.tutar).toLocaleString('tr-TR')}</span>
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${m.durum === 'onaylandi' ? 'bg-emerald-500/15 text-emerald-300' : m.durum === 'reddedildi' ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-300'}`}>
                                              {m.durum === 'onaylandi' ? 'Onaylı' : m.durum === 'reddedildi' ? 'Reddedildi' : 'Onay Bekliyor'}
                                            </span>
                                          </div>
                                          <p className="text-[11px] text-gray-400 mt-0.5">{m.aciklama}</p>
                                          {m.fis_url && <a href={m.fis_url} target="_blank" rel="noreferrer" className="text-[10px] text-blue-400 underline">📎 Fişi Gör</a>}
                                          {m.durum === 'onay_bekliyor' && (
                                            <div className="flex gap-2 mt-2">
                                              <button onClick={() => masrafOnayla(m.id, 'onayla', p.basvuru_id)} disabled={masrafIslemId === m.id} className="flex-1 bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold py-1.5 rounded-lg disabled:opacity-50">✓ Onayla</button>
                                              <button onClick={() => masrafOnayla(m.id, 'reddet', p.basvuru_id)} disabled={masrafIslemId === m.id} className="flex-1 bg-red-600/20 border border-red-500/40 text-red-300 text-[11px] font-bold py-1.5 rounded-lg disabled:opacity-50">✕ Reddet</button>
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  );
                                })()}

                                {/* 4 KRİTERLİ PUANLAMA */}
                                <div className="space-y-2.5">
                                  {kriterler.map((k) => (
                                    <div key={k.key}>
                                      <p className="text-[11px] text-gray-400 mb-1">{k.label}</p>
                                      <div className="grid grid-cols-3 gap-1.5">
                                        {secenekler.map((s) => {
                                          const secili = puan[k.key] === s.val;
                                          return (
                                            <button
                                              key={s.val}
                                              onClick={() => spvPuanSec(p.basvuru_id, k.key, s.val)}
                                              className={`text-[11px] font-semibold py-1.5 rounded-lg border transition-all ${secili ? s.aktif : 'bg-[#15181E] border-[#2A2F38] text-gray-500'}`}
                                            >
                                              {s.label}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {/* SÜPERVİZÖR OPERASYON NOTU */}
                                <div>
                                  <p className="text-[11px] text-gray-400 mb-1">📝 Saha Operasyon Notu</p>
                                  <textarea
                                    value={spvNot[p.basvuru_id] ?? ''}
                                    onChange={(e) => setSpvNot((n) => ({ ...n, [p.basvuru_id]: e.target.value }))}
                                    rows={3}
                                    placeholder="Sahadaki gözlemlerinizi yazın (geç kalma, kıyafet, performans vb.)"
                                    className="w-full bg-[#15181E] border border-[#2A2F38] rounded-lg px-3 py-2 text-xs text-gray-200 placeholder-gray-600 focus:border-[#A61F24]/50 outline-none resize-none"
                                  />
                                </div>

                                <button
                                  onClick={() => spvKaydet(p.basvuru_id)}
                                  disabled={spvKaydedenId === p.basvuru_id}
                                  className="w-full bg-[#A61F24] hover:bg-[#8c1a1f] text-white text-xs font-bold py-2.5 rounded-lg transition-all disabled:opacity-50"
                                >
                                  {spvKaydedenId === p.basvuru_id ? 'Kaydediliyor...' : '💾 Puanlama & Notu Kaydet'}
                                </button>
                              </div>
                            )}
                          </div>
                          </Fragment>
                        );
                      })}
                    </div>
                  ) : (
                    /* ===================== 📊 KONTROL EKRANI ===================== */
                    <div className="space-y-3">
                      {/* CANLI SAYAÇ KARTI */}
                      {(() => {
                        const s = { gunaydin: 0, yolda: 0, alanda: 0, geciken: 0 };
                        for (const p of spvEkip) {
                          const a = spvAsama(p);
                          if (a === 'gunaydin') s.gunaydin++;
                          else if (a === 'yolda') s.yolda++;
                          else if (a === 'alanda') s.alanda++;
                          else if (a === 'geciken') s.geciken++;
                        }
                        const kartlar = [
                          { k: 'Kadro', v: spvEkip.length, cls: 'text-white' },
                          { k: '☀️', v: s.gunaydin, cls: 'text-amber-300' },
                          { k: '🚗', v: s.yolda, cls: 'text-blue-300' },
                          { k: '📍', v: s.alanda, cls: 'text-emerald-300' },
                          { k: '⏰', v: s.geciken, cls: 'text-red-300' },
                        ];
                        return (
                          <div className="grid grid-cols-5 gap-1.5">
                            {kartlar.map((c) => (
                              <div key={c.k} className="bg-[#1C2027] border border-[#2A2F38] rounded-xl py-2 text-center">
                                <p className={`text-lg font-extrabold ${c.cls}`}>{c.v}</p>
                                <p className="text-[9px] text-gray-500">{c.k}</p>
                              </div>
                            ))}
                          </div>
                        );
                      })()}

                      {/* ANLIK DURUM TABLOSU: isim + zaman damgaları tek satırda */}
                      <div className="bg-[#1C2027] border border-[#2A2F38] rounded-xl overflow-hidden">
                        <div className="flex items-center gap-1 px-3 py-2 border-b border-[#23272F] text-[10px] font-bold text-gray-500 uppercase">
                          <span className="w-4 shrink-0 text-center">#</span>
                          <span className="flex-1 min-w-0">Personel</span>
                          <span className="w-10 text-center shrink-0">☀️</span>
                          <span className="w-10 text-center shrink-0">🚗</span>
                          <span className="w-10 text-center shrink-0">📍</span>
                          <span className="w-10 text-center shrink-0">🚪</span>
                        </div>
                        {spvEkip.map((p, idx) => {
                          const a = spvAsama(p);
                          const renk = a === 'geciken' ? 'text-red-400' : a === 'alanda' ? 'text-emerald-300' : a === 'yolda' ? 'text-blue-300' : a === 'gunaydin' ? 'text-amber-300' : 'text-gray-400';
                          const chips = [p.gunaydin_time, p.yoldayim_time, p.alandayim_time, p.cikis_time];
                          const gecDk = (Number(p.gunaydin_gec_dk) || 0) + (Number(p.yoldayim_gec_dk) || 0);
                          return (
                            <div key={p.basvuru_id} className="flex items-center gap-1 px-3 py-2 border-b border-[#23272F]/40 last:border-0">
                              <span className="w-4 shrink-0 text-center text-[10px] text-gray-600">{idx + 1}</span>
                              <span className={`flex-1 min-w-0 text-[12px] font-semibold truncate ${renk}`}>
                                {p.adSoyad}
                                {p.vardiya_saat && <span className="ml-1 text-[9px] font-normal text-gray-500">🧩{p.vardiya_saat}</span>}
                                {gecDk > 0 && <span className="ml-1 text-[9px] font-bold text-amber-400">🟡{gecDk}dk geç</span>}
                              </span>
                              {chips.map((v, i) => (
                                <span key={i} className={`w-10 text-center text-[10px] font-mono shrink-0 ${v ? 'text-gray-200' : 'text-gray-700'}`}>{v || '–'}</span>
                              ))}
                            </div>
                          );
                        })}
                      </div>

                      {/* DURUM LEJANDI */}
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] px-1">
                        <span className="text-amber-300">● Günaydın</span>
                        <span className="text-blue-300">● Yolda</span>
                        <span className="text-emerald-300">● Alanda</span>
                        <span className="text-red-400">● Geciken</span>
                        <span className="text-gray-400">● Bekliyor</span>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

        </div>

        {/* 💸 MASRAF EKLE MODAL */}
        {masrafModal && (
          <div className="absolute inset-0 z-50 bg-black/70 flex items-end" onClick={() => setMasrafModal(null)}>
            <div className="w-full bg-[#1C2027] border-t border-[#2A2F38] rounded-t-2xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">💸 Saha Masrafı Ekle</h3>
                <button onClick={() => setMasrafModal(null)} className="text-gray-500 text-lg">✕</button>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1.5">Masraf Tutarı (₺)</label>
                <input type="number" inputMode="decimal" value={masrafTutar} onChange={(e) => setMasrafTutar(e.target.value)} placeholder="0" className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1.5">Açıklama</label>
                <input value={masrafAciklama} onChange={(e) => setMasrafAciklama(e.target.value)} placeholder="Taksi, otopark, yemek vb." className="w-full bg-[#262B33] border border-[#363C47] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-amber-500" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-400 mb-1.5">Fiş / Fatura Fotoğrafı</label>
                <input type="file" accept="image/*" capture="environment" onChange={(e) => setMasrafFis(e.target.files?.[0] || null)} className="w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-amber-500/20 file:text-amber-300 file:text-xs file:font-semibold" />
                {masrafFis && <p className="text-[10px] text-emerald-400 mt-1">📎 {masrafFis.name}</p>}
              </div>
              <button onClick={masrafKaydet} disabled={masrafKaydediliyor} className="w-full bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold text-sm py-3 rounded-xl transition-all">
                {masrafKaydediliyor ? 'Kaydediliyor...' : 'Masrafı Gönder'}
              </button>
              <p className="text-[10px] text-gray-600 text-center">Personel masrafları süpervizör onayına düşer. Süpervizör masrafları doğrudan onaylı işlenir.</p>
            </div>
          </div>
        )}

        {/* NAVIGATION — Süpervizör ile personel arayüzü kesin olarak ayrıştırılır */}
        {isSpv ? (
          <nav className="absolute bottom-0 inset-x-0 h-16 bg-[#15181E]/80 border-t border-[#262B33] grid grid-cols-3 items-center text-center">
            <button onClick={() => setSpvSekme('ekip')} className={`text-xs font-bold ${spvSekme === 'ekip' ? 'text-[#A61F24]' : 'text-gray-500'}`}>👥 Ekip</button>
            <button onClick={() => setSpvSekme('kontrol')} className={`text-xs font-bold ${spvSekme === 'kontrol' ? 'text-[#A61F24]' : 'text-gray-500'}`}>📊 Kontrol</button>
            <button onClick={handleLogout} className="text-xs text-gray-500">🚪 Çıkış</button>
          </nav>
        ) : (
          <nav className="absolute bottom-0 inset-x-0 h-16 bg-[#15181E]/80 border-t border-[#262B33] grid grid-cols-4 items-center text-center">
            <button onClick={() => setActiveTab('home')} className={`text-xs ${activeTab === 'home' ? 'text-[#A61F24]' : 'text-gray-500'}`}>🏠 Ana Sayfa</button>
            <button onClick={() => setActiveTab('today')} className={`text-xs ${activeTab === 'today' ? 'text-[#A61F24]' : 'text-gray-500'}`}>🎯 Bugün</button>
            <button onClick={() => setActiveTab('finance')} className={`text-xs ${activeTab === 'finance' ? 'text-[#A61F24]' : 'text-gray-500'}`}>💳 Finans</button>
            <button onClick={() => setActiveTab('profile')} className={`text-xs ${activeTab === 'profile' ? 'text-[#A61F24]' : 'text-gray-500'}`}>👤 Profil</button>
          </nav>
        )}

      </div>
    </div>
  );
}