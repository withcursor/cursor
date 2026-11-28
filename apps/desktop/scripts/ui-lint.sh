#!/bin/sh
set -eu
bad=$(grep -RInE '#[0-9A-Fa-f]{6}|rgb\(0x(?!0b0b0c|101012|151517|1c1c1f|232327|26262b|3a3a40|ececee|a3a3ab|6f6f78|f97316|2a190c|1a1a1d)' crates --include='*.rs' | grep -v 'ui-kit/src/tokens.rs' || true)
if [ -n "$bad" ]; then echo "$bad"; exit 1; fi
