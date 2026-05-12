import { gzipSync } from 'node:zlib';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';

const root = process.cwd();
const pkgName = 'luci-app-openclash';
const version = readFileSync(join(root, 'luci-app-openclash', 'Makefile'), 'utf8')
  .match(/PKG_VERSION:=([^\r\n]+)/)?.[1] || '0.0.0';
const packageVersion = `${version}-custom.1`;
const buildDir = join(root, 'build', 'ipk');
const dataDir = join(buildDir, 'data');
const controlDir = join(buildDir, 'control');
const outDir = join(root, 'dist');
const ipkPath = join(outDir, `${pkgName}_${packageVersion}_all.ipk`);

function clean() {
  rmSync(buildDir, { recursive: true, force: true });
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(controlDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
}

function walk(dir) {
  const entries = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    entries.push(full);
    if (stat.isDirectory()) entries.push(...walk(full));
  }
  return entries;
}

function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of walk(src)) {
    const rel = relative(src, entry);
    const target = join(dest, rel);
    const stat = statSync(entry);
    if (stat.isDirectory()) mkdirSync(target, { recursive: true });
    else {
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(entry, target);
    }
  }
}

function prepareData() {
  copyTree(join(root, 'luci-app-openclash', 'root'), dataDir);
  copyTree(join(root, 'luci-app-openclash', 'luasrc'), join(dataDir, 'usr', 'lib', 'lua', 'luci'));

  for (const dir of [
    'etc/openclash/config',
    'etc/openclash/rule_provider',
    'etc/openclash/proxy_provider',
    'etc/openclash/core',
    'usr/share/openclash/backup/overwrite'
  ]) {
    mkdirSync(join(dataDir, ...dir.split('/')), { recursive: true });
  }

  const backupPairs = [
    ['etc/config/openclash', 'usr/share/openclash/backup/openclash'],
    ['etc/openclash/custom/openclash_custom_rules.list', 'usr/share/openclash/backup/openclash_custom_rules.list'],
    ['etc/openclash/custom/openclash_custom_rules_2.list', 'usr/share/openclash/backup/openclash_custom_rules_2.list'],
    ['etc/openclash/custom/openclash_custom_hosts.list', 'usr/share/openclash/backup/openclash_custom_hosts.list'],
    ['etc/openclash/custom/openclash_custom_fake_filter.list', 'usr/share/openclash/backup/openclash_custom_fake_filter.list'],
    ['etc/openclash/custom/openclash_custom_domain_dns.list', 'usr/share/openclash/backup/openclash_custom_domain_dns.list'],
    ['etc/openclash/custom/openclash_custom_domain_dns_policy.list', 'usr/share/openclash/backup/openclash_custom_domain_dns_policy.list'],
    ['etc/openclash/custom/openclash_custom_proxy_server_dns_policy.list', 'usr/share/openclash/backup/openclash_custom_proxy_server_dns_policy.list'],
    ['etc/openclash/custom/openclash_custom_fallback_filter.yaml', 'usr/share/openclash/backup/openclash_custom_fallback_filter.yaml'],
    ['etc/openclash/custom/openclash_custom_sniffer.yaml', 'usr/share/openclash/backup/openclash_custom_sniffer.yaml'],
    ['etc/openclash/custom/openclash_custom_localnetwork_ipv4.list', 'usr/share/openclash/backup/openclash_custom_localnetwork_ipv4.list'],
    ['etc/openclash/custom/openclash_custom_localnetwork_ipv6.list', 'usr/share/openclash/backup/openclash_custom_localnetwork_ipv6.list'],
    ['etc/openclash/custom/openclash_custom_chnroute_pass.list', 'usr/share/openclash/backup/openclash_custom_chnroute_pass.list'],
    ['etc/openclash/custom/openclash_custom_chnroute6_pass.list', 'usr/share/openclash/backup/openclash_custom_chnroute6_pass.list'],
    ['etc/openclash/custom/openclash_custom_firewall_rules.sh', 'usr/share/openclash/backup/openclash_custom_firewall_rules.sh'],
    ['etc/openclash/custom/openclash_custom_overwrite.sh', 'usr/share/openclash/backup/openclash_custom_overwrite.sh'],
    ['etc/openclash/overwrite/default', 'usr/share/openclash/backup/overwrite/default']
  ];

  for (const [srcRel, dstRel] of backupPairs) {
    const src = join(dataDir, ...srcRel.split('/'));
    const dst = join(dataDir, ...dstRel.split('/'));
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
  }
}

function modeFor(path, isDir) {
  if (isDir) return 0o755;
  const normalized = path.replaceAll('\\', '/').replace(/^\.\//, '');
  if (['preinst', 'postinst', 'prerm', 'postrm'].includes(normalized)) return 0o755;
  if (normalized === 'etc/init.d/openclash') return 0o755;
  if (normalized.startsWith('usr/share/openclash/') && normalized.endsWith('.sh')) return 0o755;
  if (normalized.startsWith('etc/uci-defaults/')) return 0o755;
  return 0o644;
}

function tarString(value, length) {
  const buffer = Buffer.alloc(length);
  buffer.write(value);
  return buffer;
}

function tarOctal(value, length) {
  const text = value.toString(8).padStart(length - 1, '0') + '\0';
  return tarString(text, length);
}

function splitTarName(name) {
  if (Buffer.byteLength(name) <= 100) return { name, prefix: '' };
  const parts = name.split('/');
  for (let i = 1; i < parts.length; i++) {
    const prefix = parts.slice(0, i).join('/');
    const rest = parts.slice(i).join('/');
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(rest) <= 100) {
      return { name: rest, prefix };
    }
  }
  throw new Error(`tar path too long: ${name}`);
}

function tarEntry(name, content, options = {}) {
  const isDir = options.type === '5';
  const body = isDir ? Buffer.alloc(0) : Buffer.from(content || Buffer.alloc(0));
  const header = Buffer.alloc(512);
  const cleanName = name.replaceAll(sep, '/').replace(/^\/+/, '');
  const tarName = cleanName.startsWith('./') ? cleanName : `./${cleanName}`;
  const split = splitTarName(tarName);

  tarString(split.name, 100).copy(header, 0);
  tarOctal(options.mode ?? modeFor(tarName, isDir), 8).copy(header, 100);
  tarOctal(0, 8).copy(header, 108);
  tarOctal(0, 8).copy(header, 116);
  tarOctal(body.length, 12).copy(header, 124);
  tarOctal(Math.floor(Date.now() / 1000), 12).copy(header, 136);
  Buffer.from('        ').copy(header, 148);
  header[156] = (options.type || '0').charCodeAt(0);
  tarString('ustar', 6).copy(header, 257);
  tarString('00', 2).copy(header, 263);
  tarString('root', 32).copy(header, 265);
  tarString('root', 32).copy(header, 297);
  tarString(split.prefix, 155).copy(header, 345);

  let sum = 0;
  for (const byte of header) sum += byte;
  tarOctal(sum, 8).copy(header, 148);

  const padding = Buffer.alloc((512 - (body.length % 512)) % 512);
  return Buffer.concat([header, body, padding]);
}

function makeTarGz(baseDir, includeDot = false) {
  const chunks = [];
  if (includeDot) chunks.push(tarEntry('./', null, { type: '5', mode: 0o755 }));

  const entries = walk(baseDir).sort();
  for (const entry of entries) {
    const rel = relative(baseDir, entry).replaceAll(sep, '/');
    const stat = statSync(entry);
    const name = stat.isDirectory() ? `${rel}/` : rel;
    if (stat.isDirectory()) chunks.push(tarEntry(name, null, { type: '5', mode: modeFor(name, true) }));
    else chunks.push(tarEntry(name, readFileSync(entry), { mode: modeFor(name, false) }));
  }

  chunks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(chunks), { level: 9 });
}

function writeControl() {
  const dataSize = walk(dataDir)
    .filter((entry) => statSync(entry).isFile())
    .reduce((sum, entry) => sum + statSync(entry).size, 0);
  const installedSize = Math.ceil(dataSize / 1024);

  writeFileSync(join(controlDir, 'control'), [
    `Package: ${pkgName}`,
    `Version: ${packageVersion}`,
    'Architecture: all',
    'Maintainer: dxy0218',
    'Section: luci',
    'Priority: optional',
    'Depends: dnsmasq-full, bash, curl, ca-bundle, ip-full, ruby, ruby-yaml, kmod-tun, unzip',
    `Installed-Size: ${installedSize}`,
    'Description: Customized LuCI support for OpenClash with enhanced routing and Mihomo kernel support.',
    ''
  ].join('\n'));

  writeFileSync(join(controlDir, 'preinst'), [
    '#!/bin/sh',
    'if [ -f "/etc/config/openclash" ] && [ ! -f "/tmp/openclash.bak" ]; then',
    '  cp -f "/etc/config/openclash" "/tmp/openclash.bak" >/dev/null 2>&1',
    '  cp -rf "/etc/openclash" "/tmp/openclash" >/dev/null 2>&1',
    '  cp -rf "/usr/share/openclash/ui" "/tmp/openclash_ui" >/dev/null 2>&1',
    '  cp -rf "/www/luci-static/resources/openclash/pac" "/tmp/pac" >/dev/null 2>&1',
    'fi',
    'exit 0',
    ''
  ].join('\n'));

  writeFileSync(join(controlDir, 'postinst'), '#!/bin/sh\nexit 0\n');
  writeFileSync(join(controlDir, 'prerm'), '#!/bin/sh\n[ -n "$(pidof clash)" ] && /etc/init.d/openclash stop 2>/dev/null\nexit 0\n');
}

function arMember(name, content) {
  const data = Buffer.from(content);
  const header = Buffer.alloc(60, ' ');
  header.write(name.endsWith('/') ? name : `${name}/`, 0, 'ascii');
  header.write(String(Math.floor(Date.now() / 1000)), 16, 'ascii');
  header.write('0', 28, 'ascii');
  header.write('0', 34, 'ascii');
  header.write('100644', 40, 'ascii');
  header.write(String(data.length), 48, 'ascii');
  header.write('`\n', 58, 'ascii');
  return Buffer.concat([header, data, data.length % 2 ? Buffer.from('\n') : Buffer.alloc(0)]);
}

function buildIpk() {
  const controlTar = makeTarGz(controlDir);
  const dataTar = makeTarGz(dataDir, true);
  writeFileSync(join(buildDir, 'control.tar.gz'), controlTar);
  writeFileSync(join(buildDir, 'data.tar.gz'), dataTar);
  const ipk = Buffer.concat([
    Buffer.from('!<arch>\n'),
    arMember('debian-binary', Buffer.from('2.0\n')),
    arMember('control.tar.gz', controlTar),
    arMember('data.tar.gz', dataTar)
  ]);
  writeFileSync(ipkPath, ipk);
}

clean();
prepareData();
writeControl();
buildIpk();

console.log(ipkPath);
