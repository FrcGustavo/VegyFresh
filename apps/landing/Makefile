ROOT := $(abspath $(dir $(lastword $(MAKEFILE_LIST)))/../..)
include $(ROOT)/infrastructure/tooling/commands.mk
PNPM := $(TOOLS_COMPOSE) run --build --rm --no-deps -w /repo/apps/landing tools pnpm
LANDING_PORT ?= 4175

.PHONY: build check dev preview docker-build start

build:
	$(PNPM) run build

check:
	$(PNPM) run lint
	$(PNPM) run check-types
	$(PNPM) run test
	$(PNPM) run build

dev:
	corepack pnpm run dev

preview: build
	python3 -m http.server $(LANDING_PORT) --bind 127.0.0.1 --directory dist

docker-build:
	docker build -f "$(ROOT)/apps/landing/Dockerfile" --build-arg VEGYFRESH_WHATSAPP_URL -t vegyfresh-landing "$(ROOT)"

start:
	docker run --rm -p 127.0.0.1:$(LANDING_PORT):8080 vegyfresh-landing
