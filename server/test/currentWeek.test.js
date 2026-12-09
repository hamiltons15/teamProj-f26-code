import test from "node:test"
import assert from "node:assert/strict"
import { selectCurrentWeek } from "../src/domain/CurrentWeek.js"
import { mostRecentRollover } from "../src/domain/WeekRollover.js"

const game = (season, week, date) => ({ season, week, startTime : new Date(date) })
// Use fixed game dates to test week selection
const schedule = [
    game(2026, 1, "2026-09-10T20:00:00Z"),
    game(2026, 9, "2026-11-05T20:00:00Z"),
    game(2026, 13, "2026-12-03T20:00:00Z"),
    game(2026, 14, "2026-12-10T20:00:00Z"),
    game(2026, 18, "2027-01-10T20:00:00Z"),
    game(2027, 1, "2027-09-09T20:00:00Z")
]
// Select a week without relying on the current date
const select = date => selectCurrentWeek(schedule, new Date(date))

test("current week changes at Tuesday 3 AM Eastern", () => {
    assert.deepEqual(select("2026-12-08T07:59:59Z"), { season : 2026, week : 13 })
    assert.deepEqual(select("2026-12-08T08:00:00Z"), { season : 2026, week : 14 })
})

test("rollover observes daylight saving time", () => {
    assert.equal(mostRecentRollover(new Date("2026-09-08T07:00:00Z")).toISOString(), "2026-09-08T07:00:00.000Z")
    assert.equal(mostRecentRollover(new Date("2026-11-03T08:00:00Z")).toISOString(), "2026-11-03T08:00:00.000Z")
})

test("January regular season and playoffs retain the correct season", () => {
    assert.deepEqual(select("2027-01-10T21:00:00Z"), { season : 2026, week : 18 })
    assert.deepEqual(select("2027-01-20T12:00:00Z"), { season : 2026, week : 18 })
})

test("offseason and preseason retain Week 18 until the opening rollover", () => {
    for(const date of ["2027-03-01T12:00:00Z", "2027-08-20T12:00:00Z", "2027-09-07T06:59:59Z"])
        assert.deepEqual(select(date), { season : 2026, week : 18 })
    assert.deepEqual(select("2027-09-07T07:00:00Z"), { season : 2027, week : 1 })
})

test("missing schedule data does not invent a week", () => {
    assert.equal(selectCurrentWeek([], new Date("2026-12-08T08:00:00Z")), null)
    assert.equal(select("2026-12-22T08:00:00Z"), null)
    assert.equal(selectCurrentWeek([schedule[5]], new Date("2027-08-20T12:00:00Z")), null)
})

test("out-of-range weeks are ignored", () => {
    assert.equal(selectCurrentWeek([game(2026, 19, "2026-12-10T20:00:00Z")], new Date("2026-12-08T08:00:00Z")), null)
})
