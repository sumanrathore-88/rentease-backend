# RentEase Backend

Express and MongoDB REST API for RentEase, a furniture and appliance rental platform.

## Requirements

- Node.js and npm
- MongoDB running locally, or a MongoDB connection URI

## Setup

From this repository folder, install dependencies:

```powershell
npm install
```

Create your local environment file from the example:

```powershell
Copy-Item .env.example .env
```

Update `.env` with your MongoDB URI and a private JWT secret. Keep `.env` local; it is ignored by Git.

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/rentease
JWT_SECRET=replace-with-a-long-random-secret
```

Start the API in development mode:

```powershell
npm run dev
```

The API runs at `http://localhost:5000`. Check it at `http://localhost:5000/api/health`.

## Main API routes

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Check that the server is running |
| `GET /api/products` | Browse available products |
| `POST /api/auth/register` | Create a customer account |
| `POST /api/auth/login` | Log in and receive a token |
| `/api/rentals` | Create and view rental requests; request pickup or extension |
| `/api/maintenance` | Create and view maintenance requests |
| `/api/admin` | Admin rental, inventory, maintenance, and overview operations |
| `/api/service-areas` | View and manage supported cities and pincodes |

Protected routes require the JWT returned by login or registration in the header:

```text
Authorization: Bearer <token>
```

Payments are not connected in this project version; checkout creates a rental request.
