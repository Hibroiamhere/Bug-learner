const http = require('node:http');
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');

let server;
let base;

test.before(async () => {
  const app = await createApp();
  server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise(resolve => server.close(resolve));
});

test('CTF API returns twenty public objectives without flags', async () => {
  const response = await fetch(`${base}/api/ctf/challenges`);
  const data = await response.json();
  assert.equal(data.total, 20);
  assert.equal(data.challenges.length, 20);
  assert.equal(Object.hasOwn(data.challenges[0], 'flag'), false);
});

test('unknown virtual host receives a distinct response for vhost enumeration', async () => {
  const response = await new Promise((resolve, reject) => {
    const request = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: '/',
      headers: { Host: 'unknown.auroradrive.test' }
    }, result => {
      let body = '';
      result.setEncoding('utf8');
      result.on('data', chunk => { body += chunk; });
      result.on('end', () => resolve({ status: result.statusCode, body }));
    });
    request.on('error', reject);
    request.end();
  });
  assert.equal(response.status, 404);
  assert.match(response.body, /Unknown AuroraDrive virtual host/);
});
