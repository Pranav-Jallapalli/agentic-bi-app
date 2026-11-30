import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import morgan from 'morgan';
import path from 'node:path';
import pg from 'pg';
import { getDatabaseConfig } from './database-config.js';
import { buildAnalyticsPlan, normalizeAnalyticsRows } from './analytics-tools.js';
import { callSqlMcpTool } from './mcp/host.js';
import { isRagConfigured, loadPublicKnowledge } from './rag-service.js';
import { createJsonArrayStore } from './models/json-array-store.js';
import { createAuthMiddleware, normalizeRole, normalizeUserId } from './middlewares/auth.js';
import { createAuthController } from './controllers/auth-controller.js';
import { createOperationsController } from './controllers/operations-controller.js';
import { createAuthRouter } from './routes/auth-routes.js';
import { createKnowledgeController } from './controllers/knowledge-controller.js';
import { createKnowledgeRouter, createMlRouter } from './routes/knowledge-routes.js';
import { createWorkspaceController } from './controllers/workspace-controller.js';
import { createWorkspaceRouter } from './routes/workspace-routes.js';
import { createAskController } from './controllers/ask-controller.js';
import { createAskRouter } from './routes/ask-routes.js';
import { createOperationsRouter } from './routes/operations-routes.js';
import { createBusinessServices } from './services/bi-service.js';

const { Pool } = pg;

dotenv.config();

const getListenConfig = () => ({
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 5001),
});

const app = express();
const SESSION_MEMORY_PATH = path.resolve(process.cwd(), 'data', 'session-memory.json');
const REPORTS_PATH = path.resolve(process.cwd(), 'data', 'saved-reports.json');
const WORKSPACES_PATH = path.resolve(process.cwd(), 'data', 'workspaces.json');
const USERS_PATH = path.resolve(process.cwd(), 'data', 'users.json');
const DOCUMENTS_PATH = path.resolve(process.cwd(), 'data', 'documents.json');

const createStore = (filePath, label) => createJsonArrayStore({
  filePath,
  readErrorMessage: `Unable to read ${label}, starting from empty state.`,
  writeErrorMessage: `Unable to persist ${label} to disk.`,
});

const stores = {
  users: createStore(USERS_PATH, 'persisted users'),
  sessions: createStore(SESSION_MEMORY_PATH, 'persisted session memory'),
  reports: createStore(REPORTS_PATH, 'saved reports'),
  workspaces: createStore(WORKSPACES_PATH, 'workspaces'),
  documents: createStore(DOCUMENTS_PATH, 'knowledge documents'),
};
const { load: loadUsers, persist: persistUsers } = stores.users;
const { load: loadSessionMemory, persist: persistSessionMemory } = stores.sessions;
const { load: loadSavedReports, persist: persistSavedReports } = stores.reports;
const { load: loadWorkspaces, persist: persistWorkspaces } = stores.workspaces;
const { load: loadDocuments, persist: persistDocuments } = stores.documents;

await Promise.all(Object.values(stores).map((store) => store.load()));

const JWT_SECRET = process.env.JWT_SECRET || 'agentic-bi-local-dev-secret';

const pool = new Pool(getDatabaseConfig());

const BUSINESS_SCHEMA_SQL = `
  CREATE EXTENSION IF NOT EXISTS vector;

  CREATE TABLE IF NOT EXISTS retail_transactions (
    source_row BIGINT PRIMARY KEY,
    invoice_no TEXT NOT NULL,
    stock_code TEXT NOT NULL,
    description TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    invoice_date TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL,
    customer_id TEXT,
    country TEXT NOT NULL,
    line_revenue NUMERIC(14, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
    is_cancellation BOOLEAN GENERATED ALWAYS AS (invoice_no ILIKE 'C%') STORED
  );

  CREATE INDEX IF NOT EXISTS retail_transactions_invoice_date_idx ON retail_transactions (invoice_date);
  CREATE INDEX IF NOT EXISTS retail_transactions_stock_code_idx ON retail_transactions (stock_code);
  CREATE INDEX IF NOT EXISTS retail_transactions_country_idx ON retail_transactions (country);
  CREATE INDEX IF NOT EXISTS retail_transactions_customer_id_idx ON retail_transactions (customer_id) WHERE customer_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS dataset_imports (
    dataset_key TEXT PRIMARY KEY,
    sha256 TEXT NOT NULL,
    source_url TEXT NOT NULL,
    license TEXT NOT NULL,
    attribution TEXT NOT NULL,
    imported_rows BIGINT NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS rag_ingestion_runs (
    source TEXT PRIMARY KEY,
    sha256 TEXT NOT NULL,
    chunk_count INTEGER NOT NULL,
    indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;

const ensureBusinessSchema = async (databasePool = pool) => {
  try {
    await databasePool.query(BUSINESS_SCHEMA_SQL);
    return true;
  } catch (error) {
    console.error('Business schema bootstrap failed:', error.message);
    return false;
  }
};

const businessServices = createBusinessServices({ pool });
const {
  searchKnowledgeDocuments,
  retrieveRelevantContext,
  generateSqlQuery,
  buildOverview,
  buildInsight,
  buildRecommendation,
  buildExecutiveSummary,
  resolvePythonCommand,
  callMLService,
  buildForecast,
  buildKpiDrift,
  buildRegionBreakdown,
  buildAnomalySignals,
  buildOrchestration,
  buildAnswer,
  buildLLMContext,
} = businessServices;

const requestMetrics = {
  startedAt: Date.now(),
  totalRequests: 0,
  recentResponses: [],
};

const buildOperationalHealth = (metrics) => {
  const recent = metrics.recentResponses.slice(-10);
  const averageResponseMs = recent.length
    ? recent.reduce((sum, item) => sum + Number(item.durationMs || 0), 0) / recent.length
    : 0;
  const errorResponses = recent.filter((item) => Number(item.status || 0) >= 500).length;
  const slowResponses = recent.filter((item) => Number(item.durationMs || 0) > 400).length;

  const alerts = [];

  if (errorResponses > 0) {
    alerts.push({
      level: errorResponses > 1 ? 'warning' : 'info',
      message: `${errorResponses} recent requests returned a server error response.`,
    });
  }

  if (slowResponses > 0) {
    alerts.push({
      level: averageResponseMs > 800 ? 'warning' : 'info',
      message: `Latency is elevated across ${slowResponses} recent requests.`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      level: 'info',
      message: 'No active alerts detected; service health is stable.',
    });
  }

  let status = 'healthy';
  if (averageResponseMs > 800 || errorResponses > 1) {
    status = 'degraded';
  } else if (averageResponseMs > 350 || errorResponses > 0 || slowResponses > 1) {
    status = 'warning';
  }

  return {
    service: 'agentic-bi-backend',
    status,
    alertCount: alerts.length,
    checks: {
      database: 'connected',
      latency: averageResponseMs > 800 ? 'degraded' : averageResponseMs > 350 ? 'warning' : 'healthy',
      errorRate: errorResponses > 0 ? 'warning' : 'healthy',
    },
    alerts,
  };
};

app.use((req, _res, next) => {
  const start = Date.now();
  requestMetrics.totalRequests += 1;

  _res.on('finish', () => {
    const response = {
      method: req.method,
      path: req.path,
      status: _res.statusCode,
      durationMs: Date.now() - start,
      timestamp: new Date().toISOString(),
    };

    requestMetrics.recentResponses.push(response);
    if (requestMetrics.recentResponses.length > 20) {
      requestMetrics.recentResponses.shift();
    }
  });

  next();
});

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(morgan('dev'));

const authMiddleware = createAuthMiddleware({ loadUsers, jwtSecret: JWT_SECRET });
const {
  createUserToken,
  sanitizeUser,
  getAuthenticatedUser,
  requireRole,
} = authMiddleware;
const authController = createAuthController({
  loadUsers,
  persistUsers,
  createUserToken,
  sanitizeUser,
  getAuthenticatedUser,
  normalizeRole,
});

app.use('/api/auth', createAuthRouter(authController));

const workspaceController = createWorkspaceController({
  loadSessions: loadSessionMemory,
  loadReports: loadSavedReports,
  persistReports: persistSavedReports,
  loadWorkspaces,
  persistWorkspaces,
  getAuthenticatedUser,
});

const knowledgeController = createKnowledgeController({
  loadDocuments,
  persistDocuments,
  loadPublicKnowledge,
  isRagConfigured,
  searchKnowledgeDocuments,
  callMLService,
});
app.use('/api/rag', createKnowledgeRouter(knowledgeController));
app.use('/api/ml', createMlRouter(knowledgeController));

const operationsController = createOperationsController({
  pool,
  requestMetrics,
  buildOperationalHealth,
  buildForecast,
});
app.use('/api', createOperationsRouter(operationsController));

app.get('/api/admin/users', requireRole('admin'), authController.listUsers);

app.use('/api', createWorkspaceRouter(workspaceController));

app.use('/api/ask', createAskRouter(createAskController({
  loadWorkspaces,
  loadReports: loadSavedReports,
  loadSessions: loadSessionMemory,
  persistSessions: persistSessionMemory,
  loadDocuments,
  getAuthenticatedUser,
  normalizeUserId,
  buildAnalyticsPlan,
  callSqlMcpTool,
  normalizeAnalyticsRows,
  searchKnowledgeDocuments,
  buildAnswer,
  buildOverview,
  buildInsight,
  buildRecommendation,
  buildOrchestration,
  buildLLMContext,
  buildForecast,
  buildKpiDrift,
  callMLService,
  pool,
  buildRegionBreakdown,
  buildAnomalySignals,
  buildExecutiveSummary,
})));

export { app, pool, generateSqlQuery, retrieveRelevantContext, getListenConfig, getDatabaseConfig, ensureBusinessSchema, BUSINESS_SCHEMA_SQL, resolvePythonCommand };
