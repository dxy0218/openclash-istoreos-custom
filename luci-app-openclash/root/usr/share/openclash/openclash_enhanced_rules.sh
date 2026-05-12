#!/bin/sh

SRC="/etc/openclash/custom/openclash_enhanced_rules.yaml"
DST="/etc/openclash/custom/openclash_custom_rules_2.list"

if [ ! -f "$SRC" ]; then
   echo "missing preset: $SRC" >&2
   exit 1
fi

cp "$SRC" "$DST" || exit 1

if command -v uci >/dev/null 2>&1; then
   uci set openclash.config.enable_custom_clash_rules='1'
   uci commit openclash
fi

echo "Enhanced OpenClash rules installed to $DST"

