const fs = require('fs');
const path = require('path');

const createLogger = require('./logger');

const createPostgresClient = require('./postgres-client');
const createEventStore = require('../lib/event-store');

const createPingService = require('./api/http/ping');
const createV1HttpService = require('./api/http/v1');

const hasGeneratedProto = () =>
    fs.existsSync(path.join(__dirname, 'gen', 'event-store_pb.js')) &&
    fs.existsSync(path.join(__dirname, 'gen', 'event-store_grpc_pb.js'));

const createConfig = ({ env }) => {
    const logger = createLogger({ env });
    const config = {
        env,
        logger,
    };

    const postgresClient = createPostgresClient({ config });
    const eventStore = createEventStore({ config, db: postgresClient });

    const pingService = createPingService({ config, db: postgresClient });
    const v1HttpService = createV1HttpService({ config, eventStore });

    let v1GrpcService = null;
    if (hasGeneratedProto()) {
        const createV1GrpcService = require('./api/grpc/v1');
        v1GrpcService = createV1GrpcService({ config, eventStore });
    } else {
        logger.info('gRPC proto stubs not generated; starting HTTP API only');
    }

    return {
        ...config,
        pingService,
        v1HttpService,
        v1GrpcService,
    };
};

module.exports = createConfig;
