# native-05 runlog

## native-05 UI-kit worklog

measured:
```text
make -C apps/desktop check
exit 0
scripts/ui-lint.sh
scripts/check-bans.sh
scripts/test-ui-lint.sh
```

Screenshot attempts: Xvfb exposed a `Flotilla UI kit` window twice, but both `import -window root` captures contained only black pixels (measured with ImageMagick `mean: 0`). Together with the native-01 attempt this is the third documented software-GPU capture failure. Per the screenshot recipe, the gallery visual is therefore `unverified (no GPU context)`; no screenshot is fabricated.
