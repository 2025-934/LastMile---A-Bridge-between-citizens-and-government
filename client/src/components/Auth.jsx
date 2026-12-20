
import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword
} from "firebase/auth";
import { auth } from "../firebase";

export default function Auth({ onClose, onSuccess }) {
  const [login, setLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = login
        ? await signInWithEmailAndPassword(auth, email, password)
        : await createUserWithEmailAndPassword(auth, email, password);

      onSuccess(result.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="auth-card">
        <button className="close-btn" onClick={onClose}>×</button>
        <div className="brand-mark">LM</div>
        <h2>{login ? "Welcome back!" : "Create your account"}</h2>
        <p className="muted">
          {login ? "Login to your LastMile account." :
            "Join your community on LastMile."}
        </p>

        <form onSubmit={handleSubmit}>
          <label>Email address</label>
          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="At least 6 characters"
            value={password}
            onChange={e => setPassword(e.target.value)}
            minLength={6}
            required
          />

          {error && <p className="error-message">{error}</p>}

          <button className="primary-btn full-btn" disabled={loading}>
            {loading ? "Please wait..." : login ? "Login" : "Create account"}
          </button>
        </form>

        <p className="switch-auth">
          {login ? "New to LastMile?" : "Already have an account?"}
          <button onClick={() => {
            setLogin(!login);
            setError("");
          }}>
            {login ? " Register" : " Login"}
          </button>
        </p>
      </div>
    </div>
  );
}
