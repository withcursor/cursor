#!/usr/bin/env python3
import re,sys
from pathlib import Path
rows=[]
for line in Path('docs/plan/PARITY-NATIVE.md').read_text().splitlines():
 m=re.match(r'\| (NATIVE-\d{3}) \|',line)
 if m: rows.append(m.group(1))
seen={r:0 for r in rows}
for f in Path('docs/plan/handoffs').glob('native-*.md'):
 for line in f.read_text().splitlines():
  if line.startswith('ROWS:'):
   for r in re.findall(r'NATIVE-\d{3}',line):
    if r in seen: seen[r]+=1
bad=[f'{r}:{n}' for r,n in seen.items() if n!=1]
if bad:
 print('NATIVE ledger check failed:',', '.join(bad));sys.exit(1)
print(f'NATIVE: {len(rows)} rows covered exactly once')
