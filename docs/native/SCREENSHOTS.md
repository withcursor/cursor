# Screenshot recipe

Run Linux UI captures under Xvfb with Mesa software rendering:

```sh
xvfb-run -a env WGPU_BACKEND=gl cargo run -p flotilla-desktop
import -window root docs/native/qa/<unit>.png
```

Never fabricate a screenshot. If rendering cannot create a GPU context after three documented attempts, use tests plus a deterministic layout dump and mark the row `no GPU context`.
