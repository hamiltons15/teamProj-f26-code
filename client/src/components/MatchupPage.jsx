import { useEffect, useState } from "react";
import { io } from "socket.io-client";

function sortMessages(messages) {
  return [...messages].sort((a, b) => {
    const timeDifference =
      new Date(a.createdAt).getTime() -
      new Date(b.createdAt).getTime()

    if (timeDifference !== 0) {
      return timeDifference
    }

    return String(a._id).localeCompare(String(b._id))
  })
}

export default function MatchupPage({ game, token, onBack }) {
  const activeMatchupId = game._id;

  const [socket, setSocket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      return
    }

    const newSocket = io('/', {
      auth: {
        token: token
      }
    })

    newSocket.on('connect', () => {
      console.log('Socket Connected')
      setError('')
    })

    newSocket.on('connect_error', (err) => {
      console.error('Socket Connection Error:', err.message)
      setError('Unable to connect to the discussion. Try again later.')
    })

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSocket(newSocket)

    return () => {
      newSocket.disconnect()
    }
  }, [token])

  useEffect(() => {
    if (!socket || !activeMatchupId) {
      return
    }

    function joinMatchup() {
      console.log('Joining Matchup:', activeMatchupId)

      socket.emit('matchup:join', activeMatchupId, (response) => {
        if (response?.error) {
          console.error('Matchup Join Failed:', response.error)
          setError(response.error)
        } else {
          console.log(
            'Successfully Joined Matchup:',
            response?.matchupId || activeMatchupId
          )
        }
      })
    }

    function handleMatchupMessage(data) {
      const incomingMessage = data.message

      setMessages((previousMessages) => {
        const alreadyExists = previousMessages.some(
          (item) => item._id === incomingMessage._id
        )

        if (alreadyExists) {
          return previousMessages
        }

        return sortMessages([...previousMessages, incomingMessage])
      })
    }

    socket.on('connect', joinMatchup)
    socket.on('matchup:message', handleMatchupMessage)

    if (socket.connected) {
      joinMatchup()
    }

    return () => {
      socket.off('connect', joinMatchup)
      socket.off('matchup:message', handleMatchupMessage)
    }
  }, [socket, activeMatchupId])

  useEffect(() => {
    if (!token || !activeMatchupId) {
      return
    }

    let cancelled = false

    async function loadMessages(merge = false) {
      setMessagesLoading(true)
      setError('')

      try {
        const response = await fetch(
          `/api/matchups/${activeMatchupId}/messages`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        )

        const data = await response.json().catch(() => null)

        if (!response.ok) {
          throw new Error(data?.error || 'Unable to Load Messages')
        }

        if (cancelled) {
          return
        }

        if (merge) {
          setMessages((previousMessages) => {
            const merged = [...(data.messages || [])]

            for (const item of previousMessages) {
              const alreadyExists = merged.some(
                (loaded) => loaded._id === item._id
              )

              if (!alreadyExists) {
                merged.push(item)
              }
            }

            return sortMessages(merged)
          })
        } else {
          setMessages(sortMessages(data.messages || []))
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to Load Messages')
        }
      } finally {
        if (!cancelled) {
          setMessagesLoading(false)
        }
      }
    }

    function handleReconnect() {
      loadMessages(true)
    }

    loadMessages(true)

    if (socket) {
      socket.on('connect', handleReconnect)
    }

    return () => {
      cancelled = true

      if (socket) {
        socket.off('connect', handleReconnect)
      }
    }
  }, [token, activeMatchupId, socket])

  async function handleSubmit(event) {
    event.preventDefault()

    if (!message.trim() || !activeMatchupId || sending) {
      return
    }

    setSending(true)
    setError('')

    try {
      const response = await fetch(
        `/api/matchups/${activeMatchupId}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ body: message })
        }
      )

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(data?.error || 'Unable to Send Message')
      }

      setMessages((previousMessages) => {
        const alreadyExists = previousMessages.some(
          (item) => item._id === data.message._id
        )

        if (alreadyExists) {
          return previousMessages
        }

        return sortMessages([...previousMessages, data.message])
      })

      setMessage('')
    } catch (err) {
      setError(err.message || 'Unable to Send Message')
    } finally {
      setSending(false)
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
          {error && <p className="error">{error}</p>}

          <div className="message-list">
            {messagesLoading ? (
              <p className="empty-message">Loading Discussion...</p>
            ) : messages.length === 0 ? (
              <p className="empty-message">
                No messages yet. Start the discussion!
              </p>
            ) : (
              messages.map((item) => (
                <div className="message-item" key={item._id}>
                  <strong>{item.user?.username}</strong>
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
              placeholder="Join the discussion..."
              value={message}
              maxLength={500}
              onChange={(event) => setMessage(event.target.value)}
            />

            <button
              type="submit"
              disabled={sending || !message.trim()}
            >
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </>
      )}

    </section>
  );
}