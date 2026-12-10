import { Router } from "express"
import { Matchup } from "../models/Matchup.js"
import { HttpStatus } from "../http/status.js"
import { subscribe } from "../realtime/scoreStream.js"
import { requireDatabase } from "../middleware/requireDatabase.js"
import { getCurrentWeek } from "../services/matchups.js"

const MATCHUP_FIELDS = { _id: 1, externalId: 1, season: 1, week: 1, startTime: 1, homeTeam: 1, awayTeam: 1, homeScore: 1, awayScore: 1, status: 1, threadOpensAt: 1, threadClosesAt: 1 }
const TEAM_FIELDS = "-_id externalId name"

const router = Router()
// Keep a connection open and push a notice whenever a week's scores change
router.get("/stream", subscribe)
router.get("/current", requireDatabase, async (request, response) =>
  {
    const current = await getCurrentWeek()
    // Return 503 when the schedule is unavailable
    if(!current) return response.status(HttpStatus.SERVICE_UNAVAILABLE).json({ error: "Regular-season schedule unavailable. Please try again." })
    response.json(current)
  }
)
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

export default router