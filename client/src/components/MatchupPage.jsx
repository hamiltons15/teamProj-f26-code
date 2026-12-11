import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

const PAGE_SIZE = 50;

function sortMessages(messages) {
  return [...messages].sort((a, b) =>
    new Date(a.createdAt) - new Date(b.createdAt) ||
    String(a._id).localeCompare(String(b._id))
  );
}

function mergeMessages(previous, incoming) {
  const byId = new Map(previous.map(item => [item._id, item]));
  for (const item of incoming) byId.set(item._id, item);
  return sortMessages([...byId.values()]);
}

// Remount discussion state when the authenticated user or matchup changes.
export default function MatchupPage(props) {
  return <Discussion key={JSON.stringify([props.game._id, props.token])} {...props} />;
}

function Discussion({ game, token, onBack }) {
  const activeMatchupId = game._id;
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [now, setNow] = useState(Date.now);
  const session = useRef(null);

  const opens = game.threadOpensAt ? Date.parse(game.threadOpensAt) : NaN;
  const closes = game.threadClosesAt ? Date.parse(game.threadClosesAt) : NaN;
  const threadOpen = Number.isFinite(opens) && Number.isFinite(closes) &&
    now >= opens && now < closes;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!token || !activeMatchupId) return;

    const controller = new AbortController();
    const socket = io("/", { auth: { token }, autoConnect: false });
    let generation = 0;
    let busy = false;
    let newest = null;
    let oldest = null;
    let more = false;
    const current = () => !controller.signal.aborted;
    const valid = run => current() && generation === run && socket.connected;

    async function fetchPage(before = null) {
      const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (before) query.set("before", before);
      const response = await fetch(
        `/api/matchups/${activeMatchupId}/messages?${query}`,
        { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }
      );
      if (!response.ok) throw new Error("Unable to load discussion.");
      const data = await response.json();
      return data.messages;
    }

    function merge(incoming) {
      if (!current()) return;
      setMessages(previous => mergeMessages(previous, incoming));
    }

    async function synchronize() {
      const run = ++generation;
      busy = true;
      setReady(false);
      setMessagesLoading(true);
      setError("");
      try {
        const joined = await socket.timeout(5000).emitWithAck("matchup:join", activeMatchupId);
        if (!valid(run)) return;
        if (!joined?.success) throw new Error("Unable to join discussion.");

        // Subscribe first, then retrieve history. On reconnect, page back
        // until the previously synchronized history is reached.
        const boundary = newest;
        let before = null;
        let first = true;
        let latest = newest;
        let page;
        do {
          page = await fetchPage(before);
          if (!valid(run)) return;
          if (first && page.length) latest = page[0]._id;
          first = false;
          merge(page);
          if (page.length) before = page.at(-1)._id;
          if (!boundary || page.length < PAGE_SIZE || before <= boundary) break;
        } while (page.length);

        if (!oldest || (before && before < oldest)) {
          oldest = before;
          more = page.length === PAGE_SIZE;
          setHasOlder(more);
        }
        newest = latest;
        setReady(true);
      } catch {
        if (valid(run)) setError("Unable to load discussion. Reopen the matchup to try again.");
      } finally {
        if (valid(run)) {
          busy = false;
          setMessagesLoading(false);
        }
      }
    }

    async function loadOlder() {
      if (busy || !more || !oldest || !socket.connected) return;
      const run = generation;
      busy = true;
      setMessagesLoading(true);
      try {
        const page = await fetchPage(oldest);
        if (!valid(run)) return;
        merge(page);
        if (page.length) oldest = page.at(-1)._id;
        more = page.length === PAGE_SIZE;
        setHasOlder(more);
      } catch {
        if (valid(run)) setError("Unable to load older messages.");
      } finally {
        if (valid(run)) {
          busy = false;
          setMessagesLoading(false);
        }
      }
    }

    function disconnected() {
      ++generation;
      busy = false;
      setReady(false);
      setMessagesLoading(false);
    }

    socket.on("connect", synchronize);
    socket.on("disconnect", disconnected);
    socket.on("connect_error", () => {
      disconnected();
      setError("Unable to connect to the discussion. Try again later.");
    });
    socket.on("matchup:message", data => {
      if (data?.matchupId === activeMatchupId && data.message?._id) merge([data.message]);
    });
    session.current = { controller, loadOlder };
    socket.connect();

    return () => {
      controller.abort();
      socket.removeAllListeners();
      socket.disconnect();
      session.current = null;
    };
  }, [token, activeMatchupId]);

  async function handleSubmit(event) {
    event.preventDefault();
    const body = message.trim();
    const active = session.current;
    if (!active || !ready || !threadOpen || !body || body.length > 500 || sending) return;

    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/matchups/${activeMatchupId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ body }),
        signal: active.controller.signal
      });
      if (session.current !== active) return;
      if (response.status === 409) {
        setNow(Date.now());
        throw new Error("This matchup thread is closed.");
      }
      if (!response.ok) throw new Error("Unable to send message.");
      const data = await response.json();
      if (session.current !== active) return;
      setMessages(previous => mergeMessages(previous, [data.message]));
      setMessage("");
    } catch (err) {
      if (session.current === active) setError(err.message === "This matchup thread is closed."
        ? err.message : "Unable to send message.");
    } finally {
      if (session.current === active) setSending(false);
    }
  }

  return (
    <section className="matchup-page">

      {/* Return to the main dashboard */}
      <button onClick={onBack}>
        ← Back to Dashboard
      </button>

      <h2>
        {game.awayTeam?.name ?? "Unknown Team"} vs.{" "}
        {game.homeTeam?.name ?? "Unknown Team"}
      </h2>

      {/* Display matchup information */}
      <p>Game Status: {game.status}</p>

      <h3>
        {game.awayScore ?? "-"} - {game.homeScore ?? "-"}
      </h3>

      <p>
        Game Date:{" "}
        {game.startTime
          ? new Date(game.startTime).toLocaleString()
          : "Date unavailable"}
      </p>

      <hr />

      <h3>Game Discussion</h3>

      {!token ? (
        <p className="empty-message">Log in to join the discussion.</p>
      ) : (
        <>
          {error && <p className="error" role="alert">{error}</p>}
          <p>{threadOpen ? "Discussion is open." : "Discussion is closed. Messages are read-only."}</p>
          {!ready && <p>Live discussion is not connected.</p>}
          {hasOlder && <button type="button" disabled={messagesLoading || !ready} onClick={() => session.current?.loadOlder()}>Load Older Messages</button>}

          <div className="message-list">
            {messagesLoading && messages.length === 0 ? (
              <p className="empty-message">Loading Discussion...</p>
            ) : messages.length === 0 ? (
              <p className="empty-message">
                No messages yet.
              </p>
            ) : (
              messages.map((item) => (
                <div className="message-item" key={item._id}>
                  <strong>{item.user?.username ?? "Unknown User"}</strong>
                  {item.user?.favoriteTeam?.name && <span> ({item.user.favoriteTeam.name})</span>}
                  <small>
                    {' '}
                    {new Date(item.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit'
                    })}
                  </small>
                  <p>{item.body}</p>
                </div>
              ))
            )}
          </div>

          <form className="message-form" onSubmit={handleSubmit}>
            <input
              type="text"
              placeholder={threadOpen ? "Join the discussion..." : "Discussion closed"}
              disabled={!threadOpen || !ready || sending}
              value={message}
              maxLength={500}
              onChange={(event) => setMessage(event.target.value)}
            />

            <button
              type="submit"
              disabled={!threadOpen || !ready || sending || !message.trim()}
            >
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </>
      )}

    </section>
  );
}
