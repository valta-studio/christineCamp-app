import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const appUrl = new URL(process.env.APP_URL ?? 'http://localhost:3000');
const siteUrl = new URL(process.env.SITE_URL ?? process.env.URL ?? 'http://localhost:4321');
const routes = [
  { locale: 'en', file: 'index.html', path: '/', heading: 'Every guest stay, under control.' },
  { locale: 'de', file: join('de', 'index.html'), path: '/de/', heading: 'Jeder Aufenthalt sicher im Griff.' },
  { locale: 'cs', file: join('cs', 'index.html'), path: '/cs/', heading: 'Každý pobyt hosta pod kontrolou.' },
];

for (const route of routes) {
  const filename = join('dist', route.file);
  assert(existsSync(filename), `Missing generated page: ${filename}`);
  const html = readFileSync(filename, 'utf8');

  assert.match(html, new RegExp(`<html lang="${route.locale}"`));
  assert(html.includes(route.heading), `${route.locale} hero heading is missing`);
  assert(html.includes(`href="${new URL('/signup', appUrl)}"`), `${route.locale} signup link is wrong`);
  assert(html.includes(`href="${new URL('/login', appUrl)}"`), `${route.locale} login link is wrong`);
  assert(html.includes(`href="${new URL(route.path, siteUrl)}"`), `${route.locale} canonical link is wrong`);

  for (const alternate of ['/', '/de/', '/cs/']) {
    assert(html.includes(`href="${new URL(alternate, siteUrl)}"`), `${route.locale} is missing ${alternate} alternate`);
  }

  assert(!/<script[^>]+src=/i.test(html), `${route.locale} unexpectedly ships client JavaScript`);
  assert(!/alt=""[^>]+(?:bookings|register)-preview/i.test(html), `${route.locale} product image needs alt text`);
}

for (const asset of [
  'dist/images/bookings-preview.webp',
  'dist/images/register-preview.webp',
  'dist/images/og-card.png',
  'dist/favicon.svg',
  'dist/robots.txt',
  'dist/sitemap-index.xml',
]) {
  assert(existsSync(asset), `Missing generated asset: ${asset}`);
}

console.log('Marketing smoke tests passed for /, /de/, and /cs/.');
