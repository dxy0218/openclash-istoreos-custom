import assert from 'node:assert/strict';
import { buildClashConfig, parseSubscription } from './server.js';

const ss = 'ss://YWVzLTI1Ni1nY206cGFzc0BleGFtcGxlLmNvbTo4Mzg4#Example-SS';
const vmess = `vmess://${Buffer.from(JSON.stringify({
  ps: 'Example-VMess',
  add: 'vmess.example.com',
  port: '443',
  id: '00000000-0000-0000-0000-000000000000',
  aid: '0',
  net: 'ws',
  tls: 'tls',
  host: 'vmess.example.com',
  path: '/ws'
})).toString('base64')}`;
const trojan = 'trojan://secret@trojan.example.com:443?sni=trojan.example.com#Example-Trojan';

const proxies = parseSubscription([ss, vmess, trojan].join('\n'));
assert.equal(proxies.length, 3);
assert.equal(proxies[0].type, 'ss');
assert.equal(proxies[1].type, 'vmess');
assert.equal(proxies[2].type, 'trojan');

const yaml = buildClashConfig(proxies);
assert.match(yaml, /proxy-groups:/);
assert.match(yaml, /DOMAIN-SUFFIX,openai.com,AI/);
assert.match(yaml, /GEOSITE,cn,DIRECT/);

console.log('sub-converter tests passed');

