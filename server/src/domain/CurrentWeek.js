import { mostRecentRollover } from "./WeekRollover.js"

const LAST_WEEK = 18

// Select a regular-season week from stored schedule dates, not the calendar month.
export function selectCurrentWeek(matchups, now = new Date())
{
    // Determine the start of the current NFL week
    const rollover = mostRecentRollover(now).getTime()
    // Group game dates by season and week
    const seasons = new Map()
    for(const { season, week, startTime } of matchups)
    {
        if(!Number.isInteger(season) || !Number.isInteger(week) || week < 1 || week > LAST_WEEK) continue
        const time = new Date(startTime).getTime()
        if(!Number.isFinite(time)) continue
        if(!seasons.has(season)) seasons.set(season, new Map())
        const weeks = seasons.get(season)
        // Track the first and last game of each week
        const existing = weeks.get(week)
        weeks.set(week, {
            first : Math.min(existing?.first ?? time, time),
            last : Math.max(existing?.last ?? time, time)
        })
    }

    // Check the most recent season first
    for(const [season, weeks] of [...seasons].sort((a, b) => b[0] - a[0]))
    {
        // Skip seasons that have not started
        const started = [...weeks.values()].some(({ first }) =>
            mostRecentRollover(new Date(first)).getTime() <= rollover
        )
        if(!started) continue

        // A missing opening week cannot establish a reliable season boundary.
        if(!weeks.has(1)) return null

        // Find the week that matches the current rollover
        for(const [week, { first }] of weeks)
        {
            if(mostRecentRollover(new Date(first)).getTime() === rollover)
                return { season, week }
        }

        // Retain Week 18 after its final scheduled week has rolled over.
        const last = weeks.get(LAST_WEEK)
        if(last && mostRecentRollover(new Date(last.last)).getTime() < rollover)
            return { season, week : LAST_WEEK }

        return null
    }
    return null
}
