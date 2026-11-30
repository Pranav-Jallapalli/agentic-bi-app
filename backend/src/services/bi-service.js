import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { buildAnalyticsPlan, getAnalyticsSql } from '../analytics-tools.js';
import { callSqlMcpTool, searchVectorMcp } from '../mcp/host.js';
import { isRagConfigured } from '../rag-service.js';

export const createBusinessServices = ({ pool }) => {
  const searchKnowledgeDocuments = async (question, limit = 3) => {
    if (!question || !question.trim() || !isRagConfigured()) {
      return [];
    }

    const result = await searchVectorMcp(question, limit);
    return Array.isArray(result.documents) ? result.documents : [];
  };

  const retrieveRelevantContext = async (question) => {
    const documents = await searchKnowledgeDocuments(question, 3);
    return documents.map((document) => document.content);
  };

  const generateSqlQuery = (question) => getAnalyticsSql(buildAnalyticsPlan(question).toolName);

  const getTopResultDimension = (row) => {
    if (!row) {
      return { label: 'product', value: 'N/A' };
    }

    const dimensions = [
      ['product', 'product'],
      ['country', 'country'],
      ['region', 'region'],
      ['customer', 'customer'],
      ['month', 'month'],
    ];
    const [key, label] = dimensions.find(([dimension]) => row[dimension]) || ['product', 'product'];

    return { label, value: row[key] || 'N/A' };
  };

  const buildOverview = (rows, question, contextNotes) => {
    const totalRevenue = rows.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
    const topDimension = getTopResultDimension(rows[0]);
    const topRevenue = rows[0] ? Number(rows[0].revenue) : 0;

    return {
      totalRevenue,
      topProduct: topDimension.value,
      topEntityLabel: topDimension.label,
      topEntityValue: topDimension.value,
      topRevenue,
      question,
      contextSummary: contextNotes.length
        ? contextNotes[0]
        : 'No business context was retrieved for this question, but the SQL result is still based on live PostgreSQL data.',
    };
  };

  const buildInsight = (rows, contextNotes) => {
    const totalRevenue = rows.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
    const topDimension = getTopResultDimension(rows[0]);
    const topRevenue = rows[0] ? Number(rows[0].revenue) : 0;

    const summary = contextNotes.length
      ? `${topDimension.value} is the leading ${topDimension.label} by revenue; compare the result with the retrieved retail context before drawing conclusions about the cause.`
      : `${topDimension.value} is the leading ${topDimension.label} by revenue. The live data indicates a healthy sales mix with no major context disruption.`;

    return {
      summary,
      totalRevenue,
      topProduct: topDimension.value,
      topEntityLabel: topDimension.label,
      topEntityValue: topDimension.value,
      topRevenue,
      riskLevel: contextNotes.length ? 'moderate' : 'low',
      trend: topRevenue > 0 ? 'positive' : 'neutral',
    };
  };

  const buildRecommendation = (contextNotes, topProduct) => {
    if (contextNotes.length) {
      return `Review ${topProduct}'s performance alongside the cited retail context, checking that the source, period, and scope are comparable before changing the sales plan.`;
    }

    return `Keep investing in the current top-performing product mix and review regional demand shifts before expanding into new categories.`;
  };

  const buildExecutiveSummary = (rows, contextNotes) => {
    const totalRevenue = rows.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
    const topProduct = rows[0]?.product || 'N/A';
    const topRevenue = rows[0] ? Number(rows[0].revenue) : 0;
    const concentration = totalRevenue ? ((topRevenue / totalRevenue) * 100).toFixed(1) : '0.0';

    if (contextNotes.length) {
      return `Revenue is concentrated in ${topProduct} at ${concentration}% of the current total. Retrieved retail context is available, but its period and population should be checked before attributing the result.`;
    }

    return `Revenue is concentrated in ${topProduct} at ${concentration}% of the current total, and the underlying mix remains broadly stable across the active portfolio.`;
  };

  const resolvePythonCommand = () => {
    const candidates = ['python3', 'python'];

    for (const candidate of candidates) {
      try {
        const result = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
        if (!result.error && result.status === 0) {
          return candidate;
        }
      } catch (_error) {
        // continue to the next candidate if the interpreter is unavailable
      }
    }

    return 'python3';
  };

  const callMLService = async (rows, contextNotes = []) => {
    const scriptPath = path.resolve(process.cwd(), 'src', 'ml_service.py');
    const pythonCommand = resolvePythonCommand();

    return new Promise((resolve, reject) => {
      const child = spawn(pythonCommand, [scriptPath], {
        cwd: process.cwd(),
        env: process.env,
      });

      const stdoutChunks = [];
      const stderrChunks = [];

      child.on('error', (error) => reject(error));
      child.stdout.on('data', (chunk) => stdoutChunks.push(String(chunk)));
      child.stderr.on('data', (chunk) => stderrChunks.push(String(chunk)));

      child.on('close', (code) => {
        const stderr = stderrChunks.join('');
        if (code !== 0) {
          reject(new Error(stderr || `ML service exited with code ${code}`));
          return;
        }

        try {
          const output = stdoutChunks.join('');
          resolve(JSON.parse(output || '{}'));
        } catch (error) {
          reject(new Error(`Unable to parse ML service output: ${error.message}`));
        }
      });

      child.stdin.write(JSON.stringify({ rows, contextNotes }));
      child.stdin.end();
    });
  };

  const buildForecast = async () => {
    const monthQuery = `
      SELECT TO_CHAR(invoice_date, 'YYYY-MM') AS month,
        ROUND(CAST(SUM(line_revenue) AS numeric), 2) AS revenue
      FROM retail_transactions
      GROUP BY TO_CHAR(invoice_date, 'YYYY-MM')
      ORDER BY month ASC;
    `;

    const { rows: monthRows } = await pool.query(monthQuery);

    if (!monthRows.length) {
      return {
        period: 'next quarter',
        trend: 'stable',
        changePct: 0,
        currentRevenue: 0,
        forecastRevenue: 0,
        confidence: 'low',
        summary: 'The forecast model could not compute a trend because there was no monthly revenue history.',
      };
    }

    const currentRevenue = Number(monthRows[monthRows.length - 1]?.revenue || 0);
    const previousRevenue = Number(monthRows[Math.max(0, monthRows.length - 2)]?.revenue || currentRevenue);
    const changePct = previousRevenue ? ((currentRevenue - previousRevenue) / previousRevenue) * 100 : 0;
    const projectedGrowth = Math.max(-0.18, Math.min(0.22, changePct / 100));
    const forecastRevenue = currentRevenue * (1 + projectedGrowth);
    const trend = changePct > 5 ? 'upward' : changePct < -5 ? 'downward' : 'stable';

    return {
      period: 'next quarter',
      trend,
      changePct: Number(changePct.toFixed(1)),
      currentRevenue: Number(currentRevenue.toFixed(2)),
      forecastRevenue: Number(forecastRevenue.toFixed(2)),
      confidence: Math.abs(changePct) > 10 ? 'moderate' : 'steady',
      summary: `Revenue momentum is ${trend} with a ${Math.abs(changePct).toFixed(1)}% change versus the prior period. Forecasted revenue for the next quarter is GBP ${forecastRevenue.toLocaleString()}.`,
    };
  };

  const buildKpiDrift = (rows) => {
    const values = rows.map((row) => Number(row.revenue || 0));
    const baseline = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

    const alerts = rows
      .map((row) => {
        const current = Number(row.revenue || 0);
        const variancePct = baseline ? ((current - baseline) / baseline) * 100 : 0;

        return {
          metric: row.product || row.region || row.customer || 'Metric',
          current,
          baseline,
          variancePct: Number(variancePct.toFixed(1)),
          status: variancePct > 15 ? 'above-target' : variancePct < -15 ? 'below-target' : 'on-track',
        };
      })
      .filter((item) => Math.abs(item.variancePct) >= 12);

    const strongest = rows[0];
    const summary = strongest
      ? `${strongest.product || strongest.region || strongest.customer || 'The leading segment'} is the primary performance outlier relative to the portfolio baseline.`
      : 'KPI drift is stable across the current result set.';

    return {
      summary,
      baseline: Number(baseline.toFixed(2)),
      threshold: 15,
      alerts,
    };
  };

  const buildRegionBreakdown = (rows) =>
    rows.map((row) => ({
      label: row.region || row.product || row.customer || row.month || 'Metric',
      value: Number(row.revenue || 0),
    }));

  const buildAnomalySignals = (rows, regionRows = []) => {
    const revenueValues = rows.map((row) => Number(row.revenue || 0));
    const averageRevenue = revenueValues.length ? revenueValues.reduce((sum, value) => sum + value, 0) / revenueValues.length : 0;

    const productSignals = rows
      .filter((row) => averageRevenue > 0)
      .map((row) => {
        const value = Number(row.revenue || 0);
        const ratio = value / averageRevenue;

        if (ratio < 0.75) {
          return {
            label: row.product || 'Product',
            severity: 'watch',
            delta: `${((1 - ratio) * 100).toFixed(1)}% below average`,
            value,
          };
        }

        return null;
      })
      .filter(Boolean);

    if (productSignals.length === 0 && regionRows.length > 0) {
      const regionLeader = regionRows[0];
      return [{
        label: regionLeader?.region || 'Regional mix',
        severity: 'notice',
        delta: 'Strongest region',
        value: Number(regionLeader?.revenue || 0),
      }];
    }

    return productSignals;
  };

  const classifyQuestion = (question) => {
    const normalized = question.toLowerCase();

    if (/(supply|inventory|shipment|logistics|constraint)/.test(normalized)) {
      return {
        focus: 'Fulfillment risk',
        priority: 'high',
        category: 'supply-risk',
      };
    }

    if (/(region|country|trend|month|season|time)/.test(normalized)) {
      return {
        focus: 'Trend analysis',
        priority: 'medium',
        category: 'trend',
      };
    }

    return {
      focus: 'Revenue concentration',
      priority: 'medium',
      category: 'revenue',
    };
  };

  const buildSignals = (rows, contextNotes, topProduct) => {
    const totalRevenue = rows.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
    const leader = rows[0];
    const averageRevenue = rows.length ? totalRevenue / rows.length : 0;
    const leaderShare = leader && totalRevenue ? (Number(leader.revenue || 0) / totalRevenue) * 100 : 0;

    const signals = [
      {
        label: 'Revenue concentration risk',
        severity: leaderShare >= 45 ? 'high' : 'medium',
        value: `${leaderShare.toFixed(1)}%`,
        description: leader
          ? `${topProduct || leader.product} contributes ${leaderShare.toFixed(1)}% of the current revenue base.`
          : 'No dominant product is present in the selected result set.',
      },
      {
        label: 'Retrieved retail context',
        severity: contextNotes.length ? 'moderate' : 'low',
        value: contextNotes.length ? 'Available' : 'No match',
        description: contextNotes.length
          ? 'Attributed retail documents were retrieved; verify their scope before applying them to this dataset.'
          : 'No relevant source document was retrieved for this question.',
      },
    ];

    if (rows.length > 1) {
      signals.push({
        label: 'Portfolio spread',
        severity: averageRevenue > 0 ? 'low' : 'info',
        value: `${rows.length} active segments`,
        description: `The current result set spans ${rows.length} business segments with an average revenue of GBP ${averageRevenue.toLocaleString()}.`,
      });
    }

    return signals;
  };

  const buildOrchestration = (question, rows, contextNotes) => {
    const intent = classifyQuestion(question);
    const topProduct = rows[0]?.product || 'N/A';

    return {
      mode: 'multi-agent-bi',
      focus: intent.focus,
      priority: intent.priority,
      nextAction: contextNotes.length
        ? `Review ${topProduct}'s performance alongside the retrieved source context and verify that the reporting periods are comparable.`
        : 'Review the top-performing segments and confirm whether demand is stable before scaling investment.',
      agentPlan: [
        {
          name: 'Supervisor',
          status: 'completed',
          summary: 'Classified the request into a business-analytics workflow.',
        },
        {
          name: 'SQL Agent',
          status: 'completed',
          summary: 'Mapped the question to a live PostgreSQL read-only query.',
        },
        {
          name: 'RAG Agent',
          status: contextNotes.length ? 'completed' : 'idle',
          summary: contextNotes.length
            ? 'Retrieved operational context from the knowledge base for business interpretation.'
            : 'No direct business context matched the prompt.',
        },
        {
          name: 'Insight Agent',
          status: 'completed',
          summary: 'Synthesized the metric signal and generated the recommended follow-up action.',
        },
      ],
      signals: buildSignals(rows, contextNotes, topProduct),
    };
  };

  const buildAnswer = (question, rows, contextNotes) => {
    const normalized = question.toLowerCase();
    const topRow = rows[0];
    const topDimension = getTopResultDimension(topRow);

    if (topRow && (topRow.product || topRow.country || topRow.region || topRow.customer)) {
      const leader = `the leading ${topDimension.label} is ${topDimension.value}, with revenue of GBP ${Number(topRow.revenue).toLocaleString()}`;
      return {
        answer: `The SQL agent reviewed the sales data and found ${leader}.`,
        summary: `The agent searched live PostgreSQL revenue totals and ordered the results by ${topDimension.label}.`,
        evidence: [
          `The query grouped invoice-line revenue by ${topDimension.label}.`,
          'Net revenue was aggregated from quantity multiplied by unit price, including cancellation lines.',
          `Results were sorted in descending order to identify the leading ${topDimension.label}.`,
          ...contextNotes,
        ],
      };
    }

    return {
      answer: 'The SQL agent ran a business query against the PostgreSQL dataset and surfaced the most relevant result set.',
      summary: 'The agent used a read-only query to answer the business question from the live data layer.',
      evidence: [
        'A fixed read-only analytics tool queried the retail transaction table.',
        'The result set was returned from the database without altering the source data.',
        'The output was summarized for business review.',
        ...contextNotes,
      ],
    };
  };

  const fetchWithTimeout = (url, options) => fetch(url, {
    ...options,
    signal: AbortSignal.timeout(Number(process.env.LLM_TIMEOUT_MS) || 30000),
  });

  const buildLLMContext = async (question, rows, contextNotes) => {
    const providerPreference = (process.env.LLM_PROVIDER || '').trim().toLowerCase();
    const geminiKey = process.env.GEMINI_API_KEY || '';
    const openAiKey = process.env.OPENAI_API_KEY || '';
    const groqKey = process.env.GROQ_API_KEY || '';
    const requestedProvider = ['gemini', 'openai', 'groq'].includes(providerPreference)
      ? providerPreference
      : null;
    const provider = requestedProvider
      || (geminiKey ? 'gemini' : groqKey ? 'groq' : openAiKey ? 'openai' : 'local-deterministic');
    const model = provider === 'gemini'
      ? (process.env.GEMINI_MODEL || 'gemini-3.8-flash')
      : provider === 'groq'
        ? (process.env.GROQ_MODEL || 'openai/gpt-oss-20b')
        : (process.env.OPENAI_MODEL || 'gpt-4o-mini');
    const providerKey = provider === 'gemini'
      ? geminiKey
      : provider === 'groq'
        ? groqKey
        : openAiKey;

    if (!providerKey) {
      return {
        provider,
        model,
        enabled: false,
        narrative: null,
        fallback: 'The app is running in local deterministic mode. No external LLM key is configured yet, so orchestration is handled in-process.',
      };
    }

    try {
      let response;
      let payload;
      let narrative;

      if (provider === 'gemini') {
        const endpoint = `${process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta'}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        response = await fetchWithTimeout(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            generationConfig: {
              temperature: 0.3,
            },
            contents: [{
              role: 'user',
              parts: [{
                text: JSON.stringify({
                  question,
                  rows: rows.slice(0, 5),
                  contextNotes,
                }),
              }],
            }],
          }),
        });

        if (!response.ok) {
          throw new Error(`LLM request failed with status ${response.status}`);
        }

        payload = await response.json();
        narrative = payload.candidates?.[0]?.content?.parts
          ?.map((part) => part.text)
          ?.join(' ')
          ?.trim();
      } else {
        const baseUrl = provider === 'groq'
          ? (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1')
          : (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1');
        response = await fetchWithTimeout(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${providerKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.3,
            messages: [
              {
                role: 'system',
                content: 'You are an executive BI analyst. Summarize the business insight in a concise way and mention only relevant signals from the data and context.',
              },
              {
                role: 'user',
                content: JSON.stringify({
                  question,
                  rows: rows.slice(0, 5),
                  contextNotes,
                }),
              },
            ],
          }),
        });

        if (!response.ok) {
          throw new Error(`LLM request failed with status ${response.status}`);
        }

        payload = await response.json();
        narrative = payload.choices?.[0]?.message?.content?.trim();
      }

      return {
        provider,
        model,
        enabled: Boolean(narrative),
        narrative: narrative || null,
        fallback: narrative ? null : 'No narrative returned from the external model.',
      };
    } catch (error) {
      console.warn('LLM reasoning unavailable, falling back to local orchestration:', error.message);
      return {
        provider,
        model,
        enabled: false,
        narrative: null,
        fallback: 'The external model was unavailable, so the app stayed in local deterministic orchestration mode.',
      };
    }
  };


  return {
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
  };
};
