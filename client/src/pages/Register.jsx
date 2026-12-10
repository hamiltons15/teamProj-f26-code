import { useState } from "react";
import stadiumImage from "../assets/stadium.png";
import "./Login.css";


export default function Register({ onRegister }) {
  // Store the user's input
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Track loading and errors
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    // Check whether passwords match
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    // Basic frontend validation
    // Normalize the username before checking its format
    if (!/^[a-z0-9_]{3,30}$/.test(username.trim().toLowerCase())) {
      setError("Username must be 3 to 30 characters and contain only letters, numbers, or underscores.");
      return;
    }

    // Count password characters instead of UTF-16 units
    if ([...password].length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    // Check the bcrypt password byte limit
    if (new TextEncoder().encode(password).length > 72) {
      setError("Password must not exceed 72 UTF-8 bytes.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      // Parse response safely
      const text = await response.text();
      let data;

      try {
        data = JSON.parse(text);
      } catch {
        throw new Error("Registration service is unavailable.");
      }

      if (!response.ok) {
        throw new Error(data.error || "Registration failed.");
      }

      // Notify App.jsx about successful registration
      onRegister(data.user, data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="login-page">
      <div className="login-hero">
        <img
          src={stadiumImage}
          alt="Football stadium"
          className="login-stadium-image"
        />
      </div>
      <div className="login-card" register-card>
        <h2>Create Account</h2>

        <form onSubmit={handleSubmit}>
          <label htmlFor="register-username">Username</label>
          <input
            id="register-username"
            aria-describedby="username-requirements"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />

          {/* Display the username requirements */}
          <small id="username-requirements">
            3 to 30 characters. Letters, numbers, and underscores only.
            Usernames must be unique and are stored in lowercase.
          </small>

          <label htmlFor="register-password">Password</label>
          <input
            id="register-password"
            aria-describedby="password-requirements"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />

          {/* Display the password requirements */}
          <small id="password-requirements">
            At least 8 characters.
          </small>

          <label htmlFor="confirm-password">Confirm Password</label>
          <input
            id="confirm-password"
            aria-describedby="confirm-password-requirements"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
          />

          <small id="confirm-password-requirements">
            Must match your password exactly.
          </small>

          <button type="submit" disabled={loading}>
            {loading ? "Creating account..." : "Register"}
          </button>
        </form>

        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
