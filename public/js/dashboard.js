/**
 * Dashboard — Role-based rendering and navigation
 */

const Dashboard = {
  user: null,
  currentSection: null,

  // ─── Initialization ──────────────────────────────────────────────────────

  async init() {
    let data;
    try {
      data = await API.get('/api/auth/me');
    } catch (err) {
      // Still signed in, there is just no signal
      Dashboard.showLoadError(document.getElementById('pageContent'), err, Dashboard.init);
      return;
    }
    if (!data || !data.user) {
      window.location.href = '/';
      return;
    }
    if (data.must_change_password) {
      window.location.href = '/password';
      return;
    }
    Dashboard.user = data.user;

    Dashboard.renderSidebar();
    Dashboard.renderUserInfo();
    Dashboard.navigateTo(Dashboard.sectionFromUrl(), { addToHistory: false });
    Dashboard.initMobileMenu();
    Dashboard.initBackButton();
    Bills.init();
  },

  // ─── Sidebar Navigation ──────────────────────────────────────────────────

  renderSidebar() {
    const nav = document.getElementById('sidebarNav');
    const role = Dashboard.user.role;
    let items = [];

    // "tab" is the short name in the phone's bottom bar; items without one are in the menu only
    if (role === 'laborer') {
      items = [
        { section: 'overview', icon: 'home', label: t('Home'), tab: t('Home') },
        { section: 'upload', icon: 'camera', label: t('Upload bill'), tab: t('Upload bill') },
        { section: 'bills', icon: 'bills', label: t('My bills'), tab: t('My bills') },
        { section: 'transactions', icon: 'money', label: t('Transactions'), tab: t('Money') },
      ];
    } else if (role === 'contractor') {
      items = [
        { section: 'overview', icon: 'home', label: t('Home'), tab: t('Home') },
        { section: 'bills', icon: 'check', label: t('Review bills'), tab: t('Review'), badge: true },
        { section: 'laborers', icon: 'people', label: t('My laborers'), tab: t('Laborers') },
        { section: 'transactions', icon: 'money', label: t('Transactions'), tab: t('Money') },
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
    tabBar.innerHTML = '<span class="tab-glider" hidden></span>'
      + items.filter(item => item.tab).map(item => renderItem(item, 'tab-item', item.tab)).join('');
    // Also runs when the bar first shows, for example when a tablet is turned
    new ResizeObserver(() => Dashboard.moveTabGlider(false)).observe(tabBar);

    // Click handlers
    document.querySelectorAll('[data-section]').forEach(el => {
      el.addEventListener('click', () => {
        Dashboard.navigateTo(el.dataset.section);
        // Close mobile menu
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('sidebarOverlay').classList.remove('visible');
      });
    });

    // Load badge counts; the home page brings its own
    if (Dashboard.sectionFromUrl() !== 'overview') Dashboard.updateBadges();
  },

  // The address ends in #section, so Back, Forward and refresh keep your place
  sectionFromUrl() {
    const section = window.location.hash.slice(1);
    const allowed = [...document.querySelectorAll('[data-section]')].some(el => el.dataset.section === section);
    return allowed ? section : 'overview';
  },

  initBackButton() {
    window.addEventListener('popstate', () => {
      // Back first closes an open photo, dialog or menu, and stays on the page
      if (Dashboard.closeOpenLayer()) {
        history.pushState(null, '', `#${Dashboard.currentSection}`);
        return;
      }
      Dashboard.navigateTo(Dashboard.sectionFromUrl(), { addToHistory: false });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') Dashboard.closeOpenLayer();
    });
  },

  closeOpenLayer() {
    const layer = document.querySelector('.modal-overlay.visible, .lightbox.visible, .sidebar.open');
    layer?.classList.remove('visible', 'open');
    document.getElementById('sidebarOverlay').classList.remove('visible');
    return Boolean(layer);
  },

  async updateBadges(stats) {
    try {
      const data = stats || await API.get('/api/bills/stats/summary');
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

    const roleLabels = { admin: 'Super Admin', contractor: t('Contractor'), laborer: t('Laborer') };
    document.getElementById('userRole').textContent = roleLabels[Dashboard.user.role] || Dashboard.user.role;

    // Logout
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      try {
        await API.post('/api/auth/logout', {});
        window.location.href = '/';
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  },

  // ─── Navigation ──────────────────────────────────────────────────────────

  async navigateTo(section, { addToHistory = true, quiet = false } = {}) {
    if (addToHistory && section !== Dashboard.currentSection) history.pushState(null, '', `#${section}`);
    Dashboard.currentSection = section;

    // Update active nav item
    document.querySelectorAll('[data-section]').forEach(el => {
      el.classList.toggle('active', el.dataset.section === section);
    });
    Dashboard.moveTabGlider(true);

    // Each visit gets its own element, so a slow page can't replace a newer one
    const page = document.getElementById('pageContent');
    const content = document.createElement('div');
    content.hidden = true;

    // What shows until it is ready: on a quiet refresh, the page already there
    let placeholder = quiet ? page.querySelector(':scope > :not([hidden]):not(.fade-out)') : null;
    if (placeholder) {
      // It stays where it is, so it doesn't fade in again. The new page goes first
      // so that id lookups find it.
      [...page.children].forEach(child => { if (child !== placeholder) child.remove(); });
      placeholder.inert = true; // nothing in the old page can be pressed twice
      page.prepend(content);
    } else {
      placeholder = Dashboard.renderSkeleton(section);
      if (!placeholder) {
        placeholder = document.createElement('div');
        placeholder.dataset.spinner = '';
        placeholder.innerHTML = `
          <div class="empty-state" style="padding: var(--space-8);">
            <div class="spinner" style="border-color: var(--color-gray-300); border-top-color: var(--color-primary); width:32px; height:32px; margin: 0 auto var(--space-4);"></div>
            <div class="empty-state-text" style="font-size: var(--font-size-sm);">${t('Loading...')}</div>
          </div>
        `;
      }
      page.replaceChildren(content, placeholder);
    }

    try {
      await Dashboard.renderSection(section, content);
      Dashboard.labelTables(content);
    } catch (err) {
      Dashboard.showLoadError(content, err, () => Dashboard.refreshCurrentSection({ quiet: false }));
    }
    if (!content.isConnected) return;
    content.hidden = false; // starts its fade in
    if (!quiet) window.scrollTo(0, 0);

    // A spinner isn't worth fading, and instant pages never show it
    if ('spinner' in placeholder.dataset) {
      placeholder.remove();
      return;
    }
    placeholder.addEventListener('animationend', e => {
      if (e.target === placeholder) placeholder.remove(); // not one bubbling up from inside
    });
    placeholder.classList.add('fade-out');
  },

  // Puts the pill behind the current tab's icon. Pages that are only in the menu have no tab.
  moveTabGlider(slide) {
    const bar = document.getElementById('tabBar');
    const glider = bar.querySelector('.tab-glider');
    const icon = bar.querySelector('.tab-item.active svg');
    const wasHidden = glider.hidden;
    glider.hidden = !icon;
    if (!icon) return;

    const from = glider.getBoundingClientRect();
    const to = icon.getBoundingClientRect();
    const box = bar.getBoundingClientRect();
    glider.classList.toggle('to-right', slide && !wasHidden && to.left > from.left);
    glider.classList.toggle('to-left', slide && !wasHidden && to.left < from.left);
    glider.style.left = `${to.left - box.left}px`;
    glider.style.right = `${box.right - to.right}px`;
    glider.style.top = `${to.top - box.top}px`;
    glider.style.height = `${to.height}px`;
  },

  // Grey placeholders for the pages with bill lists. They use the real markup with
  // made-up bills, so they are the same size as what replaces them.
  renderSkeleton(section) {
    if (!['overview', 'bills', 'allbills'].includes(section)) return null;
    const role = Dashboard.user.role;
    const all = section === 'allbills';
    const bill = {
      bill_number: 'BILL0001', upload_timestamp: new Date().toISOString(), amount: 1000,
      laborer_name: 'Laborer name', contractor_name: 'Contractor name',
      status: all ? 'approved' : role === 'admin' ? 'pending_admin' : 'pending_contractor',
      has_photo: !all, photo_deleted: all,
    };
    const cards = `<div class="stats-grid">${`
      <div class="stat-card">
        <div class="stat-card-header"><span class="stat-card-label">${role === 'admin' ? 'Pending Approvals' : 'Total bills'}</span></div>
        <div class="stat-card-value">1000</div>
      </div>`.repeat(role === 'admin' ? 5 : 4)}</div>`;
    const filter = `<div class="card summary-form">${`
      <div class="form-group"><span class="form-label">Search</span><div class="form-input">&nbsp;</div></div>`.repeat(2)}</div>`;

    const skeleton = document.createElement('div');
    skeleton.className = 'skeleton';
    skeleton.setAttribute('role', 'status');
    skeleton.setAttribute('aria-label', t('Loading...'));
    skeleton.innerHTML = `
      <div inert>
        <div class="page-header">
          <h1 class="page-title">Page title</h1>
          <p class="page-subtitle">${role === 'admin' && section === 'bills' ? 'Contractor-approved bills awaiting your final approval' : 'What this page is for'}</p>
        </div>
        ${section === 'overview' && role === 'laborer' ? '<div class="btn btn-block home-action">&nbsp;</div>' : ''}
        ${section === 'overview' ? cards : all ? filter : ''}
        ${Bills.renderBillsList([bill, bill, bill], role)}
      </div>
    `;
    Dashboard.labelTables(skeleton);
    return skeleton;
  },

  showLoadError(container, err, retry) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-text">${t('This page could not be loaded')}</div>
        <div class="empty-state-hint">${escapeHtml(err.message)}</div>
        <button type="button" class="btn btn-primary">${t('Try again')}</button>
      </div>
    `;
    container.querySelector('button').addEventListener('click', retry);
  },

  async renderSection(section, container) {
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

  // The page stays visible until the new one is ready
  refreshCurrentSection({ quiet = true } = {}) {
    if (Dashboard.currentSection !== 'overview') Dashboard.updateBadges();
    Dashboard.navigateTo(Dashboard.currentSection, { quiet });
  },

  // ─── Overview / Dashboard ────────────────────────────────────────────────

  async renderOverview(container) {
    const [stats, billsData] = await Promise.all([
      API.get('/api/bills/stats/summary'),
      API.get('/api/bills?limit=5'),
    ]);
    Dashboard.updateBadges(stats);
    const role = Dashboard.user.role;

    const { full_name, company_name, contractor_name, user_id } = Dashboard.user;
    const welcome = t('Welcome, {name}', { name: full_name.split(' ')[0] });
    // Each card: colour, label, value
    const { title, subtitle, cards } = {
      laborer: () => ({
        title: welcome,
        subtitle: t('Your contractor: {name}', { name: contractor_name || t('not set') }),
        cards: [
          ['green', t('Owed to you'), formatCurrency(stats.balance)],
          ['orange', t('Waiting'), stats.pending_bills],
          ['green', t('Approved'), stats.approved_bills],
          ['blue', t('Total bills'), stats.total_bills],
        ],
      }),
      contractor: () => ({
        title: welcome,
        subtitle: `${company_name || full_name} (${user_id})`,
        cards: [
          ['orange', t('To review'), stats.pending_reviews],
          ['green', t('Approved today'), stats.approved_today],
          ['red', t('Rejected by you'), stats.rejected_bills],
          ['blue', t('Active laborers'), stats.active_laborers],
        ],
      }),
      admin: () => ({
        title: 'Admin Dashboard',
        subtitle: 'Company-wide cash flow overview',
        cards: [
          ['orange', 'Pending Approvals', stats.pending_approvals],
          ['green', "Today's Expenses", formatCurrency(stats.today_expenses)],
          ['blue', 'Monthly Expenses', formatCurrency(stats.month_expenses)],
          ['blue', 'Contractors', stats.active_contractors],
          ['orange', 'Laborers', stats.active_laborers],
        ],
      }),
    }[role]();

    const header = `
      <div class="page-header">
        <h1 class="page-title">${escapeHtml(title)}</h1>
        <p class="page-subtitle">${escapeHtml(subtitle)}</p>
      </div>
    `;
    const statsHtml = `
      <div class="stats-grid">
        ${cards.map(([colour, label, value]) => `
          <div class="stat-card ${colour}">
            <div class="stat-card-header"><span class="stat-card-label">${label}</span></div>
            <div class="stat-card-value">${value}</div>
          </div>
        `).join('')}
      </div>
    `;

    const recentBills = billsData.bills || [];

    const uploadButton = role === 'laborer'
      ? `<button class="btn btn-primary btn-block home-action" onclick="Dashboard.navigateTo('upload')">${icon('camera')} ${t('Upload a bill')}</button>`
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
        <h1 class="page-title">${t('Upload bill')}</h1>
        <p class="page-subtitle">${t('Your contractor gets it as soon as you send it')}</p>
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
      title = t('My bills');
      subtitle = t('All bills you have submitted');
    } else if (role === 'contractor') {
      statusFilter = '?status=pending_contractor';
      title = t('Bills to review');
      subtitle = t('Sent by your laborers');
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
    const { bills } = await API.get('/api/bills');
    const statuses = ['pending_contractor', 'pending_admin', 'approved', 'rejected_contractor', 'rejected_admin'];

    // On a refresh the old page is still there, so keep what was searched for
    const before = document.getElementById('billFilter');

    // shortcut: searches only the 500 bills loaded, move it to the server when old bills need finding
    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">All Bills</h1>
        <p class="page-subtitle">The 500 most recent bills across all contractors</p>
      </div>
      <form class="card summary-form" id="billFilter">
        <div class="form-group">
          <label class="form-label" for="billSearch">Search</label>
          <input type="search" class="form-input" id="billSearch" placeholder="Name, bill number or note">
        </div>
        <div class="form-group">
          <label class="form-label" for="billStatusFilter">Status</label>
          <select class="form-input" id="billStatusFilter">
            <option value="">Any status</option>
            ${statuses.map(status => `<option value="${status}">${getStatusLabel(status)}</option>`).join('')}
          </select>
        </div>
      </form>
      <div id="allBillsList" aria-live="polite"></div>
    `;

    const form = container.querySelector('#billFilter');
    const list = container.querySelector('#allBillsList');
    const show = () => {
      const words = form.billSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
      const status = form.billStatusFilter.value;
      const found = bills.filter(bill => {
        const text = [bill.bill_number, bill.laborer_name, bill.contractor_name, bill.note].join(' ').toLowerCase();
        return (!status || bill.status === status) && words.every(word => text.includes(word));
      });
      list.innerHTML = bills.length && !found.length
        ? '<div class="empty-state"><div class="empty-state-text">No bills match</div><div class="empty-state-hint">Try fewer words or another status</div></div>'
        : Bills.renderBillsList(found, 'admin');
      Dashboard.labelTables(list);
    };
    form.addEventListener('input', show);
    form.addEventListener('submit', e => e.preventDefault());
    if (before) {
      form.billSearch.value = before.billSearch.value;
      form.billStatusFilter.value = before.billStatusFilter.value;
    }
    show();
  },

  // ─── Laborers List ──────────────────────────────────────────────────────

  async renderLaborers(container) {
    const data = await API.get('/api/users/laborers');
    const laborers = data.laborers || [];

    let rows = '';
    if (laborers.length === 0) {
      rows = `
        <div class="empty-state">
          <div class="empty-state-text">${t('No laborers yet')}</div>
        </div>
      `;
    } else {
      const showContractor = Dashboard.user.role === 'admin';
      const showPayments = showContractor && laborers.some(l => l.current_balance > 0);
      rows = `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${t('Laborers')} (${laborers.length})</h3>
          </div>
          <div class="card-body-flush" style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>${t('ID')}</th>
                  <th>${t('Name')}</th>
                  <th>${t('Username')}</th>
                  ${showContractor ? `<th>${t('Contractor')}</th>` : ''}
                  <th>${t('Owed')}</th>
                  ${showPayments ? '<th>Payment</th>' : ''}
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
                    ${showPayments ? `<td>${l.current_balance > 0 ? `<button class="btn btn-outline btn-sm" data-pay="${escapeHtml(l.user_id)}">Record payment</button>` : ''}</td>` : ''}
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
        <h1 class="page-title">${Dashboard.user.role === 'admin' ? 'All Laborers' : t('My laborers')}</h1>
        <p class="page-subtitle">${Dashboard.user.role === 'admin' ? 'What each one is owed, and payments' : t('Laborers assigned to you')}</p>
      </div>
      ${rows}
    `;
    container.querySelectorAll('[data-pay]').forEach(button => {
      button.addEventListener('click', () => Dashboard.showPaymentModal(laborers.find(l => l.user_id === button.dataset.pay)));
    });
  },

  // ─── Record a payment (Admin) ──────────────────────────────────────────

  showPaymentModal(laborer) {
    const field = id => document.getElementById(id);
    const close = () => field('paymentModal').classList.remove('visible');
    const button = field('paymentConfirmBtn');

    field('paymentInfo').textContent = `${laborer.full_name} is owed ${formatCurrency(laborer.current_balance)}`;
    field('paymentAmount').value = laborer.current_balance;
    field('paymentAmount').max = laborer.current_balance;
    field('paymentNote').value = '';
    field('paymentError').classList.remove('visible');
    field('paymentModal').classList.add('visible');
    field('paymentModalClose').onclick = close;
    field('paymentCancelBtn').onclick = close;

    field('paymentForm').onsubmit = async (e) => {
      e.preventDefault();
      button.disabled = true;
      const amount = field('paymentAmount').value;
      try {
        const data = await API.post(`/api/users/${laborer.user_id}/payments`, {
          amount, note: field('paymentNote').value.trim(), expected_balance: laborer.current_balance,
        });
        if (!data) return;
        close();
        showToast(`Recorded ${formatCurrency(amount)} paid to ${laborer.full_name}`, 'success');
        Dashboard.refreshCurrentSection();
      } catch (err) {
        field('paymentErrorText').textContent = err.message;
        field('paymentError').classList.add('visible');
      } finally {
        button.disabled = false;
      }
    };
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
    document.getElementById('resetPwdInput').value = Dashboard.makeTemporaryPassword();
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
    const isCutOff = transactions.length >= data.limit;

    let rows = '';
    if (transactions.length === 0) {
      rows = `
        <div class="empty-state">
          <div class="empty-state-text">${t('No transactions yet')}</div>
          <div class="empty-state-hint">${t('They appear when a bill is approved or paid')}</div>
        </div>
      `;
    } else {
      rows = `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${t('Transactions')}</h3>
          </div>
          <div class="card-body-flush" style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>${t('Date')}</th>
                  <th>${t('Type')}</th>
                  <th>${t('Bill')}</th>
                  ${Dashboard.user.role !== 'laborer' ? `<th>${t('Laborer')}</th>` : ''}
                  <th>${t('Amount')}</th>
                  <th>${t('Note')}</th>
                </tr>
              </thead>
              <tbody>
                ${transactions.map(entry => `
                  <tr>
                    <td>${formatDateTime(entry.created_at)}</td>
                    <td><span class="status-badge ${entry.type === 'credit' ? 'status-approved' : 'status-pending_admin'}">${t(entry.type === 'credit' ? 'Paid' : 'Bill approved')}</span></td>
                    <td><strong>${escapeHtml(entry.bill_number || '')}</strong></td>
                    ${Dashboard.user.role !== 'laborer' ? `<td>${escapeHtml(entry.user_name || '—')}</td>` : ''}
                    <td><strong>${entry.type === 'credit' ? '−' : '+'}${formatCurrency(entry.amount)}</strong></td>
                    <td>${entry.type === 'credit' ? escapeHtml(entry.description || '') : ''}</td>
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
        <h1 class="page-title">${t('Transactions')}</h1>
        <p class="page-subtitle">${t('Approved bills and payments')}</p>
        ${isCutOff ? `<p class="page-subtitle">${t('Only the latest {count} are shown', { count: data.limit })}</p>` : ''}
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
