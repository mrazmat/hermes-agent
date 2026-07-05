/**
 * Regression tests for the WhatsApp bridge /qr endpoint state.
 *
 * The bridge retains the latest pairing QR in `currentQr` (set on the Baileys
 * `connection.update` qr event, cleared once connected) so a remote admin can
 * render it via `GET /qr` instead of scraping the terminal.
 *
 * These tests exercise the qr-state transitions + the /qr response shape in
 * isolation — they do NOT require a live WhatsApp socket (importing bridge.js
 * would trigger Baileys / express side effects), mirroring bridge.sendqueue.test.mjs.
 */

import { strict as assert } from 'node:assert';

// Replicate the currentQr state machine + /qr handler from bridge.js.
function createQrState() {
  let currentQr = null;
  let connectionState = 'disconnected';
  return {
    onConnectionUpdate({ connection, qr }) {
      if (qr) currentQr = qr;
      if (connection === 'open') { connectionState = 'connected'; currentQr = null; }
      if (connection === 'close') connectionState = 'disconnected';
    },
    // mirrors app.get('/qr')
    qrResponse() { return { qr: currentQr, status: connectionState }; },
  };
}

// -- QR retained while unpaired --------------------------------------
{
  const s = createQrState();
  s.onConnectionUpdate({ qr: 'QR-PAYLOAD-1' });
  assert.deepStrictEqual(
    s.qrResponse(),
    { qr: 'QR-PAYLOAD-1', status: 'disconnected' },
    'qr retained + status disconnected before pairing',
  );
  console.log('  ✓ QR retained while unpaired');
}

// -- QR cleared once connected ---------------------------------------
{
  const s = createQrState();
  s.onConnectionUpdate({ qr: 'QR-PAYLOAD-1' });
  s.onConnectionUpdate({ connection: 'open' });
  assert.deepStrictEqual(
    s.qrResponse(),
    { qr: null, status: 'connected' },
    'qr cleared + status connected after pairing',
  );
  console.log('  ✓ QR cleared once connected');
}

// -- latest QR wins (refresh) ----------------------------------------
{
  const s = createQrState();
  s.onConnectionUpdate({ qr: 'QR-1' });
  s.onConnectionUpdate({ qr: 'QR-2' });
  assert.equal(s.qrResponse().qr, 'QR-2', 'latest QR overwrites the previous');
  console.log('  ✓ latest QR wins on refresh');
}

// -- null QR before any emit -----------------------------------------
{
  const s = createQrState();
  assert.deepStrictEqual(
    s.qrResponse(),
    { qr: null, status: 'disconnected' },
    'no qr before any emit',
  );
  console.log('  ✓ null QR before any emit');
}

// -- QR survives a pre-scan connection drop (close), status resets ---
{
  const s = createQrState();
  s.onConnectionUpdate({ qr: 'QR-1' });
  s.onConnectionUpdate({ connection: 'close' });
  assert.deepStrictEqual(
    s.qrResponse(),
    { qr: 'QR-1', status: 'disconnected' },
    'qr survives a close (superseded by the next qr-emit or open); status back to disconnected',
  );
  console.log('  ✓ QR survives a close, status resets');
}

console.log('✓ bridge /qr state tests passed');
