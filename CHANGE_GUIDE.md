# Panel Change Guide: Where to Edit What

Each likely request with its **file : line** and the edit. To find *which file handles a screen*, see [WORKFLOW.md](WORKFLOW.md) Parts 2–3.

> **Golden rules**
> 1. Permissions and validations exist on **both sides**. The **server** copy is real security; the **client** copy hides buttons and shows errors while typing. Change both. Exception: the station, charger and prices forms have **no** browser-side validation; the server checks them and its message appears at the top of the dialog.
> 2. After editing `schema.prisma`, run `npm --prefix server run db:migrate`, then restart the API.
> 3. The client reloads by itself; the API restarts by itself with `npm run api`.

---

## A. Roles, responsibilities and user options

### A1. Change a person's role (no code)
Admin → **Users** → that user's **Role** dropdown (saves immediately; the user signs in again). Use the **Active** switch to block or unblock.
API: `PATCH /api/users/:id/role` → `server/src/users/users.service.ts:91`.

### A2. Approve / reject new station owners and technicians (no code)
Admin → **Account requests** → Approve / Reject (a reason is required and is shown to the user at sign-in).
API: `server/src/users/users.service.ts:32` (list), `:40` (approve), `:50` (reject).

### A2b. Approve / reject new stations (no code)
Admin or Manager → **Station reviews** → open the 4 PDFs → **Approve station** (only enabled when nothing is missing) or **Reject** with a reason. Details in section B4.

### A3. "Let role X do action Y": edit the permission map
Edit the **same line in both files**. The client line is always the server line + 4.

| Permission | Server `server/src/common/permissions.ts` | Client `client/src/config/permissions.ts` | Who has it |
|---|---|---|---|
| `overview:view` | 6 | 10 | everyone |
| `accounts:approve` (Account requests) | 7 | 11 | ADMIN |
| `users:manage` | 8 | 12 | ADMIN |
| `stations:view` | 9 | 13 | ADMIN, EV_OWNER, STATION_OWNER, MANAGER |
| `stations:create` (Add station) | 10 | 14 | **STATION_OWNER only** |
| `stations:edit` | 11 | 15 | ADMIN, STATION_OWNER |
| `stations:approve` (Station reviews: approve / reject) | 12 | 16 | **ADMIN, MANAGER** |
| `stations:documents` (open / upload proof PDFs) | 13 | 17 | ADMIN, STATION_OWNER, MANAGER |
| `chargers:add` (Add charger) | 14 | 18 | **STATION_OWNER only** |
| `chargers:switch` (Switch charger on/off) | 15 | 19 | ADMIN, STATION_OWNER |
| `prices:manage` (Prices dialog, charger price) | 16 | 20 | **STATION_OWNER only** |
| `vehicles:manage` | 17 | 21 | EV_OWNER |
| `bookings:view` | 18 | 22 | EV_OWNER, STATION_OWNER, MANAGER |
| `bookings:create` | 19 | 23 | EV_OWNER |
| `bookings:reschedule` | 20 | 24 | EV_OWNER |
| `bookings:cancel` | 21 | 25 | EV_OWNER, STATION_OWNER |
| `sessions:view` | 22 | 26 | EV_OWNER, STATION_OWNER, MANAGER |
| `sessions:control` (Start/Stop) | 23 | 27 | EV_OWNER, STATION_OWNER |
| `sessions:walkin` | 24 | 28 | EV_OWNER |
| `invoices:view` | 25 | 29 | EV_OWNER, STATION_OWNER, MANAGER |
| `invoices:pay` | 26 | 30 | EV_OWNER |
| `tickets:view` (Maintenance page) | 27 | 31 | EV_OWNER, STATION_OWNER, TECHNICIAN, MANAGER |
| `tickets:create` (Report fault) | 28 | 32 | EV_OWNER, STATION_OWNER |
| `tickets:assign` (Assign technician) | 29 | 33 | **MANAGER only** |
| `tickets:work` (Start work / Resolve) | 30 | 34 | TECHNICIAN |
| `technicians:view` | 31 | 35 | MANAGER |
| `enquiries:view` | 32 | 36 | EV_OWNER, STATION_OWNER, TECHNICIAN, MANAGER |
| `enquiries:create` (New request) | 33 | 37 | EV_OWNER, STATION_OWNER, TECHNICIAN |
| `enquiries:manage` (Reply) | 34 | 38 | **MANAGER only** |
| `reports:view` | 35 | 39 | MANAGER |

**Example: "Let the admin also assign maintenance."** In `permissions.ts` server line 29 and client line 33, set `[MANAGER, ADMIN]` (also add `ADMIN` to `technicians:view` and `tickets:view`).

Wiring: `@Can('…')` on controllers (e.g. `server/src/stations/stations.controller.ts:56`) is checked at `server/src/common/auth.guard.ts:34`.

### A4. What data each role sees
`server/src/common/scope.ts`: `stations` line 7, `chargers` 9, `bookings` 11, `sessions` 17, `invoices` 23, `tickets` 29, `enquiries` 36, and `ownsStation()` at line 39 (blocks other owners' stations).
Example: "Let the manager see only open tickets" → `tickets` (line 29) add `if (user.role === ROLES.MANAGER) return { status: { not: 'RESOLVED' } };`

### A5. Sign-up roles and approval
| Change | File : line |
|---|---|
| Which roles can sign up | `server/src/common/business-rules.ts:56` (`SELF_SIGNUP_ROLES`) + tabs in `client/src/pages/RegisterPage.tsx:18-22` + `client/src/schemas/forms.ts:52` |
| Which roles need admin approval | `server/src/common/business-rules.ts:58` (`ROLES_NEEDING_APPROVAL`). Remove `TECHNICIAN` and technicians can sign in immediately |
| Business name required for station owners | server `server/src/auth/auth.service.ts:28`, client `client/src/schemas/forms.ts:55` |
| "Request sent" message | `server/src/auth/auth.service.ts:42` |

### A6. Menu and Overview per role
| Change | File : line |
|---|---|
| Menu items, icons, role-specific labels ("My stations", "My work queue") | `client/src/config/navigation.ts:25-37` |
| Role display names | `client/src/config/navigation.ts:42` |
| Overview quick actions | `client/src/pages/DashboardPage.tsx:21` |
| Overview number cards | `client/src/pages/DashboardPage.tsx:45` |

---

## B. Business rules

| Panel asks… | Server | Client |
|---|---|---|
| 3 upcoming bookings | `server/src/common/business-rules.ts:2` | `client/src/pages/DashboardPage.tsx` (`/ 2`), `client/src/pages/public/content.ts:2` |
| No-show after 20 min | `business-rules.ts:3` | `content.ts:3` |
| 45-minute slot | `business-rules.ts:4` | `client/src/schemas/forms.ts:4` |
| Book 14 days ahead | `business-rules.ts:5` | `client/src/components/dialogs/BookSlotDialog.tsx:17` |
| GST 12% | `business-rules.ts:7` | `client/src/utils/prices.ts:6` (`PRICING.GST_PERCENT`) |
| Peak hours 17:00–21:00 | `business-rules.ts:11-12` (`PEAK_START_HOUR`, `PEAK_END_HOUR`) | `client/src/utils/prices.ts:7-8` |
| Idle fee: 15 free min, ₹5/min | `business-rules.ts:16-17` (`IDLE_GRACE_MINUTES`, `IDLE_FEE_PER_MINUTE`) | `client/src/utils/prices.ts:10-11` |
| Default / max "near me" radius | `business-rules.ts:19-20` (`DEFAULT_RADIUS_KM`, `MAX_RADIUS_KM`) | radius list `RADII` in `client/src/components/common/StationFilters.tsx:20` |
| Start 15 min early | `server/src/sessions/sessions.service.ts:16` | `client/src/pages/BookingsPage.tsx:22` |
| Walk-in blocked within 2 h | `sessions.service.ts:151` | none |
| Allow cancel after slot start | `server/src/bookings/bookings.service.ts:113-115` (delete) | none |
| Bill formula / 100% charge | `server/src/sessions/billing.ts:35` (`calculateBill`) / `:73` (`* 0.8` in `simulateEnergy`) | estimate: `client/src/utils/prices.ts:33` (`estimateBill`) |
| Demo charging speed | `server/.env` `SIMULATION_SPEED` | none |
| No-show sweep interval | `server/src/bookings/bookings.processor.ts:18` | none |
| Ticket status order | `server/src/maintenance/maintenance.service.ts:14` | none |

---

## B2. Prices (set by the station owner)
Each charging type at a station has a **normal** and a **peak** price per kWh (table `Price`). Bill = normal kWh × normal price + peak kWh × peak price + idle fee, then 18% GST.

| Panel asks… | Server | Client |
|---|---|---|
| Who may set prices | `server/src/common/permissions.ts:16` (`prices:manage`) | `client/src/config/permissions.ts:20` |
| Max price per kWh (₹100) | `server/src/common/business-rules.ts:8` | none (server only) |
| Bill formula | `server/src/sessions/billing.ts:35` (`calculateBill`) | `estimateBill` in `client/src/utils/prices.ts:33`; invoice lines in `client/src/utils/invoice.ts` |
| Peak price must be ≥ normal | `stations.service.ts` (`setPrices`) and `chargers.service.ts` (`create`) | none (server only) |
| Save prices (`PUT /api/stations/:id/prices`) | `server/src/stations/stations.service.ts:230` (`setPrices`) | `PricesDialog` in `client/src/components/dialogs/StationDialogs.tsx` |
| Price asked when adding the first charger of a type | `server/src/chargers/chargers.service.ts:26` (`create`) | `AddChargerDialog` in `StationDialogs.tsx` |
| Which price a bill uses | `server/src/sessions/sessions.service.ts:55` (`stop`: the station's price for the charger's type) | none |


## B3. Station search (available now, near me)
| Panel asks… | Server | Client |
|---|---|---|
| Filter and distance logic | `server/src/stations/stations.service.ts:28` (`search`) | `client/src/components/common/StationFilters.tsx` |
| Distance formula (haversine) | `server/src/stations/geo.ts` | none |
| Query parameters | `server/src/stations/dto/station.dto.ts` (`StationSearchDto`) | `stationApi.search` in `client/src/api/endpoints.ts` |

## B4. Station verification (admin / manager approves each station)
A new station starts as **PENDING** and drivers can't see or book it. The owner uploads 4 PDF proofs and fills in the technical / electrical details; an admin or manager approves or rejects it (with a reason).

| Panel asks… | Server | Client |
|---|---|---|
| The 4 required documents | `STATION_DOCUMENTS` in `server/src/common/business-rules.ts` | `client/src/config/stationDocuments.ts` |
| What must be in place before approval (docs, IP54+ outdoors, DISCOM sanction, load ≥ charger kW, safety checklist) | `stationReviewProblems()` in `server/src/stations/station-review.ts` | shown on `client/src/pages/StationReviewsPage.tsx` |
| Who approves | `stations:approve` in `permissions.ts` (ADMIN, MANAGER) | same key in `client/src/config/permissions.ts` |
| Max stations waiting for review per owner (2) | `MAX_PENDING_STATIONS` in `business-rules.ts` | none |
| Max PDF size (10 MB) / PDF-only check | `MAX_DOCUMENT_MB` in `business-rules.ts`; `assertPdf()` in `server/src/stations/station-files.ts` | `MAX_DOCUMENT_MB` in `client/src/config/stationDocuments.ts` |
| Where PDFs are stored | `server/uploads/station-documents/<stationId>/` (git-ignored; change with `UPLOAD_DIR`) | opened with `stationApi.openDocument` |
| Approve / reject / resubmit / upload | `approve()`, `reject()`, `resubmit()`, `uploadDocument()` in `stations.service.ts`; routes in `stations.controller.ts` | `StationReviewsPage.tsx`; owner dialog `client/src/components/dialogs/StationVerification.tsx` |
| Drivers only see approved stations | `search()` and `cities()` in `stations.service.ts`; booking check in `bookings.service.ts` (`checkBookingRules`); walk-in check in `sessions.service.ts` | none |
| Editing an approved station sends it back to review | `REVIEWED_FIELDS` in `stations.service.ts` | none |
| Tables | `Station` (approval + technical columns) and `StationDocument` in `server/prisma/schema.prisma` | `Station`, `StationDocument`, `StationReview` in `client/src/api/types.ts` |

---

## C. Charger types
| Panel asks… | Server | Client |
|---|---|---|
| Change kW limit | `server/src/common/business-rules.ts:39-43` | `client/src/config/connectors.ts:4-8` |
| Add a type (e.g. GBT) | `server/prisma/schema.prisma:12` enum → migrate; add to `CONNECTOR_SPECS` (`business-rules.ts`) | `client/src/api/types.ts:3`, `client/src/config/connectors.ts`, `client/src/schemas/forms.ts:3` |

---

## D. Validation
| Panel asks… | Client (live) | Server |
|---|---|---|
| Password rules | `client/src/schemas/forms.ts:9` | `server/src/common/validation.ts:1-2` |
| Mobile rule | `client/src/schemas/forms.ts:25-30` | `server/src/common/validation.ts:4-5` |
| Make mobile mandatory | `forms.ts:28-30` remove `v === '' \|\| ` and `.optional()`; label `client/src/pages/RegisterPage.tsx:106` | `server/src/auth/dto/auth.dto.ts:21` delete `@IsOptional()`, line 23 `phone?:` → `phone:` |
| Name rule | `client/src/schemas/forms.ts:19` | `server/src/common/validation.ts:7-8` |
| Vehicle registration | `client/src/schemas/forms.ts:69` | `server/src/vehicles/dto/vehicle.dto.ts:7` |
| Battery 5–200 kWh | `client/src/schemas/forms.ts:73` | `server/src/vehicles/dto/vehicle.dto.ts:26-27` |
| Errors only after leaving a field | `mode: 'onChange'` → `'onBlur'` in that page's `useForm` | none |

---

## E. Add a new field end-to-end (example: vehicle `color`)
1. `server/prisma/schema.prisma:123`: add `color String?` after `batteryKwh`, then migrate.
2. `server/src/vehicles/dto/vehicle.dto.ts` after line 28: `@IsOptional() @IsString() color?: string;` (import `IsOptional`).
3. `client/src/api/types.ts:100`: add `color?: string;` (after `batteryKwh`)
4. `client/src/schemas/forms.ts:73`: add `color: z.string().optional(),`
5. `client/src/pages/VehiclesPage.tsx:101`: add `color: ''` to `defaultValues`.
6. `client/src/pages/VehiclesPage.tsx:132`: add `<TextField label="Color" {...register('color')} />`
7. `client/src/pages/VehiclesPage.tsx:61`: show `{v.color}`.

---

## F. Look and website text
| Panel asks… | File : line |
|---|---|
| Brand colours | `client/src/theme/palette.ts:2-6` |
| Status colours | `client/src/theme/palette.ts:15-18` |
| Font | `client/src/main.tsx:6` + `client/src/theme/theme.ts:18` |
| Button shape / corner radius | `client/src/theme/theme.ts:33` / `:16` |
| Sidebar width | `client/src/components/layout/AppLayout.tsx:16` |
| Company name, support phone/email | `client/src/config/site.ts:2-5` |
| Navbar sections | `client/src/config/site.ts:9` (`PUBLIC_NAV`); each section's `id` in `client/src/pages/public/HomePage.tsx` (`find` 85, `host` 114, `platform` 155, `resources` 191) |
| Support hours / limitations | `client/src/config/site.ts:16` / `:22` |
| Headline | `client/src/pages/public/HomePage.tsx:47-49` |
| Host section button target | `client/src/pages/public/HomePage.tsx:126` |
| FAQ / role text | `client/src/pages/public/content.ts:10` / `:41` |

---

## G. Accounts, config and database
| Panel asks… | File : line |
|---|---|
| Demo accounts / password | `server/prisma/seed.ts:18` / `:8` |
| Role descriptions in DB | `server/prisma/seed.ts:10` |
| Default role in Admin → Add user | `client/src/pages/UsersPage.tsx:104` |
| Required `.env` settings | `server/src/main.ts:8` |
| API prefix / Swagger path | `server/src/main.ts:19` / `:30` |
| Reset database | `npm --prefix server run db:seed` |
| View database | `npm --prefix server run db:studio` (README section 6) |
| Station / charger form messages | `server/src/stations/dto/station.dto.ts`, `server/src/chargers/dto/charger.dto.ts` (`message:` on each rule) |

## H. Speed settings
| Panel asks… | File : line |
|---|---|
| How many DB connections are kept open, and for how long | `server/src/prisma/db-config.ts:6-9` (`max`, `idleTimeoutMillis: 0` = never close) |
| Connections opened at startup / keep-alive ping | `server/src/prisma/prisma.service.ts:6-7` |
| Load related rows in one SQL query | `server/prisma/schema.prisma:5` (`previewFeatures = ["relationJoins"]`) |
| Audit log written in the background | `server/src/audit/audit.service.ts:11` |
| Role ids cached for sign-up | `server/src/auth/auth.service.ts` (`roleId()`) |
| Instant logout (server call not awaited) | `client/src/components/layout/AppLayout.tsx` (`logout`) |
