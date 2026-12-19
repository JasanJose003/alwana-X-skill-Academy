# Deployment: MongoDB Atlas + Render + Vercel

Deploy in this order: database, backend, frontend, then tell the backend the frontend URL.

## 1. MongoDB Atlas

1. Create a cluster (M0 free works for testing; use M10+ for production backups).
2. **Database Access**: add a user with `readWrite` on the `lms` database. Use a generated password.
3. **Network Access**: add Render's outbound IP addresses (Render dashboard > your service > Connect > Outbound). For a quick test you can allow `0.0.0.0/0`, but tighten it before going live.
4. **Connect > Drivers**: copy the `mongodb+srv://...` string and add the database name: `.../lms?retryWrites=true&w=majority`.

Collections and indexes are created automatically on first start (`autoIndex`). No migration step is needed.

## 2. Backend on Render

Option A, Blueprint: push the repo to GitHub, then in Render choose **New > Blueprint** and select the repo. `render.yaml` creates the service, generates `JWT_SECRET` and `COOKIE_SECRET`, and asks for the rest.

Option B, manual: **New > Web Service**

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Runtime | Node |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/health` |

Environment variables:

```
NODE_ENV=production
NODE_VERSION=22
MONGODB_URI=<atlas string>
JWT_SECRET=<48+ random bytes hex>
COOKIE_SECRET=<different random value>
FRONTEND_URL=https://<your-app>.vercel.app     # set after step 3; add custom domain too, comma-separated
TRUST_PROXY=2
CROSS_SITE_COOKIES=false
```

After the first deploy, open **Shell** on the service and seed the admin:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='long-Strong-passw0rd!' npm run seed:admin
```

Check `https://<service>.onrender.com/health` returns `{"success":true,"data":{"status":"ok","db":"up",...}}`.

Note: Render's free plan sleeps after inactivity, so the first request can take 30 to 60 seconds. Use a paid instance for real students.

## 3. Frontend on Vercel

1. **Add New > Project**, import the repo.
2. **Root Directory**: `frontend`. Framework is detected as Next.js.
3. Environment variables (Production and Preview):

```
NEXT_PUBLIC_API_URL=/api
NEXT_PUBLIC_APP_NAME=LearnVault
BACKEND_URL=https://<service>.onrender.com
```

4. Deploy. `BACKEND_URL` is baked into the rewrite at build time, so **redeploy** if you change it.
5. Copy the Vercel URL (and any custom domain) into Render's `FRONTEND_URL`, then redeploy the backend.

`vercel.json` pins the function region to `fra1`. Put Vercel and Render in nearby regions (both Frankfurt here) to keep the proxy hop fast; change both if your students are elsewhere.

## How requests and cookies flow

```
Browser ── https://app.vercel.app/api/auth/login ──▶ Vercel rewrite ──▶ https://api.onrender.com/api/auth/login
        ◀── Set-Cookie: lms_session (HttpOnly; Secure; SameSite=Lax; host = app.vercel.app)
```

Because the cookie belongs to the Vercel domain, it is first-party and survives Safari ITP and Chrome third-party cookie restrictions. The browser's `Origin` header is forwarded, so the backend's CORS and CSRF origin checks still see your real frontend URL.

`TRUST_PROXY=2` tells Express there are two proxies (Vercel, then Render) so `req.ip` is the student's IP. Check the IP column in Activity Logs after your first login: if every entry shows the same non-student IP, set `TRUST_PROXY=3` or `1` accordingly and redeploy. Rate limits are keyed by session and username, so a wrong value here does not lock users out; it only affects logged IPs and the per-IP login cap.

### Alternative: direct cross-site mode

Only if you cannot use the proxy (for example, a non-Next frontend):

- Backend: `CROSS_SITE_COOKIES=true`, `TRUST_PROXY=1`
- Frontend: `NEXT_PUBLIC_API_URL=https://<service>.onrender.com/api`

Cookies become `SameSite=None; Secure`. Some browsers block these as third-party cookies, so logins may fail for some users. A shared parent domain (`app.example.com` + `api.example.com`) avoids that.

## Custom domains

Add the domain in Vercel, then append it to `FRONTEND_URL` on Render (comma-separated). HTTPS is automatic on both platforms.

## Production checklist

- [ ] `NODE_ENV=production` on Render
- [ ] Secrets are long and random; none committed to Git
- [ ] `ADMIN_PASSWORD` removed from Render after seeding
- [ ] Atlas network access restricted; backups on (M10+)
- [ ] `FRONTEND_URL` lists only your domains
- [ ] `/health` returns 200
- [ ] Log in as admin, create a course, module, published video, and a test student; log in as the student in a private window and play the video
- [ ] Set the test student's expiry to one minute from now and confirm the open video stops within 30 seconds
- [ ] Videos on YouTube are Unlisted
