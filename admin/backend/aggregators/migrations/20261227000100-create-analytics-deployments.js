exports.up = (knex) => {
    return knex.schema
        .createTable('analytics_deploy_events', (table) => {
            table.string('message_id').primary();
            table.bigInteger('global_position').notNullable().index();
            table.timestamp('occurred_at').notNullable().index();
            table.string('app').notNullable().index();
            table.string('env').notNullable().index();
            table.string('action').notNullable();
            table.string('event_type').notNullable();
            table.string('status').notNullable().defaultTo('');
            table.string('commit').notNullable().defaultTo('');
            table.integer('duration_ms');
            table.integer('cold_start_ms');
            table.text('message').notNullable().defaultTo('');
            table.string('source_client').notNullable().defaultTo('');
        })
        .createTable('analytics_app_summary', (table) => {
            table.string('app').notNullable();
            table.string('env').notNullable();
            table.integer('total_deploys').notNullable().defaultTo(0);
            table.integer('failed_deploys').notNullable().defaultTo(0);
            table.integer('reverts').notNullable().defaultTo(0);
            table.integer('rollbacks').notNullable().defaultTo(0);
            table.integer('wakes').notNullable().defaultTo(0);
            table.integer('sleeps').notNullable().defaultTo(0);
            table.integer('cold_start_samples').notNullable().defaultTo(0);
            table.bigInteger('cold_start_total_ms').notNullable().defaultTo(0);
            table.string('last_status').notNullable().defaultTo('');
            table.string('last_commit').notNullable().defaultTo('');
            table.timestamp('last_event_at');
            table.bigInteger('last_global_position').notNullable().defaultTo(0);
            table.primary(['app', 'env']);
        });
};

exports.down = (knex) => {
    return knex.schema
        .dropTableIfExists('analytics_app_summary')
        .dropTableIfExists('analytics_deploy_events');
};
