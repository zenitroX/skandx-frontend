import test from 'node:test';
import assert from 'node:assert/strict';
import { signOutOfThisBrowser } from './signOut.js';

function fakeAuth(respond) {
  const calls = [];
  return {
    calls,
    signOut: async (options) => {
      calls.push(options);
      return respond(options);
    },
  };
}

test('a successful sign-out needs one call', async () => {
  const auth = fakeAuth(async () => ({ error: null }));
  await signOutOfThisBrowser(auth);
  assert.deepEqual(auth.calls, [undefined]);
});

test('a refused server sign-out still removes the local session', async () => {
  const auth = fakeAuth(async (options) =>
    options?.scope === 'local' ? { error: null } : { error: new Error('503') },
  );
  await signOutOfThisBrowser(auth);
  assert.deepEqual(auth.calls, [undefined, { scope: 'local' }]);
});

test('an unreachable server still removes the local session', async () => {
  const auth = fakeAuth(async (options) => {
    if (options?.scope === 'local') return { error: null };
    throw new Error('fetch failed');
  });
  await signOutOfThisBrowser(auth);
  assert.deepEqual(auth.calls, [undefined, { scope: 'local' }]);
});

test('a failed local sign-out is reported', async () => {
  const auth = fakeAuth(async () => ({ error: new Error('storage unavailable') }));
  await assert.rejects(signOutOfThisBrowser(auth), /storage unavailable/);
});
