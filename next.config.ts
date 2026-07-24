import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const nextConfig: NextConfig = {
  output: 'standalone',
  experimental: {
    serverActions: {
      // headroom for the signature PNG data URL (AT check-in)
      bodySizeLimit: '4mb',
    },
  },
};

export default withNextIntl(nextConfig);
