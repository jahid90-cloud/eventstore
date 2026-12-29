exports.up = (knex) => {
    return knex.schema
        .createTable('analytics_event_rollups', (table) => {
            table.date('bucket_date').notNullable();
            table.string('category').notNullable();
            table.string('event_type').notNullable();
            table.integer('event_count').notNullable().defaultTo(0);
            table.bigInteger('last_global_position').notNullable().defaultTo(0);
            table.timestamp('last_seen_at');
            table.primary(['bucket_date', 'category', 'event_type']);
        })
        .createTable('analytics_app_events', (table) => {
            table.string('message_id').primary();
            table.bigInteger('global_position').notNullable().index();
            table.timestamp('occurred_at').notNullable().index();
            table.string('app').notNullable().index();
            table.string('category').notNullable().index();
            table.string('event_type').notNullable().index();
            table.string('entity_id').notNullable().defaultTo('');
            table.string('source_client').notNullable().defaultTo('');
            table.jsonb('payload_json').notNullable().defaultTo('{}');
        });
};

exports.down = (knex) => {
    return knex.schema
        .dropTableIfExists('analytics_app_events')
        .dropTableIfExists('analytics_event_rollups');
};
