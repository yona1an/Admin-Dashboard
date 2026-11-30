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
- Stock movement chart values and some activity entries are illustrative demo data; the chart is not yet calculated from a complete transaction ledger.
- Categories, reports, settings, user roles, audit controls, and supplier-specific purchase/order workflows are not implemented.
- Supplier records are linked to materials for reference only; the prototype does not create purchase orders, track supplier performance, or record delivery history.
- Do not use this prototype as the sole record system for operational warehouse stock without a backend, access controls, backups, and testing.

TECHNOLOGY
HTML, CSS, vanilla JavaScript, Chart.js, Lucide icons, and browser LocalStorage.
