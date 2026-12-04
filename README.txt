STOCKROOM — WAREHOUSE INVENTORY DASHBOARD
POSTGRESQL AUTHENTICATION & USER MANAGEMENT BUILD

WHAT CHANGED IN THIS BUILD
- Replaced the SQLite database driver with PostgreSQL (node-postgres / pg).
- User accounts are stored in PostgreSQL.
- Server-side sessions are stored in PostgreSQL.
- Passwords remain bcrypt-hashed (12 rounds); plaintext passwords are never stored.
- Login rate limiting and security headers are retained.
- Four roles remain: Administrator, Warehouse Manager, Warehouse Staff, and Viewer.
- Centralized permission definitions and server-side permission middleware are retained.
- Administrator-only user management: create accounts, change roles, activate/deactivate accounts.
- Email uniqueness and input validation are retained.
- Existing dashboard frontend, inventory, suppliers, purchase orders, transaction history, and recent-activity timestamps are preserved.

IMPORTANT IMPLEMENTATION BOUNDARY
This build completes the PostgreSQL conversion of authentication, user accounts, and sessions. The PostgreSQL inventory schema and protected REST API foundation are now included for materials, suppliers, purchase orders, stock movements, transaction history, and recent activities. Stock issuing/receiving and purchase-order receiving use database transactions and row locks. IMPORTANT: the current dashboard JavaScript has not yet been switched over to these APIs; the visible inventory modules still read/write browser LocalStorage in this intermediate build. Do not use it as a production multi-user inventory system until the frontend API integration and data migration are completed.

REQUIREMENTS
- Node.js 20 or newer
- PostgreSQL 14 or newer (recommended)
- npm

FIRST-TIME SETUP (WINDOWS / VS CODE)
1. Extract the ZIP and open the project folder in VS Code.
2. Create a PostgreSQL database named stockroom. Example using psql:
      CREATE DATABASE stockroom;
3. Copy .env.example to .env.
4. Edit DATABASE_URL with your PostgreSQL username, password, host, port, and database name.
5. Set SESSION_SECRET to a long random secret (at least 32 characters for production).
6. Install dependencies:
      npm install
7. Create the first administrator account:
      npm run create-admin
   Enter the administrator's name, email, and a password of at least 10 characters.
8. Start the application:
      npm start
9. Open http://localhost:3000 and sign in.

DEVELOPMENT MODE
- Run `npm run dev` to restart the server automatically when server-side files change.

DATABASE CONFIGURATION
- DATABASE_URL: PostgreSQL connection string (required).
- PGSSL=true: enable TLS for hosted PostgreSQL. Set PGSSL_REJECT_UNAUTHORIZED=false only when the hosting provider explicitly requires it and you understand the certificate-validation tradeoff.
- PGPOOL_MAX: maximum number of pooled database connections (default 10).
- PostgreSQL tables for users, sessions, materials, suppliers, material-supplier links, purchase orders, stock transactions, and activities are created automatically on startup.

EXISTING ACCOUNT DATA
The supplied project archive did not include the previous SQLite database file, so existing user accounts cannot be transferred from this ZIP. Create a new administrator account with `npm run create-admin`. This does not affect LocalStorage data in the browser.

USER ROLES
- Administrator: full access, including account and role management.
- Warehouse Manager: inventory, suppliers, purchase orders, stock movement, transaction history, and reports.
- Warehouse Staff: view inventory and record stock movements; view transaction history.
- Viewer: read-only dashboard, inventory, transaction history, and reports.

SECURITY / DEPLOYMENT
- Use HTTPS in production and set NODE_ENV=production.
- Configure SESSION_SECRET with a cryptographically random value of at least 32 characters.
- Keep DATABASE_URL private; never commit .env.
- Restrict PostgreSQL network access and back up the database regularly.
- Review permissions on server endpoints before enabling multi-user inventory operations.

INVENTORY API FOUNDATION
All endpoints are under `/api` and require a valid signed-in session.
- GET/POST `/api/materials`; PATCH/DELETE `/api/materials/:id`
- GET/POST `/api/suppliers`; PATCH/DELETE `/api/suppliers/:id`
- GET/POST `/api/purchase-orders`; POST `/api/purchase-orders/:id/approve`
- POST `/api/purchase-orders/:id/cancel`; DELETE `/api/purchase-orders/:id`
- POST `/api/purchase-orders/:id/receive`
- POST `/api/stock-movements`
- GET `/api/transactions`; GET `/api/activities`

The APIs enforce role permissions on the server. Stock movement endpoints lock the material row, validate available stock, update the balance, and insert the transaction/activity in one database transaction. Purchase-order receiving locks the order and each material row and commits all line updates together, preventing partial receipts.

NEXT DEVELOPMENT STEP
Connect the existing dashboard frontend to these APIs, then add a one-time import of existing LocalStorage records into PostgreSQL with duplicate checks. Keep a backup of the browser data before import. After integration, test all roles and concurrent stock operations.

PROJECT STRUCTURE
- public/: existing dashboard frontend
- server.js: Express application and authentication/user APIs
- server/db.js: PostgreSQL pool and schema initialization
- server/permissions.js: role/permission definitions and authorization middleware
- server/session-store.js: PostgreSQL-backed session store
- scripts/create-admin.js: secure first-administrator setup

TROUBLESHOOTING
- If npm is not recognized, install Node.js LTS and reopen the terminal.
- If PostgreSQL connection fails, check that the service is running, the database exists, and DATABASE_URL is correct.
- If port 3000 is occupied, change PORT in .env.
- If you lose the administrator password, use a controlled database-administration process; do not manually edit password hashes.

PHASE 2B FRONTEND / POSTGRESQL INTEGRATION NOTES
------------------------------------------------
The authenticated frontend now loads materials, suppliers, purchase orders,
stock transactions, and recent activities from the PostgreSQL-backed API.
Material and supplier create/update/delete actions, manual stock movements,
purchase-order creation/approval/cancellation/deletion, and purchase-order
receiving now call the API rather than persisting those changes in browser
LocalStorage. Stock receipt through a purchase order and manual stock movement
are committed by the server in database transactions.

The account identity and Sign out control have been moved directly below the
Stockroom brand at the top of the sidebar so the control remains accessible
regardless of sidebar content height.

IMPORTANT DATA MIGRATION NOTE
-----------------------------
This build uses PostgreSQL as the active source of truth and does not seed demo
records or automatically import old browser LocalStorage records. If the
previous browser build contains records that must be retained, export/back up
those records before replacing the old frontend. A dedicated, reviewed
one-time legacy-data import is a separate migration task; do not delete the
old browser data until that import has been completed and verified.

VALIDATION
----------
JavaScript syntax checks were run on public/js/script.js, public/js/auth.js,
and server/inventory.js. Full end-to-end validation requires running the
application against the user's PostgreSQL database and testing each role.


ONE-TIME LOCALSTORAGE DATA IMPORT (THIS BUILD)
The migration backup is included at migration/stockroom_backup.json. It contains the records exported from the previous browser dashboard.

1. Keep your PostgreSQL database and .env file as they are. Do not recreate or reset the database.
2. Make sure the application is stopped.
3. From the project root, run:
      npm run import-backup
4. The importer checks that the PostgreSQL inventory tables are empty before writing anything. If it finds existing inventory records, it stops without importing, to avoid overwriting or duplicating live data.
5. The import is performed in one database transaction. If any record fails validation or conflicts with the schema, the entire import is rolled back.
6. After a successful import, run:
      npm start
   Sign in with the administrator account you already created and verify the materials, suppliers, purchase orders, transaction history, and recent activity.

MIGRATION BEHAVIOR
- Preserves the original material, supplier, purchase-order, and transaction IDs.
- Restores material-to-supplier relationships.
- Restores purchase-order line items, totals, statuses, order dates, and received timestamps.
- Imports current material quantities as the current stock balances. It does NOT replay historical transactions or add their quantities again.
- Imports all historical stock transactions with their original before/after balances and timestamps.
- The older four activity entries that only had relative display labels (Today/Yesterday) are assigned dates relative to the latest timestamp in the backup; their original display label is retained in the activity detail as "Legacy display time".
- The import does not create or change user accounts or passwords.

If you need to use a different backup file, run:
      node scripts/import-stockroom-backup.js "C:\path\to\stockroom_backup.json"
Do not run the import more than once. The importer intentionally refuses to run when inventory tables already contain records.


PHASE 3 — ACCOUNT ACCESSIBILITY AND SUPPORT CONTACTS
---------------------------------------------------
- The signed-in user's initials avatar is now the profile shortcut. Selecting it opens the Personal Information page; the separate My Profile sidebar link has been removed.
- The profile page allows each user to update their own display name and password. Password changes require the current password and a new password of at least 10 characters.
- The main dashboard workspace remains independently scrollable, but its scrollbar is visually hidden. The content area now uses more of the available browser width. The sidebar and workspace scroll behavior are retained.
- Administrator accounts do not display Contact Support.
- Warehouse managers use Contact Support to email the active administrator.
- Warehouse staff and viewers can open a support directory containing every active warehouse manager and the administrator (shown as “Admin”), each with a mailto link.
- Support contacts are retrieved from active PostgreSQL user accounts; no email addresses are hardcoded in the frontend.

VALIDATION FOR PHASE 3
----------------------
Node.js syntax checks passed for server.js, public/js/auth.js, public/js/script.js, and server/inventory.js. A live PostgreSQL test and browser-based role walkthrough still need to be completed against the local database.
