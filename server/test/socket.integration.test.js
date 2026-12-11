import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { once } from "node:events"
import mongoose from "mongoose"
import { io as connect } from "socket.io-client"
import { startServer } from "../src/server.js"
import { createToken } from "../src/services/token.js"
import { Team } from "../src/models/Team.js"
import { Matchup } from "../src/models/Matchup.js"
import { Thread } from "../src/models/Thread.js"
import { League } from "../src/domain/League.js"
import { MatchupStatus } from "../src/domain/MatchupStatus.js"
import { HttpStatus } from "../src/http/status.js"

test("Socket.IO Integration", { timeout : 20000 }, async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex")

    const database = "bkb_socket_test" + Date.now() + "_" + randomBytes(4).toString("hex")
    const mongoUri = "mongodb://127.0.0.1:27017/" + database
    const sockets = []
    let running

    t.after(async () => 
    {
        try
        {
            for(const socket of sockets) socket.close()
            if(running) await running.close()
        }
        finally
        {
            const cleanupConnection = mongoose.createConnection(mongoUri)
            try
            {
                await cleanupConnection.asPromise()
                await cleanupConnection.dropDatabase()
            }
            finally
            {
                await cleanupConnection.close()
            }
        }
    })

    running = await startServer({ port : 0, mongoUri })
    const base = "http://127.0.0.1:" + running.port

    // registering two users:
    const register = async (username) =>
    {
        const response = await fetch(base + "/api/auth/register",
            {
                method : "POST",
                headers : { "Content-Type" : "application/json" },
                body : JSON.stringify({ username, password : "dummyPass"})
            }
        )
        
        assert.equal(response.status, HttpStatus.CREATED)
        return response.json()
    }

    const sender = await register("socket_sender")
    const receiver = await register("socket_receiver")

    // Creating an open matchup and its thread
    const [homeTeam, awayTeam] = await Team.create([
        { externalId : "socketTestHome", league : League.NFL, name : "testHome" },
        { externalId : "socketAway", league : League.NFL, name : "testAway" }
    ])

    const now = Date.now()

    const matchup = await Matchup.create(
        {
            externalId : "socketTestOpen",
            league : League.NFL,
            season : 2067,
            week : 7,
            startTime : new Date(now + 86400000),
            threadOpensAt : new Date(now - 60000),
            threadClosesAt : new Date(now + 60000),
            homeTeam : homeTeam.id,
            awayTeam : awayTeam._id,
            status : MatchupStatus.SCHEDULED
        }
    )
    await Thread.create({ matchup : matchup._id })

    // Connecting a Client; Resolves on Connect, Rejects on Connection Error
    const openSocket = (token) => new Promise((resolve, reject) => {
        const socket = connect(base, {
            auth : { token },
            transports : ["websocket"],
            reconnection : false,
            forceNew : true,
            timeout : 3000
        })
        sockets.push(socket)
        socket.once("connect", () => resolve(socket))
        socket.once("connect_error", reject)
    })

    // Joining a Matchup Room; Resolves With the Server's Acknowledgement
    const join = (socket, matchupId) => socket.timeout(3000).emitWithAck("matchup:join", matchupId)

    await t.test("Rejects Connection Without a Token", async () => {
        await assert.rejects(openSocket(undefined), /Authentication Required/)
    })

    await t.test("Rejects Connection With an Invalid Token", async () => {
        await assert.rejects(openSocket("not-a-token"), /Invalid\/Expired Token/)
    })

    await t.test("Rejects Connection for a Nonexistent User", async () => {
        const token = createToken(new mongoose.Types.ObjectId().toString())
        await assert.rejects(openSocket(token), /Invalid\/Expired Token/)
    })

    await t.test("Rejects Joining an Invalid or Missing Matchup", async () => {
        const socket = await openSocket(sender.token)

        assert.deepEqual(await join(socket, "not-an-id"), { error : "Invalid Matchup ID" })
        assert.deepEqual(
            await join(socket, new mongoose.Types.ObjectId().toString()),
            { error : "Matchup Not Found" }
        )
    })

    await t.test("Broadcasts a New Message to the Matchup Room", async () => {
        const senderSocket = await openSocket(sender.token)
        const receiverSocket = await openSocket(receiver.token)

        assert.equal((await join(senderSocket, matchup._id.toString())).success, true)
        assert.equal((await join(receiverSocket, matchup._id.toString())).success, true)

        // Listening Before Posting so the Broadcast Is Not Missed
        const received = once(receiverSocket, "matchup:message", { signal : AbortSignal.timeout(5000) })

        const response = await fetch(base + "/api/matchups/" + matchup._id + "/messages", {
            method : "POST",
            headers : {
                "Content-Type" : "application/json",
                Authorization : "Bearer " + sender.token
            },
            body : JSON.stringify({ body : "Live Message" })
        })

        assert.equal(response.status, HttpStatus.CREATED)

        const [{ message }] = await received
        assert.equal(message.body, "Live Message")
        assert.equal(message.user.username, "socket_sender")
    })
})