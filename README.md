# Ball Knowledge Bulletin

*Ball Knowledge Bulletin* is a MERN stack application in which registered users select a favorite NFL team, view NFL schedules, scores, and results, and participate in real-time discussion threads for each matchup.

Project documentation is maintained in the [`cps490-26f-team21-docs` repository](https://github.com/UD-CPS490-26F/cps490-26f-team21-docs). See the [final Statement of Work](https://github.com/UD-CPS490-26F/cps490-26f-team21-docs/blob/main/docs/SoW/StatementOfWork-v2.md).

---

### (1) - Prerequisites

- Node.js 24 or later
- Docker Desktop, i.e. to run MongoDB

---

### (2) - Setup

From the repository root, install the dependencies of both the client and the server:

```
npm install
```

Copy `.env.example` to `.env`, then generate a JWT secret and paste it after `JWT_SECRET=`:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The secret shall be 64 hexadecimal characters, and `.env` is not to be committed.

Start MongoDB:

```
docker compose up -d
```

---

### (3) - Running

From the repository root, start the server and the client in separate terminals:

```
npm run dev --workspace server
```

```
npm run dev --workspace client
```

The application is then available at `http://localhost:5173`.

On startup, the server retrieves NFL teams and the current season's matchups from the ESPN API, and does so again once daily. While a game is in progress, scores are refreshed every 10 seconds and pushed to the dashboard, such that no page refresh is required.

---

### (4) - Testing

With MongoDB running, from the repository root:

```
npm test
```

The integration tests create and drop their own databases, such that existing data is not affected.

See the [verification report](https://github.com/UD-CPS490-26F/cps490-26f-team21-docs/blob/main/docs/Verification/verification.md) for recorded test results and remaining limitations.

---

### (5) - Build

From the repository root, build the React client for production:

```
npm run build --workspace client
```

The generated client files are in `client/dist/`. Use the launch instructions in Section (3) to run the application locally.

---

### (6) - Known Limitations

- The MVP supports NFL regular-season matchups only.
- Malformed ESPN records may interrupt synchronization.
- The dashboard provides weekly matchup listings and favorite-team prioritization, but no dedicated individual team schedule retrieval interface.
- Matchup navigation uses React state rather than identifier-based URLs.
- Frontend notification of unavailable or outdated ESPN data has not been verified end to end.
- Fixed weekly discussion windows may close before a delayed game finishes.
- Advanced message priority is an optional feature that was deferred.
