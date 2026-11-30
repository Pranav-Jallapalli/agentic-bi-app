import test from 'node:test';
import assert from 'node:assert/strict';
import { createAskController } from '../src/controllers/ask-controller.js';

const createResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('ask controller returns the dashboard response shape from injected services', async () => {
  let persistedSessions = [];
  const controller = createAskController({
    loadWorkspaces: async () => [],
    loadReports: async () => [],
    loadSessions: async () => [],
    persistSessions: async (sessions) => {
      persistedSessions = sessions;
    },
    loadDocuments: async () => [],
    getAuthenticatedUser: async () => null,
    normalizeUserId: (userId) => userId || 'demo-user',
    buildAnalyticsPlan: () => ({ toolName: 'top_products_by_revenue', arguments: { limit: 5 } }),
    callSqlMcpTool: async () => ({ rows: [{ product: 'Widget', revenue: '100.00' }] }),
    normalizeAnalyticsRows: (rows) => rows,
    searchKnowledgeDocuments: async () => [],
    buildAnswer: () => ({ answer: 'Widget leads.', summary: 'Revenue by product.', evidence: [] }),
    buildOverview: () => ({ topProduct: 'Widget', contextSummary: 'No context.' }),
    buildInsight: () => ({ summary: 'Widget leads.' }),
    buildRecommendation: () => 'Review Widget.',
    buildOrchestration: () => ({ signals: [] }),
    buildLLMContext: async () => ({ provider: 'local-deterministic' }),
    buildForecast: async () => ({ forecastRevenue: 100 }),
    buildKpiDrift: () => ({ alerts: [] }),
    callMLService: async () => ({ anomalies: [] }),
    pool: {
      query: async () => ({ rows: [{ region: 'United Kingdom', revenue: '100.00' }] }),
    },
    buildRegionBreakdown: (rows) => rows,
    buildAnomalySignals: () => [],
    buildExecutiveSummary: () => 'Widget leads.',
  });
  const response = createResponse();

  await controller({ body: { question: 'Top product revenue?' }, headers: {} }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data[0].product, 'Widget');
  assert.equal(response.body.answer, 'Widget leads.');
  assert.equal(response.body.sessionMemory[0].question, 'Top product revenue?');
  assert.deepEqual(persistedSessions, response.body.sessionMemory);
});
