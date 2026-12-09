import { Team } from "../models/Team.js"
import { Matchup } from "../models/Matchup.js"
import { fetchMatchups } from "../sports/espn.js"
import { League } from "../domain/League.js"
import { MatchupStatus } from "../domain/MatchupStatus.js"
import { LiveWindow } from "../domain/LiveWindow.js"
import { selectCurrentWeek } from "../domain/CurrentWeek.js"
import { currentSeason } from "../domain/Season.js"
import { ensureThreads } from "./threads.js"

const FIRST_WEEK = 1
const REGULAR_SEASON_WEEKS = 18

export async function syncMatchups(season, week)
{
    const matchups = await fetchMatchups(season, week)
    
    const teams = await Team.find({ league : League.NFL })
    const teamIdsByExternalId = new Map(teams.map(team => [team.externalId, team._id]))

    const operations = matchups
        .filter(matchup =>
            teamIdsByExternalId.has(matchup.homeTeamExternalId)
            &&
            teamIdsByExternalId.has(matchup.awayTeamExternalId)
        )
        .map(({ homeTeamExternalId, awayTeamExternalId, ...matchup}) => (
            {
                updateOne: 
                {
                    filter:
                    {
                        league : matchup.league,
                        externalId : matchup.externalId
                    },
                    update:
                    {
                        $set:
                        {
                            ...matchup,
                            homeTeam : teamIdsByExternalId.get(homeTeamExternalId),
                            awayTeam : teamIdsByExternalId.get(awayTeamExternalId)
                        }
                    },
                    upsert : true
                }
            }
        ))

    // Nothing to save, e.g. a week ESPN has no games for yet
    if(operations.length === 0) return { count : 0, changed : 0 }

    const result = await Matchup.bulkWrite(operations)

    // Make sure every saved matchup has its thread
    const externalIds = operations.map(operation => operation.updateOne.filter.externalId)
    const saved = await Matchup.find(
        { 
            league : League.NFL, 
            externalId : { $in : externalIds } 
        }, 
        { _id : 1 }
    )
    await ensureThreads(saved.map(matchup => matchup._id))

    return{
        count : operations.length,
        changed : result.modifiedCount + result.upsertedCount
    }
}

export async function syncSeason(season) {
    let total = 0
    for (let week = FIRST_WEEK; week <= REGULAR_SEASON_WEEKS; week++)
    {
        total += (await syncMatchups(season, week)).count
    }
    return total
}

export async function findLiveWeek(now = new Date())
{
    const matchup = await Matchup.findOne
    (
        {
            status : { $ne : MatchupStatus.FINAL },
            startTime : 
            {
                $lte : new Date(now.getTime() + LiveWindow.PREGAME_MS),
                $gte : new Date(now.getTime() - LiveWindow.MAX_GAME_LENGTH_MS)
            }
        },
        { season : 1, week : 1}
    )

    return matchup 
        ? { season : matchup.season, week : matchup.week } 
        : null
}

// Resolve the dashboard week using the current and preceding stored seasons.
export async function getCurrentWeek(now = new Date())
{
    const season = currentSeason(now)
    // Retrieve regular-season dates for both seasons
    const matchups = await Matchup.find(
        { league : League.NFL, season : { $in : [season, season - 1] }, week : { $gte : FIRST_WEEK, $lte : REGULAR_SEASON_WEEKS } },
        { _id : 0, season : 1, week : 1, startTime : 1 }
    ).lean()
    return selectCurrentWeek(matchups, now)
}
