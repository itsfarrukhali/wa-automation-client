import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const { inboxRows } = await load('../src/lib/inbox-view.ts');
const { getDateKeyInTimezone } = await load('../src/lib/timezone.ts');
const row = (id, time) => ({ customer: { _id: id }, lastMessageAt: time });
const page = (conversations, pins = []) => ({ conversations, pinnedCustomerIds: pins });

test('pinned old chats stay first while unpinned conversations reorder by new activity', () => {
  const old = row('pinned', '2026-01-01'), recent = row('recent', '2026-05-01'), newest = row('newest', '2026-06-01');
  assert.deepEqual(inboxRows([page([recent, old]), page([newest], [])]).map(r => r.customer._id), ['newest', 'recent', 'pinned']);
  assert.deepEqual(inboxRows([page([recent, old], ['pinned']), page([newest])]).map(r => r.customer._id), ['pinned', 'newest', 'recent']);
});
test('page-boundary duplicates do not render twice and latest first-page pin state wins', () => {
  const first = row('a', '2026-06-01');
  const rows = inboxRows([page([first], ['b']), page([row('a', '2026-05-01'), row('b', '2026-01-01')])]);
  assert.equal(rows.length, 2); assert.equal(rows[1], first); assert.equal(rows[0].customer._id, 'b');
});
test('pin order is stable and an empty result renders no stale rows', () => {
  const items = [row('a', '2026-06-01'), row('b', '2026-01-01'), row('c', '2026-02-01')];
  assert.deepEqual(inboxRows([page(items, ['c', 'b', 'a'])]).map(r => r.customer._id), ['c', 'b', 'a']);
  assert.deepEqual(inboxRows([]), []);
});
test('calendar labels use business timezone across UTC midnight and DST', () => {
  assert.equal(getDateKeyInTimezone(new Date('2026-06-30T19:00:00Z'), 'Asia/Karachi'), '2026-07-01');
  assert.equal(getDateKeyInTimezone(new Date('2026-03-09T03:59:59Z'), 'America/New_York'), '2026-03-08');
  assert.equal(getDateKeyInTimezone(new Date('2026-03-09T04:00:00Z'), 'America/New_York'), '2026-03-09');
});
