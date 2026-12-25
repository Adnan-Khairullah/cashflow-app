/**
 * Create or change your own password
 */
document.addEventListener('DOMContentLoaded', async () => {
  const currentInput = document.getElementById('currentPassword');
  const newInput = document.getElementById('newPassword');
  const button = document.getElementById('passwordBtn');
  const errorDiv = document.getElementById('passwordError');

  function showError(message) {
    document.getElementById('passwordErrorText').textContent = message;
    errorDiv.classList.add('visible');
  }

  initPasswordToggles();

  document.getElementById('passwordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    errorDiv.classList.remove('visible');
    if (newInput.value.length < 8) {
      showError(t('Use at least 8 characters'));
      return;
    }

    button.disabled = true;
    button.textContent = t('Saving...');
    try {
      const data = await API.post('/api/auth/password', {
        current_password: currentInput.value,
        new_password: newInput.value,
      });
      window.location.href = data ? '/dashboard' : '/';
    } catch (err) {
      showError(err.message);
      button.disabled = false;
      button.textContent = t('Save password');
    }
  });

  try {
    const data = await API.get('/api/auth/me');
    if (!data) {
      window.location.href = '/';
      return;
    }
    document.getElementById('passwordUsername').value = data.user.username;
    if (!data.must_change_password) {
      document.getElementById('passwordTitle').textContent = t('Change your password');
      document.getElementById('passwordIntro').textContent = t('Your other phones and computers will be signed out.');
      document.getElementById('currentPasswordGroup').hidden = false;
      document.getElementById('passwordCancel').hidden = false;
      currentInput.required = true;
    }
  } catch (err) {
    showError(err.message);
  }
  document.getElementById('passwordPage').hidden = false;
});
