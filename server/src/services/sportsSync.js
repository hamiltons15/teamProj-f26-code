import { syncTeams } from "./teams.js"
import { syncMatchups, syncSeason, findLiveWeek } from "./matchups.js"
import { currentSeason } from "../domain/Season.js"
import { LiveWindow } from "../domain/LiveWindow.js"
import { notifyScoreUpdates } from "../realtime/scoreStream.js"

// MS in a day, therefore the sync will happen daily.
const SYNCHRONIZATION_INTERVAL_MS = 24 * 60 * 60 * 1000
const initialTally = () => ({ succeeded : 0, failed : 0, changed : 0 })

export function startSportsSync()
{
    const run = async () => {
        try
        {
            const teams = await syncTeams()
            // Recalculate the season each time the daily sync runs
            const matchups = await syncSeason(currentSeason())
            console.log(`Season sync complete: ${teams} teams, ${matchups} matchups`)
        }
        catch (error)
        {
            console.error("Synchronization failed.", error.message)
        }
    }

    // Running totals for the live sync, reported and reset every summary interval
    let tally = initialTally()

    // Refresh the current week's scores, but only while a game is live
    const pollLive = async () => 
    {
        try
        {
            const live = await findLiveWeek()
            if(!live) return

            // When syncing, pay attention to changes in score as well as how many changes in score
            const { changed } = await syncMatchups(live.season, live.week)
            tally.succeeded++
            tally.changed += changed
            if(changed > 0) notifyScoreUpdates({ season : live.season, week : live.week })
        }
        catch (error)
        {
            tally.failed++
            console.error(`[${new Date().toLocaleTimeString()}] Real-time sync failed: ${error.message}`)
        }
    }

    // Report the live sync's totals, but only if it did anything this period
    const liveSummaryReport = () => 
    {
        if(tally.succeeded + tally.failed === 0) return

        console.log(`[${new Date().toLocaleTimeString()}] Real-time sync:\n${tally.succeeded} Succeeded.\n${tally.failed} Failed.\n${tally.changed} Changed`)

        // Reset the tally after the summary report is sent out
        tally = initialTally()
    }

    run()
    const dailySync = setInterval(run, SYNCHRONIZATION_INTERVAL_MS)
    const liveSync = setInterval(pollLive, LiveWindow.POLL_INTERVAL_MS)
    const liveReport = setInterval(liveSummaryReport, LiveWindow.SUMMARY_INTERVAL_MS)

    return {
        stop()
        {
            clearInterval(dailySync)
            clearInterval(liveSync)
            clearInterval(liveReport)
        }
    }
}