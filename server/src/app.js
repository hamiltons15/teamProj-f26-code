import express from "express"
import cors from "cors"
import mongoose from "mongoose"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import teamsRouter from "./routes/teams.js"
import matchupsRouter from "./routes/matchups.js"
import messagesRouter from "./routes/messages.js"
import { authRouter } from "./routes/auth.js"
import { usersRouter } from "./routes/users.js"
import { HttpStatus } from "./http/status.js"

const BODY_LIMIT = "16kb"

export function createApp(){
    const app = express()
    app.use(cors({ origin : process.env.CLIENT_ORIGIN }))
    app.use(express.json({ limit: BODY_LIMIT }))
    app.use("/api/teams", teamsRouter)
    app.use("/api/matchups", matchupsRouter)
    app.use("/api/matchups/:matchupId/messages", messagesRouter)

    // Set up the routes for registration, login, and user identification
    app.use("/api/auth", authRouter)
    app.use("/api/users", usersRouter)

    app.get("/api/health", (request, response) => {
        const db = mongoose.connection.readyState === mongoose.ConnectionStates.connected
            ? "connected"
            : "disconnected"
        response.json({ status : "ok", db})
    })

    app.get("/api/ready", (request, response) => {
        const ready = mongoose.connection.readyState === mongoose.ConnectionStates.connected
        response.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
            .json({ status : ready ? "ready" : "unavailable" })
    })

    // Keep unknown API requests separate from the production frontend
    if(process.env.NODE_ENV === "production")
    {
        const distDir = join(dirname(fileURLToPath(import.meta.url)), "../../client/dist")
        app.use("/api", (request, response) => {
            response.status(HttpStatus.NOT_FOUND).json({ error : "Not found." })
        })
        app.use(express.static(distDir, { index : false }))
        app.get("/", (request, response) => {
            response.sendFile(join(distDir, "index.html"))
        })
    }

    // Return an error if the JSON body is invalid or too large
    app.use((error, request, response, next) => {
        if(error.type === "entity.parse.failed")
        {
            return response.status(HttpStatus.BAD_REQUEST).json({ error : "Invalid JSON body." })
        }
        if(error.type === "entity.too.large")
        {
            return response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({ error : "Request body too large." })
        }
        next(error)
    })

    return app
}
