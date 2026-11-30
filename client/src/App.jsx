import { useEffect, useState } from "react";
import GameCard from "./components/GameCard";
import MatchupPage from "./components/MatchupPage";
import Login from "./pages/Login";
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

  // Fetch Week 12 NFL matchups from our Express backend
  useEffect(() => {
    async function loadGames() {
      try {
        const response = await fetch(
          "/api/matchups?season=2026&week=12"
        );

        // Check if the request succeeded
        if (!response.ok) {
          throw new Error("Failed to load NFL games");
        }

        // Convert the JSON response into JavaScript data
        const data = await response.json();

        // Store the games in React state
        setGames(data);

      } catch (err) {
        setGamesError(err.message);

      } finally {
        setGamesLoading(false);
      }
    }

    loadGames();
  }, []);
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

          <button onClick={() => setSelectedPage("login")}>
            Login
          </button>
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

            <p>Week 12 — 2026 NFL Season</p>

            {/* Loading state */}
            {gamesLoading && <p>Loading games...</p>}

            {/* Error state */}
            {gamesError && (
              <p role="alert">{gamesError}</p>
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

        {selectedPage === "login" && (
          <Login onLogin={handleLogin} />
        )}
      </main>
    </div>
  );
}
