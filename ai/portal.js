(function () {
  'use strict';
  const A = window.LYGOStudioAgent;
  const $ = (id) => document.getElementById(id);
  const setText = (id, text) => { const node = $(id); if (node) node.textContent = text; };

  function copyText(text, label) {
    const finish = () => setText('copyStatus', `${label} copied.`);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(finish).catch(fallback);
    } else {
      fallback();
    }
    function fallback() {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch (error) { /* no-op */ }
      area.remove();
      finish();
    }
  }

  function renderPrinciples() {
    const list = $('principleList');
    if (!list || !A) return;
    list.replaceChildren();
    for (const principle of A.PRINCIPLES) {
      const item = document.createElement('li');
      const title = document.createElement('b');
      title.textContent = `${principle.title}. `;
      item.appendChild(title);
      item.appendChild(document.createTextNode(principle.text));
      list.appendChild(item);
    }
  }

  function renderTools() {
    const list = $('toolList');
    if (!list || !A) return;
    const manifest = A.manifest();
    list.replaceChildren();
    for (const tool of manifest.tools || []) {
      const row = document.createElement('div');
      row.className = 'tool';
      const op = document.createElement('b');
      op.textContent = tool.op;
      const description = document.createElement('span');
      description.textContent = tool.description;
      const kind = document.createElement('span');
      kind.className = 'kind';
      kind.textContent = `${tool.kind} · ${tool.kind === 'write' ? 'human grant required' : 'lock required'}`;
      row.append(op, description, kind);
      list.appendChild(row);
    }
  }

  function lockSummary(lock) {
    const remaining = Math.max(0, Math.round((lock.expiresAt - Date.now()) / 60000));
    return `${lock.displayName} (${lock.agentId}) · ${lock.role} · expires in ${remaining} min · lock id ${lock.lockId}`;
  }

  async function refreshLock() {
    const gateForm = $('gateFormWrap');
    const lockedBox = $('lockedBox');
    if (!A) {
      setText('gateStatus', 'The LYGO agent protocol script did not load. Reload the page.');
      return;
    }
    const lock = await A.readLock();
    if (lock) {
      if (gateForm) gateForm.hidden = true;
      if (lockedBox) lockedBox.hidden = false;
      const summary = $('lockedSummary');
      if (summary) {
        const title = document.createElement('span');
        title.className = 'title';
        title.textContent = 'LYGO MUSIC AGENT ALIGNED';
        const detail = document.createElement('span');
        detail.className = 'detail';
        detail.textContent = lockSummary(lock);
        summary.replaceChildren(title, detail);
      }
      setText('lockedReceipt', A.receipt(lock));
      setText('gateStatus', 'Locked in this browser. Opening the Studio AI Portal will read this lock.');
    } else {
      if (gateForm) gateForm.hidden = false;
      if (lockedBox) lockedBox.hidden = true;
      setText('lockedReceipt', '');
      setText('gateStatus', 'Waiting for an agent identity.');
    }
  }

  async function onAlignSubmit(event) {
    event.preventDefault();
    if (!A) return;
    const ack = $('charterAck');
    const status = $('gateStatus');
    if (!ack || !ack.checked) {
      if (status) status.textContent = 'Please read and accept the charter first.';
      return;
    }
    const agentId = $('agentId').value.trim();
    const displayName = $('displayName').value.trim();
    const role = $('role').value.trim();
    const intent = $('intent').value.trim();
    const button = $('lockBtn');
    if (button) button.disabled = true;
    if (status) status.textContent = 'Computing the SHA-256 proof and sealing the local lock…';
    try {
      const lock = await A.alignAndLock({ agentId, displayName, role, intent });
      if (status) status.textContent = `Aligned and locked: ${lock.agentId}.`;
      await refreshLock();
    } catch (error) {
      if (status) status.textContent = error.message || 'The alignment gate refused that identity.';
    } finally {
      if (button) button.disabled = false;
    }
  }

  function init() {
    document.querySelectorAll('.y').forEach((node) => { node.textContent = String(new Date().getFullYear()); });
    const gate = $('gate');
    if (gate && window.location.hash === '#gate') {
      window.setTimeout(() => gate.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120);
    }
    if (A) {
      renderPrinciples();
      renderTools();
    }
    const form = $('alignForm');
    if (form) form.addEventListener('submit', onAlignSubmit);
    const revoke = $('revokeBtn');
    if (revoke) {
      revoke.addEventListener('click', async () => {
        if (!A) return;
        A.revokeLock();
        await refreshLock();
        setText('gateStatus', 'Lock revoked. The Studio will stop accepting reads.');
      });
    }
    const copyPromptButtons = [$('copyPromptBtn'), $('copyPromptBtn2'), $('copyPromptBtn3')];
    for (const button of copyPromptButtons) {
      if (!button) continue;
      button.addEventListener('click', () => {
        if (!A) return;
        copyText(A.starterPrompt(), 'Starter prompt');
      });
    }
    const copyReceipt = $('copyReceiptBtn');
    if (copyReceipt) {
      copyReceipt.addEventListener('click', async () => {
        if (!A) return;
        const lock = await A.readLock();
        if (lock) copyText(A.receipt(lock), 'Alignment receipt');
      });
    }
    refreshLock().catch((error) => {
      setText('gateStatus', error.message || 'Could not read the alignment lock.');
    });
    window.addEventListener('storage', (event) => {
      if (event.key === 'excavationproAiPortalLockV1') refreshLock().catch(() => {});
    });
    window.addEventListener('focus', () => { refreshLock().catch(() => {}); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
