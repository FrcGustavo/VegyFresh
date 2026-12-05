ROOT := $(abspath $(dir $(lastword $(MAKEFILE_LIST)))/../..)
LANDING_PORT ?= 4175

.PHONY: build check dev preview docker-build start

build:
	corepack pnpm run build

check:
	corepack pnpm run lint
	corepack pnpm run build
	corepack pnpm run check-types
	corepack pnpm test

dev:
	corepack pnpm run dev

preview: build
	python3 -m http.server $(LANDING_PORT) --bind 127.0.0.1 --directory dist

docker-build:
	docker build -f "$(ROOT)/apps/landing/Dockerfile" --build-arg VEGYFRESH_WHATSAPP_URL -t vegyfresh-landing "$(ROOT)"

start:
	docker run --rm -p 127.0.0.1:$(LANDING_PORT):8080 vegyfresh-landing
