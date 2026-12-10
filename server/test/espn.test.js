import test from "node:test"
import assert from "node:assert/strict"
import { toMatchup, toScore, fetchWeekOneStartDate } from "../src/sports/espn.js"
import { MatchupStatus } from "../src/domain/MatchupStatus.js"

// Build a minimal ESPN event (Steelers at Bengals, Nov 15), listing the away team first on purpose
function espnEvent(state, homeScore = "38", awayScore = "18")
{
    return {
        id : "401873064",
        season : { year : 2026 },
        week : { number : 10 },
        date : "2026-11-16T01:20Z",
        status : { type : { state } },
        competitions : [ {
            competitors : [
                { homeAway : "away", score : awayScore, team : { id : "23" } },
                { homeAway : "home", score : homeScore, team : { id : "4" } }
            ]
        } ]
    }
}

// Finished Game Keeps Its Scores As Numbers
test("toMatchup Maps a Final ESPN Event", () => {
    const matchup = toMatchup(espnEvent("post"))
    assert.equal(matchup.externalId, "401873064")
    assert.equal(matchup.season, 2026)
    assert.equal(matchup.week, 10)
    assert.equal(matchup.homeTeamExternalId, "4")
    assert.equal(matchup.awayTeamExternalId, "23")
    assert.equal(matchup.homeScore, 38)
    assert.equal(matchup.awayScore, 18)
    assert.equal(matchup.status, MatchupStatus.FINAL)
    assert.ok(matchup.startTime instanceof Date)
})

// Game That Has Not Begun Has No Score Yet
test("toMatchup Leaves Scores Null for Scheduled Games", () => {
    const matchup = toMatchup(espnEvent("pre", "0", "0"))
    assert.equal(matchup.status, MatchupStatus.SCHEDULED)
    assert.equal(matchup.homeScore, null)
    assert.equal(matchup.awayScore, null)
})

// Game-In-Progress Shows Its Current Score
test("toMatchup Maps An In-Progress Game", () => {
    const matchup = toMatchup(espnEvent("in", "7", "10"))
    assert.equal(matchup.status, MatchupStatus.IN_PROGRESS)
    assert.equal(matchup.homeScore, 7)
    assert.equal(matchup.awayScore, 10)
})

// Scores are Converted from Strings, Except Before a Game Begins
test("toScore Converts Scores and Hides Them Before Kickoff", () => {
    assert.equal(toScore("24", MatchupStatus.FINAL), 24)
    assert.equal(toScore("0", MatchupStatus.IN_PROGRESS), 0)
    assert.equal(toScore("0", MatchupStatus.SCHEDULED), null)
})

test("fetchWeekOneStartDate Retrieves and Parses ESPN Week 1 Metadata", async () => {
    const originalFetch = globalThis.fetch

    globalThis.fetch = async (url) => {
        assert.match(
            url,
            /seasons\/2026\/types\/2\/weeks\/1$/
        )

        return {
            ok: true,
            json: async () => ({
                startDate: "2026-09-06T07:00:00Z"
            })
        }
    }

    try {
        const startDate = await fetchWeekOneStartDate(2026)

        assert.equal(
            startDate.toISOString(),
            "2026-09-06T07:00:00.000Z"
        )
    } finally {
        globalThis.fetch = originalFetch
    }
})
