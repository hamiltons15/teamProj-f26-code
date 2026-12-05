import { useEffect, useState } from "react";
import GameCard from "./components/GameCard";
import MatchupPage from "./components/MatchupPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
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
  const [selectedWeek, setSelectedWeek] = useState(null);

  // The Present NFL Season, provided by the server
  const [season, setSeason] = useState(null);

  // Store the logged-in user
  const [user, setUser] = useState(null);

  // Store the authentication token
  const [token, setToken] = useState(null);

  // Handle successful login
  function handleLogin(loggedInUser, authToken) {
    setUser(loggedInUser);
    setToken(authToken);
    setSelectedPage("dashboard");
  }

  // Log out the current user
  function handleLogout() {
    // Clear the logged-in user's information
    setUser(null);

    // Clear the authentication token
    setToken(null);

    // Return to the login page
    setSelectedPage("login");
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

  // Ask the server for the present season and week when the dashboard loads
  useEffect (() =>
    {
      async function loadCurrentWeek()
      {
        try
        {
          const response = await fetch("/api/matchups/current")
          if(!response.ok) throw new Error("Failed to retrieve the current week")

          const current = await response.json();

          setSeason(current.season)
          setSelectedWeek(current.week)
        }
        catch (err)
        {
          setGamesError(err.message)
        }
      }

      loadCurrentWeek();
    },
    []
  )

  // Fetch NFL games whenever the selected week changes
  useEffect(() => {
    if (season === null || selectedWeek === null) return;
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
  // Refresh the present week's games whenever the server reports to the client a score change
  useEffect( () => 
    {
      if (season === null || selectedWeek === null) return
      const scoreStream = new EventSource("/api/matchups/stream");

      scoreStream.onmessage = async (event) => 
      {
        const update = JSON.parse(event.data);
        if (update.season !== season || update.week !== selectedWeek) return;

        try
        {
          const response = await fetch(
            `/api/matchups?season=${season}&week=${selectedWeek}`
          )

          if(!response.ok) return

          const data = await response.json();

          if(Array.isArray(data)) setGames(data)

        }
        catch
        {
          // Keep showing previous scores if a refresh fails, i.e. we don't want to blow away old scores in this case.
        }
      }

      return () => scoreStream.close()
    },
    [season, selectedWeek]
  )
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
        <h1>🏈 Ball Knowledge Bulletin</h1>

        {user && (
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
          {!user && (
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
                onChange={(event) => setFavoriteTeam(event.target.value)}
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
            </div>

            {/* NFL week selection */}
            <div className="week-selector">
              <label htmlFor="nfl-week">
                Select NFL Week:
              </label>

              <select
                id="nfl-week"
                value={selectedWeek ?? ""}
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
