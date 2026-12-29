#!/usr/bin/env bash
set -euo pipefail

export PGUSER="${POSTGRES_USER:-postgres}"
MESSAGE_STORE_PASSWORD="${MESSAGE_STORE_PASSWORD:-password}"
VIEWS_DB_PASSWORD="${VIEWS_DB_PASSWORD:-password}"

cd /usr/src/message-db/database
DATABASE_NAME=dev ./install.sh
DATABASE_NAME=prod ./install.sh

psql -v ON_ERROR_STOP=1 --username "$PGUSER" --dbname postgres \
  -v ms_pass="$MESSAGE_STORE_PASSWORD" \
  -v views_pass="$VIEWS_DB_PASSWORD" <<'EOSQL'
ALTER ROLE message_store WITH LOGIN PASSWORD :'ms_pass';
ALTER ROLE message_store SET search_path = message_store, public;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'views') THEN
    CREATE ROLE views WITH LOGIN;
  END IF;
END
$$;
ALTER ROLE views WITH LOGIN PASSWORD :'views_pass';
EOSQL

psql -v ON_ERROR_STOP=1 --username "$PGUSER" --dbname postgres -tc "SELECT 1 FROM pg_database WHERE datname = 'views'" | grep -q 1 \
  || psql -v ON_ERROR_STOP=1 --username "$PGUSER" --dbname postgres -c "CREATE DATABASE views OWNER views;"

for db in dev prod; do
  psql -v ON_ERROR_STOP=1 --username "$PGUSER" --dbname "$db" <<'EOSQL'
GRANT USAGE ON SCHEMA message_store TO message_store;
GRANT SELECT, INSERT, DELETE ON message_store.messages TO message_store;
GRANT USAGE, SELECT ON SEQUENCE message_store.messages_global_position_seq TO message_store;
EOSQL
done
