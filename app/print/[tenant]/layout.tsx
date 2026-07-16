import './print.css';

// Minimal chrome for printable sheets — no dashboard nav, white background.
// Auth/membership is guarded in each page via getTenantContext + notFound().
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-white text-neutral-900">{children}</div>;
}
