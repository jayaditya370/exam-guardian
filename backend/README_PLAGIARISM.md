# Plagiarism (Winston AI) Integration

This backend adds a Winston AI plagiarism integration and a real-time alerts stream.

Environment
- Add `WINSTON_API_KEY` to `.env` (already present in your repo).
- Ensure `MONGODB_URI` is set and reachable.

Install dependencies (from `backend/`):

```bash
npm install
```

Run in development:

```bash
npm run dev
```

Or run production:

```bash
npm start
```

Endpoints
- POST /api/answers
  - Protected: requires Authorization header (Bearer token).
  - Body: { studentId, questionId, answerText, sessionId? }
  - Returns saved record and emits a socket event `answer:created`.
  - If plagiarism_score > 30%, emits `plagiarism:alert` with message.

- GET /api/reports
  - Protected
  - Query params: studentId, questionId
  - Returns latest saved answers (capped to 1000)

Realtime Socket.io
- Connect to the same host (e.g., ws://localhost:5000) with Socket.io client.
- Listen for `answer:created` and `plagiarism:alert` events.

Notes
- Rate limiting is applied to POST /api/answers (30 submissions/min per IP).
- Logging uses Winston (see `src/utils/logger.js`).
- The Winston AI response shape is loosely parsed; adapt `src/services/winstonService.js` if your account returns a different JSON schema.
