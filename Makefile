.PHONY: setup db db-stop server web landing check image

# Installs dependencies and prepares the development database.
setup: db
	cd server && mix setup
	cd web && pnpm install --frozen-lockfile

db:
	docker compose -f compose.dev.yaml up -d --wait

db-stop:
	docker compose -f compose.dev.yaml down

# Phoenix on :4000. Run `make web` in a second terminal.
server:
	cd server && mix phx.server

# Vite on :5173, proxying /api and /socket to the server.
web:
	cd web && pnpm dev

# The static landing page on :8090. It has no build step and no dependencies.
landing:
	python3 -m http.server 8090 --bind 127.0.0.1 --directory landing

# The same validations CI runs.
check:
	cd server && mix check
	cd web && pnpm lint && pnpm test && pnpm build

image:
	docker build -t allay .
