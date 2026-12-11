import { startServer } from "./server.js";
import { startSportsSync } from "./services/sportsSync.js"

const DEFAULT_PORT = 3001
const FAILURE_EXIT_CODE = 1

const { PORT = DEFAULT_PORT, HOST = "127.0.0.1", MONGODB_URI } = process.env
const port = Number(PORT)

if(!Number.isInteger(port) || port < 1 || port > 65535)
{
    console.error("Invalid PORT.")
    process.exit(FAILURE_EXIT_CODE)
}

if(!MONGODB_URI)
{
    console.error("Missing MONGODB_URI. Copy .env.example to .env and fill it in.")
    process.exit(FAILURE_EXIT_CODE)
}

const running = await startServer(
    { 
        port,
        host : HOST, 
        mongoUri : MONGODB_URI
    }
)
console.log("MongoDB connected")
console.log(`API listening on port ${running.port}`)

// Let the sync service determine the season
startSportsSync()