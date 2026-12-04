let materials = [];
let activities = [];
let suppliers = [];
let purchaseOrders = [];
let transactions = [];
let nextTransactionId = () => transactions.reduce((max, tx) => Math.max(max, Number(tx.id) || 0), 0) + 1;
let nextPurchaseOrderId = () => purchaseOrders.reduce((max, order) => Math.max(max, Number(order.id) || 0), 0) + 1;
const $ = selector => document.querySelector(selector);
const moneyless = n => new Intl.NumberFormat().format(n);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
async function apiRequest(url, options={}) {
  const response = await fetch(url, {credentials:"same-origin", ...options, headers:{"Content-Type":"application/json", ...(options.headers||{})}});
  const data = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}
async function loadDatabaseData(){
  try {
    const permissions=window.stockroomPermissions||[];
    const requests=[apiRequest('/api/materials')];
    if(permissions.includes('suppliers:manage')) requests.push(apiRequest('/api/suppliers'));
    else requests.push(Promise.resolve({suppliers:[]}));
    if(permissions.includes('orders:manage')) requests.push(apiRequest('/api/purchase-orders'));
    else requests.push(Promise.resolve({purchaseOrders:[]}));
    if(permissions.includes('transactions:view')) requests.push(apiRequest('/api/transactions'));
    else requests.push(Promise.resolve({transactions:[]}));
    if(permissions.includes('dashboard:view')) requests.push(apiRequest('/api/activities'));
    else requests.push(Promise.resolve({activities:[]}));
    const [m,s,p,t,a]=await Promise.all(requests);
    materials=m.materials||[]; suppliers=s.suppliers||[]; purchaseOrders=p.purchaseOrders||[];
    transactions=t.transactions||[]; activities=a.activities||[];
    refresh();
  } catch(error) { showToast(`Could not load database records: ${error.message}`); }
}
document.addEventListener('stockroom:authenticated', loadDatabaseData);
function saveData(){ /* PostgreSQL is the source of truth; browser storage is not used. */ }
const currencyFormat = value => new Intl.NumberFormat("en-US", {minimumFractionDigits:2, maximumFractionDigits:2}).format(Number(value) || 0);

function statusOf(item){if(item.quantity===0)return ["Out of stock","out-stock"];if(item.quantity<=item.min)return ["Low stock","low-stock"];return ["In stock","in-stock"];}
function renderStats(){
  const total=materials.reduce((sum,item)=>sum+Number(item.quantity||0),0);
  $("#totalMaterials").textContent=materials.length;
  $("#totalUnits").textContent=moneyless(total);
  $("#lowStockCount").textContent=materials.filter(item=>item.quantity>0&&item.quantity<=item.min).length;
  $("#outStockCount").textContent=materials.filter(item=>item.quantity===0).length;
  $("#navProductCount").textContent=materials.length;
  $("#categoryTotal").textContent=total>=1000?(total/1000).toFixed(1)+"k":moneyless(total);
}
function renderInventory(filter=""){
  const rows=materials.filter(item=>(item.name+" "+item.sku+" "+item.category+" "+(item.location||"")).toLowerCase().includes(filter.toLowerCase())).slice(0,6);
  $("#inventoryPreview").innerHTML=rows.map(item=>{const [label,cls]=statusOf(item);return `<tr><td><div class="material-cell"><span class="material-thumb"><i data-lucide="${escapeHTML(item.icon||"package")}"></i></span>${escapeHTML(item.name)}</div></td><td class="sku">${escapeHTML(item.sku)}</td><td>${escapeHTML(item.category)}</td><td>${moneyless(item.quantity)} ${escapeHTML(item.unit)}</td><td><span class="status ${cls}">${label}</span></td></tr>`}).join("") || `<tr><td colspan="5">No matching materials found.</td></tr>`;
  if(window.lucide)lucide.createIcons();
}
function renderManagementTable(filter=""){
  const rows=materials.filter(item=>(item.name+" "+item.sku+" "+item.category+" "+(item.location||"")).toLowerCase().includes(filter.toLowerCase()));
  $("#materialResultsCount").textContent=`${rows.length} material${rows.length===1?"":"s"}`;
  const canManage=(window.stockroomPermissions||[]).includes("inventory:manage");
  $("#materialsTableBody").innerHTML=rows.map(item=>{const [label,cls]=statusOf(item);return `<tr>
    <td><div class="material-cell"><span class="material-thumb"><i data-lucide="${escapeHTML(item.icon||"package")}"></i></span>${escapeHTML(item.name)}</div></td>
    <td class="sku">${escapeHTML(item.sku)}</td><td>${escapeHTML(item.category)}</td>
    <td>${moneyless(item.quantity)} ${escapeHTML(item.unit)}</td><td>${moneyless(item.min)} ${escapeHTML(item.unit)}</td>
    <td>${escapeHTML(item.location||"—")}</td><td><span class="status ${cls}">${label}</span></td>
    <td>${canManage?`<div class="row-actions"><button class="icon-button action-edit" data-action="edit" data-id="${item.id}" aria-label="Edit ${escapeHTML(item.name)}" title="Edit"><i data-lucide="pencil"></i></button><button class="icon-button action-delete" data-action="delete" data-id="${item.id}" aria-label="Delete ${escapeHTML(item.name)}" title="Delete"><i data-lucide="trash-2"></i></button></div>`:'<span class="read-only-label">View only</span>'}</td>
  </tr>`}).join("") || `<tr><td colspan="8" class="empty-row">No materials found.</td></tr>`;
  if(window.lucide)lucide.createIcons();
}
function recordTransaction({item,type,quantity,before,after,reference="",source="Manual"}){
  transactions.unshift({id:nextTransactionId(),date:new Date().toISOString(),materialId:item.id,materialName:item.name,sku:item.sku,unit:item.unit,type,quantity:Number(quantity),before:Number(before),after:Number(after),reference:String(reference||source),source});
}
function renderTransactions(filter=""){
  const typeFilter=$("#transactionTypeFilter")?.value||"";
  const query=filter.trim().toLowerCase();
  const rows=transactions.filter(tx=>(!typeFilter||tx.type===typeFilter)&&[tx.materialName,tx.sku,tx.reference,tx.source,tx.type].join(" ").toLowerCase().includes(query));
  $("#transactionTotalCount").textContent=transactions.length;
  $("#transactionReceivedCount").textContent=transactions.filter(tx=>tx.type==="received").length;
  $("#transactionIssuedCount").textContent=transactions.filter(tx=>tx.type==="issued").length;
  $("#transactionResultsCount").textContent=`${rows.length} transaction${rows.length===1?"":"s"}`;
  $("#transactionsTableBody").innerHTML=rows.map(tx=>`<tr>
    <td>${escapeHTML(new Date(tx.date).toLocaleString())}</td>
    <td><div class="material-cell">${escapeHTML(tx.materialName)}</div></td><td class="sku">${escapeHTML(tx.sku||"—")}</td>
    <td><span class="status ${tx.type==="received"?"in-stock":"low-stock"}">${tx.type==="received"?"Received":"Issued"}</span></td>
    <td class="transaction-quantity ${tx.type}">${tx.type==="received"?"+":"−"}${moneyless(tx.quantity)} ${escapeHTML(tx.unit||"")}</td>
    <td>${moneyless(tx.before)} ${escapeHTML(tx.unit||"")}</td><td>${moneyless(tx.after)} ${escapeHTML(tx.unit||"")}</td><td>${escapeHTML(tx.reference||tx.source||"—")}</td>
  </tr>`).join("")||`<tr><td colspan="8" class="empty-row">${transactions.length?"No transactions match your search.":"No stock transactions have been recorded yet. New receipts and issues will appear here."}</td></tr>`;
}
function exportTransactions(){
  const headers=["Date","Material","SKU","Type","Quantity","Unit","Previous stock","New stock","Reference","Source"];
  const rows=transactions.map(tx=>[tx.date,tx.materialName,tx.sku,tx.type,tx.quantity,tx.unit,tx.before,tx.after,tx.reference,tx.source]);
  const csv=[headers,...rows].map(row=>row.map(value=>`"${String(value??"").replace(/"/g,'""')}"`).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8;"}));const link=document.createElement("a");link.href=url;link.download="stock_transaction_history.csv";link.click();URL.revokeObjectURL(url);
}
function recordActivity({type,title,detail}){
  activities.unshift({type,title,detail,createdAt:new Date().toISOString()});
  activities=activities.slice(0,100);
}
function formatActivityTime(activity){
  const raw=activity.createdAt||activity.timestamp;
  if(!raw){
    // Legacy records sometimes contain only a label, not a real timestamp.
    return activity.time && activity.time!=="Just now" ? activity.time : "Time unavailable";
  }
  const date=new Date(raw);
  if(Number.isNaN(date.getTime()))return "Time unavailable";
  const now=new Date();
  const time=date.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
  const sameDay=date.toDateString()===now.toDateString();
  const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
  if(sameDay){
    const minutes=Math.max(0,Math.floor((now-date)/60000));
    if(minutes<1)return "Just now";
    if(minutes<60)return `${minutes} min ago`;
    return `Today, ${time}`;
  }
  if(date.toDateString()===yesterday.toDateString())return `Yesterday, ${time}`;
  return `${date.toLocaleDateString([], {month:"short",day:"numeric",year:date.getFullYear()===now.getFullYear()?undefined:"numeric"})}, ${time}`;
}
function renderActivities(){
  $("#activityList").innerHTML=activities.slice(0,5).map(a=>{
    const label=formatActivityTime(a),stamp=a.createdAt||a.timestamp;
    const exact=stamp&&!Number.isNaN(new Date(stamp).getTime())?new Date(stamp).toLocaleString():label;
    return `<div class="activity-item"><span class="activity-icon ${a.type==="received"?"in":"out"}"><i data-lucide="${a.type==="received"?"arrow-down-left":"arrow-up-right"}"></i></span><div class="activity-copy"><strong>${escapeHTML(a.title)}</strong><p>${escapeHTML(a.detail)}</p></div><time class="activity-time" datetime="${stamp?escapeHTML(stamp):""}" title="${escapeHTML(exact)}">${escapeHTML(label)}</time></div>`;
  }).join("");
  if(window.lucide)lucide.createIcons();
}
let movementChart,categoryChart;
function renderCharts(){
  if(!window.Chart)return;
  const common={responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{backgroundColor:"#1c2b43",padding:10,titleFont:{family:"DM Sans"},bodyFont:{family:"DM Sans"}}}};
  const ctx=$("#movementChart").getContext("2d");
  if(movementChart)movementChart.destroy();
  const monthly=$("#chartPeriod").value==="month";
  movementChart=new Chart(ctx,{type:"line",data:{labels:monthly?["Week 1","Week 2","Week 3","Week 4"]:["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],datasets:[{label:"Received",data:monthly?[620,840,710,980]:[280,420,350,510,390,560,430],borderColor:"#5475e6",backgroundColor:"#5475e615",fill:true,tension:.38,borderWidth:2,pointRadius:3,pointBackgroundColor:"#5475e6"},{label:"Issued",data:monthly?[430,590,520,670]:[180,260,220,310,270,350,290],borderColor:"#91bfb2",backgroundColor:"transparent",tension:.38,borderWidth:2,pointRadius:3,pointBackgroundColor:"#91bfb2"}]},options:{...common,scales:{x:{grid:{display:false},ticks:{color:"#9aa4b2",font:{size:10}},border:{display:false}},y:{beginAtZero:true,grid:{color:"#f0f2f6"},ticks:{color:"#9aa4b2",font:{size:10}},border:{display:false}}}}});
  const categories={};materials.forEach(m=>categories[m.category]=(categories[m.category]||0)+Number(m.quantity||0));
  const labels=Object.keys(categories),values=Object.values(categories),colors=["#5576e8","#9b83df","#75b9a6","#e9b45f","#7f9bb9","#e58c8c","#62a8cf","#c28b68"];
  if(categoryChart)categoryChart.destroy();
  categoryChart=new Chart($("#categoryChart"),{type:"doughnut",data:{labels:labels.length?labels:["No materials"],datasets:[{data:labels.length?values:[1],backgroundColor:labels.length?labels.map((_,i)=>colors[i%colors.length]):["#e9edf3"],borderWidth:0,hoverOffset:4}]},options:{...common,cutout:"76%",plugins:{...common.plugins,tooltip:{...common.plugins.tooltip,callbacks:{label:c=>` ${c.label}: ${moneyless(c.raw)} units`}}}}});
  $("#categoryLegend").innerHTML=labels.map((label,i)=>`<div><i style="background:${colors[i%colors.length]}"></i><span>${escapeHTML(label)}</span><b>${values[i]>=1000?(values[i]/1000).toFixed(1)+"k":moneyless(values[i])}</b></div>`).join("")||"<div>No category data yet.</div>";
}
function openModal(){populateMaterialSelect();$("#stockModal").classList.add("open");$("#stockModal").setAttribute("aria-hidden","false");$("#movementQuantity").focus();}
function closeModal(){$("#stockModal").classList.remove("open");$("#stockModal").setAttribute("aria-hidden","true");$("#stockForm").reset();$("#formMessage").textContent="";}
function populateMaterialSelect(){
  $("#materialSelect").innerHTML=materials.map(m=>`<option value="${m.id}">${escapeHTML(m.name)} (${moneyless(m.quantity)} ${escapeHTML(m.unit)})</option>`).join("");
  $("#addStockBtn").disabled=materials.length===0;
}
function showToast(message){const toast=$("#toast");toast.textContent=message;toast.classList.add("show");setTimeout(()=>toast.classList.remove("show"),2600);}
function refresh(){
  saveData();renderStats();renderInventory($("#globalSearch").value);renderManagementTable($("#materialSearch").value);renderSuppliers($("#supplierSearch")?.value||"");renderPurchaseOrders($("#purchaseOrderSearch")?.value||"");renderTransactions($("#transactionSearch")?.value||"");renderActivities();renderCharts();populateMaterialSelect();
}
function exportCSV(){
  const headers=["Material","SKU","Category","Quantity","Unit","Reorder Level","Storage Location","Suppliers","Status"];
  const rows=materials.map(m=>[m.name,m.sku,m.category,m.quantity,m.unit,m.min,m.location||"",supplierNamesForMaterial(m).join("; "),statusOf(m)[0]]);
  const csv=[headers,...rows].map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="warehouse-inventory.csv";a.click();URL.revokeObjectURL(url);showToast("Inventory exported as CSV.");
}
function supplierNamesForMaterial(item){
  return (item.supplierIds||[]).map(id=>suppliers.find(s=>String(s.id)===String(id))).filter(Boolean).map(s=>s.name);
}
function renderSuppliers(filter=""){
  const query=filter.trim().toLowerCase();
  const rows=suppliers.filter(s=>[s.name,s.contact,s.phone,s.email,s.address,s.notes].join(" ").toLowerCase().includes(query));
  $("#supplierResultsCount").textContent=`${rows.length} supplier${rows.length===1?"":"s"}`;
  $("#suppliersTableBody").innerHTML=rows.map(s=>{
    const supplied=materials.filter(m=>(m.supplierIds||[]).some(id=>String(id)===String(s.id))).map(m=>m.name);
    return `<tr>
      <td><div class="supplier-name-cell"><span class="supplier-avatar"><i data-lucide="truck"></i></span><strong>${escapeHTML(s.name)}</strong></div></td>
      <td>${escapeHTML(s.contact)}</td><td>${escapeHTML(s.phone)}</td>
      <td>${s.email?`<a class="supplier-email" href="mailto:${escapeHTML(s.email)}">${escapeHTML(s.email)}</a>`:"—"}</td>
      <td>${escapeHTML(s.address)}</td><td><span class="supplier-materials" title="${escapeHTML(supplied.join(", "))}">${supplied.length?escapeHTML(supplied.join(", ")):"Not linked"}</span></td>
      <td><div class="row-actions"><button class="icon-button action-edit" data-supplier-action="edit" data-id="${s.id}" aria-label="Edit ${escapeHTML(s.name)}" title="Edit"><i data-lucide="pencil"></i></button><button class="icon-button action-delete" data-supplier-action="delete" data-id="${s.id}" aria-label="Delete ${escapeHTML(s.name)}" title="Delete"><i data-lucide="trash-2"></i></button></div></td>
    </tr>`;
  }).join("") || `<tr><td colspan="7" class="empty-row">${query?"No suppliers match your search.":"No suppliers have been added yet. Add a supplier to get started."}</td></tr>`;
  if(window.lucide)lucide.createIcons();
}
function populateSupplierSelect(selectedIds=[]){
  const select=$("#materialSuppliers");
  select.innerHTML=suppliers.map(s=>`<option value="${s.id}">${escapeHTML(s.name)}</option>`).join("");
  [...select.options].forEach(option=>option.selected=selectedIds.some(id=>String(id)===option.value));
  select.disabled=suppliers.length===0;
}
function openSupplierModal(id=null){
  $("#supplierForm").reset();$("#supplierFormMessage").textContent="";
  $("#editingSupplierId").value=id??"";
  const supplier=suppliers.find(s=>String(s.id)===String(id));
  $("#supplierModalTitle").textContent=supplier?"Edit supplier":"Add supplier";
  $("#saveSupplierBtn").textContent=supplier?"Update supplier":"Save supplier";
  if(supplier){
    $("#supplierName").value=supplier.name;$("#supplierContact").value=supplier.contact;
    $("#supplierPhone").value=supplier.phone;$("#supplierEmail").value=supplier.email||"";
    $("#supplierAddress").value=supplier.address;$("#supplierNotes").value=supplier.notes||"";
  }
  $("#supplierModal").classList.add("open");$("#supplierModal").setAttribute("aria-hidden","false");$("#supplierName").focus();
}
function closeSupplierModal(){$("#supplierModal").classList.remove("open");$("#supplierModal").setAttribute("aria-hidden","true");$("#supplierForm").reset();$("#supplierFormMessage").textContent="";}
async function saveSupplier(event){
  event.preventDefault();
  const id=$("#editingSupplierId").value;
  const name=$("#supplierName").value.trim(),contact=$("#supplierContact").value.trim();
  const phone=$("#supplierPhone").value.trim(),email=$("#supplierEmail").value.trim().toLowerCase();
  const address=$("#supplierAddress").value.trim(),notes=$("#supplierNotes").value.trim();
  const message=$("#supplierFormMessage");
  if(!name||!contact||!phone||!address){message.textContent="Complete the required supplier fields.";return;}
  if(!/^[+()\d.\-\s]{7,30}$/.test(phone)){message.textContent="Enter a valid phone number (7–30 characters; digits and common phone symbols only).";return;}
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){message.textContent="Enter a valid email address or leave the field blank.";return;}
  if(suppliers.some(s=>s.name.toLowerCase()===name.toLowerCase()&&String(s.id)!==String(id))){message.textContent="A supplier with this company name already exists.";return;}
  if(email&&suppliers.some(s=>s.email&&s.email.toLowerCase()===email&&String(s.id)!==String(id))){message.textContent="This email address is already assigned to another supplier.";return;}
  const existing=suppliers.find(s=>String(s.id)===String(id));
  const payload={name,contact,phone,email,address,notes};
  try {
    const result=await apiRequest(id?`/api/suppliers/${id}`:'/api/suppliers',{method:id?'PATCH':'POST',body:JSON.stringify(payload)});
    if(existing)Object.assign(existing,result.supplier);else suppliers.unshift(result.supplier);
    refresh();renderSuppliers($("#supplierSearch").value);closeSupplierModal();showToast(existing?"Supplier updated successfully.":"Supplier added successfully.");
  } catch(error){message.textContent=error.message;}

}
async function deleteSupplier(id){
  const supplier=suppliers.find(s=>String(s.id)===String(id));if(!supplier)return;
  const linked=materials.filter(m=>(m.supplierIds||[]).some(sid=>String(sid)===String(id))).length;
  const prompt=linked?`Delete "${supplier.name}"? It is linked to ${linked} material record(s); those links will be removed. This cannot be undone.`:`Delete "${supplier.name}"? This cannot be undone.`;
  if(!window.confirm(prompt))return;
  try { await apiRequest(`/api/suppliers/${id}`,{method:'DELETE'}); await loadDatabaseData(); renderSuppliers($("#supplierSearch").value); showToast("Supplier deleted and material links updated."); }
  catch(error){showToast(error.message);}
}
async function openSupportContacts(){
  const role=window.stockroomCurrentUser?.role;
  if(role==='administrator') return;
  const backdrop=$('#supportContactsModal'), list=$('#supportContactList'), title=$('#supportContactsTitle'), intro=$('#supportContactsIntro');
  list.innerHTML='<p class="empty-row">Loading contacts…</p>';
  if(role==='warehouse_manager'){
    title.textContent='Contact the administrator';
    intro.textContent='Your support contact is the system administrator.';
  }else{
    title.textContent='Contact a warehouse manager';
    intro.textContent='Select a warehouse manager or the administrator to send an email.';
  }
  backdrop.classList.add('open');backdrop.setAttribute('aria-hidden','false');
  try{
    const result=await apiRequest('/api/support-contacts');
    const contacts=result.contacts||[];
    list.innerHTML=contacts.length?contacts.map(contact=>`<a class="support-contact-item" href="mailto:${encodeURIComponent(contact.email)}"><span class="support-contact-icon"><i data-lucide="${contact.role==='administrator'?'shield-check':'user-round'}"></i></span><span><strong>${escapeHTML(contact.label)}</strong><small>${escapeHTML(contact.email)}</small></span><i class="support-contact-arrow" data-lucide="arrow-up-right"></i></a>`).join(''):'<p class="empty-row">No active support contacts are currently available. Please contact your system administrator through your usual workplace channel.</p>';
    if(window.lucide)window.lucide.createIcons();
  }catch(error){list.innerHTML=`<p class="empty-row">${escapeHTML(error.message)}</p>`;}
}
function closeSupportContacts(){const modal=$('#supportContactsModal');modal.classList.remove('open');modal.setAttribute('aria-hidden','true');}

function showPage(page){
  const permissions=window.stockroomPermissions||[];
  const required={"dashboard":"dashboard:view","inventory":"inventory:view","movements":"transactions:view","suppliers":"suppliers:manage","purchase-orders":"orders:manage","users":"users:manage"};
  if(required[page]&&!permissions.includes(required[page])) page="dashboard";
  const dashboard=page==="dashboard",inventory=page==="inventory",supplierPage=page==="suppliers",purchaseOrderPage=page==="purchase-orders",transactionPage=page==="movements",usersPage=page==="users",profilePage=page==="profile";
  document.querySelectorAll(".stats-grid,.analytics-grid,.lower-grid").forEach(el=>el.hidden=!dashboard);
  $("#inventoryManagement").hidden=!inventory;
  $("#supplierManagement").hidden=!supplierPage;
  $("#purchaseOrderManagement").hidden=!purchaseOrderPage;
  $("#transactionManagement").hidden=!transactionPage;
  $("#userManagement").hidden=!usersPage;
  $("#profileSettings").hidden=!profilePage;
  $("#pageTitle").textContent=dashboard?"Dashboard":inventory?"Inventory":supplierPage?"Suppliers":purchaseOrderPage?"Purchase orders":transactionPage?"Transaction history":usersPage?"User management":profilePage?"My profile":page.charAt(0).toUpperCase()+page.slice(1);
  $("#breadcrumbCurrent").textContent=$("#pageTitle").textContent;
  $("#pageSubtitle").textContent=dashboard?"Here’s what’s happening with your warehouse today.":inventory?(permissions.includes("inventory:manage")?"View, add, update, and remove warehouse materials.":"Browse warehouse materials (read-only access)."):supplierPage?"Maintain supplier contacts and connect suppliers to materials.":purchaseOrderPage?"Prepare supplier orders and receive approved deliveries into stock.":transactionPage?"Review and export the complete record of inventory movements.":usersPage?"Manage staff accounts and their system access.":profilePage?"Update your name and password.":`${$("#pageTitle").textContent} workspace is not available in this prototype yet.`;
  $("#exportBtn").hidden=!dashboard&&!inventory;
  $("#addStockBtn").hidden=!dashboard||!(window.stockroomPermissions||[]).includes("stock:record");
  if(!dashboard&&!inventory&&!supplierPage&&!purchaseOrderPage&&!transactionPage&&!usersPage&&!profilePage)showToast(`${$("#pageTitle").textContent} is planned for a future development phase.`);
  document.querySelectorAll(".nav-link[data-page]").forEach(n=>n.classList.toggle("active",n.dataset.page===page));
  if(inventory)renderManagementTable($("#materialSearch").value);
  if(supplierPage)renderSuppliers($("#supplierSearch").value);
  if(purchaseOrderPage)renderPurchaseOrders($("#purchaseOrderSearch").value);
  if(transactionPage)renderTransactions($("#transactionSearch").value);
  if(profilePage && window.stockroomCurrentUser) $("#profileNameInput").value=window.stockroomCurrentUser.name||"";
  if(window.history && window.history.replaceState) window.history.replaceState(null,"",`#${page}`);
}
function openMaterialModal(id=null){
  if(!(window.stockroomPermissions||[]).includes("inventory:manage")){showToast("Your account has view-only inventory access.");return;}
  $("#materialForm").reset();$("#materialFormMessage").textContent="";
  $("#editingMaterialId").value=id??"";
  const item=materials.find(m=>m.id===id);
  $("#materialModalTitle").textContent=item?"Edit material":"Add material";
  $("#saveMaterialBtn").textContent=item?"Update material":"Save material";
  if(item){
    $("#materialName").value=item.name;$("#materialSku").value=item.sku;$("#materialCategory").value=item.category;
    $("#materialUnit").value=item.unit;$("#materialQuantity").value=item.quantity;$("#materialReorder").value=item.min;
    $("#materialLocation").value=item.location||"";
  }
  populateSupplierSelect(item?.supplierIds||[]);
  $("#materialModal").classList.add("open");$("#materialModal").setAttribute("aria-hidden","false");$("#materialName").focus();
}
function closeMaterialModal(){$("#materialModal").classList.remove("open");$("#materialModal").setAttribute("aria-hidden","true");$("#materialForm").reset();$("#materialFormMessage").textContent="";}
async function saveMaterial(event){
  event.preventDefault();
  if(!(window.stockroomPermissions||[]).includes("inventory:manage")){showToast("Your account has view-only inventory access.");return;}
  const id=$("#editingMaterialId").value?Number($("#editingMaterialId").value):null;
  const name=$("#materialName").value.trim(),sku=$("#materialSku").value.trim().toUpperCase(),category=$("#materialCategory").value.trim();
  const unit=$("#materialUnit").value.trim(),quantity=Number($("#materialQuantity").value),min=Number($("#materialReorder").value),location=$("#materialLocation").value.trim();
  const supplierIds=[...$("#materialSuppliers").selectedOptions].map(option=>Number(option.value));
  const message=$("#materialFormMessage");
  if(!name||!sku||!category||!unit){message.textContent="Complete all required fields.";return;}
  if(!Number.isSafeInteger(quantity)||quantity<0||!Number.isSafeInteger(min)||min<0){message.textContent="Quantity and reorder level must be whole numbers of zero or greater.";return;}
  if(materials.some(m=>m.sku.toLowerCase()===sku.toLowerCase()&&m.id!==id)){message.textContent="That SKU is already assigned to another material.";return;}
  const payload={name,sku,category,unit,quantity,reorderLevel:min,location,supplierIds};
  try {
    const result=await apiRequest(id!==null?`/api/materials/${id}`:'/api/materials',{method:id!==null?'PATCH':'POST',body:JSON.stringify(payload)});
    if(id!==null){const index=materials.findIndex(m=>m.id===id);if(index<0){message.textContent="This material could not be found. Refresh and try again.";return;}materials[index]=result.material;}
    else materials.unshift(result.material);
    refresh();closeMaterialModal();showToast(id!==null?"Material updated successfully.":"Material added successfully.");
  } catch(error){message.textContent=error.message;}

}
async function deleteMaterial(id){
  if(!(window.stockroomPermissions||[]).includes("inventory:manage")){showToast("Your account has view-only inventory access.");return;}
  const item=materials.find(m=>m.id===id);if(!item)return;
  if(!window.confirm(`Delete "${item.name}" (${item.sku})? This cannot be undone.`))return;
  try { await apiRequest(`/api/materials/${id}`,{method:'DELETE'}); await loadDatabaseData(); showToast("Material deleted."); }
  catch(error){showToast(error.message);}
}

function poStatusClass(status){
  return status==="Received"?"in-stock":status==="Approved"?"low-stock":status==="Cancelled"?"out-stock":"pending";
}
function renderPurchaseOrders(filter=""){
  const query=String(filter||"").trim().toLowerCase();
  const statusFilter=$("#purchaseOrderStatusFilter")?.value||"";
  const rows=purchaseOrders.filter(order=>{
    const supplier=suppliers.find(s=>String(s.id)===String(order.supplierId));
    const materialText=(order.items||[]).map(line=>materials.find(m=>String(m.id)===String(line.materialId))?.name||line.materialName||"").join(" ");
    const searchable=[order.orderNumber,supplier?.name,materialText,order.status].join(" ").toLowerCase();
    return searchable.includes(query)&&(!statusFilter||order.status===statusFilter);
  }).sort((a,b)=>String(b.createdAt||b.date).localeCompare(String(a.createdAt||a.date)));
  $("#purchaseOrderResultsCount").textContent=`${rows.length} order${rows.length===1?"":"s"}`;
  $("#poTotalCount").textContent=purchaseOrders.length;
  $("#poPendingCount").textContent=purchaseOrders.filter(o=>o.status==="Pending").length;
  $("#poApprovedCount").textContent=purchaseOrders.filter(o=>o.status==="Approved").length;
  $("#poReceivedCount").textContent=purchaseOrders.filter(o=>o.status==="Received").length;
  $("#purchaseOrdersTableBody").innerHTML=rows.map(order=>{
    const supplier=suppliers.find(s=>String(s.id)===String(order.supplierId));
    const count=(order.items||[]).reduce((sum,line)=>sum+Number(line.quantity||0),0);
    const actions=[
      `<button class="icon-button" data-po-action="view" data-id="${order.id}" aria-label="View order ${escapeHTML(order.orderNumber)}" title="View details"><i data-lucide="eye"></i></button>`,
      order.status==="Pending"?`<button class="icon-button action-edit" data-po-action="approve" data-id="${order.id}" title="Approve order" aria-label="Approve order"><i data-lucide="check"></i></button>`:"",
      order.status==="Approved"?`<button class="icon-button action-edit" data-po-action="receive" data-id="${order.id}" title="Receive delivery" aria-label="Receive delivery"><i data-lucide="package-check"></i></button>`:"",
      ["Pending","Approved"].includes(order.status)?`<button class="icon-button action-delete" data-po-action="cancel" data-id="${order.id}" title="Cancel order" aria-label="Cancel order"><i data-lucide="ban"></i></button>`:"",
      order.status==="Cancelled"?`<button class="icon-button action-delete" data-po-action="delete" data-id="${order.id}" title="Delete cancelled order" aria-label="Delete cancelled order"><i data-lucide="trash-2"></i></button>`:""
    ].join("");
    return `<tr><td class="sku">${escapeHTML(order.orderNumber)}</td><td>${escapeHTML(supplier?.name||order.supplierName||"Supplier removed")}</td><td>${escapeHTML(order.date||"—")}</td><td>${moneyless(count)} units · ${(order.items||[]).length} line${(order.items||[]).length===1?"":"s"}</td><td>${currencyFormat(order.total)}</td><td><span class="status ${poStatusClass(order.status)}">${escapeHTML(order.status)}</span></td><td><div class="row-actions">${actions}</div></td></tr>`;
  }).join("")||`<tr><td colspan="7" class="empty-row">No purchase orders found. Create an order to get started.</td></tr>`;
  if(window.lucide)lucide.createIcons();
}
function populatePoSupplierSelect(){
  $("#poSupplier").innerHTML='<option value="">Select a supplier</option>'+suppliers.map(s=>`<option value="${s.id}">${escapeHTML(s.name)}</option>`).join("");
}
function getMaterialsForSelectedSupplier(){
  const supplierId=$("#poSupplier").value;
  if(!supplierId)return [];
  return materials.filter(material=>(material.supplierIds||[]).some(id=>String(id)===String(supplierId)));
}
function poLineMarkup(){
  const supplierSelected=Boolean($("#poSupplier").value);
  const eligibleMaterials=getMaterialsForSelectedSupplier();
  const placeholder=!supplierSelected?"Select a supplier first":eligibleMaterials.length?"Select a material":"No materials linked to this supplier";
  const materialOptions=eligibleMaterials.map(m=>`<option value="${m.id}">${escapeHTML(m.name)} · ${escapeHTML(m.sku)} (${escapeHTML(m.unit)})</option>`).join("");
  return `<div class="po-line-row">
    <label class="form-field"><span>Material *</span><select class="po-line-material" required ${eligibleMaterials.length?"":"disabled"}><option value="">${placeholder}</option>${materialOptions}</select></label>
    <label class="form-field"><span>Quantity *</span><input class="po-line-quantity" type="number" min="1" step="1" value="1" required></label>
    <label class="form-field"><span>Unit price *</span><input class="po-line-price" type="number" min="0" step="0.01" value="0" required></label>
    <button type="button" class="icon-button po-remove-line" aria-label="Remove item" title="Remove item"><i data-lucide="trash-2"></i></button>
  </div>`;
}
function refreshPoLineMaterialOptions(){
  const supplierSelected=Boolean($("#poSupplier").value);
  const eligibleMaterials=getMaterialsForSelectedSupplier();
  document.querySelectorAll(".po-line-material").forEach(select=>{
    const previousValue=select.value;
    const stillEligible=eligibleMaterials.some(material=>String(material.id)===String(previousValue));
    const placeholder=!supplierSelected?"Select a supplier first":eligibleMaterials.length?"Select a material":"No materials linked to this supplier";
    select.innerHTML=`<option value="">${placeholder}</option>`+eligibleMaterials.map(material=>`<option value="${material.id}">${escapeHTML(material.name)} · ${escapeHTML(material.sku)} (${escapeHTML(material.unit)})</option>`).join("");
    select.disabled=!eligibleMaterials.length;
    if(stillEligible)select.value=previousValue;
  });
}
function addPoLine(){
  $("#poLineItems").insertAdjacentHTML("beforeend",poLineMarkup());
  if(window.lucide)lucide.createIcons();
  updatePoEstimatedTotal();
}
function updatePoEstimatedTotal(){
  const total=[...document.querySelectorAll(".po-line-row")].reduce((sum,row)=>sum+(Number(row.querySelector(".po-line-quantity").value)||0)*(Number(row.querySelector(".po-line-price").value)||0),0);
  $("#poEstimatedTotal").textContent=currencyFormat(total);
}
function openPurchaseOrderModal(){
  if(!suppliers.length){showToast("Add a supplier before creating a purchase order.");showPage("suppliers");return;}
  if(!materials.length){showToast("Add materials before creating a purchase order.");showPage("inventory");return;}
  $("#purchaseOrderForm").reset();$("#purchaseOrderFormMessage").textContent="";
  populatePoSupplierSelect();$("#poDate").value=new Date().toISOString().slice(0,10);
  $("#poExpectedDate").min=$("#poDate").value;$("#poLineItems").innerHTML="";addPoLine();
  $("#purchaseOrderModal").classList.add("open");$("#purchaseOrderModal").setAttribute("aria-hidden","false");
}
function closePurchaseOrderModal(){
  $("#purchaseOrderModal").classList.remove("open");$("#purchaseOrderModal").setAttribute("aria-hidden","true");$("#purchaseOrderForm").reset();
}
async function savePurchaseOrder(event){
  event.preventDefault();const message=$("#purchaseOrderFormMessage");
  const supplierId=Number($("#poSupplier").value),supplier=suppliers.find(s=>s.id===supplierId);
  const date=$("#poDate").value,expectedDate=$("#poExpectedDate").value,rows=[...document.querySelectorAll(".po-line-row")];
  if(!supplier){message.textContent="Select a valid supplier.";return;}
  if(!date){message.textContent="Choose an order date.";return;}
  if(expectedDate&&expectedDate<date){message.textContent="Expected delivery cannot be earlier than the order date.";return;}
  if(!rows.length){message.textContent="Add at least one material to the order.";return;}
  const items=[];
  for(const row of rows){
    const material=materials.find(m=>m.id===Number(row.querySelector(".po-line-material").value));
    const quantity=Number(row.querySelector(".po-line-quantity").value),unitPrice=Number(row.querySelector(".po-line-price").value);
    const suppliedBySelectedSupplier=material&&(material.supplierIds||[]).some(id=>String(id)===String(supplier.id));
    if(!material||!suppliedBySelectedSupplier||!Number.isSafeInteger(quantity)||quantity<1||!Number.isFinite(unitPrice)||unitPrice<0){message.textContent="Choose a material supplied by the selected supplier, then enter a whole-number quantity above zero and a valid non-negative unit price.";return;}
    items.push({materialId:material.id,materialName:material.name,sku:material.sku,unit:material.unit,quantity,unitPrice,lineTotal:quantity*unitPrice});
  }
  try {
    const result=await apiRequest('/api/purchase-orders',{method:'POST',body:JSON.stringify({supplierId,date,expectedDate,items:items.map(line=>({materialId:line.materialId,quantity:line.quantity,unitPrice:line.unitPrice})),notes:$("#poNotes").value.trim()})});
    purchaseOrders.unshift(result.purchaseOrder);refresh();closePurchaseOrderModal();showPage("purchase-orders");showToast(`${result.purchaseOrder.orderNumber} created and awaiting approval.`);
  } catch(error){message.textContent=error.message;}

}
function viewPurchaseOrder(id){
  const order=purchaseOrders.find(o=>o.id===id);if(!order)return;
  const supplier=suppliers.find(s=>String(s.id)===String(order.supplierId));
  const lineRows=(order.items||[]).map(line=>`<tr><td>${escapeHTML(line.materialName)}</td><td>${escapeHTML(line.sku||"—")}</td><td>${moneyless(line.quantity)} ${escapeHTML(line.unit||"units")}</td><td>${currencyFormat(line.unitPrice)}</td><td>${currencyFormat(line.lineTotal)}</td></tr>`).join("");
  $("#purchaseOrderDetailTitle").textContent=order.orderNumber;
  $("#purchaseOrderDetailContent").innerHTML=`<div class="po-detail-meta"><div><span>Supplier</span><strong>${escapeHTML(supplier?.name||order.supplierName||"Supplier removed")}</strong></div><div><span>Status</span><strong><span class="status ${poStatusClass(order.status)}">${escapeHTML(order.status)}</span></strong></div><div><span>Order date</span><strong>${escapeHTML(order.date||"—")}</strong></div><div><span>Expected delivery</span><strong>${escapeHTML(order.expectedDate||"Not specified")}</strong></div></div><div class="table-scroll"><table class="management-table"><thead><tr><th>Material</th><th>SKU</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead><tbody>${lineRows}</tbody></table></div><div class="po-total-row"><span>Order total</span><strong>${currencyFormat(order.total)}</strong></div>${order.notes?`<p class="po-notes"><strong>Notes:</strong> ${escapeHTML(order.notes)}</p>`:""}${order.receivedAt?`<p class="po-notes">Received on ${escapeHTML(new Date(order.receivedAt).toLocaleString())}</p>`:""}`;
  $("#purchaseOrderDetailModal").classList.add("open");$("#purchaseOrderDetailModal").setAttribute("aria-hidden","false");
}
function closePurchaseOrderDetail(){
  $("#purchaseOrderDetailModal").classList.remove("open");$("#purchaseOrderDetailModal").setAttribute("aria-hidden","true");
}
async function approvePurchaseOrder(id){
  const order=purchaseOrders.find(o=>o.id===id);if(!order||order.status!=="Pending")return;
  try { await apiRequest(`/api/purchase-orders/${id}/approve`,{method:'POST',body:'{}'}); await loadDatabaseData(); showToast(`${order.orderNumber} approved. It can now be received.`); } catch(error){showToast(error.message);}
}
async function receivePurchaseOrder(id){
  const order=purchaseOrders.find(o=>o.id===id);if(!order||order.status!=="Approved")return;
  if(!window.confirm(`Receive ${order.orderNumber}? This will add the ordered quantities to inventory. This action can only be completed once.`))return;
  try { await apiRequest(`/api/purchase-orders/${id}/receive`,{method:'POST',body:'{}'}); await loadDatabaseData(); showToast(`${order.orderNumber} received. Inventory has been updated.`); } catch(error){showToast(error.message);}
}
async function cancelPurchaseOrder(id){
  const order=purchaseOrders.find(o=>o.id===id);if(!order||!["Pending","Approved"].includes(order.status))return;
  if(!window.confirm(`Cancel ${order.orderNumber}?`))return;
  try { await apiRequest(`/api/purchase-orders/${id}/cancel`,{method:'POST',body:'{}'}); await loadDatabaseData(); showToast(`${order.orderNumber} cancelled.`); } catch(error){showToast(error.message);}
}
async function deletePurchaseOrder(id){
  const order=purchaseOrders.find(o=>o.id===id);if(!order||order.status!=="Cancelled")return;
  if(!window.confirm(`Delete cancelled order ${order.orderNumber}?`))return;
  try { await apiRequest(`/api/purchase-orders/${id}`,{method:'DELETE'}); await loadDatabaseData(); showToast(`${order.orderNumber} deleted.`); } catch(error){showToast(error.message);}
}
function handlePurchaseOrderAction(event){
  const button=event.target.closest("button[data-po-action]");if(!button)return;
  const id=Number(button.dataset.id),action=button.dataset.poAction;
  if(action==="view")viewPurchaseOrder(id);
  if(action==="approve")approvePurchaseOrder(id);
  if(action==="receive")receivePurchaseOrder(id);
  if(action==="cancel")cancelPurchaseOrder(id);
  if(action==="delete")deletePurchaseOrder(id);
}

function init(){
  $("#todayLabel").textContent=new Intl.DateTimeFormat("en",{weekday:"short",month:"short",day:"numeric"}).format(new Date());
  if(window.lucide)lucide.createIcons();
  $("#editingMaterialId").value="";
  // Data is loaded from PostgreSQL after authentication; no demo/localStorage records are rendered.
  // Keep relative activity labels current while the dashboard remains open.
  setInterval(renderActivities,30000);
  $("#addStockBtn").addEventListener("click",openModal);
  $("#closeModal").addEventListener("click",closeModal);$("#cancelModal").addEventListener("click",closeModal);
  $("#stockModal").addEventListener("click",e=>{if(e.target.id==="stockModal")closeModal();});
  $("#chartPeriod").addEventListener("change",renderCharts);
  $("#globalSearch").addEventListener("input",e=>{renderInventory(e.target.value);if(!$("#inventoryManagement").hidden){$("#materialSearch").value=e.target.value;renderManagementTable(e.target.value);}});
  $("#profileForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const message=$("#profileMessage"),button=$("#saveProfileBtn");
    button.disabled=true;message.textContent="";
    try{
      const payload={name:$("#profileNameInput").value.trim()};
      if($("#newProfilePassword").value){
        payload.currentPassword=$("#currentProfilePassword").value;
        payload.newPassword=$("#newProfilePassword").value;
      }
      const result=await apiRequest("/api/auth/profile",{method:"PATCH",body:JSON.stringify(payload)});
      window.stockroomCurrentUser=result.user;
      $("#profileName").textContent=result.user.name;
      $("#profileAvatar").textContent=result.user.name.split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
      $("#profileMessage").textContent="Your profile has been updated.";
      $("#profileMessage").style.color="var(--green)";
      $("#currentProfilePassword").value="";$("#newProfilePassword").value="";
    }catch(error){message.textContent=error.message;message.style.color="var(--red)";}
    finally{button.disabled=false;}
  });
  $("#exportBtn").addEventListener("click",exportCSV);
  $("#transactionSearch").addEventListener("input",e=>renderTransactions(e.target.value));
  $("#transactionTypeFilter").addEventListener("change",()=>renderTransactions($("#transactionSearch").value));
  $("#exportTransactionsBtn").addEventListener("click",exportTransactions);
  $("#menuToggle").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
  $("#contactSupportAction").addEventListener("click",e=>{
    if(window.stockroomCurrentUser?.role==='warehouse_manager'){
      e.preventDefault();
      const href=e.currentTarget.getAttribute('href')||'';
      if(href.startsWith('mailto:')) window.location.href=href;
      else apiRequest('/api/support-contacts').then(result=>{
        const admin=(result.contacts||[])[0];
        if(admin) window.location.href=`mailto:${admin.email}`;
        else showToast('The administrator contact is not currently available.');
      }).catch(error=>showToast(error.message));
      return;
    }
    e.preventDefault();openSupportContacts();
  });
  $("#closeSupportContacts").addEventListener("click",closeSupportContacts);
  $("#supportContactsModal").addEventListener("click",e=>{if(e.target.id==="supportContactsModal")closeSupportContacts();});
  document.querySelectorAll("[data-page]").forEach(link=>link.addEventListener("click",e=>{
    e.preventDefault();showPage(link.dataset.page);
    if(window.innerWidth<=900)$("#sidebar").classList.remove("open");
  }));
  $("#stockForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const id=Number($("#materialSelect").value),type=$("#movementType").value,qty=Number($("#movementQuantity").value),note=$("#movementNote").value.trim();
    const item=materials.find(m=>m.id===id);
    if(!item||!Number.isInteger(qty)||qty<1){$("#formMessage").textContent="Enter a valid whole-number quantity.";return;}
    if(type==="issued"&&qty>item.quantity){$("#formMessage").textContent=`Not enough stock. Available quantity: ${item.quantity} ${item.unit}.`;return;}
    try {
      await apiRequest('/api/stock-movements',{method:'POST',body:JSON.stringify({materialId:id,type,quantity:qty,reference:note||'Manual stock movement'})});
      await loadDatabaseData();closeModal();showToast("Stock movement recorded successfully.");
    } catch(error){$("#formMessage").textContent=error.message;}
  });
  $("#addMaterialBtn").addEventListener("click",()=>openMaterialModal());
  $("#closeMaterialModal").addEventListener("click",closeMaterialModal);$("#cancelMaterialModal").addEventListener("click",closeMaterialModal);
  $("#materialModal").addEventListener("click",e=>{if(e.target.id==="materialModal")closeMaterialModal();});
  $("#materialForm").addEventListener("submit",saveMaterial);
  $("#materialSearch").addEventListener("input",e=>renderManagementTable(e.target.value));
  $("#materialsTableBody").addEventListener("click",e=>{
    const button=e.target.closest("button[data-action]");if(!button)return;
    const id=Number(button.dataset.id);
    if(button.dataset.action==="edit")openMaterialModal(id);
    if(button.dataset.action==="delete")deleteMaterial(id);
  });
  $("#addSupplierBtn").addEventListener("click",()=>openSupplierModal());
  $("#closeSupplierModal").addEventListener("click",closeSupplierModal);
  $("#cancelSupplierModal").addEventListener("click",closeSupplierModal);
  $("#supplierModal").addEventListener("click",e=>{if(e.target.id==="supplierModal")closeSupplierModal();});
  $("#supplierForm").addEventListener("submit",saveSupplier);
  $("#supplierSearch").addEventListener("input",e=>renderSuppliers(e.target.value));
  $("#suppliersTableBody").addEventListener("click",e=>{
    const button=e.target.closest("button[data-supplier-action]");if(!button)return;
    const id=Number(button.dataset.id);
    if(button.dataset.supplierAction==="edit")openSupplierModal(id);
    if(button.dataset.supplierAction==="delete")deleteSupplier(id);
  });
  $("#addPurchaseOrderBtn").addEventListener("click",openPurchaseOrderModal);
  $("#closePurchaseOrderModal").addEventListener("click",closePurchaseOrderModal);
  $("#cancelPurchaseOrderModal").addEventListener("click",closePurchaseOrderModal);
  $("#purchaseOrderModal").addEventListener("click",e=>{if(e.target.id==="purchaseOrderModal")closePurchaseOrderModal();});
  $("#purchaseOrderForm").addEventListener("submit",savePurchaseOrder);
  $("#addPoLineBtn").addEventListener("click",addPoLine);
  $("#poSupplier").addEventListener("change",()=>{
    refreshPoLineMaterialOptions();
    $("#purchaseOrderFormMessage").textContent="";
  });
  $("#poLineItems").addEventListener("input",updatePoEstimatedTotal);
  $("#poLineItems").addEventListener("change",updatePoEstimatedTotal);
  $("#poLineItems").addEventListener("click",e=>{
    const remove=e.target.closest(".po-remove-line");if(!remove)return;
    if(document.querySelectorAll(".po-line-row").length<=1){$("#purchaseOrderFormMessage").textContent="A purchase order must contain at least one item.";return;}
    remove.closest(".po-line-row").remove();updatePoEstimatedTotal();
  });
  $("#purchaseOrderSearch").addEventListener("input",e=>renderPurchaseOrders(e.target.value));
  $("#purchaseOrderStatusFilter").addEventListener("change",()=>renderPurchaseOrders($("#purchaseOrderSearch").value));
  $("#purchaseOrdersTableBody").addEventListener("click",handlePurchaseOrderAction);
  $("#closePurchaseOrderDetail").addEventListener("click",closePurchaseOrderDetail);
  $("#purchaseOrderDetailModal").addEventListener("click",e=>{if(e.target.id==="purchaseOrderDetailModal")closePurchaseOrderDetail();});
}
document.addEventListener("DOMContentLoaded",init);
