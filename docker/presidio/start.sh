#!/bin/sh
# Write the Presidio configuration for the languages chosen at start, then run
# the analyzer. An unknown language code stops the container (non-zero exit).
set -eu

python /app/conf-edulog/configure_languages.py configure "${PRESIDIO_LANGUAGES:-zh,en}"
# Same command as the upstream entrypoint.sh without the `poetry run` wrapper
# (Poetry uses no virtualenv in this image and is removed at build time).
#
# --no-control-socket: gunicorn 25.1.0 (pinned by the base image) starts its
# control-socket thread before forking the first worker. When the fork lands
# while that thread is writing its log line, the worker can deadlock before it
# boots, and the analyzer never answers /health. gunicorn 25.2.0 moved the
# thread after the first fork; EduLog does not use the control socket, so it is
# turned off rather than relying on that ordering.
cd /app
exec gunicorn --no-control-socket -w "${WORKERS:-1}" -b "0.0.0.0:${PORT:-3000}" "app:create_app()"
