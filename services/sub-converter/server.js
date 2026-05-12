import http from 'node:http';
import { Buffer } from 'node:buffer';

const PORT = Number(process.env.PORT || 8787);
const USER_AGENT = 'OpenClash-SubConverter/0.1';

const RULES = [
  'DOMAIN-SUFFIX,openai.com,AI',
  'DOMAIN-SUFFIX,chatgpt.com,AI',
  'DOMAIN-SUFFIX,anthropic.com,AI',
  'DOMAIN-SUFFIX,claude.ai,AI',
  'DOMAIN-SUFFIX,perplexity.ai,AI',
  'DOMAIN-SUFFIX,gemini.google.com,AI',
  'GEOSITE,netflix,Streaming',
  'GEOSITE,disney,Streaming',
  'GEOSITE,youtube,Streaming',
  'GEOSITE,bilibili,DIRECT',
  'GEOSITE,cn,DIRECT',
  'GEOIP,private,DIRECT,no-resolve',
  'GEOIP,cn,DIRECT,no-resolve',
  'MATCH,Final'
];

export function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function safeName(name, fallback) {
  const cleaned = decodeURIComponent(name || '').trim();
  return cleaned || fallback;
}

function parseQueryHash(url) {
  const out = {};
  for (const [key, value] of url.searchParams.entries()) {
    out[key] = value;
  }
  if (url.hash) {
    out.name = safeName(url.hash.slice(1), out.name);
  }
  return out;
}

function parseSip002(line, index) {
  const url = new URL(line);
  const decoded = line.includes('@')
    ? url.username
    : decodeBase64Url(url.host + url.pathname.replace('/', ''));
  const [method, passwordAndHost] = decoded.split(':');
  const [password, hostPort] = (passwordAndHost || '').split('@');
  const [server, port] = (hostPort || `${url.hostname}:${url.port}`).split(':');
  return {
    name: safeName(url.hash.slice(1), `SS ${index}`),
    type: 'ss',
    server,
    port: Number(port || url.port || 443),
    cipher: method,
    password
  };
}

function parseSsr(line, index) {
  const raw = decodeBase64Url(line.replace('ssr://', ''));
  const [main, query = ''] = raw.split('/?');
  const [server, port, protocol, method, obfs, password64] = main.split(':');
  const params = new URLSearchParams(query);
  return {
    name: safeName(decodeBase64Url(params.get('remarks') || ''), `SSR ${index}`),
    type: 'ssr',
    server,
    port: Number(port),
    cipher: method,
    password: decodeBase64Url(password64 || ''),
    protocol,
    obfs,
    'protocol-param': decodeBase64Url(params.get('protoparam') || ''),
    'obfs-param': decodeBase64Url(params.get('obfsparam') || '')
  };
}

function parseJsonProxy(line, index) {
  const json = JSON.parse(decodeBase64Url(line.replace('vmess://', '')));
  return {
    name: safeName(json.ps, `VMess ${index}`),
    type: 'vmess',
    server: json.add,
    port: Number(json.port),
    uuid: json.id,
    alterId: Number(json.aid || 0),
    cipher: json.scy || 'auto',
    tls: json.tls === 'tls',
    network: json.net || 'tcp',
    servername: json.sni || json.host || undefined,
    'ws-opts': json.net === 'ws' ? { path: json.path || '/', headers: { Host: json.host || json.add } } : undefined
  };
}

function parseUrlProxy(line, index) {
  const url = new URL(line);
  const protocol = url.protocol.slice(0, -1);
  const query = parseQueryHash(url);
  const base = {
    name: safeName(query.name, `${protocol.toUpperCase()} ${index}`),
    type: protocol,
    server: url.hostname,
    port: Number(url.port || 443)
  };

  if (protocol === 'trojan') base.password = decodeURIComponent(url.username);
  if (protocol === 'vless') base.uuid = decodeURIComponent(url.username);
  if (protocol === 'hysteria2' || protocol === 'hy2') {
    base.type = 'hysteria2';
    base.password = decodeURIComponent(url.username);
  }
  if (protocol === 'tuic') {
    const [uuid, password] = decodeURIComponent(url.username).split(':');
    base.uuid = uuid;
    base.password = password;
  }
  if (protocol === 'anytls') base.password = decodeURIComponent(url.username);

  if (query.sni) base.sni = query.sni;
  if (query.security === 'tls' || query.tls === '1') base.tls = true;
  if (query.flow) base.flow = query.flow;
  if (query['skip-cert-verify'] === 'true') base['skip-cert-verify'] = true;
  return base;
}

export function parseSubscription(text) {
  const maybeDecoded = text.includes('://') ? text : decodeBase64Url(text.trim());
  return maybeDecoded
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      if (line.startsWith('ss://')) return parseSip002(line, index + 1);
      if (line.startsWith('ssr://')) return parseSsr(line, index + 1);
      if (line.startsWith('vmess://')) return parseJsonProxy(line, index + 1);
      if (/^(trojan|vless|hysteria2|hy2|tuic|anytls):\/\//.test(line)) return parseUrlProxy(line, index + 1);
      return null;
    })
    .filter(Boolean);
}

function yamlScalar(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(String(value));
}

function yamlObject(object, indent = 0) {
  const pad = ' '.repeat(indent);
  const lines = [];
  for (const [key, value] of Object.entries(object)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      lines.push(`${pad}${key}: [${value.map(yamlScalar).join(', ')}]`);
    } else if (value && typeof value === 'object') {
      lines.push(`${pad}${key}:`);
      lines.push(yamlObject(value, indent + 2));
    } else {
      lines.push(`${pad}${key}: ${yamlScalar(value)}`);
    }
  }
  return lines.join('\n');
}

export function buildClashConfig(proxies) {
  const proxyNames = proxies.map((proxy) => proxy.name);
  const selectable = [...proxyNames, 'DIRECT'];
  const groups = [
    { name: 'PROXY', type: 'select', proxies: selectable },
    { name: 'AI', type: 'select', proxies: ['PROXY', 'Fallback', ...proxyNames, 'DIRECT'] },
    { name: 'Streaming', type: 'select', proxies: ['PROXY', 'Fallback', ...proxyNames, 'DIRECT'] },
    { name: 'Fallback', type: 'fallback', proxies: proxyNames, url: 'http://www.gstatic.com/generate_204', interval: 300 },
    { name: 'Mainland', type: 'select', proxies: ['DIRECT', 'PROXY'] },
    { name: 'Final', type: 'select', proxies: ['PROXY', 'DIRECT'] }
  ];

  return [
    'mixed-port: 7890',
    'allow-lan: true',
    'mode: rule',
    'log-level: info',
    'find-process-mode: off',
    'proxies:',
    ...proxies.map((proxy) => `  - ${yamlObject(proxy, 4).trimStart()}`),
    'proxy-groups:',
    ...groups.map((group) => `  - ${yamlObject(group, 4).trimStart()}`),
    'rules:',
    ...RULES.map((rule) => `  - ${rule}`),
    ''
  ].join('\n');
}

async function fetchText(url) {
  const response = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
  if (!response.ok) throw new Error(`fetch failed: ${response.status}`);
  return response.text();
}

async function handleSub(requestUrl, response) {
  const source = requestUrl.searchParams.get('url');
  if (!source) {
    response.writeHead(400);
    response.end('missing url parameter');
    return;
  }

  const text = await fetchText(source);
  if (/^\s*(mixed-port|proxies|proxy-groups|rules):/m.test(text)) {
    response.writeHead(200, { 'content-type': 'text/yaml; charset=utf-8' });
    response.end(text);
    return;
  }

  const proxies = parseSubscription(text);
  response.writeHead(200, { 'content-type': 'text/yaml; charset=utf-8' });
  response.end(buildClashConfig(proxies));
}

export function createServer() {
  return http.createServer(async (request, response) => {
    try {
      const requestUrl = new URL(request.url, `http://${request.headers.host}`);
      if (requestUrl.pathname === '/health') {
        response.end('ok');
      } else if (requestUrl.pathname === '/sub') {
        await handleSub(requestUrl, response);
      } else if (requestUrl.pathname === '/template/openclash-plus.ini') {
        response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('[custom]\n; served by openclash-sub-converter\n');
      } else {
        response.writeHead(404);
        response.end('not found');
      }
    } catch (error) {
      response.writeHead(500);
      response.end(error.message);
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  createServer().listen(PORT, () => {
    console.log(`openclash-sub-converter listening on :${PORT}`);
  });
}

