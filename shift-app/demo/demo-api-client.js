// Demo-only API client. The API owns the guest identity in an HttpOnly cookie;
// no user ID or ownership token is exposed to page JavaScript.
(() => {
  const base = String(window.DEMO_API_BASE_URL || '/api/petrol-demo').replace(/\/$/, '');
  window.demoSessionReady = fetch(base + '/session', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  }).then(async (response) => {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Could not start the demo session.');
    return body.data;
  });

  window.demoRequest = async function (path, options = {}) {
    try {
      await window.demoSessionReady;
      const response = await fetch(base + path, {
        ...options,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...(options.headers || {}),
        },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return { data: null, error: new Error(body.error || 'Demo request failed.') };
      return { data: body.data ?? null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  };
})();
