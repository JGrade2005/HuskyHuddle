interface LoginPageProps {
  name: string
  onLogin: () => void
}

export default function LoginPage({ name, onLogin }: LoginPageProps) {
  return (
    <main className="login-layout">
      <section className="login-intro">
        <p className="eyebrow">Husky Huddle / UConn</p>
        <h1>Your next study circle starts here.</h1>
        <p className="intro">Meet your people. Pick a spot. Make progress together.</p>
        <div className="login-features">
          <span>01 / Find a huddle</span>
          <span>02 / Explore campus spots</span>
          <span>03 / Study together</span>
        </div>
      </section>
      <section className="panel login-card" aria-labelledby="login-heading">
        <span className="badge">Interactive prototype</span>
        <h2 id="login-heading">Welcome to Husky Huddle</h2>
        <p>Try the student experience with a sample profile.</p>
        <div className="demo-account">
          <span className="avatar" aria-hidden="true">
            {name.trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <strong>{name}</strong>
            <span>Local demo account</span>
          </div>
        </div>
        <button type="button" className="button" onClick={onLogin}>
          Enter demo
        </button>
        <p className="field-hint">
          Mock login only. No password or UConn credentials needed. You can edit your profile
          inside.
        </p>
      </section>
    </main>
  )
}
