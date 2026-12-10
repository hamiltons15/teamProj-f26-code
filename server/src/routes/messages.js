import { Router } from "express"
import mongoose from "mongoose"
import { Matchup } from "../models/Matchup.js"
import { Thread } from "../models/Thread.js"
import { Message } from "../models/Message.js"
import { HttpStatus } from "../http/status.js"
import { requireAuth } from "../middleware/auth.js"
import { requireDatabase } from "../middleware/requireDatabase.js"
import { isThreadOpen } from "../domain/ThreadWindow.js"
import { getThreadMessages } from "../services/messages.js"
import { getIo } from "../realtime/socket.js"

const router = Router({ mergeParams : true })

// All Message Operations Require an Available Database and Authenticated User
router.use(requireDatabase, requireAuth)

// Finding Matchup and Its Associated Thread
async function findThread(request, response)
{
    const matchupId = request.params.matchupId

    if(!mongoose.isObjectIdOrHexString(matchupId))
    {
        response.status(HttpStatus.NOT_FOUND).json({ error : "Matchup Not Found." })
        return null
    }

    const matchup = await Matchup.findById(matchupId)

    if(!matchup)
    {
        response.status(HttpStatus.NOT_FOUND).json({ error : "Matchup Not Found." })
        return null
    }

    const thread = await Thread.findOne({ matchup : matchup._id })

    if(!thread)
    {
        response.status(HttpStatus.NOT_FOUND).json({ error : "Matchup Thread Not Found." })
        return null
    }

    return { matchup, thread }
}

// Retrieving Messages
// Reading Remains Available After Thread Closes.
router.get("/", async (request, response) => {
    const result = await findThread(request, response)
    if(!result) return

    const requestedLimit = Number(request.query.limit)
    const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
        ? requestedLimit
        : undefined

    const messages = await getThreadMessages(result.thread._id, {
        before : request.query.before ?? null,
        limit
    })

    response.status(HttpStatus.OK).json({ messages })
})

// Create Message Only While Its Matchup Thread is Open
router.post("/", async (request, response) => {
    const result = await findThread(request, response)
    if(!result) return

    if(!isThreadOpen(result.matchup))
    {
        return response.status(HttpStatus.CONFLICT).json({
            error : "This Matchup Thread is Closed."
        })
    }

    if(typeof request.body?.body !== "string")
    {
        return response.status(HttpStatus.BAD_REQUEST).json({
            error : "Message Body Must be a String."
        })
    }

    const body = request.body.body.trim()

    if(body.length < 1 || body.length > 500)
    {
        return response.status(HttpStatus.BAD_REQUEST).json({
            error : "Message Body Must Contain Between 1 and 500 Characters."
        })
    }

    const message = await Message.create({
        thread : result.thread._id,
        user : request.userId,
        body
    })

    await message.populate("user", "username")

    // display the new message to everyone viewing this matchup's thread
    try
    {
        getIo()?.to(`matchup:${result.matchup._id}`).emit("matchup:message", { message })
    }
    catch(error)
    {
        console.error("Message Broadcast Failed:", error)
    }

    response.status(HttpStatus.CREATED).json({ message })
})

export default router
