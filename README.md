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

The generated client files are in `client/dist/`. Use Section (3) for development or Section (6) for the containerized production release.

---

### (6) - Containerized Production Release

The release uses a three-stage Dockerfile to build the React client, install production server dependencies, and run Express and Socket.IO as a non-root user. Express serves the built client and API from the same origin. Docker Compose runs the application and MongoDB separately from the development environment.

Requirements: Docker Engine or Docker Desktop with Docker Compose v2 and Node.js 24 or later for the smoke-test script.

From the repository root, create the release environment file once (do not overwrite an existing release secret):

```bash
if [ ! -e deploy/.env.release ]; then
    (
        umask 077
        printf 'JWT_SECRET=%s\n' "$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
        printf 'RELEASE_TAG=trial-1\n'
    ) > deploy/.env.release
fi
chmod 600 deploy/.env.release
git check-ignore deploy/.env.release
```

The release secret must remain private and must not be committed. Keep it unchanged across restarts and rollbacks.

Build and start the release:

```bash
docker compose --env-file deploy/.env.release -f deploy/compose.yaml config --quiet
docker compose --env-file deploy/.env.release -f deploy/compose.yaml up -d --build --wait
docker compose --env-file deploy/.env.release -f deploy/compose.yaml ps
```

Open http://127.0.0.1:8080. The release binds only to the local loopback interface; MongoDB has no published host port. The application synchronizes NFL data from ESPN and requires outbound network access for that synchronization.

Run the release smoke tests:

```bash
node deploy/smoke.mjs
```

The six checks cover the frontend, health, database readiness, unauthenticated access rejection, unknown API routes, and the Socket.IO polling handshake. The handshake alone does not verify authenticated real-time message delivery.

To inspect application logs or restart the application:

```bash
docker compose --env-file deploy/.env.release -f deploy/compose.yaml logs --tail=100 app
docker compose --env-file deploy/.env.release -f deploy/compose.yaml restart app
docker compose --env-file deploy/.env.release -f deploy/compose.yaml up -d --no-build --wait
node deploy/smoke.mjs
```

To stop the release and later recreate its containers using the existing image:

```bash
docker compose --env-file deploy/.env.release -f deploy/compose.yaml down
docker compose --env-file deploy/.env.release -f deploy/compose.yaml up -d --no-build --wait
```

The named volume `bkb-release_release-data` preserves MongoDB data across container recreation. Do not use `down -v` unless intentionally deleting the release database. A persistent volume is not a backup.

For a new release, retain the previous image and build under a distinct tag:

```bash
RELEASE_TAG=trial-2 docker compose --env-file deploy/.env.release -f deploy/compose.yaml up -d --build --wait
node deploy/smoke.mjs
```

To roll back to the retained Trial 1 image without rebuilding:

```bash
RELEASE_TAG=trial-1 docker compose --env-file deploy/.env.release -f deploy/compose.yaml up -d --no-build --wait
docker compose --env-file deploy/.env.release -f deploy/compose.yaml images
node deploy/smoke.mjs
```

Use the same explicit release tag for subsequent Compose operations when it differs from the environment file. Image rollback does not roll back database changes; compatibility with the retained database must be verified.

The local containerized release, database persistence, and image rollback were verified on Ubuntu. Public cloud hosting is not verified by these instructions.

---

### (7) - Known Limitations

- The MVP supports NFL regular season matchups only.
- Malformed ESPN records may interrupt synchronization.
- The dashboard provides weekly matchup listings and favorite team prioritization, but no dedicated individual team schedule retrieval interface.
- Matchup navigation uses React state rather than identifier based URLs.
- Frontend notification of unavailable or outdated ESPN data has not been verified end to end.
- Fixed weekly discussion windows may close before a delayed game finishes.
- Advanced message priority is an optional feature that was deferred.
