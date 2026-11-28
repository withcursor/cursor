# native-01 spike runlog

Choice: `gpui-component` 0.11.0 from crates.io behind `flotilla-ui-kit`, with exact `gpui-pre`/`gpui-pre-platform` 0.3.14. Evidence measured from crates.io metadata: gpui-component Apache-2.0, gpui-pre Apache-2.0, xim MIT, wgpu/naga MIT OR Apache-2.0. Supply-chain note: gpui-pre is a third-party republish of Zed code, so the facade permits swapping to a pinned official git dependency.

Initial implementation in progress; final pasted command output belongs below before merge.

## Measured output

```text
make -C apps/desktop check
exit 0
advisories ok, bans ok, licenses ok, sources ok
test result: ok. 1 passed; 0 failed
```

Screenshot attempt under Xvfb/software GL: `unverified (import exited 1 before a window capture; needs retry after native-01 branch update)`. Not faked.
