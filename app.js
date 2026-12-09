/* 换算小工具 —— 纯函数 + DOM 绑定。
   纯函数部分可在 Node 中直接 require 测试（见 tools/test-converter.mjs）。 */
(function (global) {
  'use strict';

  /* ============================================================
   * 一、人民币大写
   * ============================================================ */

  var RMB_DIGITS = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
  var RMB_UNITS = ['', '拾', '佰', '仟'];
  var RMB_SECTIONS = ['', '万', '亿', '万亿'];

  // 把 4 位以内的数转成大写（不含节权位），入参统一补零到 4 位
  function fourToUpper(sec) {
    var out = '';
    var zero = false;
    for (var i = 0; i < sec.length; i++) {
      var d = sec.charCodeAt(i) - 48;
      var unit = RMB_UNITS[sec.length - 1 - i];
      if (d === 0) {
        zero = true;
      } else {
        if (zero && out) out += '零';
        zero = false;
        out += RMB_DIGITS[d] + unit;
      }
    }
    return out;
  }

  // 整数部分转大写
  function intToUpper(intStr) {
    intStr = intStr.replace(/^0+/, '');
    if (intStr === '') return '零';

    var sections = [];
    for (var end = intStr.length; end > 0; end -= 4) {
      sections.unshift(intStr.slice(Math.max(0, end - 4), end));
    }

    var out = '';
    var pendingZero = false;
    for (var i = 0; i < sections.length; i++) {
      var sec = sections[i];
      var idx = sections.length - 1 - i;
      if (Number(sec) === 0) {
        if (out) pendingZero = true;
        continue;
      }
      var padded = sec.padStart(4, '0');
      if (out && (pendingZero || padded.charAt(0) === '0')) out += '零';
      out += fourToUpper(padded) + RMB_SECTIONS[idx];
      pendingZero = false;
    }
    return out;
  }

  function groupThousands(str) {
    return str.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /**
   * 金额转人民币大写。
   * @param {string|number} raw
   * @returns {{ok: boolean, upper?: string, lower?: string, error?: string}}
   */
  function toRMB(raw) {
    var s = String(raw == null ? '' : raw).replace(/[,，\s]/g, '');
    if (s === '') return { ok: false, error: '请输入金额' };

    var neg = false;
    if (s.charAt(0) === '-') { neg = true; s = s.slice(1); }

    if (!/^\d*(\.\d*)?$/.test(s) || s === '' || s === '.') {
      return { ok: false, error: '只能输入数字，最多两位小数' };
    }

    var parts = s.split('.');
    var intRaw = parts[0];
    var decRaw = parts[1] || '';

    if (decRaw.length > 2) return { ok: false, error: '最多支持两位小数' };
    if (intRaw.length > 16) return { ok: false, error: '数值过大，最多支持到 9999 万亿' };

    var intPart = intRaw === '' ? '0' : intRaw;
    var jiao = decRaw.charAt(0) ? decRaw.charCodeAt(0) - 48 : 0;
    var fen = decRaw.charAt(1) ? decRaw.charCodeAt(1) - 48 : 0;

    var upper = intToUpper(intPart) + '元';
    if (jiao === 0 && fen === 0) {
      upper += '整';
    } else {
      if (jiao > 0) {
        upper += RMB_DIGITS[jiao] + '角';
      } else if (fen > 0) {
        upper += '零';
      }
      if (fen > 0) upper += RMB_DIGITS[fen] + '分';
    }

    var lowerInt = intPart.replace(/^0+(?=\d)/, '');
    var lowerDec = (decRaw + '00').slice(0, 2);
    var lower = groupThousands(lowerInt) + '.' + lowerDec;

    if (neg) {
      if (/^零元/.test(upper)) return { ok: true, upper: '零元整', lower: lower };
      upper = '负' + upper;
      lower = '-' + lower;
    }
    return { ok: true, upper: upper, lower: lower };
  }

  /* ============================================================
   * 二、时间戳
   * ============================================================ */

  function pad2(n) { return String(n).padStart(2, '0'); }

  function localString(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function utcString(d) {
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) +
      ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds());
  }

  // 自动判断秒 / 毫秒
  function toMillis(value, unit) {
    var n = Number(value);
    if (!isFinite(n)) return NaN;
    if (unit === 's') return n * 1000;
    if (unit === 'ms') return n;
    return Math.abs(n) < 1e11 ? n * 1000 : n;
  }

  function relativeFrom(ms) {
    var diff = Date.now() - ms;
    var future = diff < 0;
    var abs = Math.abs(diff);
    var mins = Math.floor(abs / 60000);
    var text;
    if (abs < 45000) text = '刚刚';
    else if (mins < 60) text = mins + ' 分钟';
    else if (mins < 1440) text = Math.floor(mins / 60) + ' 小时';
    else if (mins < 43200) text = Math.floor(mins / 1440) + ' 天';
    else if (mins < 525600) text = Math.floor(mins / 43200) + ' 个月';
    else text = (abs / 31536000000).toFixed(1) + ' 年';
    if (text === '刚刚') return text;
    return future ? text + '后' : text + '前';
  }

  /* ============================================================
   * 三、单位换算
   * ============================================================ */

  function linear(units) {
    return units.map(function (u) { return { k: u[0], n: u[1], f: u[2] }; });
  }

  var UNIT_CATS = {
    length: {
      name: '长度', note: '英制单位按国际定义换算。',
      units: linear([
        ['m', '米', 1], ['km', '千米', 1000], ['dm', '分米', 0.1], ['cm', '厘米', 0.01],
        ['mm', '毫米', 0.001], ['um', '微米', 1e-6], ['in', '英寸', 0.0254],
        ['ft', '英尺', 0.3048], ['yd', '码', 0.9144], ['mi', '英里', 1609.344],
        ['nmi', '海里', 1852], ['里', '市里', 500], ['尺', '市尺', 1 / 3]
      ])
    },
    area: {
      name: '面积', note: '',
      units: linear([
        ['m2', '平方米', 1], ['km2', '平方千米', 1e6], ['cm2', '平方厘米', 1e-4],
        ['ha', '公顷', 10000], ['mu', '亩', 10000 / 15], ['ft2', '平方英尺', 0.09290304],
        ['yd2', '平方码', 0.83612736], ['acre', '英亩', 4046.8564224], ['fen', '分', 10000 / 150]
      ])
    },
    volume: {
      name: '体积', note: '美制液量单位。',
      units: linear([
        ['l', '升', 1], ['ml', '毫升', 0.001], ['m3', '立方米', 1000],
        ['cm3', '立方厘米', 0.001], ['gal', '加仑（美）', 3.785411784],
        ['qt', '夸脱（美）', 0.946352946], ['pt', '品脱（美）', 0.473176473],
        ['cup', '杯（美）', 0.2365882365], ['floz', '液量盎司（美）', 0.0295735295625],
        ['tbsp', '汤匙', 0.01478676478125], ['tsp', '茶匙', 0.00492892159375]
      ])
    },
    weight: {
      name: '重量', note: '市斤按 500 克计。',
      units: linear([
        ['kg', '千克', 1], ['g', '克', 0.001], ['mg', '毫克', 1e-6], ['t', '吨', 1000],
        ['jin', '市斤', 0.5], ['liang', '市两', 0.05], ['qian', '市钱', 0.005],
        ['lb', '磅', 0.45359237], ['oz', '盎司', 0.028349523125],
        ['ct', '克拉', 0.0002], ['gr', '格令', 0.00006479891]
      ])
    },
    temperature: {
      name: '温度', note: '温度不是线性比例换算，转换结果按源数值逐点计算。',
      units: [
        { k: 'c', n: '摄氏度 °C', toBase: function (v) { return v; }, fromBase: function (v) { return v; } },
        { k: 'f', n: '华氏度 °F', toBase: function (v) { return (v - 32) * 5 / 9; }, fromBase: function (v) { return v * 9 / 5 + 32; } },
        { k: 'k', n: '开尔文 K', toBase: function (v) { return v - 273.15; }, fromBase: function (v) { return v + 273.15; } },
        { k: 'r', n: '兰氏度 °R', toBase: function (v) { return (v - 491.67) * 5 / 9; }, fromBase: function (v) { return (v + 273.15) * 9 / 5; } }
      ]
    },
    speed: {
      name: '速度', note: '',
      units: linear([
        ['ms', '米/秒', 1], ['kmh', '千米/小时', 1 / 3.6], ['mph', '英里/小时', 0.44704],
        ['kn', '节', 0.5144444444], ['fts', '英尺/秒', 0.3048], ['mach', '马赫（海平面）', 340.3]
      ])
    },
    data: {
      name: '数据', note: '按 1024 进制（KiB/MiB 口径）计算。',
      units: linear([
        ['b', '字节 B', 1], ['kb', '千字节 KB', 1024], ['mb', '兆字节 MB', 1048576],
        ['gb', '吉字节 GB', 1073741824], ['tb', '太字节 TB', 1099511627776],
        ['pb', '拍字节 PB', 1125899906842624], ['bit', '比特 bit', 0.125]
      ])
    },
    time: {
      name: '时间', note: '',
      units: linear([
        ['s', '秒', 1], ['ms', '毫秒', 0.001], ['us', '微秒', 1e-6],
        ['min', '分钟', 60], ['h', '小时', 3600], ['d', '天', 86400],
        ['wk', '周', 604800], ['mo', '月（30 天）', 2592000], ['yr', '年（365 天）', 31536000]
      ])
    },
    pressure: {
      name: '压力', note: '',
      units: linear([
        ['pa', '帕斯卡 Pa', 1], ['kpa', '千帕 kPa', 1000], ['mpa', '兆帕 MPa', 1e6],
        ['bar', '巴 bar', 1e5], ['mbar', '毫巴 mbar', 100],
        ['atm', '标准大气压 atm', 101325], ['psi', '磅力/平方英寸 psi', 6894.757293168],
        ['mmhg', '毫米汞柱 mmHg', 133.322387415]
      ])
    },
    angle: {
      name: '角度', note: '',
      units: linear([
        ['deg', '度 °', 1], ['rad', '弧度 rad', 180 / Math.PI],
        ['min', '角分 ′', 1 / 60], ['sec', '角秒 ″', 1 / 3600],
        ['turn', '圈', 360], ['grad', '百分度 grad', 0.9]
      ])
    }
  };

  function convertUnit(value, fromKey, toKey, catKey) {
    var cat = UNIT_CATS[catKey];
    if (!cat) return NaN;
    var from = null, to = null;
    for (var i = 0; i < cat.units.length; i++) {
      if (cat.units[i].k === fromKey) from = cat.units[i];
      if (cat.units[i].k === toKey) to = cat.units[i];
    }
    if (!from || !to) return NaN;
    var base = from.toBase ? from.toBase(value) : value * from.f;
    return to.fromBase ? to.fromBase(base) : base / to.f;
  }

  // 12 位有效数字，去掉末尾多余的 0
  function formatNumber(n) {
    if (n == null || !isFinite(n)) return '—';
    if (n === 0) return '0';
    var abs = Math.abs(n);
    if (abs < 1e-9 || abs >= 1e16) {
      return n.toExponential(6).replace(/\.?0+e/, 'e');
    }
    var s = n.toPrecision(12);
    if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  /* ============================================================
   * 导出（供 Node 测试）
   * ============================================================ */
  var API = {
    toRMB: toRMB,
    toMillis: toMillis,
    relativeFrom: relativeFrom,
    convertUnit: convertUnit,
    formatNumber: formatNumber,
    UNIT_CATS: UNIT_CATS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    return;
  }

  /* ============================================================
   * 以下为浏览器 DOM 绑定
   * ============================================================ */
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 标签页 ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tabs [role="tab"]'));
  var panels = {
    rmb: $('panel-rmb'),
    time: $('panel-time'),
    unit: $('panel-unit')
  };

  function selectTab(name) {
    tabs.forEach(function (t) {
      var on = t.dataset.tab === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.keys(panels).forEach(function (k) {
      panels[k].hidden = k !== name;
    });
    if (location.hash !== '#' + name) {
      history.replaceState(null, '', '#' + name);
    }
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () { selectTab(t.dataset.tab); });
  });

  var initial = (location.hash || '').replace('#', '');
  if (panels[initial]) selectTab(initial);

  /* ---------- 复制按钮 ---------- */
  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = '已复制';
      btn.classList.add('done');
      setTimeout(function () {
        btn.textContent = old;
        btn.classList.remove('done');
      }, 1200);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done && done(); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy-target]');
    if (!btn) return;
    var target = document.getElementById(btn.dataset.copyTarget);
    if (target) copyText((target.textContent || '').trim(), btn);
  });

  /* ---------- 人民币 ---------- */
  var rmbInput = $('rmb-input');
  var rmbUpper = $('rmb-upper');
  var rmbLower = $('rmb-lower');
  var rmbError = $('rmb-error');

  function renderRMB() {
    var r = toRMB(rmbInput.value);
    if (r.ok) {
      rmbUpper.textContent = r.upper;
      rmbLower.textContent = r.lower;
      rmbError.hidden = true;
      rmbError.textContent = '';
    } else {
      if (rmbInput.value.trim() === '') {
        rmbUpper.textContent = '零元整';
        rmbLower.textContent = '0.00';
        rmbError.hidden = true;
      } else {
        rmbError.textContent = r.error;
        rmbError.hidden = false;
      }
    }
  }

  rmbInput.addEventListener('input', renderRMB);
  $('rmb-clear').addEventListener('click', function () {
    rmbInput.value = '';
    renderRMB();
    rmbInput.focus();
  });
  renderRMB();

  /* ---------- 时间戳 ---------- */
  var tzName = $('tz-name');
  try {
    var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    var offset = -new Date().getTimezoneOffset();
    var sign = offset >= 0 ? '+' : '-';
    var oh = Math.floor(Math.abs(offset) / 60);
    var om = Math.abs(offset) % 60;
    tzName.textContent = tz + ' (UTC' + sign + oh + (om ? ':' + pad2(om) : '') + ')';
  } catch (e) { /* ignore */ }

  function renderNow() {
    var d = new Date();
    var ms = d.getTime();
    $('now-s').textContent = String(Math.floor(ms / 1000));
    $('now-ms').textContent = String(ms);
    $('now-local').textContent = localString(d);
    $('now-utc').textContent = utcString(d);
    $('now-iso').textContent = d.toISOString();
  }
  renderNow();
  setInterval(renderNow, 500);

  var tsInput = $('ts-input');
  var tsUnit = $('ts-unit');
  var tsResult = $('ts-result');
  var tsError = $('ts-error');

  function renderTs() {
    var raw = tsInput.value.trim();
    if (raw === '') {
      tsResult.hidden = true;
      tsError.hidden = true;
      return;
    }
    if (!/^-?\d+(\.\d+)?$/.test(raw)) {
      tsResult.hidden = true;
      tsError.textContent = '请输入纯数字时间戳';
      tsError.hidden = false;
      return;
    }
    var ms = toMillis(raw, tsUnit.value);
    if (!isFinite(ms) || isNaN(ms)) {
      tsResult.hidden = true;
      tsError.textContent = '无法识别这个时间戳';
      tsError.hidden = false;
      return;
    }
    var d = new Date(ms);
    if (isNaN(d.getTime())) {
      tsResult.hidden = true;
      tsError.textContent = '时间戳超出可表示范围';
      tsError.hidden = false;
      return;
    }
    tsError.hidden = true;
    tsResult.hidden = false;
    $('ts-local').textContent = localString(d);
    $('ts-utc').textContent = utcString(d);
    $('ts-iso').textContent = d.toISOString();
    $('ts-relative').textContent = relativeFrom(d.getTime());
  }

  tsInput.addEventListener('input', renderTs);
  tsUnit.addEventListener('change', renderTs);

  var dateInput = $('date-input');
  function fmtLocalInput(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function renderDate() {
    if (!dateInput.value) {
      $('date-s').textContent = '—';
      $('date-ms').textContent = '—';
      return;
    }
    var d = new Date(dateInput.value);
    if (isNaN(d.getTime())) {
      $('date-s').textContent = '—';
      $('date-ms').textContent = '—';
      return;
    }
    $('date-s').textContent = String(Math.floor(d.getTime() / 1000));
    $('date-ms').textContent = String(d.getTime());
  }
  dateInput.addEventListener('input', renderDate);
  $('date-now').addEventListener('click', function () {
    dateInput.value = fmtLocalInput(new Date());
    renderDate();
  });
  dateInput.value = fmtLocalInput(new Date());
  renderDate();

  /* ---------- 单位换算 ---------- */
  var catWrap = $('unit-cats');
  var fromValue = $('unit-from-value');
  var toValue = $('unit-to-value');
  var fromSel = $('unit-from');
  var toSel = $('unit-to');
  var unitNote = $('unit-note');
  var unitError = $('unit-error');
  var refTitle = $('unit-ref-title');
  var refTable = $('unit-ref');

  var currentCat = 'length';

  function renderCats() {
    catWrap.innerHTML = '';
    Object.keys(UNIT_CATS).forEach(function (key) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = UNIT_CATS[key].name;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', key === currentCat ? 'true' : 'false');
      b.addEventListener('click', function () {
        currentCat = key;
        renderCats();
        renderUnitSelects(true);
      });
      catWrap.appendChild(b);
    });
  }

  function fillSelect(sel, units) {
    sel.innerHTML = '';
    units.forEach(function (u) {
      var o = document.createElement('option');
      o.value = u.k;
      o.textContent = u.n;
      sel.appendChild(o);
    });
  }

  function renderUnitSelects(reset) {
    var cat = UNIT_CATS[currentCat];
    var prevFrom = fromSel.value;
    var prevTo = toSel.value;
    fillSelect(fromSel, cat.units);
    fillSelect(toSel, cat.units);
    if (!reset) {
      if (prevFrom) fromSel.value = prevFrom;
      if (prevTo) toSel.value = prevTo;
    }
    if (fromSel.selectedIndex < 0) fromSel.selectedIndex = 0;
    if (toSel.selectedIndex < 0) toSel.selectedIndex = Math.min(1, cat.units.length - 1);
    unitNote.textContent = cat.note || '';
    renderRef();
    convertFrom();
  }

  function renderRef() {
    var cat = UNIT_CATS[currentCat];
    var from = null;
    for (var i = 0; i < cat.units.length; i++) {
      if (cat.units[i].k === fromSel.value) from = cat.units[i];
    }
    refTitle.textContent = from ? '1 ' + from.n : '—';
    var rows = ['<thead><tr><th>单位</th><th>数值</th></tr></thead><tbody>'];
    cat.units.forEach(function (u) {
      var v = convertUnit(1, fromSel.value, u.k, currentCat);
      rows.push('<tr><td>' + u.n + '</td><td>' + formatNumber(v) + '</td></tr>');
    });
    rows.push('</tbody>');
    refTable.innerHTML = rows.join('');
  }

  function convertFrom() {
    unitError.hidden = true;
    var raw = fromValue.value.trim().replace(/,/g, '');
    if (raw === '' || raw === '-' || raw === '.') {
      toValue.value = '';
      return;
    }
    var v = Number(raw);
    if (!isFinite(v)) {
      unitError.textContent = '请输入有效数字';
      unitError.hidden = false;
      toValue.value = '';
      return;
    }
    var out = convertUnit(v, fromSel.value, toSel.value, currentCat);
    toValue.value = formatNumber(out);
    renderRef();
  }

  function convertTo() {
    unitError.hidden = true;
    var raw = toValue.value.trim().replace(/,/g, '');
    if (raw === '' || raw === '-' || raw === '.') {
      fromValue.value = '';
      return;
    }
    var v = Number(raw);
    if (!isFinite(v)) {
      unitError.textContent = '请输入有效数字';
      unitError.hidden = false;
      fromValue.value = '';
      return;
    }
    var out = convertUnit(v, toSel.value, fromSel.value, currentCat);
    fromValue.value = formatNumber(out);
    renderRef();
  }

  fromValue.addEventListener('input', convertFrom);
  toValue.addEventListener('input', convertTo);
  fromSel.addEventListener('change', function () { convertFrom(); });
  toSel.addEventListener('change', function () { convertFrom(); });
  $('unit-swap').addEventListener('click', function () {
    var a = fromSel.value;
    fromSel.value = toSel.value;
    toSel.value = a;
    convertFrom();
  });

  renderCats();
  renderUnitSelects(true);

})(typeof globalThis !== 'undefined' ? globalThis : this);
