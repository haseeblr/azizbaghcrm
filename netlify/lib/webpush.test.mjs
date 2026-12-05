// Run with: node --test netlify/
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptPayload, vapidAuthHeader } from './webpush.mjs';

test('matches the RFC 8291 Appendix A example byte for byte', () => {
  const out = encryptPayload('When I grow up, I want to be a watermelon',
    { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    { ephemeral: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw' });
  assert.equal(out.subarray(21, 86).toString('base64url'),
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  assert.equal(out.toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('a browser holding the subscription keys can decrypt it', () => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const msg = JSON.stringify({ title: '🧹 Cleaning', body: 'Sweep hall, mop hall' });
  const enc = encryptPayload(msg, { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') });

  // Receiver side of RFC 8291, read straight from the header.
  const salt = enc.subarray(0, 16), idlen = enc[20], asPublic = enc.subarray(21, 21 + idlen), ct = enc.subarray(21 + idlen);
  assert.equal(enc.readUInt32BE(16), 4096);
  const shared = ua.computeSecret(asPublic);
  const prkKey = crypto.createHmac('sha256', auth).update(shared).digest();
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPublic, Buffer.from([1])]);
  const ikm = crypto.createHmac('sha256', prkKey).update(keyInfo).digest();
  const prk = crypto.createHmac('sha256', salt).update(ikm).digest();
  const cek = crypto.createHmac('sha256', prk).update(Buffer.from('Content-Encoding: aes128gcm\0\x01')).digest().subarray(0, 16);
  const nonce = crypto.createHmac('sha256', prk).update(Buffer.from('Content-Encoding: nonce\0\x01')).digest().subarray(0, 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2);
  assert.equal(plain.subarray(0, -1).toString(), msg);
});

test('VAPID header carries a valid ES256 token for the push service origin', () => {
  const kp = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = kp.privateKey.export({ format: 'jwk' });
  const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  const h = vapidAuthHeader('https://web.push.apple.com/QaBc/xyz', { publicKey: pub, privateKey: jwk.d, subject: 'https://ghar.example' }, 1000);
  const [, token, k] = h.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, pub);
  const [hd, cl, sig] = token.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(cl, 'base64url')), { aud: 'https://web.push.apple.com', exp: 1000 + 12 * 3600, sub: 'https://ghar.example' });
  assert.ok(crypto.verify('sha256', Buffer.from(hd + '.' + cl), { key: kp.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
});
