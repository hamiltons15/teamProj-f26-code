import footballCartoon from "../assets/footballcartoon.png";

export default function GameCard({ game, onSelect }) {
  return (
    <article
      className="game-card"
      onClick={() => onSelect(game)}
      tabIndex={0}
      role="button"
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(game);
        }
      }}

    >

      {/* Display the participating teams */}
      <h3>
        {game.awayTeam?.name ?? "Unknown Team"}
        {" vs. "}
        {game.homeTeam?.name ?? "Unknown Team"}
      </h3>

      {/* Display the game status */}
      <p>Status: {game.status}</p>

      {/* Display the scores */}
      <p>
        Score: {game.awayScore ?? "-"} - {game.homeScore ?? "-"}
      </p>

      {/* Display the game date */}
      <p>
        Date: {new Date(game.startTime).toLocaleString()}
      </p>
       {/* Transparent football background */}
      <img
        src={footballCartoon}
        alt=""
        aria-hidden="true"
        className="game-card-watermark"
      />
    </article>
  );
}
