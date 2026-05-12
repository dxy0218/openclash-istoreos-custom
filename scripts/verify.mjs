import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildClashConfig, parseSubscription } from '../services/sub-converter/server.js';

const root = new URL('../', import.meta.url);

function file(path) {
  return readFileSync(new URL(path, root), 'utf8');
}

const links = [
  'ss://aes-256-gcm:pass@example.com:8388#Plain-SS',
  'trojan://secret@trojan.example.com:443?sni=trojan.example.com&alpn=h2,http/1.1#Trojan',
  'vless://00000000-0000-0000-0000-000000000000@vless.example.com:443?security=tls&type=ws&path=%2Fws&host=edge.example.com#VLESS',
  'hysteria2://hy-pass@hy2.example.com:443?sni=hy2.example.com&obfs=salamander&obfs-password=obfs#HY2',
  'tuic://00000000-0000-0000-0000-000000000000:tuic-pass@tuic.example.com:443?sni=tuic.example.com#TUIC',
  'anytls://any-pass@anytls.example.com:443?sni=anytls.example.com#AnyTLS'
];

const proxies = parseSubscription(links.join('\n'));
assert.equal(proxies.length, links.length);
assert.equal(proxies[0].server, 'example.com');
assert.equal(proxies[0].password, 'pass');
assert.equal(proxies[2]['ws-opts'].path, '/ws');
assert.equal(proxies[3].type, 'hysteria2');
assert.equal(proxies[4].type, 'tuic');
assert.equal(proxies[5].type, 'anytls');

const yaml = buildClashConfig(proxies);
assert.match(yaml, /name: "AI"/);
assert.match(yaml, /DOMAIN-SUFFIX,chatgpt.com,AI/);
assert.match(yaml, /GEOSITE,cn,DIRECT/);

const coreScript = file('luci-app-openclash/root/usr/share/openclash/openclash_core.sh');
assert.match(coreScript, /openclash_mihomo_release\.sh/);
assert.match(coreScript, /DOWNLOAD_KIND="mihomo-gzip"/);
assert.match(coreScript, /gzip -dc "\$DOWNLOAD_FILE" > "\$TMP_FILE"/);

const releaseScript = file('luci-app-openclash/root/usr/share/openclash/openclash_mihomo_release.sh');
assert.match(releaseScript, /MetaCubeX\/mihomo\/releases\/latest/);
assert.match(releaseScript, /mihomo-linux-arm64-\$\{tag\}\.gz/);
assert.match(releaseScript, /mihomo-linux-amd64-\$\{tag\}\.gz/);
assert.match(releaseScript, /mihomo-linux-riscv64-\$\{tag\}\.gz/);

console.log('repository verification passed');

