import { Team } from "../models/Team.js"
import { Matchup } from "../models/Matchup.js"
import { fetchMatchups } from "../sports/espn.js"
import { League } from "../domain/League.js"
import { MatchupStatus } from "../domain/MatchupStatus.js"
import { LiveWindow } from "../domain/LiveWindow.js"
import { mostRecentRollover } from "../domain/WeekRollover.js"
import { currentSeason } from "../domain/Season.js"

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
    const result = await Matchup.bulkWrite(operations)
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

// The week of the first game on or after the most recent rollover, or the season's last week once it's over
export async function getCurrentWeek(now = new Date())
{
    const season = currentSeason(now)
    const next = await Matchup.findOne
    (
        {
            season,
            startTime : { $gte : mostRecentRollover(now) }
        },
        {
            week : 1
        }
    ).sort({ startTime : 1})

    return { 
        season, 
        week : next 
            ? next.week 
            : REGULAR_SEASON_WEEKS 
    }
}