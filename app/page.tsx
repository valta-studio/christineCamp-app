import { getTranslations } from 'next-intl/server';

export default async function HomePage() {
  const t = await getTranslations('home');
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-3xl font-bold">CampReg</h1>
      <p className="text-neutral-600">{t('tagline')}</p>
    </main>
  );
}
