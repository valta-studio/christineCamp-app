const isNetlify = process.env.NETLIFY === 'true';

if (isNetlify && !process.env.APP_URL) {
  throw new Error('APP_URL must be configured for Netlify builds; refusing to emit localhost CTAs.');
}

for (const name of ['APP_URL', 'SITE_URL']) {
  const value = process.env[name];
  if (!value) continue;

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an absolute URL.`);
  }

  if (isNetlify && url.hostname === 'localhost') {
    throw new Error(`${name} cannot point to localhost in a Netlify build.`);
  }
}
