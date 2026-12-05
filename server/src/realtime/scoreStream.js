const SCORE_PULSE_MS = 25 * 1000

// Every dashboard is actively on the look out for score updates
const clients = new Set()

// We want to hold the request open and register this client for updates accordingly
export function subscribe(request, response)
{
    response.set
    (
        {
            "Content-Type" : "text/event-stream",
            "Cache-Control" : "no-cache",
            "Connection" : "keep-alive"
        }
    )
    response.flushHeaders()

    clients.add(response)

    // Send a message periodically so the connection is not closed as a result of being perceived as 'idle'
    const streamHeartbeat = setInterval(() => response.write(": heartbeat\n\n"), SCORE_PULSE_MS)

    request.on("close", () => 
        {
            clearInterval(streamHeartbeat)
            clients.delete(response)
        }
    )
}

// Inform every watching dashboard of a score change. 
// (for a given week i.e., we don't have to worry about games from week 4 and week 5 being played simultaneously.)
export function notifyScoreUpdates(updateLoad)
{
    const message = `data: ${JSON.stringify(updateLoad)}\n\n`
    for(const client of clients) client.write(message)
}