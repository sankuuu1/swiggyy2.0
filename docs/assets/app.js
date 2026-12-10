(function () {
  'use strict';
  const M = window.Meal,
    V = window.MealViews;
  const app = document.getElementById('app'),
    controls = document.getElementById('settings');
  const header = document.getElementById('header-actions'),
    notice = document.getElementById('notice');
  const prefix = 'campus-meal.v1.',
    memory = new Map();
  const activityKey = (id) => prefix + 'opted-in.' + id;
  const pendingPrefix = prefix + 'pending-opt-in.';
  const keyFor = (mode, id) => prefix + 'session.' + (mode === 'demo' ? 'demo' : id);
  let state,
    sessionKey,
    overlay = null,
    draft = null,
    pairViews = {},
    bootNumber = 0,
    loadedHash = null;
  let toastTimer,
    service = 'unknown',
    syncing = false,
    retryPending = null;
  const serviceURL = new URL('./api/activity', location.href);
  // The API lives at deployment root. With Pages, subpath links work entirely in the browser.
  function read(area, key) {
    try {
      return window[area].getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  }
  function write(area, key, value) {
    memory.set(key, value);
    try {
      window[area].setItem(key, value);
    } catch {
      /* Private browsing can disable storage. */
    }
  }
  function remove(area, key) {
    memory.delete(key);
    try {
      window[area].removeItem(key);
    } catch {}
  }
  function save() {
    if (state) write('sessionStorage', sessionKey, JSON.stringify(state));
  }
  function say(text) {
    document.getElementById('announcer').textContent = text;
  }
  function toast(text) {
    notice.textContent = text;
    notice.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => notice.classList.remove('show'), 2600);
  }
  async function issue(from, meal) {
    const created = await M.issue(from, meal);
    if (created.secret)
      write('localStorage', prefix + 'owner.' + created.source.id, created.secret);
    return created.source;
  }
  function savedSession(key, link) {
    try {
      const value = JSON.parse(read('sessionStorage', key));
      if (
        !value ||
        value.version !== 1 ||
        value.mode !== link.mode ||
        !M.validShare(value.source) ||
        (link.source &&
          M.mealURL(value.source, location.href) !== M.mealURL(link.source, location.href)) ||
        (value.cart && !M.validMeal(value.cart)) ||
        (value.order && (!M.validMeal(value.order.meal) || !value.order.bill)) ||
        (value.nextShare && !M.validShare(value.nextShare))
      )
        return null;
      if (typeof value.shareConfirmation !== 'boolean') {
        value.shareConfirmation = false;
        value.activity = false;
        value.nextActivity = false;
      }
      return value;
    } catch {
      return null;
    }
  }
  function lastSharedOrder() {
    try {
      const source = JSON.parse(read('localStorage', prefix + 'last-shared-order'));
      return M.validShare(source) && source.from === 'aditi' ? source : null;
    } catch {
      return null;
    }
  }
  function markOwnedActivity() {
    if (!state) return false;
    let changed = false;
    if (!state.activity && read('localStorage', activityKey(state.source.id)) === '1') {
      state.activity = true;
      changed = true;
    }
    if (
      state.nextShare &&
      !state.nextActivity &&
      read('localStorage', activityKey(state.nextShare.id)) === '1'
    ) {
      state.nextActivity = true;
      changed = true;
    }
    return changed;
  }
  function snapshot() {
    return {
      mealRoom: state.source.id,
      active: state.active,
      sender: state.senderView,
      receiver: state.receiverView,
      overlay: overlay ? { ...overlay } : null,
    };
  }
  function route(how) {
    if (!how || !state) return;
    try {
      history[how === 'push' ? 'pushState' : 'replaceState'](snapshot(), '');
    } catch {}
  }
  function shownRole() {
    return state.mode === 'link' ? 'receiver' : state.active;
  }
  function draw(how = 'replace', message = '', target = '') {
    if (!state) return;
    const oldFocus = document.activeElement;
    const oldAction = oldFocus?.dataset.action,
      oldRole = oldFocus?.closest('[data-role]')?.dataset.role;
    const caret =
      oldFocus?.id === 'meal-note' ? [oldFocus.selectionStart, oldFocus.selectionEnd] : null;
    const scrolls = {};
    app.querySelectorAll('[data-role]').forEach((el) => {
      scrolls[el.dataset.role] = el.querySelector('.screen-scroll')?.scrollTop || 0;
    });
    const newViews = { sender: state.senderView, receiver: state.receiverView };
    if (newViews.sender !== pairViews.sender || newViews.receiver !== pairViews.receiver) {
      clearTimeout(toastTimer);
      notice.classList.remove('show');
    }
    app.innerHTML = V.scene(state, overlay, draft);
    for (const role of ['sender', 'receiver']) {
      const el = app.querySelector('[data-role="' + role + '"]');
      if (!el) continue;
      if (overlay && overlay.role !== role) {
        el.inert = true;
        el.setAttribute('aria-hidden', 'true');
      }
      if (newViews[role] === pairViews[role])
        el.querySelector('.screen-scroll').scrollTop = scrolls[role] || 0;
    }
    pairViews = newViews;
    header.innerHTML =
      state.mode === 'link'
        ? V.btn('full-demo', 'Try full demo', 'utility')
        : V.btn('settings', V.icon('options', 15) + ' Demo controls', 'utility');
    header.inert = !!overlay;
    const tabs = app.querySelector('.persona-tabs');
    if (tabs) tabs.inert = !!overlay;
    if (overlay) {
      const dialog = app.querySelector('.sheet');
      const oldButton = oldAction
        ? dialog.querySelector('[data-action="' + oldAction + '"]')
        : null;
      (oldButton || dialog.querySelector('button'))?.focus({ preventScroll: true });
    } else if (caret && document.getElementById('meal-note')) {
      const input = document.getElementById('meal-note');
      input.focus({ preventScroll: true });
      input.setSelectionRange(...caret);
    } else if (target) {
      app
        .querySelector('[data-role="' + shownRole() + '"] [data-action="' + target + '"]')
        ?.focus({ preventScroll: true });
    } else if (oldAction) {
      const scope = oldRole ? app.querySelector('[data-role="' + oldRole + '"]') : document;
      scope?.querySelector('[data-action="' + oldAction + '"]')?.focus({ preventScroll: true });
    }
    save();
    route(how);
    if (message) say(message);
  }
  async function boot(forceScenario) {
    const run = ++bootNumber,
      linked = typeof forceScenario === 'string' ? { mode: 'demo' } : M.parseLink(location.hash);
    loadedHash = location.hash;
    overlay = null;
    draft = null;
    pairViews = {};
    if (linked.mode === 'invalid') {
      state = null;
      header.innerHTML = '';
      header.inert = false;
      app.innerHTML =
        '<section class="failure card"><h1>This meal link is incomplete</h1><p>Ask your friend to copy the meal link again, or explore the campus demo.</p>' +
        V.btn('full-demo', 'Open the demo', 'primary wide') +
        '</section>';
      return;
    }
    const key = keyFor(linked.mode, linked.source?.id);
    let session = typeof forceScenario === 'string' ? null : savedSession(key, linked);
    if (!session) {
      const returningOrder = linked.mode === 'demo' && !forceScenario ? lastSharedOrder() : null;
      const source = linked.source || returningOrder || (await issue('aditi', M.defaultMeal));
      session = M.newSession(source, linked.mode, forceScenario || 'normal');
      if (returningOrder) session.senderView = 'receipt';
    }
    if (run !== bootNumber) return;
    state = session;
    sessionKey = key;
    if (
      (linked.mode === 'link' && state.receiverView === 'chat') ||
      (forceScenario && forceScenario !== 'normal')
    ) {
      const type = M.openMeal(state);
      if (type) overlay = { role: 'receiver', type };
    }
    markOwnedActivity();
    draw('replace');
    void syncActivity();
  }
  function exposeSheet(role, type) {
    state.active = role;
    overlay = { role, type };
    if (type === 'edit') draft = { ...state.cart };
    draw('push');
  }
  function dismissSheet() {
    const previous = overlay;
    overlay = null;
    draft = null;
    const action = {
      share: previous?.role === 'sender' ? 'share' : 'reshare',
      edit: 'edit',
      offer: 'offer',
      stock: 'open-meal',
      collision: 'open-meal',
    }[previous?.type];
    draw('replace', '', action);
  }
  function openCart() {
    overlay = null;
    draft = null;
    const type = M.openMeal(state);
    if (type) overlay = { type, role: 'receiver' };
    draw('push', type ? 'Review the meal before continuing' : 'Your shared meal is ready');
  }
  function showDialog(contents) {
    controls.innerHTML = contents;
    if (!controls.open) controls.showModal();
  }
  function sourceForSheet() {
    return overlay?.role === 'receiver' ? state.nextShare : state.source;
  }
  function showCopyFallback(url) {
    showDialog(
      '<div class="sheet-title"><h2 id="dialog-heading">Copy meal link</h2>' +
        V.btn('close-settings', V.icon('close', 18), 'icon-button', 'Close link') +
        '</div>' +
        '<p>Select and copy this link.</p><input id="manual-url" class="manual-url" aria-label="Meal link" readonly value="' +
        V.esc(url) +
        '">' +
        V.btn('close-settings', 'Done', 'secondary wide')
    );
    const input = document.getElementById('manual-url');
    input.focus();
    input.select();
  }
  async function shareOutside(native) {
    const src = sourceForSheet();
    if (!src) return;
    const url = M.mealURL(src, location.href);
    if (native && navigator.share) {
      try {
        await navigator.share({
          title: 'Paneer biryani · Deccan Kitchen',
          text: 'Try my ' + M.options(src.meal) + ' paneer biryani.',
          url,
        });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);
      toast(location.protocol === 'file:' ? 'Local preview link copied' : 'Meal link copied');
    } catch {
      showCopyFallback(url);
    }
  }
  async function api(body) {
    const response = await fetch(serviceURL, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(4500),
    });
    if (
      !body &&
      (response.status === 404 ||
        response.status === 405 ||
        (response.ok && !response.headers.get('content-type')?.includes('application/json')))
    )
      return { mode: 'browser' };
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
      throw new Error('Activity service unavailable');
    return response.json();
  }
  async function detectService() {
    if (service !== 'unknown') return;
    if (
      !['http:', 'https:'].includes(location.protocol) ||
      location.hostname.endsWith('.github.io')
    ) {
      service = 'local';
      return;
    }
    try {
      service = (await api()).mode === 'connected' ? 'connected' : 'local';
    } catch {
      /* Static hosts serve links directly; connection failures can recover on return. */
    }
  }
  async function syncActivity() {
    if (syncing || !state || document.hidden) return;
    syncing = true;
    try {
      await detectService();
      if (service !== 'connected') return;
      for (const id of pendingReceipts()) {
        await api({ action: 'confirm', id, consent: true });
        remove('localStorage', pendingPrefix + id);
      }
      const activeState = state;
      for (const src of [activeState.source, activeState.nextShare]) {
        if (!src || read('localStorage', activityKey(src.id)) === '1') continue;
        const secret = read('localStorage', prefix + 'owner.' + src.id);
        if (secret && (await api({ action: 'read', secret })).confirmed)
          write('localStorage', activityKey(src.id), '1');
      }
      if (state === activeState && markOwnedActivity())
        draw('replace', 'A friend ordered from your link');
    } catch {
      /* Keep the pending receipt for the next visible or online session. */
    } finally {
      syncing = false;
    }
  }
  function pendingReceipts() {
    // Independent keys keep simultaneous checkouts in different tabs from overwriting each other.
    const keys = new Set(memory.keys());
    try {
      for (let i = 0; i < localStorage.length; i++) keys.add(localStorage.key(i));
    } catch {}
    const ids = [];
    for (const key of keys) {
      if (typeof key !== 'string' || !key.startsWith(pendingPrefix)) continue;
      const id = key.slice(pendingPrefix.length);
      if (
        /^[0-9a-f]{32}$/.test(id) &&
        Date.now() - Number(read('localStorage', key)) < 7 * 86400000
      )
        ids.push(id);
      else remove('localStorage', key);
    }
    return ids;
  }
  function pay() {
    if (!state.cart || state.order || state.receiverView !== 'cart') return;
    if (!M.checkout(state)) return;
    const id = state.source.id;
    if (state.shareConfirmation === true) {
      write('localStorage', activityKey(id), '1');
      if (service !== 'local') write('localStorage', pendingPrefix + id, String(Date.now()));
    }
    state.active = 'receiver';
    overlay = null;
    draw('replace', 'Order confirmed');
    toast('Demo order confirmed');
    void syncActivity();
    clearTimeout(retryPending);
    retryPending = setTimeout(() => void syncActivity(), 4800);
  }
  function fullDemo() {
    const url = new URL(location.href);
    url.hash = '';
    url.search = '';
    location.assign(url.href);
    if (!location.hash && !state) void boot('normal');
  }
  function view(role, value, how = 'push') {
    overlay = null;
    draft = null;
    state.active = role;
    state[role + 'View'] = value;
    draw(how);
  }
  async function handle(action) {
    if (action === 'full-demo') {
      fullDemo();
      return;
    }
    if (action === 'close-settings') {
      controls.close();
      return;
    }
    if (!state) return;
    if (action.startsWith('scenario-')) {
      controls.close();
      await boot(action.slice(9));
      say('Scenario ready');
      return;
    }
    if (action.startsWith('switch-')) {
      state.active = action.slice(7);
      draw('replace');
      return;
    }
    switch (action) {
      case 'settings':
        showDialog(V.settings(state));
        break;
      case 'sender-orders':
        view('sender', 'orders');
        break;
      case 'sender-receipt':
        view('sender', 'receipt');
        break;
      case 'share':
        write('localStorage', prefix + 'last-shared-order', JSON.stringify(state.source));
        exposeSheet('sender', 'share');
        break;
      case 'compose':
        view('sender', 'compose');
        document
          .getElementById('send-form')
          ?.querySelector('button')
          ?.focus({ preventScroll: true });
        break;
      case 'chat':
        view('receiver', 'chat');
        break;
      case 'open-meal':
        openCart();
        break;
      case 'close-sheet':
        dismissSheet();
        break;
      case 'edit':
      case 'offer':
        if (state.cart && !state.order) exposeSheet('receiver', action);
        break;
      case 'save-edit':
        if (!draft || !state.cart) return;
        Object.assign(state.cart, { size: draft.size, extra: state.soldOut ? false : draft.extra });
        dismissSheet();
        say('Meal updated');
        break;
      case 'apply-offer':
        state.cart.offer = !state.cart.offer;
        dismissSheet();
        say(state.cart.offer ? 'MEAL20 applied' : 'Coupon removed');
        break;
      case 'minus':
      case 'plus':
        if (!state.cart || state.order) return;
        state.cart.qty = Math.max(1, Math.min(10, state.cart.qty + (action === 'plus' ? 1 : -1)));
        state.active = 'receiver';
        draw(
          'replace',
          'Quantity ' +
            state.cart.qty +
            '. To pay ' +
            M.money(M.bill(state.cart, state.cart.offer).total)
        );
        break;
      case 'replace':
        state.hasExisting = false;
        openCart();
        break;
      case 'keep':
        overlay = null;
        view('receiver', 'existing', 'replace');
        toast('Dosa Corner cart kept');
        break;
      case 'remove-extra':
        M.acceptStock(state);
        overlay = null;
        draw('replace', 'Extra raita removed');
        break;
      case 'pay':
        pay();
        break;
      case 'tracking':
        if (state.order) view('receiver', 'tracking');
        break;
      case 'deliver':
        if (!state.order) return;
        state.order.delivered = true;
        view('receiver', 'receipt');
        say('Order delivered. You can now share your meal.');
        break;
      case 'buyer-receipt':
        if (state.order?.delivered) view('receiver', 'receipt');
        break;
      case 'reshare': {
        if (!state.order?.delivered) return;
        const current = state;
        const source =
          current.nextShare || (await issue(M.recipient(current.source), current.order.meal));
        if (state !== current) return;
        current.nextShare ||= source;
        exposeSheet('receiver', 'share');
        break;
      }
      case 'native-share':
      case 'copy':
        await shareOutside(action === 'native-share');
        break;
    }
  }
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button && !button.disabled) void handle(button.dataset.action);
    if (event.target === controls) {
      const r = controls.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        controls.close();
    }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'share-confirmation' && state && !state.order) {
      state.shareConfirmation = event.target.checked;
      save();
    }
  });
  document.addEventListener('submit', (event) => {
    if (event.target.id !== 'send-form' || !state) return;
    event.preventDefault();
    state.note = document.getElementById('meal-note').value.trim().slice(0, 120);
    state.draftNote = '';
    state.sent = true;
    state.senderView = 'receipt';
    view('receiver', 'chat');
    say('Meal link received');
    app.querySelector('[data-action="open-meal"]')?.focus({ preventScroll: true });
  });
  document.addEventListener('input', (event) => {
    if (event.target.id === 'meal-note') {
      state.draftNote = event.target.value.slice(0, 120);
      save();
    }
    if (!draft) return;
    if (event.target.name === 'portion') draft.size = event.target.value;
    if (event.target.id === 'extra') draft.extra = event.target.checked && !state.soldOut;
    const total = document.getElementById('edit-total');
    if (total) total.textContent = M.money(M.bill(draft).items);
  });
  document.addEventListener('keydown', (event) => {
    if (!overlay || controls.open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      dismissSheet();
      return;
    }
    if (event.key !== 'Tab') return;
    const list = [
      ...app.querySelectorAll('.sheet button:not(:disabled), .sheet input:not(:disabled)'),
    ];
    if (event.shiftKey && document.activeElement === list[0]) {
      event.preventDefault();
      list.at(-1)?.focus();
    }
    if (!event.shiftKey && document.activeElement === list.at(-1)) {
      event.preventDefault();
      list[0]?.focus();
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(prefix + 'opted-in.') && markOwnedActivity())
      draw('replace', 'A friend ordered from your link');
  });
  window.addEventListener('popstate', (event) => {
    if (loadedHash !== location.hash) {
      void boot();
      return;
    }
    const nav = event.state;
    if (!state || nav?.mealRoom !== state.source.id) return;
    state.active = nav.active;
    state.senderView = nav.sender;
    state.receiverView = nav.receiver;
    overlay = nav.overlay;
    draft = null;
    if (!state.cart && state.receiverView === 'cart')
      overlay = M.openMeal(state)
        ? { role: 'receiver', type: state.hasExisting ? 'collision' : 'stock' }
        : null;
    if (state.order && ['cart', 'existing', 'review'].includes(state.receiverView)) {
      state.receiverView = state.order.delivered ? 'receipt' : 'tracking';
      overlay = null;
    }
    if (state.receiverView === 'receipt' && !state.order?.delivered)
      state.receiverView = state.order ? 'tracking' : 'chat';
    if (state.receiverView === 'tracking' && !state.order)
      state.receiverView = state.cart ? 'cart' : 'chat';
    if (overlay?.type === 'edit') draft = { ...state.cart };
    if (
      (overlay?.type === 'collision' && !state.hasExisting) ||
      (overlay?.type === 'stock' && state.cart)
    )
      overlay = null;
    draw(null);
  });
  window.addEventListener('hashchange', () => {
    if (loadedHash !== location.hash) void boot();
  });
  window.addEventListener('online', () => void syncActivity());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (markOwnedActivity()) draw('replace');
      void syncActivity();
    }
  });
  setInterval(() => {
    if (service !== 'local' && !document.hidden) void syncActivity();
  }, 10000);
  void boot();
})();
