/**
 * Expense summary (admin only): one month, or three months ending with it
 */
const Summary = {
  data: null,

  async render(container) {
    container.innerHTML = `
      <div class="page-header no-print">
        <h1 class="page-title">Expense summary</h1>
        <p class="page-subtitle">Approved bills only, counted in the month you approved them</p>
      </div>
      <form class="card summary-form no-print" id="summaryForm">
        <fieldset class="choices">
          <legend class="form-label">How long?</legend>
          <label class="choice"><input type="radio" name="months" value="1" checked><span><strong>1 month</strong></span></label>
          <label class="choice"><input type="radio" name="months" value="3"><span><strong>3 months</strong></span></label>
        </fieldset>
        <div class="form-group">
          <label class="form-label" for="summaryMonth" id="summaryMonthLabel">Month</label>
          <select class="form-input" id="summaryMonth">${Summary.monthOptions()}</select>
        </div>
      </form>
      <div id="summaryResult" aria-live="polite"></div>
    `;
    document.getElementById('summaryForm').addEventListener('change', Summary.load);
    await Summary.load();
  },

  // The last 24 months, newest first, in Indian time like the rest of the app
  monthOptions() {
    const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' })
      .format(new Date()).split('-').map(Number);
    return Array.from({ length: 24 }, (_, back) => {
      const date = new Date(Date.UTC(year, month - 1 - back, 1));
      const value = date.toISOString().slice(0, 7);
      return `<option value="${value}">${Summary.monthName(value)}</option>`;
    }).join('');
  },

  monthName(value) {
    return new Date(`${value.slice(0, 7)}-01T00:00:00Z`)
      .toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  },

  title(data) {
    const names = data.months.map(m => Summary.monthName(m.month));
    return names.length === 1 ? names[0] : `${names[0]} to ${names[names.length - 1]}`;
  },

  async load() {
    const form = document.getElementById('summaryForm');
    const result = document.getElementById('summaryResult');
    const months = form.months.value;
    const month = document.getElementById('summaryMonth').value;
    document.getElementById('summaryMonthLabel').textContent = months === '3' ? 'Last month to include' : 'Month';

    try {
      const data = await API.get(`/api/reports/expenses?month=${month}&months=${months}`);
      // Ignore an answer that arrives after the choice has changed
      if (!data || form.months.value !== months || document.getElementById('summaryMonth').value !== month) return;
      Summary.data = data;
      result.innerHTML = Summary.renderResult(data);
      Dashboard.labelTables(result);
      document.getElementById('summaryPrint')?.addEventListener('click', () => window.print());
      document.getElementById('summaryDownload')?.addEventListener('click', Summary.download);
    } catch (err) {
      result.innerHTML = `<div class="empty-state"><div class="empty-state-text">Could not load the summary</div><div class="empty-state-hint">${escapeHtml(err.message)}</div></div>`;
    }
  },

  table(title, headings, rows) {
    return `
      <section class="card summary-card">
        <div class="card-header"><h2 class="card-title">${title}</h2></div>
        <div class="card-body-flush" style="overflow-x:auto;">
          <table class="data-table">
            <thead><tr>${headings.map(h => `<th>${h}</th>`).join('')}</tr></thead>
            <tbody>${rows.map(cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
      </section>
    `;
  },

  renderResult(data) {
    const title = Summary.title(data);
    if (data.bill_count === 0) {
      return `<div class="empty-state"><div class="empty-state-text">No approved bills in ${title}</div><div class="empty-state-hint">Choose another month, or approve a bill first</div></div>`;
    }
    const money = amount => `<strong>${formatCurrency(amount)}</strong>`;
    const text = value => escapeHtml(value || '—');

    return `
      <div class="summary-total">
        <div>
          <h2>${title}</h2>
          <p class="summary-amount">${formatCurrency(data.total)}</p>
          <p>${data.bill_count} approved ${data.bill_count === 1 ? 'bill' : 'bills'}</p>
        </div>
        <div class="summary-actions no-print">
          <button type="button" class="btn btn-primary" id="summaryPrint">Print or save PDF</button>
          <button type="button" class="btn btn-outline" id="summaryDownload">Download for Excel</button>
        </div>
      </div>
      ${data.months.length > 1 ? Summary.table('By month', ['Month', 'Bills', 'Amount'],
        data.months.map(m => [Summary.monthName(m.month), m.bills, money(m.amount)])) : ''}
      ${Summary.table('By contractor', ['Contractor', 'Company', 'Bills', 'Amount'],
        data.contractors.map(c => [text(c.name), text(c.company), c.bills, money(c.amount)]))}
      ${Summary.table('By laborer', ['Laborer', 'Contractor', 'Bills', 'Amount'],
        data.laborers.map(l => [text(l.name), text(l.contractor), l.bills, money(l.amount)]))}
      ${Summary.table('All bills', ['Bill', 'Approved', 'Laborer', 'Contractor', 'For', 'Amount'],
        data.bills.map(b => [`<strong>${text(b.bill_number)}</strong>`, formatDate(b.approved_at), text(b.laborer), text(b.contractor), escapeHtml(b.note || ''), money(b.amount)]))}
    `;
  },

  toCsv(data) {
    const cell = value => {
      let text = String(value ?? '');
      // Stops Excel from running a note such as "=1+1" as a formula
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const day = value => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const lines = [['Bill', 'Approved on', 'Laborer', 'Contractor', 'For', 'Amount (INR)'].map(cell)];
    data.bills.forEach(b => lines.push(
      [...[b.bill_number, day(b.approved_at), b.laborer, b.contractor, b.note].map(cell), Number(b.amount).toFixed(2)]));
    lines.push([...['Total', '', '', '', ''].map(cell), Number(data.total).toFixed(2)]);
    return lines.map(line => line.join(',')).join('\r\n');
  },

  download() {
    const { data } = Summary;
    const link = document.createElement('a');
    // The first character tells Excel the file is UTF-8, so Hindi and Marathi names stay readable
    link.href = URL.createObjectURL(new Blob(['\uFEFF' + Summary.toCsv(data)], { type: 'text/csv;charset=utf-8' }));
    link.download = `cashflow-${data.months.map(m => m.month.slice(0, 7)).filter((_, i, all) => i === 0 || i === all.length - 1).join('-to-')}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
};
