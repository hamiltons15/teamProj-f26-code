import assert from "node:assert/strict"

const base = process.argv[2] || "http://127.0.0.1:8080"

async function check(path, status, type, verify)
{
    const response = await fetch(new URL(path, base), { signal : AbortSignal.timeout(10000) })
    assert.equal(response.status, status, path)
    assert.ok(response.headers.get("content-type")?.includes(type), path)
    await verify(response)
    console.log("PASS " + path)
}

await check("/", 200, "text/html", async response => {
    assert.match(await response.text(), /id="root"/)
})
await check("/api/health", 200, "application/json", async response => {
    assert.deepEqual(await response.json(), { status : "ok", db : "connected" })
})
await check("/api/ready", 200, "application/json", async response => {
    assert.deepEqual(await response.json(), { status : "ready" })
})
await check("/api/auth/me", 401, "application/json", async response => {
    assert.equal(typeof (await response.json()).error, "string")
})
await check("/api/not-a-route", 404, "application/json", async response => {
    assert.equal(typeof (await response.json()).error, "string")
})
await check("/socket.io/?EIO=4&transport=polling", 200, "text/plain", async response => {
    assert.match(await response.text(), /^0\{/)
})
console.log("All six smoke checks passed.")
