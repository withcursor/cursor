#!/bin/sh
set -eu
python3 - <<'PY'
import pathlib,re,sys
allowed={'0b0b0c','101012','151517','1c1c1f','232327','26262b','3a3a40','ececee','a3a3ab','6f6f78','f97316','2a190c','1a1a1d'}
bad=[]
for f in pathlib.Path('crates').rglob('*.rs'):
    if str(f).endswith('ui-kit/src/tokens.rs'):
        continue
    for n,line in enumerate(f.read_text().splitlines(),1):
        if re.search(r'#[0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?\b',line):
            bad.append(f'{f}:{n}: hex colour literal outside tokens.rs')
        for m in re.finditer(r'rgb\(\s*0x([0-9A-Fa-f]{6})',line):
            if m.group(1).lower() not in allowed:
                bad.append(f'{f}:{n}: off-palette rgb 0x{m.group(1)}')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
PY
