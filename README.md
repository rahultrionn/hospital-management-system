# Hospital Management System (HMS)

The Hospital Management System is a role-based healthcare web application. It facilitates interaction between patients, doctors, and system administrators. The application incorporates artificial intelligence to support clinical workflows, including patient symptom guidance, pre-consultation medical history synthesis, and draft prescriptions for physicians.

## Key Features

### Patient Portal
* **Symptom Advisor**: Patients describe their current symptoms in plain text. The system uses Gemini AI to suggest clinical specialties and provide home-care guidance.
* **Appointment Booking**: Users search for approved doctors, view available one-hour slots within each doctor's working hours, and book up to eight patients per slot by default. Doctors can adjust capacity per working period; a six-hour schedule at default capacity allows up to 48 appointments per day.
* **Profile Management**: Patients store and update their medical history, contact information, and appointment history.

### Doctor Portal
* **Dashboard and Analytics**: Doctors track their daily and weekly appointments alongside estimated revenue metrics.
* **Pre-Consultation Synthesis**: The system automatically summarizes the patient's medical history and appointment reason using Gemini AI to prepare the doctor.
* **Suggested Prescriptions**: Doctors receive AI-generated drug suggestions, dosages, and contraindication warnings based on the patient's history. Doctors can modify or override these suggestions before finalizing the prescription.
* **Availability Management**: Doctors configure their active consultation slots.

### Admin Portal
* **Credential Verification**: Admins review and approve or reject newly registered doctors.
* **System-Wide Auditing**: Admins access complete lists of appointments, patients, and registered doctors.
* **Profile Management**: Admins edit administrative credentials and manage dashboard settings.

## Technical Stack

### Frontend
* **React 19**: Component lifecycle management, custom hooks, and state coordination.
* **Redux Toolkit**: Centralized global store managing authentication, active profiles, and active appointment bookings.
* **Tailwind CSS 4**: Styled using the `@tailwindcss/vite` plugin for compiled utility classes and fast builds.
* **Ant Design (antd)**: Used for layout grids, interactive calendars, forms, notifications, and loading indicators.
* **React Router Dom**: Dynamic client-side routing and role-based route protection.
* **Axios**: HTTP client with interceptors to automatically attach JSON Web Tokens (JWT) to request headers.

### Backend
* **Express**: REST API routing, request parsing, and error-handling middleware.
* **Google Generative AI (`@google/generative-ai`)**: Implements client connections to Gemini models. Features a fallback mechanism querying models (`gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-1.5-flash`) sequentially until a response is received. Includes a local simulation fallback when no API key is provided.
* **Authentication & Cryptography**: Short-lived JWT access tokens and HTTP-only refresh cookies. New passwords use Argon2id; existing bcrypt hashes are upgraded at the next successful login. Signup email verification uses expiring, hashed one-time tokens.
* **Security & Utility Middleware**:
  * `cors`: Configured to whitelist specific development origins.
  * `helmet`: Sets HTTP response headers to protect against common web vulnerabilities.
  * `express-rate-limit`: Prevents brute-force requests on authentication and general routes.
  * Signup uses a hidden honeypot field; authentication routes are limited to 10 requests per IP per 15 minutes. No CAPTCHA provider is configured.
  * `customMongoSanitize`: Custom middleware in `app.js` that recursively deletes request payload properties containing `$` or `.` to block NoSQL injection attacks.
  * `compression`: Gzips responses to reduce bandwidth usage.
  * `nodemailer`: Dispatches notification emails to users.

### Database & Services
* **MongoDB**: Document database storing user, patient, doctor, and appointment collections.
* **Mongoose**: Object Document Mapper (ODM) enforcing schema validation and collection relationships.

## Local Development Setup

### Prerequisites
* Node.js v20 or higher
* MongoDB server running locally or hosted on MongoDB Atlas
* Google Gemini API Key (optional; simulation mode is active if key is missing)
* Gmail Account and App Password (optional; required for email dispatching)

### Repository Setup
Clone the repository to your local system and enter the project directory:
```bash
git clone https://github.com/your-username/hospital-management-system.git
cd hospital-management-system
```

### Backend Configuration

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Copy `backend/.env.example` to `backend/.env` and set your MongoDB URI and unique secrets. For email verification, set `EMAIL_USER` and a Gmail App Password in `EMAIL_PASSWORD`.
3. Install dependencies:
   ```bash
   npm install
   ```
4. (Optional) Run the database seed script to initialize the default admin account:
   ```bash
   node seed.js
   ```
   *Set a unique `ADMIN_PASSWORD` of at least 12 characters before creating the initial admin account. The project does not use a shared default admin password.*
5. Start the backend:
   ```bash
   npm run dev
   ```

### Frontend Configuration

1. Open a new terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Copy `frontend/.env.example` to `frontend/.env`. The local API URL is `http://localhost:5000`.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

## Visual Preview

The following screenshots demonstrate the user interface, doctor scheduling, and AI assistant capabilities.

![Login Page](./projectImages/hospital-1.webp)
![Patient Dashboard](./projectImages/hospital-2.webp)
![Doctor Schedule](./projectImages/hospital-3.webp)
![Booking Form](./projectImages/hospital-4.webp)
![AI Symptom Guidance](./projectImages/hospital-5.webp)
![Admin Interface](./projectImages/hospital-6.webp)
![AI Prescription Suggestions](./projectImages/hospital-7.webp)
![Medical Record Synthesis](./projectImages/hospital-8.webp)

## API and Operations

- The current API is available under `/api/v1`. Existing unversioned endpoints remain mounted for compatibility. The frontend uses `/api/v1`.
- `GET /health/live` checks that the process responds. `GET /health/ready` (also `/api/v1/health`) reports whether MongoDB is connected.
- Request logs contain method, route template, status, and duration; they omit query strings and request/response bodies. Sensitive mutations are recorded in MongoDB's `auditlogs` collection. Admins can page through them at `GET /api/v1/admin/audit-logs?page=1&limit=25`.
- Authenticated AI and appointment-booking actions have a per-user limit of 60 requests per minute. The existing global and authentication IP limits also apply.
- Prescription PDFs are available to the appointment's patient, assigned doctor, and admins at `GET /api/v1/appointment/appointment/:id/prescription.pdf`.
- TOTP two-factor setup uses `POST /api/v1/auth/2fa/setup`, then `POST /api/v1/auth/2fa/enable` with `{ "code": "123456" }`. Setup returns a secret and `otpauth://` URL for an authenticator app. Sign-in then accepts `totpCode`; disabling uses `POST /api/v1/auth/2fa/disable` with the current code. The database stores encrypted TOTP secrets; configure a stable `TOTP_ENCRYPTION_KEY` before enabling 2FA in production, and keep the setup secret private.

## Vercel Deployment

Deploy this repository as two Vercel projects: set the frontend project's Root Directory to `frontend` and the backend project's Root Directory to `backend`. The backend's `api/index.js` exports the Express app as a Vercel function. The frontend includes a rewrite for client-side routes.

Set `VITE_API_URL` in the frontend project to the backend deployment URL. In the backend project, set `FRONTEND_URL` to the frontend deployment URL, plus `MONGO_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `TOTP_ENCRYPTION_KEY`, `ADMIN_PASSWORD`, `EMAIL_USER`, `EMAIL_PASSWORD`, and any `GEMINI_API_KEY` you use. For separate default `*.vercel.app` frontend/backend domains, set `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` so the refresh cookie can cross between them. Keep the secrets in Vercel's Environment Variables, not in source files.

Email verification is implemented but requires valid `EMAIL_USER` and `EMAIL_PASSWORD` settings in `backend/.env` before new accounts can be created. SMS reminders, cloud file storage, payments, video calls, hosted CI/CD, external monitoring, and staging load tests still need the external credentials or infrastructure listed in the original project plan.

For a hosted deployment, configure these values in the hosting provider: MongoDB URI, unique `JWT_SECRET` and `JWT_REFRESH_SECRET`, a stable `TOTP_ENCRYPTION_KEY`, `ADMIN_PASSWORD`, `FRONTEND_URL`, `EMAIL_USER`, `EMAIL_PASSWORD`, and `COOKIE_SECURE=true` behind HTTPS.
