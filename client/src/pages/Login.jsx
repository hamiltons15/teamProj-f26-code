
import { useState } from "react";
import stadiumImage from "../assets/stadium.png";
import "./Login.css";
export default function Login({ onLogin }) {
    // Store the username and password entered by the user
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");

    // Track whether the request is loading
    const [loading, setLoading] = useState(false);

    // Store any login errors
    const [error, setError] = useState("");

    // Run this function when the form is submitted
    async function handleSubmit(event) {
        // Prevent the browser from refreshing the page
        event.preventDefault();

        setLoading(true);
        setError("");

        try {
            // Send credentials to the Express backend
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ username, password }),
            });

            // Read the response as text first
            const text = await response.text();

            let data;

            try {
                data = JSON.parse(text);
            } catch {
                throw new Error(
                    "Login service is unavailable or returned an invalid response."
                );
            }

            // Check whether login succeeded
            if (!response.ok) {
                throw new Error(data.error || "Login failed");
            }

            // Notify App.jsx about the successful login
            onLogin(data.user, data.token);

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
            <div className="login-card">
            <h2>Login</h2>

            <form onSubmit={handleSubmit}>
                {/* Username input */}
                <label htmlFor="username">Username</label>
                <input
                    id="username"
                    type="text"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    required
                />

                {/* Password input */}
                <label htmlFor="password">Password</label>
                <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                />

                {/* Submit button */}
                <button type="submit" disabled={loading}>
                    {loading ? "Logging in..." : "Login"}
                </button>
            </form>

            {/* Show errors if login fails */}
            {error && <p role="alert">{error}</p>}
            </div>
        </section>
        
    );
}
