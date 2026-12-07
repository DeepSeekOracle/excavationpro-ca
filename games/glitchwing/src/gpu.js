/* GPU context-loss guard: a driver reset, an Alt-Tab on a flaky machine or a Steam overlay hiccup
   can drop the WebGL context. Without a handler the canvas freezes silently and the player thinks
   the game hung. This shows one blocking panel with a reload action, and reloads on restore. */

let panel = null;

function showPanel(){
  if (panel || typeof document === 'undefined') return;
  panel = document.createElement('div');
  panel.id = 'gpuLost';
  panel.setAttribute('role', 'alertdialog');
  panel.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:2147483000',
    'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
    'gap:14px', 'background:rgba(4,10,16,.94)', 'color:#E8F1F8',
    'font:700 13px/1.5 ui-monospace,Consolas,monospace', 'letter-spacing:.14em',
    'text-align:center', 'padding:24px',
  ].join(';');
  const title = document.createElement('div');
  title.textContent = 'GPU RESET';
  title.style.cssText = 'font-size:22px;letter-spacing:.24em;color:#FFB347';
  const body = document.createElement('div');
  body.textContent = 'The graphics device was lost. Reload to continue — progress is saved.';
  body.style.cssText = 'max-width:460px;font-weight:400;letter-spacing:.06em;color:#9FB3C8';
  const btn = document.createElement('button');
  btn.textContent = 'RELOAD';
  btn.style.cssText = [
    'margin-top:6px', 'padding:10px 22px', 'border:1px solid #63E0FF', 'border-radius:3px',
    'background:#0B243B', 'color:#E8F1F8', 'font:inherit', 'letter-spacing:.18em', 'cursor:pointer',
  ].join(';');
  btn.addEventListener('click', () => { try { location.reload(); } catch (_) {} });
  panel.append(title, body, btn);
  document.body.appendChild(panel);
}

/* Attach to a long-lived renderer. Skip short-lived snapshot renderers (they are disposed at once). */
export function guardContext(renderer){
  const el = renderer && renderer.domElement;
  if (!el || el.__gwGuarded) return;
  el.__gwGuarded = true;
  el.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();          // allows the browser to fire webglcontextrestored
    showPanel();
  }, false);
  el.addEventListener('webglcontextrestored', () => {
    try { location.reload(); } catch (_) {}
  }, false);
}
