ARG POSTGRES_VERSION=16-alpine
FROM docker.io/library/postgres:${POSTGRES_VERSION}

ARG MESSAGE_DB_VERSION=1.3.0
RUN apk add --no-cache bash curl tar \
    && mkdir -p /usr/src \
    && curl -fsSL "https://github.com/message-db/message-db/archive/v${MESSAGE_DB_VERSION}.tar.gz" -o /tmp/message-db.tar.gz \
    && tar -xzf /tmp/message-db.tar.gz -C /usr/src \
    && mv "/usr/src/message-db-${MESSAGE_DB_VERSION}" /usr/src/message-db \
    && rm -f /tmp/message-db.tar.gz \
    && apk del curl

COPY docker-entrypoint-initdb.d/install-db.sh /docker-entrypoint-initdb.d/10-install-db.sh
RUN chmod +x /docker-entrypoint-initdb.d/10-install-db.sh
