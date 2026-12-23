import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const oneYear = 365 * 24 * 60 * 60;

export function createIdentity(db) {
  // A signed cookie needs no player row until a qualifying match actually ends.
  db.exec('CREATE TABLE IF NOT EXISTS identityKey (singleton INTEGER PRIMARY KEY, secret BLOB NOT NULL) STRICT');
  db.prepare('INSERT OR IGNORE INTO identityKey VALUES (1, ?)').run(randomBytes(32));
  const { secret } = db.prepare('SELECT secret FROM identityKey WHERE singleton = 1').get();

  function signature(payload) {
    return createHmac('sha256', secret).update(payload).digest('base64url');
  }

  function verifiedNonce(cookie, now) {
    const parts = /^(\d{10})\.([\w-]{43})\.([\w-]{43})$/.exec(cookie);
    if (!parts) return;
    const [, expiry, nonce, tag] = parts;
    if (Number(expiry) <= now) return;
    const expected = signature(expiry + '.' + nonce);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(tag))) return nonce;
  }

  return function identify(request, response) {
    const secure = request.socket?.encrypted || request.headers['x-forwarded-proto'] === 'https';
    const prefix = secure ? '__Host-johnpong=' : 'johnpong-local=';
    const cookies = (request.headers.cookie || '').split(/;\s*/);
    const token = cookies.find(cookie => cookie.startsWith(prefix))?.slice(prefix.length);
    const now = Math.floor(Date.now() / 1000);
    let nonce = verifiedNonce(token, now);
    if (!nonce) {
      nonce = randomBytes(32).toString('base64url');
      const payload = (now + oneYear) + '.' + nonce;
      const value = prefix + payload + '.' + signature(payload);
      const attributes = '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + oneYear;
      response.setHeader('Set-Cookie', value + attributes + (secure ? '; Secure' : ''));
    }
    return createHash('sha256').update(nonce).digest('base64url');
  };
}
