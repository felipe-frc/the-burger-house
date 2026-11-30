import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { controlledLoopbackPort, createControlledPaymentGateway } from './storefront-browser-controlled-payment.mjs';

async function listen(server) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port; }
async function stop(server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
function call(port, path, headers = {}, body = '') {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method: 'POST', headers }, res => {
      const chunks = []; res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject); req.end(body);
  });
}

test('gateway accepts only an explicit loopback origin and a bounded numeric port', () => {
  assert.equal(controlledLoopbackPort('http://127.0.0.1:49123'), 49123);
  for (const origin of ['https://127.0.0.1:49123', 'http://localhost:49123', 'http://example.invalid:49123',
    'http://user:password@127.0.0.1:49123', 'http://127.0.0.1:49123/path', 'http://127.0.0.1:49123/?url=x',
    'http://127.0.0.1:49123/#x', 'http://127.0.0.1:0', 'http://127.0.0.1:65536']) assert.throws(() => controlledLoopbackPort(origin));
  for (const port of [0, -1, 65536, 1.5, NaN, '49123', 'https://example.invalid']) assert.throws(() => createControlledPaymentGateway(port, '.'));
});

test('an absolute request target cannot replace the fixed upstream; required order proof is forwarded', async () => {
  const received = [];
  const api = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    received.push({ path: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() });
    res.writeHead(201, { 'Content-Type': 'application/json' }).end('{"controlled":true}');
  });
  const apiPort = await listen(api);
  const gateway = createControlledPaymentGateway(apiPort, '.');
  const port = await listen(gateway);
  try {
    const response = await call(port, 'http://example.invalid/api/checkout/99?controlled=1', {
      'Content-Type': 'application/json', 'X-Order-Access': 'synthetic-order-proof', Host: 'example.invalid', Cookie: 'must-not-forward',
    }, '{"synthetic":true}');
    assert.equal(response.status, 201);
    assert.equal(received.length, 1);
    assert.equal(received[0].path, '/api/checkout/99?controlled=1');
    assert.equal(received[0].method, 'POST');
    assert.equal(received[0].body, '{"synthetic":true}');
    assert.equal(received[0].headers.host, '127.0.0.1:' + apiPort);
    assert.equal(received[0].headers['x-order-access'], 'synthetic-order-proof');
    assert.equal(received[0].headers.cookie, undefined);
  } finally { await stop(gateway); await stop(api); }
});

test('redirect responses are rejected without contacting their destination', async () => {
  let escaped = 0;
  const destination = createServer((_req, res) => { escaped++; res.end('unexpected'); });
  const destinationPort = await listen(destination);
  const api = createServer((_req, res) => res.writeHead(307, { Location: 'http://127.0.0.1:' + destinationPort + '/unexpected' }).end());
  const apiPort = await listen(api);
  const gateway = createControlledPaymentGateway(apiPort, '.');
  const port = await listen(gateway);
  try { assert.equal((await call(port, '/api/orders')).status, 502); assert.equal(escaped, 0); }
  finally { await stop(gateway); await stop(api); await stop(destination); }
});
