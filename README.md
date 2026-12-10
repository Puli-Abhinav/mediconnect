# mediconnect

## API Endpoints

### `POST /api/auth/register`

Registers a new patient account. Any `role` field supplied by the client is ignored; new accounts are always assigned the `PATIENT` role server-side.

**Request Body** (`application/json`):

```json
{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "password": "Password123!"
}
```

- `name`: required string, trimmed, 1–100 characters
- `email`: required valid email address, trimmed and lowercased
- `password`: required string, 8–72 characters

**Responses**:

- `201 Created`: Returns `{ "user": { "id", "name", "email", "role", "createdAt" } }`
- `400 Bad Request`: Validation failure (`VALIDATION_ERROR`)
- `409 Conflict`: Email already registered (`EMAIL_TAKEN`)
- `500 Internal Server Error`: Generic error response

### `POST /api/auth/login`

Authenticates an active user and returns a short-lived JWT (`JWT_EXPIRES_IN`, default `1h`).

**Request Body** (`application/json`):

```json
{
  "email": "asha@example.com",
  "password": "Password123!"
}
```

**Responses**:

- `200 OK`: Returns `{ "token": "<jwt>", "user": { "id", "name", "email", "role", "createdAt" } }`
- `400 Bad Request`: Validation failure (`VALIDATION_ERROR`)
- `401 Unauthorized`: Invalid email or password (`INVALID_CREDENTIALS`)
- `403 Forbidden`: Account is deactivated (`ACCOUNT_DEACTIVATED`)

### `GET /api/auth/me`

Returns the authenticated user's profile using `Authorization: Bearer <token>`.

**Responses**:

- `200 OK`: Returns `{ "user": { "id", "name", "email", "role", "createdAt" } }`
- `401 Unauthorized`: Missing, malformed, or expired token (`INVALID_TOKEN`)
- `403 Forbidden`: Account is deactivated (`ACCOUNT_DEACTIVATED`)
