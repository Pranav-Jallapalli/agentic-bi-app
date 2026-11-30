function DashboardHeader({ user, onLogout }) {
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">Product Intelligence</p>
        <h1>Agentic BI Platform</h1>
      </div>

      <div className="auth-header">
        {user ? (
          <>
            <span>{user.name}</span>
            <button type="button" className="secondary-button" onClick={onLogout}>Logout</button>
          </>
        ) : (
          <span>Demo mode</span>
        )}
      </div>
    </header>
  );
}

export default DashboardHeader;
