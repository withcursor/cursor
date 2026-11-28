# Native screenshot recipe

Use Xvfb and force wgpu away from Vulkan onto Mesa GL. On this VM the default Vulkan selection creates a window but the captured pixels are black; disabling Vulkan ICDs produces real captures.

```sh
Xvfb :96 -screen 0 1280x800x24 &
DISPLAY=:96 XDG_RUNTIME_DIR=/tmp/xdg-flotilla WAYLAND_DISPLAY= \
VK_ICD_FILENAMES=/nonexistent VK_DRIVER_FILES=/nonexistent \
FLOTILLA_ROUTE=inbox cargo run -p flotilla-desktop &
import -window root docs/native/qa/inbox.png
```

`apps/desktop/scripts/capture-qa.sh` automates the 13-screen gallery, verifies each PNG has nonzero mean pixels, and writes a deterministic layout dump only when capture fails. Never fabricate a screenshot.
