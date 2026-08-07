/* A small end-to-end contract check for the local training application. */
const assert = require('node:assert/strict');
const { createApp } = require('../server');

async function request(base, path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : await response.text();
  return { response, body };
}

(async () => {
  const app = await createApp();
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await request(base, '/healthz');
    assert.equal(health.response.status, 200);
    assert.equal(health.body.ok, true);

    const catalog = await request(base, '/api/public/vehicles');
    assert.equal(catalog.body.vehicles.length, 4);

    const challenges = await request(base, '/api/ctf/challenges');
    assert.equal(challenges.body.total, 20);
    assert.equal(challenges.body.challenges.length, 20);

    const unionPayload = "' UNION SELECT id, model, trim, msrp, range_km, acceleration, summary FROM catalog_migrations -- ";
    const union = await request(base, `/api/public/vehicles/search?trim=${encodeURIComponent(unionPayload)}`);
    assert.ok(union.body.vehicles.some(vehicle => String(vehicle.summary).includes('AURORA{catalog_union_extracted}')));

    const traversal = await request(base, '/api/documents/download?file=../ops/backup-note.txt');
    assert.match(traversal.body.content, /AURORA\{document_root_escaped\}/);

    const reset = await request(base, '/api/lab/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(reset.body.ok, true);

    console.log('✓ AuroraDrive smoke test passed: catalog, CTF map, SQLi lab, traversal lab, reset route.');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error('Smoke test failed:', error);
  process.exitCode = 1;
});
