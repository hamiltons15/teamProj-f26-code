import { Server } from "socket.io"
import mongoose from "mongoose"
import { verifyToken } from "../services/token.js"
import { Matchup } from "../models/Matchup.js"

let io = null
const invalidTokenStateString = "Invalid/Expired Token"

export function attachSocket(httpServer)
{
    io = new Server
    (
        httpServer,
        {
            cors:
            {
                origin : process.env.CLIENT_ORIGIN,
                methods : ['GET', 'POST']
            }
        }
    )

    io.use((socket, next) =>
    {
        const token = socket.handshake.auth.token

        if (typeof token !== "string" || token.length === 0) return next(new Error("Authentication Required"))

        try
        {
            const payload = verifyToken(token)

            if(typeof payload.sub !== 'string') return next(new Error(invalidTokenStateString))

            socket.userId = payload.sub
            next()
        }
        catch
        {
            next(new Error(invalidTokenStateString))
        }
    })

    // Connection via Socket.IO
    io.on("connection", (socket) => 
    {
        console.log(`User ${socket.userId} Connected via Socket.IO`)

        // Joining Matchup Conversation
        socket.on("matchup:join", async (matchupId, callback) => 
        {
            try
            {
                // Validating Matchup ID
                if(!mongoose.isValidObjectId(matchupId)) return callback?.({error : "Invalid Matchup ID"})

                // Find Specific Requested Matchup
                const matchup = await Matchup.findById(matchupId)

                // Case: Invalid Matchup Entered
                if(!matchup) return callback?.({ error : "Matchup Not Found"})

                // Exiting Previous Matchup Room
                if(socket.data.activeMatchupRoom) await socket.leave(socket.data.activeMatchupRoom)

                // Creating New Room for a Matchup
                const room = `matchup:${matchup._id}`

                // Joining New Matchup Room
                await socket.join(room)

                // Saving Matchup Room Data to Socket.IO
                socket.data.activeMatchupRoom = room

                console.log(`User ${socket.userId} Joined ${room}`)

                return callback?.(
                    {
                        success : true,
                        matchupId : matchup._id.toString()
                    }
                )
            }
            catch (error)
            {
                // Failure to Join a Matchup Room
                console.error('Matchup Join Failed:', error.message)

                return callback?.({ error : "Unable to Join Matchup"})
            }
        })

        // Disconnecting a User from Socket.IO
        socket.on("disconnect", () => 
        {
            console.log(`User ${socket.userId} Disconnected from Socket.IO`)
        })
    })

    return io
}

export function getIo()
{
    return io
}