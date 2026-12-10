import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import mongoose from "mongoose"
import { startServer } from "../src/server.js"
import { Team } from "../src/models/Team.js"
import { Matchup } from "../src/models/Matchup.js"
import { Thread } from "../src/models/Thread.js"
import { Message } from "../src/models/Message.js"
import { League } from "../src/domain/League.js"
import { MatchupStatus } from "../src/domain/MatchupStatus.js"
import { HttpStatus } from "../src/http/status.js"

test("Messages Integration", async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex")

    const database = "bkb_messages_test_" + Date.now() + "_" +
        randomBytes(4).toString("hex")
    const mongoUri = "mongodb://127.0.0.1:27017/" + database
    let running

    t.after(async () => {
        try {
            if(running) await running.close()
        }
        finally {
            const cleanupConnection = mongoose.createConnection(mongoUri)
            try {
                await cleanupConnection.asPromise()
                await cleanupConnection.dropDatabase()
            }
            finally {
                await cleanupConnection.close()
            }
        }
    })

    running = await startServer({ port : 0, mongoUri })
    const base = "http://127.0.0.1:" + running.port

    // Registering User and Obtaining an Authentication Token
    const registration = await fetch(base + "/api/auth/register", {
        method : "POST",
        headers : { "Content-Type" : "application/json" },
        body : JSON.stringify({
            username : "message_user",
            password : "ExamplePassword123"
        })
    })

    assert.equal(registration.status, HttpStatus.CREATED)
    const account = await registration.json()
    const token = account.token

    // Creating Teams and Two Matchups for Testing
    const [homeTeam, awayTeam] = await Team.create([
        {
            externalId : "message-test-home",
            league : League.NFL,
            name : "Test Home"
        },
        {
            externalId : "message-test-away",
            league : League.NFL,
            name : "Test Away"
        }
    ])

    const now = Date.now()

    const [openMatchup, closedMatchup] = await Matchup.create([
        {
            externalId : "message-test-open",
            league : League.NFL,
            season : 2099,
            week : 1,
            startTime : new Date(now + 86400000),
            threadOpensAt : new Date(now - 60000),
            threadClosesAt : new Date(now + 60000),
            homeTeam : homeTeam._id,
            awayTeam : awayTeam._id,
            status : MatchupStatus.SCHEDULED
        },
        {
            externalId : "message-test-closed",
            league : League.NFL,
            season : 2099,
            week : 2,
            startTime : new Date(now - 86400000),
            threadOpensAt : new Date(now - 120000),
            threadClosesAt : new Date(now - 60000),
            homeTeam : homeTeam._id,
            awayTeam : awayTeam._id,
            status : MatchupStatus.FINAL
        }
    ])

    const [openThread, closedThread] = await Thread.create([
        { matchup : openMatchup._id },
        { matchup : closedMatchup._id }
    ])

    // Seeding Historical Message in the Closed Thread
    await Message.create({
        thread : closedThread._id,
        user : account.user.id,
        body : "Historical Message"
    })

    const sendRequest = (matchupId, method = "GET", body, authenticated = true) => {
        const headers = {}
        if(authenticated) headers.Authorization = "Bearer " + token
        if(body !== undefined) headers["Content-Type"] = "application/json"

        return fetch(
            base + "/api/matchups/" + matchupId + "/messages",
            {
                method,
                headers,
                ...(body !== undefined ? { body : JSON.stringify(body) } : {})
            }
        )
    }

    await t.test("Rejects Unauthenticated Message Retrieval", async () => {
        const response = await sendRequest(openMatchup._id, "GET", undefined, false)
        assert.equal(response.status, HttpStatus.UNAUTHORIZED)
    })

    await t.test("Creates A Message In An Open Thread", async () => {
        const response = await sendRequest(
            openMatchup._id,
            "POST",
            {
                body : "  Hello, Matchup Room!  ",
                userId : new mongoose.Types.ObjectId().toString()
            }
        )

        assert.equal(response.status, HttpStatus.CREATED)

        const result = await response.json()
        assert.equal(result.message.body, "Hello, Matchup Room!")
        assert.equal(result.message.user.username, "message_user")
        assert.equal(result.message.user._id, account.user.id)

        const stored = await Message.findOne({ thread : openThread._id })
        assert.ok(stored)
        assert.equal(stored.body, "Hello, Matchup Room!")
        assert.equal(stored.user.toString(), account.user.id)
    })

    await t.test("Rejects Invalid Message Bodies", async () => {
        const invalidBodies = [
            "",
            "   ",
            "x".repeat(501),
            123
        ]

        for(const body of invalidBodies) {
            const response = await sendRequest(
                openMatchup._id,
                "POST",
                { body }
            )
            assert.equal(response.status, HttpStatus.BAD_REQUEST)
        }

        assert.equal(
            await Message.countDocuments({ thread : openThread._id }),
            1
        )
    })

    await t.test("Rejects Message Creation in a Closed Thread", async () => {
        const response = await sendRequest(
            closedMatchup._id,
            "POST",
            { body : "This Should Not Be Accepted." }
        )

        assert.equal(response.status, HttpStatus.CONFLICT)
        assert.deepEqual(await response.json(), {
            error : "This Matchup Thread is Closed."
        })

        assert.equal(
            await Message.countDocuments({ thread : closedThread._id }),
            1
        )
    })

    await t.test("Allows Historical Messages To Be Retrieved After Closure", async () => {
        const response = await sendRequest(closedMatchup._id)

        assert.equal(response.status, HttpStatus.OK)

        const result = await response.json()
        assert.equal(result.messages.length, 1)
        assert.equal(result.messages[0].body, "Historical Message")
        assert.equal(result.messages[0].user.username, "message_user")
    })

    await t.test("Returns 404 Error Code for a Nonexistent Matchup", async () => {
        const missingId = new mongoose.Types.ObjectId()
        const response = await sendRequest(missingId)

        assert.equal(response.status, HttpStatus.NOT_FOUND)
    })
})
