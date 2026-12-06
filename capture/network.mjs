export const origin = 'https://vracing.vercel.app';
const guard = /^\/api\/(?:agents\/submits\/[a-f0-9]{64}|bots\/production\/[a-f0-9]{64}\/[a-f0-9]{64}\/\d+)\/guard(?:\/[a-f0-9]{64}\/bot\.wasm)?$/;
export function allowed(method, url) {
  const {origin: host, hostname, pathname, searchParams} = new URL(url);
  if (method !== 'GET') return false;
  // Read-only static media (trailer, onboarding manifests) lives in the project's Vercel blob store.
  if (/^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/.test(hostname)) return true;
  if (host !== origin) return false;
  if ([...searchParams.keys()].some(key => !['_rsc','v','dpl','track','circuit'].includes(key))) return false;
  return ['/', '/race','/api/bots/race','/api/bots/lap-times'].includes(pathname) ||
    guard.test(pathname) || /^\/(?:_next\/static|assets|bots|garage-brand)\//.test(pathname) ||
    /\.(?:png|webp|jpg|ico|svg|woff2|glb|ktx2|ogg|mp3|hdr)$/.test(pathname) && !pathname.startsWith('/api/');
}
