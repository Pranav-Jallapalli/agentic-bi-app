export const createAskController = ({
  loadWorkspaces,
  loadReports,
  loadSessions,
  persistSessions,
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
}) => async (req, res) => {
  await loadWorkspaces();
  await loadReports();
  const sessionMemory = await loadSessions();
  const { question, userId } = req.body || {};

  if (!question || typeof question !== 'string' || !question.trim()) {
    return res.status(400).json({ error: 'A valid business question is required.' });
  }

  const normalizedQuestion = question.trim();
  const authUser = await getAuthenticatedUser(req);
  const resolvedUserId = authUser ? authUser.email.toLowerCase() : normalizeUserId(userId || 'demo-user');

  if (authUser && userId && normalizeUserId(userId) !== resolvedUserId) {
    return res.status(403).json({ error: 'This request cannot be issued for another user.' });
  }

  try {
    const analyticsPlan = buildAnalyticsPlan(normalizedQuestion);
    const analyticsResult = await callSqlMcpTool(analyticsPlan.toolName, analyticsPlan.arguments);
    const rows = normalizeAnalyticsRows(analyticsResult.rows);
    await loadDocuments();
    let ragDocuments = [];
    try {
      ragDocuments = await searchKnowledgeDocuments(normalizedQuestion, 3);
    } catch (error) {
      console.warn('Vector retrieval unavailable; continuing without retrieved context:', error.message);
    }

    const contextNotes = ragDocuments.map((document) => document.content);
    const answerMeta = buildAnswer(normalizedQuestion, rows, contextNotes);
    const overview = buildOverview(rows, normalizedQuestion, contextNotes);
    const insight = buildInsight(rows, contextNotes);
    const recommendation = buildRecommendation(contextNotes, overview.topProduct);
    const orchestration = buildOrchestration(normalizedQuestion, rows, contextNotes);
    const llmContext = await buildLLMContext(normalizedQuestion, rows, contextNotes);
    const forecast = await buildForecast();
    const kpiDrift = buildKpiDrift(rows);
    const mlAnalysis = await callMLService(rows, contextNotes);

    const regionResult = await pool.query(`
      SELECT country AS region, ROUND(CAST(SUM(line_revenue) AS numeric), 2) AS revenue
      FROM retail_transactions
      GROUP BY country
      ORDER BY revenue DESC;
    `);
    const regionBreakdown = buildRegionBreakdown(regionResult.rows);
    const anomalies = buildAnomalySignals(rows, regionResult.rows);
    const executiveSummary = buildExecutiveSummary(rows, contextNotes);
    const latestEntry = {
      question: normalizedQuestion,
      answer: answerMeta.answer,
      insight: insight.summary,
      userId: resolvedUserId,
      time: new Date().toISOString(),
    };

    sessionMemory.push(latestEntry);
    while (sessionMemory.length > 6) {
      sessionMemory.shift();
    }
    await persistSessions(sessionMemory);

    return res.json({
      question: normalizedQuestion,
      answer: answerMeta.answer,
      summary: answerMeta.summary,
      overview,
      contextSummary: overview.contextSummary,
      insight,
      recommendation,
      executiveSummary,
      forecast,
      kpiDrift,
      mlAnalysis,
      ragDocuments,
      orchestration,
      signals: orchestration.signals,
      regionBreakdown,
      anomalies,
      llmContext,
      sessionMemory: sessionMemory.slice().reverse(),
      chartData: rows.map((row) => ({
        label: row.product || row.region || row.customer || row.month || 'Metric',
        value: Number(row.revenue || 0),
      })),
      data: rows.map((row) => ({
        ...row,
        revenue: Number(row.revenue),
      })),
      evidence: [
        ...answerMeta.evidence,
        ...ragDocuments.map((document) => `Source: ${document.attribution} ${document.source} (License: ${document.license})`),
      ],
      agentTrace: [
        'Supervisor: classified the request as a SQL analytics task',
        'SQL Agent: matched the question to a read-only query template',
        'RAG Agent: retrieved relevant business context from the knowledge base',
        'Forecast Agent: measured the recent revenue trend and projected the next-quarter estimate',
        'Data layer: aggregated the relevant metric from PostgreSQL',
      ],
    });
  } catch (error) {
    console.error('Database query failed:', error.message);
    return res.status(500).json({ error: 'Unable to query the business data. Please try again.' });
  }
};
