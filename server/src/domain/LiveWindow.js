export const LiveWindow = Object.freeze
(
    {
        POLL_INTERVAL_MS :  10 * 1000, // check for live games every 10 seconds
        SUMMARY_INTERVAL_MS : 5 * 60 * 1000, // report live sync totals every 5 minutes
        PREGAME_MS : 15 * 60 * 1000, // start polling 15 mins BEFORE kick-off
        MAX_GAME_LENGTH_MS : 5 * 60 * 60 * 1000 // stop treating a game as 'live' after 5 hours
    }
)