export const WeekRollover = Object.freeze
(
    {
        DAY: 2,    // Tuesday (0 = Sunday)
        HOUR: 3,
        TIME_ZONE: "America/New_York"
    }
)

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

//Read a moment's date and time as seen on a clock in the given time zone.
function clockTime(date, timeZone)
{
    const parts = Object.fromEntries
    (
        new Intl.DateTimeFormat("en-US",
            {
                timeZone, hourCycle : "h23",
                weekday : "short",
                year : "numeric",
                month : "numeric",
                day : "numeric",
                hour : "numeric",
                minute : "numeric",
                second : "numeric"
            }
        )
        .formatToParts(date)
        .map(part => [part.type, part.value])
    )
    return {
        year : Number(parts.year),
        month : Number(parts.month),
        day : Number(parts.day),
        hour : Number(parts.hour),
        minute : Number(parts.minute),
        second : Number(parts.second),
        weekday : DAYS.indexOf(parts.weekday)
    }
}

// This informs how far the time zone's clock is from UTC at any given moment; also accounts for day light savings
function offSetMs(date, timeZone)
{
    const c = clockTime(date, timeZone)
    const timeAsUtc = Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute, c.second)
    return timeAsUtc - Math.floor(date.getTime() / 1000) * 1000
}

export function mostRecentRollover(now = new Date())
{
    const { DAY, HOUR, TIME_ZONE} = WeekRollover
    const clock = clockTime(now, TIME_ZONE)

    // 'daysBack' counts back to tuesday;
    // basically, on a tuesday before 3 AM, the roll-over would not have then happened that week,
    // so it jumps back to the previous tues.
    let daysBack = (clock.weekday - DAY + 7) % 7

    if(daysBack === 0 && clock.hour < HOUR) daysBack = 7

    // the rollover's wall-clock time, then shifted by that day's Eastern offset
    const wallClock = Date.UTC(clock.year, clock.month - 1, clock.day - daysBack, HOUR)
    return new Date(wallClock - offSetMs(new Date(wallClock), TIME_ZONE))
}

// Convert Local Eastern Calendar Date and Hour into its UTC Instant
function easternDateTime(year, month, day, hour)
{
    const wallClock = Date.UTC(year, month - 1, day, hour)
    return new Date(
        wallClock - offSetMs(new Date(wallClock), WeekRollover.TIME_ZONE)
    )
}

// Find First Tuesday Rollover Strictly After the ESPN Week 1 Start Date

export function firstRolloverAfter(weekOneStartDate)

{
    if (

        !(weekOneStartDate instanceof Date)

        || !Number.isFinite(weekOneStartDate.getTime())

    ) {

        throw new TypeError("A valid Week 1 start date is required")

    }


    const { DAY, HOUR, TIME_ZONE } = WeekRollover

    const clock = clockTime(weekOneStartDate, TIME_ZONE)


    let daysUntil = (DAY - clock.weekday + 7) % 7


    let rollover = easternDateTime(

        clock.year,

        clock.month,

        clock.day + daysUntil,

        HOUR

    )


    // If Tuesday's Rollover has Already Occurred, use the Following Tuesday.

    if (rollover <= weekOneStartDate) {
        rollover = easternDateTime(

            clock.year,

            clock.month,

            clock.day + daysUntil + 7,

            HOUR

        )
    }

    return rollover
}


// Calculate a Week's Tuesday Rollover Using Week 1 Calendar Anchor

export function rolloverForWeek(weekOneStartDate, weekNumber)

{
    if (!Number.isInteger(weekNumber) || weekNumber < 1) {

        throw new RangeError("Week Number Must Be A Positive Integer")

    }


    const firstRollover = firstRolloverAfter(weekOneStartDate)

    const clock = clockTime(firstRollover, WeekRollover.TIME_ZONE)


    return easternDateTime(

        clock.year,

        clock.month,

        clock.day + (weekNumber - 1) * 7,

        WeekRollover.HOUR

    )

}
