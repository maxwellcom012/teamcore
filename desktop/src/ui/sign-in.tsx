import { useState } from "react";
import type { StudioRuntime } from "../runtime";
import type { StudioSession } from "../core/contracts";

export function SignIn({
  runtime,
  onSignedIn,
}: {
  runtime: StudioRuntime;
  onSignedIn: (session: StudioSession) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = runtime.auth.configured();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await runtime.auth.signIn(email.trim(), password);
    setBusy(false);
    if (result.ok) onSignedIn(result.value);
    else setError(result.error.userMessage);
  };

  return (
    <div className="auth">
      <form className="card" onSubmit={submit}>
        <div className="tc-mark" role="img" aria-label="TeamCore Studio">TC</div>
        <h1>TeamCore Studio</h1>
        <p className="sub">Sign in with your TeamCore account. Your videos stay on this computer.</p>
        {!configured && (
          <p className="notice warn">
            This computer is not connected to TeamCore yet. Add the connection details to the app
            settings file, then restart.
          </p>
        )}
        <input
          type="email"
          placeholder="Email"
          value={email}
          autoComplete="username"
          onChange={(e) => setEmail(e.target.value)}
          disabled={!configured || busy}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          autoComplete="current-password"
          onChange={(e) => setPassword(e.target.value)}
          disabled={!configured || busy}
        />
        {error && <p className="notice error">{error}</p>}
        <button type="submit" className="primary" disabled={!configured || busy || !email || !password}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
