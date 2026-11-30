function AuthPanel({ authMode, setAuthMode, authForm, setAuthForm, authError, onSubmit }) {
  return (
    <section className="panel auth-panel">
      <div className="auth-toggle-row">
        <button
          type="button"
          className={authMode === 'login' ? 'secondary-button active' : 'secondary-button'}
          onClick={() => setAuthMode('login')}
        >
          Sign in
        </button>
        <button
          type="button"
          className={authMode === 'register' ? 'secondary-button active' : 'secondary-button'}
          onClick={() => setAuthMode('register')}
        >
          Register
        </button>
      </div>

      <form onSubmit={onSubmit} className="auth-form">
        {authMode === 'register' && (
          <label>
            Name
            <input
              type="text"
              value={authForm.name}
              onChange={(event) => setAuthForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>
        )}

        <label>
          Email
          <input
            type="email"
            value={authForm.email}
            onChange={(event) => setAuthForm((current) => ({ ...current, email: event.target.value }))}
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={authForm.password}
            onChange={(event) => setAuthForm((current) => ({ ...current, password: event.target.value }))}
          />
        </label>

        {authError && <p className="error">{authError}</p>}

        <button type="submit">{authMode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
    </section>
  );
}

export default AuthPanel;
