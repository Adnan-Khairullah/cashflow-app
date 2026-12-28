/**
 * Bills module — Upload, list, approve/reject
 */

// Photos are shrunk on the phone to save storage and mobile data.
const PHOTO_MAX_SIDE = 1280;
const PHOTO_TARGET_BYTES = 200 * 1024;

async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();

    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let blob;
    // Stop at 0.5: below that, small print on bills gets hard to read.
    for (const quality of [0.75, 0.6, 0.5]) {
      blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= PHOTO_TARGET_BYTES) break;
    }
    if (!blob) throw new Error('Could not process photo');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const Bills = {
  // ─── Upload Bill Form (Laborer) ──────────────────────────────────────────

  _again: null,

  renderUploadForm() {
    const again = Bills._again;
    Bills._again = null;
    return `
      ${again ? `<p class="notice">${escapeHtml(t('Sending {bill} again. It was rejected: {reason}', { bill: again.bill_number, reason: t(again.rejection_reason) }))}</p>` : ''}
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${t('Bill photo')}</h3>
        </div>
        <div class="card-body">
          <form id="uploadBillForm">
            <div class="upload-zone" id="uploadZone">
              <button type="button" class="btn btn-primary" id="takePhotoBtn">${icon('camera')} ${t('Take photo')}</button>
              <button type="button" class="btn btn-outline" id="choosePhotoBtn">${t('Choose from gallery')}</button>
              <p class="upload-zone-hint">${t('Keep the whole bill in the photo, with the amount easy to read.')}</p>
              <input type="file" id="cameraInput" accept="image/*" capture="environment" hidden>
              <input type="file" id="galleryInput" accept="image/*" hidden>
            </div>
            <div class="upload-preview" id="uploadPreviewContainer" hidden>
              <img id="uploadPreviewImg" alt="Your bill photo">
              <button type="button" class="btn btn-outline btn-sm" id="changePhotoBtn">${t('Change photo')}</button>
            </div>

            <div class="upload-fields">
              <div class="form-group">
                <label class="form-label" for="billAmount">${t('Amount (₹)')}</label>
                <input type="number" class="form-input" id="billAmount" inputmode="decimal" step="0.01" min="0.01" max="99999999" required>
              </div>
              <div class="form-group">
                <label class="form-label" for="billNote">${t('What was it for? (optional)')}</label>
                <input type="text" class="form-input" id="billNote" maxlength="500" value="${escapeHtml(again?.note || '')}">
              </div>
            </div>

            <button type="submit" class="btn btn-primary btn-block" id="submitBillBtn">${t('Send bill')}</button>
          </form>
        </div>
      </div>
    `;
  },

  initUploadForm() {
    const zone = document.getElementById('uploadZone');
    const previewContainer = document.getElementById('uploadPreviewContainer');
    const previewImg = document.getElementById('uploadPreviewImg');
    const form = document.getElementById('uploadBillForm');
    const submitBtn = document.getElementById('submitBillBtn');

    let selectedPhoto = null;
    // Names this bill to the server, so trying again after a lost connection can't
    // add it twice. Any change to the form makes it a different bill.
    let sendId = null;
    let sending = false;
    form.addEventListener('input', () => { sendId = null; });

    [['takePhotoBtn', 'cameraInput'], ['choosePhotoBtn', 'galleryInput']].forEach(([buttonId, inputId]) => {
      const input = document.getElementById(inputId);
      document.getElementById(buttonId).addEventListener('click', () => input.click());
      input.addEventListener('change', async () => {
        if (input.files.length > 0) await handleFile(input.files[0]);
        input.value = ''; // so the same photo can be picked again
      });
    });

    document.getElementById('changePhotoBtn').addEventListener('click', () => {
      selectedPhoto = null;
      previewContainer.hidden = true;
      zone.hidden = false;
    });

    async function handleFile(file) {
      if (!file.type.startsWith('image/')) {
        showToast(t('Please select an image file'), 'error');
        return;
      }
      submitBtn.disabled = true;
      try {
        selectedPhoto = await shrinkPhoto(file);
        sendId = null;
        // Preview the shrunk photo, so the laborer sees exactly what is sent
        URL.revokeObjectURL(previewImg.src);
        previewImg.src = URL.createObjectURL(selectedPhoto);
        previewContainer.hidden = false;
        zone.hidden = true;
      } catch {
        showToast(t('This photo could not be opened. Please try another one.'), 'error');
      } finally {
        submitBtn.disabled = sending; // the photo can be changed while a bill is being sent
      }
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending) return;
      const amount = document.getElementById('billAmount').value;
      const note = document.getElementById('billNote').value;

      if (!selectedPhoto) {
        showToast(t('Add a photo of the bill first'), 'error');
        return;
      }

      if (!amount || parseFloat(amount) <= 0) {
        showToast(t('Enter the amount on the bill'), 'error');
        return;
      }

      sending = true;
      submitBtn.disabled = true;
      submitBtn.classList.add('btn-progress');
      submitBtn.textContent = t('Sending...');

      try {
        const formData = new FormData();
        // 36 hex characters. crypto.randomUUID is missing on plain http addresses.
        sendId ||= [...crypto.getRandomValues(new Uint8Array(18))].map(n => n.toString(16).padStart(2, '0')).join('');
        formData.append('send_id', sendId);
        formData.append('photo', selectedPhoto, 'bill.jpg');
        formData.append('amount', amount);
        formData.append('note', note);

        const data = await API.post('/api/bills', formData);
        if (data && data.success) {
          showToast(t('{bill} sent to your contractor', { bill: data.bill.bill_number }), 'success');
          Dashboard.navigateTo('bills');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        sending = false;
        submitBtn.disabled = false;
        submitBtn.classList.remove('btn-progress');
        submitBtn.textContent = t('Send bill');
      }
    });
  },

  // ─── Bills List ──────────────────────────────────────────────────────────

  renderBillsList(bills, role) {
    if (!bills || bills.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-state-text">${t('No bills yet')}</div>
          <div class="empty-state-hint">${t(role === 'laborer' ? 'Tap Upload bill to send your first one' : 'Nothing is waiting for you')}</div>
        </div>
      `;
    }

    Bills._shown = new Map(bills.map(bill => [bill.id, bill]));
    const showLaborer = role !== 'laborer';
    const showContractor = role === 'admin';
    const waitingForMe = { contractor: 'pending_contractor', admin: 'pending_admin' }[role];

    const rowActions = bill => {
      if (bill.status === waitingForMe) {
        const approve = role === 'admin' ? `Bills.openApproveModal(${bill.id})` : `Bills.approveBill(${bill.id}, this)`;
        return `<button class="btn btn-success btn-sm" onclick="${approve}">${t('Approve')}</button>
          <button class="btn btn-danger btn-sm" onclick="Bills.openRejectModal(${bill.id})">${t('Reject')}</button>`;
      }
      if (role === 'laborer' && bill.status.startsWith('rejected_')) {
        return `<button class="btn btn-outline btn-sm" onclick="Bills.sendAgain(${bill.id})">${t('Send again')}</button>`;
      }
      return '';
    };
    const showActions = bills.some(rowActions);

    const photoCell = bill => {
      if (bill.has_photo) return `<button class="btn btn-outline btn-sm" onclick="Bills.openPhoto(${bill.id})">${t('View photo')}</button>`;
      return bill.photo_deleted ? `<span class="cell-quiet">${t('Photo deleted')}</span>` : '';
    };

    const rows = bills.map(bill => `
      <tr data-bill="${bill.id}">
        <td class="bill-number"><div class="cell-stack"><strong>${escapeHtml(bill.bill_number)}</strong><span>${formatDateTime(bill.upload_timestamp)}</span></div></td>
        <td class="bill-note">${bill.note ? escapeHtml(bill.note) : `<span class="cell-quiet">${t('No description')}</span>`}</td>
        <td class="bill-photo">${photoCell(bill)}</td>
        ${showLaborer ? `<td class="bill-laborer">${escapeHtml(bill.laborer_name || '—')}</td>` : ''}
        ${showContractor ? `<td class="bill-contractor">${escapeHtml(bill.contractor_name || '—')}</td>` : ''}
        <td class="bill-amount"><strong>${formatCurrency(bill.amount)}</strong></td>
        <td class="bill-status">
          <span class="status-badge status-${bill.status}">${getStatusLabel(bill.status)}</span>
          ${bill.rejection_reason ? `<div class="bill-reason">${escapeHtml(t(bill.rejection_reason))}</div>` : ''}
        </td>
        ${showActions ? `<td class="bill-actions"><div class="action-row">${rowActions(bill)}</div></td>` : ''}
      </tr>
    `).join('');

    return `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${t('Bills')}</h3>
        </div>
        <div class="card-body-flush" style="overflow-x:auto;">
          <table class="data-table bills-table">
            <thead>
              <tr>
                <th>${t('Bill')}</th>
                <th>${t('For')}</th>
                <th>${t('Photo')}</th>
                ${showLaborer ? `<th>${t('Laborer')}</th>` : ''}
                ${showContractor ? `<th>${t('Contractor')}</th>` : ''}
                <th>${t('Amount')}</th>
                <th>${t('Status')}</th>
                ${showActions ? `<th>${t('Actions')}</th>` : ''}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  // A rejected bill stays on record; this starts a new one with the same note
  sendAgain(billId) {
    Bills._again = Bills._shown.get(billId);
    Dashboard.navigateTo('upload');
  },

  // ─── Approve Bill ────────────────────────────────────────────────────────

  async approveBill(billId, button) {
    if (button) button.disabled = true;
    try {
      const data = await API.patch(`/api/bills/${billId}/approve`, {});
      if (data && data.success) {
        showToast(t('Bill approved'), 'success');
        Bills.removeReviewed(billId);
      }
    } catch (err) {
      showToast(err.message, 'error');
      if (button) button.disabled = false;
    }
  },

  // ─── Final approval (admin): the photo is deleted, so ask first ─────────

  _shown: new Map(),
  _approveBillId: null,

  openApproveModal(billId) {
    const bill = Bills._shown.get(billId);
    if (!bill.has_photo) {
      Bills.approveBill(billId);
      return;
    }
    Bills._approveBillId = billId;
    document.getElementById('approveBillInfo').textContent =
      `${bill.bill_number} from ${bill.laborer_name || 'unknown'}: ${formatCurrency(bill.amount)}`;
    document.getElementById('approveModal').classList.add('visible');
  },

  closeApproveModal() {
    document.getElementById('approveModal').classList.remove('visible');
  },

  async confirmApprove() {
    const button = document.getElementById('approveConfirmBtn');
    button.disabled = true;
    await Bills.approveBill(Bills._approveBillId);
    button.disabled = false;
    Bills.closeApproveModal();
  },

  // ─── Reject Bill Modal ──────────────────────────────────────────────────

  _rejectBillId: null,

  openRejectModal(billId) {
    Bills._rejectBillId = billId;
    document.getElementById('rejectModal').classList.add('visible');
    // Clear previous selection
    document.querySelectorAll('input[name="rejectReason"]').forEach(r => r.checked = false);
    document.querySelectorAll('.rejection-reason-option').forEach(o => o.classList.remove('selected'));
  },

  closeRejectModal() {
    Bills._rejectBillId = null;
    document.getElementById('rejectModal').classList.remove('visible');
  },

  async confirmReject() {
    const selected = document.querySelector('input[name="rejectReason"]:checked');
    if (!selected) {
      showToast(t('Please select a rejection reason'), 'error');
      return;
    }

    const button = document.getElementById('rejectConfirmBtn');
    button.disabled = true;
    const billId = Bills._rejectBillId; // closing the dialog clears it
    try {
      const data = await API.patch(`/api/bills/${billId}/reject`, {
        reason: selected.value,
      });
      if (data && data.success) {
        showToast(t('Bill rejected'), 'info');
        Bills.closeRejectModal();
        Bills.removeReviewed(billId);
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      button.disabled = false;
    }
  },

  // The reviewed bill slides away and the ones below move up, so the list keeps its place
  async removeReviewed(billId) {
    const row = document.querySelector(`#pageContent > :not([hidden]) tr[data-bill="${billId}"]`);
    if (!row || Dashboard.currentSection !== 'bills') {
      Dashboard.refreshCurrentSection();
      return;
    }
    row.inert = true;
    Dashboard.updateBadges();

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const easing = 'cubic-bezier(0.23, 1, 0.32, 1)'; // same as --ease-out
    await row.animate(
      { opacity: 0, ...(still ? {} : { transform: 'translateX(-40px)' }) },
      { duration: 180, easing, fill: 'forwards' },
    ).finished;
    if (!row.isConnected) return;

    const others = [...row.parentElement.rows].filter(other => other !== row);
    if (!others.length) {
      Dashboard.refreshCurrentSection(); // newer bills, or the empty message
      return;
    }
    const tops = others.map(other => other.getBoundingClientRect().top);
    row.remove();
    if (still) return;
    others.forEach((other, i) => {
      const top = other.getBoundingClientRect().top;
      if (top > innerHeight || top === tops[i]) return;
      // "add" lets a second review join a move that is still running
      other.animate({ transform: [`translateY(${tops[i] - top}px)`, 'none'] }, { duration: 200, easing, composite: 'add' });
    });
  },

  // ─── Lightbox ────────────────────────────────────────────────────────────

  // Photos load only when opened, to keep downloads low
  async openPhoto(billId) {
    const bill = Bills._shown.get(billId);
    const lightbox = document.getElementById('lightbox');
    const image = document.getElementById('lightboxImage');
    const status = document.getElementById('lightboxStatus');

    // Money is approved from this photo, so the last one goes away before this one loads
    image.hidden = true;
    image.removeAttribute('src');
    status.textContent = t('Loading...');
    document.getElementById('lightboxInfo').textContent = `${bill.bill_number}: ${formatCurrency(bill.amount)}`;
    lightbox.classList.add('visible');

    // An answer that comes after closing, or after opening another photo, is ignored
    const request = Bills._photoRequest = {};
    const isCurrent = () => Bills._photoRequest === request && lightbox.classList.contains('visible');
    try {
      const data = await API.get(`/api/bills/${billId}/photo`);
      if (!data || !isCurrent()) return;
      image.onload = () => {
        if (!isCurrent()) return;
        status.textContent = '';
        image.hidden = false;
      };
      image.onerror = () => {
        if (isCurrent()) status.textContent = t('The photo could not be loaded. Close it and try again.');
      };
      image.src = data.url;
    } catch (err) {
      if (!isCurrent()) return;
      Bills.closeLightbox();
      showToast(err.message, 'error');
    }
  },

  closeLightbox() {
    document.getElementById('lightbox').classList.remove('visible');
  },

  // ─── Init event handlers ────────────────────────────────────────────────

  init() {
    // Reject modal
    const rejectClose = document.getElementById('rejectModalClose');
    const rejectCancel = document.getElementById('rejectCancelBtn');
    const rejectConfirm = document.getElementById('rejectConfirmBtn');
    const lightbox = document.getElementById('lightbox');

    if (rejectClose) rejectClose.addEventListener('click', Bills.closeRejectModal);
    if (rejectCancel) rejectCancel.addEventListener('click', Bills.closeRejectModal);
    if (rejectConfirm) rejectConfirm.addEventListener('click', Bills.confirmReject);
    document.getElementById('approveModalClose').addEventListener('click', Bills.closeApproveModal);
    document.getElementById('approveCancelBtn').addEventListener('click', Bills.closeApproveModal);
    document.getElementById('approveConfirmBtn').addEventListener('click', Bills.confirmApprove);
    if (lightbox) lightbox.addEventListener('click', Bills.closeLightbox);

    // Rejection reason visual selection
    document.querySelectorAll('.rejection-reason-option').forEach(option => {
      option.addEventListener('click', () => {
        document.querySelectorAll('.rejection-reason-option').forEach(o => o.classList.remove('selected'));
        option.classList.add('selected');
      });
    });
  },
};
