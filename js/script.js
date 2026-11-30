const initialMaterials = [
  {id:1,name:"Portland Cement",sku:"RM-001",category:"Construction",quantity:420,min:150,unit:"bags",location:"Warehouse A · Rack 01",icon:"package"},
  {id:2,name:"Steel Reinforcement Bar",sku:"RM-002",category:"Metals",quantity:860,min:300,unit:"pcs",location:"Yard B · Bay 02",icon:"construction"},
  {id:3,name:"Plywood Sheets",sku:"RM-003",category:"Wood",quantity:74,min:100,unit:"sheets",location:"Warehouse A · Rack 04",icon:"layers"},
  {id:4,name:"Copper Wire",sku:"RM-004",category:"Electrical",quantity:1250,min:250,unit:"m",location:"Warehouse C · Shelf 02",icon:"cable"},
  {id:5,name:"Industrial Lubricant",sku:"RM-005",category:"Chemicals",quantity:0,min:40,unit:"litres",location:"Chemical Store · Shelf 01",icon:"flask-conical"},
  {id:6,name:"PVC Pipes",sku:"RM-006",category:"Plumbing",quantity:540,min:120,unit:"pcs",location:"Yard A · Bay 01",icon:"cylinder"},
  {id:7,name:"Roofing Sheets",sku:"RM-007",category:"Metals",quantity:215,min:80,unit:"sheets",location:"Yard B · Bay 04",icon:"panel-top"},
  {id:8,name:"Ceramic Tiles",sku:"RM-008",category:"Construction",quantity:96,min:120,unit:"boxes",location:"Warehouse A · Rack 06",icon:"grid-2x2"}
];
const initialActivities = [
  {type:"received",title:"Steel Reinforcement Bar received",detail:"+250 pcs · GRN-2084",time:"Today, 09:42"},
  {type:"issued",title:"Portland Cement issued",detail:"−40 bags · Project Alpha",time:"Today, 08:15"},
  {type:"received",title:"Copper Wire received",detail:"+500 m · GRN-2081",time:"Yesterday"},
  {type:"issued",title:"Plywood Sheets issued",detail:"−25 sheets · Workshop",time:"Yesterday"}
];
let materials = JSON.parse(localStorage.getItem("stockroom_materials") || "null") || initialMaterials;
let activities = JSON.parse(localStorage.getItem("stockroom_activities") || "null") || initialActivities;
let suppliers = JSON.parse(localStorage.getItem("stockroom_suppliers") || "null") || [];
materials.forEach(item => {
  if (item.location === undefined) item.location = "Not assigned";
  // Preserve legacy material records and normalize the optional supplier relationship.
  if (!Array.isArray(item.supplierIds)) item.supplierIds = [];
});
suppliers = Array.isArray(suppliers) ? suppliers : [];
const $ = selector => document.querySelector(selector);
const moneyless = n => new Intl.NumberFormat().format(n);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function saveData(){
  localStorage.setItem("stockroom_materials",JSON.stringify(materials));
  localStorage.setItem("stockroom_activities",JSON.stringify(activities));
  localStorage.setItem("stockroom_suppliers",JSON.stringify(suppliers));
}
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
  $("#materialsTableBody").innerHTML=rows.map(item=>{const [label,cls]=statusOf(item);return `<tr>
    <td><div class="material-cell"><span class="material-thumb"><i data-lucide="${escapeHTML(item.icon||"package")}"></i></span>${escapeHTML(item.name)}</div></td>
    <td class="sku">${escapeHTML(item.sku)}</td><td>${escapeHTML(item.category)}</td>
    <td>${moneyless(item.quantity)} ${escapeHTML(item.unit)}</td><td>${moneyless(item.min)} ${escapeHTML(item.unit)}</td>
    <td>${escapeHTML(item.location||"—")}</td><td><span class="status ${cls}">${label}</span></td>
    <td><div class="row-actions"><button class="icon-button action-edit" data-action="edit" data-id="${item.id}" aria-label="Edit ${escapeHTML(item.name)}" title="Edit"><i data-lucide="pencil"></i></button><button class="icon-button action-delete" data-action="delete" data-id="${item.id}" aria-label="Delete ${escapeHTML(item.name)}" title="Delete"><i data-lucide="trash-2"></i></button></div></td>
  </tr>`}).join("") || `<tr><td colspan="8" class="empty-row">No materials found. Add a material to get started.</td></tr>`;
  if(window.lucide)lucide.createIcons();
}
function renderActivities(){
  $("#activityList").innerHTML=activities.slice(0,5).map(a=>`<div class="activity-item"><span class="activity-icon ${a.type==="received"?"in":"out"}"><i data-lucide="${a.type==="received"?"arrow-down-left":"arrow-up-right"}"></i></span><div class="activity-copy"><strong>${escapeHTML(a.title)}</strong><p>${escapeHTML(a.detail)}</p></div><span class="activity-time">${escapeHTML(a.time)}</span></div>`).join("");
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
  saveData();renderStats();renderInventory($("#globalSearch").value);renderManagementTable($("#materialSearch").value);renderSuppliers($("#supplierSearch")?.value||"");renderActivities();renderCharts();populateMaterialSelect();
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
function saveSupplier(event){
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
  const record={id:id?Number(id):(suppliers.length?Math.max(...suppliers.map(s=>Number(s.id)||0))+1:1),name,contact,phone,email,address,notes};
  if(existing)Object.assign(existing,record);else suppliers.unshift(record);
  refresh();renderSuppliers($("#supplierSearch").value);closeSupplierModal();showToast(existing?"Supplier updated successfully.":"Supplier added successfully.");
}
function deleteSupplier(id){
  const supplier=suppliers.find(s=>String(s.id)===String(id));if(!supplier)return;
  const linked=materials.filter(m=>(m.supplierIds||[]).some(sid=>String(sid)===String(id))).length;
  const prompt=linked?`Delete "${supplier.name}"? It is linked to ${linked} material record(s); those links will be removed. This cannot be undone.`:`Delete "${supplier.name}"? This cannot be undone.`;
  if(!window.confirm(prompt))return;
  suppliers=suppliers.filter(s=>String(s.id)!==String(id));
  materials.forEach(m=>{m.supplierIds=(m.supplierIds||[]).filter(sid=>String(sid)!==String(id));});
  refresh();renderSuppliers($("#supplierSearch").value);showToast("Supplier deleted and material links updated.");
}
function showPage(page){
  const dashboard=page==="dashboard",inventory=page==="inventory",supplierPage=page==="suppliers";
  document.querySelectorAll(".stats-grid,.analytics-grid,.lower-grid").forEach(el=>el.hidden=!dashboard);
  $("#inventoryManagement").hidden=!inventory;
  $("#supplierManagement").hidden=!supplierPage;
  $("#pageTitle").textContent=dashboard?"Dashboard":inventory?"Inventory":supplierPage?"Suppliers":page.charAt(0).toUpperCase()+page.slice(1);
  $("#breadcrumbCurrent").textContent=$("#pageTitle").textContent;
  $("#pageSubtitle").textContent=dashboard?"Here’s what’s happening with your warehouse today.":inventory?"View, add, update, and remove warehouse materials.":supplierPage?"Maintain supplier contacts and connect suppliers to materials.":`${$("#pageTitle").textContent} workspace is not available in this prototype yet.`;
  $("#exportBtn").hidden=!dashboard&&!inventory;
  $("#addStockBtn").hidden=!dashboard;
  if(!dashboard&&!inventory&&!supplierPage)showToast(`${$("#pageTitle").textContent} is planned for a future development phase.`);
  document.querySelectorAll(".nav-link[data-page]").forEach(n=>n.classList.toggle("active",n.dataset.page===page));
  if(inventory)renderManagementTable($("#materialSearch").value);
  if(supplierPage)renderSuppliers($("#supplierSearch").value);
}
function openMaterialModal(id=null){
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
function saveMaterial(event){
  event.preventDefault();
  const id=$("#editingMaterialId").value?Number($("#editingMaterialId").value):null;
  const name=$("#materialName").value.trim(),sku=$("#materialSku").value.trim().toUpperCase(),category=$("#materialCategory").value.trim();
  const unit=$("#materialUnit").value.trim(),quantity=Number($("#materialQuantity").value),min=Number($("#materialReorder").value),location=$("#materialLocation").value.trim();
  const supplierIds=[...$("#materialSuppliers").selectedOptions].map(option=>Number(option.value));
  const message=$("#materialFormMessage");
  if(!name||!sku||!category||!unit){message.textContent="Complete all required fields.";return;}
  if(!Number.isSafeInteger(quantity)||quantity<0||!Number.isSafeInteger(min)||min<0){message.textContent="Quantity and reorder level must be whole numbers of zero or greater.";return;}
  if(materials.some(m=>m.sku.toLowerCase()===sku.toLowerCase()&&m.id!==id)){message.textContent="That SKU is already assigned to another material.";return;}
  const record={id:id??(materials.length?Math.max(...materials.map(m=>Number(m.id)||0))+1:1),name,sku,category,unit,quantity,min,location,supplierIds,icon:"package"};
  if(id!==null){
    const index=materials.findIndex(m=>m.id===id);
    if(index<0){message.textContent="This material could not be found. Refresh and try again.";return;}
    record.icon=materials[index].icon||"package";materials[index]=record;
  }else materials.unshift(record);
  refresh();closeMaterialModal();showToast(id!==null?"Material updated successfully.":"Material added successfully.");
}
function deleteMaterial(id){
  const item=materials.find(m=>m.id===id);if(!item)return;
  if(!window.confirm(`Delete "${item.name}" (${item.sku})? This cannot be undone.`))return;
  materials=materials.filter(m=>m.id!==id);
  activities.unshift({type:"issued",title:`${item.name} deleted`,detail:`Material record ${item.sku} removed`,time:"Just now"});
  refresh();showToast("Material deleted.");
}
function init(){
  $("#todayLabel").textContent=new Intl.DateTimeFormat("en",{weekday:"short",month:"short",day:"numeric"}).format(new Date());
  if(window.lucide)lucide.createIcons();
  $("#editingMaterialId").value="";
  refresh();
  $("#addStockBtn").addEventListener("click",openModal);
  $("#closeModal").addEventListener("click",closeModal);$("#cancelModal").addEventListener("click",closeModal);
  $("#stockModal").addEventListener("click",e=>{if(e.target.id==="stockModal")closeModal();});
  $("#chartPeriod").addEventListener("change",renderCharts);
  $("#globalSearch").addEventListener("input",e=>{renderInventory(e.target.value);if(!$("#inventoryManagement").hidden){$("#materialSearch").value=e.target.value;renderManagementTable(e.target.value);}});
  $("#exportBtn").addEventListener("click",exportCSV);
  $("#menuToggle").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
  document.querySelectorAll("[data-page]").forEach(link=>link.addEventListener("click",e=>{
    e.preventDefault();showPage(link.dataset.page);
    if(window.innerWidth<=900)$("#sidebar").classList.remove("open");
  }));
  $("#stockForm").addEventListener("submit",e=>{
    e.preventDefault();
    const id=Number($("#materialSelect").value),type=$("#movementType").value,qty=Number($("#movementQuantity").value),note=$("#movementNote").value.trim();
    const item=materials.find(m=>m.id===id);
    if(!item||!Number.isInteger(qty)||qty<1){$("#formMessage").textContent="Enter a valid whole-number quantity.";return;}
    if(type==="issued"&&qty>item.quantity){$("#formMessage").textContent=`Not enough stock. Available quantity: ${item.quantity} ${item.unit}.`;return;}
    item.quantity+=type==="received"?qty:-qty;
    activities.unshift({type,title:`${item.name} ${type}`,detail:`${type==="received"?"+":"−"}${moneyless(qty)} ${item.unit}${note?" · "+note:""}`,time:"Just now"});
    refresh();closeModal();showToast("Stock movement recorded successfully.");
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
}
document.addEventListener("DOMContentLoaded",init);
