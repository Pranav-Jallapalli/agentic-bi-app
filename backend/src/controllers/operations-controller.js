export const createOperationsController = ({ pool, requestMetrics, buildOperationalHealth, buildForecast }) => ({
  health: async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      return res.json({
        status: 'ok',
        message: 'Agentic BI backend is running.',
        database: 'connected',
      });
    } catch (error) {
      console.error('Database health check failed:', error.message);
      return res.status(503).json({
        status: 'degraded',
        message: 'Backend running but database unavailable.',
        database: 'disconnected',
        error: error.message,
      });
    }
  },

  metrics: async (_req, res) => {
    const averageResponseMs = requestMetrics.recentResponses.length
      ? requestMetrics.recentResponses.reduce((sum, item) => sum + Number(item.durationMs || 0), 0)
        / requestMetrics.recentResponses.length
      : 0;
    const health = buildOperationalHealth(requestMetrics);

    return res.json({
      uptimeSeconds: Number(((Date.now() - requestMetrics.startedAt) / 1000).toFixed(2)),
      totalRequests: requestMetrics.totalRequests,
      averageResponseMs: Number(averageResponseMs.toFixed(2)),
      recentResponses: requestMetrics.recentResponses.slice(-10),
      lastUpdated: new Date().toISOString(),
      health,
      alerts: health.alerts,
    });
  },

  forecast: async (_req, res) => {
    const forecast = await buildForecast();
    return res.json({ forecast });
  },
});
