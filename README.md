# Smart College Management

A responsive engineering-college student portal built with Express, SQLite, and vanilla JavaScript. The application starts on a login page and loads student data through an authenticated server session.

## Demo credentials

Student accounts:

| Register number | Password | Student |
|---|---|---|
| `23CSE001` | `student123` | Ananya Rao |
| `23CSE002` | `student123` | Rohan Mehta |

Admin account:

- Username: `admin`
- Password: `admin123`

The two student accounts intentionally have different attendance, marks, notification, profile, and material data.

## Run locally

1. Install Node.js 18 or newer.
2. Open PowerShell in this project directory.
3. Install dependencies: `npm.cmd install`.
4. Start the server: `npm.cmd start`.
5. Open http://localhost:5000.

The SQLite database is initialized automatically. If the existing database has the old demo schema, the server detects and replaces that incompatible schema before seeding the new relational data.

## Application flow

`Login -> authenticated session -> personalized student workspace`

Student pages include Dashboard, Profile, Attendance, Internal Marks, Timetable, Faculty, Notices, Study Materials, Notifications, Academic Calendar, Performance, and Settings.

The admin login provides an overview and functional student management actions for listing, adding, and deleting student records. Backend routes are protected by role.

## Security behavior

- Passwords are stored as bcrypt hashes.
- Sessions are server-side and identified with an HTTP-only cookie.
- Student data is fetched through `/api/student/me`; the client never supplies a student ID.
- Unauthenticated requests receive `401`.
- Student sessions cannot access admin routes.
- Profile and password updates are scoped to the authenticated session.
- SQL statements use parameterized values.

## Project structure

```text
index.html   Login and application shell
style.css    Responsive campus portal styling
app.js       Client routing, rendering, forms, and API calls
server.js    Express server, SQLite schema, authentication, and APIs
database.db  Local generated SQLite database
```

## Testing the main flows

1. Log in as `23CSE001` and review Dashboard, Attendance, Marks, and Notifications.
2. Sign out and log in as `23CSE002`; confirm the name, profile photo, attendance, marks, and unread state differ.
3. Open `/api/student/me` without logging in; it should return `401`.
4. Log in as `admin`, open Student management, add a record, and delete it.
5. Edit profile contact details and change the student password from Settings.
6. Use timetable weekday tabs, faculty search, notification read state, and responsive mobile navigation.

## Configuration and deployment

The server uses `PORT` when supplied and defaults to `5000`:

```powershell
$env:PORT = 5000
npm.cmd start
```

For production, use a persistent database volume, a strong session-secret implementation, HTTPS, object storage for uploads, email-backed password resets, and a reverse proxy. The current project uses local SQLite and in-memory sessions for an engineering-college demonstration.

## Known scope

The local demo includes seeded study material records but does not yet expose a multipart file-upload form. Payment gateways, email/SMS delivery, and cloud deployment infrastructure are outside the local demonstration scope.
