STOCKROOM — WAREHOUSE INVENTORY DASHBOARD

GETTING STARTED
1. Extract the ZIP file.
2. Open the extracted warehouse_inventory_dashboard folder in Visual Studio Code.
3. Open index.html and choose "Open with Live Server", or click "Go Live" in the VS Code status bar.
4. Alternatively, open index.html directly in a modern browser.
5. Internet access is required for Google Fonts, Lucide icons, and Chart.js CDN resources.

CURRENT FEATURES
- Responsive dashboard layout and sidebar navigation
- Inventory summary cards that update from material records
- Stock movement line chart and inventory-by-category doughnut chart
- Sample raw-material inventory and recent activity
- Record stock received and stock issued
- Prevent issuing more stock than is available
- Automatic in-stock, low-stock, and out-of-stock status
- Search materials by name, SKU, category, and storage location
- Full material management: add, edit, and delete records
- Material fields: name, SKU, category, unit, current quantity, reorder level, and storage location
- Optional material-to-supplier links; each material can reference multiple suppliers
- Validation for required fields, non-negative whole-number quantities, and duplicate SKUs
- Dashboard statistics and category chart update after material changes
- Supplier directory: list, search, add, edit, and delete suppliers
- Supplier fields: company name, contact person, phone, email, address/location, and notes
- Supplier validation for required fields, phone format, email format, duplicate company names, and duplicate email addresses
- Supplier deletion requires confirmation and removes its links from material records
- Supplier listing shows linked materials; material form allows selecting multiple suppliers
- Export inventory to CSV, including storage location and supplier names
- Save materials, suppliers, supplier relationships, and demo activity in browser LocalStorage
- Existing stockroom_materials records are retained; older records receive a "Not assigned" location and an empty supplier relationship

HOW TO USE MATERIAL MANAGEMENT
1. Select Inventory in the sidebar.
2. Click Add material to create a record.
3. Use the pencil icon to edit a record.
4. Use the trash icon to delete a record (a confirmation is required).
5. In the Suppliers field, select one or more supplier records if applicable. Use Ctrl (Windows) or Command (Mac) for multi-selection.
6. Return to Dashboard to see updated summary cards and category distribution.

HOW TO USE SUPPLIER MANAGEMENT
1. Select Suppliers in the sidebar.
2. Click Add supplier and complete the required company name, contact person, phone, and address/location fields. Email and notes are optional.
3. Use the pencil icon to update a supplier or the trash icon to delete one.
4. Search by company name, contact person, phone, email, address, or notes.
5. Open Inventory, edit a material, and select one or more suppliers to link them.
6. The supplier directory displays the names of materials linked to each supplier. Deleting a supplier asks for confirmation and removes its material links.

IMPORTANT LIMITATIONS
- This is a front-end prototype. It has no authentication, server-side API, or database.
- LocalStorage is specific to the browser profile and device. Data is not shared between users or computers.
- Clearing browser site data can remove saved records. Export CSV backups regularly. The CSV export currently exports inventory records; it is not a complete supplier-directory backup.
- Stock movement chart values and some initial activity entries remain illustrative demo data; the chart is not yet calculated from the transaction ledger.
- Categories, reports, settings, user roles, and server-side audit controls are not implemented.
- The transaction ledger is browser-local and is not a tamper-resistant accounting audit log.
- Do not use this prototype as the sole record system for operational warehouse stock without a backend, access controls, backups, and testing.

TECHNOLOGY
HTML, CSS, vanilla JavaScript, Chart.js, Lucide icons, and browser LocalStorage.


PURCHASE ORDER MODULE
- Open Purchase orders from the sidebar to create and track supplier orders.
- Create an order with a supplier, dates, notes, and one or more material lines.
- Orders begin in Pending status. Approve an order before receiving it.
- Receiving an approved order adds the ordered quantities to inventory once, then marks the order Received.
- Pending or Approved orders can be cancelled. Cancelled orders can be deleted.
- Purchase orders are stored in this browser using LocalStorage under stockroom_purchase_orders.
- This is a front-end prototype: records are local to this browser and are not synchronized between users/devices.

STOCK TRANSACTION HISTORY MODULE
- Open Transaction history in the sidebar to review the stock movement ledger.
- Manual Stock received and Stock issued submissions create a transaction containing the date/time, material, SKU, movement type, quantity, previous balance, new balance, and reference/notes.
- Receiving an approved purchase order creates one receipt transaction per material line and stores the purchase order number as the reference.
- Search transactions by material, SKU, reference, source, or movement type; filter by receipt or issue.
- Export the complete transaction ledger to stock_transaction_history.csv.
- Transactions are stored in LocalStorage under stockroom_transactions and are retained alongside the existing materials, suppliers, and purchase orders.
- Existing stock balances and older activity-feed entries are preserved. Transactions are recorded from the point this module is added; earlier stock movements are not reconstructed because the prior version did not store a complete transaction ledger.
- Editing a material's opening/current quantity directly in the material form is not treated as a stock movement. Use the Stock movements form for receipts and issues so the ledger remains complete.
