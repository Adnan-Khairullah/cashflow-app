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

  renderUploadForm() {
    return `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Bill photo</h3>
        </div>
        <div class="card-body">
          <form id="uploadBillForm">
            <div class="upload-zone" id="uploadZone">
              <button type="button" class="btn btn-primary" id="takePhotoBtn">${icon('camera')} Take photo</button>
              <button type="button" class="btn btn-outline" id="choosePhotoBtn">Choose from gallery</button>
              <p class="upload-zone-hint">Keep the whole bill in the photo, with the amount easy to read.</p>
              <input type="file" id="cameraInput" accept="image/*" capture="environment" hidden>
              <input type="file" id="galleryInput" accept="image/*" hidden>
            </div>
            <div class="upload-preview" id="uploadPreviewContainer" hidden>
              <img id="uploadPreviewImg" alt="Your bill photo">
              <button type="button" class="btn btn-outline btn-sm" id="changePhotoBtn">Change photo</button>
            </div>

            <div class="upload-fields">
              <div class="form-group">
                <label class="form-label" for="billAmount">Amount (₹)</label>
                <input type="number" class="form-input" id="billAmount" inputmode="decimal" step="0.01" min="0.01" max="99999999" required>
              </div>
              <div class="form-group">
                <label class="form-label" for="billNote">What was it for? (optional)</label>
                <input type="text" class="form-input" id="billNote" maxlength="500">
              </div>
            </div>

            <button type="submit" class="btn btn-primary btn-block" id="submitBillBtn">Send bill</button>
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
        showToast('Please select an image file', 'error');
        return;
      }
      submitBtn.disabled = true;
      try {
        selectedPhoto = await shrinkPhoto(file);
        // Preview the shrunk photo, so the laborer sees exactly what is sent
        URL.revokeObjectURL(previewImg.src);
        previewImg.src = URL.createObjectURL(selectedPhoto);
        previewContainer.hidden = false;
        zone.hidden = true;
      } catch {
        showToast('This photo could not be opened. Please try another one.', 'error');
      } finally {
        submitBtn.disabled = false;
      }
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = document.getElementById('billAmount').value;
      const note = document.getElementById('billNote').value;

      if (!selectedPhoto) {
        showToast('Add a photo of the bill first', 'error');
        return;
      }

      if (!amount || parseFloat(amount) <= 0) {
        showToast('Enter the amount on the bill', 'error');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = '<div class="spinner"></div> Sending...';

      try {
        const formData = new FormData();
        formData.append('photo', selectedPhoto, 'bill.jpg');
        formData.append('amount', amount);
        formData.append('note', note);

        const data = await API.post('/api/bills', formData);
        if (data && data.success) {
          showToast(`Bill ${data.bill.bill_number} sent to your contractor`, 'success');
          Dashboard.navigateTo('bills');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send bill';
      }
    });
  },

  // ─── Bills List ──────────────────────────────────────────────────────────

  renderBillsList(bills, role) {
    if (!bills || bills.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-state-text">No bills yet</div>
          <div class="empty-state-hint">${role === 'laborer' ? 'Tap Upload bill to send your first one' : 'Nothing is waiting for you'}</div>
        </div>
      `;
    }

    Bills._shown = new Map(bills.map(bill => [bill.id, bill]));
    const showActions = (role === 'contractor' || role === 'admin');
    const showContractor = (role === 'admin');

    let rows = bills.map(bill => {
      const actions = [];

      if (role === 'contractor' && bill.status === 'pending_contractor') {
        actions.push(`<button class="btn btn-success btn-sm" onclick="Bills.approveBill(${bill.id})">Approve</button>`);
        actions.push(`<button class="btn btn-danger btn-sm" onclick="Bills.openRejectModal(${bill.id})">Reject</button>`);
      }

      if (role === 'admin' && bill.status === 'pending_admin') {
        actions.push(`<button class="btn btn-success btn-sm" onclick="Bills.openApproveModal(${bill.id})">Approve</button>`);
        actions.push(`<button class="btn btn-danger btn-sm" onclick="Bills.openRejectModal(${bill.id})">Reject</button>`);
      }

      return `
        <tr>
          <td><div class="cell-stack"><strong>${escapeHtml(bill.bill_number)}</strong><span>${formatDateTime(bill.upload_timestamp)}</span></div></td>
          <td>${escapeHtml(bill.note || '')}</td>
          <td>${bill.has_photo ? `<button class="btn btn-outline btn-sm" onclick="Bills.openPhoto(${bill.id})">View photo</button>` : bill.photo_deleted ? 'Deleted after approval' : '—'}</td>
          <td>${escapeHtml(bill.laborer_name || '—')}</td>
          ${showContractor ? `<td>${escapeHtml(bill.contractor_name || '—')}</td>` : ''}
          <td><strong>${formatCurrency(bill.amount)}</strong></td>
          <td><span class="status-badge status-${bill.status}">${getStatusLabel(bill.status)}</span></td>
          ${showActions ? `<td><div class="action-row">${actions.join('')}</div></td>` : ''}
        </tr>
      `;
    }).join('');

    return `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Bills</h3>
        </div>
        <div class="card-body-flush" style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Bill</th>
                <th>For</th>
                <th>Photo</th>
                <th>Laborer</th>
                ${showContractor ? '<th>Contractor</th>' : ''}
                <th>Amount</th>
                <th>Status</th>
                ${showActions ? '<th>Actions</th>' : ''}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  // ─── Approve Bill ────────────────────────────────────────────────────────

  async approveBill(billId) {
    try {
      const data = await API.patch(`/api/bills/${billId}/approve`, {});
      if (data && data.success) {
        showToast('Bill approved successfully', 'success');
        if (typeof Dashboard !== 'undefined') {
          Dashboard.refreshCurrentSection();
        }
      }
    } catch (err) {
      showToast(err.message, 'error');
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
      showToast('Please select a rejection reason', 'error');
      return;
    }

    try {
      const data = await API.patch(`/api/bills/${Bills._rejectBillId}/reject`, {
        reason: selected.value,
      });
      if (data && data.success) {
        showToast('Bill rejected', 'info');
        Bills.closeRejectModal();
        if (typeof Dashboard !== 'undefined') {
          Dashboard.refreshCurrentSection();
        }
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  },

  // ─── Lightbox ────────────────────────────────────────────────────────────

  // Photos load only when opened, to keep downloads low
  async openPhoto(billId) {
    try {
      const data = await API.get(`/api/bills/${billId}/photo`);
      if (!data) return;
      document.getElementById('lightboxImage').src = data.url;
      document.getElementById('lightbox').classList.add('visible');
    } catch (err) {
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
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') Bills.closeLightbox();
    });

    // Rejection reason visual selection
    document.querySelectorAll('.rejection-reason-option').forEach(option => {
      option.addEventListener('click', () => {
        document.querySelectorAll('.rejection-reason-option').forEach(o => o.classList.remove('selected'));
        option.classList.add('selected');
      });
    });
  },
};
