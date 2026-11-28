#!/bin/sh
set -eu
ROOT=${UI_LINT_ROOT:-crates}
export UI_LINT_ROOT="$ROOT"
python3 - <<'PYEOF'
import os,pathlib,re,sys
bad=[]
root=pathlib.Path(os.environ.get('UI_LINT_ROOT','crates'))
color_call=re.compile(r'\b(?:rgb|rgba|hsl|hsla)\s*\(\s*0x([0-9A-Fa-f_]+)(?:_[A-Za-z0-9]+)?',re.S)
hex_string=re.compile(r'#[0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?\b')
for f in root.rglob('*.rs'):
    rel=str(f)
    text=f.read_text()
    scan=text
    if rel.endswith('ui-kit/src/tokens.rs'):
        continue
    if rel.endswith('ui-kit/src/lib.rs'):
        start=scan.find('pub fn needs_bar')
        end=scan.find('\npub fn input_shell', start)
        if start >= 0 and end > start:
            scan=scan[:start]+scan[end:]
        test_start=scan.find('\n#[cfg(test)]')
        if test_start >= 0:
            scan=scan[:test_start]
    lines=text.splitlines()
    scan_lines=scan.splitlines()
    for n,line in enumerate(scan_lines,1):
        if hex_string.search(line):
            bad.append(f'{f}:{n}: hex colour literal outside tokens.rs')
        if 'rounded_full' in line:
            bad.append(f'{f}:{n}: fully rounded corners are forbidden')
        if 'NEEDS' in line:
            bad.append(f'{f}:{n}: orange token used outside ui-kit Needs components')
    for m in color_call.finditer(scan):
        digits=m.group(1).replace('_','')
        if len(digits) in (6,8):
            line=scan.count('\n',0,m.start())+1
            bad.append(f'{f}:{line}: colour literal outside tokens.rs')
if bad:
    print('\n'.join(bad))
    sys.exit(1)
PYEOF
