check:
	cargo fmt --check
	cargo clippy --workspace --all-targets -- -D warnings
	cargo test --workspace
	cargo deny check
	scripts/ui-lint.sh
	scripts/check-bans.sh
	scripts/test-ui-lint.sh
