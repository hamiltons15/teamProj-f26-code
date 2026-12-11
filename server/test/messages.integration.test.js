import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import mongoose from "mongoose"
import jwt from "jsonwebtoken"
import { io } from "socket.io-client"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"
import { createToken } from "../src/services/token.js"
import { User } from "../src/models/User.js"
import { startServer } from "../src/server.js"
import { Team } from "../src/models/Team.js"
import { Matchup } from "../src/models/Matchup.js"
import { Thread } from "../src/models/Thread.js"
import { Message } from "../src/models/Message.js"
import { League } from "../src/domain/League.js"
import { MatchupStatus } from "../src/domain/MatchupStatus.js"
import { HttpStatus } from "../src/http/status.js"

test("Messages Integration", { timeout : 30000 }, async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex")

    const database = "bkb_messages_test_" + Date.now() + "_" +
        randomBytes(4).toString("hex")
    const mongoUri = "mongodb://127.0.0.1:27017/" + database
    let running
    const sockets = []

    t.after(async () => {
        try {
            for(const socket of sockets) socket.disconnect()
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

    // Use independent connections to verify actual delivery and room isolation.
    function connectSocket(authToken)
    {
        const socket = io(base, {
            auth : { token : authToken },
            autoConnect : false,
            reconnection : false,
            forceNew : true,
            timeout : 3000
        })
        sockets.push(socket)
        return socket
    }

    async function connectedSocket(authToken)
    {
        const socket = connectSocket(authToken)
        const connected = once(socket, "connect", { signal : AbortSignal.timeout(5000) })
        socket.connect()
        await connected
        return socket
    }

    await t.test("Disconnects Authenticated Sockets When Their Token Expires", async () => {
        const shortToken = jwt.sign({ sub : account.user.id }, process.env.JWT_SECRET, {
            algorithm : "HS256",
            issuer : "ball-knowledge-bulletin-api",
            audience : "ball-knowledge-bulletin-client",
            expiresIn : 3
        })
        const socket = await connectedSocket(shortToken)
        try
        {
            const disconnected = once(socket, "disconnect", { signal : AbortSignal.timeout(6000) })
            const joined = await socket.timeout(2000).emitWithAck("matchup:join", openMatchup._id.toString())
            assert.ok(joined.success)
            assert.equal(socket.connected, true)
            const [reason] = await disconnected
            assert.equal(reason, "io server disconnect")
            assert.equal(socket.connected, false)

            const rejectedSocket = connectSocket(shortToken)
            const rejected = once(rejectedSocket, "connect_error", { signal : AbortSignal.timeout(5000) })
            rejectedSocket.connect()
            await rejected
            assert.equal(rejectedSocket.connected, false)
            rejectedSocket.disconnect()
        }
        finally
        {
            socket.disconnect()
        }
    })

    await t.test("Rejects REST Requests From Nonexistent Users", async () => {
        const missingToken = createToken(new mongoose.Types.ObjectId())
        for(const method of ["GET", "POST"])
        {
            const response = await fetch(base + "/api/matchups/" + openMatchup._id + "/messages", {
                method,
                headers : { Authorization : "Bearer " + missingToken, "Content-Type" : "application/json" },
                ...(method === "POST" ? { body : JSON.stringify({ body : "Rejected" }) } : {})
            })
            assert.equal(response.status, HttpStatus.UNAUTHORIZED)
        }
    })

    await t.test("Broadcasts Persisted Messages Only To The Correct Room", async () => {
        const second = await fetch(base + "/api/auth/register", {
            method : "POST",
            headers : { "Content-Type" : "application/json" },
            body : JSON.stringify({ username : "second_user", password : "ExamplePassword123" })
        })
        assert.equal(second.status, HttpStatus.CREATED)
        const other = await second.json()
        await User.updateOne({ _id : account.user.id }, { favoriteTeam : homeTeam._id })

        const sender = await connectedSocket(token)
        const recipient = await connectedSocket(other.token)
        const isolated = await connectedSocket(other.token)
        try
        {
            const join = (socket, id) => socket.timeout(3000).emitWithAck("matchup:join", id.toString())
            assert.ok((await join(sender, openMatchup._id)).success)
            assert.ok((await join(recipient, openMatchup._id)).success)
            assert.ok((await join(isolated, closedMatchup._id)).success)
            assert.ok((await join(recipient, new mongoose.Types.ObjectId())).error)

            const unexpected = []
            isolated.on("matchup:message", event => unexpected.push(event))
            const received = once(recipient, "matchup:message", { signal : AbortSignal.timeout(5000) })
            const echoed = once(sender, "matchup:message", { signal : AbortSignal.timeout(5000) })
            const response = await sendRequest(openMatchup._id, "POST", { body : "Live message" })
            assert.equal(response.status, HttpStatus.CREATED)
            const { message } = await response.json()
            const [event] = await received
            assert.equal(event.matchupId, openMatchup._id.toString())
            assert.deepEqual(event.message, message)
            assert.deepEqual((await echoed)[0], event)
            assert.equal(message.user.favoriteTeam.name, homeTeam.name)
            assert.ok(await Message.exists({ _id : message._id, thread : openThread._id }))
            const history = await (await sendRequest(openMatchup._id)).json()
            assert.deepEqual(history.messages.find(item => item._id === message._id), message)
            const closedHistory = await (await sendRequest(closedMatchup._id)).json()
            assert.ok(closedHistory.messages.every(item => item._id !== message._id))

            // A malformed acknowledgement must not crash the server.
            recipient.emit("matchup:join", "invalid", "not-a-callback")
            const joins = await Promise.all([
                join(recipient, openMatchup._id),
                join(recipient, closedMatchup._id)
            ])
            assert.ok(joins.every(result => result.success))
            assert.equal(joins[1].matchupId, closedMatchup._id.toString())
            const switched = []
            recipient.on("matchup:message", event => switched.push(event))
            const next = once(sender, "matchup:message", { signal : AbortSignal.timeout(5000) })
            assert.equal((await sendRequest(openMatchup._id, "POST", { body : "After switch" })).status, HttpStatus.CREATED)
            await next
            await delay(150)
            assert.deepEqual(unexpected, [])
            assert.deepEqual(switched, [])
        }
        finally
        {
            sender.disconnect()
            recipient.disconnect()
            isolated.disconnect()
        }
    })

    await t.test("Pages Message History Newest First With A Maximum Of 100", async () => {
        await Message.insertMany(Array.from({ length : 105 }, (_, i) => ({
            thread : openThread._id,
            user : account.user.id,
            body : "Page message " + i
        })))
        const url = base + "/api/matchups/" + openMatchup._id + "/messages"
        const headers = { Authorization : "Bearer " + token }
        const page = await (await fetch(url + "?limit=200", { headers })).json()
        assert.equal(page.messages.length, 100)
        const ids = page.messages.map(message => message._id)
        assert.deepEqual(ids, [...ids].sort().reverse())
        const older = await (await fetch(url + "?before=" + ids.at(-1), { headers })).json()
        assert.ok(older.messages.length > 0)
        assert.ok(older.messages.every(message => message._id < ids.at(-1)))
        assert.equal(page.messages.length + older.messages.length,
            await Message.countDocuments({ thread : openThread._id }))
    })
})
