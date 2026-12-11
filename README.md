# Ball Knowledge Bulletin

*Ball Knowledge Bulletin* is a MERN stack application in which registered users select a favorite NFL team, view NFL schedules, scores, and results, and participate in real-time discussion threads for each matchup.

Project documentation is maintained in the `cps490-26f-team21-docs` repository.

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