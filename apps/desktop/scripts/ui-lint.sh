#!/bin/sh
set -eu
ROOT=${UI_LINT_ROOT:-crates}
export UI_LINT_ROOT="$ROOT"
python3 - <<'PYEOF'
import os,pathlib,re,sys
bad=[]
root=pathlib.Path(os.environ.get('UI_LINT_ROOT','crates'))
for f in root.rglob('*.rs'):
    rel=str(f)
    if rel.endswith('ui-kit/src/tokens.rs'):
        continue
    for n,line in enumerate(f.read_text().splitlines(),1):
        if re.search(r'#[0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?\b',line):
            bad.append(f'{f}:{n}: hex colour literal outside tokens.rs')
        if re.search(r'rgb\(\s*0x[0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?\b',line):
            bad.append(f'{f}:{n}: colour literal outside tokens.rs')
        if 'rounded_full' in line:
            bad.append(f'{f}:{n}: fully rounded corners are forbidden')
        if 'tokens::NEEDS' in line and not rel.replace('\\','/').startswith('crates/flotilla-ui-kit/src/'):
            bad.append(f'{f}:{n}: orange token used outside ui-kit Needs components')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
PYEOF
