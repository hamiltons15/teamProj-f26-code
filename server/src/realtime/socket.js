import { Server } from "socket.io"
import mongoose from "mongoose"
import { verifyToken } from "../services/token.js"
import { Matchup } from "../models/Matchup.js"
import { Thread } from "../models/Thread.js"
import { User } from "../models/User.js"

export function attachSocket(httpServer)
{
    const io = new Server(httpServer, {
        cors : {
            origin : process.env.CLIENT_ORIGIN,
            methods : ["GET", "POST"]
        }
    })

    io.use(async (socket, next) => {
        const token = socket.handshake.auth?.token
        if(typeof token !== "string" || !token)
            return next(new Error("Authentication Required"))

        try
        {
            const payload = verifyToken(token)
            if(typeof payload.sub !== "string" ||
                !mongoose.isObjectIdOrHexString(payload.sub) ||
                !Number.isFinite(payload.exp) ||
                !await User.exists({ _id : payload.sub }) ||
                payload.exp * 1000 <= Date.now())
                return next(new Error("Invalid/Expired Token"))

            socket.data.userId = payload.sub
            socket.data.expiresAt = payload.exp * 1000
            next()
        }
        catch
        {
            next(new Error("Invalid/Expired Token"))
        }
    })

    io.on("connection", (socket) => {
        // Disconnect expired sessions, including tokens with unusually long lifetimes.
        let expiryTimer
        function checkExpiry()
        {
            const remaining = socket.data.expiresAt - Date.now()
            if(remaining <= 0) return socket.disconnect(true)
            expiryTimer = setTimeout(checkExpiry, Math.min(remaining, 2147483647))
            expiryTimer.unref()
        }
        socket.once("disconnect", () => clearTimeout(expiryTimer))
        checkExpiry()

        // Serialize room changes so a connection belongs to at most one matchup.
        let pending = Promise.resolve()
        socket.on("matchup:join", (matchupId, callback) => {
            const reply = typeof callback === "function" ? callback : () => {}
            pending = pending.then(async () => {
                if(!socket.connected) return
                if(Date.now() >= socket.data.expiresAt ||
                    !await User.exists({ _id : socket.data.userId }))
                {
                    reply({ error : "Invalid/Expired Token" })
                    return socket.disconnect(true)
                }
                if(typeof matchupId !== "string" || !mongoose.isObjectIdOrHexString(matchupId))
                    return reply({ error : "Invalid Matchup ID" })

                const matchup = await Matchup.findById(matchupId)
                if(!matchup || !await Thread.exists({ matchup : matchup._id }))
                    return reply({ error : "Matchup Not Found" })

                if(!socket.connected) return
                if(Date.now() >= socket.data.expiresAt) return socket.disconnect(true)
                if(socket.data.activeMatchupRoom)
                    await socket.leave(socket.data.activeMatchupRoom)

                const room = `matchup:${matchup._id}`
                if(!socket.connected) return
                await socket.join(room)
                socket.data.activeMatchupRoom = room
                reply({ success : true, matchupId : matchup._id.toString() })
            }).catch(() => reply({ error : "Unable to Join Matchup" }))
        })
    })

    return io
}
