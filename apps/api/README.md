# API

Express backend server for Macro-Mate.

## Development

```bash
npm run dev
```

The server will start on `http://localhost:3001` (or the port specified in `.env`).

## Build

```bash
npm run build
```

## Start Production Server

```bash
npm start
```

## Environment Variables

Copy `.env.example` to `.env` in this directory and fill it in. Every variable is
documented there. The minimum to start the server is `DATABASE_URL` and
`BETTER_AUTH_SECRET`; the `/ai/*` routes also need `GOOGLE_CLOUD_PROJECT` and
`gcloud auth application-default login`.

Account setup (Neon, Google Cloud, model choices) is walked through in the root
`SETUP-NOTES.md`.

## Create the auth tables

```bash
npm run auth:migrate
```

Idempotent. Creates better-auth's `user`, `session`, `account`, `verification`
tables in Postgres.
