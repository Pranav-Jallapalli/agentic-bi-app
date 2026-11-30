import { useEffect, useState } from 'react';
import { API_BASE } from '../services/api.js';

const initialQuestion = 'What were the top five products by revenue in the latest month available?';

export const useDashboard = () => {
  const [question, setQuestion] = useState(initialQuestion);
  const [result, setResult] = useState(null);
  const [savedReports, setSavedReports] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [activeUserId, setActiveUserId] = useState('demo-user');
  const [authUser, setAuthUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('agentic-bi-auth-user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch (error) {
      return null;
    }
  });
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('agentic-bi-auth-token') || '');
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [workspaceShared, setWorkspaceShared] = useState(false);
  const [workspaceReports, setWorkspaceReports] = useState([]);
  const [reportSearch, setReportSearch] = useState('');
  const [workspaceSearch, setWorkspaceSearch] = useState('');
  const [reportSort, setReportSort] = useState('newest');
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [error, setError] = useState('');

  const getCurrentUserId = () => (authUser?.email || activeUserId || 'demo-user');

  const withAuthHeaders = (headers = {}) => ({
    ...headers,
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  });

  const loadSavedReports = async (userId = getCurrentUserId()) => {
    try {
      const response = await fetch(`${API_BASE}/api/reports?userId=${encodeURIComponent(userId)}`, {
        headers: withAuthHeaders(),
      });
      const payload = await response.json();
      setSavedReports(payload.reports || []);
    } catch (err) {
      console.warn('Unable to load saved reports.', err.message);
    }
  };

  const loadWorkspaces = async (userId = getCurrentUserId()) => {
    try {
      const response = await fetch(`${API_BASE}/api/workspaces?userId=${encodeURIComponent(userId)}`, {
        headers: withAuthHeaders(),
      });
      const payload = await response.json();
      const nextWorkspaces = payload.workspaces || [];
      setWorkspaces(nextWorkspaces);

      if (!selectedWorkspaceId && nextWorkspaces.length > 0) {
        setSelectedWorkspaceId(nextWorkspaces[0].id);
      }
    } catch (err) {
      console.warn('Unable to load workspaces.', err.message);
    }
  };

  const loadWorkspaceReports = async (workspaceId, userId = getCurrentUserId()) => {
    if (!workspaceId) {
      setWorkspaceReports([]);
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/api/workspaces/${workspaceId}/reports?userId=${encodeURIComponent(userId)}`, {
        headers: withAuthHeaders(),
      });
      const payload = await response.json();
      setWorkspaceReports(payload.reports || []);
    } catch (err) {
      console.warn('Unable to load workspace reports.', err.message);
      setWorkspaceReports([]);
    }
  };

  useEffect(() => {
    const resolvedUserId = authUser?.email || activeUserId;
    setSelectedWorkspaceId('');
    loadSavedReports(resolvedUserId);
    loadWorkspaces(resolvedUserId);
  }, [activeUserId, authUser]);

  useEffect(() => {
    if (!authToken) {
      return;
    }

    const validateSession = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/auth/me`, {
          headers: withAuthHeaders(),
        });

        if (!response.ok) {
          throw new Error('Session invalid');
        }

        const payload = await response.json();
        if (payload.user) {
          setAuthUser(payload.user);
          setActiveUserId(payload.user.email);
        }
      } catch (_error) {
        setAuthUser(null);
        setAuthToken('');
        setActiveUserId('demo-user');
        localStorage.removeItem('agentic-bi-auth-token');
        localStorage.removeItem('agentic-bi-auth-user');
      }
    };

    validateSession();
  }, [authToken]);

  useEffect(() => {
    const resolvedUserId = authUser?.email || activeUserId;
    if (selectedWorkspaceId) {
      loadWorkspaceReports(selectedWorkspaceId, resolvedUserId);
    } else {
      setWorkspaceReports([]);
    }
  }, [selectedWorkspaceId, activeUserId, authUser]);

  const askQuestion = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_BASE}/api/ask`, {
        method: 'POST',
        headers: withAuthHeaders({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ question, userId: getCurrentUserId() }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || 'Request failed.');
      }

      setResult(payload);
      await loadSavedReports();
    } catch (err) {
      setError(err.message || 'Something went wrong.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const saveReport = async () => {
    if (!result) {
      return;
    }

    setSavingReport(true);

    try {
      const response = await fetch(`${API_BASE}/api/reports`, {
        method: 'POST',
        headers: withAuthHeaders({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          question: result.question,
          summary: result.summary,
          topProduct: result.overview?.topProduct,
          totalRevenue: result.overview?.totalRevenue,
          insight: result.insight?.summary,
          recommendation: result.recommendation,
          userId: getCurrentUserId(),
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || 'Unable to save report.');
      }

      if (selectedWorkspaceId) {
        await fetch(`${API_BASE}/api/workspaces/${selectedWorkspaceId}/reports`, {
          method: 'POST',
          headers: withAuthHeaders({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            question: result.question,
            summary: result.summary,
            topProduct: result.overview?.topProduct,
            totalRevenue: result.overview?.totalRevenue,
            insight: result.insight?.summary,
            recommendation: result.recommendation,
            userId: getCurrentUserId(),
          }),
        });
        await loadWorkspaceReports(selectedWorkspaceId);
      }

      await loadSavedReports();
      await loadWorkspaces();
      setError('');
      return payload.report;
    } catch (err) {
      setError(err.message || 'Unable to save report.');
    } finally {
      setSavingReport(false);
    }
  };

  const createWorkspace = async () => {
    const trimmedName = workspaceName.trim();

    if (!trimmedName) {
      setError('A workspace name is required.');
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/api/workspaces`, {
        method: 'POST',
        headers: withAuthHeaders({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ name: trimmedName, userId: authUser?.email || activeUserId, shared: workspaceShared }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || 'Unable to create workspace.');
      }

      setWorkspaceName('');
      setWorkspaceShared(false);
      await loadWorkspaces(authUser?.email || activeUserId);
      setSelectedWorkspaceId(payload.workspace.id);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to create workspace.');
    }
  };

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setAuthError('');

    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payloadBody = authMode === 'login'
        ? { email: authForm.email, password: authForm.password }
        : { name: authForm.name, email: authForm.email, password: authForm.password };

      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payloadBody),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || 'Authentication failed.');
      }

      setAuthToken(payload.token);
      setAuthUser(payload.user);
      setActiveUserId(payload.user.email);
      localStorage.setItem('agentic-bi-auth-token', payload.token);
      localStorage.setItem('agentic-bi-auth-user', JSON.stringify(payload.user));
      setAuthForm({ name: '', email: '', password: '' });
      setError('');
    } catch (err) {
      setAuthError(err.message || 'Authentication failed.');
    }
  };

  const handleLogout = () => {
    setAuthUser(null);
    setAuthToken('');
    setActiveUserId('demo-user');
    localStorage.removeItem('agentic-bi-auth-token');
    localStorage.removeItem('agentic-bi-auth-user');
  };

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/metrics`);
        if (!response.ok) {
          throw new Error('Metrics unavailable');
        }

        const payload = await response.json();
        setMetrics(payload);
      } catch (err) {
        console.warn('Unable to load metrics.', err.message);
      }
    };

    fetchMetrics();
    const intervalId = setInterval(fetchMetrics, 10000);
    return () => clearInterval(intervalId);
  }, []);

  const filteredWorkspaces = workspaces.filter((workspace) => {
    const target = workspaceSearch.trim().toLowerCase();
    if (!target) {
      return true;
    }

    return workspace.name.toLowerCase().includes(target);
  });

  const teamSummary = {
    sharedWorkspaces: workspaces.filter((workspace) => workspace.shared).length,
    savedReports: savedReports.length,
    activeRole: authUser?.role || 'member',
  };
  const exportResult = (format = 'json') => {
    if (!result) {
      return;
    }

    const exportData = {
      generatedAt: new Date().toISOString(),
      question: result.question,
      summary: result.summary,
      answer: result.answer,
      overview: result.overview,
      insight: result.insight,
      recommendation: result.recommendation,
      data: result.data,
      chartData: result.chartData,
      regionBreakdown: result.regionBreakdown,
      ragDocuments: result.ragDocuments,
      mlAnalysis: result.mlAnalysis,
      forecast: result.forecast,
      kpiDrift: result.kpiDrift,
      llmContext: result.llmContext,
      signals: result.signals,
      anomalies: result.anomalies,
      orchestration: result.orchestration,
      evidence: result.evidence,
      agentTrace: result.agentTrace,
    };

    const jsonContent = JSON.stringify(exportData, null, 2);
    const csvRows = [
      ['Question', 'Summary', 'Answer', 'Top Product', 'Total Revenue'],
      [
        result.question || '',
        result.summary || '',
        result.answer || '',
        result.overview?.topProduct || '',
        result.overview?.totalRevenue || '',
      ],
    ];

    const csvContent = csvRows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([format === 'json' ? jsonContent : csvContent], {
      type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `agentic-bi-report.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return {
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
  };
};
