/* eslint-disable no-console */
// Smoke test for the Upstash REST adapter: PING + a few real commands on a test key.
(async () => {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || '';
  if (!url || !token) {
    console.log('UPSTASH_REDIS_REST_URL/TOKEN not set; skipping.');
    return;
  }
  const calls = [
    ['PING', ['PING']],
    ['SET str', ['SET', 'car-care:smoke:key', 'hello-upstash']],
    ['GET str', ['GET', 'car-care:smoke:key']],
    ['SADD set', ['SADD', 'car-care:smoke:set', 'member1', 'member2']],
    ['SMEMBERS', ['SMEMBERS', 'car-care:smoke:set']],
    ['SREM', ['SREM', 'car-care:smoke:set', 'member1']],
    ['SMEMBERS after srem', ['SMEMBERS', 'car-care:smoke:set']],
    ['INCR counter', ['INCR', 'car-care:smoke:counter']],
    ['SET NX', ['SET', 'car-care:smoke:nxkey', 'v', 'NX', 'EX', 10]],
    ['SET NX again', ['SET', 'car-care:smoke:nxkey', 'v2', 'NX', 'EX', 10]],
    ['EXPIRE', ['EXPIRE', 'car-care:smoke:key', 5]],
    ['GET missing', ['GET', 'car-care:smoke:does-not-exist']],
    ['DEL', ['DEL', 'car-care:smoke:key', 'car-care:smoke:set', 'car-care:smoke:counter', 'car-care:smoke:nxkey']],
  ];
  for (const [label, body] of calls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      console.log(label.padEnd(18), '->', res.status, JSON.stringify(data).slice(0, 160));
    } catch (err) {
      console.log(label.padEnd(18), '-> ERROR', err.message);
    }
  }
})();
