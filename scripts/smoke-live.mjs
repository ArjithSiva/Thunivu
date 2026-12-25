// Live-URL post-deploy smoke test for Thunivu
// Usage: npm run smoke:live -- --client=https://your-app.vercel.app --server=https://your-app.onrender.com

function getArg(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length).replace(/\/+$/, '') : null;
}

const clientUrl = getArg('client');
const serverUrl = getArg('server');

if (!clientUrl || !serverUrl) {
  console.error('Usage: npm run smoke:live -- --client=https://... --server=https://...');
  process.exit(1);
}

async function check(label, url, validate) {
  const res = await fetch(url, { redirect: 'follow' });
  await validate(res);
  console.log(`PASS: ${label} (${res.status}) -> ${url}`);
}

try {
  await check('Server health', `${serverUrl}/api/health`, async (res) => {
    if (!res.ok) throw new Error(`Expected 200, got ${res.status}`);
    const body = await res.json();
    if (!body || !body.status) throw new Error('Missing status field in /api/health');
  });

  await check('Client SPA root', `${clientUrl}/`, async (res) => {
    if (!res.ok) throw new Error(`Expected 200, got ${res.status}`);
    const html = await res.text();
    if (!html.includes('Thunivu')) throw new Error('Missing Thunivu title in root HTML');
  });

  await check('Client SPA fallback (/viva)', `${clientUrl}/viva`, async (res) => {
    if (!res.ok) throw new Error(`Expected 200, got ${res.status}`);
    const html = await res.text();
    if (!html.includes('id="root"')) throw new Error('SPA fallback did not return index.html');
  });

  await check('PWA manifest', `${clientUrl}/manifest.webmanifest`, async (res) => {
    if (!res.ok) throw new Error(`Expected 200, got ${res.status}`);
    const manifest = await res.json();
    if (manifest.short_name !== 'Thunivu') throw new Error('Unexpected manifest short_name');
  });

  await check('Service worker file', `${clientUrl}/sw.js`, async (res) => {
    if (!res.ok) throw new Error(`Expected 200, got ${res.status}`);
    const sw = await res.text();
    if (!sw.includes('/api/')) throw new Error('Service worker missing /api/ bypass guard');
  });

  await check('Client /api proxy rewrite', `${clientUrl}/api/health`, async (res) => {
    if (!res.ok) throw new Error(`Expected 200 via Vercel rewrite, got ${res.status}`);
  });

  console.log('\nAll live smoke checks passed.');
} catch (err) {
  console.error(`\nFAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
