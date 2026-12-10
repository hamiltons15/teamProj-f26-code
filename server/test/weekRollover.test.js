import test from "node:test"
import assert from "node:assert/strict"
import { mostRecentRollover } from "../src/domain/WeekRollover.js"

// All Input and Expected Dates below are UTC Instants.
// Rollover Itself Must Occur at 3:00_AM_America/New_York.
test("Returns the Previous Tuesday before the Weekly Rollover", () => {
    const now = new Date("2026-12-08T07:59:00.000Z") // Tuesday, 2:59 AM EST

    assert.equal(
        mostRecentRollover(now).toISOString(),
        "2026-12-01T08:00:00.000Z"
    )
})

test("Returns Current Tuesday at Exactly 3:00 AM Eastern", () => {
    const now = new Date("2026-12-08T08:00:00.000Z")

    assert.equal(
        mostRecentRollover(now).toISOString(),
        "2026-12-08T08:00:00.000Z"
    )
})

test("Returns Current Tuesday After the Rollover", () => {
    const now = new Date("2026-12-08T08:01:00.000Z")

    assert.equal(
        mostRecentRollover(now).toISOString(),
        "2026-12-08T08:00:00.000Z"
    )
})

test("Returns Most Recent Tuesday on Monday", () => {
    const now = new Date("2026-12-07T17:00:00.000Z")

    assert.equal(
        mostRecentRollover(now).toISOString(),
        "2026-12-01T08:00:00.000Z"
    )
})

test("Accounts for Daylight Saving Time in March", () => {
    const now = new Date("2026-03-10T07:00:00.000Z")

    assert.equal(
        mostRecentRollover(now).toISOString(),
        "2026-03-10T07:00:00.000Z"
    )
})

test("Accounts for End of Daylight Saving Time in November", () => {
    const now = new Date("2026-11-03T08:00:00.000Z")

    assert.equal(
        mostRecentRollover(now).toISOString(),
        "2026-11-03T08:00:00.000Z"
    )
})
// ESPN Week 1 begins Sunday, September 6, 2026, at 3 AM Eastern

test("Finds First Tuesday Rollover After the ESPN Week 1 Start", async () => {

    const { firstRolloverAfter } = await import("../src/domain/WeekRollover.js")


    const weekOneStart = new Date("2026-09-06T07:00:00.000Z")


    assert.equal(

        firstRolloverAfter(weekOneStart).toISOString(),

        "2026-09-08T07:00:00.000Z"

    )

})

test("Calculates Consecutive Weekly Rollovers", async () => {

    const { rolloverForWeek } = await import("../src/domain/WeekRollover.js")


    const weekOneStart = new Date("2026-09-06T07:00:00.000Z")


    assert.equal(

        rolloverForWeek(weekOneStart, 1).toISOString(),

        "2026-09-08T07:00:00.000Z"

    )


    assert.equal(

        rolloverForWeek(weekOneStart, 2).toISOString(),

        "2026-09-15T07:00:00.000Z"

    )


    assert.equal(

        rolloverForWeek(weekOneStart, 3).toISOString(),

        "2026-09-22T07:00:00.000Z"

    )

})

test("Weekly Rollovers Account for November Daylight-Saving Time Transition", async () => {

    const { rolloverForWeek } = await import("../src/domain/WeekRollover.js")


    const weekOneStart = new Date("2026-09-06T07:00:00.000Z")


    // Week 8 is Before the Transition; Week 9 is After It.

    assert.equal(

        rolloverForWeek(weekOneStart, 8).toISOString(),

        "2026-10-27T07:00:00.000Z"

    )


    assert.equal(

        rolloverForWeek(weekOneStart, 9).toISOString(),

        "2026-11-03T08:00:00.000Z"

    )

})


test("Rejects Invalid Week Numbers", async () => {

    const { rolloverForWeek } = await import("../src/domain/WeekRollover.js")

    const weekOneStart = new Date("2026-09-06T07:00:00.000Z")


    assert.throws(() => rolloverForWeek(weekOneStart, 0), RangeError)

    assert.throws(() => rolloverForWeek(weekOneStart, 1.5), RangeError)

})

test("Rejects an Invalid Week 1 Start Date", async () => {

    const { firstRolloverAfter } = await import("../src/domain/WeekRollover.js")


    assert.throws(

        () => firstRolloverAfter(new Date("invalid")),

        TypeError

    )

})
