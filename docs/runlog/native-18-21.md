# native-18/19/20/21 runlog

Measured on this VM, software GPU.

```text
$ flotilla-desktop doctor
display=:0 wayland=missing xdg_runtime=missing software_vulkan=true
```

```text
$ flotilla-desktop bench
cold_start_ms=unverified-ui event_insert_10k_ms=3 VmRSS: 16904 kB platform=VM-software-GPU
```

```text
$ FLOTILLA_PACKAGE_DEBUG=1 apps/desktop/scripts/package.sh /tmp/flotilla-dist-final
exit 0
/tmp/flotilla-dist-final/flotilla-linux-x86_64.tar.gz
```

Accessibility implementation evidence: primary navigation uses AccessKit button roles and labels; composer uses a text-input role and label; approval actions expose button labels. Keyboard paths remain j/k/Enter/a/x, command keys, approval numbers, and composer editing. Live screen-reader validation is unverified on this Linux VM.
