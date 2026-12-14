.DEFAULT_GOAL := help
TOKEN_ENV_FILE ?= .env

.PHONY: help run test check
help:
	@printf '%s\n' 'Targets: run test check'
run:
	@node --env-file-if-exists="$(TOKEN_ENV_FILE)" get-admin-token.mjs
test:
	node --test get-admin-token.test.mjs
check:
	node --check get-admin-token.mjs
	$(MAKE) test
