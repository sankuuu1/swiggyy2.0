(function (root) {
  'use strict';
  const people = {
    aditi: {
      name: 'Aditi',
      initial: 'A',
      address: 'Hostel A, main gate',
      hostel: 'Hostel A',
      next: 'kabir',
    },
    kabir: {
      name: 'Kabir',
      initial: 'K',
      address: 'Hostel B, north gate',
      hostel: 'Hostel B',
      next: 'meera',
    },
    meera: {
      name: 'Meera',
      initial: 'M',
      address: 'Hostel C, east gate',
      hostel: 'Hostel C',
      next: 'aditi',
    },
  };
  const menuItem = Object.freeze({
    outlet: 'deccan-kitchen-north-campus',
    dish: 'paneer-biryani',
    regular: 169,
    large: 219,
    raita: 20,
  });
  const defaultMeal = Object.freeze({ size: 'regular', extra: true, qty: 1 });
  const idPattern = /^[0-9a-f]{32}$/;
  const money = (value) => '₹' + value.toLocaleString('en-IN');
  const titleCase = (value) => value[0].toUpperCase() + value.slice(1);
  const options = (meal) => titleCase(meal.size) + (meal.extra ? ' · extra raita' : ' · no extras');
  const recipient = (source) => people[source.from].next;

  function validMeal(m) {
    return (
      !!m &&
      ['regular', 'large'].includes(m.size) &&
      typeof m.extra === 'boolean' &&
      Number.isInteger(m.qty) &&
      m.qty >= 1 &&
      m.qty <= 10
    );
  }
  function validShare(s) {
    return (
      !!s &&
      typeof s.id === 'string' &&
      idPattern.test(s.id) &&
      Object.hasOwn(people, s.from) &&
      validMeal(s.meal)
    );
  }
  function bill(meal, offer = false) {
    const unit = menuItem[meal.size] + (meal.extra ? menuItem.raita : 0);
    const items = unit * meal.qty;
    const discount = offer && items >= 149 ? 20 : 0;
    return { unit, items, fees: 16, discount, total: items + 16 - discount };
  }
  const hex = (bytes) =>
    Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
  async function issue(from, meal) {
    if (!Object.hasOwn(people, from) || !validMeal(meal)) throw new Error('Invalid meal');
    const secret = hex(root.crypto.getRandomValues(new Uint8Array(32)));
    // The owner key stays on the sending device. Only its derived receipt ID is shared.
    const id = root.crypto.subtle
      ? hex(await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))).slice(
          0,
          32
        )
      : hex(root.crypto.getRandomValues(new Uint8Array(16)));
    return { source: { id, from, meal: { ...meal } }, secret: root.crypto.subtle ? secret : null };
  }
  function mealURL(source, base) {
    if (!validShare(source)) throw new Error('Invalid meal');
    const url = new URL(base);
    url.search = '';
    url.hash = [
      'meal',
      'v2',
      menuItem.outlet,
      menuItem.dish,
      source.from,
      source.id,
      source.meal.size,
      Number(source.meal.extra),
      source.meal.qty,
    ].join('/');
    return url.href;
  }
  function parseLink(hash) {
    if (!hash || hash === '#') return { mode: 'demo' };
    const [prefix, version, ...parts] = hash.slice(1).split('/');
    if (prefix !== 'meal') return { mode: 'invalid' };
    if (version === 'v2') {
      const [outlet, dish] = parts.splice(0, 2);
      if (outlet !== menuItem.outlet || dish !== menuItem.dish) return { mode: 'invalid' };
    } else if (version !== 'v1') {
      return { mode: 'invalid' };
    }
    const [from, id, size, extra, qty, ...overflow] = parts;
    const source = { id, from, meal: { size, extra: extra === '1', qty: Number(qty) } };
    if (
      overflow.length ||
      !['0', '1'].includes(extra) ||
      !/^(?:[1-9]|10)$/.test(qty || '') ||
      !validShare(source)
    )
      return { mode: 'invalid' };
    return { mode: 'link', source };
  }
  function newSession(source, mode = 'demo', scenario = 'normal') {
    const incoming = mode === 'link' || scenario !== 'normal';
    return {
      version: 1,
      mode,
      scenario,
      source,
      sent: incoming,
      note: '',
      draftNote: '',
      activity: false,
      shareConfirmation: false,
      nextActivity: false,
      active: incoming ? 'receiver' : 'sender',
      senderView: incoming ? 'receipt' : 'orders',
      receiverView: 'chat',
      cart: null,
      order: null,
      nextShare: null,
      hasExisting: scenario === 'existing',
      soldOut: scenario === 'stock',
    };
  }
  function openMeal(s) {
    s.active = 'receiver';
    if (s.order) {
      s.receiverView = s.order.delivered ? 'receipt' : 'tracking';
      return null;
    }
    if (s.hasExisting) {
      s.receiverView = 'existing';
      return 'collision';
    }
    if (!s.cart && s.soldOut && s.source.meal.extra) {
      s.receiverView = 'review';
      return 'stock';
    }
    if (!s.cart) s.cart = { ...s.source.meal, offer: false };
    s.receiverView = 'cart';
    return null;
  }
  function acceptStock(s) {
    s.cart = { ...s.source.meal, extra: false, offer: false };
    return openMeal(s);
  }
  function checkout(s) {
    if (s.order) return s.order;
    if (!s.cart || !validMeal(s.cart) || s.hasExisting || (s.soldOut && s.cart.extra)) return null;
    const { size, extra, qty, offer } = s.cart;
    s.order = {
      id: hex(root.crypto.getRandomValues(new Uint8Array(4))).toUpperCase(),
      meal: { size, extra, qty },
      offer,
      bill: bill(s.cart, offer),
      delivered: false,
    };
    if (s.shareConfirmation === true) s.activity = true;
    s.receiverView = 'tracking';
    return s.order;
  }
  const api = {
    menuItem,
    people,
    defaultMeal,
    money,
    titleCase,
    options,
    recipient,
    validMeal,
    validShare,
    bill,
    issue,
    mealURL,
    parseLink,
    newSession,
    openMeal,
    acceptStock,
    checkout,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Meal = api;
})(globalThis);
