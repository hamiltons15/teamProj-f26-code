import { Router } from "express"
import { Matchup } from "../models/Matchup.js"
import { HttpStatus } from "../http/status.js"
import mongoose from "mongoose"
import { Thread } from "../models/Thread.js"
import { Message } from "../models/Message.js"
import { requireAuth } from "../middleware/auth.js"
import { getIo } from "../realtime/socket.js"
import { getThreadMessages } from "../services/messages.js"

const MATCHUP_FIELDS = { externalId: 1, season: 1, week: 1, startTime: 1, homeTeam: 1, awayTeam: 1, homeScore: 1, awayScore: 1, status: 1 }
const TEAM_FIELDS = "-_id externalId name"
const MIN_MESSAGE_BODY_LENGTH = 0
const MAX_MESSAGE_BODY_LENGTH = 500

const router = Router()

router.get("/", async (request, response) => {
  const season = Number(request.query.season)
  const week = Number(request.query.week)

  if (!Number.isInteger(season) || !Number.isInteger(week)) {
    return response.status(HttpStatus.BAD_REQUEST).json({ error: "season and week must be integers" })
  }

  const matchups = await Matchup.find({ season, week }, MATCHUP_FIELDS)
    .sort({ startTime: 1 })
    .populate("homeTeam", TEAM_FIELDS)
    .populate("awayTeam", TEAM_FIELDS)

  response.json(matchups)
})

router.get("/:id/messages", requireAuth, async (request, response) =>
{
  if (!mongoose.isValidObjectId(request.params.id)) return response.status(HttpStatus.BAD_REQUEST).json({ error : "Invalid Matchup ID"})

  try
  {
    // Finding Requested Matchup's Thread
    const thread = await Thread.findOne({ matchup : request.params.id })

    if (!thread) return response.status(HttpStatus.NOT_FOUND).json({ error : "Matchup Not Found"})

    // Retrieving a Page of this Matchup's Messages, newest first
    const messages = await getThreadMessages(thread._id, { before : request.query.before })
    
    return response.status(HttpStatus.OK).json({ messages })
  }
  catch (error)
  {
    // Declaring Associated Matchup Messages could not be Retrieved
    console.error("Message Retrieval Failed:", error)

    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error : "Unable to retrieve Matchup Messages"})
  }
})

router.post("/:id/messages", requireAuth, async (request, response) => 
{
  const { content } = request.body || {}

  if(!mongoose.isValidObjectId(request.params.id)) return response.status(HttpStatus.BAD_REQUEST).json({ error : "Invalid Matchup ID"})

  // Verifying Message Content
  try
  {
    // Validating Message Content
    if
    (
      typeof content !== "string" ||
      content.trim().length === MIN_MESSAGE_BODY_LENGTH ||
      content.trim().length > MAX_MESSAGE_BODY_LENGTH
    )
    {
      // Failing to Provide Valid Message Content
      return response.status(HttpStatus.BAD_REQUEST).json({ error : "Invalid Message Content"})
    }

    // Finding Requested Matchup's Thread 
    const thread = await Thread.findOne({ matchup : request.params.id })

    // Case: Failing to Find Matchup
    if(!thread) return response.status(HttpStatus.NOT_FOUND).json({ error : "Matchup Not Found"})

    // Saving Message to MongoDB
    const message = await Message.create
    (
      {
        thread : thread._id,
        user : request.userId,
        body : content.trim()
      }
    )

    // Retrieving Populated Message
    const populatedMessage = await Message.findById(message._id)
      .populate("user", "username")

    // Broadcasting Same Message to Matchup's Socket.IO Room
    getIo()
      .to(`matchup:${request.params.id}`)
      .emit("matchup:message", { message : populatedMessage })

    return response.status(HttpStatus.CREATED).json({ message : populatedMessage })
  }
  catch (error)
  {
    // Case: Failing to populate
    console.error("Message Creation Failed:", error)

    // Failing to Send a Created Message
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error : "Unable to Send Message"})
  }
})

export default router