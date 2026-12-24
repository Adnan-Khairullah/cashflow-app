/**
 * Dashboard — Role-based rendering and navigation
 */

const Dashboard = {
  user: null,
  currentSection: 'overview',

  // ─── Initialization ──────────────────────────────────────────────────────

  async init() {
    try {
      const data = await API.get('/api/auth/me');
      if (!data || !data.user) {
        window.location.href = '/';
        return;
      }
      if (data.must_change_password) {
        window.location.href = '/password';
        return;
      }
      Dashboard.user = data.user;
      Dashboard.user.balance = data.balance || 0;

      Dashboard.renderSidebar();
      Dashboard.renderUserInfo();
      Dashboard.navigateTo('overview');
      Dashboard.initMobileMenu();
      Bills.init();
    } catch {
      window.location.href = '/';
    }
  },

  // ─── Sidebar Navigation ──────────────────────────────────────────────────

  renderSidebar() {
    const nav = document.getElementById('sidebarNav');
    const role = Dashboard.user.role;
    let items = [];

    // "tab" is the short name in the phone's bottom bar; items without one are in the menu only
    if (role === 'laborer') {
      items = [
        { section: 'overview', icon: 'home', label: 'Home', tab: 'Home' },
        { section: 'upload', icon: 'camera', label: 'Upload bill', tab: 'Upload bill' },
        { section: 'bills', icon: 'bills', label: 'My bills', tab: 'My bills' },
        { section: 'transactions', icon: 'money', label: 'Transactions', tab: 'Money' },
      ];
    } else if (role === 'contractor') {
      items = [
        { section: 'overview', icon: 'home', label: 'Home', tab: 'Home' },
        { section: 'bills', icon: 'check', label: 'Review bills', tab: 'Review', badge: true },
        { section: 'laborers', icon: 'people', label: 'My laborers', tab: 'Laborers' },
        { section: 'transactions', icon: 'money', label: 'Transactions', tab: 'Money' },
      ];
    } else if (role === 'admin') {
      items = [
        { section: 'overview', icon: 'home', label: 'Home', tab: 'Home' },
        { section: 'bills', icon: 'check', label: 'Approve bills', tab: 'Approve', badge: true },
        { section: 'allbills', icon: 'bills', label: 'All bills', tab: 'All bills' },
        { section: 'summary', icon: 'chart', label: 'Expense summary', tab: 'Summary' },
        { section: 'contractors', icon: 'company', label: 'Contractors' },
        { section: 'laborers', icon: 'people', label: 'Laborers' },
        { section: 'users', icon: 'account', label: 'Users', tab: 'Users' },
        { section: 'adduser', icon: 'addUser', label: 'Add user' },
        { section: 'transactions', icon: 'money', label: 'Transactions' },
      ];
    }

    const renderItem = (item, className, label) => `
      <button type="button" class="${className}" data-section="${item.section}">
        ${icon(item.icon, 'nav-item-icon')}
        <span>${label}</span>
        ${item.badge ? '<span class="nav-item-badge" hidden></span>' : ''}
      </button>
    `;
    const tabBar = document.getElementById('tabBar');
    nav.innerHTML = items.map(item => renderItem(item, 'nav-item', item.label)).join('');
    tabBar.innerHTML = items.filter(item => item.tab).map(item => renderItem(item, 'tab-item', item.tab)).join('');

    // Click handlers
    document.querySelectorAll('[data-section]').forEach(el => {
      el.addEventListener('click', () => {
        Dashboard.navigateTo(el.dataset.section);
        // Close mobile menu
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('sidebarOverlay').classList.remove('visible');
      });
    });

    // Load badge counts
    Dashboard.updateBadges();
  },

  async updateBadges() {
    try {
      const data = await API.get('/api/bills/stats/summary');
      if (!data) return;

      const waiting = data.pending_reviews || data.pending_approvals || 0;
      document.querySelectorAll('.nav-item-badge').forEach(badge => {
        badge.textContent = waiting;
        badge.hidden = waiting === 0;
      });
    } catch {}
  },

  renderUserInfo() {
    const initials = Dashboard.user.full_name
      .split(' ')
      .map(w => w[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    document.getElementById('userAvatar').textContent = initials;
    document.getElementById('userName').textContent = Dashboard.user.full_name;

    const roleLabels = { admin: 'Super Admin', contractor: 'Contractor', laborer: 'Laborer' };
    document.getElementById('userRole').textContent = roleLabels[Dashboard.user.role] || Dashboard.user.role;

    // Logout
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      await API.post('/api/auth/logout', {});
      window.location.href = '/';
    });
  },

  // ─── Navigation ──────────────────────────────────────────────────────────

  async navigateTo(section) {
    Dashboard.currentSection = section;

    // Update active nav item
    document.querySelectorAll('[data-section]').forEach(el => {
      el.classList.toggle('active', el.dataset.section === section);
    });

    const content = document.getElementById('pageContent');
    content.innerHTML = `
      <div class="empty-state" style="padding: var(--space-8);">
        <div class="spinner" style="border-color: var(--color-gray-300); border-top-color: var(--color-primary); width:32px; height:32px; margin: 0 auto var(--space-4);"></div>
        <div class="empty-state-text" style="font-size: var(--font-size-sm);">Loading...</div>
      </div>
    `;

    try {
      await Dashboard.renderSection(section, content);
      Dashboard.labelTables(content);
      window.scrollTo(0, 0);
    } catch (err) {
      content.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-text">Error loading content</div>
          <div class="empty-state-hint">${escapeHtml(err.message)}</div>
        </div>
      `;
    }
  },

  async renderSection(section, container) {
    const role = Dashboard.user.role;

    switch (section) {
      case 'overview':
        await Dashboard.renderOverview(container);
        break;
      case 'upload':
        Dashboard.renderUpload(container);
        break;
      case 'bills':
        await Dashboard.renderBills(container);
        break;
      case 'allbills':
        await Dashboard.renderAllBills(container);
        break;
      case 'laborers':
        await Dashboard.renderLaborers(container);
        break;
      case 'contractors':
        await Dashboard.renderContractors(container);
        break;
      case 'users':
        await Dashboard.renderUsers(container);
        break;
      case 'summary':
        await Summary.render(container);
        break;
      case 'adduser':
        await Dashboard.renderAddUser(container);
        break;
      case 'transactions':
        await Dashboard.renderTransactions(container);
        break;
    }
  },

  // On phones each table row becomes a block, so every cell needs its column name
  labelTables(root) {
    root.querySelectorAll('.data-table').forEach(table => {
      const labels = [...table.querySelectorAll('th')].map(th => th.textContent);
      table.querySelectorAll('tbody tr').forEach(row => {
        [...row.cells].forEach((cell, i) => {
          cell.dataset.label = labels[i];
          cell.classList.toggle('is-empty', !cell.textContent.trim());
        });
      });
    });
  },

  refreshCurrentSection() {
    Dashboard.updateBadges();
    Dashboard.navigateTo(Dashboard.currentSection);
  },

  // ─── Overview / Dashboard ────────────────────────────────────────────────

  async renderOverview(container) {
    const stats = await API.get('/api/bills/stats/summary');
    const role = Dashboard.user.role;

    let header = '';
    let statsHtml = '';

    if (role === 'laborer') {
      header = `
        <div class="page-header">
          <h1 class="page-title">Welcome, ${escapeHtml(Dashboard.user.full_name.split(' ')[0])}</h1>
          <p class="page-subtitle">Your contractor: ${escapeHtml(Dashboard.user.contractor_name || 'not set')}</p>
        </div>
      `;
      statsHtml = `
        <div class="stats-grid">
          <div class="stat-card green">
            <div class="stat-card-header">
              <span class="stat-card-label">Current Balance</span>
            </div>
            <div class="stat-card-value">${formatCurrency(stats.balance || 0)}</div>
          </div>
          <div class="stat-card orange">
            <div class="stat-card-header">
              <span class="stat-card-label">Pending Bills</span>
            </div>
            <div class="stat-card-value">${stats.pending_bills || 0}</div>
          </div>
          <div class="stat-card green">
            <div class="stat-card-header">
              <span class="stat-card-label">Approved Bills</span>
            </div>
            <div class="stat-card-value">${stats.approved_bills || 0}</div>
          </div>
          <div class="stat-card blue">
            <div class="stat-card-header">
              <span class="stat-card-label">Total Bills</span>
            </div>
            <div class="stat-card-value">${stats.total_bills || 0}</div>
          </div>
        </div>
      `;
    } else if (role === 'contractor') {
      header = `
        <div class="page-header">
          <h1 class="page-title">Contractor Dashboard</h1>
          <p class="page-subtitle">${escapeHtml(Dashboard.user.company_name || Dashboard.user.full_name)} · ${escapeHtml(Dashboard.user.user_id)}</p>
        </div>
      `;
      statsHtml = `
        <div class="stats-grid">
          <div class="stat-card orange">
            <div class="stat-card-header">
              <span class="stat-card-label">Pending Reviews</span>
            </div>
            <div class="stat-card-value">${stats.pending_reviews || 0}</div>
          </div>
          <div class="stat-card green">
            <div class="stat-card-header">
              <span class="stat-card-label">Approved Today</span>
            </div>
            <div class="stat-card-value">${stats.approved_today || 0}</div>
          </div>
          <div class="stat-card red">
            <div class="stat-card-header">
              <span class="stat-card-label">Rejected Bills</span>
            </div>
            <div class="stat-card-value">${stats.rejected_bills || 0}</div>
          </div>
          <div class="stat-card blue">
            <div class="stat-card-header">
              <span class="stat-card-label">Active Laborers</span>
            </div>
            <div class="stat-card-value">${stats.active_laborers || 0}</div>
          </div>
        </div>
      `;
    } else if (role === 'admin') {
      header = `
        <div class="page-header">
          <h1 class="page-title">Admin Dashboard</h1>
          <p class="page-subtitle">Company-wide cash flow overview</p>
        </div>
      `;
      statsHtml = `
        <div class="stats-grid">
          <div class="stat-card orange">
            <div class="stat-card-header">
              <span class="stat-card-label">Pending Approvals</span>
            </div>
            <div class="stat-card-value">${stats.pending_approvals || 0}</div>
          </div>
          <div class="stat-card green">
            <div class="stat-card-header">
              <span class="stat-card-label">Today's Expenses</span>
            </div>
            <div class="stat-card-value">${formatCurrency(stats.today_expenses || 0)}</div>
          </div>
          <div class="stat-card blue">
            <div class="stat-card-header">
              <span class="stat-card-label">Monthly Expenses</span>
            </div>
            <div class="stat-card-value">${formatCurrency(stats.month_expenses || 0)}</div>
          </div>
          <div class="stat-card blue">
            <div class="stat-card-header">
              <span class="stat-card-label">Contractors</span>
            </div>
            <div class="stat-card-value">${stats.active_contractors || 0}</div>
          </div>
          <div class="stat-card orange">
            <div class="stat-card-header">
              <span class="stat-card-label">Laborers</span>
            </div>
            <div class="stat-card-value">${stats.active_laborers || 0}</div>
          </div>
        </div>
      `;
    }

    // Get recent bills for overview
    const billsData = await API.get('/api/bills');
    const recentBills = (billsData.bills || []).slice(0, 5);

    const uploadButton = role === 'laborer'
      ? `<button class="btn btn-primary btn-block home-action" onclick="Dashboard.navigateTo('upload')">${icon('camera')} Upload a bill</button>`
      : '';
    container.innerHTML = header + uploadButton + statsHtml;

    if (recentBills.length > 0) {
      container.innerHTML += `
        <div style="margin-top: var(--space-4);">
          ${Bills.renderBillsList(recentBills, role)}
        </div>
      `;
    }
  },

  // ─── Upload Section (Laborer) ────────────────────────────────────────────

  renderUpload(container) {
    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Upload Bill</h1>
        <p class="page-subtitle">Your contractor gets it as soon as you send it</p>
      </div>
      ${Bills.renderUploadForm()}
    `;
    Bills.initUploadForm();
  },

  // ─── Bills Section ──────────────────────────────────────────────────────

  async renderBills(container) {
    const role = Dashboard.user.role;
    let statusFilter = '';
    let title = 'Bills';
    let subtitle = '';

    if (role === 'laborer') {
      title = 'My Bills';
      subtitle = 'All bills you have submitted';
    } else if (role === 'contractor') {
      statusFilter = '?status=pending_contractor';
      title = 'Pending Reviews';
      subtitle = 'Bills awaiting your review';
    } else if (role === 'admin') {
      statusFilter = '?status=pending_admin';
      title = 'Pending Approvals';
      subtitle = 'Contractor-approved bills awaiting your final approval';
    }

    const data = await API.get(`/api/bills${statusFilter}`);

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">${title}</h1>
        <p class="page-subtitle">${subtitle}</p>
      </div>
      ${Bills.renderBillsList(data.bills || [], role)}
    `;
  },

  // ─── All Bills (Admin) ──────────────────────────────────────────────────

  async renderAllBills(container) {
    const data = await API.get('/api/bills');

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">All Bills</h1>
        <p class="page-subtitle">The 500 most recent bills across all contractors</p>
      </div>
      ${Bills.renderBillsList(data.bills || [], 'admin')}
    `;
  },

  // ─── Laborers List ──────────────────────────────────────────────────────

  async renderLaborers(container) {
    const data = await API.get('/api/users/laborers');
    const laborers = data.laborers || [];

    let rows = '';
    if (laborers.length === 0) {
      rows = `
        <div class="empty-state">
          <div class="empty-state-text">No laborers found</div>
        </div>
      `;
    } else {
      const showContractor = Dashboard.user.role === 'admin';
      rows = `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Laborers (${laborers.length})</h3>
          </div>
          <div class="card-body-flush" style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Username</th>
                  ${showContractor ? '<th>Contractor</th>' : ''}
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                ${laborers.map(l => `
                  <tr>
                    <td><strong>${escapeHtml(l.user_id)}</strong></td>
                    <td>${escapeHtml(l.full_name)}</td>
                    <td>${escapeHtml(l.username)}</td>
                    ${showContractor ? `<td>${escapeHtml(l.contractor_name || '—')}</td>` : ''}
                    <td><strong>${formatCurrency(l.current_balance || 0)}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">${Dashboard.user.role === 'admin' ? 'All Laborers' : 'My Laborers'}</h1>
        <p class="page-subtitle">${Dashboard.user.role === 'admin' ? 'All registered laborers' : 'Laborers assigned to you'}</p>
      </div>
      ${rows}
    `;
  },

  // ─── Contractors List (Admin) ────────────────────────────────────────────

  async renderContractors(container) {
    const data = await API.get('/api/users/contractors');
    const contractors = data.contractors || [];

    let rows = '';
    if (contractors.length === 0) {
      rows = `
        <div class="empty-state">
          <div class="empty-state-text">No contractors found</div>
        </div>
      `;
    } else {
      rows = `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Contractors (${contractors.length})</h3>
          </div>
          <div class="card-body-flush" style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Company</th>
                  <th>Laborers</th>
                </tr>
              </thead>
              <tbody>
                ${contractors.map(c => `
                  <tr>
                    <td><strong>${escapeHtml(c.user_id)}</strong></td>
                    <td>${escapeHtml(c.full_name)}</td>
                    <td>${escapeHtml(c.company_name || '—')}</td>
                    <td>${c.laborer_count}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Contractors</h1>
        <p class="page-subtitle">All registered contractors and their teams</p>
      </div>
      ${rows}
    `;
  },

  // ─── Users (Admin) ─────────────────────────────────────────────────────

  async renderUsers(container) {
    container.innerHTML = `
      <div class="page-header page-header-row">
        <div>
          <h1 class="page-title">Users</h1>
          <p class="page-subtitle">Reset passwords, or turn accounts off and on</p>
        </div>
        <button class="btn btn-primary" onclick="Dashboard.navigateTo('adduser')">${icon('addUser')} Add user</button>
      </div>
      <div id="usersTable"></div>
    `;
    await Dashboard.loadUsersTable();
  },

  // ─── Add user (Admin) ──────────────────────────────────────────────────

  async renderAddUser(container) {
    const { contractors } = await API.get('/api/users/contractors');
    const active = contractors.filter(c => c.active);

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Add user</h1>
        <p class="page-subtitle">They'll choose their own password the first time they sign in</p>
      </div>
      <div class="card narrow">
        <form class="card-body" id="addUserForm" autocomplete="off">
          <fieldset class="choices">
            <legend class="form-label">Who are you adding?</legend>
            <label class="choice">
              <input type="radio" name="role" value="laborer" ${active.length ? 'checked' : 'disabled'}>
              <span><strong>Laborer</strong>Sends bills</span>
            </label>
            <label class="choice">
              <input type="radio" name="role" value="contractor" ${active.length ? '' : 'checked'}>
              <span><strong>Contractor</strong>Checks bills</span>
            </label>
          </fieldset>
          ${active.length ? '' : '<p class="form-hint">Add a contractor first. Every laborer needs one.</p>'}

          <div class="form-group">
            <label class="form-label" for="newFullName">Full name</label>
            <input type="text" class="form-input" id="newFullName" autocapitalize="words" required>
          </div>
          <div class="form-group" id="contractorGroup">
            <label class="form-label" for="newContractor">Their contractor</label>
            <select class="form-input" id="newContractor">
              <option value="">Choose a contractor</option>
              ${active.map(c => `<option value="${escapeHtml(c.user_id)}">${escapeHtml(c.full_name)}${c.company_name ? `, ${escapeHtml(c.company_name)}` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="form-group" id="companyGroup">
            <label class="form-label" for="newCompany">Company name</label>
            <input type="text" class="form-input" id="newCompany">
          </div>
          <div class="form-group">
            <label class="form-label" for="newPhone">Phone (optional)</label>
            <input type="tel" class="form-input" id="newPhone">
          </div>
          <div class="form-group">
            <label class="form-label" for="newUsername">Username</label>
            <input type="text" class="form-input" id="newUsername" autocapitalize="none" spellcheck="false" required>
            <p class="form-hint">Small letters and no spaces, so it's easy to type</p>
          </div>
          <div class="form-group">
            <label class="form-label" for="newTempPassword">Temporary password</label>
            <input type="text" class="form-input" id="newTempPassword" minlength="8" autocapitalize="none" spellcheck="false" required>
          </div>

          <div class="form-error" id="addUserError" role="alert"><span id="addUserErrorText"></span></div>
          <button type="submit" class="btn btn-primary btn-block" id="addUserBtn">Add user</button>
        </form>
      </div>
    `;

    const field = id => document.getElementById(id);
    const form = field('addUserForm');
    const usernameInput = field('newUsername');
    const button = field('addUserBtn');

    field('newTempPassword').value = Dashboard.makeTemporaryPassword();
    usernameInput.addEventListener('input', () => {
      usernameInput.value = usernameInput.value.toLowerCase().replace(/\s/g, '');
    });

    const showRoleFields = () => {
      const isLaborer = form.role.value === 'laborer';
      field('contractorGroup').hidden = !isLaborer;
      field('companyGroup').hidden = isLaborer;
      field('newContractor').required = isLaborer;
      field('newCompany').required = !isLaborer;
    };
    form.role.forEach(radio => radio.addEventListener('change', showRoleFields));
    showRoleFields();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      field('addUserError').classList.remove('visible');
      button.disabled = true;
      button.textContent = 'Adding...';
      const role = form.role.value;
      const password = field('newTempPassword').value.trim();
      try {
        const data = await API.post('/api/users/create', {
          role,
          password,
          full_name: field('newFullName').value.trim(),
          phone: field('newPhone').value.trim(),
          username: usernameInput.value,
          company_name: role === 'contractor' ? field('newCompany').value.trim() : '',
          contractor_id: role === 'laborer' ? field('newContractor').value : null,
        });
        if (data) Dashboard.renderUserAdded(container, data.user, password);
      } catch (err) {
        field('addUserErrorText').textContent = err.message;
        field('addUserError').classList.add('visible');
        button.disabled = false;
        button.textContent = 'Add user';
      }
    });
  },

  // Eight digits: easy to read out and type on a phone. It only works until first sign-in.
  makeTemporaryPassword() {
    return [...crypto.getRandomValues(new Uint32Array(8))].map(n => n % 10).join('');
  },

  renderUserAdded(container, user, password) {
    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">${escapeHtml(user.full_name)} can sign in now</h1>
        <p class="page-subtitle">Send them these details. The password won't be shown again.</p>
      </div>
      <div class="card narrow">
        <div class="card-body">
          <dl class="sign-in-details">
            <div><dt>Website</dt><dd>${escapeHtml(window.location.origin)}</dd></div>
            <div><dt>Username</dt><dd>${escapeHtml(user.username)}</dd></div>
            <div><dt>Temporary password</dt><dd>${escapeHtml(password)}</dd></div>
          </dl>
          <button class="btn btn-primary btn-block" id="copyDetailsBtn">Copy details</button>
          <button class="btn btn-outline btn-block" id="addAnotherBtn">Add another user</button>
        </div>
      </div>
    `;
    document.getElementById('copyDetailsBtn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(
          `CashFlow sign-in\n${window.location.origin}\nUsername: ${user.username}\nTemporary password: ${password}`);
        showToast('Details copied', 'success');
      } catch {
        showToast('Could not copy. Please write the details down.', 'error');
      }
    });
    document.getElementById('addAnotherBtn').addEventListener('click', () => Dashboard.navigateTo('adduser'));
    window.scrollTo(0, 0);
  },

  async loadUsersTable() {
    const tableContainer = document.getElementById('usersTable');
    if (!tableContainer) return;

    let users;
    try {
      const data = await API.get('/api/users/all');
      users = data.users || [];
    } catch {
      tableContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-text">Failed to load users</div>
        </div>
      `;
      return;
    }

    if (users.length === 0) {
      tableContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-text">No users yet</div>
        </div>
      `;
      return;
    }

    const roleLabels = { contractor: 'Contractor', laborer: 'Laborer' };

    tableContainer.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">All Users (${users.length})</h3>
        </div>
        <div class="card-body-flush" style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Username</th>
                <th>Role</th>
                <th>Status</th>
                <th>Phone</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${users.map(u => `
                <tr>
                  <td><strong>${escapeHtml(u.user_id)}</strong></td>
                  <td>${escapeHtml(u.full_name)}</td>
                  <td>${escapeHtml(u.username)}</td>
                  <td><span class="role-badge role-${u.role}">${roleLabels[u.role] || u.role}</span></td>
                  <td><span class="status-badge ${u.active ? 'status-approved' : 'status-cancelled'}">${u.active ? 'Active' : 'Inactive'}</span></td>
                  <td>${escapeHtml(u.phone || '—')}</td>
                  <td>
                    <div class="action-btn-group">
                      <button class="btn btn-outline btn-xs reset-pwd-btn" data-userid="${escapeHtml(u.user_id)}" data-name="${escapeHtml(u.full_name)}" data-username="${escapeHtml(u.username)}">Reset Password</button>
                      ${u.active
                        ? `<button class="btn btn-danger btn-xs deactivate-user-btn" data-userid="${escapeHtml(u.user_id)}" data-name="${escapeHtml(u.full_name)}" data-role="${u.role}">Deactivate</button>`
                        : `<button class="btn btn-success btn-xs reactivate-user-btn" data-userid="${escapeHtml(u.user_id)}" data-name="${escapeHtml(u.full_name)}">Reactivate</button>`}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    Dashboard.labelTables(tableContainer);

    // ─── Reset Password handlers ──────────────────────────────────────
    document.querySelectorAll('.reset-pwd-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const userId = btn.dataset.userid;
        const userName = btn.dataset.name;
        const username = btn.dataset.username;
        Dashboard.showResetPwdModal(userId, userName, username);
      });
    });

    // ─── Deactivate / reactivate handlers ─────────────────────────────
    document.querySelectorAll('.deactivate-user-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        Dashboard.showDeactivateUserModal(btn.dataset.userid, btn.dataset.name, btn.dataset.role);
      });
    });

    document.querySelectorAll('.reactivate-user-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await API.patch(`/api/users/${btn.dataset.userid}/active`, { active: true });
          showToast(`Reactivated ${btn.dataset.name}`, 'success');
          Dashboard.loadUsersTable();
        } catch (err) {
          showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });
  },

  // ─── Reset Password Modal ─────────────────────────────────────────────

  showResetPwdModal(userId, userName, username) {
    document.getElementById('resetPwdUser').textContent = `${userName} (${username}, ${userId})`;
    document.getElementById('resetPwdInput').value = '';
    document.getElementById('resetPwdError').style.display = 'none';
    document.getElementById('resetPwdModal').classList.add('visible');

    const confirmBtn = document.getElementById('resetPwdConfirmBtn');
    const cancelBtn = document.getElementById('resetPwdCancelBtn');
    const closeBtn = document.getElementById('resetPwdModalClose');
    const input = document.getElementById('resetPwdInput');
    const errorDiv = document.getElementById('resetPwdError');
    const errorText = document.getElementById('resetPwdErrorText');

    const cleanup = () => {
      document.getElementById('resetPwdModal').classList.remove('visible');
      confirmBtn.onclick = null;
      cancelBtn.onclick = null;
      closeBtn.onclick = null;
    };

    confirmBtn.onclick = async () => {
      const password = input.value.trim();
      if (!password || password.length < 8) {
        errorText.textContent = 'Password must be at least 8 characters';
        errorDiv.style.display = 'flex';
        return;
      }
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Resetting...';
      try {
        await API.post(`/api/users/${userId}/reset-password`, { password });
        showToast(`Password reset for ${userName}`, 'success');
        cleanup();
      } catch (err) {
        errorText.textContent = err.message;
        errorDiv.style.display = 'flex';
      } finally {
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Reset Password';
      }
    };

    cancelBtn.onclick = cleanup;
    closeBtn.onclick = cleanup;
    input.focus();
  },

  // ─── Deactivate User Modal ────────────────────────────────────────────────

  showDeactivateUserModal(userId, userName, userRole) {
    document.getElementById('deactivateUserInfo').textContent = `${userName} (${userId}) — ${userRole}`;
    document.getElementById('deactivateUserError').style.display = 'none';
    document.getElementById('deactivateUserModal').classList.add('visible');

    const confirmBtn = document.getElementById('deactivateUserConfirmBtn');
    const cancelBtn = document.getElementById('deactivateUserCancelBtn');
    const closeBtn = document.getElementById('deactivateUserModalClose');
    const errorDiv = document.getElementById('deactivateUserError');
    const errorText = document.getElementById('deactivateUserErrorText');

    const cleanup = () => {
      document.getElementById('deactivateUserModal').classList.remove('visible');
      confirmBtn.onclick = null;
      cancelBtn.onclick = null;
      closeBtn.onclick = null;
    };

    confirmBtn.onclick = async () => {
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Deactivating...';
      try {
        await API.patch(`/api/users/${userId}/active`, { active: false });
        showToast(`Deactivated ${userName}`, 'success');
        // Refresh the users table
        Dashboard.loadUsersTable();
        cleanup();
      } catch (err) {
        errorText.textContent = err.message;
        errorDiv.style.display = 'flex';
      } finally {
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Deactivate';
      }
    };

    cancelBtn.onclick = cleanup;
    closeBtn.onclick = cleanup;
  },

  // ─── Transactions ────────────────────────────────────────────────────────

  async renderTransactions(container) {
    const data = await API.get('/api/users/transactions');
    const transactions = data.transactions || [];

    let rows = '';
    if (transactions.length === 0) {
      rows = `
        <div class="empty-state">
          <div class="empty-state-text">No transactions yet</div>
          <div class="empty-state-hint">Transactions appear when bills are approved</div>
        </div>
      `;
    } else {
      rows = `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Transaction History</h3>
          </div>
          <div class="card-body-flush" style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Bill #</th>
                  ${Dashboard.user.role !== 'laborer' ? '<th>User</th>' : ''}
                  <th>Amount</th>
                  <th>Type</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                ${transactions.map(t => `
                  <tr>
                    <td>${formatDateTime(t.created_at)}</td>
                    <td><strong>${escapeHtml(t.bill_number || '—')}</strong></td>
                    ${Dashboard.user.role !== 'laborer' ? `<td>${escapeHtml(t.user_name || '—')}</td>` : ''}
                    <td><strong>${formatCurrency(t.amount)}</strong></td>
                    <td><span class="status-badge ${t.type === 'credit' ? 'status-approved' : 'status-pending_admin'}">${t.type}</span></td>
                    <td>${escapeHtml(t.description || '—')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Transactions</h1>
        <p class="page-subtitle">Payment and credit history</p>
      </div>
      ${rows}
    `;
  },

  // ─── Mobile Menu ─────────────────────────────────────────────────────────

  initMobileMenu() {
    const menuBtn = document.getElementById('mobileMenuBtn');
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');

    if (menuBtn) {
      menuBtn.addEventListener('click', () => {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('visible');
      });
    }

    if (overlay) {
      overlay.addEventListener('click', () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('visible');
      });
    }
  },
};

// ─── Boot ──────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  Dashboard.init();
});
