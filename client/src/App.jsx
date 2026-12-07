import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import './App.css'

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

function getMatchupName(matchup) {
  return `${matchup.awayTeam} @ ${matchup.homeTeam}`
}

function formatMatchupDate(date) {
  if (!date) {
    return 'Date TBD'
  }

  const parsedDate = new Date(date)

  if (Number.isNaN(parsedDate.getTime())) {
    return 'Date TBD'
  }

  return parsedDate.toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short'
  })
}

function App() {
  const [auth, setAuth] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [matchups, setMatchups] = useState([])
  const [activeMatchupId, setActiveMatchupId] = useState('')
  const [messages, setMessages] = useState([])
  const [message, setMessage] = useState('')
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [socket, setSocket] = useState(null)
  const [socketConnected, setSocketConnected] = useState(false)

  const activeMatchup = matchups.find(
    (matchup) => matchup._id === activeMatchupId
  )

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Login Failed')
      }

      const matchupsResponse = await fetch('/api/matchups', {
        headers: {
          Authorization: `Bearer ${data.token}`
        }
      })

      const matchupsData = await matchupsResponse.json()

      if (!matchupsResponse.ok) {
        throw new Error(
          matchupsData.error || 'Unable to Load Matchups'
        )
      }

      setAuth({
        token: data.token,
        user: data.user
      })

      setMatchups(matchupsData.matchups || [])
      setActiveMatchupId('')
      setMessages([])
      setPassword('')
    } catch (err) {
      setError(err.message || 'Unable to Connect to the Server')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!auth) {
      return
    }

    const newSocket = io('/', {
      auth: {
        token: auth.token
      }
    })

    newSocket.on('connect', () => {
      console.log('Socket Connected')
      setSocketConnected(true)
    })

    newSocket.on('disconnect', (reason) => {
      console.log('Socket Disconnected:', reason)
      setSocketConnected(false)
    })

    newSocket.on('connect_error', (err) => {
      console.error('Socket Connection Error:', err.message)
      setSocketConnected(false)
      setError(err.message || 'Socket Connection Failed')
    })

    setSocket(newSocket)

    return () => {
      newSocket.disconnect()
    }
  }, [auth])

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

      const incomingMatchupId =
        incomingMessage.matchup?._id || incomingMessage.matchup

      if (String(incomingMatchupId) !== activeMatchupId) {
        return
      }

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
    if (!auth || !activeMatchupId) {
      setMessages([])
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
              Authorization: `Bearer ${auth.token}`
            }
          }
        )

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error || 'Unable to Load Messages')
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
          setMessages([])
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

    loadMessages()

    if (socket) {
      socket.on('connect', handleReconnect)
    }

    return () => {
      cancelled = true

      if (socket) {
        socket.off('connect', handleReconnect)
      }
    }
  }, [auth, activeMatchupId, socket])

  function handleLogout() {
    setAuth(null)
    setMatchups([])
    setActiveMatchupId('')
    setMessages([])
    setMessage('')
    setError('')
    setSocket(null)
    setSocketConnected(false)
  }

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
            Authorization: `Bearer ${auth.token}`
          },
          body: JSON.stringify({ content: message })
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Unable to Send Message')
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

  if (!auth) {
    return (
      <div className="login-page">
        <form className="login-form" onSubmit={handleLogin}>
          <h1>Ball Knowledge Bulletin</h1>
          <h2>Sign In</h2>

          {error && <p className="error-message">{error}</p>}

          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Ball Knowledge Bulletin</h1>

        <div className="user-controls">
          <span
            className={
              socketConnected
                ? 'connection-status connected'
                : 'connection-status disconnected'
            }
          >
            {socketConnected ? 'Connected' : 'Disconnected'}
          </span>

          <span>{auth.user.username}</span>
          <button onClick={handleLogout}>Log Out</button>
        </div>
      </header>

      <main className="messenger">
        <aside className="sidebar">
          <h2>NFL Matchups</h2>

          <ul className="conversation-list">
            {matchups.map((matchup) => (
              <li
                key={matchup._id}
                className={
                  activeMatchupId === matchup._id
                    ? 'conversation-item active'
                    : 'conversation-item'
                }
                onClick={() => setActiveMatchupId(matchup._id)}
              >
                <strong>{getMatchupName(matchup)}</strong>
                <br />
                <small>{formatMatchupDate(matchup.scheduledAt)}</small>
                <br />
                <small>
                  Status: {matchup.status || 'Unknown'}
                </small>
              </li>
            ))}
          </ul>

          {matchups.length === 0 && (
            <p className="empty-message">
              No NFL matchups are currently available.
            </p>
          )}
        </aside>

        <section className="chat-panel">
          <header className="chat-header">
            {activeMatchup ? (
              <div>
                <strong>{getMatchupName(activeMatchup)}</strong>
                <br />
                <small>
                  {formatMatchupDate(activeMatchup.scheduledAt)}
                </small>
              </div>
            ) : (
              'Select an NFL Matchup'
            )}
          </header>

          {error && <p className="error-message">{error}</p>}

          <div className="messages">
            {messagesLoading ? (
              <p className="empty-message">Loading Discussion...</p>
            ) : !activeMatchupId ? (
              <p className="empty-message">
                Select a matchup to join its discussion.
              </p>
            ) : messages.length === 0 ? (
              <p className="empty-message">
                No messages yet. Start the discussion!
              </p>
            ) : (
              messages.map((item) => (
                <div className="message-item" key={item._id}>
                  <strong>{item.sender.username}</strong>
                  <p>{item.content}</p>
                </div>
              ))
            )}
          </div>

          <form className="message-form" onSubmit={handleSubmit}>
            <input
              type="text"
              placeholder={
                activeMatchupId
                  ? 'Join the discussion...'
                  : 'Select a matchup first'
              }
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              disabled={!activeMatchupId}
            />

            <button
              type="submit"
              disabled={
                sending || !message.trim() || !activeMatchupId
              }
            >
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </section>
      </main>
    </div>
  )
}

export default App
