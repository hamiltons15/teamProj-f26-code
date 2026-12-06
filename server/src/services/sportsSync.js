import { syncTeams } from "./teams.js"
import { syncMatchups, syncSeason, findLiveWeek } from "./matchups.js"
import { LiveWindow } from "../domain/LiveWindow.js"
import { notifyScoreUpdates } from "../realtime/scoreStream.js"

// MS in a day, therefore the sync will happen daily.
const SYNCHRONIZATION_INTERVAL_MS = 24 * 60 * 60 * 1000

export function startSportsSync(season)
{
    const run = async () => {
        try
        {
            const teams = await syncTeams()
            const matchups = await syncSeason(season)
            console.log(`Season sync complete: ${teams} teams, ${matchups} matchups`)
        }
        catch (error)
        {
            console.error("Synchronization failed.", error.message)
        }
    }

    // Refresh the current week's scores, but only while a game is live
    const pollLive = async () => 
    {
        try
        {
            const live = await findLiveWeek()
            if(!live) return

            // When syncing, pay attention to changes in score as well as how many changes in score
            const { count, changed } = await syncMatchups(live.season, live.week)
            console.log(`[${new Date().toLocaleTimeString()}] Real-time sync complete: week ${live.week}, ${count} matchups, ${changed} changed`)
            if(changed > 0) notifyScoreUpdates( { season : live.season, week : live.week })
        }
        catch (error)
        {
            console.error(`[${new Date().toLocaleTimeString()}] Real-time sync failed.`, error.message)
        }
    }

    run()
    const dailySync = setInterval(run, SYNCHRONIZATION_INTERVAL_MS)
    const liveSync = setInterval(pollLive, LiveWindow.POLL_INTERVAL_MS)

    return {
        stop()
        {
            clearInterval(dailySync)
            clearInterval(liveSync)
        }
    }
}