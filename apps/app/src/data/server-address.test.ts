import { expect, test } from 'vitest';

import { toServerAddress } from './server-address';

test.each([
  ['https://love.example.com', 'https://love.example.com', false],
  [' HTTPS://Love.Example.com:8443/ ', 'https://love.example.com:8443', false],
  ['http://192.168.1.20:8080', 'http://192.168.1.20:8080', true],
  ['http://10.0.0.5', 'http://10.0.0.5', true],
  ['http://172.31.0.1', 'http://172.31.0.1', true],
  ['http://nas.local:8080', 'http://nas.local:8080', true],
  ['http://localhost:8080', 'http://localhost:8080', true],
  ['https://192.168.1.20', 'https://192.168.1.20', true],
])('%s is an address', (text, url, home) => {
  expect(toServerAddress(text)).toEqual({ url, home });
});

test.each([
  '', 'love.example.com', 'http://love.example.com', 'http://172.32.0.1', 'http://192.169.1.1', 'http://8.8.8.8', 'http://10.0.0.5.example.com', 'http://192.168.1.999',
  'http://nas.local.example.com', 'http://me@192.168.1.20', 'https://', 'https://love', 'https://love.example.com/path', 'ftp://love.example.com', 'http://example.com#.local',
])('%s is refused', (text) => {
  expect(toServerAddress(text)).toBeUndefined();
});
