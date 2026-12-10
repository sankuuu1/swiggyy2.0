(function () {
  'use strict';
  const M = window.Meal,
    P = M.people;
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v]
    );
  const icon = (name, size = 20) =>
    '<svg class="icon" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    (window.mealIcons[name] || '') +
    '"/></svg>';
  const photo = (cls = '') =>
    '<img class="meal-photo ' +
    cls +
    '" src="./assets/paneer-biryani.webp" alt="Paneer biryani with basmati rice, browned paneer and raita">';
  const avatar = (who, small = '') =>
    '<span aria-hidden="true" class="avatar ' +
    who +
    ' ' +
    small +
    '">' +
    P[who].initial +
    '</span>';
  const veg = '<span class="veg" aria-label="Vegetarian"><i></i></span>';
  function btn(action, body, cls = 'primary', aria = '', disabled = false) {
    return (
      '<button type="button" class="' +
      cls +
      '" data-action="' +
      action +
      '"' +
      (aria ? ' aria-label="' + esc(aria) + '"' : '') +
      (disabled ? ' disabled' : '') +
      '>' +
      body +
      '</button>'
    );
  }
  const back = (action, label = 'Go back') => btn(action, icon('back'), 'icon-button', label);
  function head(title, sub, leading = '', trailing = '') {
    return (
      '<header class="phone-head">' +
      leading +
      '<div><h3>' +
      title +
      '</h3><small>' +
      sub +
      '</small></div>' +
      trailing +
      '</header>'
    );
  }
  function appScreen(header, body, footer = '', cls = '') {
    return (
      '<section class="app-screen ' +
      cls +
      '">' +
      header +
      '<div class="screen-scroll">' +
      body +
      '</div>' +
      footer +
      '</section>'
    );
  }
  function delivered(time) {
    return (
      '<span class="status-label">' +
      icon('bagcheck', 15) +
      ' Delivered' +
      (time ? ' at ' + time : '') +
      '</span>'
    );
  }
  function orders(s) {
    const body =
      '<div class="page-title"><h2>Past orders</h2><p>Your recent food deliveries</p></div>' +
      '<article class="card history-main"><div class="hero-photo">' +
      photo() +
      '<span class="photo-pill">' +
      icon('check', 13) +
      ' Delivered</span></div>' +
      '<div class="pad"><h2>Deccan Kitchen</h2><div class="muted">Today, 12:42 PM · prototype outlet</div>' +
      '<div class="bill-line meal-line"><strong>1 × Paneer biryani</strong><b>₹189</b></div>' +
      btn('sender-receipt', 'View order', 'primary wide') +
      '</div></article>' +
      '<article class="card earlier"><div class="row"><span class="tile wheat">' +
      icon('food') +
      '</span><div><h4>Dosa Corner</h4><small>Yesterday · Delivered</small></div></div>' +
      '<div class="bill-line"><span>1 × Masala dosa</span><strong>₹95</strong></div></article>';
    return appScreen(
      head('Your orders', P[s.source.from].name + '’s account', '', icon('receipt')),
      body
    );
  }
  function receipt(s, own) {
    const who = own ? M.recipient(s.source) : s.source.from,
      person = P[who],
      meal = own ? s.order.meal : s.source.meal;
    const buyer = own ? P[person.next].name : P[M.recipient(s.source)].name;
    const activity = own ? s.nextActivity : s.activity;
    const seen = activity
      ? '<div class="activity success">' +
        icon('check-circle', 18) +
        '<span><b>' +
        buyer +
        '</b> ordered from your link</span></div>'
      : !own && s.sent && s.mode === 'demo'
        ? '<div class="activity">' + icon('link', 16) + ' Shared with ' + buyer + '</div>'
        : '';
    const title = activity ? 'Your recommendation' : own ? 'Pass it on' : 'Had a good meal?';
    const help = activity ? '' : '<p>Send a friend the items and extras you picked.</p>';
    const body =
      '<div class="hero-photo receipt-photo">' +
      photo() +
      '</div>' +
      '<article class="card pad receipt-place">' +
      delivered(own ? '1:38 PM' : '12:42 PM') +
      '<h2>Deccan Kitchen</h2><div class="muted">Prototype outlet</div>' +
      '<div class="address-line">' +
      icon('pin', 16) +
      ' ' +
      person.address +
      '</div></article>' +
      '<article class="card pad"><div class="small-label">Your meal</div><div class="item-spread"><div>' +
      veg +
      ' <b>Paneer biryani</b></div><strong>' +
      M.money(M.bill(meal).items) +
      '</strong></div>' +
      '<div class="item-sub">' +
      meal.qty +
      ' × ' +
      M.options(meal) +
      '</div></article>';
    const footer =
      '<footer class="phone-dock receipt-dock"><div class="dock-heading">' +
      title +
      '</div>' +
      help +
      seen +
      btn(own ? 'reshare' : 'share', icon('share', 18) + ' Share this order', 'primary wide') +
      '</footer>';
    return appScreen(
      head('Order details', 'Swiggy Food', back(own ? 'tracking' : 'sender-orders'), ''),
      body,
      footer
    );
  }
  function linkCard(source, action, outgoing = false) {
    const role = action ? 'button' : 'div',
      attrs = action
        ? ' type="button" data-action="' + action + '" aria-label="Open shared meal in Swiggy"'
        : '';
    return (
      '<' +
      role +
      attrs +
      ' class="message-card ' +
      (outgoing ? 'outgoing' : '') +
      '">' +
      photo() +
      '<span class="message-info"><span class="food-word">Swiggy Food</span><strong>Paneer biryani</strong>' +
      '<span>Deccan Kitchen · prototype outlet</span><small>' +
      source.meal.qty +
      ' × ' +
      M.options(source.meal) +
      '</small>' +
      '<span class="message-link">' +
      icon('link', 14) +
      ' Open in Swiggy</span></span></' +
      role +
      '>'
    );
  }
  function chat(s, composing) {
    const src = s.source,
      other = composing ? M.recipient(src) : src.from,
      person = P[other];
    const header =
      '<header class="phone-head chat-head">' +
      (composing ? back('sender-receipt') : '') +
      avatar(other, 'small') +
      '<div><h3>' +
      person.name +
      '</h3><small>WhatsApp preview</small></div>' +
      icon('chat', 19) +
      '</header>';
    const question =
      '<div class="bubble ' +
      (composing ? 'incoming' : 'outgoing') +
      '">What did you order for lunch?<time>1:05 PM ' +
      (composing ? '' : icon('ticks', 12)) +
      '</time></div>';
    let message = '';
    if (composing || s.sent) {
      const note =
        !composing && s.note
          ? '<div class="bubble incoming friend-note">' + esc(s.note) + '<time>1:07 PM</time></div>'
          : '';
      message =
        (composing ? '<span class="compose-label">Ready to send</span>' : '') +
        note +
        linkCard(src, composing ? '' : 'open-meal', composing);
    }
    const body =
      '<div class="chat-content"><div class="date-pill">Today</div>' +
      question +
      message +
      '</div>';
    const footer = composing
      ? '<form id="send-form" class="message-composer"><input aria-label="Optional message to ' +
        person.name +
        '" id="meal-note" maxlength="120" autocomplete="off" placeholder="Add a message…" value="' +
        esc(s.draftNote || '') +
        '"><button type="submit" class="send-button" aria-label="Send meal link to ' +
        person.name +
        '">' +
        icon('send', 22) +
        '</button></form>'
      : '<div class="conversation-foot">' +
        icon('chat', 15) +
        ' ' +
        (s.sent ? 'Meal link received' : 'Waiting for ' + person.name + '’s meal link') +
        '</div>';
    return appScreen(header, body, footer, 'chat-screen');
  }
  function cart(s) {
    const m = s.cart || s.source.meal,
      totals = M.bill(m, !!m.offer);
    const owner = P[s.source.from].name,
      buyer = P[M.recipient(s.source)];
    const address =
      '<div class="card address">' +
      icon('home', 18) +
      '<b>' +
      buyer.hostel +
      '</b><span>· ' +
      buyer.address.split(', ')[1] +
      '</span></div>';
    const provenance =
      '<div class="provenance">' + icon('link', 17) + ' Shared by ' + owner + '</div>';
    const item =
      '<article class="card pad restaurant-card"><h3>Deccan Kitchen</h3><small>Prototype outlet</small><div class="item-row">' +
      photo('square') +
      '<div class="item-name"><div>' +
      veg +
      ' <b>Paneer biryani</b></div><small>' +
      M.options(m) +
      '</small>' +
      btn('edit', 'Edit ' + icon('down', 12), 'text-action', 'Edit meal customisations') +
      '</div>' +
      '<div class="item-price"><div class="stepper">' +
      btn('minus', '−', 'step', 'Decrease quantity', m.qty <= 1) +
      '<b>' +
      m.qty +
      '</b>' +
      btn('plus', '+', 'step', 'Increase quantity', m.qty >= 10) +
      '</div><strong>' +
      M.money(totals.items) +
      '</strong></div></div></article>';
    const offer = btn(
      'offer',
      '<span class="tile mint">' +
        icon('tag', 18) +
        '</span><span><b>' +
        (m.offer ? 'MEAL20 applied' : 'Save ₹20 with MEAL20') +
        '</b><small>' +
        (m.offer ? 'You saved ₹20 on this order' : 'View offers for this order') +
        '</small></span>' +
        icon('right', 16),
      'card offer-row' + (m.offer ? ' applied' : ''),
      'View offers for this order'
    );
    const bill =
      '<article class="card pad breakdown"><h4>Bill details</h4><dl><dt>Item total</dt><dd>' +
      M.money(totals.items) +
      '</dd><dt>Fees and taxes</dt><dd>' + M.money(totals.fees) + '</dd>' +
      (totals.discount ? '<dt>Total before offer</dt><dd>' + M.money(totals.items + totals.fees) + '</dd>' : '') +
      '<dt>' + (totals.discount ? 'MEAL20 savings' : 'Coupon savings') + '</dt><dd class="green">' +
      (totals.discount ? '−' + M.money(totals.discount) : '—') +
      '</dd><dt class="sum">To pay</dt><dd class="sum" data-testid="total">' +
      M.money(totals.total) +
      '</dd></dl></article>';
    const footer =
      '<footer class="phone-dock pay-dock"><div class="row"><span class="tile lilac">' +
      icon('bank', 18) +
      '</span><div><b>Pay using UPI</b><small>' +
      buyer.name +
      '’s demo payment method</small></div></div>' +
      '<label class="consent-row"><input type="checkbox" id="share-confirmation"' +
      (s.shareConfirmation ? ' checked' : '') + '>Let ' + owner + ' see that I ordered this meal</label>' +
      btn('pay', 'Pay ' + M.money(totals.total), 'primary green-btn wide') +
      '</footer>';
    return appScreen(
      head('Your cart', 'Swiggy Food', s.mode === 'demo' ? back('chat') : '', icon('bag')),
      address + provenance + item + offer + bill,
      footer
    );
  }
  function tracking(s) {
    const o = s.order,
      buyer = P[M.recipient(s.source)],
      done = o.delivered;
    const labels = [
      'Confirmed by the restaurant',
      'Preparing your food',
      'Out for delivery',
      'Delivered',
    ];
    const body =
      '<article class="card confirmation"><span class="tile">' +
      icon(done ? 'check-circle' : 'bagcheck', 23) +
      '</span><div><h2>' +
      (done ? 'Order delivered' : 'Order confirmed') +
      '</h2><p>' +
      (done ? 'Your meal has reached ' + buyer.hostel + '.' : 'Deccan Kitchen has your order.') +
      '</p></div><div class="eta">' +
      icon('clock', 16) +
      (done ? 'Delivered at 1:38 PM' : 'Arriving in 25–30 mins') +
      '</div></article>' +
      '<img class="delivery-map" src="./assets/campus-route.svg" alt="Illustrated route from the prototype outlet to the hostel">' +
      '<article class="card pad"><h4>Order updates</h4><ol class="timeline">' +
      labels
        .map((l, i) => '<li class="' + (done || i === 0 ? 'reached' : '') + '">' + l + '</li>')
        .join('') +
      '</ol></article>' +
      '<article class="card pad"><div class="row">' +
      icon('home', 18) +
      '<b>' +
      buyer.address +
      '</b></div><div class="bill-line"><span>Paid via demo UPI</span><strong>' +
      M.money(o.bill.total) +
      '</strong></div><small>Order #' +
      esc(o.id) +
      '</small></article>';
    const footer =
      '<footer class="phone-dock">' +
      btn(
        done ? 'buyer-receipt' : 'deliver',
        done ? 'View delivered order' : 'Simulate delivery',
        done ? 'primary wide' : 'secondary wide'
      ) +
      '</footer>';
    return appScreen(head('Track order', 'Swiggy Food', '', icon('receipt')), body, footer);
  }
  function existing(s) {
    const body =
      '<article class="card pad"><div class="small-label">Current cart</div><h2>Dosa Corner</h2><small>Prototype outlet</small><div class="bill-line"><span>' +
      veg +
      ' 1 × Masala dosa</span><b>₹95</b></div></article>' +
      '<article class="card pad"><h4>' +
      P[s.source.from].name +
      '’s meal link</h4><p>Paneer biryani · ' +
      M.options(s.source.meal) +
      '</p>' +
      btn('open-meal', 'Review shared meal', 'secondary wide') +
      '</article>';
    return appScreen(
      head('Your cart', 'Swiggy Food', s.mode === 'demo' ? back('chat') : '', icon('bag')),
      body
    );
  }
  function stockReview(s) {
    return appScreen(
      head('Review shared meal', 'Deccan Kitchen', s.mode === 'demo' ? back('chat') : ''),
      '<div class="hero-photo receipt-photo">' +
        photo() +
        '</div><article class="card pad"><h3>Paneer biryani</h3><p>Extra raita is sold out at this prototype outlet.</p>' +
        btn('open-meal', 'Review available items', 'secondary wide') +
        '</article>'
    );
  }
  function senderContent(s) {
    if (s.senderView === 'compose') return chat(s, true);
    if (s.senderView === 'receipt') return receipt(s, false);
    return orders(s);
  }
  function receiverContent(s) {
    switch (s.receiverView) {
      case 'cart':
        return cart(s);
      case 'tracking':
        return tracking(s);
      case 'receipt':
        return receipt(s, true);
      case 'existing':
        return existing(s);
      case 'review':
        return stockReview(s);
      default:
        return chat(s, false);
    }
  }
  function journey(s) {
    if (s.order && s.order.delivered)
      return [
        3,
        'Share the delivered version',
        'Open the delivered order to pass on the portion and extras you chose.',
      ];
    if (s.activity || s.order)
      return [
        3,
        'See the recommendation come back',
        'The original receipt shows when a friend orders through the link.',
      ];
    if (s.receiverView === 'cart' || s.receiverView === 'existing' || s.receiverView === 'review')
      return [
        2,
        'Make the order yours',
        'Edit the meal, try MEAL20, and use the demo UPI payment.',
      ];
    if (s.sent)
      return [
        2,
        'Open the shared meal',
        'Tap the meal card in ' +
          P[M.recipient(s.source)].name +
          '’s chat to go straight to checkout.',
      ];
    if (s.senderView !== 'orders')
      return [
        1,
        'Send the meal link',
        'Use Share this order and send the exact meal to ' + P[M.recipient(s.source)].name + '.',
      ];
    return [
      0,
      'Find the lunch order',
      'Open ' + P[s.source.from].name + '’s delivered order from Deccan Kitchen.',
    ];
  }
  function rail(s) {
    const [n, title, hint] = journey(s);
    const names = ['Find an order', 'Share the meal', 'Open the cart', 'Confirm the order'];
    const finished = !!(s.activity || s.order);
    return (
      '<aside class="guide"><h1>Share this<br>order<span>.</span></h1><p class="intro">A friend’s favourite meal, ready in your own Swiggy cart.</p>' +
      '<ol class="journey" aria-label="Journey progress">' +
      names
        .map(
          (v, i) =>
            '<li class="' +
            (finished || i < n ? 'done' : i === n ? 'current' : '') +
            '"' +
            (!finished && i === n ? ' aria-current="step"' : '') +
            '><i>' +
            (finished || i < n ? icon('check', 12) : '') +
            '</i>' +
            v +
            '</li>'
        )
        .join('') +
      '</ol>' +
      '<div class="guide-tip"><span>' +
      icon('bulb', 16) +
      ' Try it</span><b>' +
      title +
      '</b><p>' +
      hint +
      '</p></div></aside>'
    );
  }
  function sheet(title, content) {
    return (
      '<div class="sheet-layer"><div class="scrim" data-action="close-sheet"></div><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="grabber"></div><div class="sheet-title"><h2 id="sheet-title">' +
      title +
      '</h2>' +
      btn('close-sheet', icon('close', 18), 'icon-button', 'Close sheet') +
      '</div>' +
      content +
      '</section></div>'
    );
  }
  function modalContent(s, overlay, draft) {
    const from = overlay.role === 'sender' ? s.source.from : M.recipient(s.source),
      buyer = P[M.recipient(s.source)];
    if (overlay.type === 'share') {
      const src = overlay.role === 'sender' ? s.source : s.nextShare,
        to = P[M.recipient(src)];
      const contact =
        overlay.role === 'sender' && s.mode === 'demo'
          ? btn(
              'compose',
              avatar(M.recipient(src)) +
                '<span><b>' +
                to.name +
                '</b><small>WhatsApp preview</small></span>' +
                icon('right', 16),
              'contact',
              'Choose ' + to.name + ' on WhatsApp'
            )
          : '';
      const native =
        typeof navigator.share === 'function'
          ? btn('native-share', icon('share', 17) + ' More apps', 'secondary wide')
          : '';
      return sheet(
        'Share this order',
        '<div class="shared-preview">' +
          photo('square') +
          '<div><h4>Paneer biryani</h4><small>Deccan Kitchen · prototype outlet</small><p>' +
          src.meal.qty +
          ' × ' +
          M.options(src.meal) +
          '</p></div></div>' +
          (contact
            ? '<div class="small-label">Send to</div>' + contact
            : '<div class="share-owner">Meal link from ' + P[from].name + '</div>') +
          '<div class="sheet-actions">' +
          btn('copy', icon('link', 17) + ' Copy meal link', 'primary wide') +
          native +
          '</div>'
      );
    }
    if (overlay.type === 'edit') {
      const item = (size, price) =>
        '<label class="choice"><span>' +
        M.titleCase(size) +
        '</span><span>' +
        M.money(price) +
        '</span><input type="radio" name="portion" value="' +
        size +
        '"' +
        (draft.size === size ? ' checked' : '') +
        '></label>';
      return sheet(
        'Customise your biryani',
        '<div class="sheet-dish">' +
          veg +
          ' Paneer biryani</div><fieldset><legend>Portion size</legend>' +
          item('regular', M.menuItem.regular) +
          item('large', M.menuItem.large) +
          '</fieldset>' +
          '<fieldset><legend>Add-ons</legend><label class="choice"><span>Extra raita</span><span>' +
          (s.soldOut ? 'Sold out' : '+ ' + M.money(M.menuItem.raita)) +
          '</span><input type="checkbox" id="extra"' +
          (draft.extra ? ' checked' : '') +
          (s.soldOut ? ' disabled' : '') +
          '></label></fieldset>' +
          '<div class="sheet-actions">' +
          btn(
            'save-edit',
            'Save changes · <span id="edit-total">' + M.money(M.bill(draft).items) + '</span>',
            'primary green-btn wide'
          ) +
          '</div>'
      );
    }
    if (overlay.type === 'offer')
      return sheet(
        'Offers for you',
        '<p>Available on ' +
          buyer.name +
          '’s order.</p><div class="coupon"><div class="row">' +
          icon('tag', 21) +
          '<strong>₹20 off your order</strong></div><b>MEAL20</b><p>On an item total of ₹149 or more.</p></div><div class="sheet-actions">' +
          btn(
            'apply-offer',
            s.cart.offer ? 'Remove MEAL20' : 'Apply MEAL20',
            'primary green-btn wide'
          ) +
          '</div>'
      );
    if (overlay.type === 'collision')
      return sheet(
        'Replace your current cart?',
        '<p>Your cart already has food from Dosa Corner.</p><div class="compare"><small>Current cart</small><b>Dosa Corner</b><span>1 × Masala dosa</span></div><div class="compare incoming-meal"><small>From ' +
          P[s.source.from].name +
          '</small><b>Deccan Kitchen</b><span>' +
          s.source.meal.qty +
          ' × Paneer biryani · ' +
          M.options(s.source.meal) +
          '</span></div><div class="sheet-actions">' +
          btn('replace', 'Replace with shared meal', 'primary green-btn wide') +
          btn('keep', 'Keep my current cart', 'plain wide') +
          '</div>'
      );
    return sheet(
      'An add-on has sold out',
      '<p>The biryani is available without extra raita.</p><div class="stock-warning">' +
        icon('alert') +
        '<div><b>Extra raita</b><small>Unavailable at Deccan Kitchen</small></div></div><div class="sheet-actions">' +
        btn('remove-extra', 'Remove extra raita and continue', 'primary green-btn wide') +
        btn('close-sheet', 'Go back', 'plain wide') +
        '</div>'
    );
  }
  function device(s, role, overlay, draft) {
    const sender = role === 'sender',
      who = sender ? s.source.from : M.recipient(s.source),
      person = P[who];
    const modal = overlay && overlay.role === role;
    const time = sender
      ? s.activity
        ? '1:10'
        : '1:06'
      : s.order
        ? s.order.delivered
          ? '1:38'
          : '1:10'
        : '1:07';
    return (
      '<article class="device-col ' +
      (role === s.active ? 'selected' : '') +
      '" data-role="' +
      role +
      '" aria-label="' +
      person.name +
      '’s phone"><div class="person-head">' +
      avatar(who, 'small') +
      '<div><b>' +
      person.name +
      '</b><small>' +
      (sender ? 'Sender' : 'Receiver') +
      ' · ' +
      person.hostel +
      '</small></div></div>' +
      '<div class="handset"><div class="statusbar" aria-hidden="true"><b>' +
      time +
      '</b><span>' +
      icon('columns', 16) +
      icon('wifi', 16) +
      '<i class="battery"></i></span></div>' +
      '<div class="device-content"' +
      (modal ? ' inert aria-hidden="true"' : '') +
      '>' +
      (sender ? senderContent(s) : receiverContent(s)) +
      '</div><div class="home-strip" aria-hidden="true"><i></i></div>' +
      (modal ? modalContent(s, overlay, draft) : '') +
      '</div></article>'
    );
  }
  function scene(s, overlay, draft) {
    if (s.mode === 'link')
      return '<div class="receiver-only">' + device(s, 'receiver', overlay, draft) + '</div>';
    const roles = [
      ['sender', s.source.from],
      ['receiver', M.recipient(s.source)],
    ];
    const receiptShortcut =
      s.activity && s.active === 'receiver' && !overlay
        ? btn('sender-receipt', 'See ' + P[s.source.from].name + '’s receipt', 'receipt-jump')
        : '';
    const tabs = roles
      .map(
        ([role, who]) =>
          '<button type="button" data-action="switch-' +
          role +
          '" aria-pressed="' +
          (role === s.active) +
          '" class="persona-tab ' +
          (role === s.active ? 'active' : '') +
          '">' +
          avatar(who, 'tiny') +
          '<b>' +
          P[who].name +
          '</b> <small>' +
          (role === 'sender' ? 'Sender' : 'Receiver') +
          '</small></button>'
      )
      .join('');
    return (
      '<div class="mobile-head"><div class="mobile-title"><h1>Share this order</h1>' +
      receiptShortcut +
      '</div><div class="persona-tabs" aria-label="Switch perspective">' +
      tabs +
      '</div></div><div class="stage">' +
      rail(s) +
      roles.map(([role]) => device(s, role, overlay, draft)).join('') +
      '</div>'
    );
  }
  function settings(s) {
    const entries = [
      [
        'normal',
        'Start from Aditi’s orders',
        'Follow the complete sender and receiver journey.',
        'refresh',
      ],
      [
        'existing',
        'Try an existing cart',
        'Decide whether to keep or replace a dosa order.',
        'bag',
      ],
      [
        'stock',
        'Try a sold-out add-on',
        'Review the meal when extra raita is unavailable.',
        'alert',
      ],
    ];
    return (
      '<div class="sheet-title"><h2 id="dialog-heading">Demo controls</h2>' +
      btn('close-settings', icon('close', 18), 'icon-button', 'Close controls') +
      '</div>' +
      entries
        .map(([id, t, d, ico]) =>
          btn(
            'scenario-' + id,
            '<span class="tile peach">' +
              icon(ico, 19) +
              '</span><span><b>' +
              t +
              '</b><small>' +
              d +
              '</small></span>',
            'scenario'
          )
        )
        .join('')
    );
  }
  window.MealViews = { scene, settings, btn, icon, esc };
})();
