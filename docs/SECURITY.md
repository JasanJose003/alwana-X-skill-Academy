# Security model and limitations

## What is enforced on the server

| Control | How |
|---|---|
| Password storage | bcrypt, cost 12 (`bcryptjs`, pure JS so Render needs no native build). Plain passwords are only returned once to the admin at creation/reset and never stored. |
| Sessions | JWT (12 h default) in a **signed, HttpOnly** cookie. Each JWT points to a `Session` document; logout, password change/reset, suspension and deletion revoke sessions instantly. Expired sessions are removed by a MongoDB TTL index. |
| Cookies | `HttpOnly`, `Secure` in production, `SameSite=Lax` (same-origin proxy) or `None` (cross-site mode). |
| CSRF | Double-submit token stored on the server session and sent in `X-CSRF-Token`, plus an `Origin` allow-list on every state-changing request. |
| RBAC | `requireRole("admin")` on every `/api/admin/*` route and `requireRole("student")` on every `/api/student/*` route. Frontend checks are UX only. |
| Expiry | Every student request compares the real `expiresAt` timestamp with the current time. A 5-minute background sweep only updates the stored status and writes the log entry; access never depends on it. |
| Lesson access | Every lesson, playback, access-check and progress request re-runs the full unlock decision for that student. Changing lesson IDs in the URL or API returns 403/404 and logs `SUSPICIOUS_ACCESS`. |
| Data isolation | Student endpoints never take a student ID from the client; they use the session's user. Course and lesson IDs from the client are always checked against the student's enrollment. |
| Mass assignment | Zod schemas are `.strict()`: unknown fields such as `role`, `status` or `isPublished` sent by a student are rejected with 400. |
| NoSQL injection | Every client value that reaches a query is validated by Zod as a string, number or 24-hex ObjectId, so `{ "$gt": "" }` style payloads are rejected with 400 before any query runs. Search input is regex-escaped. |
| Brute force | Per-IP+account login limit (10/15 min), per-IP login cap across accounts (100/15 min), and account lockout after 5 failures for 15 minutes. Login failures do not reveal whether the account exists (constant-time dummy hash). |
| Rate limiting | API limit keyed by session (so users behind one proxy IP don't share a bucket), playback limit 30/min per student. |
| Headers | Helmet on the API; strict CSP, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, referrer policy on the frontend. |
| CSV export | Formula-injection neutralised (`=`, `+`, `-`, `@` prefixed). |
| Logging | Logins, logouts, failures, lockouts, video opens and completions, admin changes, expiry, and suspicious access, with IP. Logs are kept 365 days via TTL index. |

## Video protection: what it does

- The YouTube ID is stored with `select: false` and only leaves the server in the playback response, after all checks pass. It is not in HTML, page source, admin-free API responses, `localStorage` or `sessionStorage`.
- Playback responses are `Cache-Control: no-store`.
- The player uses `youtube-nocookie.com`, `rel=0` (related videos from the same channel only, which is the most YouTube allows), `iv_load_policy=3`, and `fs=0` so fullscreen goes through our container and the watermark stays visible.
- A moving watermark shows name, username, a short student ID and a masked email, plus a faint full-frame tiled layer so cropping a corner does not remove it. Leaked recordings can be traced to an account.
- Right-click, drag and text selection are disabled on the player and lesson title.
- Access is re-checked every 30 seconds while the video is open; expiry, suspension or a lock destroys the player.

## Video protection: what it cannot do

Say this plainly to anyone buying the platform:

1. **Screen recording and cameras cannot be blocked.** No website can prevent OS-level screen capture, capture cards or a phone pointed at the screen. JavaScript and right-click blocking do not stop this. The watermark is a deterrent and a tracing tool, not a prevention.
2. **The YouTube ID is visible to a technical user while they are watching.** The browser must receive it to play the video, so someone using developer tools can read it from the network tab or the iframe URL. With an **unlisted** video they could then watch it on youtube.com outside the platform, including after their access expires. Mitigations: use unlisted (not public) videos, rotate a video by re-uploading and replacing the link if it leaks, and check Activity Logs.
3. **YouTube branding cannot be removed.** YouTube's terms require its logo and some UI. `modestbranding` is deprecated and has no effect on current players. We do not overlay or hide YouTube's required elements.
4. **YouTube's own controls** (settings, "Watch on YouTube", "Copy link" in some layouts) are inside a cross-origin iframe and can't be modified from our page.
5. **Download tools** that target YouTube can fetch unlisted videos if they know the ID.
6. **Watch time is an estimate.** The YouTube IFrame API reports the current position but not a verified record of what was actually watched. The server paces progress (the furthest point can only advance at most about 2x real time between heartbeats), so skipping to the end does not complete a lesson, but it is not forensic proof of viewing.

If any of points 2, 4 or 5 is unacceptable, host videos on a service with signed, expiring playback URLs and DRM (Mux, Cloudflare Stream, Bunny Stream, Vimeo OTT). The backend design (server-gated playback endpoint) already fits that model: replace the response of `GET /api/student/lessons/:id/playback` with a short-lived signed URL.

## Operational checklist

- Use long random `JWT_SECRET` and `COOKIE_SECRET`; rotating either signs everyone out.
- Remove `ADMIN_PASSWORD` from Render after seeding.
- Restrict MongoDB Atlas network access to Render's outbound IPs (or use Atlas private networking on paid tiers).
- Keep `FRONTEND_URL` to your real domains only.
- Upload course videos as **Unlisted**, never Public.
- Check Activity Logs > Suspicious only periodically.
- Collect and retain IP addresses only where your privacy notice allows it (GDPR/UK GDPR treat IPs as personal data). Adjust the 365-day TTL in `ActivityLog.ts` if needed.
