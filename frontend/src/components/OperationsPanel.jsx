function OperationsPanel({ metrics, teamSummary }) {
  return (
    <section className="panel metrics-panel">
      <h3>Operations metrics</h3>
      <div className="metrics-grid">
        <div className="kpi-card">
          <span className="kpi-label">Status</span>
          <strong>{metrics?.health?.status || 'healthy'}</strong>
          <small>{metrics?.health?.service || 'agentic-bi-backend'}</small>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Uptime</span>
          <strong>{metrics ? `${metrics.uptimeSeconds}s` : '—'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Requests</span>
          <strong>{metrics ? metrics.totalRequests : '—'}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Avg latency</span>
          <strong>{metrics ? `${metrics.averageResponseMs} ms` : '—'}</strong>
        </div>
      </div>

      <div className="team-summary-grid">
        <div className="team-summary-card">
          <span className="kpi-label">Shared workspaces</span>
          <strong>{teamSummary.sharedWorkspaces}</strong>
        </div>
        <div className="team-summary-card">
          <span className="kpi-label">Saved reports</span>
          <strong>{teamSummary.savedReports}</strong>
        </div>
        <div className="team-summary-card">
          <span className="kpi-label">Active role</span>
          <strong>{teamSummary.activeRole}</strong>
        </div>
      </div>

      {metrics?.alerts?.length > 0 && (
        <div className="alert-list">
          {metrics.alerts.map((alert, index) => (
            <div key={`${alert.message}-${index}`} className={`alert-item ${alert.level}`}>
              <strong>{alert.level.toUpperCase()}</strong>
              <span>{alert.message}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default OperationsPanel;
