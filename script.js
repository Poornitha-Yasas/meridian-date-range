(() => {
  'use strict';

  /* ── Location-Agnostic Calendar Math ── */
  const MS_PER_DAY = 86400000;
  const HAS_TEMPORAL = typeof globalThis.Temporal !== 'undefined' && typeof globalThis.Temporal.PlainDate === 'function';

  function makeDate(year, month, day) {
    return { year, month, day };
  }

  function toEpochDay(d) {
    return Math.floor(Date.UTC(d.year, d.month - 1, d.day) / MS_PER_DAY);
  }

  function fromEpochDay(epochDay) {
    const dt = new Date(epochDay * MS_PER_DAY);
    return {
      year: dt.getUTCFullYear(),
      month: dt.getUTCMonth() + 1,
      day: dt.getUTCDate(),
    };
  }

  function addDays(d, delta) {
    if (HAS_TEMPORAL) {
      const p = globalThis.Temporal.PlainDate.from(d).add({ days: delta });
      return makeDate(p.year, p.month, p.day);
    }
    return fromEpochDay(toEpochDay(d) + delta);
  }

  function addMonths(year, month, delta) {
    const total = (year * 12 + (month - 1)) + delta;
    const nextYear = Math.floor(total / 12);
    const nextMonth = ((total % 12) + 12) % 12 + 1;
    return { year: nextYear, month: nextMonth };
  }

  function diffDays(a, b) {
    return toEpochDay(b) - toEpochDay(a);
  }

  function compareDates(a, b) {
    return diffDays(b, a);
  }

  function isSameDate(a, b) {
    return Boolean(a && b && a.year === b.year && a.month === b.month && a.day === b.day);
  }

  function dayOfWeek(d) {
    return new Date(toEpochDay(d) * MS_PER_DAY).getUTCDay();
  }

  function toUTCDate(d) {
    return new Date(toEpochDay(d) * MS_PER_DAY);
  }

  function isoKey(d) {
    return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
  }

  function parseIsoKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return makeDate(y, m, d);
  }

  function getLocalToday() {
    const now = new Date();
    return makeDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  /* ── Intl Formatters (UTC-anchored for zero timezone drift) ── */
  const fmtMonthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtWeekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
  const fmtShortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const fmtYear = new Intl.DateTimeFormat(undefined, { year: 'numeric', timeZone: 'UTC' });
  const fmtFullAria = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const fmtCurrency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const fmtNumber = new Intl.NumberFormat(undefined);

  function formatSubDate(d) {
    const dt = toUTCDate(d);
    return `${fmtWeekdayShort.format(dt)} · ${fmtYear.format(dt)}`;
  }

  /* ── Reduced Motion Preference ── */
  const motionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReducedMotion = () => motionMQ.matches;

  /* ── Mock Availability & Pricing ── */
  const TODAY = getLocalToday();
  const TODAY_EPOCH = toEpochDay(TODAY);
  const MIN_VIEW = addMonths(TODAY.year, TODAY.month, 0);
  const MAX_VIEW = addMonths(TODAY.year, TODAY.month, 11);

  const FIXED_BLACKOUT_OFFSETS = new Set([4, 5, 17, 24, 33, 46, 47]);

  function isPast(d) {
    return toEpochDay(d) < TODAY_EPOCH;
  }

  function isBlackout(d) {
    const offset = toEpochDay(d) - TODAY_EPOCH;
    if (offset <= 0) return false;
    if (FIXED_BLACKOUT_OFFSETS.has(offset)) return true;
    // Deterministic scattered studio bookings in later months
    const h = Math.abs(Math.imul(d.year * 73856093 ^ d.month * 19349663 ^ d.day * 83492791, 2654435761)) % 29;
    return offset > 48 && h === 3;
  }

  function isUnavailable(d) {
    return isPast(d) || isBlackout(d);
  }

  function rangeHasBlackout(start, end) {
    const lo = Math.min(toEpochDay(start), toEpochDay(end));
    const hi = Math.max(toEpochDay(start), toEpochDay(end));
    for (let e = lo; e <= hi; e++) {
      if (isBlackout(fromEpochDay(e))) return true;
    }
    return false;
  }

  function getNightlyRate(d, guests) {
    const dow = dayOfWeek(d);
    const isWeekendNight = dow === 5 || dow === 6; // Fri or Sat night
    const base = isWeekendNight ? 285 : 240;
    const extraGuests = Math.max(0, guests - 2) * 35;
    return base + extraGuests;
  }

  function calculatePricing(start, end, guests) {
    const nights = diffDays(start, end);
    if (nights <= 0) return null;
    let subtotal = 0;
    const startEpoch = toEpochDay(start);
    for (let i = 0; i < nights; i++) {
      subtotal += getNightlyRate(fromEpochDay(startEpoch + i), guests);
    }
    const serviceFee = 45;
    return {
      nights,
      avgNightly: Math.round(subtotal / nights),
      subtotal,
      serviceFee,
      total: subtotal + serviceFee,
    };
  }

  function buildReservationCode(start, end, guests) {
    const seed = toEpochDay(start) * 31 + toEpochDay(end) * 17 + guests * 13;
    const num = Math.abs(Math.imul(seed, 2654435761)) % 9000 + 1000;
    return `MRD-${num}`;
  }

  /* ── DOM References ── */
  const consoleEl = document.getElementById('meridian-console');
  const themeToggleBtn = document.getElementById('theme-toggle');
  const themeLabelEl = document.getElementById('theme-label');

  const monthHeadingEl = document.getElementById('month-heading');
  const btnToday = document.getElementById('btn-today');
  const btnPrevMonth = document.getElementById('btn-prev-month');
  const btnNextMonth = document.getElementById('btn-next-month');
  const presetBtns = Array.from(document.querySelectorAll('.preset-pill'));
  const btnClear = document.getElementById('btn-clear');

  const weekdayRowEl = document.getElementById('weekday-row');
  const gridWrapEl = document.getElementById('calendar-grid-wrap');
  const gridEl = document.getElementById('calendar-grid');
  const ribbonSvgEl = document.getElementById('ribbon-layer');
  const ribbonSegGroup = document.getElementById('ribbon-segments');
  const ribbonCapGroup = document.getElementById('ribbon-caps');

  const statusRowEl = document.getElementById('calendar-status');
  const statusMsgEl = document.getElementById('status-message');
  const calendarAlertEl = document.getElementById('calendar-alert');

  const statusChipEl = document.getElementById('status-chip');
  const statusChipTextEl = document.getElementById('status-chip-text');
  const lockupInEl = document.getElementById('lockup-in');
  const lockupOutEl = document.getElementById('lockup-out');
  const checkinDateEl = document.getElementById('checkin-date');
  const checkinSubEl = document.getElementById('checkin-sub');
  const checkoutDateEl = document.getElementById('checkout-date');
  const checkoutSubEl = document.getElementById('checkout-sub');
  const nightsDisplayEl = document.getElementById('nights-display');

  const btnGuestDec = document.getElementById('btn-guest-dec');
  const btnGuestInc = document.getElementById('btn-guest-inc');
  const guestCountEl = document.getElementById('guest-count');

  const rateLabelEl = document.getElementById('rate-label');
  const rateSubtotalEl = document.getElementById('rate-subtotal');
  const rateServiceEl = document.getElementById('rate-service');
  const rateTotalEl = document.getElementById('rate-total');

  const btnLock = document.getElementById('btn-lock');
  const ctaLabelEl = document.getElementById('cta-label');
  const btnModify = document.getElementById('btn-modify');

  /* ── App State ── */
  const state = {
    viewYear: TODAY.year,
    viewMonth: TODAY.month,
    rangeStart: null,
    rangeEnd: null,
    hoveredDate: null,
    focusedDate: TODAY,
    guests: 2,
    activePreset: null,
    locking: false,
    locked: false,
    reservationCode: '',
    errorTimer: null,
    lockTimer: null,
    copyTimer: null,
    scrambleRaf: null,
    scanTimer: null,
  };

  /* ── Cell Pool (42 stable buttons in 6x7 ARIA grid) ── */
  const cellButtons = [];
  const visibleDates = new Array(42);

  function buildStaticGrid() {
    // Weekday headers via Intl.DateTimeFormat (2023-01-01 is a Sunday)
    weekdayRowEl.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const span = document.createElement('span');
      span.className = 'weekday-cell';
      const label = fmtWeekdayShort.format(new Date(Date.UTC(2023, 0, 1 + i))).slice(0, 2);
      span.textContent = label;
      weekdayRowEl.appendChild(span);
    }

    gridEl.innerHTML = '';
    for (let r = 0; r < 6; r++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'calendar-row';
      rowEl.setAttribute('role', 'row');
      for (let c = 0; c < 7; c++) {
        const idx = r * 7 + c;
        const cellWrap = document.createElement('div');
        cellWrap.className = 'day-gridcell';
        cellWrap.setAttribute('role', 'gridcell');

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'day-cell';
        btn.dataset.index = String(idx);
        btn.tabIndex = -1;

        const numSpan = document.createElement('span');
        numSpan.className = 'day-num';
        const dotSpan = document.createElement('span');
        dotSpan.className = 'day-dot';
        dotSpan.setAttribute('aria-hidden', 'true');

        btn.appendChild(numSpan);
        btn.appendChild(dotSpan);
        cellWrap.appendChild(btn);
        rowEl.appendChild(cellWrap);
        cellButtons.push(btn);
      }
      gridEl.appendChild(rowEl);
    }
  }

  /* ── Continuous Elastic SVG Ribbon Engine ── */
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function roundedRectPath(x, y, w, h, rTL, rTR, rBR, rBL) {
    const width = Math.max(0, w);
    const height = Math.max(0, h);
    const maxR = Math.min(width / 2, height / 2);
    const tl = Math.max(0, Math.min(rTL, maxR));
    const tr = Math.max(0, Math.min(rTR, maxR));
    const br = Math.max(0, Math.min(rBR, maxR));
    const bl = Math.max(0, Math.min(rBL, maxR));
    return [
      `M ${(x + tl).toFixed(2)} ${y.toFixed(2)}`,
      `H ${(x + width - tr).toFixed(2)}`,
      `Q ${(x + width).toFixed(2)} ${y.toFixed(2)} ${(x + width).toFixed(2)} ${(y + tr).toFixed(2)}`,
      `V ${(y + height - br).toFixed(2)}`,
      `Q ${(x + width).toFixed(2)} ${(y + height).toFixed(2)} ${(x + width - br).toFixed(2)} ${(y + height).toFixed(2)}`,
      `H ${(x + bl).toFixed(2)}`,
      `Q ${x.toFixed(2)} ${(y + height).toFixed(2)} ${x.toFixed(2)} ${(y + height - bl).toFixed(2)}`,
      `V ${(y + tl).toFixed(2)}`,
      `Q ${x.toFixed(2)} ${y.toFixed(2)} ${(x + tl).toFixed(2)} ${y.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  class ElasticRibbonEngine {
    constructor() {
      this.cellRects = [];
      this.wrapW = 440;
      this.wrapH = 312;
      this.rafId = null;
      this.lastTime = 0;

      // 6 row spring states (independent-corner SVG paths)
      this.rows = Array.from({ length: 6 }, () => ({
        x1: 0, vx1: 0, tx1: 0,
        x2: 0, vx2: 0, tx2: 0,
        op: 0, vop: 0, top: 0,
        y: 0, h: 36,
        rLeft: 10, rRight: 10,
        el: createSvgEl('path', { class: 'ribbon-seg', opacity: '0', d: '' }),
      }));
      this.rows.forEach((row) => ribbonSegGroup.appendChild(row.el));

      // Start & End cap springs
      this.startCap = this.createCapState();
      this.endCap = this.createCapState();
    }

    createCapState() {
      const g = createSvgEl('g', { opacity: '0' });
      const glow = createSvgEl('rect', { class: 'ribbon-cap-glow', width: '44', height: '40', rx: '12' });
      const core = createSvgEl('rect', { class: 'ribbon-cap-core', width: '40', height: '36', rx: '10' });
      const bevel = createSvgEl('line', { class: 'ribbon-cap-bevel' });
      g.appendChild(glow);
      g.appendChild(core);
      g.appendChild(bevel);
      ribbonCapGroup.appendChild(g);
      return {
        x: 0, vx: 0, tx: 0,
        y: 0, vy: 0, ty: 0,
        scale: 0.72, vs: 0, ts: 0.72,
        op: 0, vop: 0, top: 0,
        w: 40, h: 36,
        g, glow, core, bevel,
      };
    }

    measure() {
      const wrapRect = gridWrapEl.getBoundingClientRect();
      if (wrapRect.width === 0 || wrapRect.height === 0) return;
      this.wrapW = wrapRect.width;
      this.wrapH = wrapRect.height;
      ribbonSvgEl.setAttribute('viewBox', `0 0 ${this.wrapW} ${this.wrapH}`);

      const colW = this.wrapW / 7;
      const rowH = this.wrapH / 6;
      const capW = Math.max(34, Math.min(44, colW - 14));
      const capH = Math.max(34, Math.min(38, rowH - 12));

      this.cellRects = [];
      for (let r = 0; r < 6; r++) {
        const cy = r * rowH + rowH / 2;
        this.rows[r].y = cy - capH / 2;
        this.rows[r].h = capH;
        for (let c = 0; c < 7; c++) {
          const cx = c * colW + colW / 2;
          this.cellRects.push({
            x: c * colW,
            y: r * rowH,
            w: colW,
            h: rowH,
            cx,
            cy,
            row: r,
            col: c,
          });
        }
      }

      [this.startCap, this.endCap].forEach((cap) => {
        cap.w = capW;
        cap.h = capH;
        cap.core.setAttribute('width', String(capW));
        cap.core.setAttribute('height', String(capH));
        cap.core.setAttribute('x', String(-capW / 2));
        cap.core.setAttribute('y', String(-capH / 2));
        cap.glow.setAttribute('width', String(capW + 4));
        cap.glow.setAttribute('height', String(capH + 4));
        cap.glow.setAttribute('x', String(-(capW + 4) / 2));
        cap.glow.setAttribute('y', String(-(capH + 4) / 2));
        cap.bevel.setAttribute('x1', String(-capW / 2 + 10));
        cap.bevel.setAttribute('x2', String(capW / 2 - 10));
        cap.bevel.setAttribute('y1', String(-capH / 2 + 1.5));
        cap.bevel.setAttribute('y2', String(-capH / 2 + 1.5));
      });

      this.updateTargets(true);
    }

    getEffectiveRange() {
      const s = state.rangeStart;
      if (!s) return { start: null, end: null, isPreview: false };
      if (state.rangeEnd) return { start: s, end: state.rangeEnd, isPreview: false };
      if (state.hoveredDate && compareDates(state.hoveredDate, s) > 0 && !rangeHasBlackout(s, state.hoveredDate)) {
        return { start: s, end: state.hoveredDate, isPreview: true };
      }
      return { start: s, end: null, isPreview: false };
    }

    updateTargets(instant = false) {
      if (this.cellRects.length !== 42) return;
      const { start, end } = this.getEffectiveRange();
      const firstEpoch = toEpochDay(visibleDates[0]);
      const lastEpoch = toEpochDay(visibleDates[41]);

      if (!start) {
        this.rows.forEach((row) => { row.top = 0; });
        this.startCap.top = 0;
        this.startCap.ts = 0.72;
        this.endCap.top = 0;
        this.endCap.ts = 0.72;
      } else {
        const sEpoch = toEpochDay(start);
        const eEpoch = end ? toEpochDay(end) : sEpoch;

        // Start cap target
        if (sEpoch >= firstEpoch && sEpoch <= lastEpoch) {
          const cr = this.cellRects[sEpoch - firstEpoch];
          if (this.startCap.op < 0.02) {
            this.startCap.x = cr.cx;
            this.startCap.y = cr.cy;
          }
          this.startCap.tx = cr.cx;
          this.startCap.ty = cr.cy;
          this.startCap.ts = 1;
          this.startCap.top = 1;
        } else {
          this.startCap.top = 0;
          this.startCap.ts = 0.75;
        }

        // End cap target (distinct from start)
        if (end && eEpoch !== sEpoch && eEpoch >= firstEpoch && eEpoch <= lastEpoch) {
          const cr = this.cellRects[eEpoch - firstEpoch];
          if (this.endCap.op < 0.02) {
            this.endCap.x = this.startCap.op > 0.1 ? this.startCap.x : cr.cx;
            this.endCap.y = this.startCap.op > 0.1 ? this.startCap.y : cr.cy;
          }
          this.endCap.tx = cr.cx;
          this.endCap.ty = cr.cy;
          this.endCap.ts = 1;
          this.endCap.top = 1;
        } else {
          this.endCap.top = 0;
          this.endCap.ts = 0.78;
        }

        // Row ribbons
        for (let r = 0; r < 6; r++) {
          const row = this.rows[r];
          if (!end || eEpoch <= sEpoch) {
            row.top = 0;
            continue;
          }
          const rStartEpoch = firstEpoch + r * 7;
          const rEndEpoch = rStartEpoch + 6;
          if (eEpoch < rStartEpoch || sEpoch > rEndEpoch) {
            row.top = 0;
            continue;
          }

          const clampedStart = Math.max(sEpoch, rStartEpoch);
          const clampedEnd = Math.min(eEpoch, rEndEpoch);
          const c1 = clampedStart - rStartEpoch;
          const c2 = clampedEnd - rStartEpoch;

          const rect1 = this.cellRects[r * 7 + c1];
          const rect2 = this.cellRects[r * 7 + c2];

          const isStartCell = clampedStart === sEpoch;
          const isEndCell = clampedEnd === eEpoch;

          const nextX1 = isStartCell ? rect1.cx - this.startCap.w / 2 : rect1.x + 2;
          const nextX2 = isEndCell ? rect2.cx + this.endCap.w / 2 : rect2.x + rect2.w - 2;

          if (row.op < 0.02) {
            row.x1 = nextX1;
            row.x2 = isStartCell ? nextX1 + this.startCap.w : nextX1 + 24;
            row.vx1 = 0;
            row.vx2 = 0;
          }

          row.tx1 = nextX1;
          row.tx2 = Math.max(nextX1 + 12, nextX2);
          row.rLeft = isStartCell ? 10 : 4;
          row.rRight = isEndCell ? 10 : 4;
          row.top = 1;
        }
      }

      if (instant || prefersReducedMotion()) {
        this.snapToTargets();
        this.draw();
        return;
      }

      if (!this.rafId) {
        this.lastTime = performance.now();
        this.rafId = requestAnimationFrame((now) => this.tick(now));
      }
    }

    snapToTargets() {
      this.rows.forEach((row) => {
        row.x1 = row.tx1; row.vx1 = 0;
        row.x2 = row.tx2; row.vx2 = 0;
        row.op = row.top; row.vop = 0;
      });
      [this.startCap, this.endCap].forEach((cap) => {
        cap.x = cap.tx; cap.vx = 0;
        cap.y = cap.ty; cap.vy = 0;
        cap.scale = cap.ts; cap.vs = 0;
        cap.op = cap.top; cap.vop = 0;
      });
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    stepSpring(val, vel, target, stiffness, damping, dt) {
      const accel = (target - val) * stiffness - vel * damping;
      const nextVel = vel + accel * dt;
      const nextVal = val + nextVel * dt;
      return [nextVal, nextVel];
    }

    tick(now) {
      const dt = Math.min(0.032, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      let moving = false;
      const kPos = 360;
      const dPos = 28;
      const kOp = 280;
      const dOp = 26;

      for (let r = 0; r < 6; r++) {
        const row = this.rows[r];
        [row.x1, row.vx1] = this.stepSpring(row.x1, row.vx1, row.tx1, kPos, dPos, dt);
        [row.x2, row.vx2] = this.stepSpring(row.x2, row.vx2, row.tx2, kPos, dPos, dt);
        [row.op, row.vop] = this.stepSpring(row.op, row.vop, row.top, kOp, dOp, dt);
        row.op = Math.max(0, Math.min(1, row.op));

        if (
          Math.abs(row.x1 - row.tx1) > 0.08 ||
          Math.abs(row.x2 - row.tx2) > 0.08 ||
          Math.abs(row.op - row.top) > 0.004 ||
          Math.abs(row.vx1) > 0.2 ||
          Math.abs(row.vx2) > 0.2
        ) {
          moving = true;
        }
      }

      [this.startCap, this.endCap].forEach((cap) => {
        [cap.x, cap.vx] = this.stepSpring(cap.x, cap.vx, cap.tx, 420, 29, dt);
        [cap.y, cap.vy] = this.stepSpring(cap.y, cap.vy, cap.ty, 420, 29, dt);
        [cap.scale, cap.vs] = this.stepSpring(cap.scale, cap.vs, cap.ts, 390, 24, dt);
        [cap.op, cap.vop] = this.stepSpring(cap.op, cap.vop, cap.top, kOp, dOp, dt);
        cap.op = Math.max(0, Math.min(1, cap.op));

        if (
          Math.abs(cap.x - cap.tx) > 0.08 ||
          Math.abs(cap.y - cap.ty) > 0.08 ||
          Math.abs(cap.scale - cap.ts) > 0.003 ||
          Math.abs(cap.op - cap.top) > 0.004 ||
          Math.abs(cap.vx) > 0.2 ||
          Math.abs(cap.vy) > 0.2
        ) {
          moving = true;
        }
      });

      this.draw();

      if (moving) {
        this.rafId = requestAnimationFrame((t) => this.tick(t));
      } else {
        this.snapToTargets();
        this.draw();
      }
    }

    draw() {
      for (let r = 0; r < 6; r++) {
        const row = this.rows[r];
        if (row.op <= 0.005) {
          row.el.setAttribute('opacity', '0');
          continue;
        }
        const width = Math.max(0, row.x2 - row.x1);
        const d = roundedRectPath(row.x1, row.y, width, row.h, row.rLeft, row.rRight, row.rRight, row.rLeft);
        row.el.setAttribute('d', d);
        row.el.setAttribute('opacity', row.op.toFixed(3));
      }

      [this.startCap, this.endCap].forEach((cap) => {
        if (cap.op <= 0.005) {
          cap.g.setAttribute('opacity', '0');
          return;
        }
        cap.g.setAttribute('opacity', cap.op.toFixed(3));
        cap.g.setAttribute(
          'transform',
          `translate(${cap.x.toFixed(2)} ${cap.y.toFixed(2)}) scale(${cap.scale.toFixed(3)})`
        );
      });
    }
  }

  /* ── Telemetry Rolling Helper ── */
  function setRollText(el, nextText) {
    if (el.textContent === nextText) return;
    el.textContent = nextText;
    if (prefersReducedMotion()) return;
    el.classList.remove('is-rolling');
    void el.offsetWidth;
    el.classList.add('is-rolling');
  }

  /* ── Status Row Feedback ── */
  function setStatus(message, tone = 'idle') {
    statusMsgEl.textContent = message;
    statusRowEl.classList.remove('is-active', 'is-error', 'is-locked');
    if (tone === 'active') statusRowEl.classList.add('is-active');
    if (tone === 'error') statusRowEl.classList.add('is-error');
    if (tone === 'locked') statusRowEl.classList.add('is-locked');
  }

  function clearPendingError() {
    clearTimeout(state.errorTimer);
    gridWrapEl.classList.remove('is-shaking');
    calendarAlertEl.textContent = '';
  }

  function showInlineError(message) {
    clearTimeout(state.errorTimer);
    setStatus(message, 'error');
    // Reset then populate assertive alert so repeated identical errors still re-announce
    calendarAlertEl.textContent = '';
    requestAnimationFrame(() => {
      calendarAlertEl.textContent = message;
    });
    if (!prefersReducedMotion()) {
      gridWrapEl.classList.remove('is-shaking');
      void gridWrapEl.offsetWidth;
      gridWrapEl.classList.add('is-shaking');
    }
    state.errorTimer = setTimeout(() => {
      gridWrapEl.classList.remove('is-shaking');
      calendarAlertEl.textContent = '';
      syncStatusFromState();
    }, 2400);
  }

  function syncStatusFromState() {
    if (state.locking) {
      setStatus('Verifying availability…', 'active');
    } else if (state.locked) {
      setStatus(`Confirmed — ${state.reservationCode}`, 'locked');
    } else if (state.rangeStart && state.rangeEnd) {
      const nights = diffDays(state.rangeStart, state.rangeEnd);
      setStatus(`${nights} ${nights === 1 ? 'night' : 'nights'} selected`, 'active');
    } else if (state.rangeStart) {
      setStatus('Choose check-out date', 'active');
    } else {
      setStatus('Select check-in date', 'idle');
    }
  }

  /* ── Code Scramble Effect on Lock ── */
  function scrambleStatusChip(targetCode) {
    cancelAnimationFrame(state.scrambleRaf);
    if (prefersReducedMotion()) {
      statusChipTextEl.textContent = targetCode;
      return;
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
    const startTime = performance.now();
    const duration = 460;

    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      let out = '';
      for (let i = 0; i < targetCode.length; i++) {
        const ch = targetCode[i];
        if (ch === '-' || progress > (i + 1) / (targetCode.length + 1)) {
          out += ch;
        } else {
          out += chars[Math.floor(Math.random() * chars.length)];
        }
      }
      statusChipTextEl.textContent = out;
      if (progress < 1) {
        state.scrambleRaf = requestAnimationFrame(frame);
      } else {
        statusChipTextEl.textContent = targetCode;
      }
    }

    state.scrambleRaf = requestAnimationFrame(frame);
  }

  /* ── Render Calendar Matrix & States ── */
  function renderCalendar(direction = null) {
    const headingText = fmtMonthYear.format(new Date(Date.UTC(state.viewYear, state.viewMonth - 1, 1)));
    monthHeadingEl.textContent = headingText;

    if (direction && !prefersReducedMotion()) {
      monthHeadingEl.classList.remove('is-roll-next', 'is-roll-prev');
      gridEl.classList.remove('is-slide-next', 'is-slide-prev');
      void monthHeadingEl.offsetWidth;
      monthHeadingEl.classList.add(direction === 'next' ? 'is-roll-next' : 'is-roll-prev');
      gridEl.classList.add(direction === 'next' ? 'is-slide-next' : 'is-slide-prev');
    }

    const firstOfMonth = makeDate(state.viewYear, state.viewMonth, 1);
    const leadingDays = dayOfWeek(firstOfMonth);
    const startEpoch = toEpochDay(firstOfMonth) - leadingDays;

    const { start: effStart, end: effEnd } = ribbon.getEffectiveRange();
    const effStartEpoch = effStart ? toEpochDay(effStart) : null;
    const effEndEpoch = effEnd ? toEpochDay(endOrNull(effEnd)) : null;

    // Ensure focused date belongs to the visible grid for roving tabindex
    const focusEpoch = toEpochDay(state.focusedDate);
    if (focusEpoch < startEpoch || focusEpoch > startEpoch + 41) {
      const clampedToday = TODAY_EPOCH >= startEpoch && TODAY_EPOCH <= startEpoch + 41 ? TODAY : firstOfMonth;
      state.focusedDate = clampedToday;
    }

    const isBusy = state.locked || state.locking;
    for (let i = 0; i < 42; i++) {
      const d = fromEpochDay(startEpoch + i);
      visibleDates[i] = d;
      const btn = cellButtons[i];
      const dEpoch = startEpoch + i;
      const outside = d.month !== state.viewMonth || d.year !== state.viewYear;
      const past = dEpoch < TODAY_EPOCH;
      const blackout = isBlackout(d);
      const today = dEpoch === TODAY_EPOCH;

      const isStart = effStartEpoch !== null && dEpoch === effStartEpoch;
      const isEnd = effEndEpoch !== null && dEpoch === effEndEpoch;
      const isInRange =
        effStartEpoch !== null &&
        effEndEpoch !== null &&
        dEpoch > effStartEpoch &&
        dEpoch < effEndEpoch;

      btn.dataset.date = isoKey(d);
      btn.firstElementChild.textContent = String(d.day);

      btn.classList.toggle('is-outside', outside);
      btn.classList.toggle('is-today', today);
      btn.classList.toggle('is-past', past);
      btn.classList.toggle('is-blackout', blackout);
      btn.classList.toggle('is-disabled', past || blackout);
      btn.classList.toggle('is-cap', isStart || isEnd);
      btn.classList.toggle('is-in-range', isInRange);
      btn.tabIndex = isSameDate(d, state.focusedDate) ? 0 : -1;

      const ariaParts = [fmtFullAria.format(toUTCDate(d))];
      if (today) ariaParts.push('today');
      if (isStart) ariaParts.push('check-in');
      else if (isEnd) ariaParts.push('check-out');
      else if (isInRange) ariaParts.push('in selected range');
      if (blackout) ariaParts.push('unavailable');
      else if (past) ariaParts.push('past date');
      else if (!isBusy) ariaParts.push(fmtCurrency.format(getNightlyRate(d, state.guests)) + ' per night');

      btn.setAttribute('aria-label', ariaParts.join(', '));
      btn.parentElement.setAttribute('aria-selected', String(isStart || isEnd || isInRange));
      if (past || blackout) {
        btn.setAttribute('aria-disabled', 'true');
      } else {
        btn.removeAttribute('aria-disabled');
      }
      btn.disabled = isBusy;
    }

    gridEl.classList.toggle('is-locked', state.locked);

    // Nav bounds
    const atMin = state.viewYear === MIN_VIEW.year && state.viewMonth === MIN_VIEW.month;
    const atMax = state.viewYear === MAX_VIEW.year && state.viewMonth === MAX_VIEW.month;
    btnPrevMonth.disabled = atMin || isBusy;
    btnNextMonth.disabled = atMax || isBusy;
    btnToday.disabled = (state.viewYear === TODAY.year && state.viewMonth === TODAY.month) || isBusy;

    presetBtns.forEach((pBtn) => {
      pBtn.disabled = isBusy;
      pBtn.setAttribute('aria-pressed', String(state.activePreset === pBtn.dataset.preset));
    });

    btnClear.disabled = isBusy || (!state.rangeStart && !state.rangeEnd);
    ribbon.updateTargets(direction !== null);
  }

  function endOrNull(d) {
    return d;
  }

  function updateCellRangeClassesOnly() {
    const { start: effStart, end: effEnd } = ribbon.getEffectiveRange();
    const effStartEpoch = effStart ? toEpochDay(effStart) : null;
    const effEndEpoch = effEnd ? toEpochDay(effEnd) : null;

    for (let i = 0; i < 42; i++) {
      const d = visibleDates[i];
      if (!d) continue;
      const dEpoch = toEpochDay(d);
      const isStart = effStartEpoch !== null && dEpoch === effStartEpoch;
      const isEnd = effEndEpoch !== null && dEpoch === effEndEpoch;
      const isInRange =
        effStartEpoch !== null &&
        effEndEpoch !== null &&
        dEpoch > effStartEpoch &&
        dEpoch < effEndEpoch;

      const btn = cellButtons[i];
      btn.classList.toggle('is-cap', isStart || isEnd);
      btn.classList.toggle('is-in-range', isInRange);
      btn.parentElement.setAttribute('aria-selected', String(isStart || isEnd || isInRange));
    }
  }

  /* ── Render Telemetry Panel ── */
  function renderTelemetry() {
    const { start, end, isPreview } = ribbon.getEffectiveRange();

    lockupInEl.classList.toggle('is-active', Boolean(start));
    lockupOutEl.classList.toggle('is-active', Boolean(end));

    if (start) {
      setRollText(checkinDateEl, fmtShortDate.format(toUTCDate(start)));
      checkinSubEl.textContent = formatSubDate(start);
    } else {
      setRollText(checkinDateEl, '—');
      checkinSubEl.textContent = 'Not set';
    }

    if (end) {
      setRollText(checkoutDateEl, fmtShortDate.format(toUTCDate(end)));
      checkoutSubEl.textContent = formatSubDate(end);
    } else {
      setRollText(checkoutDateEl, '—');
      checkoutSubEl.textContent = start ? 'Pick date' : 'Not set';
    }

    const pricing = start && end ? calculatePricing(start, end, state.guests) : null;
    if (pricing) {
      const nightsStr = `${fmtNumber.format(pricing.nights)} ${pricing.nights === 1 ? 'night' : 'nights'}`;
      setRollText(nightsDisplayEl, nightsStr);
      rateLabelEl.textContent = `${fmtCurrency.format(pricing.avgNightly)} × ${fmtNumber.format(pricing.nights)} ${pricing.nights === 1 ? 'night' : 'nights'}`;
      setRollText(rateSubtotalEl, fmtCurrency.format(pricing.subtotal));
      setRollText(rateServiceEl, fmtCurrency.format(pricing.serviceFee));
      setRollText(rateTotalEl, fmtCurrency.format(pricing.total));
    } else {
      setRollText(nightsDisplayEl, '—');
      rateLabelEl.textContent = 'Nightly Rate';
      setRollText(rateSubtotalEl, '—');
      setRollText(rateServiceEl, '—');
      setRollText(rateTotalEl, '—');
    }

    const isBusy = state.locked || state.locking;
    guestCountEl.textContent = String(state.guests);
    btnGuestDec.disabled = isBusy || state.guests <= 1;
    btnGuestInc.disabled = isBusy || state.guests >= 6;

    // Status chip (skip overriding during locked code scramble)
    if (state.locking) {
      statusChipEl.classList.remove('is-locked');
      statusChipEl.classList.add('is-ready');
      statusChipTextEl.textContent = 'Locking…';
    } else if (!state.locked) {
      statusChipEl.classList.remove('is-ready', 'is-locked');
      if (state.rangeStart && state.rangeEnd) {
        statusChipTextEl.textContent = 'Ready';
        statusChipEl.classList.add('is-ready');
      } else if (state.rangeStart) {
        statusChipTextEl.textContent = isPreview ? 'Preview' : 'Selecting';
      } else {
        statusChipTextEl.textContent = 'Idle';
      }
    }

    // CTA state
    const canLock = Boolean(state.rangeStart && state.rangeEnd);
    if (state.locking) {
      btnLock.classList.remove('is-locked');
      btnLock.classList.add('is-locking');
      btnLock.setAttribute('aria-disabled', 'true');
      ctaLabelEl.textContent = 'Locking…';
      btnModify.hidden = true;
    } else if (state.locked) {
      btnLock.classList.remove('is-locking');
      btnLock.classList.add('is-locked');
      btnLock.setAttribute('aria-disabled', 'true');
      ctaLabelEl.textContent = 'Dates Locked';
      btnModify.hidden = false;
    } else {
      btnLock.classList.remove('is-locked', 'is-locking');
      btnLock.setAttribute('aria-disabled', String(!canLock));
      ctaLabelEl.textContent = 'Lock Dates';
      btnModify.hidden = true;
    }
  }

  /* ── Selection & Navigation Actions ── */
  function navigateMonth(delta) {
    if (state.locked || state.locking) return;
    clearPendingError();
    const next = addMonths(state.viewYear, state.viewMonth, delta);
    const minVal = MIN_VIEW.year * 12 + MIN_VIEW.month;
    const maxVal = MAX_VIEW.year * 12 + MAX_VIEW.month;
    const nextVal = next.year * 12 + next.month;
    if (nextVal < minVal || nextVal > maxVal) return;

    const dir = delta > 0 ? 'next' : 'prev';
    state.viewYear = next.year;
    state.viewMonth = next.month;
    renderCalendar(dir);
  }

  function jumpToDate(d, shouldFocus = false) {
    if (state.locked || state.locking) return;
    clearPendingError();
    const targetVal = d.year * 12 + d.month;
    const curVal = state.viewYear * 12 + state.viewMonth;
    const minVal = MIN_VIEW.year * 12 + MIN_VIEW.month;
    const maxVal = MAX_VIEW.year * 12 + MAX_VIEW.month;
    const clampedVal = Math.max(minVal, Math.min(maxVal, targetVal));
    const y = Math.floor((clampedVal - 1) / 12);
    const m = ((clampedVal - 1) % 12) + 1;
    const dir = clampedVal > curVal ? 'next' : clampedVal < curVal ? 'prev' : null;
    state.viewYear = y;
    state.viewMonth = m;
    state.focusedDate = d;
    renderCalendar(dir);
    if (shouldFocus) {
      const targetBtn = cellButtons.find((b) => b.dataset.date === isoKey(d));
      if (targetBtn) targetBtn.focus();
    }
  }

  function handleDaySelect(d) {
    if (state.locked || state.locking) return;
    if (isUnavailable(d)) {
      showInlineError(isPast(d) ? 'Past date — select today or later.' : 'Date unavailable — choose an open night.');
      return;
    }

    clearPendingError();
    state.activePreset = null;

    if (!state.rangeStart || state.rangeEnd) {
      state.rangeStart = d;
      state.rangeEnd = null;
      state.hoveredDate = null;
      syncStatusFromState();
      renderCalendar(null);
      renderTelemetry();
      return;
    }

    const cmp = compareDates(d, state.rangeStart);
    if (cmp <= 0) {
      // Clicking earlier or same date re-anchors start cleanly
      state.rangeStart = d;
      state.rangeEnd = null;
      state.hoveredDate = null;
      syncStatusFromState();
      renderCalendar(null);
      renderTelemetry();
      return;
    }

    if (rangeHasBlackout(state.rangeStart, d)) {
      showInlineError('Range crosses a booked date — select an open span.');
      return;
    }

    state.rangeEnd = d;
    state.hoveredDate = null;
    syncStatusFromState();
    renderCalendar(null);
    renderTelemetry();
  }

  function findAvailablePreset(presetKey) {
    const nights = presetKey === 'weekend' ? 2 : Number(presetKey);
    let cursor = addDays(TODAY, 1);
    for (let attempt = 0; attempt < 90; attempt++) {
      const start = addDays(cursor, attempt);
      if (presetKey === 'weekend' && dayOfWeek(start) !== 5) continue; // Next Friday
      const end = addDays(start, nights);
      if (!rangeHasBlackout(start, end)) {
        return { start, end };
      }
    }
    return null;
  }

  function applyPreset(presetKey) {
    if (state.locked || state.locking) return;
    const span = findAvailablePreset(presetKey);
    if (!span) {
      showInlineError('No open span found for that preset.');
      return;
    }
    clearPendingError();
    state.activePreset = presetKey;
    state.rangeStart = span.start;
    state.rangeEnd = span.end;
    state.hoveredDate = null;
    state.focusedDate = span.start;

    const targetVal = span.start.year * 12 + span.start.month;
    const curVal = state.viewYear * 12 + state.viewMonth;
    const dir = targetVal > curVal ? 'next' : targetVal < curVal ? 'prev' : null;
    state.viewYear = span.start.year;
    state.viewMonth = span.start.month;

    syncStatusFromState();
    renderCalendar(dir);
    renderTelemetry();
  }

  function clearSelection() {
    if (state.locked || state.locking) return;
    clearPendingError();
    state.rangeStart = null;
    state.rangeEnd = null;
    state.hoveredDate = null;
    state.activePreset = null;
    syncStatusFromState();
    renderCalendar(null);
    renderTelemetry();
  }

  function finalizeLock() {
    state.lockTimer = null;
    state.locking = false;
    state.locked = true;
    consoleEl.removeAttribute('aria-busy');
    state.reservationCode = buildReservationCode(state.rangeStart, state.rangeEnd, state.guests);

    statusChipEl.classList.remove('is-ready');
    statusChipEl.classList.add('is-locked');
    statusChipEl.disabled = false;
    statusChipEl.setAttribute('aria-label', `Copy reservation code ${state.reservationCode}`);
    scrambleStatusChip(state.reservationCode);

    if (!prefersReducedMotion()) {
      clearTimeout(state.scanTimer);
      consoleEl.classList.remove('is-scanning');
      ribbonSvgEl.classList.remove('is-sealed');
      void consoleEl.offsetWidth;
      consoleEl.classList.add('is-scanning');
      ribbonSvgEl.classList.add('is-sealed');
      state.scanTimer = setTimeout(() => {
        consoleEl.classList.remove('is-scanning');
        ribbonSvgEl.classList.remove('is-sealed');
      }, 720);
    }

    syncStatusFromState();
    renderCalendar(null);
    renderTelemetry();
    btnModify.focus();
  }

  function lockDates() {
    if (state.locked || state.locking) return;
    if (!state.rangeStart) {
      showInlineError('Select check-in and check-out dates first.');
      return;
    }
    if (!state.rangeEnd) {
      showInlineError('Choose a check-out date to lock.');
      return;
    }

    clearPendingError();
    state.hoveredDate = null;
    state.locking = true;
    consoleEl.setAttribute('aria-busy', 'true');

    syncStatusFromState();
    renderCalendar(null);
    renderTelemetry();

    clearTimeout(state.lockTimer);
    if (prefersReducedMotion()) {
      finalizeLock();
    } else {
      state.lockTimer = setTimeout(finalizeLock, 340);
    }
  }

  function unlockDates() {
    if (!state.locked || state.locking) return;
    clearPendingError();
    clearTimeout(state.lockTimer);
    clearTimeout(state.copyTimer);
    clearTimeout(state.scanTimer);
    cancelAnimationFrame(state.scrambleRaf);
    state.locked = false;
    state.locking = false;
    consoleEl.removeAttribute('aria-busy');
    consoleEl.classList.remove('is-scanning');
    statusChipEl.classList.remove('is-locked');
    statusChipEl.disabled = true;
    statusChipEl.removeAttribute('aria-label');
    ribbonSvgEl.classList.remove('is-sealed');
    syncStatusFromState();
    renderCalendar(null);
    renderTelemetry();
    btnLock.focus();
  }

  function copyReservationCode() {
    if (!state.locked || !state.reservationCode) return;
    const code = state.reservationCode;
    const announce = () => {
      clearTimeout(state.copyTimer);
      setStatus(`Code copied — ${code}`, 'locked');
      state.copyTimer = setTimeout(() => syncStatusFromState(), 1800);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(code).then(announce, announce);
    } else {
      announce();
    }
  }

  /* ── Theme Toggle (matches <meta name="color-scheme"> + localStorage) ── */
  function getCurrentTheme() {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  }

  function applyTheme(theme, persist = false) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = resolved;
    const csMeta = document.querySelector('meta[name="color-scheme"]');
    if (csMeta) csMeta.setAttribute('content', resolved);
    const tcMeta = document.querySelector('meta[name="theme-color"]');
    if (tcMeta) tcMeta.setAttribute('content', resolved === 'light' ? '#f3efe7' : '#07090d');

    if (resolved === 'light') {
      themeLabelEl.textContent = 'Dark';
      themeToggleBtn.setAttribute('aria-label', 'Switch to dark theme');
    } else {
      themeLabelEl.textContent = 'Light';
      themeToggleBtn.setAttribute('aria-label', 'Switch to light theme');
    }

    if (persist) {
      try {
        localStorage.setItem('meridian-theme', resolved);
      } catch (e) {
        // Ignore storage quota / privacy mode errors
      }
    }
  }

  /* ── Event Wiring ── */
  themeToggleBtn.addEventListener('click', () => {
    const next = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'meridian-theme' && (e.newValue === 'light' || e.newValue === 'dark')) {
      applyTheme(e.newValue, false);
    }
  });

  btnPrevMonth.addEventListener('click', () => navigateMonth(-1));
  btnNextMonth.addEventListener('click', () => navigateMonth(1));
  btnToday.addEventListener('click', () => jumpToDate(TODAY, true));
  btnClear.addEventListener('click', clearSelection);

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  btnGuestDec.addEventListener('click', () => {
    if (state.locked || state.locking || state.guests <= 1) return;
    state.guests -= 1;
    renderTelemetry();
    renderCalendar(null);
  });

  btnGuestInc.addEventListener('click', () => {
    if (state.locked || state.locking || state.guests >= 6) return;
    state.guests += 1;
    renderTelemetry();
    renderCalendar(null);
  });

  btnLock.addEventListener('click', lockDates);
  btnModify.addEventListener('click', unlockDates);
  statusChipEl.addEventListener('click', copyReservationCode);

  consoleEl.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || prefersReducedMotion()) return;
    const rect = consoleEl.getBoundingClientRect();
    consoleEl.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    consoleEl.style.setProperty('--my', `${e.clientY - rect.top}px`);
  });

  consoleEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.locked && !state.locking) {
      e.preventDefault();
      unlockDates();
    }
  });

  // Calendar pointer & focus interactions (delegated)
  gridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.day-cell');
    if (!btn || !btn.dataset.date) return;
    const d = parseIsoKey(btn.dataset.date);
    state.focusedDate = d;
    handleDaySelect(d);
  });

  gridEl.addEventListener('pointermove', (e) => {
    if (state.locked || state.locking || e.pointerType === 'touch') return;
    const btn = e.target.closest('.day-cell');
    if (!btn || !btn.dataset.date) return;

    if (!prefersReducedMotion()) {
      const rect = btn.getBoundingClientRect();
      btn.style.setProperty('--gx', `${e.clientX - rect.left}px`);
      btn.style.setProperty('--gy', `${e.clientY - rect.top}px`);
    }

    if (state.rangeStart && !state.rangeEnd) {
      const d = parseIsoKey(btn.dataset.date);
      if (!isSameDate(d, state.hoveredDate)) {
        state.hoveredDate = d;
        updateCellRangeClassesOnly();
        ribbon.updateTargets(false);
        renderTelemetry();
        if (compareDates(d, state.rangeStart) > 0 && rangeHasBlackout(state.rangeStart, d)) {
          setStatus('Range crosses a booked night', 'error');
        } else if (isBlackout(d)) {
          setStatus('Date unavailable — choose an open night.', 'error');
        } else {
          syncStatusFromState();
        }
      }
    } else if (!state.rangeStart) {
      const d = parseIsoKey(btn.dataset.date);
      if (isUnavailable(d)) {
        setStatus(isPast(d) ? 'Past date' : 'Unavailable night', 'idle');
      } else {
        setStatus(`${fmtShortDate.format(toUTCDate(d))} · ${fmtCurrency.format(getNightlyRate(d, state.guests))} / night`, 'idle');
      }
    }
  });

  gridEl.addEventListener('pointerleave', () => {
    if (state.hoveredDate) {
      state.hoveredDate = null;
      updateCellRangeClassesOnly();
      ribbon.updateTargets(false);
      renderTelemetry();
    }
    if (!state.locked && !state.locking) syncStatusFromState();
  });

  gridEl.addEventListener('focusout', (e) => {
    if (gridEl.contains(e.relatedTarget)) return;
    if (state.hoveredDate) {
      state.hoveredDate = null;
      updateCellRangeClassesOnly();
      ribbon.updateTargets(false);
      renderTelemetry();
    }
    if (!state.locked && !state.locking) syncStatusFromState();
  });

  gridEl.addEventListener('keydown', (e) => {
    if (state.locked || state.locking) return;
    const btn = e.target.closest('.day-cell');
    if (!btn || !btn.dataset.date) return;
    const cur = parseIsoKey(btn.dataset.date);
    let next = null;

    switch (e.key) {
      case 'ArrowLeft':
        next = addDays(cur, -1);
        break;
      case 'ArrowRight':
        next = addDays(cur, 1);
        break;
      case 'ArrowUp':
        next = addDays(cur, -7);
        break;
      case 'ArrowDown':
        next = addDays(cur, 7);
        break;
      case 'Home':
        next = addDays(cur, -dayOfWeek(cur));
        break;
      case 'End':
        next = addDays(cur, 6 - dayOfWeek(cur));
        break;
      case 'PageUp': {
        const m = addMonths(cur.year, cur.month, -1);
        next = makeDate(m.year, m.month, Math.min(cur.day, daysInMonth(m.year, m.month)));
        break;
      }
      case 'PageDown': {
        const m = addMonths(cur.year, cur.month, 1);
        next = makeDate(m.year, m.month, Math.min(cur.day, daysInMonth(m.year, m.month)));
        break;
      }
      case 'Escape':
        e.preventDefault();
        clearSelection();
        return;
      default:
        return;
    }

    e.preventDefault();
    const minEpoch = toEpochDay(makeDate(MIN_VIEW.year, MIN_VIEW.month, 1));
    const maxLastDay = daysInMonth(MAX_VIEW.year, MAX_VIEW.month);
    const maxEpoch = toEpochDay(makeDate(MAX_VIEW.year, MAX_VIEW.month, maxLastDay));
    const clampedEpoch = Math.max(minEpoch, Math.min(maxEpoch, toEpochDay(next)));
    const target = fromEpochDay(clampedEpoch);

    // Update roving preview ribbon while navigating with keyboard
    if (state.rangeStart && !state.rangeEnd) {
      state.hoveredDate = target;
    }

    if (target.month !== state.viewMonth || target.year !== state.viewYear) {
      jumpToDate(target, true);
    } else {
      state.focusedDate = target;
      cellButtons.forEach((b) => {
        b.tabIndex = b.dataset.date === isoKey(target) ? 0 : -1;
      });
      const targetBtn = cellButtons.find((b) => b.dataset.date === isoKey(target));
      if (targetBtn) targetBtn.focus();
      updateCellRangeClassesOnly();
      ribbon.updateTargets(false);
    }
    renderTelemetry();

    if (state.rangeStart && !state.rangeEnd) {
      if (compareDates(target, state.rangeStart) > 0 && rangeHasBlackout(state.rangeStart, target)) {
        setStatus('Range crosses a booked night', 'error');
      } else if (isBlackout(target)) {
        setStatus('Date unavailable — choose an open night.', 'error');
      } else {
        syncStatusFromState();
      }
    } else if (!state.rangeStart) {
      if (isUnavailable(target)) {
        setStatus(isPast(target) ? 'Past date' : 'Unavailable night', 'idle');
      } else {
        setStatus(`${fmtShortDate.format(toUTCDate(target))} · ${fmtCurrency.format(getNightlyRate(target, state.guests))} / night`, 'idle');
      }
    }
  });

  /* ── Live Reduced Motion Preference Listener ── */
  const onMotionChange = (ev) => {
    if (!ev.matches) return;
    ribbon.snapToTargets();
    ribbon.draw();
    cancelAnimationFrame(state.scrambleRaf);
    clearTimeout(state.scanTimer);
    consoleEl.classList.remove('is-scanning');
    ribbonSvgEl.classList.remove('is-sealed');
    gridWrapEl.classList.remove('is-shaking');
    if (state.locked && state.reservationCode) {
      statusChipTextEl.textContent = state.reservationCode;
    }
  };
  if (typeof motionMQ.addEventListener === 'function') {
    motionMQ.addEventListener('change', onMotionChange);
  } else if (typeof motionMQ.addListener === 'function') {
    motionMQ.addListener(onMotionChange);
  }

  /* ── Initialize ── */
  applyTheme(getCurrentTheme(), false);
  buildStaticGrid();
  const ribbon = new ElasticRibbonEngine();
  renderCalendar(null);
  renderTelemetry();
  ribbon.measure();

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => ribbon.measure());
    ro.observe(gridWrapEl);
  } else {
    window.addEventListener('resize', () => ribbon.measure());
  }
})();
