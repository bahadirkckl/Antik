import './globals.css';

export const metadata = {
  title: 'ANT İK | Yönetici Paneli',
  description: 'ANT İK Yönetim Kokpiti',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="tr">
      <head>
        {/* Tailwind'i dışarıdan doğrudan içeri alıyoruz, tüm tasarımı anında eşitleyecek */}
        <script src="https://cdn.tailwindcss.com"></script>
      </head>
      <body className="bg-[#15181E] text-white m-0 p-0 antialiased">
        {children}
      </body>
    </html>
  );
}
