import mongoose from "mongoose"
import http from "node:http"
import { createApp } from "./app.js"
import { User } from "./models/User.js"
import { getJwtSecret } from "./services/token.js"
import { attachSocket } from "./realtime/socket.js"

export async function startServer({port, mongoUri, host = "127.0.0.1"})
{
    // Make sure the JWT secret is valid before connecting to MongoDB
    getJwtSecret()
    await mongoose.connect(mongoUri)

    try
    {
        // Make sure the unique username index is created before accepting requests
        await User.init()
        const app = createApp()
        const httpServer = http.createServer(app)
        const io = attachSocket(httpServer)
        app.locals.io = io

        await new Promise((resolve, reject) => {
            // Handle errors that occur when starting the server
            httpServer.once("error", reject)
            httpServer.listen(port, host, resolve)
        })

        return{
            port : httpServer.address().port,
            async close()
            {
                await new Promise(resolve => io.close(resolve))
                await mongoose.disconnect()
            }
        }
    }
    // Disconnect from MongoDB if the server fails to start
    catch(error)
    {
        await mongoose.disconnect()
        throw error
    }
}
