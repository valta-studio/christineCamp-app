import { getTranslations } from 'next-intl/server';

// Placeholder — replaced by the register table in task 1.6.
export default async function RegisterPage() {
  const t = await getTranslations('nav');
  return <h1 className="text-2xl font-bold">{t('register')}</h1>;
}
