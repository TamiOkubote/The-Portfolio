const LETTERS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const SYMBOLS = ['1234567890', '-/:;()£&@"', ".,?!'#+="];
const MORE = ['1234567890', '[]{}<>%^*', '_\\|~`$€'];
const ACTIONS = { '⌫': 'Backspace', '←': 'Move left', '→': 'Move right', '⇧': 'Shift', All: 'Select all' };
const editable = (el) => el?.matches('input, textarea') && !el.readOnly && !el.matches(':disabled')
  && ['text', 'search', 'tel', 'url', 'email', 'textarea', 'number', 'date'].includes(el.type);

// HTML number and date inputs don't expose a selection. Show the replacement
// in the preview and only put complete dates into the native date control.
function dateText(digits) {
  const s = digits + 'YYYYMMDD'.slice(digits.length);
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
}

export function createKeyboard() {
  const panel = document.createElement('div');
  panel.id = 'hand-keyboard';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Hand keyboard');
  panel.innerHTML = `<div class="hk-bar">
      <span class="os-bar" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="hk-label"></span>
      <div class="hk-preview" aria-hidden="true"><span></span><mark></mark><span></span></div>
      <button type="button" tabindex="-1" data-key="Hide">Hide</button>
    </div><div class="hk-rows"></div>`;
  const label = panel.querySelector('.hk-label'), rows = panel.querySelector('.hk-rows');
  const preview = panel.querySelector('.hk-preview'), [left, cursor, right] = preview.children;
  let field, mode, next, symbols, shift, replace, digits, lastDate;

  function update() {
    const value = field.type === 'date' ? dateText(digits) : field.value;
    const start = replace ? 0 : field.selectionStart ?? value.length;
    const end = field.selectionEnd ?? value.length;
    left.textContent = value.slice(0, start);
    cursor.textContent = value.slice(start, end);
    right.textContent = value.slice(end);
    preview.scrollLeft = Math.max(0, cursor.offsetLeft - preview.clientWidth * 0.75);
    preview.classList.toggle('is-invalid', field.type === 'date' && digits.length === 8 && !field.value);
  }

  const lit = new Map(), held = new Set(); // physical key code -> lit key name; names lit now
  function render() {
    const numeric = field.type === 'date' || field.type === 'number';
    const advance = next ? 'Next' : field.closest('[role="dialog"]') ? 'Done' : 'Enter';
    const [top, middle, bottom] = symbols ? (shift ? MORE : SYMBOLS) : LETTERS;
    const layout = numeric ? [
      ['1', '2', '3', '⌫'], ['4', '5', '6', 'Clear'], ['7', '8', '9', '0'], [advance],
    ] : [
      [...top], [...middle], ['⇧', ...bottom, '⌫'],
      [symbols ? 'ABC' : '123', ...(field.selectionStart === null ? [] : ['←', '→', 'All']), 'Space', ',', '.', advance],
    ];
    panel.classList.toggle('is-pad', numeric);
    rows.replaceChildren();
    for (const keys of layout) {
      const row = document.createElement('div');
      for (const key of keys) {
        const button = document.createElement('button');
        button.type = 'button';
        button.tabIndex = -1;
        button.dataset.key = key;
        button.textContent = shift && !symbols && key.length === 1 ? key.toUpperCase() : key;
        if (ACTIONS[key]) button.setAttribute('aria-label', ACTIONS[key]);
        if (key === '⇧') button.setAttribute('aria-pressed', String(shift));
        if (key === advance) button.className = 'hk-advance';
        if (held.has(key)) button.classList.add('is-pressed');
        row.append(button);
      }
      rows.append(row);
    }
    update();
  }

  function type(key) {
    const del = key === '⌫';
    if (field.type === 'date') {
      digits = key === 'Clear' ? '' : del ? digits.slice(0, -1) : ((replace ? '' : digits) + key).slice(0, 8);
      field.value = digits.length === 8 ? dateText(digits) : '';
      if (field.value) lastDate = field.value;
    } else if (field.type === 'number') {
      field.value = key === 'Clear' ? '' : del ? field.value.slice(0, -1) : (replace ? '' : field.value) + key;
    } else {
      const value = field.value;
      let start = field.selectionStart ?? value.length, end = field.selectionEnd ?? value.length;
      const back = start - (Array.from(value.slice(0, start)).pop()?.length || 0);
      if (key === 'All') { field.select(); update(); return; }
      if (key === '←' || key === '→') {
        const forward = end + (Array.from(value.slice(end))[0]?.length || 0);
        const pos = key === '←' ? (start === end ? back : start) : (start === end ? forward : end);
        field.setSelectionRange(pos, pos);
        update();
        return;
      }
      if (del && start === end) start = back;
      const text = del ? '' : key === 'Space' ? ' ' : shift ? key.toUpperCase() : key;
      if (field.maxLength >= 0 && value.length - (end - start) + text.length > field.maxLength) return;
      if (field.selectionStart === null) field.value = value.slice(0, start) + text + value.slice(end);
      else field.setRangeText(text, start, end, 'end');
    }
    replace = false;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    if (!field) return;
    if (shift && !symbols && !del) { shift = false; render(); } else update();
  }

  // Only explicit dismissal cancels an unfinished date. Blurring to press
  // Add must still fail required-field validation, not submit the old date.
  function hide() {
    if (field.type === 'date' && !field.value && lastDate) {
      field.value = lastDate;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    field.blur();
  }

  // A pointer press must not move focus (or the insertion point) onto a key.
  panel.addEventListener('pointerdown', (e) => e.preventDefault());
  panel.addEventListener('click', (e) => {
    const key = e.target.dataset.key;
    if (!key || !field || document.activeElement !== field) return;
    if (key === 'Hide' || key === 'Done') hide();
    else if (key === 'Next') {
      if (field.reportValidity()) next.focus();
    } else if (key === 'Enter') {
      if (field.type === 'textarea') type('\n');
      else if (field.form) field.form.requestSubmit();
      else field.blur();
    } else if (key === '⇧') { shift = !shift; render(); }
    else if (key === '123' || key === 'ABC') { symbols = !symbols; shift = false; render(); }
    else type(key);
  });

  const observer = new ResizeObserver(() => {
    if (field && !field.getClientRects().length) close();
  });
  function close() {
    if (!field) return;
    observer.disconnect();
    if (mode === null) field.removeAttribute('inputmode'); else field.setAttribute('inputmode', mode);
    field = next = null;
    lit.clear(); held.clear();
    digits = left.textContent = cursor.textContent = right.textContent = '';
    panel.remove();
  }
  function open(el) {
    if (el === field) return;
    close();
    if (!editable(el)) return;
    field = el;
    mode = field.getAttribute('inputmode');
    field.inputMode = 'none';
    shift = symbols = false;
    replace = field.type === 'date' || field.type === 'number';
    lastDate = field.type === 'date' ? field.value : '';
    digits = lastDate.replaceAll('-', '');
    label.textContent = field.getAttribute('aria-label') || field.labels?.[0]?.textContent.trim() || field.placeholder || 'Typing';
    const fields = [...(field.form?.elements || [])].filter((f) => editable(f) && f.getClientRects().length);
    next = fields[fields.indexOf(field) + 1];
    (field.closest('[role="dialog"]') || document.body).append(panel);
    observer.observe(field);
    render();
  }

  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  document.addEventListener('focusin', (e) => open(e.target), options);
  document.addEventListener('focusout', (e) => { if (e.target === field) close(); }, options);
  document.addEventListener('selectionchange', () => { if (field) update(); }, options);
  document.addEventListener('input', (e) => {
    if (e.target !== field || !e.isTrusted) return;
    replace = false;
    if (field.type === 'date') {
      digits = field.value.replaceAll('-', '');
      if (field.value) lastDate = field.value;
    }
    update();
  }, options);
  // Typing on the computer's keyboard lights the matching key here.
  const NAMED = { ' ': 'Space', Backspace: '⌫', ArrowLeft: '←', ArrowRight: '→', Shift: '⇧', Delete: 'Clear' };
  const button = (name) => [...panel.querySelectorAll('button')].find((b) => b.dataset.key === name);
  function keyFor(e) {
    if (e.key === 'Enter' || e.key === 'Tab') return rows.querySelector('.hk-advance');
    const name = NAMED[e.key] || (e.key.length === 1 ? e.key.toLowerCase() : '');
    let key = name && button(name);
    // a character on another layer: turn to that layer first
    if (!key && name.length === 1 && !panel.classList.contains('is-pad')) {
      const layer = [LETTERS, SYMBOLS, MORE].findIndex((l) => l.join('').includes(name));
      if (layer < 0) return null;
      symbols = layer > 0; shift = layer === 2;
      render();
      key = button(name);
    }
    return key;
  }
  window.addEventListener('keydown', (e) => {
    if (!field) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); hide(); return; }
    if (!e.isTrusted || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = keyFor(e);
    if (!key) return;
    key.classList.add('is-pressed');
    key.animate([{ boxShadow: '0 0 34px #e9f26b' }, {}], { duration: 420 });
    // the same physical key can become another character while held (Shift let go on "?" gives "/")
    if (lit.get(e.code) !== key.dataset.key) unlight(e.code);
    lit.set(e.code, key.dataset.key);
    held.add(key.dataset.key);
  }, options);
  function unlight(code) {
    const name = lit.get(code);
    lit.delete(code);
    if (!name || [...lit.values()].includes(name)) return;
    held.delete(name);
    button(name)?.classList.remove('is-pressed');
  }
  window.addEventListener('keyup', (e) => unlight(e.code), options);
  window.addEventListener('blur', () => [...lit.keys()].forEach(unlight), options);
  open(document.activeElement);
  return {
    panel,
    dismiss: () => field?.blur(),
    destroy() { controller.abort(); close(); },
  };
}
