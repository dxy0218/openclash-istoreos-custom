#!/bin/sh

API_URL="https://api.github.com/repos/MetaCubeX/mihomo/releases/latest"
TMP_JSON="${TMPDIR:-/tmp}/mihomo_latest_release.json"
INPUT_ARCH="$1"

normalize_arch() {
   case "$1" in
      x86_64|amd64) echo "amd64" ;;
      i386|i686|386) echo "386" ;;
      aarch64|arm64) echo "arm64" ;;
      armv7*|arm_cortex-a7*|arm_cortex-a9*) echo "armv7" ;;
      armv6*) echo "armv6" ;;
      armv5*) echo "armv5" ;;
      mipsle*|mipsel*) echo "mipsle-softfloat" ;;
      mips64le*) echo "mips64le" ;;
      mips64*) echo "mips64" ;;
      mips*) echo "mips-softfloat" ;;
      riscv64*) echo "riscv64" ;;
      *) echo "$1" ;;
   esac
}

detect_arch() {
   if [ "$INPUT_ARCH" != "" ] && [ "$INPUT_ARCH" != "0" ]; then
      normalize_arch "$INPUT_ARCH"
      return
   fi

   if [ -x /usr/share/openclash/openclash_hardware_profile.sh ]; then
      normalize_arch "$(/usr/share/openclash/openclash_hardware_profile.sh arch 2>/dev/null)"
      return
   fi

   normalize_arch "$(uname -m 2>/dev/null)"
}

download_json() {
   if command -v curl >/dev/null 2>&1; then
      curl -fsSL -H "User-Agent: OpenClash" "$API_URL" -o "$TMP_JSON"
   elif command -v wget >/dev/null 2>&1; then
      wget -qO "$TMP_JSON" "$API_URL"
   else
      return 1
   fi
}

json_value() {
   sed -n "s/.*\"$1\"[[:space:]]*:[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p" "$TMP_JSON" | head -n 1
}

asset_url_for_arch() {
   local arch="$1"
   local tag="$2"
   local pattern=""

   case "$arch" in
      amd64) pattern="mihomo-linux-amd64-${tag}.gz" ;;
      amd64-compatible) pattern="mihomo-linux-amd64-compatible-${tag}.gz" ;;
      amd64-v1) pattern="mihomo-linux-amd64-v1-${tag}.gz" ;;
      amd64-v2) pattern="mihomo-linux-amd64-v2-${tag}.gz" ;;
      amd64-v3) pattern="mihomo-linux-amd64-v3-${tag}.gz" ;;
      386) pattern="mihomo-linux-386-${tag}.gz" ;;
      arm64) pattern="mihomo-linux-arm64-${tag}.gz" ;;
      armv7) pattern="mihomo-linux-armv7-${tag}.gz" ;;
      armv6) pattern="mihomo-linux-armv6-${tag}.gz" ;;
      armv5) pattern="mihomo-linux-armv5-${tag}.gz" ;;
      mipsle|mipsle-softfloat) pattern="mihomo-linux-mipsle-softfloat-${tag}.gz" ;;
      mipsle-hardfloat) pattern="mihomo-linux-mipsle-hardfloat-${tag}.gz" ;;
      mips|mips-softfloat) pattern="mihomo-linux-mips-softfloat-${tag}.gz" ;;
      mips-hardfloat) pattern="mihomo-linux-mips-hardfloat-${tag}.gz" ;;
      mips64le) pattern="mihomo-linux-mips64le-${tag}.gz" ;;
      mips64) pattern="mihomo-linux-mips64-${tag}.gz" ;;
      riscv64) pattern="mihomo-linux-riscv64-${tag}.gz" ;;
      *) pattern="mihomo-linux-${arch}-${tag}.gz" ;;
   esac

   awk -v asset="$pattern" '
      $0 ~ "\"name\": \"" asset "\"" { found = 1 }
      found && /"browser_download_url":/ {
         gsub(/.*"browser_download_url": "/, "")
         gsub(/".*/, "")
         print
         exit
      }
   ' "$TMP_JSON"
}

download_json || exit 1

TAG="$(json_value tag_name)"
ARCH="$(detect_arch)"
URL="$(asset_url_for_arch "$ARCH" "$TAG")"

if [ -z "$TAG" ] || [ -z "$URL" ]; then
   exit 1
fi

echo "version=${TAG#v}"
echo "tag=$TAG"
echo "arch=$ARCH"
echo "url=$URL"

