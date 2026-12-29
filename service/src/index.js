const createEnv = require('./env');
const createConfig = require('./config');
const createRestServer = require('./express');

const start = () => {
    const env = createEnv();
    const config = createConfig({ env });
    const restServer = createRestServer({ env, config });

    restServer.start();

    if (config.v1GrpcService) {
        const createGrpcServer = require('./grpc');
        const grpcServer = createGrpcServer({ env, config });
        grpcServer.start();
        env.enableGrpcTestRun && setTimeout(() => grpcServer.testRunClient(), 2 * 1000);
    }

    env.enableHttpTestRun && setTimeout(() => restServer.testRunClient(), 2 * 1000);
};

module.exports = {
    start,
};
