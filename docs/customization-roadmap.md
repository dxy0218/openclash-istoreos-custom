# OpenClash Customization Roadmap

This fork keeps the upstream OpenClash package behavior intact and adds new
capabilities in layers so each part can be tested independently.

## Phase 1: compatibility foundation

- Add a self-hosted subscription conversion backend under `services/sub-converter`.
- Add an enhanced rule preset for AI, mainland China direct routing, and major
  streaming services.
- Add a hardware profile probe script for iStoreOS/OpenWrt derivatives.
- Register a local conversion template in `res/sub_ini.list`.
- Support official latest Mihomo/Meta kernel downloads from
  `MetaCubeX/mihomo` releases, with OpenClash's bundled core source still
  available by setting `meta_core_source` to `openclash`.

## Protocol targets

Subscription input:

- Native Clash/Mihomo YAML
- Shadowsocks SIP002 links
- SSR links
- VMess links
- VLESS links
- Trojan links
- Hysteria2 links
- TUIC links
- AnyTLS links

Proxy output:

- Clash/Mihomo compatible YAML
- `proxy-groups` built around `PROXY`, `AI`, `Telegram`, `Streaming`,
  `UU-ACCEL`, `Fallback`, and regional selectors
- `rule-providers` for AI, mainland China domains, private/LAN, and streaming
  buckets

## Hardware targets

The package should work across common soft-router platforms:

- x86_64/amd64
- aarch64/arm64
- armv7
- mipsel/mipsle
- riscv64

The first script only reports the recommended profile. Later phases can wire it
into the LuCI update flow and core download selector.
