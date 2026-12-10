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

test("Missing Timestamps Fail Closed", () => {
    assert.equal(isThreadOpen({ threadOpensAt: opensAt }), false)
    assert.equal(isThreadOpen({ threadClosesAt: closesAt }), false)
})

test("Invalid Timestamps Fail Closed", () => {
    assert.equal(
        isThreadOpen({
            threadOpensAt: "invalid",
            threadClosesAt: closesAt
        }, opensAt),
        false
    )
})

test("Reversed Timestamps Fail Closed", () => {
    assert.equal(
        isThreadOpen({
            threadOpensAt: closesAt,
            threadClosesAt: opensAt
        }, opensAt),
        false
    )
})
