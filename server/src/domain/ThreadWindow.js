export function isThreadOpen(matchup, now = new Date())
{
    if(!matchup) return false

    // Missing Timestamps Must Halt and Block Access/Requests Before Date Conversion.
    if(matchup.threadOpensAt == null || matchup.threadClosesAt == null)
    {
        return false
    }

    const opensAt = new Date(matchup.threadOpensAt)
    const closesAt = new Date(matchup.threadClosesAt)
    const currentTime = new Date(now)

    if(!Number.isFinite(opensAt.getTime()) ||
       !Number.isFinite(closesAt.getTime()) ||
       !Number.isFinite(currentTime.getTime()))
    {
        return false
    }

    if(opensAt >= closesAt) return false

    return currentTime >= opensAt && currentTime < closesAt
}
