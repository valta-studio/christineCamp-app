import { getTranslations } from 'next-intl/server';

// Placeholder — replaced by the keyboard-first check-in in task 1.4.
export default async function CheckinPage() {
  const t = await getTranslations('nav');
  return <h1 className="text-2xl font-bold">{t('checkin')}</h1>;
}
