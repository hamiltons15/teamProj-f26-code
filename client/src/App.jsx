import { useEffect, useRef, useState } from "react";
import GameCard from "./components/GameCard";
import MatchupPage from "./components/MatchupPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import football0001 from "./assets/football0001.png";
import footballGif from "./assets/football.gif"
import "./App.css";

const SELECTION_KEY = "bkbDashboardSelection";

// Check that the saved season and week are valid
function validSelection(value) {
  return Number.isInteger(value?.season) && value.season > 0 &&
    Number.isInteger(value.week) && value.week >= 1 && value.week <= 18;
}

// Only restore the selection for the current user
function readSelection(userId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SELECTION_KEY));
    if (saved?.userId === userId && validSelection(saved)) {
      return { season: saved.season, week: saved.week };
    }
  } catch {
    // Invalid stored JSON is treated as a missing selection.
  }
  sessionStorage.removeItem(SELECTION_KEY);
  return null;
}

// Save the selected week for this browser session
function saveSelection(userId, selection) {
  sessionStorage.setItem(SELECTION_KEY, JSON.stringify({ userId, ...selection }));
}

export default function App() {
  // Track the selected page
  const [selectedPage, setSelectedPage] = useState("login");

  // Store the NFL teams returned by the backend
  const [teams, setTeams] = useState([]);

  // Track API loading and errors
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Store the NFL games retreived from the backend
  const [games, setGames] = useState([]);

  // Track loading status for NFL games
  const [gamesLoading, setGamesLoading] = useState(true);

  //Store errors if the API request fails
  const [gamesError, setGamesError] = useState("");

  // Store the game that the user clicks on
  const [selectedGame, setSelectedGame] = useState(null);

  // Store the user's favorite NFL team
  const [favoriteTeam, setFavoriteTeam] = useState("");

  // Store the season and week together after retrieving the current NFL week
  const [selection, setSelection] = useState(null);
  const season = selection?.season;
  const selectedWeek = selection?.week;
  const [currentWeekError, setCurrentWeekError] = useState("");
  const [currentWeekAttempt, setCurrentWeekAttempt] = useState(0);


  // Store the logged-in user
  const [user, setUser] = useState(null);

  // Store the authentication token
  const [token, setToken] = useState(null);
  // Check for a saved session before displaying a page
  const [restoringSession, setRestoringSession] = useState(() => Boolean(sessionStorage.getItem("bkbToken")));
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const authenticated = Boolean(user && token && !restoringSession);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [favoriteError, setFavoriteError] = useState("");
  const [sessionError, setSessionError] = useState("");
  const sessionVersion = useRef(0);

  //Control whether the football is animated
  const [isLogoAnimated, setIsLogoAnimated] = useState(false);

  // Handle successful login
  function handleLogin(loggedInUser, authToken) {
    sessionVersion.current += 1;
    sessionStorage.setItem("bkbToken", authToken);
    // Reset the week when starting or ending a session
    sessionStorage.removeItem(SELECTION_KEY);
    setSelection(null);
    setCurrentWeekError("");
    setGames([]);
    setGamesLoading(true);
    setGamesError("");
    setRestoringSession(false);
    setSelectedGame(null);
    setUser(loggedInUser);
    setToken(authToken);
    setFavoriteTeam(loggedInUser.favoriteTeam ?? "");
    setSavingFavorite(false);
    setFavoriteError("");
    setSessionError("");
    setSelectedPage("dashboard");
  }

  // Log out the current user
  function handleLogout() {
    sessionVersion.current += 1;
    sessionStorage.removeItem("bkbToken");
    // Reset the week when starting or ending a session
    sessionStorage.removeItem(SELECTION_KEY);
    setSelection(null);
    setCurrentWeekError("");
    setRestoringSession(false);
    setSelectedGame(null);
    setTeams([]);
    setGames([]);
    setLoading(true);
    setGamesLoading(true);
    setError("");
    setGamesError("");
    setFavoriteTeam("");
    setSavingFavorite(false);
    setFavoriteError("");
    setSessionError("");
    // Clear the logged-in user's information
    setUser(null);

    // Clear the authentication token
    setToken(null);

    // Return to the login page
    setSelectedPage("login");
  }



  // Restore the authenticated user and saved preference after a page refresh
  useEffect(() => {
    const savedToken = sessionStorage.getItem("bkbToken");
    if (!savedToken) {
      sessionStorage.removeItem(SELECTION_KEY);
      setRestoringSession(false);
      return;
    }

    let cancelled = false;
    const version = sessionVersion.current;
    // Ignore requests from a previous session
    const isCurrent = () => !cancelled && version === sessionVersion.current;
    async function restoreSession() {
      try {
        const response = await fetch("/api/auth/me", {
          headers: { Authorization: "Bearer " + savedToken },
        });
        if (!isCurrent()) return;
        // Clear the saved session if the token is invalid
        if (response.status === 401) {
          sessionStorage.removeItem("bkbToken");
          sessionStorage.removeItem(SELECTION_KEY);
          setSelectedPage("login");
          setSessionError("Your session has expired. Please log in again.");
          return;
        }
        // Keep the saved token if the server is temporarily unavailable
        if (!response.ok) {
          throw new Error("Unable to restore your session. Refresh to try again or log in.");
        }
        const data = await response.json();
        if (!isCurrent()) return;
        if (!data.user?.id) throw new Error("Invalid session response.");
        setUser(data.user);
        setToken(savedToken);
        setFavoriteTeam(data.user.favoriteTeam ?? "");
        setSessionError("");
        setSelectedPage("dashboard");
      } catch (err) {
        if (isCurrent()) setSessionError("Unable to restore your session. Please try again or log in.");
      } finally {
        if (isCurrent()) setRestoringSession(false);
      }
    }
    restoreSession();
    return () => { cancelled = true; };
  }, [restoreAttempt]);

  // Save authenticated preferences before updating the dashboard
  async function handleFavoriteTeamChange(event) {
    const nextTeam = event.target.value;
    if (restoringSession || savingFavorite) return;
    setFavoriteError("");

    if (!authenticated) return;

    // Ignore responses from an account that has since logged out
    const version = sessionVersion.current;
    setSavingFavorite(true);
    try {
      const response = await fetch("/api/users/team", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ favoriteTeam: nextTeam || null }),
      });
      if (version !== sessionVersion.current) return;
      if (response.status === 401) {
        handleLogout();
        setSessionError("Your session has expired. Please log in again.");
        return;
      }
      const data = await response.json().catch(() => null);
      if (version !== sessionVersion.current) return;
      if (!data) {
        throw new Error("Unable to save favorite team. Please try again.");
      }
      if (!response.ok) {
        throw new Error(data.error || "Unable to save favorite team.");
      }
      setUser(data.user);
      setFavoriteTeam(data.user.favoriteTeam ?? "");
    } catch (err) {
      if (version === sessionVersion.current) {
        setFavoriteError(err instanceof TypeError ? "Unable to save favorite team. Please try again." : err.message);
      }
    } finally {
      if (version === sessionVersion.current) setSavingFavorite(false);
    }
  }

  // Request NFL teams after authentication
  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    async function loadTeams() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/teams");

        if (!response.ok) {
          throw new Error("Failed to retrieve NFL teams");
        }

        const data = await response.json();
        if (!cancelled) setTeams(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadTeams();
    return () => { cancelled = true; };
  }, [authenticated, token]);

  const userId = user?.id;

  // Restore the saved selection or retrieve the current regular-season week
  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    const version = sessionVersion.current;
    // Ignore requests from a previous session
    const isCurrent = () => !cancelled && version === sessionVersion.current;

    async function loadCurrentWeek() {
      setCurrentWeekError("");
      // Use the saved week before requesting the current week
      const saved = readSelection(userId);
      if (saved) {
        if (isCurrent()) setSelection(saved);
        return;
      }
      try {
        const response = await fetch("/api/matchups/current");
        if (!response.ok) throw new Error("Current NFL week unavailable. Please try again.");
        const data = await response.json();
        if (!validSelection(data)) {
          throw new Error("Invalid current NFL week data.");
        }
        if (isCurrent()) {
          const next = { season: data.season, week: data.week };
          saveSelection(userId, next);
          setSelection(next);
        }
      } catch (err) {
        if (isCurrent()) setCurrentWeekError("Unable to retrieve the current NFL week. Please try again.");
      }
    }

    loadCurrentWeek();
    return () => { cancelled = true; };
  }, [authenticated, token, userId, currentWeekAttempt]);

  // Load the selected week and refresh it when the score stream reports changes.
  useEffect(() => {
    if (!authenticated || !season || !selectedWeek) return;
    let cancelled = false;
    let inFlight = false;
    let pending = false;
    const controller = new AbortController();
    const version = sessionVersion.current;
    // Ignore requests from a previous session
    const isCurrent = () => !cancelled && version === sessionVersion.current;

    async function loadGames() {
      if (!isCurrent()) return;
      // Wait for the current request before refreshing again
      if (inFlight) {
        pending = true;
        return;
      }
      inFlight = true;
      try {
        const response = await fetch(
          `/api/matchups?season=${season}&week=${selectedWeek}`,
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error("Failed to load NFL games");
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Invalid NFL matchup data");

        if (isCurrent()) {
          setGames(data);
          setGamesError("");
          // Update the open matchup without leaving its page
          setSelectedGame(previous => previous
            ? data.find(game => game.externalId === previous.externalId) ?? previous
            : null);
        }
      } catch (err) {
        if (isCurrent()) setGamesError(err.message);
      } finally {
        inFlight = false;
        if (isCurrent()) {
          setGamesLoading(false);
          if (pending) {
            pending = false;
            loadGames();
          }
        }
      }
    }

    setGamesLoading(true);
    setGamesError("");
    setGames([]);
    loadGames();

    // Listen for score updates from the backend
    const stream = new EventSource("/api/matchups/stream");
    // Refresh on connection or reconnection to recover any missed updates.
    stream.onopen = () => loadGames();
    stream.onmessage = event => {
      try {
        const update = JSON.parse(event.data);
        // Only refresh games for the selected season and week
        if (update?.season === season && update.week === selectedWeek) loadGames();
      } catch {
        // Ignore malformed notifications.
      }
    };

    return () => {
      cancelled = true;
      // Cancel requests and close the stream when leaving the week
      controller.abort();
      stream.close();
    };
  }, [authenticated, token, season, selectedWeek]);
  // Put games involving the favorite team first
  const sortedGames = [...games].sort((a, b) => {
    const aFavorite =
      a.homeTeam?.externalId === favoriteTeam ||
      a.awayTeam?.externalId === favoriteTeam;

    const bFavorite =
      b.homeTeam?.externalId === favoriteTeam ||
      b.awayTeam?.externalId === favoriteTeam;

    return Number(bFavorite) - Number(aFavorite);
  });

  return (
    <div className="app">
      {/* Application header */}
      <header>
        <h1 className="site-title">

          <span>Ball Knowledge Bulletin</span>
        </h1>
        <img
          src={isLogoAnimated ? footballGif : football0001}
          alt="Football logo"
          className="football-logo"
          onMouseEnter={() => setIsLogoAnimated(true)}
          onMouseLeave={() => setIsLogoAnimated(false)}
        />        {user && (
          <p>Welcome, {user.username}!</p>
        )}

        <nav>
          {authenticated && (
            <>
              <button onClick={() => setSelectedPage("dashboard")}>
                Dashboard
              </button>

              <button onClick={() => setSelectedPage("teams")}>
                NFL Teams
              </button>
            </>
          )}

          {/* Show Login and Register when logged out */}
          {!authenticated && !restoringSession && (
            <>
              <button onClick={() => setSelectedPage("login")}>
                Login
              </button>

              <button onClick={() => setSelectedPage("register")}>
                Register
              </button>
            </>
          )}

          {/* Show Logout when logged in */}
          {authenticated && (
            <button onClick={handleLogout}>
              Logout
            </button>
          )}

        </nav>
      </header>

      <main>
        {restoringSession && <p>Restoring session...</p>}
        {sessionError && <p role="alert">{sessionError}</p>}
        {!authenticated && !restoringSession && sessionError && sessionStorage.getItem("bkbToken") && (
          <button onClick={() => {
            setSessionError("");
            setRestoringSession(true);
            setRestoreAttempt((attempt) => attempt + 1);
          }}>
            Retry session restoration
          </button>
        )}

        {/* Dashboard page */}
        {authenticated && selectedPage === "dashboard" && (
          <section>
            <h2>NFL Dashboard</h2>

            {/* Favorite NFL team selection */}
            <div className="favorite-team-selector">
              <label htmlFor="favorite-team">
                Choose your favorite NFL team:
              </label>

              <select
                id="favorite-team"
                value={favoriteTeam}
                onChange={handleFavoriteTeamChange}
                disabled={restoringSession || savingFavorite}
              >
                <option value="">Select a team</option>

                {teams.map((team) => (
                  <option
                    key={team.externalId}
                    value={team.externalId}
                  >
                    {team.name}
                  </option>
                ))}
              </select>
              {savingFavorite && <p>Saving favorite team...</p>}
              {favoriteError && <p role="alert">{favoriteError}</p>}
            </div>

            {!selection && !currentWeekError && <p>Loading current NFL week...</p>}
            {!selection && currentWeekError && (
              <>
                <p role="alert">{currentWeekError}</p>
                <button onClick={() => {
                  setCurrentWeekError("");
                  setCurrentWeekAttempt((attempt) => attempt + 1);
                }}>Retry current week</button>
              </>
            )}

            {/* NFL week selection */}
            {selection && <div className="week-selector">
              <label htmlFor="nfl-week">
                Select NFL Week:
              </label>

              <select
                id="nfl-week"
                value={selectedWeek}
                onChange={(event) => {
                  setGames([]);
                  setGamesLoading(true);
                  setGamesError("");
                  // Save the new week so it survives a refresh
                  const next = { season, week: Number(event.target.value) };
                  saveSelection(userId, next);
                  setSelection(next);
                }}
              >
                {Array.from({ length: 18 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    Week {index + 1}
                  </option>
                ))}
              </select>

              <p>{season} NFL Season</p>
            </div>}

            {/* Loading state */}
            {selection && gamesLoading && <p>Loading games...</p>}

            {/* Error state */}
            {selection && gamesError && (
              <p role="alert">{gamesError}</p>
            )}

            {/* Display a message when no games are available */}
            {selection && !gamesLoading && !gamesError && games.length === 0 && (
              <p>No games available for Week {selectedWeek}.</p>
            )}

            {/* Display NFL games */}
            {selection && !gamesLoading && !gamesError && (
              <div className="games-grid">
                {sortedGames.map((game) => (
                  <GameCard
                    key={game.externalId}
                    game={game}
                    onSelect={(game) => {
                      setSelectedGame(game);
                      setSelectedPage("matchup");
                    }}
                  />
                ))}
              </div>
            )}
          </section>

        )}

        {/* Individual NFL matchup page */}
        {authenticated && selectedPage === "matchup" && selectedGame && (
          <MatchupPage
            game={selectedGame}
            token={token}
            onBack={() => setSelectedPage("dashboard")}
          />
        )}

        {/* NFL Teams page */}
        {authenticated && selectedPage === "teams" && (
          <section>
            <h2>NFL Teams</h2>

            {loading && <p>Loading teams...</p>}

            {error && <p role="alert">{error}</p>}

            {!loading && !error && (
              <ul>
                {teams.map((team) => (
                  <li key={team.externalId}>
                    {team.name}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Login page */}
        {!authenticated && !restoringSession && selectedPage === "login" && (
          <Login onLogin={handleLogin} />
        )}

        {/* Registration page */}
        {!authenticated && !restoringSession && selectedPage === "register" && (
          <Register onRegister={handleLogin} />
        )}
      </main>
    </div>
  );
}
