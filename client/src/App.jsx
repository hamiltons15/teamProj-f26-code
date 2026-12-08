import { useEffect, useRef, useState } from "react";
import GameCard from "./components/GameCard";
import MatchupPage from "./components/MatchupPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import football0001 from "./assets/football0001.png";
import footballGif from "./assets/football.gif"
import "./App.css";

export default function App() {
  // Track the selected page
  const [selectedPage, setSelectedPage] = useState("dashboard");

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

  // Store which NFL week the user wants to view
  const [selectedWeek, setSelectedWeek] = useState(12);

  // Determine the current NFL season
  const now = new Date();
  const season =
    now.getMonth() < 2
      ? now.getFullYear() - 1
      : now.getFullYear();


  // Store the logged-in user
  const [user, setUser] = useState(null);

  // Store the authentication token
  const [token, setToken] = useState(null);
  const [restoringSession, setRestoringSession] = useState(() => Boolean(sessionStorage.getItem("bkbToken")));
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
    if (!savedToken) return;

    let cancelled = false;
    async function restoreSession() {
      try {
        const response = await fetch("/api/auth/me", {
          headers: { Authorization: "Bearer " + savedToken },
        });
        if (cancelled) return;
        if (response.status === 401) {
          sessionStorage.removeItem("bkbToken");
          setSessionError("Your session has expired. Please log in again.");
          return;
        }
        if (!response.ok) {
          throw new Error("Unable to restore your session. Refresh to try again or log in.");
        }
        const data = await response.json();
        if (cancelled) return;
        setUser(data.user);
        setToken(savedToken);
        setFavoriteTeam(data.user.favoriteTeam ?? "");
      } catch (err) {
        if (!cancelled) setSessionError(err.message);
      } finally {
        if (!cancelled) setRestoringSession(false);
      }
    }
    restoreSession();
    return () => { cancelled = true; };
  }, []);

  // Save authenticated preferences before updating the dashboard
  async function handleFavoriteTeamChange(event) {
    const nextTeam = event.target.value;
    if (restoringSession || savingFavorite) return;
    setFavoriteError("");

    // Preserve the existing local-only selection for guests
    if (!user || !token) {
      setFavoriteTeam(nextTeam);
      return;
    }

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

  // Request NFL teams when the component loads
  useEffect(() => {
    async function loadTeams() {
      try {
        const response = await fetch("/api/teams");

        if (!response.ok) {
          throw new Error("Failed to retrieve NFL teams");
        }

        const data = await response.json();
        setTeams(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    loadTeams();
  }, []);

  // Fetch NFL games whenever the selected week changes
  useEffect(() => {
    let cancelled = false;

    async function loadGames() {
      // Reset loading state when changing weeks
      setGamesLoading(true);
      setGamesError("");
      setGames([]);

      try {
        const response = await fetch(
          `/api/matchups?season=${season}&week=${selectedWeek}`
        );

        if (!response.ok) {
          throw new Error("Failed to load NFL games");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Invalid NFL matchup data");
        }

        if (!cancelled) {
          setGames(data);
        }

      } catch (err) {
        if (!cancelled) {
          setGamesError(err.message);
        }

      } finally {
        if (!cancelled) {
          setGamesLoading(false);
        }
      }
    }

    loadGames();

    return () => {
      cancelled = true;
    };
  }, [season, selectedWeek]);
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
          <button onClick={() => setSelectedPage("dashboard")}>
            Dashboard
          </button>

          <button onClick={() => setSelectedPage("teams")}>
            NFL Teams
          </button>

          {/* Show Login and Register when logged out */}
          {!user && !restoringSession && (
            <>
              <button onClick={() => setSelectedPage("login")}>
                Login
              </button>

              <button onClick={() => setSelectedPage("register")}>
                Register
              </button>
            </>
          )}

          {/* Show username and Logout when logged in */}
          {user && (
            <>
              <span>Welcome, {user.username}! </span>

              <button onClick={handleLogout}>
                Logout
              </button>
            </>
          )}

        </nav>
      </header>

      <main>
        {restoringSession && <p>Restoring session...</p>}
        {sessionError && <p role="alert">{sessionError}</p>}

        {/* Dashboard page */}
        {selectedPage === "dashboard" && (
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

            {/* NFL week selection */}
            <div className="week-selector">
              <label htmlFor="nfl-week">
                Select NFL Week:
              </label>

              <select
                id="nfl-week"
                value={selectedWeek}
                onChange={(event) =>
                  setSelectedWeek(Number(event.target.value))
                }
              >
                {Array.from({ length: 18 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    Week {index + 1}
                  </option>
                ))}
              </select>

              <p>{season} NFL Season</p>
            </div>

            {/* Loading state */}
            {gamesLoading && <p>Loading games...</p>}

            {/* Error state */}
            {gamesError && (
              <p role="alert">{gamesError}</p>
            )}

            {/* Display a message when no games are available */}
            {!gamesLoading && !gamesError && games.length === 0 && (
              <p>No games available for Week {selectedWeek}.</p>
            )}

            {/* Display NFL games */}
            {!gamesLoading && !gamesError && (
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
        {selectedPage === "matchup" && selectedGame && (
          <MatchupPage
            game={selectedGame}
            onBack={() => setSelectedPage("dashboard")}
          />
        )}

        {/* NFL Teams page */}
        {selectedPage === "teams" && (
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
        {selectedPage === "login" && (
          <Login onLogin={handleLogin} />
        )}

        {/* Registration page */}
        {selectedPage === "register" && (
          <Register onRegister={handleLogin} />
        )}
      </main>
    </div>
  );
}
