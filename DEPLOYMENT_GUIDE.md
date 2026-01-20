# Deployment Guide for FinTrack

## 1. Git Setup (First Step)
Before deploying, we need to push your code to GitHub.

1.  **Initialize Git**:
    Open a terminal in `d:\fintrack-complete` and run:
    ```bash
    git init
    git add .
    git commit -m "Initial commit - Complete FinTrack System"
    ```

2.  **Push to GitHub**:
    - Create a new repository on GitHub (e.g., `fintrack-complete`).
    - Copy the "Remote Add" commands provided by GitHub (looks like `git remote add origin ...`).
    - Run those commands in your terminal.
    - Run `git push -u origin master` (or `main`).

---

## 2. Deploy Frontend (Vercel)
Vercel is the best place to host your React/Vite frontend.

1.  Go to [Vercel Dashboard](https://vercel.com/dashboard).
2.  Click **"Add New..."** -> **"Project"**.
3.  Import your `fintrack-complete` repository.
4.  **Configure Project**:
    - **Framework Preset**: Vite
    - **Root Directory**: Click "Edit" and select `frontend`.
5.  **Environment Variables**:
    - Add `VITE_API_URL` with the value of your **Backend URL** (You will get this in the next step, for now you can leave it blank or put a placeholder like `https://your-backend.railway.app/api`).
    - *Note: You typically deploy the backend first to get the URL, then come back and update this variable in Vercel settings -> Environment Variables, then redeploy.*
6.  Click **Deploy**.

---

## 3. Deploy Backend (Railway)
Railway is cleaner than Render for this setup and supports PostgreSQL and simple Node.js deployment.

1.  Go to [Railway Dashboard](https://railway.app/).
2.  Click **"New Project"** -> **"Deploy from GitHub repo"**.
3.  Select your `fintrack-complete` repo.
4.  **Configure Service**:
    - Railway will likely detect two folders. You want to deploy the `backend`.
    - Go to **Settings** -> **Root Directory** and set it to `/backend`.
5.  **Database Setup (PostgreSQL)**:
    - In the project canvas, right-click and select **"Database"** -> **"PostgreSQL"**.
    - This will create a database service.
6.  **Environment Variables**:
    - Go to your Backend Service -> **Variables**.
    - Add `PORT` = `3000` (or `8080`, Railway assigns one automatically, usually you don't need to set this if you read `process.env.PORT`).
    - **CRITICAL**: Connect the database.
        - In the Variable view, click **"New Variable"**.
        - Name: `DATABASE_URL`.
        - Value: Use the format `${{Postgres.DATABASE_URL}}` (Railway's variable reference) OR copy the *Internal Connection URL* from the Postgres service credentials.
    - Add `JWT_SECRET` = `your-secret-key-here`.
    - Add `CORS_ORIGINS` = `https://your-vercel-frontend-url.vercel.app` (The URL from step 2).
    - Add `NODE_ENV` = `production`.

### **IMPORTANT: Switching from SQLite to Postgres**
Your code currently runs on SQLite (`dev.db`). For Railway `PostgreSQL`, you must update `prisma/schema.prisma`.

**Option A (Recommended for Production):**
1.  Before pushing to Git (or in a new commit), edit `backend/prisma/schema.prisma`.
2.  Change `provider = "sqlite"` to `provider = "postgresql"`.
3.  Remove any SQLite-specific hacks if present (like the `String[]` workaround I added earlier), OR simpler: **Just change the provider line**.
    - *Note: My previous fix for SQLite changed `documents String[]` to `documents String`. If you want full Postgres features back, you'd revert that, but keeping it as `String` works on Postgres too.*
4.  Commit and push: `git commit -am "Switch to Postgres for deployment" && git push`.
5.  Railway will detect the change. You might need to add a "Build Command" in Railway Settings: `npx prisma generate && npx prisma migrate deploy`.
6.  Update "Start Command" to: `npm start`.

---

## 4. Final Connection
1.  Once Backend is deployed on Railway, copy the **Public Domain** (e.g., `fintrack-backend.up.railway.app`).
2.  Go back to **Vercel** -> Project Settings -> Environment Variables.
3.  Update `VITE_API_URL` to `https://fintrack-backend.up.railway.app/api` (Don't forget the `/api` at the end if your code expects it, check `dataStore.ts`).
    - *Check `frontend/services/dataStore.ts`: It uses `import.meta.env.VITE_API_URL || 'http://localhost:3001/api'`. So if you set the variable to just the domain, the code might need `/api`. Usually set it to `https://.../api`.*
4.  **Redeploy** Vercel (Go to Deployments -> Redeploy).
