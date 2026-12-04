(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  let currentUser = null;
  let currentPermissions = [];
  const roleLabels = {
    administrator: 'Administrator',
    warehouse_manager: 'Warehouse manager',
    warehouse_staff: 'Warehouse staff',
    viewer: 'Viewer'
  };
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
    return data;
  }
  function setMessage(id, message, isError = true) {
    const el = $(`#${id}`);
    if (!el) return;
    el.textContent = message;
    el.style.color = isError ? 'var(--red)' : 'var(--green)';
  }
  function applyUser(user, permissions) {
    currentUser = user;
    currentPermissions = permissions || [];
    window.stockroomCurrentUser = user;
    window.stockroomPermissions = currentPermissions;
    $('#loginScreen').hidden = true;
    $('#appShell').hidden = false;
    document.body.classList.add('authenticated');
    $('#profileName').textContent = user.name;
    $('#profileRole').textContent = roleLabels[user.role] || user.role;
    $('#profileAvatar').textContent = user.name.split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase();
    const supportCard = $('#contactSupportCard');
    if (supportCard) supportCard.hidden = user.role === 'administrator';
    const supportDescription = $('#contactSupportDescription');
    const supportAction = $('#contactSupportAction');
    if (user.role === 'warehouse_manager') {
      if (supportDescription) supportDescription.textContent = 'Contact the system administrator for assistance.';
      if (supportAction) {
        supportAction.href = '#contact-support';
        api('/api/support-contacts').then(result => {
          const admin = (result.contacts || [])[0];
          if (admin) supportAction.href = `mailto:${admin.email}`;
          else supportAction.textContent = 'Administrator contact unavailable';
        }).catch(() => { supportAction.textContent = 'Administrator contact unavailable'; });
      }
    } else if (user.role === 'warehouse_staff' || user.role === 'viewer') {
      if (supportDescription) supportDescription.textContent = 'Choose a warehouse manager or the administrator to contact.';
      if (supportAction) { supportAction.href = '#contact-support'; supportAction.dataset.supportMode = 'directory'; }
    }
    document.querySelectorAll('[data-permission]').forEach(el => {
      el.hidden = !currentPermissions.includes(el.dataset.permission);
    });
    if (window.lucide) window.lucide.createIcons();
    // A new authenticated identity always starts at its own dashboard.
    if (window.showPage) window.showPage('dashboard');
    document.dispatchEvent(new CustomEvent('stockroom:authenticated'));
  }
  function showLogin() {
    currentUser = null;
    currentPermissions = [];
    window.stockroomCurrentUser = null;
    window.stockroomPermissions = [];
    if (window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname);
    document.querySelectorAll('.nav-link.active').forEach(link => link.classList.remove('active'));
    document.querySelector('.nav-link[data-page="dashboard"]')?.classList.add('active');
    document.body.classList.remove('authenticated');
    $('#appShell').hidden = true;
    $('#loginScreen').hidden = false;
    $('#loginPassword').value = '';
    $('#loginEmail').focus();
  }
  async function loadUsers() {
    if (!currentPermissions.includes('users:manage')) return;
    const body = $('#usersTableBody');
    body.innerHTML = '<tr><td colspan="5" class="empty-row">Loading users…</td></tr>';
    try {
      const { users, roles } = await api('/api/users');
      body.innerHTML = users.map(user => `<tr data-user-id="${user.id}">
        <td><strong>${escapeHTML(user.name)}</strong>${user.id === currentUser.id ? ' <span class="you-tag">You</span>' : ''}</td>
        <td>${escapeHTML(user.email)}</td>
        <td><select class="select-control user-role" aria-label="Role for ${escapeHTML(user.name)}" ${user.id === currentUser.id ? 'disabled' : ''}>${roles.map(role => `<option value="${role}" ${role === user.role ? 'selected' : ''}>${roleLabels[role]}</option>`).join('')}</select></td>
        <td><span class="user-status ${user.active ? 'active' : 'inactive'}">${user.active ? 'Active' : 'Inactive'}</span></td>
        <td><button class="button button-secondary user-toggle" type="button" ${user.id === currentUser.id ? 'disabled' : ''}>${user.active ? 'Deactivate' : 'Activate'}</button></td>
      </tr>`).join('');
    } catch (error) {
      body.innerHTML = `<tr><td colspan="5" class="empty-row">${escapeHTML(error.message)}</td></tr>`;
    }
  }
  async function handleLogin(event) {
    event.preventDefault();
    const button = $('#loginSubmit');
    button.disabled = true;
    button.textContent = 'Signing in…';
    setMessage('loginMessage', '');
    try {
      const result = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: $('#loginEmail').value, password: $('#loginPassword').value }) });
      applyUser(result.user, result.permissions);
    } catch (error) {
      setMessage('loginMessage', error.message);
    } finally {
      button.disabled = false;
      button.textContent = 'Sign in';
    }
  }
  async function handleLogout() {
    try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); }
    finally { showLogin(); }
  }
  async function createUser(event) {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      await api('/api/users', { method: 'POST', body: JSON.stringify({
        name: $('#newUserName').value,
        email: $('#newUserEmail').value,
        password: $('#newUserPassword').value,
        role: $('#newUserRole').value
      }) });
      $('#createUserForm').reset();
      setMessage('usersMessage', 'User account created successfully.', false);
      await loadUsers();
    } catch (error) { setMessage('usersMessage', error.message); }
    finally { button.disabled = false; }
  }
  async function handleUserTable(event) {
    const row = event.target.closest('tr[data-user-id]');
    if (!row) return;
    const id = Number(row.dataset.userId);
    try {
      if (event.target.matches('.user-role')) {
        await api(`/api/users/${id}`, { method: 'PATCH', body: JSON.stringify({ role: event.target.value }) });
        setMessage('usersMessage', 'User role updated.', false);
        await loadUsers();
      }
      if (event.target.matches('.user-toggle')) {
        const active = row.querySelector('.user-status').classList.contains('active');
        if (!window.confirm(`${active ? 'Deactivate' : 'Activate'} this account?`)) return;
        await api(`/api/users/${id}`, { method: 'PATCH', body: JSON.stringify({ active: !active }) });
        setMessage('usersMessage', `User account ${active ? 'deactivated' : 'activated'}.`, false);
        await loadUsers();
      }
    } catch (error) {
      setMessage('usersMessage', error.message);
      await loadUsers();
    }
  }
  async function initialize() {
    $('#loginForm').addEventListener('submit', handleLogin);
    $('#logoutBtn').addEventListener('click', handleLogout);
    $('#profileAvatar').addEventListener('click', () => window.showPage && window.showPage('profile'));
    $('#createUserForm').addEventListener('submit', createUser);
    $('#usersTableBody').addEventListener('change', handleUserTable);
    $('#usersTableBody').addEventListener('click', handleUserTable);
    document.querySelectorAll('[data-page="users"]').forEach(link => link.addEventListener('click', () => loadUsers()));
    try {
      const result = await api('/api/auth/me');
      if (result.authenticated) applyUser(result.user, result.permissions);
      else showLogin();
    } catch (error) {
      showLogin();
      setMessage('loginMessage', 'Cannot connect to the Stockroom server. Start the application using npm start.');
    }
  }
  document.addEventListener('DOMContentLoaded', initialize);
})();
