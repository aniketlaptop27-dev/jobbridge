#!/bin/sh
# Starts the API: database migrations first, demo data if asked for, then the server.
set -e

python -m alembic upgrade head

# SEED_DEMO_DATA=true loads the demo users and jobs, but only into an empty database:
# without --reset the seed leaves existing data alone, so restarts are safe.
if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
    python -m app.seed
fi

# Behind a host's proxy (Render), set FORWARDED_ALLOW_IPS='*' so uvicorn takes the visitor's
# address from X-Forwarded-For. Rate limits are per address and need the real one.
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
