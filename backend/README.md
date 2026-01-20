# FinTrack Backend - Production-Ready API

A secure, scalable Node.js/Express backend for the FinTrack Loan & EMI Tracking System with PostgreSQL database.

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        FINTRACK SYSTEM                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────────────┐ │
│  │   FRONTEND  │───▶│   BACKEND   │───▶│    POSTGRESQL      │ │
│  │   (React)   │    │  (Express)  │    │    (Database)      │ │
│  │   Vercel    │    │   Railway   │    │    Railway/Supabase│ │
│  └─────────────┘    └─────────────┘    └─────────────────────┘ │
│        ▲                  │                      │              │
│        │                  ▼                      │              │
│        │           JWT Auth Token                │              │
│        │                  │                      │              │
│        └──────────────────┴──────────────────────┘              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start (Local Development)

### Prerequisites
- Node.js 18+
- PostgreSQL 14+ (or Docker)
- npm or yarn

### Option 1: With Docker (Recommended)

```bash
# Start PostgreSQL and Backend
docker-compose up -d

# Run database migrations
docker exec fintrack-backend npx prisma migrate deploy

# Seed admin user
docker exec fintrack-backend npm run db:seed
```

### Option 2: Manual Setup

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.example .env
# Edit .env with your database credentials

# 3. Generate Prisma client
npm run db:generate

# 4. Run migrations
npm run db:push

# 5. Seed admin user
npm run db:seed

# 6. Start development server
npm run dev
```

## 📁 Project Structure

```
fintrack-backend/
├── prisma/
│   └── schema.prisma      # Database schema
├── src/
│   ├── index.ts           # Entry point
│   ├── middleware/
│   │   ├── auth.ts        # JWT authentication
│   │   └── errorHandler.ts
│   ├── routes/
│   │   ├── auth.ts        # Login/logout
│   │   ├── towns.ts       # Town CRUD
│   │   ├── borrowers.ts   # Borrower CRUD
│   │   ├── groups.ts      # Group management
│   │   ├── loans.ts       # Loan operations
│   │   ├── payments.ts    # Payment recording
│   │   ├── dashboard.ts   # Statistics
│   │   └── audit.ts       # Activity logs
│   ├── services/
│   │   ├── loanService.ts # Core business logic
│   │   └── auditService.ts
│   └── utils/
│       ├── prisma.ts      # DB client
│       ├── validators.ts  # Zod schemas
│       └── calculations.ts # EMI logic
├── frontend-integration/
│   └── apiClient.ts       # Drop-in API client
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## 🔐 Default Credentials

```
Username: Admin
Password: admin@123
```

⚠️ **IMPORTANT**: Change these immediately after first login!

## 🌐 API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Login and get JWT token |
| POST | `/api/auth/logout` | Logout (audit only) |
| GET | `/api/auth/me` | Get current user |
| POST | `/api/auth/change-password` | Change password |

### Towns
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/towns` | List all towns |
| GET | `/api/towns/:id` | Get town details |
| POST | `/api/towns` | Create town |
| PATCH | `/api/towns/:id` | Update town |
| DELETE | `/api/towns/:id` | Soft delete town |

### Borrowers
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/borrowers` | List borrowers |
| GET | `/api/borrowers/:id` | Get borrower details |
| POST | `/api/borrowers` | Register borrower |
| PATCH | `/api/borrowers/:id` | Update borrower |
| DELETE | `/api/borrowers/:id` | Soft delete |

### Groups
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/groups` | List groups |
| GET | `/api/groups/:id` | Get group with performance |
| POST | `/api/groups` | Create group |
| PATCH | `/api/groups/:id` | Update group |
| POST | `/api/groups/:id/members` | Add member |
| DELETE | `/api/groups/:id/members/:bid` | Remove member |
| DELETE | `/api/groups/:id` | Delete group & loans |

### Loans
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/loans` | List loans |
| GET | `/api/loans/:id` | Get loan with schedule |
| POST | `/api/loans` | Create loan |
| POST | `/api/loans/catchup` | Add catchup borrower |
| POST | `/api/loans/:id/recalculate` | Force recalculation |
| DELETE | `/api/loans/:id` | Soft delete |

### Payments
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/payments` | List payments |
| GET | `/api/payments/:id` | Get payment details |
| POST | `/api/payments` | Record payment |
| DELETE | `/api/payments/:id` | Soft delete |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/stats` | All statistics |
| GET | `/api/dashboard/emi-tracker` | EMI tracker data |
| GET | `/api/dashboard/collections-chart` | Chart data |

## 🚢 Deployment Guide

### Option A: Railway (Easiest - Recommended)

Railway provides free PostgreSQL and automatic deployments.

1. **Create Railway Account**
   - Go to [railway.app](https://railway.app)
   - Sign up with GitHub

2. **Create New Project**
   ```
   Click "New Project" → "Deploy from GitHub repo"
   Select your repository
   ```

3. **Add PostgreSQL**
   ```
   Click "New" → "Database" → "PostgreSQL"
   ```

4. **Configure Environment Variables**
   ```
   DATABASE_URL     = (auto-filled from PostgreSQL)
   JWT_SECRET       = (generate: openssl rand -base64 32)
   JWT_EXPIRES_IN   = 7d
   PORT             = 3001
   NODE_ENV         = production
   CORS_ORIGINS     = https://your-frontend.vercel.app
   ```

5. **Deploy**
   - Railway auto-deploys on push
   - Run migrations: `npx prisma migrate deploy`

### Option B: Render

1. Create account at [render.com](https://render.com)
2. Create PostgreSQL database
3. Create Web Service from GitHub repo
4. Add environment variables
5. Build command: `npm install && npx prisma generate && npm run build`
6. Start command: `npm start`

### Option C: Supabase + Vercel Serverless

1. **Supabase Database**
   - Create project at [supabase.com](https://supabase.com)
   - Get connection string from Settings → Database

2. **Vercel Functions**
   - Deploy as serverless functions
   - Requires restructuring routes to `/api` directory

### Option D: DigitalOcean / AWS / GCP

For production workloads:
- Use managed PostgreSQL (RDS, Cloud SQL)
- Deploy on App Platform, ECS, or Cloud Run
- Set up proper monitoring and backups

## 🔧 Frontend Integration

### Step 1: Add Environment Variable

Create `.env.local` in your frontend:
```env
VITE_API_URL=https://your-backend-url.railway.app/api
```

### Step 2: Replace dataStore

Copy `frontend-integration/apiClient.ts` to your frontend project.

### Step 3: Update Imports

Change from:
```typescript
import { dataStore } from './services/dataStore';
```

To:
```typescript
import { authApi, loanApi, paymentApi, dashboardApi } from './services/apiClient';
```

### Step 4: Handle Async Operations

Old code:
```typescript
const data = dataStore.get();
```

New code:
```typescript
const data = await dashboardApi.getStats();
```

## 🛡️ Security Features

- ✅ JWT-based authentication
- ✅ Password hashing with bcrypt (12 rounds)
- ✅ Rate limiting (100 req/15min)
- ✅ Helmet security headers
- ✅ CORS protection
- ✅ Input validation with Zod
- ✅ SQL injection prevention (Prisma)
- ✅ Audit logging for all operations
- ✅ Soft deletes for data integrity

## 📊 Business Logic Preserved

All your existing logic is maintained:
- ✅ EMI schedule generation
- ✅ FIFO payment allocation (interest first)
- ✅ Catchup loan functionality
- ✅ Loan recalculation
- ✅ Overdue detection
- ✅ Principal/Interest tracking
- ✅ Soft delete cascading
- ✅ Complete audit trails

## 🔄 Data Migration (from localStorage)

To migrate existing data from localStorage to the database:

1. Export from browser console:
```javascript
const data = localStorage.getItem('fintrack_v3_core_storage');
console.log(data);
// Copy the output
```

2. Create migration script (we can help with this)

## 📝 Environment Variables Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Secret for JWT signing (min 32 chars) |
| `JWT_EXPIRES_IN` | No | Token expiry (default: 7d) |
| `PORT` | No | Server port (default: 3001) |
| `NODE_ENV` | No | Environment (development/production) |
| `CORS_ORIGINS` | No | Allowed origins (comma-separated) |
| `RATE_LIMIT_WINDOW_MS` | No | Rate limit window (default: 900000) |
| `RATE_LIMIT_MAX_REQUESTS` | No | Max requests per window (default: 100) |

## 🐛 Troubleshooting

### Connection refused
- Check if PostgreSQL is running
- Verify DATABASE_URL is correct

### JWT errors
- Ensure JWT_SECRET is set
- Check token hasn't expired

### CORS errors
- Add frontend URL to CORS_ORIGINS
- Include protocol (https://)

### Migration issues
```bash
# Reset database (WARNING: deletes all data)
npx prisma migrate reset

# Generate fresh migration
npx prisma migrate dev --name init
```

## 📞 Support

For issues or questions about deployment, create a GitHub issue or reach out.

---

Built with ❤️ for FinTrack
