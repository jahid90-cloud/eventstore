const env = require('../env');

const entityFromStream = (streamName) => {
    if (!streamName || !streamName.includes('-')) {
        return 'unknown';
    }
    return streamName.split(/-(.+)/)[1] || 'unknown';
};

const toIntOrNull = (v) => {
    if (v === undefined || v === null || v === '') {
        return null;
    }
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
};

const createHandlers = ({ queries }) => {
    return {
        $any: (event) => {
            const data = event.data || {};
            const metadata = event.metadata || {};
            const app = String(data.app || entityFromStream(event.streamName));
            const envName = String(data.env || 'unknown');
            const action = String(data.action || event.type || 'unknown');
            const status = String(data.status || '');
            const commit = String(data.commit || '');
            const durationMs = toIntOrNull(data.durationMs ?? data.duration_ms);
            const coldStartMs = toIntOrNull(data.coldStartMs ?? data.cold_start_ms);
            const message = String(data.message || '');
            const sourceClient = String(metadata.evs_clientId || '');
            const occurredAt = event.time ? new Date(event.time) : new Date();

            const record = {
                messageId: event.id,
                globalPosition: event.globalPosition,
                occurredAt,
                app,
                env: envName,
                action,
                eventType: event.type,
                status,
                commit,
                durationMs,
                coldStartMs,
                message,
                sourceClient,
            };

            return queries
                .insertDeployEvent(record)
                .then(() => queries.upsertAppSummary(record));
        },
    };
};

const createQueries = ({ db }) => {
    const insertDeployEvent = (r) => {
        const rawQuery = `
            INSERT INTO analytics_deploy_events (
                message_id,
                global_position,
                occurred_at,
                app,
                env,
                action,
                event_type,
                status,
                commit,
                duration_ms,
                cold_start_ms,
                message,
                source_client
            )
            VALUES (
                :messageId,
                :globalPosition,
                :occurredAt,
                :app,
                :env,
                :action,
                :eventType,
                :status,
                :commit,
                :durationMs,
                :coldStartMs,
                :message,
                :sourceClient
            )
            ON CONFLICT (message_id) DO NOTHING
        `;
        return db.then((client) => client.raw(rawQuery, r));
    };

    const upsertAppSummary = (r) => {
        const actionLower = r.action.toLowerCase();
        const typeLower = String(r.eventType || '').toLowerCase();
        const statusLower = r.status.toLowerCase();

        const isDeploy =
            actionLower === 'deploy' ||
            actionLower === 'promote' ||
            typeLower === 'deploypromoted' ||
            typeLower === 'deploysucceeded' ||
            typeLower === 'deployfailed';
        const isFailed =
            isDeploy && (statusLower === 'failed' || typeLower === 'deployfailed');
        const isRevert = actionLower === 'revert' || typeLower === 'deployreverted';
        const isRollback = actionLower === 'rollback' || typeLower === 'rollbackapplied';
        const isWake = actionLower === 'wake' || typeLower === 'podwoken';
        const isSleep = actionLower === 'sleep' || typeLower === 'podslept';
        const hasColdStart = isWake && r.coldStartMs !== null && r.coldStartMs >= 0;

        const params = {
            app: r.app,
            env: r.env,
            deployInc: isDeploy ? 1 : 0,
            failedInc: isFailed ? 1 : 0,
            revertInc: isRevert ? 1 : 0,
            rollbackInc: isRollback ? 1 : 0,
            wakeInc: isWake ? 1 : 0,
            sleepInc: isSleep ? 1 : 0,
            coldSampleInc: hasColdStart ? 1 : 0,
            coldTotalInc: hasColdStart ? r.coldStartMs : 0,
            lastStatus: r.status || r.action,
            lastCommit: r.commit,
            occurredAt: r.occurredAt,
            globalPosition: r.globalPosition,
        };

        const rawQuery = `
            INSERT INTO analytics_app_summary (
                app,
                env,
                total_deploys,
                failed_deploys,
                reverts,
                rollbacks,
                wakes,
                sleeps,
                cold_start_samples,
                cold_start_total_ms,
                last_status,
                last_commit,
                last_event_at,
                last_global_position
            )
            VALUES (
                :app,
                :env,
                :deployInc,
                :failedInc,
                :revertInc,
                :rollbackInc,
                :wakeInc,
                :sleepInc,
                :coldSampleInc,
                :coldTotalInc,
                :lastStatus,
                :lastCommit,
                :occurredAt,
                :globalPosition
            )
            ON CONFLICT (app, env) DO UPDATE
                SET
                    total_deploys = analytics_app_summary.total_deploys + :deployInc,
                    failed_deploys = analytics_app_summary.failed_deploys + :failedInc,
                    reverts = analytics_app_summary.reverts + :revertInc,
                    rollbacks = analytics_app_summary.rollbacks + :rollbackInc,
                    wakes = analytics_app_summary.wakes + :wakeInc,
                    sleeps = analytics_app_summary.sleeps + :sleepInc,
                    cold_start_samples = analytics_app_summary.cold_start_samples + :coldSampleInc,
                    cold_start_total_ms = analytics_app_summary.cold_start_total_ms + :coldTotalInc,
                    last_status = CASE WHEN :lastStatus <> '' THEN :lastStatus ELSE analytics_app_summary.last_status END,
                    last_commit = CASE WHEN :lastCommit <> '' THEN :lastCommit ELSE analytics_app_summary.last_commit END,
                    last_event_at = :occurredAt,
                    last_global_position = :globalPosition
                WHERE
                    analytics_app_summary.last_global_position < :globalPosition
        `;

        return db
            .then((client) => client.raw(rawQuery, params))
            .then((res) => {
                if (env.enableDebug && res && res.rowCount === 0) {
                    console.debug(
                        `[DeployAnalyticsAgg-${r.messageId}] skipping ${r.globalPosition}`
                    );
                }
            });
    };

    return { insertDeployEvent, upsertAppSummary };
};

const build = ({ db, messageStore }) => {
    const queries = createQueries({ db });
    const handlers = createHandlers({ queries });
    const subscription = messageStore.createSubscription({
        streamName: 'deploy',
        handlers,
        subscriberId: 'aggregators:analytics-deploy',
    });

    const start = () => subscription.start();

    return { handlers, queries, start };
};

module.exports = build;
