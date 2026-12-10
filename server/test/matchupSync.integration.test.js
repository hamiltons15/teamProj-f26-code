import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import mongoose from "mongoose"

import { Team } from "../src/models/Team.js"
import { Matchup } from "../src/models/Matchup.js"
import { Thread } from "../src/models/Thread.js"
import { League } from "../src/domain/League.js"
import { MatchupStatus } from "../src/domain/MatchupStatus.js"
import { syncMatchups } from "../src/services/matchups.js"

test("Matchup Synchronization Preserves Thread Windows", async (t) => {
    const database = "bkb_matchup_test_" + Date.now() + "_" +
        randomBytes(4).toString("hex")
    const mongoUri = "mongodb://127.0.0.1:27017/" + database

    const originalFetch = globalThis.fetch
    let events = []
    let running = false

    // Mock Example ESPN Scoreboard and Week 1 Calendar Responses
    globalThis.fetch = async (url) => {
        if (url.includes("/scoreboard")) {
            return {
                ok: true,
                json: async () => ({ events })
            }
        }

        if (url.includes("/weeks/1")) {
            return {
                ok: true,
                json: async () => ({
                    startDate: "2026-09-06T07:00:00.000Z"
                })
            }
        }

        throw new Error("Unexpected ESPN Request: " + url)
    }

    t.after(async () => {
        globalThis.fetch = originalFetch

        if (running) {
            await mongoose.connection.dropDatabase()
            await mongoose.disconnect()
        }
    })

    await mongoose.connect(mongoUri)
    running = true

    await Promise.all([
        Team.init(),
        Matchup.init(),
        Thread.init()
    ])

    const [homeTeam, awayTeam] = await Team.create([
        {
            externalId: "test-home",
            league: League.NFL,
            name: "Test Home"
        },
        {
            externalId: "test-away",
            league: League.NFL,
            name: "Test Away"
        }
    ])

    const season = 2026
    const week = 1

    function makeEvent(id, startTime) {
        return {
            id,
            date: startTime,
            season: { year: season },
            week: { number: week },
            competitions: [{
                competitors: [
                    {
                        homeAway: "home",
                        team: { id: homeTeam.externalId },
                        score: "0"
                    },
                    {
                        homeAway: "away",
                        team: { id: awayTeam.externalId },
                        score: "0"
                    }
                ]
            }],
            status: {
                type: { state: "pre" }
            }
        }
    }

    // Seed Older (Legacy) Record with Both Window Fields Missing
    const legacy = await Matchup.create({
        externalId: "legacy-matchup",
        league: League.NFL,
        season,
        week,
        startTime: new Date("2026-09-10T17:00:00.000Z"),
        homeTeam: homeTeam._id,
        awayTeam: awayTeam._id,
        status: MatchupStatus.SCHEDULED
    })

    // Seed Record with Incomplete Window
    // Synchronization MUST NOT Silently Replace Its Existing Opening Timestamp
    const partialOpening = new Date("2026-09-08T08:00:00.000Z")

    await Matchup.create({
        externalId: "partial-matchup",
        league: League.NFL,
        season,
        week,
        startTime: new Date("2026-09-10T18:00:00.000Z"),
        threadOpensAt: partialOpening,
        threadClosesAt: null,
        homeTeam: homeTeam._id,
        awayTeam: awayTeam._id,
        status: MatchupStatus.SCHEDULED
    })

    events = [
        makeEvent("new-matchup", "2026-09-10T17:00:00.000Z"),
        makeEvent("legacy-matchup", "2026-09-10T17:00:00.000Z"),
        makeEvent("partial-matchup", "2026-09-10T18:00:00.000Z")
    ]

    await syncMatchups(season, week)

    const expectedOpening = new Date("2026-09-08T07:00:00.000Z")
    const expectedClosing = new Date("2026-09-15T07:00:00.000Z")

    const created = await Matchup.findOne({
        externalId: "new-matchup"
    })

    assert.ok(created)
    assert.equal(created.threadOpensAt.getTime(), expectedOpening.getTime())
    assert.equal(created.threadClosesAt.getTime(), expectedClosing.getTime())

    const initializedLegacy = await Matchup.findById(legacy._id)

    assert.equal(
        initializedLegacy.threadOpensAt.getTime(),
        expectedOpening.getTime()
    )
    assert.equal(
        initializedLegacy.threadClosesAt.getTime(),
        expectedClosing.getTime()
    )

    const partial = await Matchup.findOne({
        externalId: "partial-matchup"
    })

    assert.equal(partial.threadOpensAt.getTime(), partialOpening.getTime())
    assert.equal(partial.threadClosesAt, null)

    // ALL Saved Matchups SHOULD Have Exactly One Thread
    assert.equal(await Thread.countDocuments(), 3)

    // ESPN Changes Game Kickoff Time because Game was Delayed
    const delayedKickoff = "2026-09-11T20:00:00.000Z"
    events = [
        makeEvent("new-matchup", delayedKickoff),
        makeEvent("legacy-matchup", "2026-09-10T17:00:00.000Z"),
        makeEvent("partial-matchup", "2026-09-10T18:00:00.000Z")
    ]

    await syncMatchups(season, week)

    const delayed = await Matchup.findOne({
        externalId: "new-matchup"
    })

    assert.equal(
        delayed.startTime.getTime(),
        new Date(delayedKickoff).getTime()
    )
    assert.equal(
        delayed.threadOpensAt.getTime(),
        expectedOpening.getTime()
    )
    assert.equal(
        delayed.threadClosesAt.getTime(),
        expectedClosing.getTime()
    )

    // Repeated Synchronization MUST NOT Create Duplicate Threads
    assert.equal(await Thread.countDocuments(), 3)
})
