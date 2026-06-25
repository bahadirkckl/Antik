import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Telefondan (LAN IP üzerinden) bağlanıldığında Next.js dev kaynaklarının
  // (/_next/* , HMR) cross-origin engellenmesini önler. Bu engel olmadan mobilde
  // JS chunk'ları yüklenmez → React hydrate olmaz → butonlar tepki vermez/API gitmez.
  // Not: CIDR desteklenmez; açık IP veya segment-bazlı wildcard kullanılır.
  allowedDevOrigins: [
    '192.168.1.104',
    '192.168.1.*',
    '192.168.0.*',
    '10.0.0.*',
    '172.20.10.*', // iPhone kişisel erişim noktası aralığı
  ],
};

export default nextConfig;
