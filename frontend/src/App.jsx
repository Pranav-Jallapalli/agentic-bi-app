import { useDashboard } from './hooks/useDashboard';
import AuthPanel from './components/AuthPanel';
import DashboardHeader from './components/DashboardHeader';
import AnalysisResult from './components/AnalysisResult';
import OperationsPanel from './components/OperationsPanel';
import QuestionPanel from './components/QuestionPanel';

function App() {
  const {
    question,
    setQuestion,
    result,
    savedReports,
    selectedWorkspaceId,
    setSelectedWorkspaceId,
    activeUserId,
    setActiveUserId,
    authUser,
    authMode,
    setAuthMode,
    authForm,
    setAuthForm,
    authError,
    workspaceName,
    setWorkspaceName,
    workspaceShared,
    setWorkspaceShared,
    reportSearch,
    setReportSearch,
    workspaceSearch,
    setWorkspaceSearch,
    reportSort,
    setReportSort,
    metrics,
    loading,
    savingReport,
    error,
    handleLogout,
    handleAuthSubmit,
    createWorkspace,
    askQuestion,
    saveReport,
    exportResult,
    teamSummary,
    filteredWorkspaces,
  } = useDashboard();

  return (
    <div className="app-shell">
      <DashboardHeader user={authUser} onLogout={handleLogout} />

      <main className="dashboard">
        <OperationsPanel metrics={metrics} teamSummary={teamSummary} />

        {!authUser && (
          <AuthPanel
            authMode={authMode}
            setAuthMode={setAuthMode}
            authForm={authForm}
            setAuthForm={setAuthForm}
            authError={authError}
            onSubmit={handleAuthSubmit}
          />
        )}

        <QuestionPanel
          question={question}
          setQuestion={setQuestion}
          authUser={authUser}
          activeUserId={activeUserId}
          setActiveUserId={setActiveUserId}
          workspaceSearch={workspaceSearch}
          setWorkspaceSearch={setWorkspaceSearch}
          filteredWorkspaces={filteredWorkspaces}
          selectedWorkspaceId={selectedWorkspaceId}
          setSelectedWorkspaceId={setSelectedWorkspaceId}
          workspaceName={workspaceName}
          setWorkspaceName={setWorkspaceName}
          workspaceShared={workspaceShared}
          setWorkspaceShared={setWorkspaceShared}
          onCreateWorkspace={createWorkspace}
          onAsk={askQuestion}
          loading={loading}
          result={result}
          onSaveReport={saveReport}
          savingReport={savingReport}
          onExportResult={exportResult}
          error={error}
        />

        <AnalysisResult
          result={result}
          loading={loading}
          savedReports={savedReports}
          reportSearch={reportSearch}
          setReportSearch={setReportSearch}
          reportSort={reportSort}
          setReportSort={setReportSort}
        />
      </main>
    </div>
  );
}

export default App;
