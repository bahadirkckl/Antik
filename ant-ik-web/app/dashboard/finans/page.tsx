'use client';

import { useState, useEffect } from 'react';
import Sidebar from '../../components/sidebar';

export default function FinansHakedis() {
  const [searchTerm, setSearchTerm] = useState('');

  // SAHA MASRAFLARI (süpervizör onaylı + süpervizör kendi) — otomatik hakediş kalemi
  const [masraflar, setMasraflar] = useState<any[]>([]);
  const [masrafLoading, setMasrafLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/masraf?finans=1&limit=200', { cache: 'no-store' });
        const data = await res.json();
        setMasraflar(Array.isArray(data?.masraflar) ? data.masraflar : []);
      } catch {
        setMasraflar([]);
      } finally {
        setMasrafLoading(false);
      }
    })();
  }, []);

  const masrafToplam = masraflar.reduce((acc, m) => acc + Number(m.tutar || 0), 0);

  // Finansal Özet Kartları Datası
  const finansOzet = {
    toplamBekleyen: '₺245,000',
    buAyDagitilan: '₺840,000',
    aktifMerkezler: '4 Farklı Alan',
    onayliSefSayisi: '12 Saha Şefi'
  };

  // Personel Hak Ediş Detay Listesi (Simülasyon Datası)
  const [hakedisListesi, setHakedisListesi] = useState([
    { id: 1, isim: 'Ahmet Yılmaz', rol: 'Saha Şefi', etkinlik: 'Zorlu PSM - Konser', saat: '10 Saat', birimUcret: 250, toplam: 2500, durum: 'Onay Bekliyor', iban: 'TR56 0006 2000 0001 2345 6789 01' },
    { id: 2, isim: 'Melis Kaya', rol: 'Karşılama Ekibi', etkinlik: 'MICE - Bayi Toplantısı', saat: '8 Saat', birimUcret: 180, toplam: 1440, durum: 'Onay Bekliyor', iban: 'TR56 0006 2000 0001 9876 5432 10' },
    { id: 3, isim: 'Can Demir', rol: 'Lojistik / Kurulum', etkinlik: 'İFM - Fuar Kurulum', saat: '12 Saat', birimUcret: 200, toplam: 2400, durum: 'Onaylandı', iban: 'TR56 0006 2000 0001 4444 5555 22' },
    { id: 4, isim: 'Ayşe Çelik', rol: 'Saha Personeli', etkinlik: 'Zorlu PSM - Konser', saat: '8 Saat', birimUcret: 180, toplam: 1440, durum: 'Onay Bekliyor', iban: 'TR56 0006 2000 0001 3333 2222 11' },
    { id: 5, isim: 'Mehmet Öz', rol: 'Saha Şefi', etkinlik: 'Sónar Istanbul', saat: '14 Saat', birimUcret: 250, toplam: 3500, durum: 'Ödendi', iban: 'TR56 0006 2000 0001 7777 8888 99' },
  ]);

  // İsme veya Etkinliğe Göre Arama Filtresi
  const filteredHakedis = hakedisListesi.filter(kalem => 
    kalem.isim.toLowerCase().includes(searchTerm.toLowerCase()) || 
    kalem.etkinlik.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Toplu Banka Onayı Tetikleyicisi
  const handleMassPaymentApprove = () => {
    const onayBekleyenler = hakedisListesi.filter(k => k.durum === 'Onay Bekliyor');
    
    if (onayBekleyenler.length === 0) {
      alert('Onay bekleyen herhangi bir hakediş kalmadı!');
      return;
    }

    if (confirm(`${onayBekleyenler.length} personelin toplam ödeme emri banka entegrasyonuna gönderilsin mi?`)) {
      // Tüm 'Onay Bekliyor' olanları 'Onaylandı' statüsüne çekelim
      const updatedList = hakedisListesi.map(k => 
        k.durum === 'Onay Bekliyor' ? { ...k, durum: 'Onaylandı' } : k
      );
      setHakedisListesi(updatedList);
      alert('Ödeme emirleri başarıyla oluşturuldu! IBAN listesi banka transfer kuyruğuna iletildi.');
    }
  };

  // Tekil Durum Değiştirme (Onaylama/Ödeme)
  const handleSingleApprove = (id: number) => {
    const updated = hakedisListesi.map(k => 
      k.id === id ? { ...k, durum: k.durum === 'Onay Bekliyor' ? 'Onaylandı' : 'Ödendi' } : k
    );
    setHakedisListesi(updated);
  };

  return (
    <div className="min-h-screen bg-[#15181E] text-white flex font-sans">
      <Sidebar />

      <main className="flex-1 p-8 overflow-y-auto">
        <header className="mb-10 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">💰 Finans & Hakediş Takibi</h1>
            <p className="text-sm text-gray-500 mt-1">Saha şeflerinden gelen çalışma saatlerini denetleyin, hak edişleri onaylayıp toplu banka emri verin.</p>
          </div>
          <button 
            onClick={handleMassPaymentApprove}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-5 py-3 rounded-xl transition-all shadow-lg shadow-emerald-600/10"
          >
            ✓ Tümünü Onayla ve Bankaya Gönder
          </button>
        </header>

        {/* MALI METRİK KARTLARI */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          <div className="bg-[#1C2027] border border-[#2A2F38] p-6 rounded-2xl border-l-4 border-amber-500">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Onay Bekleyen Toplam</p>
            <p className="text-3xl font-bold text-amber-500 mt-2 tracking-tight">{finansOzet.toplamBekleyen}</p>
          </div>
          <div className="bg-[#1C2027] border border-[#2A2F38] p-6 rounded-2xl border-l-4 border-emerald-500">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Bu Ay Dağıtılan</p>
            <p className="text-3xl font-bold text-emerald-400 mt-2 tracking-tight">{finansOzet.buAyDagitilan}</p>
          </div>
          <div className="bg-[#1C2027] border border-[#2A2F38] p-6 rounded-2xl border-l-4 border-blue-500">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Hakediş Havuzu</p>
            <p className="text-xl font-bold text-white mt-3 tracking-tight">{finansOzet.aktifMerkezler}</p>
          </div>
          <div className="bg-[#1C2027] border border-[#2A2F38] p-6 rounded-2xl border-l-4 border-purple-500">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Saha Onay Mekanizması</p>
            <p className="text-xl font-bold text-white mt-3 tracking-tight">{finansOzet.onayliSefSayisi}</p>
          </div>
        </section>

        {/* 💸 SAHA MASRAFLARI (Süpervizör Onaylı — Otomatik Hakediş) */}
        <section className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6 mb-8">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-gray-200">💸 Saha Masrafları (Onaylı)</h3>
              <p className="text-xs text-gray-500 mt-0.5">Yalnızca süpervizör onaylı personel masrafları ve süpervizör masrafları yansır.</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-gray-500 uppercase tracking-wider">Toplam Onaylı Masraf</p>
              <p className="text-2xl font-extrabold text-amber-400">₺{masrafToplam.toLocaleString('tr-TR')}</p>
            </div>
          </div>

          {masrafLoading ? (
            <div className="p-8 text-center text-xs text-gray-500">Masraflar yükleniyor...</div>
          ) : masraflar.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-600 border border-dashed border-[#2E333D] rounded-xl">📭 Henüz onaylı saha masrafı bulunmuyor.</div>
          ) : (
            <div className="border border-[#2E333D] rounded-xl overflow-hidden text-sm">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#262B33] border-b border-[#2E333D] text-gray-400 font-medium text-xs uppercase tracking-wider">
                    <th className="p-4">Personel / IBAN</th>
                    <th className="p-4">Açıklama / Etkinlik</th>
                    <th className="p-4 text-center">Tür</th>
                    <th className="p-4 text-center">Fiş</th>
                    <th className="p-4 text-right">Tutar</th>
                  </tr>
                </thead>
                <tbody>
                  {masraflar.map((m) => (
                    <tr key={m.id} className="border-b border-[#2A2F38] last:border-none hover:bg-[#23272F] transition-all">
                      <td className="p-4">
                        <div className="font-semibold text-white">{m.adSoyad || 'Personel'}</div>
                        <div className="text-[11px] font-mono text-gray-500 mt-0.5">{m.iban || 'IBAN tanımsız'}</div>
                      </td>
                      <td className="p-4">
                        <div className="text-white font-medium text-xs">{m.aciklama}</div>
                        <div className="text-[11px] text-gray-500 mt-0.5">{m.etkinlikAdi || '—'} • {m.tarih}</div>
                      </td>
                      <td className="p-4 text-center">
                        <span className={`text-[10px] px-2 py-1 rounded-full font-medium border ${m.giren_rol === 'supervizor' ? 'bg-purple-500/10 text-purple-300 border-purple-500/30' : 'bg-blue-500/10 text-blue-300 border-blue-500/30'}`}>
                          {m.giren_rol === 'supervizor' ? 'SPV Masrafı' : 'Personel'}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        {m.fis_url ? <a href={m.fis_url} target="_blank" rel="noreferrer" className="text-xs text-blue-400 underline">Görüntüle</a> : <span className="text-xs text-gray-600">—</span>}
                      </td>
                      <td className="p-4 text-right font-mono font-bold text-amber-400">₺{Number(m.tutar).toLocaleString('tr-TR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* DETAYLI HAKEDİŞ TABLOSU VE FİLTRELEME */}
        <section className="bg-[#1C2027] border border-[#2A2F38] rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-gray-200">📋 Personel Bazlı Hak Ediş Bordrosu</h3>
              <p className="text-xs text-gray-500 mt-0.5">Şef onaylı puantaj kayıtları ve IBAN eşleşmeleri.</p>
            </div>

            {/* Arama Barı */}
            <div className="w-full sm:w-80 relative">
              <span className="absolute left-3 top-2.5 text-gray-500 text-sm">🔍</span>
              <input 
                type="text" 
                placeholder="Personel adı veya etkinlik ara..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#262B33] border border-[#363C47] rounded-xl pl-9 pr-4 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 transition-all"
              />
            </div>
          </div>

          <div className="border border-[#2E333D] rounded-xl overflow-hidden text-sm">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#262B33] border-b border-[#2E333D] text-gray-400 font-medium text-xs uppercase tracking-wider">
                  <th className="p-4">Personel / IBAN</th>
                  <th className="p-4">Görev / Etkinlik</th>
                  <th className="p-4 text-center">Süre / Saat Ücreti</th>
                  <th className="p-4 text-center">Toplam Tutar</th>
                  <th className="p-4 text-center">Durum</th>
                  <th className="p-4 text-right">Aksiyon</th>
                </tr>
              </thead>
              <tbody>
                {filteredHakedis.length > 0 ? (
                  filteredHakedis.map(kalem => (
                    <tr key={kalem.id} className="border-b border-[#2A2F38] last:border-none hover:bg-[#23272F] transition-all items-center">
                      <td className="p-4">
                        <div className="font-semibold text-white">{kalem.isim}</div>
                        <div className="text-[11px] font-mono text-gray-500 mt-0.5">{kalem.iban}</div>
                      </td>
                      <td className="p-4">
                        <div className="text-white font-medium text-xs">{kalem.etkinlik}</div>
                        <div className="text-[11px] text-[#A61F24] font-semibold mt-0.5">{kalem.rol}</div>
                      </td>
                      <td className="p-4 text-center">
                        <div className="text-gray-300">{kalem.saat}</div>
                        <div className="text-[11px] text-gray-500 mt-0.5">₺{kalem.birimUcret}/saat</div>
                      </td>
                      <td className="p-4 text-center font-mono font-bold text-emerald-400">
                        ₺{kalem.toplam.toLocaleString('tr-TR')}
                      </td>
                      <td className="p-4 text-center">
                        <span className={`text-xs px-2.5 py-1 rounded-full font-medium inline-block border ${
                          kalem.durum === 'Onay Bekliyor' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20 animate-pulse' :
                          kalem.durum === 'Onaylandı' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                          'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        }`}>
                          {kalem.durum}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        {kalem.durum !== 'Ödendi' && (
                          <button
                            onClick={() => handleSingleApprove(kalem.id)}
                            className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-all border ${
                              kalem.durum === 'Onay Bekliyor' 
                                ? 'bg-[#2E333D] hover:bg-[#3A4150] text-gray-300 border-[#3E4552]' 
                                : 'bg-emerald-600/20 text-emerald-400 border-emerald-600/30 hover:bg-emerald-600/30'
                            }`}
                          >
                            {kalem.durum === 'Onay Bekliyor' ? '✓ Onayla' : '💸 Ödeme Yapıldı'}
                          </button>
                        )}
                        {kalem.durum === 'Ödendi' && <span className="text-xs text-gray-600 font-medium">Dekont Hazır</span>}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-xs text-gray-600">Aradığınız isim veya işe ait hakediş kaydı bulunamadı.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
