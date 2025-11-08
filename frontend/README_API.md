# Exam Guardian — Backend API Documentation

This document describes the HTTP API provided by the backend in this repository (backend/). It includes endpoint paths, required auth, example curl commands you can run from a terminal, and Axios usage snippets for the frontend.

Base URL (development)
- Host: http://localhost:5000

Auth
- The API uses JWT Bearer tokens. Obtain a token by POSTing to `/api/auth/login`.
- Put the token in the `Authorization` header as: `Authorization: Bearer <TOKEN>` for protected routes.

Useful note: server mounts routes under these prefixes:
- /api/auth
- /api/sessions
- /api/video
- /api/typing
- /api/plagiarism
- /api/alerts

-----------------------------
1) Authentication

POST /api/auth/register
- Public. Create a new user.
- Body (JSON): { "username": "alice", "email": "alice@example.com", "password": "secret", "role": "student" }
- Response: { success: true, token: "...{{base_url}}/info", user: { id, username, email, role } }

curl example:

```
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","email":"alice@example.com","password":"secret","role":"student"}'
```

POST /api/auth/login
- Public. Login an existing user.
- Body (JSON): { "email": "alice@example.com", "password": "secret" }
- Response: { success: true, token: "...", user: { id, username, email, role } }

curl example (get token):

```
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"secret"}'
```

GET /api/auth/me
- Private. Returns the logged-in user profile.
- Requires header: `Authorization: Bearer <TOKEN>`

curl example:

```
curl -H "Authorization: Bearer $TOKEN" http://localhost:5000/api/auth/me
```

-----------------------------
2) Sessions (exam sessions)

POST /api/sessions
- Student-only (protected). Start a new exam session.
- Body (JSON): { "examId": "<exam-id>" }
- Response: created session object

curl example (student starts session):

```
curl -X POST http://localhost:5000/api/sessions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $STUDENT_TOKEN" \
  -d '{"examId":"exam123"}'
```

GET /api/sessions/current
- Student-only (protected). Get the active session for the logged-in student.

```
curl -H "Authorization: Bearer $STUDENT_TOKEN" http://localhost:5000/api/sessions/current
```

PUT /api/sessions/:id/end
- Student-only (protected). End a session (submit).

```
curl -X PUT http://localhost:5000/api/sessions/<SESSION_ID>/end \
  -H "Authorization: Bearer $STUDENT_TOKEN"
```

GET /api/sessions/exam/:examId
- Admin-only. Get all sessions for a given exam.

```
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:5000/api/sessions/exam/<EXAM_ID>
```

PUT /api/sessions/:id/status
- Admin-only. Update session status.
- Body: { "status": "flagged" }

```
curl -X PUT http://localhost:5000/api/sessions/<SESSION_ID>/status \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"status":"flagged"}'
```

-----------------------------
3) Typing monitoring

POST /api/typing/log
- Student-only. Log a typing event for the session.
- Body (JSON): { "sessionId": "<SESSION_ID>", "event": { ... } }
- Event structure depends on your frontend; minimally include keystroke/timestamp information.

```
curl -X POST http://localhost:5000/api/typing/log \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $STUDENT_TOKEN" \
  -d '{"sessionId":"<SESSION_ID>","event":{"timestamp":163...,"key":"a","averageSpeed":45}}'
```

GET /api/typing/summary/:sessionId
- Admin-only. Get aggregated typing metrics for a session.

```
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:5000/api/typing/summary/<SESSION_ID>
```

-----------------------------
4) Video monitoring

POST /api/video/stream
- Student-only. Send a video frame (base64 image) for analysis.
- Body (JSON): { "sessionId": "<SESSION_ID>", "frame": "data:image/jpeg;base64,<BASE64>" }
- The controller decodes base64 and forwards to the analysis service.

```
curl -X POST http://localhost:5000/api/video/stream \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $STUDENT_TOKEN" \
  -d '{"sessionId":"<SESSION_ID>","frame":"data:image/jpeg;base64,BASE64_ENCODED_IMAGE"}'
```

GET /api/video/summary/:sessionId
- Admin-only. Get aggregated video flags for a session.

```
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:5000/api/video/summary/<SESSION_ID>
```

-----------------------------
5) Plagiarism

POST /api/plagiarism/check
- Student-only. Check some content for plagiarism.
- Body (JSON): { "sessionId": "<SESSION_ID>", "content": "<essay or answer text>" }

```
curl -X POST http://localhost:5000/api/plagiarism/check \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $STUDENT_TOKEN" \
  -d '{"sessionId":"<SESSION_ID>","content":"This is my answer..."}'
```

GET /api/plagiarism/summary/:sessionId
- Admin-only. Get aggregated plagiarism checks.

```
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:5000/api/plagiarism/summary/<SESSION_ID>
```

-----------------------------
6) Alerts (admin)

GET /api/alerts/:sessionId
- Admin-only. Get active (unacknowledged) alerts for a session.

```
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:5000/api/alerts/<SESSION_ID>
```

PUT /api/alerts/:sessionId/:alertId
- Admin-only. Acknowledge an alert.

```
curl -X PUT http://localhost:5000/api/alerts/<SESSION_ID>/<ALERT_ID> \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

GET /api/alerts/summary/:sessionId
- Admin-only. Get alerts summary for a session.

```
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:5000/api/alerts/summary/<SESSION_ID>
```

-----------------------------
Axios examples (frontend)

1) Login (get token)

```js
import axios from 'axios';

const login = async (email, password) => {
  const res = await axios.post('http://localhost:5000/api/auth/login', { email, password });
  // res.data: { success, token, user }
  return res.data;
};
```

2) Using token for protected calls

```js
import axios from 'axios';

const api = axios.create({ baseURL: 'http://localhost:5000' });

// attach token
api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

// Example: start a session (student)
await api.post('/api/sessions', { examId: 'exam123' });

// Example: post a video frame
await api.post('/api/video/stream', {
  sessionId: '<SESSION_ID>',
  frame: 'data:image/jpeg;base64,BASE64_ENCODED_IMAGE'
});

// Example: admin fetching session list
await api.get(`/api/sessions/exam/${examId}`);
```

Notes & tips
- Replace `$STUDENT_TOKEN` and `$ADMIN_TOKEN` in the curl examples with a real JWT obtained from `/api/auth/login`.
- If you run the backend locally, ensure `PORT` in your `.env` (or default 5000) matches the base URL used above.
- The video endpoint expects base64 data URIs (the controller strips the prefix and decodes). Keep frames reasonably small.
- Typing events and plagiarism payloads are application-defined; send the minimal fields shown (`sessionId` and `event`/`content`).

How to run the server (quick)
1. cd backend
2. npm install (if dependencies not installed)
3. make sure `.env` has correct values (MONGO_URI, JWT_SECRET, etc.)
4. node index.js (or `npm start` if configured)

Conclusion
This README documents all route paths present in `backend/src/routes`. Use the curl snippets to test the API quickly and the Axios snippets to integrate the endpoints in the frontend.
