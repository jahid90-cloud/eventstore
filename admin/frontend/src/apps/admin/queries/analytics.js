const createAnalyticsQueries = ({ db }) => {
    const analyticsOverview = () => {
        return db.then(async (client) => {
            const [totalsRow] = await client('analytics_event_rollups')
                .select(
                    client.raw('COALESCE(SUM(event_count), 0)::bigint AS total_events'),
                    client.raw('COUNT(DISTINCT category)::int AS active_categories'),
                    client.raw('COUNT(DISTINCT event_type)::int AS active_event_types')
                );

            const [deployTotals] = await client('analytics_app_summary').select(
                client.raw('COALESCE(SUM(total_deploys), 0)::int AS total_deploys'),
                client.raw('COALESCE(SUM(failed_deploys), 0)::int AS failed_deploys'),
                client.raw('COALESCE(SUM(reverts), 0)::int AS reverts'),
                client.raw('COALESCE(SUM(wakes), 0)::int AS wakes'),
                client.raw('COALESCE(SUM(cold_start_samples), 0)::int AS cold_start_samples'),
                client.raw('COALESCE(SUM(cold_start_total_ms), 0)::bigint AS cold_start_total_ms')
            );

            const dailySeries = await client('analytics_event_rollups')
                .select(
                    client.raw("to_char(bucket_date, 'YYYY-MM-DD') AS day"),
                    client.raw('SUM(event_count)::int AS count')
                )
                .whereRaw("bucket_date >= ((NOW() AT TIME ZONE 'UTC')::date - INTERVAL '13 days')")
                .groupBy('bucket_date')
                .orderBy('bucket_date', 'asc');

            const topCategories = await client('analytics_event_rollups')
                .select('category')
                .sum({ count: 'event_count' })
                .max({ lastSeenAt: 'last_seen_at' })
                .groupBy('category')
                .orderBy('count', 'desc')
                .limit(12);

            const topEventTypes = await client('analytics_event_rollups')
                .select('category', 'event_type as eventType')
                .sum({ count: 'event_count' })
                .max({ lastSeenAt: 'last_seen_at' })
                .groupBy('category', 'event_type')
                .orderBy('count', 'desc')
                .limit(15);

            const totalEvents = Number(totalsRow?.total_events || 0);
            const totalDeploys = Number(deployTotals?.total_deploys || 0);
            const failedDeploys = Number(deployTotals?.failed_deploys || 0);
            const coldSamples = Number(deployTotals?.cold_start_samples || 0);
            const coldTotalMs = Number(deployTotals?.cold_start_total_ms || 0);

            const maxDaily = dailySeries.reduce(
                (m, row) => Math.max(m, Number(row.count || 0)),
                1
            );

            return {
                kpis: {
                    totalEvents,
                    activeCategories: Number(totalsRow?.active_categories || 0),
                    activeEventTypes: Number(totalsRow?.active_event_types || 0),
                    totalDeploys,
                    deploySuccessRate:
                        totalDeploys > 0
                            ? Math.round(((totalDeploys - failedDeploys) / totalDeploys) * 100)
                            : null,
                    wakes: Number(deployTotals?.wakes || 0),
                    avgColdStartMs:
                        coldSamples > 0 ? Math.round(coldTotalMs / coldSamples) : null,
                },
                dailySeries: dailySeries.map((r) => ({
                    day: r.day,
                    count: Number(r.count || 0),
                    pct: Math.max(4, Math.round((Number(r.count || 0) / maxDaily) * 100)),
                })),
                topCategories: topCategories.map((r) => ({
                    category: r.category,
                    count: Number(r.count || 0),
                    lastSeenAt: r.lastSeenAt,
                })),
                topEventTypes: topEventTypes.map((r) => ({
                    category: r.category,
                    eventType: r.eventType,
                    count: Number(r.count || 0),
                    lastSeenAt: r.lastSeenAt,
                })),
            };
        });
    };

    const deployAnalytics = ({ app = '', env = '' } = {}) => {
        return db.then(async (client) => {
            const summaryQuery = client('analytics_app_summary').orderBy([
                { column: 'app', order: 'asc' },
                { column: 'env', order: 'asc' },
            ]);
            if (app) summaryQuery.where({ app });
            if (env) summaryQuery.where({ env });
            const summaries = await summaryQuery;

            const eventsQuery = client('analytics_deploy_events')
                .orderBy('global_position', 'desc')
                .limit(100);
            if (app) eventsQuery.where({ app });
            if (env) eventsQuery.where({ env });
            const events = await eventsQuery;

            const appRows = await client('analytics_deploy_events')
                .distinct('app')
                .orderBy('app', 'asc');
            const envRows = await client('analytics_deploy_events')
                .distinct('env')
                .orderBy('env', 'asc');

            let totalDeploys = 0;
            let failedDeploys = 0;
            let reverts = 0;
            let rollbacks = 0;
            let wakes = 0;
            let sleeps = 0;
            let coldSamples = 0;
            let coldTotalMs = 0;

            const formattedSummaries = summaries.map((s) => {
                const td = Number(s.total_deploys || 0);
                const fd = Number(s.failed_deploys || 0);
                const cs = Number(s.cold_start_samples || 0);
                const ct = Number(s.cold_start_total_ms || 0);
                totalDeploys += td;
                failedDeploys += fd;
                reverts += Number(s.reverts || 0);
                rollbacks += Number(s.rollbacks || 0);
                wakes += Number(s.wakes || 0);
                sleeps += Number(s.sleeps || 0);
                coldSamples += cs;
                coldTotalMs += ct;
                return {
                    app: s.app,
                    env: s.env,
                    totalDeploys: td,
                    failedDeploys: fd,
                    successRate: td > 0 ? Math.round(((td - fd) / td) * 100) : null,
                    reverts: Number(s.reverts || 0),
                    rollbacks: Number(s.rollbacks || 0),
                    wakes: Number(s.wakes || 0),
                    sleeps: Number(s.sleeps || 0),
                    avgColdStartMs: cs > 0 ? Math.round(ct / cs) : null,
                    lastStatus: s.last_status,
                    lastCommit: s.last_commit,
                    lastEventAt: s.last_event_at,
                };
            });

            return {
                filters: { app, env },
                apps: appRows.map((r) => r.app),
                envs: envRows.map((r) => r.env),
                kpis: {
                    totalDeploys,
                    failedDeploys,
                    successRate:
                        totalDeploys > 0
                            ? Math.round(((totalDeploys - failedDeploys) / totalDeploys) * 100)
                            : null,
                    reverts,
                    rollbacks,
                    wakes,
                    sleeps,
                    avgColdStartMs:
                        coldSamples > 0 ? Math.round(coldTotalMs / coldSamples) : null,
                },
                summaries: formattedSummaries,
                events: events.map((e) => ({
                    messageId: e.message_id,
                    globalPosition: e.global_position,
                    occurredAt: e.occurred_at,
                    app: e.app,
                    env: e.env,
                    action: e.action,
                    eventType: e.event_type,
                    status: e.status,
                    commit: e.commit,
                    durationMs: e.duration_ms,
                    coldStartMs: e.cold_start_ms,
                    message: e.message,
                    sourceClient: e.source_client,
                })),
            };
        });
    };

    const appAnalytics = ({ app = '', eventType = '' } = {}) => {
        return db.then(async (client) => {
            const perAppQuery = client('analytics_app_events')
                .select('app')
                .count({ count: '*' })
                .countDistinct({ uniqueTypes: 'event_type' })
                .max({ lastSeenAt: 'occurred_at' })
                .groupBy('app')
                .orderBy('count', 'desc');
            if (app) perAppQuery.where({ app });
            if (eventType) perAppQuery.where({ event_type: eventType });
            const perApp = await perAppQuery;

            const topTypesQuery = client('analytics_app_events')
                .select('app', 'category', 'event_type as eventType')
                .count({ count: '*' })
                .max({ lastSeenAt: 'occurred_at' })
                .groupBy('app', 'category', 'event_type')
                .orderBy('count', 'desc')
                .limit(20);
            if (app) topTypesQuery.where({ app });
            if (eventType) topTypesQuery.where({ event_type: eventType });
            const topTypes = await topTypesQuery;

            const recentQuery = client('analytics_app_events')
                .orderBy('global_position', 'desc')
                .limit(100);
            if (app) recentQuery.where({ app });
            if (eventType) recentQuery.where({ event_type: eventType });
            const recent = await recentQuery;

            const appRows = await client('analytics_app_events')
                .distinct('app')
                .orderBy('app', 'asc');
            const typeRows = await client('analytics_app_events')
                .distinct('event_type')
                .orderBy('event_type', 'asc');

            return {
                filters: { app, eventType },
                apps: appRows.map((r) => r.app),
                eventTypes: typeRows.map((r) => r.event_type),
                perApp: perApp.map((r) => ({
                    app: r.app,
                    count: Number(r.count || 0),
                    uniqueTypes: Number(r.uniqueTypes || 0),
                    lastSeenAt: r.lastSeenAt,
                })),
                topTypes: topTypes.map((r) => ({
                    app: r.app,
                    category: r.category,
                    eventType: r.eventType,
                    count: Number(r.count || 0),
                    lastSeenAt: r.lastSeenAt,
                })),
                recent: recent.map((r) => ({
                    messageId: r.message_id,
                    globalPosition: r.global_position,
                    occurredAt: r.occurred_at,
                    app: r.app,
                    category: r.category,
                    eventType: r.event_type,
                    entityId: r.entity_id,
                    sourceClient: r.source_client,
                    payloadText:
                        typeof r.payload_json === 'string'
                            ? r.payload_json
                            : JSON.stringify(r.payload_json || {}),
                })),
            };
        });
    };

    return {
        analyticsOverview,
        deployAnalytics,
        appAnalytics,
    };
};

module.exports = createAnalyticsQueries;
