import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AddressesService } from '../src/addresses/addresses.service';

/** Minimal chainable drizzle mock. `rows` is what select resolves to. */
function makeDb(rows: any[], capture?: { where?: unknown[] }) {
  const chain: any = {
    select: () => chain,
    from: () => chain,
    where: (w: unknown) => {
      capture?.where?.push(w);
      return chain;
    },
    limit: () => chain,
    orderBy: () => chain,
    then: (resolve: (v: any[]) => void) => resolve(rows), // awaitable
    insert: () => chain,
    update: () => chain,
    set: () => chain,
    returning: () => Promise.resolve(rows),
    delete: () => chain,
    transaction: async (fn: (tx: any) => Promise<any>) => fn(makeDb(rows, capture)),
  };
  // make `await chain` work
  chain[Symbol.toStringTag] = 'MockChain';
  return { db: chain };
}

test('address ownership: findOne returns NotFound for non-owned/unknown id', async () => {
  const svc = new AddressesService(makeDb([]) as any);
  await assert.rejects(() => svc.findOne('customer-1', 'addr-x'), /Address not found/);
});

test('address ownership: findOne returns row scoped to customer', async () => {
  const row = { id: 'a1', customerId: 'customer-1', addressLine1: '1 St', city: 'X' };
  const svc = new AddressesService(makeDb([row]) as any);
  const found = await svc.findOne('customer-1', 'a1');
  assert.equal(found.id, 'a1');
});

test('address ownership: update on non-owned id rejects (findOne scoped query returns none)', async () => {
  const svc = new AddressesService(makeDb([]) as any);
  await assert.rejects(() => svc.update('customer-1', 'other-customer-addr', { city: 'Y' }), /Address not found/);
});

test('address ownership: remove on non-owned id rejects', async () => {
  const svc = new AddressesService(makeDb([]) as any);
  await assert.rejects(() => svc.remove('customer-1', 'other-customer-addr'), /Address not found/);
});

test('address ownership: setDefault on non-owned id rejects', async () => {
  const svc = new AddressesService(makeDb([]) as any);
  await assert.rejects(() => svc.setDefault('customer-1', 'other-customer-addr'), /Address not found/);
});

test('address ownership: list scoped to customer', async () => {
  const captured: { where?: unknown[] } = { where: [] };
  const svc = new AddressesService(makeDb([], captured) as any);
  await svc.listForCustomer('customer-1');
  assert.ok((captured.where?.length ?? 0) >= 1, 'query filtered by customer');
});
