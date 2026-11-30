import DisclosurePanel from './DisclosurePanel';
import { formatCurrency, renderNarrative } from '../utils/format';

function AnalysisResult({
  result,
  loading,
  savedReports,
  reportSearch,
  setReportSearch,
  reportSort,
  setReportSort,
}) {
  const filteredReports = (savedReports || []).filter((report) => {
    const target = reportSearch.trim().toLowerCase();
    if (!target) {
      return true;
    }

    return (report.question || '').toLowerCase().includes(target)
      || (report.summary || '').toLowerCase().includes(target)
      || (report.topProduct || '').toLowerCase().includes(target);
  });

  const sortedReports = [...filteredReports].sort((a, b) => {
    const timeA = new Date(a.createdAt || 0).getTime();
    const timeB = new Date(b.createdAt || 0).getTime();
    return reportSort === 'oldest' ? timeA - timeB : timeB - timeA;
  });

  const resultColumns = result?.data?.length
    ? Object.keys(result.data[0]).filter((column) => (
      column !== 'stockCode' && !(column === 'region' && result.data[0].country)
    ))
    : [];

  return (
    <section className="panel result-panel">
      {!result && !loading && (
        <p className="placeholder">Submit a business question to trigger the SQL + RAG + ML workflow.</p>
      )}

      {result && (
        <>
          <h2>Answer</h2>
          <p>{result.answer}</p>

          <div className="meta-grid overview-grid">
            <div className="kpi-card">
              <span className="kpi-label">Total revenue</span>
              <strong>{formatCurrency(result.overview?.totalRevenue)}</strong>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Top {result.overview?.topEntityLabel || 'product'}</span>
              <strong>{result.overview?.topEntityValue || result.overview?.topProduct || 'N/A'}</strong>
            </div>
            <DisclosurePanel
              title="Context summary"
              description="Retrieved context used for this answer"
              icon="CS"
              className="context-summary"
            >
              <small>{result.contextSummary || 'No context retrieved.'}</small>
            </DisclosurePanel>
          </div>

          <div className="insight-grid">
            <DisclosurePanel title="AI insight" description="Key signals and business risks" icon="AI">
              <p>{result.insight?.summary || 'No insight available yet.'}</p>
              <ul>
                <li>Risk level: {result.insight?.riskLevel || 'low'}</li>
                <li>Trend: {result.insight?.trend || 'neutral'}</li>
                <li>Top revenue: {formatCurrency(result.insight?.topRevenue)}</li>
              </ul>
            </DisclosurePanel>

            <DisclosurePanel title="Recommended action" description="Suggested next steps" icon="GO">
              <p>{result.recommendation || 'No recommendation available.'}</p>
            </DisclosurePanel>
          </div>

          <div className="insight-grid">
            <DisclosurePanel
              title={`RAG documents (${(result.ragDocuments || []).length})`}
              description="Sources retrieved for this question"
              icon="R"
            >
              {(result.ragDocuments || []).length === 0 ? (
                <p>No matching docs were found for this request.</p>
              ) : (
                <ul>
                  {(result.ragDocuments || []).map((document) => (
                    <li key={document.id || document.title}>
                      <strong>{document.title}</strong>
                      <div>{document.content}</div>
                      <small>
                        {document.source?.startsWith('https://') ? (
                          <a href={document.source} target="_blank" rel="noreferrer">
                            {document.attribution || document.source}
                          </a>
                        ) : (
                          document.attribution || document.source
                        )}
                        {document.license ? ` (${document.license})` : ''}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </DisclosurePanel>

            <DisclosurePanel title="ML diagnostics" description="Model findings and anomalies" icon="ML">
              <p>{result.mlAnalysis?.summary || 'Local ML diagnostics are unavailable.'}</p>
              <ul>
                {(result.mlAnalysis?.anomalies || []).map((anomaly) => (
                  <li key={`${anomaly.label}-${anomaly.deltaPct}`}>
                    <strong>{anomaly.label}</strong> — {anomaly.deltaPct}% vs baseline ({anomaly.severity})
                  </li>
                ))}
              </ul>
            </DisclosurePanel>
          </div>

          <div className="insight-grid">
            <DisclosurePanel title="Executive brief" description="A concise business overview" icon="EB">
              <p>{result.executiveSummary || 'No executive summary available.'}</p>
            </DisclosurePanel>

            <DisclosurePanel title="Forecast" description="Expected revenue and direction" icon="FC">
              <p>{result.forecast?.summary || 'No forecast available.'}</p>
              <ul>
                <li>Trend: {result.forecast?.trend || 'stable'}</li>
                <li>Change: {result.forecast?.changePct ?? 0}%</li>
                <li>Forecast revenue: {formatCurrency(result.forecast?.forecastRevenue)}</li>
              </ul>
            </DisclosurePanel>

            <DisclosurePanel title="KPI drift" description="Changes against the baseline" icon="K">
              <p>{result.kpiDrift?.summary || 'No drift data available.'}</p>
              <ul>
                {(result.kpiDrift?.alerts || []).map((alert) => (
                  <li key={`${alert.metric}-${alert.variancePct}`}>
                    <strong>{alert.metric}</strong> [{alert.status}] — {alert.variancePct}% vs baseline
                  </li>
                ))}
              </ul>
            </DisclosurePanel>
          </div>

          <div className="insight-grid">
            <DisclosurePanel title="LLM insight" description="Narrative generated for your question" icon="AI" open>
              <p>
                {renderNarrative(
                  result.llmContext?.narrative
                  || result.llmContext?.fallback
                  || 'No LLM context available.',
                )}
              </p>
              <small>
                Provider: {result.llmContext?.provider || 'local'} · Model: {result.llmContext?.model || 'deterministic'}
              </small>
            </DisclosurePanel>

            <DisclosurePanel title="Forecast confidence" description="Reliability of the forecast" icon="%">
              <p>{result.forecast?.confidence || 'steady'}</p>
            </DisclosurePanel>
          </div>

          <div className="insight-grid">
            <DisclosurePanel title="Agent plan" description="Workflow steps completed" icon="AP">
              <ul>
                {(result.orchestration?.agentPlan || []).map((step) => (
                  <li key={step.name}>
                    <strong>{step.name}</strong>: {step.status} — {step.summary}
                  </li>
                ))}
              </ul>
            </DisclosurePanel>

            <DisclosurePanel title="Session memory" description="Recent questions and answers" icon="SM">
              <ul>
                {(result.sessionMemory || []).map((entry) => (
                  <li key={`${entry.time}-${entry.question}`}>
                    <strong>{entry.question}</strong>: {entry.answer}
                  </li>
                ))}
              </ul>
            </DisclosurePanel>
          </div>

          <div className="insight-grid">
            <DisclosurePanel title="Signal summary" description="Highlights across the result" icon="S">
              <ul>
                {(result.signals || []).map((signal) => (
                  <li key={signal.label}>
                    <strong>{signal.label}</strong> [{signal.severity}] — {signal.value}: {signal.description}
                  </li>
                ))}
              </ul>
            </DisclosurePanel>

            <DisclosurePanel title="Operational anomalies" description="Unusual operational movements" icon="!">
              <ul>
                {(result.anomalies || []).map((anomaly) => (
                  <li key={`${anomaly.label}-${anomaly.delta}`}>
                    <strong>{anomaly.label}</strong> [{anomaly.severity}] — {anomaly.delta}
                  </li>
                ))}
              </ul>
            </DisclosurePanel>
          </div>

          <div className="chart-panel panel">
            <h3>Revenue comparison</h3>
            <div className="chart">
              {(result.chartData || []).map((item) => {
                const max = Math.max(...(result.chartData || []).map((entry) => entry.value), 1);
                const width = (item.value / max) * 100;

                return (
                  <div key={item.label} className="chart-row">
                    <span>{item.label}</span>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${width}%` }} />
                    </div>
                    <strong>{formatCurrency(item.value)}</strong>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="chart-panel panel">
            <h3>Regional revenue</h3>
            <div className="chart">
              {(result.regionBreakdown || []).map((item) => {
                const max = Math.max(...(result.regionBreakdown || []).map((entry) => entry.value), 1);
                const width = (item.value / max) * 100;

                return (
                  <div key={item.label} className="chart-row">
                    <span>{item.label}</span>
                    <div className="bar-track">
                      <div className="bar-fill secondary-bar" style={{ width: `${width}%` }} />
                    </div>
                    <strong>{formatCurrency(item.value)}</strong>
                  </div>
                );
              })}
            </div>
          </div>

          <DisclosurePanel
            title={`Saved reports (${sortedReports.length})`}
            description="Search and reopen previous analyses"
            icon="SR"
            className="saved-reports-panel"
          >
            <div className="report-toolbar">
              <input
                type="text"
                value={reportSearch}
                onChange={(event) => setReportSearch(event.target.value)}
                placeholder="Search saved reports"
              />
              <select value={reportSort} onChange={(event) => setReportSort(event.target.value)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>
            {sortedReports.length === 0 ? (
              <p>No reports match this search.</p>
            ) : (
              <ul>
                {sortedReports.map((report) => (
                  <li key={report.id}>
                    <strong>{report.question}</strong>
                    <div>{report.summary}</div>
                    <small>{new Date(report.createdAt).toLocaleString()}</small>
                  </li>
                ))}
              </ul>
            )}
          </DisclosurePanel>

          <DisclosurePanel title="Answer summary" description="How this result was summarized" icon="AS">
            <p>{result.summary}</p>
          </DisclosurePanel>

          <DisclosurePanel title={`Result rows (${result.data.length})`} description="Detailed values behind the charts" icon="DT">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {resultColumns.map((column) => (
                      <th key={column}>{column.replace(/([A-Z])/g, ' $1')}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((row, index) => (
                    <tr key={row.country || row.product || row.customer || row.month || index}>
                      {resultColumns.map((column) => (
                        <td key={column}>
                          {column === 'revenue' ? formatCurrency(row[column]) : row[column]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DisclosurePanel>

          <div className="insight-grid">
            <DisclosurePanel title="Evidence" description="Sources supporting this answer" icon="EV">
              <ul>
                {(result.evidence || []).map((item) => <li key={item}>{item}</li>)}
              </ul>
            </DisclosurePanel>

            <DisclosurePanel title="Agent trace" description="How the request was processed" icon="AT">
              <ul>
                {(result.agentTrace || []).map((item) => <li key={item}>{item}</li>)}
              </ul>
            </DisclosurePanel>
          </div>
        </>
      )}
    </section>
  );
}

export default AnalysisResult;
