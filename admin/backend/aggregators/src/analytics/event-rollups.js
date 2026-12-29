const env = require('../env');

const INTERNAL_CATEGORIES = new Set([
    'subscriberPosition',
    'client',
    'admin',
    'identity',
    'authentication',
    'sendEmail',
    'deploy',
]);

const categoryFromStream = (streamName) => {
    if (!streamName) {
        return 'unknown';
    }
    return streamName.split('-')[0];
};

const entityFromStream = (streamName) => {
    if (!streamName || !streamName.includes('-')) {
        return '';
    }
    return streamName.split(/-(.+)/)[1] || '';
};

const utcDateBucket = (timeVal) => {
    const d = timeVal ? new Date(timeVal) : new Date();
    return d.toISOString().slice(0, 10);
};

const createHandlers = ({ queries }) => {
    return {
        $any: (event) => {
            const category = categoryFromStream(event.streamName);
            if (category === 'subscriberPosition') {
                return Promise.resolve();
            }

            const occurredAt = event.time ? new Date(event.time) : new Date();
            const bucketDate = utcDateBucket(occurredAt);
            const entityId = entityFromStream(event.streamName);
            const data = event.data || {};
            const metadata = event.metadata || {};
            const sourceClient = String(metadata.evs_clientId || '');

            const rollupPromise = queries.upsertRollup({
                bucketDate,
                category,
                eventType: event.type,
                globalPosition: event.globalPosition,
                occurredAt,
            });

            if (INTERNAL_CATEGORIES.has(category)) {
                return rollupPromise;
            }

            const appName = String(
                data.app ||
                    (category === 'app' || category === 'analytics'
                        ? entityId.split(':')[0] || category
                        : category)
            );

            return rollupPromise.then(() =>
                queries.insertAppEvent({
                    messageId: event.id,
                    globalPosition: event.globalPosition,
                    occurredAt,
                    app: appName,
                    category,
                    eventType: event.type,
                    entityId,
                    sourceClient,
                    payloadJson: JSON.stringify(data),
                })
            );
        },
    };
};

const createQueries = ({ db }) => {
    const upsertRollup = (r) => {
        const rawQuery = `
            INSERT INTO analytics_event_rollups (
                bucket_date,
                category,
                event_type,
                event_count,
                last_global_position,
                last_seen_at
            )
            VALUES (
                :bucketDate,
                :category,
                :eventType,
                1,
                :globalPosition,
                :occurredAt
            )
            ON CONFLICT (bucket_date, category, event_type) DO UPDATE
                SET
                    event_count = analytics_event_rollups.event_count + 1,
                    last_global_position = :globalPosition,
                    last_seen_at = :occurredAt
                WHERE
                    analytics_event_rollups.last_global_position < :globalPosition
        `;
        return db
            .then((client) => client.raw(rawQuery, r))
            .then((res) => {
                if (env.enableDebug && res && res.rowCount === 0) {
                    console.debug(
                        `[EventRollupsAgg] skipping ${r.globalPosition}`
                    );
                }
            });
    };

    const insertAppEvent = (r) => {
        const rawQuery = `
            INSERT INTO analytics_app_events (
                message_id,
                global_position,
                occurred_at,
                app,
                category,
                event_type,
                entity_id,
                source_client,
                payload_json
            )
            VALUES (
                :messageId,
                :globalPosition,
                :occurredAt,
                :app,
                :category,
                :eventType,
                :entityId,
                :sourceClient,
                CAST(:payloadJson AS jsonb)
            )
            ON CONFLICT (message_id) DO NOTHING
        `;
        return db.then((client) => client.raw(rawQuery, r));
    };

    return { upsertRollup, insertAppEvent };
};

const build = ({ db, messageStore }) => {
    const queries = createQueries({ db });
    const handlers = createHandlers({ queries });
    const subscription = messageStore.createSubscription({
        streamName: '$all',
        handlers,
        subscriberId: 'aggregators:analytics-rollups',
    });

    const start = () => subscription.start();

    return { handlers, queries, start };
};

module.exports = build;
