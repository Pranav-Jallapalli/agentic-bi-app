function QuestionPanel({
  question,
  setQuestion,
  authUser,
  activeUserId,
  setActiveUserId,
  workspaceSearch,
  setWorkspaceSearch,
  filteredWorkspaces,
  selectedWorkspaceId,
  setSelectedWorkspaceId,
  workspaceName,
  setWorkspaceName,
  workspaceShared,
  setWorkspaceShared,
  onCreateWorkspace,
  onAsk,
  loading,
  result,
  onSaveReport,
  savingReport,
  onExportResult,
  error,
}) {
  return (
    <section className="panel input-panel">
      <label htmlFor="question">Business question</label>
      <textarea
        id="question"
        rows="4"
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
      />

      {!authUser && (
        <div className="workspace-controls">
          <label htmlFor="userSelect">Active user</label>
          <div className="workspace-row">
            <select id="userSelect" value={activeUserId} onChange={(event) => setActiveUserId(event.target.value)}>
              <option value="demo-user">demo-user</option>
              <option value="alice">alice</option>
              <option value="bob">bob</option>
            </select>
          </div>
        </div>
      )}

      <div className="workspace-controls">
        <label htmlFor="workspaceSelect">Workspace</label>
        <div className="workspace-row">
          <input
            type="text"
            value={workspaceSearch}
            onChange={(event) => setWorkspaceSearch(event.target.value)}
            placeholder="Filter workspaces"
          />

          <select
            id="workspaceSelect"
            value={selectedWorkspaceId}
            onChange={(event) => setSelectedWorkspaceId(event.target.value)}
          >
            {filteredWorkspaces.length === 0 ? (
              <option value="">No workspaces yet</option>
            ) : (
              filteredWorkspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}{workspace.shared ? ' • Shared' : ''}
                </option>
              ))
            )}
          </select>

          <input
            type="text"
            value={workspaceName}
            onChange={(event) => setWorkspaceName(event.target.value)}
            placeholder="New workspace"
          />

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={workspaceShared}
              onChange={(event) => setWorkspaceShared(event.target.checked)}
            />
            Share with team
          </label>

          <button type="button" className="secondary-button" onClick={onCreateWorkspace}>
            Add workspace
          </button>
        </div>
      </div>

      <div className="action-row">
        <button onClick={onAsk} disabled={loading || !question.trim()}>
          {loading ? 'Analyzing...' : 'Ask platform'}
        </button>

        {result && (
          <>
            <button className="secondary-button" onClick={onSaveReport} disabled={savingReport}>
              {savingReport ? 'Saving...' : 'Save report'}
            </button>
            <button type="button" className="secondary-button" onClick={() => onExportResult('json')}>
              Export JSON
            </button>
            <button type="button" className="secondary-button" onClick={() => onExportResult('csv')}>
              Export CSV
            </button>
          </>
        )}
      </div>

      {error && <p className="error">{error}</p>}
    </section>
  );
}

export default QuestionPanel;
