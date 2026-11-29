# unblock-49 desktop shell

ROWS: CAPY-227, CAPY-241, CAPY-247, CAPY-248, CAPY-489, CAPY-491.

Measured:
- `cd apps/desktop && pnpm test`: 1 test passed.
- `pnpm -r typecheck`: passed.

The test proves the Electron packaging shape for macOS dmg (Apple Silicon/Intel), Windows x64 and Linux x64/arm64 AppImage/deb/tar.gz plus generic update feed; writes six unsigned Linux fixture artifacts; uses xvfb in the Linux start command; models tray persistence on window close, tabs, multiple windows and split panes; writes logs locally and exports a gzip crash archive; builds open-file argv through an injectable opener; and maps unread mentions to the badge count.

Unverified: real Electron binary startup/packaging, OS code signing, native tray/dock integration and auto-update installation. Signing and live update hosting remain human/vendor work. No paid API used.
