
export default function MatchupPage({ game, onBack }) {
  return (
    <section className="matchup-page">

      {/* Return to the main dashboard */}
      <button onClick={onBack}>
        ← Back to Dashboard
      </button>

      <h2>
        {game.awayTeam?.name ?? "Unknown Team"} vs.{" "}
        {game.homeTeam?.name ?? "Unknown Team"}
      </h2>

      {/* Display matchup information */}
      <p>Game Status: {game.status}</p>

      <h3>
        {game.awayScore ?? "-"} - {game.homeScore ?? "-"}
      </h3>

      <p>
        Game Date:{" "}
        {game.startTime
          ? new Date(game.startTime).toLocaleString()
          : "Date unavailable"}
      </p>

      <hr />

      {/* Messaging will be connected later */}
      <h3>Game Discussion</h3>
      <p>
        Matchup-specific messaging will be added here.
      </p>

    </section>
  );
}
