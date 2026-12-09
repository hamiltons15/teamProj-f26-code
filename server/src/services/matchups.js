import { Team } from "../models/Team.js"
import { Matchup } from "../models/Matchup.js"
import { fetchMatchups, fetchWeekOneStartDate } from "../sports/espn.js"
import { League } from "../domain/League.js"
import { MatchupStatus } from "../domain/MatchupStatus.js"
import { LiveWindow } from "../domain/LiveWindow.js"
import { rolloverForWeek } from "../domain/WeekRollover.js"
import { selectCurrentWeek } from "../domain/CurrentWeek.js"
import { currentSeason } from "../domain/Season.js"
import { ensureThreads } from "./threads.js"

const FIRST_WEEK = 1
const REGULAR_SEASON_WEEKS = 18

const weekOneStartDates = new Map()

async function getWeekOneStartDate(season)
{
    if (!weekOneStartDates.has(season)) {
        const request = fetchWeekOneStartDate(season).catch(error => {
            if (weekOneStartDates.get(season) === request) {
                weekOneStartDates.delete(season)
            }
            throw error
        })

        weekOneStartDates.set(season, request)
    }

    return weekOneStartDates.get(season)
}

export async function syncMatchups(season, week)
{
    const matchups = await fetchMatchups(season, week)

    const teams = await Team.find({ league : League.NFL })
    const teamIdsByExternalId = new Map(teams.map(team => [team.externalId, team._id]))

    const validMatchups = matchups
        .filter(matchup =>
            teamIdsByExternalId.has(matchup.homeTeamExternalId)
            &&
            teamIdsByExternalId.has(matchup.awayTeamExternalId)
        )

    // Nothing To Save, e.g. Week ESPN has NO GAMES FOR YET
    if(validMatchups.length === 0) return { count : 0, changed : 0 }

    // Calculate Thread Window from the Stable Week 1 Calendar Anchor.
    const weekOneStartDate = await getWeekOneStartDate(season)
    const threadOpensAt = rolloverForWeek(weekOneStartDate, week)
    const threadClosesAt = rolloverForWeek(weekOneStartDate, week + 1)

    const operations = validMatchups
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
                        },
                        $setOnInsert:
                        {
                            threadOpensAt,
                            threadClosesAt
                        }
                    },
                    upsert : true
                }
            }
        ))

    const result = await Matchup.bulkWrite(operations)

    // Initialize Older Records ONLY When Both Window Fields are Missing or NULL
    // Existing Windows Are Never Overwritten by Routine ESPN Synchronization
    const externalIds = operations.map(operation => operation.updateOne.filter.externalId)

    await Matchup.updateMany(
        {
            league : League.NFL,
            externalId : { $in : externalIds },
            threadOpensAt : null,
            threadClosesAt : null
        },
        {
            $set:
            {
                threadOpensAt,
                threadClosesAt
            }
        }
    )

    // Make Sure Every Saved Matchup Has Its Thread
    const saved = await Matchup.find(
        {
            league : League.NFL,
            externalId : { $in : externalIds }
        },
        { _id : 1 }
    )

    await ensureThreads(saved.map(matchup => matchup._id))

    return {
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

// Resolving Dashboard Week Using Current and Preceding Stored Seasons
export async function getCurrentWeek(now = new Date())
{
    const season = currentSeason(now)

    // Retrieve Regular Season Dates for Both Seasons
    const matchups = await Matchup.find(
        {
            league : League.NFL,
            season : { $in : [season, season - 1] },
            week : { $gte : FIRST_WEEK, $lte : REGULAR_SEASON_WEEKS }
        },
        { _id : 0, season : 1, week : 1, startTime : 1 }
    ).lean()

    return selectCurrentWeek(matchups, now)
}
