import type { Metadata } from 'next';
import { SwaggerUi } from './swagger-ui';

export const metadata: Metadata = {
  title: 'CampReg public API',
  description: 'Interactive documentation for the CampReg public API (/api/v1)',
};

/** Public, like the API it documents; the spec contains no tenant data. */
export default function ApiDocsPage() {
  return (
    <main className="mx-auto max-w-5xl bg-white">
      <SwaggerUi />
    </main>
  );
}
