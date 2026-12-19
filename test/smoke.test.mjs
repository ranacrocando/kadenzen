import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listDevices } from '@lily-on-eink/core';

test('listDevices includes kobo-sage', () => {
  assert.ok(listDevices().map(d => d.id).includes('kobo-sage'));
});
