const createAnalyticsHandlers = ({ queries }) => {
    const handleAnalyticsOverview = (req, res, next) => {
        return queries
            .analyticsOverview()
            .then((data) =>
                res.render('admin/templates/analytics-overview', data)
            )
            .catch(next);
    };

    const handleDeployAnalytics = (req, res, next) => {
        const app = (req.query.app || '').trim();
        const env = (req.query.env || '').trim();
        return queries
            .deployAnalytics({ app, env })
            .then((data) =>
                res.render('admin/templates/analytics-deployments', data)
            )
            .catch(next);
    };

    const handleAppAnalytics = (req, res, next) => {
        const app = (req.query.app || '').trim();
        const eventType = (req.query.eventType || '').trim();
        return queries
            .appAnalytics({ app, eventType })
            .then((data) =>
                res.render('admin/templates/analytics-apps', data)
            )
            .catch(next);
    };

    return {
        handleAnalyticsOverview,
        handleDeployAnalytics,
        handleAppAnalytics,
    };
};

module.exports = createAnalyticsHandlers;
