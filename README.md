# Multi-Tenant SaaS CRM REST API

A secure, multi-tenant Customer Relationship Management (CRM) REST API built
with Node.js, Express, and PostgreSQL. Implements **Shared Database, Shared
Schema** multi-tenancy with strict application-level data isolation and a
four-role RBAC system (`owner`, `admin`, `member`, `viewer`).

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Multi-Tenancy Strategy](#multi-tenancy-strategy)
3. [RBAC Matrix](#rbac-matrix)
4. [Database ERD](#database-erd)
5. [Project Structure](#project-structure)
6. [Setup & Running](#setup--running)
7. [API Reference](#api-reference)
8. [Testing](#testing)
9. [Security Design Notes](#security-design-notes)

---

## Architecture Overview

The application follows a layered architecture:

HTTP Request

|

v

authenticate (JWT)     -- Decodes JWT, sets req.user = { id, organizationId, role }

|

v

requireRole (RBAC)      -- Checks req.user.role against the route's allowed roles

|

v

Controller                -- Parses request, calls a Service, formats the response

|

v

Service                    -- Business logic, input validation, FK-tenant checks,

|                          ownership-scoping decisions

v

Repository                  -- Tenant-scoped SQL. organization_id is injected from

(extends the constructor, never from client input.

BaseTenantRepository)

|

v

PostgreSQL (Shared Database, Shared Schema)

**Where everything lives:**

| Concern | Location |
|---|---|
| JWT verification & tenant-context extraction | `src/middlewares/authenticate.js` |
| RBAC role gate | `src/middlewares/requireRole.js` |
| Member-level "only mutate your own records" logic | `src/services/ownershipPolicy.js` |
| Tenant-scoping enforcement (the core isolation guarantee) | `src/repositories/BaseTenantRepository.js` |
| Foreign-key tenant-ownership verification (deals to contacts, tasks to contacts/deals) | `src/services/dealService.js`, `src/services/taskService.js` |
| Centralized error to HTTP status mapping | `src/middlewares/errorHandler.js` |

---

## Multi-Tenancy Strategy

This API uses **Shared Database, Shared Schema** multi-tenancy: every
tenant's data lives in the same tables, distinguished by an
`organization_id` column. This is the most resource-efficient pattern for
SaaS products, but it means a single missed `WHERE organization_id = ?`
filter could leak data across tenants. The application is architected so
that mistake is structurally difficult to make:

### 1. JWT carries the tenant context

On login/register, the JWT payload is signed with:

```json
{ "userId": "...", "organizationId": "...", "role": "...", "exp": ... }
```

`src/middlewares/authenticate.js` verifies the signature, then attaches a
**trusted** `req.user = { id, organizationId, role }` to every authenticated
request. Nothing downstream ever reads a tenant ID from the request body,
query string, or path params -- only from this verified JWT claim.

### 2. The Repository pattern makes the tenant filter unavoidable

`src/repositories/BaseTenantRepository.js` is the cornerstone of the
isolation guarantee. Every entity repository (`ContactRepository`,
`DealRepository`, `TaskRepository`) extends it and is instantiated
**per-request** with `organizationId` bound in the constructor:

```js
class ContactRepository extends BaseTenantRepository {
  constructor(organizationId) {
    super(db, 'contacts', organizationId);
  }
}
```

Because `organizationId` is bound at construction time rather than passed
as a per-call argument, there is no code path in `findAll`, `findById`,
`insert`, `updateById`, or `deleteById` that can run a query without
`AND organization_id = $orgId` in the `WHERE` clause. The constructor even
throws immediately if `organizationId` is falsy -- a missing tenant context
is a loud failure, never a silent cross-tenant query.

`insert()` injects `organization_id` from `this.orgId`, **not** from the
data payload -- so a malicious client cannot smuggle a different
`organization_id` (or `created_by`) into a request body and have it
override the trusted value. (See `tests/integration/security-hardening.test.js`
for explicit tests of this.)

### 3. IDOR returns 404, not 403

If User A from Organization A requests `GET /api/contacts/{Org_B_contact_id}`,
the repository runs:

```sql
SELECT * FROM contacts WHERE id = $1 AND organization_id = $2
```

This returns zero rows -- identical to the record simply not existing. The
service layer then throws a `NotFoundError` -> **404**. This is intentional:
returning `403 Forbidden` would leak the fact that a record with that ID
exists somewhere in the system. `404` reveals nothing about cross-tenant
data. The same logic applies uniformly to `GET`, `PUT`, and `DELETE`.

### 4. Foreign-key hijacking prevention

When creating a `Deal` (which references a `contact_id`) or a `Task` (which
optionally references `contact_id`/`deal_id`), the service layer
re-validates that the referenced ID belongs to the **caller's** tenant
*before* allowing the write:

```js
// src/services/dealService.js
async function assertContactBelongsToTenant(user, contactId) {
  const contactRepo = new ContactRepository(user.organizationId);
  const contact = await contactRepo.findById(contactId); // tenant-scoped lookup
  if (!contact) {
    throw new BadRequestError('contact_id does not reference a valid contact in your organization');
  }
}
```

Since `findById` is tenant-scoped, a `contact_id` belonging to another
organization simply isn't found -- the request is rejected with `400`
without ever revealing whether the ID exists elsewhere.

### 5. Aggregations are tenant-scoped by construction

The dashboard endpoint (`src/services/dashboardService.js`) calls
`count()`, `sumValue()`, `countByStage()`, and `countPending()` -- all of
which live on the tenant-scoped repositories, so every `COUNT`/`SUM`/`GROUP
BY` automatically includes the `organization_id` filter. There is no
"global" repository method that aggregates across tenants.

---

## RBAC Matrix

Four roles are supported, defined centrally in `src/utils/roles.js`:

| Capability | Owner | Admin | Member | Viewer |
|---|:---:|:---:|:---:|:---:|
| Read Contacts / Deals / Tasks | Yes | Yes | Yes | Yes |
| Create Contacts / Deals / Tasks | Yes | Yes | Yes | No |
| Update **any** Contact/Deal/Task in the org | Yes | Yes | No (own only) | No |
| Update Contacts/Deals/Tasks **they created** | Yes | Yes | Yes | No |
| Delete **any** Contact/Deal/Task in the org | Yes | Yes | No (own only) | No |
| Delete Contacts/Deals/Tasks **they created** | Yes | Yes | Yes | No |
| Invite new users | Yes | Yes | No | No |
| List organization members | Yes | Yes | Yes | Yes |
| View dashboard | Yes | Yes | Yes | Yes |
| Delete organization / manage billing (conceptual) | Yes | No | No | No |

**Enforcement is two-layered:**

1. **Route-level gate** (`requireRole` middleware): blocks `viewer` from
   ever reaching a write controller at all. A `viewer` attempting `POST
   /api/contacts` gets `403` before any service/repository code runs.
2. **Ownership scoping** (`src/services/ownershipPolicy.js`): for roles
   that pass the route gate (`owner`, `admin`, `member`), the service layer
   decides whether the mutation is unrestricted (`owner`/`admin`) or must
   be additionally scoped to `created_by = currentUserId` (`member`). This
   is implemented by appending `AND created_by = $n` to the repository's
   `UPDATE`/`DELETE` query -- so a `member` attempting to edit someone
   else's contact gets the same "0 rows matched -> 404" treatment as a
   cross-tenant IDOR attempt.

```js
// src/services/ownershipPolicy.js
function ownershipScopeFor(role, userId) {
  if (canMutateAny(role)) return null; // owner/admin: unrestricted
  return { ownerId: userId, ownerColumn: 'created_by' }; // member: own records only
}
```

---

## Database ERD

+-------------------+

|   organizations    |

+-------------------+

| id (PK)            |

| name                |

| created_at          |

+-------------------+

| 1

|

| N

+-------------------+        +-------------------+

|      users          |        |     contacts        |

+-------------------+        +-------------------+

| id (PK)             |        | id (PK)              |

| organization_id(FK) |<----+  | organization_id (FK) |

| name                 |     |  | name                 |

| email (unique)       |     |  | email                |

| password_hash        |     |  | phone                |

| role                 |     |  | created_by (FK users)|

| status               |     |  | created_at            |

+-------------------+     |  +-------------------+

|             | 1

|             |

|             | N

|   +-------------------+

|   |       deals          |

|   +-------------------+

|   | id (PK)               |

|   | organization_id (FK)  |

+---| created_by (FK users) |

| title                  |

| value                  |

| stage                  |

| contact_id (FK)        |

+-------------------+

| 1 (optional)

|

+-------------------+

|       tasks           |

+-------------------+

| id (PK)                |

| organization_id (FK)   |

| title                   |

| status                  |

| due_date                |

| contact_id (FK, null)   |

| deal_id (FK, null)      |

| assigned_to (FK users)  |

| created_by (FK users)   |

+-------------------+

Every tenant-specific table (`users`, `contacts`, `deals`, `tasks`) carries
`organization_id NOT NULL REFERENCES organizations(id) ON DELETE CASCADE`.
Indexes (see `src/db/schema.sql`) always lead with `organization_id` so
every tenant-scoped query can use an index:

```sql
CREATE INDEX idx_contacts_org_id ON contacts(organization_id);
CREATE INDEX idx_contacts_org_id_email ON contacts(organization_id, email);
CREATE INDEX idx_deals_org_id_stage ON deals(organization_id, stage);
CREATE INDEX idx_tasks_org_id_status ON tasks(organization_id, status);
-- ...and more; see schema.sql for the full list
```

---

## Project Structure

project-root/

|-- src/

|   |-- controllers/      HTTP request handling and response formatting

|   |-- middlewares/       authenticate, requireRole, errorHandler, asyncHandler

|   |-- services/           business logic, validation, FK-tenant checks, ownership policy

|   |-- repositories/       BaseTenantRepository + entity repositories (tenant scoping)

|   |-- routes/               Express routers wiring middleware + controllers

|   |-- db/                    pool.js, schema.sql, migrate.js, seed.js

|   |-- utils/                 roles.js, errors.js, queryParams.js

|   -- app.js                 Express app factory / entry point |-- tests/ |   |-- integration/       full HTTP-level tests (auth, RBAC, tenant isolation, CRUD, etc.) |   |-- unit/                 pure logic tests (roles, ownership policy, middlewares) |   -- helpers/               test database seeding utilities

|-- docker-compose.yml

|-- Dockerfile

|-- openapi.yaml              OpenAPI 3.0 spec

|-- postman_collection.json

|-- .env.example

`-- README.md

---

## Setup & Running

### Option A: Docker (recommended)

```bash
cp .env.example .env
docker-compose up -d
```

This boots PostgreSQL on `5432` and the API on `8080`. The API container
runs `node src/db/migrate.js && node src/app.js` on startup -- migrations
are idempotent (`CREATE TABLE IF NOT EXISTS`), so this is safe on every
restart.

To load demo data (two organizations, all four roles, sample
contacts/deals/tasks):

```bash
docker-compose exec api node src/db/seed.js
```

### Option B: Local Node + local/external Postgres

```bash
npm install
cp .env.example .env   # edit DB_* vars to point at your Postgres instance
npm run migrate
npm run seed            # optional demo data
npm start
```

### Seeded demo accounts (after `npm run seed`)

All seeded users share the password `password123`.

| Organization | Email | Role |
|---|---|---|
| Acme Corp | owner@acme.test | owner |
| Acme Corp | admin@acme.test | admin |
| Acme Corp | member@acme.test | member |
| Acme Corp | viewer@acme.test | viewer |
| Beta Industries | owner@beta.test | owner |
| Beta Industries | admin@beta.test | admin |
| Beta Industries | member@beta.test | member |
| Beta Industries | viewer@beta.test | viewer |

---

## API Reference

Full machine-readable spec: [`openapi.yaml`](./openapi.yaml). A ready-to-run
Postman collection (including pre-built cross-tenant security test
requests) is at [`postman_collection.json`](./postman_collection.json).

| Method | Path | Auth | Roles |
|---|---|---|---|
| POST | `/api/auth/register` | none | -- |
| POST | `/api/auth/login` | none | -- |
| GET | `/api/auth/me` | required | any |
| POST | `/api/organizations/invites` | required | owner, admin |
| GET | `/api/organizations/members` | required | any |
| GET / POST | `/api/contacts` | required | any (read) / owner,admin,member (write) |
| GET / PUT / DELETE | `/api/contacts/:id` | required | any (read) / owner,admin,member (write, member=own only) |
| GET / POST | `/api/deals` | required | same pattern as contacts |
| GET / PUT / DELETE | `/api/deals/:id` | required | same pattern as contacts |
| GET / POST | `/api/tasks` | required | same pattern as contacts |
| GET / PUT / DELETE | `/api/tasks/:id` | required | same pattern as contacts |
| GET | `/api/dashboard` | required | any |

### List endpoint query parameters (Contacts, Deals, Tasks)

- `page`, `page_size` -- pagination (opt-in: omit both to get a plain array;
  supply either to get `{ data: [...], pagination: {...} }`). `page_size`
  is clamped to a maximum of 100.
- `sort_by`, `sort_order` (`asc`|`desc`) -- sorting, restricted to an
  allowlist of columns per entity (prevents SQL injection via column name).
- Entity-specific filters, e.g. `?stage=lead` (deals), `?status=pending`
  (tasks), `?created_by=<uuid>` (all three).

---

## Testing

```bash
npm test
```

The suite uses a **separate** test database (`crm_db_test`, configured via
`.env.test`) and runs against a real PostgreSQL instance -- not mocks --
because the entire point of this project is to prove the SQL-level tenant
filtering actually works.

| File | What it covers |
|---|---|
| `tests/integration/auth.test.js` | register/login/me, password hashing, duplicate-email handling |
| `tests/integration/tenant-isolation.test.js` | **The core security suite.** IDOR (GET/PUT/DELETE across tenants -> 404), FK hijacking (deals/tasks referencing another tenant's contact/deal -> 400), list-endpoint leakage, dashboard aggregation isolation, "never a 500 under attack" |
| `tests/integration/rbac.test.js` | Full RBAC matrix: viewer read-only, owner/admin unrestricted CRUD, member own-records-only enforcement |
| `tests/integration/security-hardening.test.js` | JWT tampering (wrong secret, `alg: none`), payload injection of `organization_id`/`created_by`/`role`, password-leak checks |
| `tests/integration/contacts.test.js`, `deals.test.js`, `tasks.test.js` | CRUD contract + validation (required fields, enum validation, FK existence) |
| `tests/integration/pagination-filtering-sorting.test.js` | Pagination bounds/clamping, sort-column allowlisting (incl. SQL-injection attempt via `sort_by`), filter allowlisting |
| `tests/integration/dashboard.test.js` | Aggregation correctness across contacts/deals/tasks |
| `tests/integration/error-handling.test.js` | Malformed JSON, malformed UUIDs, expired/forged JWTs, unknown routes -- always a clean 4xx, never a 500 |
| `tests/integration/organizations.test.js` | Invite flow, duplicate-email/invalid-role rejection |
| `tests/unit/*` | `BaseTenantRepository` SQL-shape assertions, `ownershipScopeFor`, `requireRole`, `authenticate`, `errorHandler`, `queryParams` -- pure logic, no DB |

As of this writing, the full suite is **161 passing tests across 18 test
files** with zero failures.

---

## Security Design Notes

- **Passwords**: hashed with `bcryptjs` (configurable salt rounds via
  `BCRYPT_SALT_ROUNDS`). Never returned in any API response.
- **JWT**: signed with `JWT_SECRET` (HMAC); default `jsonwebtoken` algorithm
  verification rejects `alg: none` and signature mismatches.
- **Token invalidation**: this implementation uses standard short-lived
  JWTs (`JWT_EXPIRES_IN`, default 24h) with no server-side revocation list,
  per the task's stated scope. For production use, consider shorter
  expirations plus refresh tokens, or a revocation check, if a user's role
  changes or they're removed mid-session.
- **Invited users**: created with an unusable random `password_hash` stub
  and `status = 'invited'` -- they cannot log in until a real
  accept-invite/set-password flow (out of scope here) completes. This
  avoids ever storing a guessable or empty password hash.
- **SQL injection**: all queries are parameterized (`$1`, `$2`, ...).
  Dynamic identifiers (sort columns, filter columns) are validated against
  hard-coded allowlists per entity -- never interpolated from raw user
  input.
- **Generic error responses**: unknown errors return `{ "error": "Internal
  server error" }` with no stack trace; only `AppError` subclasses (and a
  small set of recognized Postgres error codes) produce specific messages.

  Demo video:
  https://drive.google.com/file/d/1-lKjB92c9JwX40j-HF8miH39A42IpByx/view?usp=sharing

  Live video:
  https://drive.google.com/file/d/1etGmm8LV9RZGCAkf6qKLrsiO3hoV4Qft/view?usp=sharing