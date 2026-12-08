# Testing Guide: Every Feature, Step by Step

Follow the sections **in order**; each one creates the data the next needs. **Action** is what you do; **Expected** is what you should see.
- "🗄 DB" means check the table in Prisma Studio: run `npm --prefix server run db:studio` and open http://localhost:5555.
- Sign in with **email + password** on `/login` (there are no shortcut buttons). Every demo password is `Password@123`.

---

## 0. Start clean
| # | Action | Expected |
|---|---|---|
| 0.1 | `npm --prefix server run db:seed` | Table of 5 accounts: admin, owner, stationowner, tech, manager |
| 0.2 | `npm run api` and `npm run web` (two terminals) | API prints "API ready…" |
| 0.3 | Open http://localhost:5173 | Home page |
| 0.4 | 🗄 DB **User**, **Station**, **Price** | 5 users; Station and Price empty |

## 1. One-page website (signed out)
| # | Action | Expected |
|---|---|---|
| 1.1 | Look at the header | Charge Hub · Find a charger · Host a charger · Platform · Resources … **Sign in** · **Sign up**. No "Talk to an expert", no "Manage a fleet" |
| 1.2 | Click each header link | The page **scrolls** to that section on the same page (the URL shows `/#find`, `/#host`…) |
| 1.3 | Find a charger section (filters: city, connector, **Near me**, **Available now only**) | "No stations match yet"; network numbers all 0 |
| 1.4 | Resources section | Spec table (CCS2/CHAdeMO 50 kW min, Type 2 22 kW min, Bharat DC-001 15 kW, Bharat AC-001 10 kW / 3 guns), worked bill ₹472.00 (15 kWh × ₹18 + 5 kWh × ₹24 peak + ₹10 idle fee + 18% GST), booking policy, FAQ, support hours, limitations |
| 1.5 | Phone width (DevTools) | ☰ menu; no sideways scroll |

## 2. Administrator setup (sign in as admin@evhub.com)
| # | Action | Expected |
|---|---|---|
| 2.1 | Sign in | Menu: Overview, Account requests, **Station reviews**, Stations, Users (no Tariffs/Prices page). Lands on **Overview** |
| 2.2 | Stations | **No "Add station" button**: only station owners add stations and set prices |
| 2.3 | Swagger `PUT /api/stations/1/prices` with the admin token | 403: the admin can't set prices |
| 2.4 | Open http://localhost:4000/api/docs → try `GET /api/enquiries` with the admin token | 403: the admin doesn't handle enquiries |

## 3. Separate sign-up for each role (sign out)
| # | Action | Expected |
|---|---|---|
| 3.1 | Home → **Host a charger** → **Sign up as a station owner** | Sign-up opens on the **Station owner** tab with a **Business name** field |
| 3.2 | Leave Business name empty, fill the rest | "Business name is required for station owners" |
| 3.3 | Sign up `Neha Kapoor`, `Kapoor EV Parks`, `neha@example.com`, `Strong@123` ×2 | "Request sent… You can sign in once it is approved" |
| 3.4 | Sign in as neha@example.com | "Your account is waiting for administrator approval" |
| 3.5 | Sign up → **Technician** tab → `Ravi Teja`, `ravi@example.com`, `Strong@123` | "Request sent" |
| 3.6 | Sign up → **EV driver** tab → `Asha Verma`, `asha@example.com`, `Strong@123` | Signed in immediately → My vehicles |
| 3.7 | Live validation: type a bad email, letters in mobile, weak password | Errors while typing; letters stripped; password checklist; 👁 shows/hides |
| 3.8 | 🗄 DB **User** | Neha and Ravi `approvalStatus` = PENDING; Asha APPROVED |

## 4. Admin reviews requests (sign in as admin)
| # | Action | Expected |
|---|---|---|
| 4.1 | Overview | "Pending account requests 2" |
| 4.2 | Account requests → Pending | Neha (Station Owner, Kapoor EV Parks) and Ravi (Technician) |
| 4.3 | **Approve** Neha | Moves to Approved |
| 4.4 | **Reject** Ravi with reason `Certification not provided` | Moves to Rejected with the reason |
| 4.5 | Sign in as ravi@example.com | "Your registration was rejected: Certification not provided" |
| 4.6 | Users → change Asha's role to Technician, then back to EV Owner | Snackbar each time; your own row is locked |

## 5. Station owner adds stations (sign in as neha@example.com)
| # | Action | Expected |
|---|---|---|
| 5.1 | Sign in | Menu: Overview, **My stations**, Bookings, Charging sessions, Invoices, Maintenance, Help & support |
| 5.2 | My stations → **Add station** → `BLR-001`, Kapoor Mall Chargers, MG Road, Bengaluru, 12.97, 77.6, 00:00–23:59. Leave Outdoor on, pick **IP44**, DISCOM `BESCOM`, sanction no. `BESCOM/2026/001`, sanctioned load `250`, meter `MTR-1001`, tick all 5 safety boxes | Station card: **Pending review** chip and "No chargers yet…" |
| 5.3 | Add station with ID `BLR-001` again | "Station ID BLR-001 already exists" (Rule 1) |
| 5.3a | Add station with every box empty → Save | One red message at the top listing what's missing (checked by the server; no errors while typing) |
| 5.4 | Add charger `BLR-001-C1` **CCS2** 30 kW, price 18, peak price 24 → Save | Message "CCS2 chargers must be between 50 and 350 kW"; change to 60 kW → saves |
| 5.4a | Card | Shows "CCS2 · 60 kW · ₹18.00/kWh · peak ₹24.00". (Price `0` shows "Price per kWh must be between ₹1 and ₹100"; a peak price below the normal price is rejected) |
| 5.5 | Add `BLR-001-C4` **CCS2** 120 kW | No price fields: "CCS2 price at this station: ₹18/kWh" (one price per charging type) |
| 5.5a | Add `BLR-001-C2` Type 2 22 kW (price ₹14) and `BLR-001-C3` Bharat DC-001 15 kW (₹12) | Both save with their own price |
| 5.5b | Card → **Prices** → clear the Type 2 box → Save | Message "A price is needed for TYPE2 (chargers of this type exist)" |
| 5.5c | Prices → CCS2 ₹20, Peak ₹26 → Save | "Prices saved for BLR-001"; card shows ₹20.00/kWh · peak ₹26.00 for CCS2. (Peak left empty = same as normal) |
| 5.5d | 🗄 DB **Price** | 3 rows for BLR-001: CCS2 20/26, TYPE2 14/14, BHARAT_DC001 12/12 (pricePerKwh/peakPricePerKwh) |
| 5.6 | Sign in as stationowner@evhub.com | **My stations** is empty: they don't see Neha's station |
| 5.7 | Sign in as admin → Stations | BLR-001 shows "Owner: Neha Kapoor · Kapoor EV Parks" |
| 5.8 | 🗄 DB **Station** | `ownerId` = Neha's user id, `approvalStatus` = PENDING |

## 5b. Station verification (admin or manager approves each station)
| # | Action | Expected |
|---|---|---|
| 5b.1 | Sign in as owner@evhub.com → Stations | BLR-001 is **not listed** (pending stations are hidden from drivers and guests) |
| 5b.2 | Neha → BLR-001 card → **Verification** | Yellow "Waiting for an admin or manager…" note, 4 document rows with **Upload PDF** |
| 5b.3 | Upload a `.txt` file renamed to `.pdf` | "Only PDF files are accepted. Merge your scans or photos into one PDF." (the server checks the file content) |
| 5b.4 | Upload a real PDF for each of the 4 rows (a PDF over 10 MB is refused) | Each row shows a green tick, file name, size and time; **View** opens the PDF |
| 5b.5 | Sign in as manager → **Station reviews** | BLR-001 with owner details, technical details, safety chips, chargers (with AC/DC), the 4 PDFs and **Not ready to approve: Outdoor chargers need IP54 or higher (given IP44)**. **Approve station** is disabled |
| 5b.6 | **Reject** → reason `Outdoor unit needs IP54+, upload the right data sheet` | Moves to the Rejected tab. Neha's card shows **Rejected** and the reason |
| 5b.7 | Neha → Verification → IP rating **IP55** → Save details → **Send for review again** | Card shows **Pending review** again |
| 5b.8 | Manager (or admin) → Station reviews → green "All documents and details are in place" → **Approve station** | "BLR-001 approved"; station moves to the Approved tab with the reviewer's name |
| 5b.9 | owner@evhub.com → Stations | BLR-001 is listed and bookable |
| 5b.10 | Neha → Verification → change the meter number → Save details | "The station is back in review" (approved stations go back to review when location, electrical or safety details change, or a document is replaced). Approve it again |
| 5b.11 | Neha adds `BLR-002` and `BLR-003`, then `BLR-004` | The 4th is refused: "You already have 2 stations waiting for review…" |
| 5b.12 | Swagger `GET /api/stations/reviews` with an EV owner token | 403 |
| 5b.13 | 🗄 DB **StationDocument** | 4 rows for BLR-001 (one per type); files in `server/uploads/station-documents/<id>/` |

## 6. EV owner books and charges (sign in as owner@evhub.com)
| # | Action | Expected |
|---|---|---|
| 6.1 | Home (signed out) → Find a charger | BLR-001 listed; "Sign in to book" (after sign-in you land on Stations) |
| 6.2 | My vehicles → add `KA01AB1234`, Tata, Nexon EV, CCS2, 40.5 | Saved; duplicate registration is rejected |
| 6.3 | Stations → Book on C2 (Type 2) | "None of your vehicles use Type 2 AC" (Rule 3) |
| 6.4 | Book C1 → next time slot, 30 min | "Slot booked! Reference BK-…"; that time is now greyed out (Rule 2) |
| 6.5 | Book C4 tomorrow 10:00 and tomorrow 14:00 | The 2nd succeeds; the 3rd shows "maximum of 2 upcoming bookings" (Rule 6) |
| 6.6 | Bookings → Reschedule tomorrow's booking → 11:00; then Cancel it | Both work |
| 6.7 | Bookings → ▶ Start on the next-slot booking | Sessions page; kWh climbs live |
| 6.8 | Walk-in with the Nexon on C4 | "This vehicle is already charging in another session" |
| 6.4a | Book dialog → pick a 10:00 slot, then an 18:00 slot | The estimate uses ₹20 for 10:00 and ₹26 (peak) for 18:00, and notes the idle fee (10 free minutes, then ₹2/min) |
| 6.4b | Stations → **Near me** (allow location) → Within 25 km; then **Available now only** | Only stations in range, closest first, each with an "X km" chip; then only stations with a free charger |
| 6.9 | Leave the session running after the battery is full | Sessions card shows "Battery full: unplug within N min", then "Idle fee running" |
| 6.9a | Stop | Invoice lines: normal kWh × ₹20, peak kWh × ₹26 (energy used 18:00–22:00), idle fee (minutes beyond 10 × ₹2), 18% GST = total (Rules 8–10) |
| 6.10 | Invoices → Pay → UPI | Paid |
| 6.11 | Try http://localhost:5173/approvals | Redirected to Overview |

## 7. Station owner operates (sign in as neha@example.com)
| # | Action | Expected |
|---|---|---|
| 7.1 | Bookings | "Bookings at my stations": the owner's booking appears with the customer's name |
| 7.2 | Invoices | Invoice from 6.9 visible (no Pay button) |
| 7.3 | As EV owner, book C1 again for the next slot; as Neha → Bookings → ▶ Start → Sessions → Stop | The station owner can run on-site sessions at their own charger |
| 7.4 | My stations → ⚠ Report fault on C1 (`Screen flickering`) | Charger turns **Faulty**; upcoming bookings on C1 are cancelled (Rule 4) |
| 7.5 | As stationowner@evhub.com, try reporting a fault on BLR-001 (Swagger `POST /api/maintenance`) | 403 "only report faults on chargers at your stations" |

## 8. Manager handles maintenance (sign in as manager@evhub.com)
| # | Action | Expected |
|---|---|---|
| 8.1 | Sign in | Menu: Overview, **Station reviews**, Stations, Bookings, Charging sessions, Invoices, Maintenance, Reports, Enquiries |
| 8.2 | Maintenance → **Assign** → Sanjay Kumar | Assigned. Only the manager has the Assign button |
| 8.3 | The manager has no Start work / Resolve buttons | Correct: technician only |

## 9. Technician fixes (sign in as tech@evhub.com)
| # | Action | Expected |
|---|---|---|
| 9.1 | Menu shows **My work queue** + Help & support | none |
| 9.2 | Start work → Resolve (`Replaced display cable`) | Ticket Resolved; C1 back to **Available** everywhere (live) |
| 9.3 | 🗄 DB **ChargerStatusLog** | Rows for each change with timestamps (Rule 11) |

## 10. Help & support → manager replies
| # | Action | Expected |
|---|---|---|
| 10.1 | As owner@evhub.com → Help & support → New request: Billing, `Question about my invoice`, 20+ character message | Card "Waiting for a reply" |
| 10.2 | As manager → Enquiries → click the row → reply `Your bill is energy × price per kWh + 18% GST.`, status Resolved → Save | Moves to Resolved |
| 10.3 | As owner → Help & support | Shows the manager's reply |
| 10.4 | As admin, the menu has no Enquiries or Maintenance | Correct: the manager only |

## 11. Manager reports (BRD 5.6)
| # | Action | Expected |
|---|---|---|
| 11.1 | Manager → Reports | Booking report (completed/cancelled/no-show…), Utilization by station, Utilization by time of day, Revenue by station, Fault & downtime |
| 11.2 | Change Period to 7 / 90 days | Tables refresh |
| 11.3 | Sign in as owner and open http://localhost:5173/reports | Redirected (manager only) |

## 12. Sign-out bug check
| # | Action | Expected |
|---|---|---|
| 12.1 | As manager open **Enquiries**, then sign out | Sign-in page |
| 12.2 | Sign in as owner@evhub.com | Lands on the **owner's Overview** (not Enquiries); only owner data shows |

## 13. No-show auto-release (Rule 5)
| # | Action | Expected |
|---|---|---|
| 13.1 | Set `NO_SHOW_GRACE_MINUTES: 1` in `server/src/common/business-rules.ts:3` | API restarts |
| 13.2 | As owner, book the next slot and don't start it | CONFIRMED |
| 13.3 | 1–2 minutes after the slot starts | Status **No show** |
| 13.4 | Set it back to `15` | none |

## 14. Automated tests and reset
```powershell
npm test
```
Expected: server **30 passed**, client **5 passed**.

End-to-end browser tests (Playwright, Chromium). The API and web app are reused if running, otherwise started:
```powershell
npx --prefix client playwright install chromium   # once
npm run test:e2e
```
Expected: **19 passed**: role menus for all 5 roles and a wrong password; station verification (manager approves a complete station, approve disabled and gaps listed with a reject reason, the owner's status chips and 4 document rows, drivers get 403 on the review queue); available-only and near-me filters (mocked location); nearby search against the real API; booking estimates at normal, peak and split hours; the station-owner Prices dialog with peak prices; invoice lines with peak energy and idle fee. Report: `npx --prefix client playwright show-report`.
```powershell
npm --prefix server run db:seed
```
