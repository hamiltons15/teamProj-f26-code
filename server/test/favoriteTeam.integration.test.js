import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import mongoose from "mongoose"
import jwt from "jsonwebtoken"
import { startServer } from "../src/server.js"
import { User } from "../src/models/User.js"
import { Team } from "../src/models/Team.js"
import { League } from "../src/domain/League.js"
import { createToken } from "../src/services/token.js"
import { HttpStatus } from "../src/http/status.js"

// Test favorite team updates using a separate database
test("favorite team integration", async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex")
    const database = "bkb_team_test_" + Date.now() + "_" + randomBytes(4).toString("hex")
    const mongoUri = "mongodb://127.0.0.1:27017/" + database
    let running

    t.after(async () => {
        try
        {
            if(running)
            {
                await running.close()
            }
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
    const register = async (username) => {
        const response = await fetch(base + "/api/auth/register", {
            method : "POST",
            headers : { "Content-Type" : "application/json" },
            body : JSON.stringify({ username, password : "ExamplePassword123" })
        })
        assert.equal(response.status, HttpStatus.CREATED)
        return response.json()
    }
    const account = await register("favoriteuser")
    const other = await register("otheruser")
    const first = await Team.create({ externalId : "4", league : League.NFL, name : "Cincinnati Bengals" })
    const second = await Team.create({ externalId : "8", league : League.NFL, name : "Detroit Lions" })
    const put = (body, token = account.token) => fetch(base + "/api/users/team", {
        method : "PUT",
        headers : {
            "Content-Type" : "application/json",
            ...(token === null ? {} : { Authorization : "Bearer " + token })
        },
        body : JSON.stringify(body)
    })
    const saved = async (id = account.user.id) => (await User.findById(id)).favoriteTeam

    await t.test("selects and stores a valid NFL team", async () => {
        const response = await put({ favoriteTeam : first.externalId })
        assert.equal(response.status, HttpStatus.OK)
        assert.deepEqual(await response.json(), {
            user : { id : account.user.id, username : account.user.username, favoriteTeam : first.externalId }
        })
        assert.equal(String(await saved()), String(first._id))
    })

    await t.test("changes the favorite team", async () => {
        const response = await put({ favoriteTeam : second.externalId })
        assert.equal(response.status, HttpStatus.OK)
        assert.equal((await response.json()).user.favoriteTeam, second.externalId)
        assert.equal(String(await saved()), String(second._id))
    })

    await t.test("rejects invalid or nonexistent teams without overwriting the preference", async () => {
        for(const body of [{}, { favoriteTeam : "" }, { favoriteTeam : " " },
            { favoriteTeam : 4 }, { favoriteTeam : [] }, { favoriteTeam : { $ne : null } }])
        {
            assert.equal((await put(body)).status, HttpStatus.BAD_REQUEST)
        }
        assert.equal((await put({ favoriteTeam : "nonexistent" })).status, HttpStatus.NOT_FOUND)
        assert.equal(String(await saved()), String(second._id))
    })

    await t.test("rejects missing, invalid and expired tokens", async () => {
        const expired = jwt.sign({ sub : account.user.id }, process.env.JWT_SECRET, {
            algorithm : "HS256", issuer : "ball-knowledge-bulletin-api",
            audience : "ball-knowledge-bulletin-client", expiresIn : -1
        })
        for(const token of [null, "not-a-jwt", expired, createToken(new mongoose.Types.ObjectId())])
        {
            assert.equal((await put({ favoriteTeam : first.externalId }, token)).status, HttpStatus.UNAUTHORIZED)
        }
        assert.equal(String(await saved()), String(second._id))
    })

    await t.test("isolates preferences by authenticated user", async () => {
        const response = await put({ favoriteTeam : first.externalId, userId : account.user.id }, other.token)
        assert.equal(response.status, HttpStatus.OK)
        assert.equal((await response.json()).user.id, other.user.id)
        assert.equal(String(await saved(other.user.id)), String(first._id))
        assert.equal(String(await saved()), String(second._id))
    })

    await t.test("clears a favorite team using null", async () => {
        const response = await put({ favoriteTeam : null })
        assert.equal(response.status, HttpStatus.OK)
        assert.equal((await response.json()).user.favoriteTeam, null)
        assert.equal(await saved(), null)
        assert.equal(String(await saved(other.user.id)), String(first._id))
    })

    await t.test("login and current user return the saved favorite team", async () => {
        assert.equal((await put({ favoriteTeam : first.externalId })).status, HttpStatus.OK)
        const login = () => fetch(base + "/api/auth/login", {
            method : "POST",
            headers : { "Content-Type" : "application/json" },
            body : JSON.stringify({ username : account.user.username, password : "ExamplePassword123" })
        })
        const me = (token) => fetch(base + "/api/auth/me", {
            headers : { Authorization : "Bearer " + token }
        })
        const response = await login()
        assert.equal(response.status, HttpStatus.OK)
        const loggedIn = await response.json()
        assert.deepEqual(loggedIn.user, { ...account.user, favoriteTeam : first.externalId })
        for(const token of [account.token, loggedIn.token])
        {
            const current = await me(token)
            assert.equal(current.status, HttpStatus.OK)
            assert.deepEqual(await current.json(), { user : loggedIn.user })
        }

        assert.equal((await put({ favoriteTeam : null })).status, HttpStatus.OK)
        const cleared = await login()
        assert.equal(cleared.status, HttpStatus.OK)
        assert.deepEqual((await cleared.json()).user, { ...account.user, favoriteTeam : null })
        const current = await me(loggedIn.token)
        assert.equal(current.status, HttpStatus.OK)
        assert.deepEqual(await current.json(), { user : { ...account.user, favoriteTeam : null } })
    })

    await t.test("authentication handles a missing referenced team", async () => {
        await User.updateOne({ _id : account.user.id }, {
            $set : { favoriteTeam : new mongoose.Types.ObjectId() }
        })
        const response = await fetch(base + "/api/auth/me", {
            headers : { Authorization : "Bearer " + account.token }
        })
        assert.equal(response.status, HttpStatus.OK)
        assert.deepEqual(await response.json(), { user : { ...account.user, favoriteTeam : null } })
        const login = await fetch(base + "/api/auth/login", {
            method : "POST",
            headers : { "Content-Type" : "application/json" },
            body : JSON.stringify({ username : account.user.username, password : "ExamplePassword123" })
        })
        assert.equal(login.status, HttpStatus.OK)
        assert.deepEqual((await login.json()).user, { ...account.user, favoriteTeam : null })
    })

    await t.test("rejects updates when the database is disconnected", async () => {
        await mongoose.disconnect()
        assert.equal((await put({ favoriteTeam : first.externalId })).status, HttpStatus.SERVICE_UNAVAILABLE)
    })
})
