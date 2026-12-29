// Na Vercel, produção sem o endereço da API entraria no ar chamando localhost: melhor falhar aqui.
if (process.env.VERCEL_ENV === 'production' && !/^https:\/\//.test(process.env.NEXT_PUBLIC_API_URL || '')) {
  throw new Error('Defina NEXT_PUBLIC_API_URL (ex.: https://api.ceifeiro.com.br) em Settings > Environment Variables, ambiente Production.');
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // A imagem Docker usa a saída standalone (só o necessário para rodar).
  ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone' } : {}),
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  // Otimizações de performance
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
}

module.exports = nextConfig
