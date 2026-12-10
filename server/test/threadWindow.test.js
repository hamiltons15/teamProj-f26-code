import test from "node:test"
import assert from "node:assert/strict"
import { isThreadOpen } from "../src/domain/ThreadWindow.js"

const opensAt = new Date("2026-12-08T08:00:00.000Z")
const closesAt = new Date("2026-12-15T08:00:00.000Z")

const matchup = {
    threadOpensAt: opensAt,
    threadClosesAt: closesAt
}

test("Thread Closed Before Its Opening Timestamp", () => {
    assert.equal(
        isThreadOpen(matchup, new Date(opensAt.getTime() - 1)),
        false
    )
})

test("Thread Opens At Its Exact Opening Timestamp", () => {
    assert.equal(isThreadOpen(matchup, opensAt), true)
})

test("Thread Remains Open During Its Window", () => {
    assert.equal(
        isThreadOpen(matchup, new Date("2026-12-12T12:00:00.000Z")),
        true
    )
})

test("Thread Is Open Immediately Before Its Closing Timestamp", () => {
    assert.equal(
        isThreadOpen(matchup, new Date(closesAt.getTime() - 1)),
        true
    )
})

test("Thread Closes At Its Exact Closing Timestamp", () => {
    assert.equal(isThreadOpen(matchup, closesAt), false)
})

test("Thread Remains Closed After Its Closing Timestamp", () => {
    assert.equal(
        isThreadOpen(matchup, new Date(closesAt.getTime() + 1)),
        false
    )
})

test("Missing Timestamps Halts and Blocks Access/Requests", () => {
    assert.equal(isThreadOpen({ threadOpensAt: opensAt }), false)
    assert.equal(isThreadOpen({ threadClosesAt: closesAt }), false)
})

test("Invalid Timestamps Halts and Blocks Access/Requests", () => {
    assert.equal(
        isThreadOpen({
            threadOpensAt: "invalid",
            threadClosesAt: closesAt
        }, opensAt),
        false
    )
})

test("Null Opening Timestamp Halts and Blocks Access/Requests with Future Closing Timestamp", () => {
    const matchup = {
        threadOpensAt : null,
        threadClosesAt : new Date("2026-12-10T00:00:00Z")
    }

    assert.equal(
        isThreadOpen(matchup, new Date("2026-12-09T23:00:00Z")),
        false
    )
})

test("Null Closing Timestamp Halts and Blocks Access/Requests with Valid Opening Timestamp", () => {
    const matchup = {
        threadOpensAt : new Date("2026-12-09T00:00:00Z"),
        threadClosesAt : null
    }

    assert.equal(
        isThreadOpen(matchup, new Date("2026-12-09T23:00:00Z")),
        false
    )
})

test("Reversed Timestamps Halts and Blocks Access/Requests", () => {
    assert.equal(
        isThreadOpen({
            threadOpensAt: closesAt,
            threadClosesAt: opensAt
        }, opensAt),
        false
    )
})
