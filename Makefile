SHELL := /bin/zsh

APP_NAME ?= routelink
FRONTEND_DIR := frontend
FRONTEND_BUILD_DIR := $(FRONTEND_DIR)/dist

.PHONY: help frontend-install frontend-build backend-build build clean

help:
	@echo "Available targets:"
	@echo "  make frontend-install  - install frontend dependencies with pnpm"
	@echo "  make frontend-build    - build frontend assets"
	@echo "  make backend-build     - build backend binary with embedded frontend dist"
	@echo "  make build             - build frontend and backend together"
	@echo "  make clean             - remove backend binary and frontend dist"

frontend-install:
	cd $(FRONTEND_DIR) && pnpm install

frontend-build:
	cd $(FRONTEND_DIR) && pnpm build

backend-build:
	CGO_ENABLED=0 go build -o $(APP_NAME) .

build: frontend-build backend-build

clean:
	rm -rf $(FRONTEND_BUILD_DIR) $(APP_NAME)
