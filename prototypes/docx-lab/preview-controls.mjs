const controls = [...document.querySelectorAll('[data-command]')].map(button => ({
  button,
  command: button.dataset.command === 'toggleMark'
    ? { type: 'toggleMark', mark: button.dataset.mark }
    : { type: button.dataset.command },
}));
const pages = document.querySelector('#preview-page-count');

export function connectPreviewControls(editor, focus, showStatus) {
  if (!pages) return () => {};

  function update() {
    const snapshot = editor.snapshot();
    for (const { button, command } of controls) {
      button.disabled = !editor.can(command).ok;
      if (command.type === 'undo') button.disabled ||= !snapshot.canUndo;
      if (command.type === 'redo') button.disabled ||= !snapshot.canRedo;
      if (command.type === 'toggleMark') {
        button.setAttribute('aria-pressed', String(editor.isActive(command)));
      }
    }
    const count = editor.getTotalPages();
    pages.textContent = count ? `${count} ${count === 1 ? 'page' : 'pages'}` : '';
  }

  const listeners = new AbortController();
  for (const { button, command } of controls) {
    button.addEventListener('pointerdown', event => event.preventDefault(), { signal: listeners.signal });
    button.addEventListener('click', () => {
      const result = editor.exec(command);
      if (!result.ok) showStatus('ready', result.reason ?? 'The editor refused the command.');
      update();
      focus();
    }, { signal: listeners.signal });
  }
  const unsubscribe = ['selectionChange', 'change'].map(event => editor.on(event, update));
  update();
  return () => {
    listeners.abort();
    unsubscribe.forEach(off => off());
    for (const { button } of controls) {
      button.disabled = true;
      if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', 'false');
    }
    pages.textContent = '';
  };
}
