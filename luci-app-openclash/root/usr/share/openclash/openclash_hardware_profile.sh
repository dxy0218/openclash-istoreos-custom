#!/bin/sh

detect_arch() {
   local arch=""

   if command -v opkg >/dev/null 2>&1; then
      arch="$(opkg print-architecture 2>/dev/null | awk 'NR == 1 {print $2}')"
   fi

   [ -n "$arch" ] || arch="$(uname -m 2>/dev/null)"

   case "$arch" in
      x86_64|amd64)
         echo "amd64"
         ;;
      aarch64|arm64)
         echo "arm64"
         ;;
      armv7*|arm_cortex-a7*|arm_cortex-a9*|arm_cortex-a15*)
         echo "armv7"
         ;;
      armv6*|arm_arm1176jzf-s*)
         echo "armv6"
         ;;
      mipsel*|mips_24kc|mipsle*)
         echo "mipsle"
         ;;
      mips*)
         echo "mips"
         ;;
      riscv64*)
         echo "riscv64"
         ;;
      *)
         echo "unknown"
         ;;
   esac
}

detect_memory_mb() {
   awk '/MemTotal/ {printf "%d\n", $2 / 1024}' /proc/meminfo 2>/dev/null
}

detect_flash_mb() {
   df -m /overlay 2>/dev/null | awk 'NR == 2 {print $2}'
}

recommend_profile() {
   local arch="$1"
   local mem_mb="$2"
   local flash_mb="$3"
   local profile="standard"

   if [ -n "$mem_mb" ] && [ "$mem_mb" -lt 256 ]; then
      profile="low-memory"
   fi

   if [ -n "$flash_mb" ] && [ "$flash_mb" -lt 64 ]; then
      profile="small-flash"
   fi

   case "$arch" in
      mips|mipsle|armv6)
         profile="${profile},legacy-cpu"
         ;;
   esac

   echo "$profile"
}

ARCH_PROFILE="$(detect_arch)"
MEM_MB="$(detect_memory_mb)"
FLASH_MB="$(detect_flash_mb)"
PROFILE="$(recommend_profile "$ARCH_PROFILE" "$MEM_MB" "$FLASH_MB")"

case "$1" in
   arch)
      echo "$ARCH_PROFILE"
      ;;
   profile)
      echo "$PROFILE"
      ;;
   *)
      echo "arch=$ARCH_PROFILE"
      echo "memory_mb=${MEM_MB:-unknown}"
      echo "flash_mb=${FLASH_MB:-unknown}"
      echo "profile=$PROFILE"
      ;;
esac

