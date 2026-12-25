const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const load = name => vm.runInThisContext(fs.readFileSync(path.join(root, 'assets', name), 'utf8'), {filename: name});
for (const name of ['defaults.js', 'kernel.js', 'core.js', 'exports.js', 'worker.js', 'project.js']) load(name);
function model(periodic = false) {
  const c = TE.defaultModel();
  Object.assign(c, {mode: periodic ? 'periodic' : 'steady', nx: 4, ny: 1, lx: .001, ly: .001, depth: .001,
    materialMap: [0, 0, 0, 0], samples: 64, frequency: 2, maxPeriods: 100});
  c.materials = [{name: 'Reference', color: '#73d8d0', rho: 2000, Cp: 500, k: 2, sigma: 1e5, alpha: 0, beta: 0, alphaSlope: 0, hall: 0, nernst: 0, righiLeduc: 0, magnetoresistance: 0}];
  c.sweep = {enabled: false};
  c.electrical.value = {bias: periodic ? 0 : .2, amplitude: periodic ? .2 : 0, phase: 0};
  for (const side of ['left', 'right']) c.thermal[side] = {kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0};
  return c;
}
// The saved view of a project file, complete as Save project writes it.
const savedView = (extra = {}) => ({field: 'temperature', harmonic: 0, representation: 'amplitude', arrows: false,
  profileField: 'temperature', terminalTrace: 'voltage', timeFraction: 0, probe: 0, plane: 'xy', section: 0, ...extra});
const elements = new Map();
function el(id) {
  if (!elements.has(id)) elements.set(id, {value: '', textContent: '', innerHTML: '', hidden: false, disabled: false, checked: false,
    max: 0, dataset: {}, style: {setProperty(){}}, options: [], selectedOptions: [{text: 'Temperature'}], classList: {toggle(){}, remove(){}, add(){}, contains(c){return (elements.get(id).className || '').split(/\s+/).includes(c);}},
    setAttribute(){}, removeAttribute(){}, setCustomValidity(){}, addEventListener(){}});
  return elements.get(id);
}
globalThis.document = {getElementById: el, querySelector: () => el('main'), querySelectorAll: () => [], documentElement: {dataset: {}}};
globalThis.window = {};
globalThis.TETheme = {colors: () => new Proxy({}, {get: () => '#000000'})};
load('ui-state.js');
for (const name of ['ui-model.js', 'ui-plots.js', 'ui-sweep.js', 'ui-worker.js', 'ui-downloads.js', 'ui-project.js']) load(name);
const app = TEApp;
const noop = () => {};
// The colours of the dark theme, which the style sheet defines before those of the light one.
const darkTheme = Object.fromEntries([...fs.readFileSync(path.join(root, 'assets', 'style.css'), 'utf8').matchAll(/(--[\w-]+):\s*([^;]+);/g)].reverse().map(([, name, value]) => [name, value]));
function appContext(initial = {}, {search = ''} = {}) {
  const els = new Map(), ctx2d = new Proxy({}, {get: (t, k) => k === 'measureText' ? () => ({width: 10}) : k in t ? t[k] : noop, set: (t, k, v) => (t[k] = v, true)});
  const makeEl = (id = '', tagName = 'DIV') => {
    const classes = new Set(), attributes = {}, _listeners = {};
    let _text = '', _html = '', _observers = [];
    const notify = () => {
      if (!_observers.length) return;
      const list = [..._observers];
      queueMicrotask(() => list.forEach(fn => fn()));
    };
    const node = {
      id, tagName, value: initial[id] ?? '', hidden: false, disabled: false, checked: false, type: '', max: 0,
      dataset: {}, style: {setProperty: noop}, options: [{}, {}, {}], selectedOptions: [{text: 'Temperature', textContent: 'Temperature'}],
      files: [], children: [], parentElement: null, listeners: {}, attributes, _observe(fn) { _observers.push(fn); },
      get textContent() { return _text; }, set textContent(v) { const s = String(v ?? ''); if (s !== _text) { _text = s; notify(); } },
      get innerHTML() { return _html; }, set innerHTML(v) { const s = String(v ?? ''); if (s !== _html) { _html = s; notify(); } },
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v ?? '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); notify(); },
      get firstElementChild() { return this.children[0] ?? null; },
      classList: {
        add(...c) { c.forEach(x => classes.add(x)); notify(); },
        remove(...c) { c.forEach(x => classes.delete(x)); notify(); },
        contains: c => classes.has(c),
        toggle(c, force) { const on = force === undefined ? !classes.has(c) : Boolean(force); if (on) classes.add(c); else classes.delete(c); notify(); return on; }
      },
      setAttribute(k, v) { attributes[k] = String(v); },
      getAttribute(k) { return Object.hasOwn(attributes, k) ? attributes[k] : null; },
      hasAttribute(k) { return Object.hasOwn(attributes, k); },
      removeAttribute(k) { delete attributes[k]; },
      toggleAttribute(k, force) { const on = force === undefined ? !Object.hasOwn(attributes, k) : Boolean(force); if (on) attributes[k] = ''; else delete attributes[k]; return on; },
      setCustomValidity: noop, focus: noop, click: noop, close() { this.open = false; }, showModal() { this.open = true; },
      addEventListener(type, fn) { ( _listeners[type] ??= [] ).push(fn); this.listeners[type] = (...args) => _listeners[type].forEach(f => f(...args)); },
      appendChild(child) { if (child && typeof child === 'object') { child.parentElement = this; this.children.push(child); notify(); } return child; },
      append(...nodes) { nodes.forEach(n => this.appendChild(n)); },
      removeChild(child) { const i = this.children.indexOf(child); if (i >= 0) { this.children.splice(i, 1); child.parentElement = null; notify(); } return child; },
      replaceWith(other) {
        if (!this.parentElement) return;
        const p = this.parentElement, i = p.children.indexOf(this);
        if (i >= 0) { p.children[i] = other; other.parentElement = p; this.parentElement = null; }
      },
      contains(other) { for (let cur = other; cur; cur = cur.parentElement) if (cur === this) return true; return false; },
      matches: () => false,
      closest(sel) {
        for (let cur = this; cur; cur = cur.parentElement) {
          if (sel.startsWith('.') && cur.classList?.contains(sel.slice(1))) return cur;
          if (sel.startsWith('#') && cur.id === sel.slice(1)) return cur;
          if (sel === 'label' && cur.tagName === 'LABEL') return cur;
          if (sel === '[data-material]' && cur.dataset?.material !== undefined) return cur;
          if (sel === '[data-side]' && cur.dataset?.side !== undefined) return cur;
        }
        return null;
      },
      querySelector: () => null, querySelectorAll: () => [],
      cloneNode() { const c = makeEl(this.id, this.tagName); c.textContent = _text; return c; },
      getContext: () => ctx2d, getBoundingClientRect: () => ({left: 0, top: 0, right: 100, bottom: 30, width: 100, height: 30}),
      clientWidth: 700, clientHeight: 400
    };
    return node;
  };
  const get = id => {
    if (!els.has(id)) els.set(id, makeEl(id));
    return els.get(id);
  };
  const docListeners = {}, rootEl = makeEl('root', 'HTML');
  class MockMutationObserver {
    constructor(fn) { this.fn = fn; }
    observe(target) { target?._observe?.(this.fn); }
    disconnect() {}
  }
  const sandbox = {console, Blob, TextEncoder, TextDecoder, DecompressionStream, CompressionStream, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, performance, structuredClone, queueMicrotask,
    MutationObserver: MockMutationObserver, innerWidth: 1280, innerHeight: 800,
    devicePixelRatio: 1, requestAnimationFrame: () => 0, windowListeners: {}, location: {search, protocol: 'https:'},
    getComputedStyle: () => ({getPropertyValue: name => darkTheme[name]}),
    addEventListener(type, fn) {(this.windowListeners[type] ??= []).push(fn);}, fetch: () => Promise.reject(new Error('offline')),
    URL: {createObjectURL: () => 'blob:', revokeObjectURL: noop},
    document: {getElementById: get, querySelector: () => get('main'), querySelectorAll: () => [], listeners: {},
      addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); this.listeners[type] = (...args) => docListeners[type].forEach(f => f(...args)); },
      documentElement: rootEl, activeElement: null, createElement: tag => makeEl('', String(tag).toUpperCase())}};
  sandbox.globalThis = sandbox; sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const name of ['theme.js', 'defaults.js', 'core.js', 'exports.js', 'worker.js', 'project.js', 'ui-state.js', 'ui-model.js', 'ui-plots.js', 'ui-view3d.js', 'ui-sweep.js', 'ui-worker.js', 'ui-downloads.js', 'ui-project.js', 'app.js', 'ui-shell.js', 'ui-tips.js', 'ui-log.js'])
    vm.runInContext(fs.readFileSync(path.join(root, 'assets', name), 'utf8'), sandbox, {filename: name});
  return {context: sandbox, app: sandbox.TEApp, el: get, makeEl};
}
app.tab = noop;
app.notice = (s, error) => {el('status').textContent = s; el('badge').textContent = error ? 'ERROR' : 'READY';};
app.canvasFrame = () => ({ctx: new Proxy({}, {get: () => noop, set: () => true}), left: 50, top: 20, w: 400, h: 200});
app.contacts = noop;
function setView() {
  Object.assign(el('field'), {value: 'temperature', selectedOptions: [{text: 'Temperature'}]});
  el('harmonic').value = '2'; el('representation').value = 'imaginary'; el('profileField').value = 'temperature';
  el('profileTime').value = '16'; el('arrows').checked = true; app.probe = 7;
}
const bode = {quantity: 'temperature', harmonic: 2, reference: 'current', normalization: 'raw', phaseFloor: 1e-12,
  unwrap: false, x: .5, y: .5, z: .5, scale: 'physical', dbReference: 1, representation: 'polar'};
let checks = 0, failures = 0;
// A failing check is reported and the run continues, so one failure never hides the others.
async function check(label, fn) {
  try { await fn(); checks++; console.log('PASS', label); }
  catch (error) { failures++; process.exitCode = 1; console.log('FAIL', label); console.error(error); }
}
(async () => {
  for (const name of fs.readdirSync(path.join(root, 'assets')).filter(x => x.endsWith('.js'))) new vm.Script(fs.readFileSync(path.join(root, 'assets', name), 'utf8'));
  const dc = TE.runModel(model()), ac = TE.runModel(model(true));
  await check('DC / AC numerical smoke tests and imported-result dimensions', () => {
    assert(Math.abs(dc.terminalVoltage - .002) < 1e-12);
    assert(Math.abs(ac.harmonics.terminalVoltage[1].re - .002) < 1e-12);
    TE.checkProjectResult(dc); TE.checkProjectResult(ac);
  });
  await check('Passive sign convention: sink grounded, U = V(source) − V(sink), U = RI and P = UI', () => {
    // model(): source on the left edge (nodes 0, 5), sink on the right edge (nodes 4, 9), R = 0.01 Ω.
    for (const i of [4, 9]) assert.equal(dc.voltage[i], 0);
    for (const i of [0, 5]) assert.equal(dc.voltage[i], dc.terminalVoltage);
    assert(Math.abs(dc.current - .2) < 1e-15 && Math.abs(dc.electricalPower - 4e-4) < 1e-15);
    assert.equal(dc.electricalPower, dc.current * dc.terminalVoltage); assert(Math.abs(dc.energyResidual) < 1e-10);
    const v = model(); v.electrical = {...v.electrical, kind: 'voltage', value: {bias: .002, amplitude: 0, phase: 0}};
    const rv = TE.runModel(v); assert.equal(rv.terminalVoltage, .002); assert(Math.abs(rv.current - .2) < 1e-12);
    const o = model(); o.electrical = {...o.electrical, kind: 'open_circuit'}; assert(Math.abs(TE.runModel(o).current) < 1e-15);
  });
  await check('Ideal Peltier leg reproduces the analytic cooler solution', () => {
    // p-leg from a 300 K heat sink (sink electrode, left) to an insulated cold end (source electrode, right):
    // Tc = (K·Th + I²R/2) / (K + αI) and U = IR + α(Th − Tc). Implicit Peltier cooling needs few iterations.
    const I = 3, a = 2e-4, K = 1.6e-6 / 1.6e-3, R = 1.6e-3 / (1.1e5 * 1e-6), flux = () => ({kind: 'flux', value: 0});
    const c = TE.defaultModel(); Object.assign(c, {mode: 'steady', nx: 16, ny: 1, lx: 1.6e-3, ly: 1e-3, depth: 1e-3, materialMap: Array(16).fill(0)});
    c.materials = [{name: 'p-leg', color: '#73d8d0', rho: 7740, Cp: 154.4, k: 1.6, sigma: 1.1e5, alpha: a, beta: 0, alphaSlope: 0}];
    c.thermal = {left: {kind: 'temperature', value: 300}, right: flux(), top: flux(), bottom: flux()};
    c.electrical = {kind: 'current', value: {bias: I, amplitude: 0, phase: 0}, sourceSide: 'right', sinkSide: 'left', sourceRange: [0, 1], sinkRange: [0, 1]};
    const r = TE.runModel(c), Tc = (K * 300 + I * I * R / 2) / (K + a * I);
    for (const i of [16, 33]) assert(Math.abs(r.temperature[i] - Tc) < 1e-8);
    assert(Math.abs(r.terminalVoltage - (I * R + a * (300 - Tc))) < 1e-12);
    assert(Math.abs(r.energyResidual) < 1e-9 && r.diagnostics.iterations <= 5);
  });
  await check('Thermoelectric module example converges beyond its optimum current', async () => {
    const module = await app.moduleConfig(); // lib/ is not served here: built-in material copies
    const top = I => {
      const c = structuredClone(module); c.electrical.value.bias = I; const r = TE.runModel(c);
      assert(r.diagnostics.iterations <= 10 && Math.abs(r.energyResidual) < 1e-6 && r.terminalVoltage > 0);
      return Math.min(...r.temperature.slice(-(c.nx + 1)));
    };
    const t4 = top(4), t12 = top(12);
    assert(t4 < 240 && t12 > t4 && t12 < 300, `top plate ${t4} K at 4 A, ${t12} K at 12 A`);
  });
  await check('Electrodes must touch conducting material; unresolvable contrast is reported clearly', async () => {
    const module = await app.moduleConfig();
    assert.equal(TE.validateConfig(module).length, 0);
    const onPlate = structuredClone(module); // electrodes on the alumina plate (1E-12 S/m next to copper)
    Object.assign(onPlate.electrical, {sourceSide: 'bottom', sinkSide: 'bottom', sourceRange: [0, .4], sinkRange: [.6, 1]});
    assert.deepEqual(TE.validateConfig(onPlate).filter(i => /near-insulating/.test(i.message)).map(i => i.path), ['electrical.sourceRange', 'electrical.sinkRange']);
    const resistive = structuredClone(onPlate); resistive.materials[3] = {...resistive.materials[3], sigma: 1e-3}; // a resistive contact is fine
    assert.equal(TE.validateConfig(resistive).length, 0);
    const solver = TE.solverFromConfig(model()), T = solver.initial(), graphSolve = TE.graphSolve;
    TE.graphSolve = () => { throw new Error('CG failed: matrix not positive definite.'); };
    try { assert.throws(() => solver.electric(T, solver.properties(T).p, 0), /^Error: Electrical solve failed .*Move the electrode onto a conductor/); }
    finally { TE.graphSolve = graphSolve; }
  });
  await check('Insulator gaps reject unresolved current and open-circuit voltage, including magnetic solves', async () => {
    const c = await app.moduleConfig();
    for (let j = 25; j < 28; j++) c.materialMap[j * c.nx + 12] = 4; // one-cell-wide cut through the entire top strap
    c.thermal.bottom.value.bias = 350; c.thermal.top = {kind: 'temperature', value: 300, h: 0};
    assert(TE.validateConfig(c).some(i => i.path === 'electrical' && /no conducting path/.test(i.message)));
    c.electrical.kind = 'open_circuit';
    assert.equal(TE.validateConfig(c).length, 0, 'Open-circuit models can still be edited and saved');
    for (const magneticField of [0, 1]) {
      c.magneticField = magneticField;
      const solver = TE.solverFromConfig(c), T = solver.initial();
      assert.throws(() => solver.electric(T, solver.properties(T).p, 0), /terminal voltage cannot be resolved/);
      assert.throws(() => TE.runModel(c), /terminal voltage cannot be resolved/);
    }
    c.magneticField = 0; c.electrical.kind = 'voltage'; c.electrical.value = 0;
    assert.equal(TE.validateConfig(c).length, 0, 'Voltage control does not infer a voltage from leakage');
    const voltageSolver = TE.solverFromConfig(c), T = voltageSolver.initial();
    assert.equal(voltageSolver.electric(T, voltageSolver.properties(T).p, 0).terminalVoltage, 0);
    c.electrical.kind = 'open_circuit'; c.materials[4].sigma = 1e-3;
    const resolved = TE.runModel(c);
    assert(resolved.converged && Number.isFinite(resolved.terminalVoltage) && Math.abs(resolved.terminalVoltage) < .1);
    assert.notEqual(resolved.terminalVoltage, 0, 'A finite resistive path must not force open-circuit voltage to zero');
  });
  await check('Electrical connectivity follows shared corner nodes, equipotential contacts and uniform resistors', () => {
    const c = {...model(), nx: 2, ny: 2, materialMap: [0, 1, 1, 0]};
    c.materials.push({...c.materials[0], name: 'Insulator', sigma: 1e-14});
    assert.equal(TE.validateConfig(c).length, 0, 'Diagonal cells share a conducting node in the solver');
    const s = TE.solverFromConfig(c), T = s.initial();
    assert.doesNotThrow(() => s.checkElectricalConnection(s.properties(T).p));
    assert(TE.hasResolvedElectricalPath(6, [0, 2], [3], visit => {
      for (const [a, b, sigma] of [[0, 1, 1], [1, 2, 1e-20], [2, 3, 1], [3, 4, 1e-20], [4, 5, 1]]) visit(a, b, sigma);
    }), 'An equipotential electrode bridges its own nodes');
    const low = model(); low.materials[0].sigma = 1e-14; low.electrical.kind = 'open_circuit';
    low.materials[0].alpha = 2e-4; low.thermal.right.value = 350;
    assert(Math.abs(TE.runModel(low).terminalVoltage - .01) < 1e-10, 'Uniform low conductivity does not erase Seebeck voltage');
  });
  await check('Open circuit across an insulating layer: the terminal voltage is the sum of the Seebeck voltages', () => {
    const lib = name => JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', name), 'utf8')).material, c = model();
    Object.assign(c, {nx: 12, ny: 1, materials: [lib('Si_n_1e15.json'), lib('Alumina.json')], materialMap: Array.from({length: 12}, (_, i) => i >= 4 && i < 8 ? 1 : 0)});
    c.electrical.kind = 'open_circuit'; c.thermal.left.value = 350; c.thermal.right.value = 300;
    for (const kernel of [TE.compiledKernel, null]) {
      const r = TE.createCore(TE.defaults, kernel).runModel(c), T = r.temperature; let U = 0;
      for (let i = 0; i < 12; i++) { const m = c.materials[c.materialMap[i]]; U += (m.alpha + m.alphaSlope * ((T[i] + T[i + 1]) / 2 - 300)) * (T[i + 1] - T[i]); }
      assert(Math.abs(r.terminalVoltage / U - 1) < 1e-9, `${r.terminalVoltage} V, not ${U} V`); assert.equal(r.current, 0);
    }
  });
  await check('Generated worker executes and decodes', () => {
    let message; const context = {self: {postMessage: m => {if (m.type === 'result' || m.type === 'error') message = structuredClone(m);}}};
    vm.runInNewContext(TE.workerSource(), context); context.self.onmessage({data: model()});
    assert.equal(message.type, 'result'); TE.checkProjectResult(TE.decodeWorkerMessage(message).result);
  });
  await check('Unknown thermal boundaries rejected; renderer whitelists sides', () => {
    const c = model(); c.thermal['extra" data-injected="yes'] = {kind: 'flux', value: 0};
    assert.throws(() => TE.checkEditorModel(c), /Unknown thermal boundary/);
    app.config = c; app.boundaryForm(); assert(!el('thermalCards').innerHTML.includes('data-injected'));
  });
  await check('Cell phasors cancel before magnitude; signed Re/Im; phase mask', () => {
    const r = structuredClone(ac); const row = r.harmonics.temperature[1];
    row.forEach(z => {z.re = 0; z.im = 0;});
    for (const i of [0, 5]) row[i] = {re: 1, im: 2}; for (const i of [1, 6]) row[i] = {re: -1, im: -2};
    assert.equal(TE.harmonicMap(r, 'temperature', 1).values[0], 0);
    assert.equal(TE.harmonicMap(r, 'temperature', 1, 'phase').values[0], null);
    row.forEach(z => {z.re = -3; z.im = 4;});
    assert.equal(TE.harmonicMap(r, 'temperature', 1).values[0], 5);
    assert.equal(TE.harmonicMap(r, 'temperature', 1, 'real').values[0], -3);
    assert.equal(TE.harmonicMap(r, 'temperature', 1, 'imaginary').values[0], 4);
    assert(Math.abs(TE.harmonicMap(r, 'temperature', 1, 'phase').values[0] - 126.86989764584402) < 1e-10);
  });
  await check('Probe readout under the map shows the displayed field at the probe', () => {
    // Values are shown with the scale of their field: one unit prefix and one last digit (3 significant digits of the span).
    const readout = () => el('probeReadout').textContent,
      f = (r, key, n, representation, unit) => {const {lo, hi} = TE.harmonicMap(r, key, n, representation).range; return app.fieldFormat(lo, hi, unit).text;};
    app.result = dc; setView(); el('results').hidden = false; app.drawResults(); // probe node 7: x = 0.5 mm, top edge
    assert.equal(el('probeReadout').hidden, false);
    assert.equal(readout(), 'Probe x = 0.5 mm, y = 1 mm · Temperature · DC = 300.02500 K · V = 1.000 mV'); // T spans 0.025 K, V 2 mV
    assert.equal(el('scaleMax').textContent, '300.02500'); assert.equal(el('scaleUnit').textContent, 'K');
    app.probe = 0; app.drawResults(); assert(readout().startsWith('Probe x = 0 mm, y = 0 mm'));
    // Cell fields: mean of the cells sharing the probe node (node 1 touches cells 0 and 1).
    assert.deepEqual(TE.probePhasor(dc, 'qx', 0, 1), {re: (dc.qx[0] + dc.qx[1]) / 2, im: 0});
    Object.assign(el('field'), {value: 'qx', selectedOptions: [{text: 'Heat flux qx'}]}); app.probe = 1; app.drawResults();
    assert(readout().includes(`Heat flux qx · DC = ${f(dc, 'qx', 0, 'amplitude', 'W/m²')((dc.qx[0] + dc.qx[1]) / 2)} · T = 300.01875 K · V = `), readout());
    // Periodic: same harmonic and representation as the map; no DC extras.
    app.result = ac; setView(); app.drawResults();
    assert.equal(readout(), `Probe x = 0.5 mm, y = 1 mm · Temperature · 2ω imaginary part = ${f(ac, 'temperature', 2, 'imaginary', 'K')(ac.harmonics.temperature[2][7].im)}`);
    el('representation').value = 'phase'; app.drawResults();
    assert(readout().endsWith(`2ω phase = ${app.fixed(app.phase(ac.harmonics.temperature[2][7]), .1)} °`), readout()); // 0.1° over a ±180° scale
    el('harmonic').value = '1'; app.drawResults(); // no 1ω temperature without Seebeck/TCR: masked like the map
    assert(readout().endsWith('1ω phase = — (below the phase threshold)'));
    for (const id of ['resultCanvas', 'profileCanvas']) el(id).getContext = () => ({clearRect: noop});
    app.clearResults(); assert.equal(el('probeReadout').hidden, true); assert.equal(readout(), '');
  });
  await check('Displayed numbers carry the digits the result resolves, not the full binary value', () => {
    assert.deepEqual([app.fmt(229.6061283), app.fmt(.02434741386), app.fmt(2e6), app.fmt(-1.2481e-4), app.fmt(0), app.fmt(-1e-20 * 0)], ['229.6', '0.02435', '2E6', '-1.248E-4', '0', '0']);
    const leg = app.rangeFormat(229.6061283, 300.1273); // a 70.5 K span: 0.01 K, both ends on the same digit
    assert.deepEqual([leg(229.6061283), leg(300.1273), leg(276.2344905)], ['229.61', '300.13', '276.23']);
    const small = app.rangeFormat(300, 300.0000124); // a 12 µK span keeps the digits that show it
    assert.deepEqual([small(300), small(300.0000124)], ['300.0000000', '300.0000124']);
    assert.equal(app.rangeFormat(300, 300)(300), '300'); // uniform field
    const V = app.fieldFormat(0, .05143, 'V'); // a voltage scale in mV
    assert.deepEqual([V.unit, V.format(0), V.text(.02434741386)], ['mV', '0', '24.35 mV']);
    const J = app.fieldFormat(-2.5e6, 2.5e6, 'A/m²'), phase = app.fieldFormat(-180, 180, '°');
    assert.deepEqual([J.text(1234567.89), J.text(-3e-9), phase.text(-17.2345)], ['1.235 MA/m²', '0 MA/m²', '-17.2 °']);
    assert.deepEqual([app.si(2, 'A'), app.si(.0514304, 'V'), app.si(1.0286e-1, 'W'), app.si(-4.2186e-5, 'V'), app.si(0, 'V'), app.si(300.12, 'K')],
      ['2 A', '51.43 mV', '102.9 mW', '-42.19 µV', '0 V', '300.1 K']);
    assert.deepEqual([app.fixed(1.0000001e-7, 1e-10), app.fixed(-4e-16, 5.1e-5)], ['1.000E-7', '0']); // E notation; noise below the last digit is 0
    assert.equal(app.tick(300.00012, 300, 300.0004), '300.00012'); // axis ticks: two significant digits of the span
  });
  await check('Colour scales of nodal fields span the nodal extremes', () => {
    const map = TE.harmonicMap(dc, 'temperature', 0);
    assert.equal(map.range.lo, 300); assert(Math.min(...map.values) > 300);
    assert.equal(map.range.hi, Math.max(...dc.temperature)); assert.deepEqual(TE.surfaceField(dc, 'temperature').range, map.range);
    app.result = dc; setView(); app.drawResults(); assert.equal(el('scaleMin').textContent, '300.00000'); // the last digit of the 0.025 K span
    assert.deepEqual(TE.harmonicMap(ac, 'temperature', 1, 'phase').range, {lo: -180, hi: 180});
  });
  await check('Sweep selection preserves harmonic, probe, representation and time fraction', () => {
    app.result = ac; setView(); const second = structuredClone(ac); second.frequency = 4; second.config.frequency = 4;
    app.sweepResult = {results: [ac, second]}; app.selectSweepPoint(1);
    assert.equal(app.result, second); assert.equal(el('harmonic').value, '2'); assert.equal(app.probe, 7);
    assert.equal(el('representation').value, 'imaginary'); assert.equal(el('profileTime').value, '16');
  });
  const dcFiles = await TE.completeResultsFiles(dc, {probe: 2}), acFiles = await TE.completeResultsFiles(ac, {probe: 7});
  await check('Exports include real and imaginary maps using shared rendering', () => {
    assert(acFiles.some(f => f.name === 'figures/temperature-1-real.svg'));
    assert(acFiles.some(f => f.name === 'figures/temperature-1-imaginary.svg'));
    assert(acFiles.find(f => f.name === 'report.html').data.includes('Complex nodal phasors are averaged'));
  });
  await check('Exports state the sign convention and the cycle diagnostics', () => {
    const report = acFiles.find(f => f.name === 'report.html').data, readme = acFiles.find(f => f.name === 'README.txt').data;
    assert.doesNotMatch(readme, /[^\n -~]/); // plain text without a byte-order mark: ASCII only
    assert(report.includes('terminal voltage U = V(source) − V(sink)') && report.includes('Cycle extrapolations') && report.includes('Terminal voltage tolerance (V)'));
    assert(readme.includes('Terminal voltage U = V(source) - V(sink)') && ac.convention.includes('V(source)-V(sink)'));
    assert.equal(JSON.parse(acFiles.find(f => f.name === 'manifest.json').data).formatVersion, 4);
  });
  const metadataFile = (kind = 'single', selectedIndex = 0, probe = 2) => ({name: 'project.json', data: JSON.stringify({
    format: TE.projectFormat, version: TE.projectVersion, kind, selectedIndex, view: savedView({probe}), bodeOptions: kind === 'sweep' ? bode : null
  })});
  await check('DC and AC project ZIPs restore exact data and probe', async () => {
    for (const [r, files, probe] of [[dc, dcFiles, 2], [ac, acFiles, 7]]) {
      const project = await TE.readProjectZip(await TE.zipFiles([...files, metadataFile('single', 0, probe)]));
      assert.deepEqual(project.result, r); assert.equal(project.view.probe, probe);
    }
  });
  const config = model(true); config.sweep = {enabled: true, min: 2, max: 4, points: 2, spacing: 'linear'};
  const results = []; TE.runSweep(config, m => {if (m.type === 'sweepPoint') results.push(m.result); if (m.type === 'sweepError') throw new Error(m.message);});
  const sweep = {config, results, frequencies: [2, 4], status: 'complete', message: 'Sweep completed.'};
  const sweepFiles = await app.sweepFiles(sweep, bode, results[0], 7);
  await check('Complete and stopped project sweeps import', async () => {
    const loaded = await TE.readProjectZip(await TE.zipFiles([...sweepFiles, metadataFile('sweep', 1, 7)])); assert.deepEqual(loaded.sweep, sweep);
    const stopped = {...sweep, results: [results[0]], status: 'stopped'};
    const loadedStopped = await TE.readProjectZip(await TE.zipFiles([...await app.sweepFiles(stopped, bode, results[0], 7), metadataFile('sweep', 0, 7)]));
    assert.equal(loadedStopped.sweep.results.length, 1); assert.equal(loadedStopped.sweep.status, 'stopped');
    // The points run at the same time: a stopped sweep can lack an earlier one, but never call itself complete.
    const gap = async status => TE.readProjectZip(await TE.zipFiles([...await app.sweepFiles({...sweep, results: [results[1]], status}, bode, results[1], 7), metadataFile('sweep', 0, 7)]));
    assert.deepEqual((await gap('stopped')).sweep.results, [results[1]]); await assert.rejects(() => gap('complete'), /Incomplete data/);
  });
  await check('The points of a sweep in any order, each on its own, equal the sweep in sequence', () => {
    const frequencies = TE.validateSweep(config);
    for (const index of [1, 0]) {
      const messages = [], own = TE.createCore(TE.defaults, TE.compiledKernel);
      assert.equal(own.runSweepPoint(config, frequencies, index, m => messages.push(m)), true);
      assert.deepEqual([messages[0].type, messages.at(-1).type, messages.at(-1).index], ['sweepStart', 'sweepPoint', index]);
      assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1).result)), JSON.parse(JSON.stringify(results[index]))); // to the last bit
    }
    const most = TE.defaults.limits.sweepWorkers; // one processor stays free, and one worker is the least
    assert.deepEqual([[13, 64], [3, 64], [13, 4], [13, 2], [13, 1], [13, undefined]].map(([points, n]) => TE.sweepWorkers(points, n)), [most, 3, 3, 1, 1, 1]);
  });
  await check('Impedance is U/I with no phase correction', () => {
    for (const row of TE.bodeRows(results, {quantity: 'impedance'})) assert(Math.abs(row.magnitude - .01) < 1e-12 && Math.abs(row.phase) < 1e-9);
    for (const row of TE.bodeRows(results, {quantity: 'terminalVoltage', reference: 'current'})) assert(Math.abs(row.phase) < 1e-9);
  });
  const rc = {...await app.rcConfig(), sweep: {enabled: false}, frequency: 30};
  let rcRun;
  await check('Cycle extrapolation reaches the same periodic state in far fewer cycles', () => {
    const run = extrapolate => TE.solverFromConfig(rc).solvePeriodic(30, {samples: 32, maxPeriods: 400, extrapolate});
    const fast = run(true), plain = run(false), a = fast.harmonics.terminalVoltage[1], b = plain.harmonics.terminalVoltage[1];
    assert(fast.periods <= 10 && plain.periods >= 50, `${fast.periods} vs ${plain.periods} cycles`);
    assert(fast.diagnostics.cycleExtrapolations >= 1 && plain.diagnostics.cycleExtrapolations === 0);
    assert(Math.hypot(a.re - b.re, a.im - b.im) / Math.hypot(b.re, b.im) < 1e-6);
    rcRun = TE.runModel(rc); // the application's path extrapolates by default
    assert(rcRun.converged && rcRun.periods <= 10 && rcRun.diagnostics.cycleExtrapolations >= 1, `runModel: ${rcRun.periods} cycles`);
    assert.deepEqual(TE.cycleExtrapolation([[0, 0], [1, 2], [1.5, 3]]).shift, [.5, 1]); // λ = 1/2: limit (2, 4)
    assert.equal(TE.cycleExtrapolation([[0], [1], [.5]]), null); // oscillating drift
    assert.equal(TE.cycleExtrapolation([[0], [1], [1.996]]), null); // λ ≥ 0.995: no reliable limit
    assert.equal(TE.cycleExtrapolation([[0], [1], [2]]), null); // λ = 1: a drift that does not decay
    assert(Math.abs(TE.cycleExtrapolation([[0], [1], [1.99]]).factor - 99) < 1e-9); // λ = 0.99
    assert.equal(TE.cycleExtrapolation([[0, 0], [1, 0], [1, .5]]), null); // drift changes direction
  });
  await check('No extrapolation without a periodic state', () => {
    const c = model(true); c.maxPeriods = 10; for (const side of ['left', 'right', 'top', 'bottom']) c.thermal[side] = {kind: 'flux', value: 0};
    let last; assert.throws(() => TE.runModel(c, noop, r => {last = r;}), /Periodic state not reached/); // adiabatic: Joule heat accumulates
    assert.equal(last.periods, 10); assert.equal(last.diagnostics.cycleExtrapolations, 0);
  });
  await check('Terminal-voltage tolerance follows the largest Seebeck coefficient', () => {
    assert.equal(ac.diagnostics.harmonicVoltageAtol, 1e-12); // α = 0: floor
    assert(Math.abs(rcRun.diagnostics.harmonicVoltageAtol - 2e-4 * 2e-7) < 1e-25); // Bi₂Te₃ × temperature tolerance
  });
  await check('Archives without project.json are rejected for DC, AC and sweeps', async () => {
    for (const files of [dcFiles, acFiles, sweepFiles]) {
      await assert.rejects(() => TE.zipFiles(files).then(TE.readProjectZip), /not a supported project/);
    }
  });
  let newZip;
  await check('Actual UI ZIP export restores sweep, selected point and view', async () => {
    app.result = results[0]; app.sweepResult = sweep; setView(); app.bodeOptions = () => bode;
    app.download = (name, data) => {newZip = data;}; const view = app.captureResultView();
    await app.exportZip(); assert(newZip instanceof Blob, el('exportStatus').textContent);
    const loaded = await TE.readProjectZip(newZip); assert.equal(loaded.selected, 0); assert.deepEqual(loaded.view, view); assert.deepEqual(loaded.sweep, sweep);
    assert.deepEqual(loaded.bodeOptions, bode);
  });
  await check('Actual UI single-result project export round trip', async () => {
    app.result = dc; app.sweepResult = null; setView(); app.$('harmonic').value = '0';
    let zip; app.download = (name, data) => {zip = data;}; await app.exportZip();
    const loaded = await TE.readProjectZip(zip); assert.deepEqual(loaded.result, dc); assert.equal(loaded.sweep, null);
  });
  await check('UI import restores sweep and selection without running solver', async () => {
    const fill = app.fill, drawBode = app.drawBode, refresh = app.refreshSweepPoints;
    app.fill = noop; app.drawBode = noop; app.refreshSweepPoints = noop;
    el('projectFile').files = [newZip]; await app.importProject();
    assert.deepEqual(app.result, results[0]); assert.equal(el('sweepPoint').value, '0'); assert.equal(el('representation').value, 'imaginary');
    assert.equal(el('profileTime').value, '16'); assert.equal(app.probe, 7); assert.equal(app.importingProject, false);
    app.fill = fill; app.drawBode = drawBode; app.refreshSweepPoints = refresh;
  });
  await check('Bad input preserves the open project and unlocks import', async () => {
    const before = app.result; el('projectFile').files = [new Blob(['invalid zip'])]; await app.importProject();
    assert.equal(app.result, before); assert.equal(app.importingProject, false); assert(el('status').textContent.startsWith('Project import failed:'));
  });
  await check('Projects without results: saved at any time, reopened ready to run', async () => {
    const applyGeometry = app.applyGeometry, fill = app.fill; let zip;
    app.applyGeometry = () => (app.config = model()); app.fill = noop; app.download = (name, data) => {zip = data;};
    app.result = null; app.inputsChanged = false; await app.saveProject(); // nothing computed: model and settings only
    let loaded = await TE.readProjectZip(zip);
    assert.deepEqual(loaded.config, model()); assert.equal(loaded.result, null); assert.equal(loaded.sweep, null);
    assert(el('status').textContent.startsWith('Project saved without results'));
    app.result = dc; app.sweepResult = null; setView(); el('harmonic').value = '0'; await app.saveProject(); // current results: complete
    assert.deepEqual((await TE.readProjectZip(zip)).result, dc);
    app.inputsChanged = true; await app.saveProject(); // inputs edited after the run: model only again
    assert.equal((await TE.readProjectZip(zip)).result, null); assert(el('status').textContent.includes('inputs changed after the last run'));
    el('projectFile').files = [zip]; await app.importProject();
    assert.deepEqual(app.config, model()); assert.equal(app.result, null); assert.equal(el('resultEmpty').hidden, false);
    assert(el('status').textContent.startsWith('Imported project without results'), el('status').textContent);
    const mixed = [{name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: TE.projectVersion, kind: 'model'})},
      {name: 'model.json', data: JSON.stringify(dc.config)}, {name: 'results.json', data: JSON.stringify(dc)}];
    await assert.rejects(() => TE.zipFiles(mixed).then(TE.readProjectZip), /Project kind disagrees/);
    app.applyGeometry = applyGeometry; app.fill = fill; app.inputsChanged = false;
  });
  const minimal = r => [metadataFile(), {name: 'model.json', data: JSON.stringify(r.config)}, {name: 'results.json', data: JSON.stringify(r)}];
  await check('Project saves keep controls locked, preserve their snapshots and report later edits accurately', async () => {
    for (const withResults of [false, true]) for (const fail of [false, true]) {
      const {app: a, context, el: e} = appContext({preset: 'layers', field: 'temperature', harmonic: '0', representation: 'amplitude',
        profileField: 'temperature', profileTime: '0', terminalTrace: 'voltage'});
      a.config = structuredClone(dc.config); a.result = withResults ? structuredClone(dc) : null;
      a.read = () => structuredClone(a.config);
      a.geometryInput = () => Object.fromEntries(['nx', 'ny', 'lx', 'ly', 'depth'].map(k => [k, a.config[k]]));
      let release, reject, files, zip, calls = 0;
      const zipFiles = context.TE.zipFiles;
      context.TE.zipFiles = entries => { files = entries; calls++; return new Promise((ok, bad) => {release = ok; reject = bad;}); };
      a.download = (name, blob) => {zip = blob;};
      a.notice('Project import failed: bad ZIP', true); await new Promise(resolve => queueMicrotask(resolve));
      const warnings = Number(e('logCount').textContent);
      const saving = a.saveProject();
      for (let i = 0; i < 10 && !release; i++) await new Promise(resolve => setTimeout(resolve, 0));
      assert(release, e('status').textContent);
      assert(a.exporting && e('save').disabled && e('preset').disabled && e('exportZip').disabled && e('run').disabled);
      assert(e('status').textContent.startsWith('Preparing '));
      a.validateUI(); assert(e('save').disabled, 'Validation must not unlock a pending save');
      a.setExports(true); assert(e('exportZip').disabled, 'Browsing a result must not unlock ZIP export');
      await a.saveProject(); assert.equal(calls, 1, 'A second click cannot start another save');
      const preset = a.presetShown; e('preset').value = 'joule'; await a.loadPreset(); assert.equal(e('preset').value, preset);
      const sigma = a.config.materials[0].sigma;
      a.config.materials[0].sigma *= 2; a.dirty(); a.validateUI();
      if (fail) reject(new Error('Test ZIP failure'));
      else release(await zipFiles(files));
      await saving; await new Promise(resolve => queueMicrotask(resolve));
      assert(!a.exporting && !e('save').disabled && !e('preset').disabled && !e('run').disabled);
      if (fail) {
        assert.equal(zip, undefined); assert(e('status').textContent.includes('failed: Test ZIP failure'));
        assert.equal(e('badge').className, 'error');
      } else {
        const saved = await context.TE.readProjectZip(zip);
        assert.equal(saved.config.materials[0].sigma, sigma);
        assert.equal(Boolean(saved.result), withResults);
        assert(e('status').textContent.includes('not included'), e('status').textContent);
        assert(!e('badge').classList.contains('error'));
        assert.equal(e('badge').textContent, withResults ? 'INPUTS CHANGED' : 'READY');
        assert.equal(Number(e('logCount').textContent), warnings, 'Preparation and a successful save must not add errors');
      }
    }
    const {app: a, context} = appContext(); a.result = dc; a.worker = {};
    context.TE.completeResultsFiles = () => {throw new Error('Must not export during a run');};
    await a.exportZip(); assert(!a.exporting);
  });
  await check('Only the current model and project versions are accepted', async () => {
    assert.equal(TE.defaultModel().version, TE.modelVersion);
    for (const bad of [{...model(), version: 1}, (({version, ...rest}) => rest)(model())]) assert.throws(() => TE.checkEditorModel(bad), /Unsupported model version/);
    const oldMetadata = {name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: 1, kind: 'single', selectedIndex: 0, view: savedView(), bodeOptions: null})};
    await assert.rejects(() => TE.zipFiles([oldMetadata, ...minimal(dc).slice(1)]).then(TE.readProjectZip), /Unsupported project/);
    const oldModel = structuredClone(dc); oldModel.config.version = 1;
    await assert.rejects(() => TE.zipFiles(minimal(oldModel)).then(TE.readProjectZip), /Unsupported model version/);
    const oldModelProject = [{name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: TE.projectVersion, kind: 'model'})},
      {name: 'model.json', data: JSON.stringify({...model(), version: 1})}];
    el('projectFile').files = [await TE.zipFiles(oldModelProject)]; await app.importProject();
    assert(el('status').textContent.startsWith('Project import failed: Unsupported model version'));
    // Projects of TE_3D are another format.
    await assert.rejects(() => TE.zipFiles([{name: 'project.json', data: JSON.stringify({format: 'thermoelectric-lab-project', version: 3, kind: 'model'})}, {name: 'model.json', data: JSON.stringify({...model(), version: 3})}]).then(TE.readProjectZip), /Unsupported project: only TE_Lab_project files of version 4/);
  });
  await check('Project files must be complete: every missing or null entry is named, none is filled in', async () => {
    const paths = (o, at = []) => Object.entries(o).flatMap(([k, v]) => [[...at, k], ...(v && typeof v === 'object' && k !== 'materialMap' && !k.includes('Range') ? paths(v, [...at, k]) : [])]);
    const changed = (o, path, change) => { const copy = structuredClone(o); let at = copy; for (const k of path.slice(0, -1)) at = at[k]; change(at, path.at(-1)); return copy; },
      without = (o, path) => changed(o, path, (at, k) => delete at[k]), withNull = (o, path) => changed(o, path, (at, k) => at[k] = null);
    for (const c of [model(), config]) {
      assert.deepEqual(TE.checkEditorModel(structuredClone(c)), c); // a complete model is accepted unchanged
      const tried = paths(c).filter(p => p[0] !== 'version' && !(p[0] === 'materials' && p.length === 2)); assert(tried.length > 70 && tried.some(p => p[0] === 'description'));
      for (const p of tried) for (const bad of [without(c, p), withNull(c, p)]) assert.throws(() => TE.checkEditorModel(bad), e => e.message.startsWith('Incomplete model: ') && e.message.includes(p.at(-1)), p.join('.'));
    }
    const dcMode = model(); dcMode.frequency = 0; assert.throws(() => TE.checkEditorModel(dcMode), /frequency must be positive/);
    TE.validateProjectView(savedView(), dc); TE.validateProjectBode(bode);
    for (const k of Object.keys(savedView())) assert.throws(() => TE.validateProjectView(without(savedView(), [k]), dc), /Incomplete saved view/, k);
    for (const k of Object.keys(bode)) assert.throws(() => TE.validateProjectBode(without(bode, [k])), /Incomplete Bode options/, k);
    // Every entry of a result. Only the errors that are not known after one cycle may be null.
    const volume = TE.runModel({...model(), nz: 2, materialMap: Array(8).fill(0)});
    for (const r of [dc, ac, volume]) {
      TE.checkProjectResult(r);
      const tried = Object.keys(r).filter(k => k !== 'config').flatMap(k => [[k], ...(['mesh', 'harmonics', 'faceHeat', 'diagnostics'].includes(k) ? Object.keys(r[k]).map(j => [k, j]) : [])]); assert(tried.length > 30);
      for (const p of tried) for (const bad of [without(r, p), ...(['periodicError', 'temperatureCycleError', 'terminalHarmonicError'].includes(p.at(-1)) ? [] : [withNull(r, p)])])
        assert.throws(() => TE.checkProjectResult(bad), {message: `Incomplete result: ${p.join('.')} is missing.`}, p.join('.'));
    }
    for (const [r, method] of [[dc, ac.method], [ac, 'steady'], [ac, 'implicit Euler'], [ac, null]]) assert.throws(() => TE.checkProjectResult({...r, method}), /method/);
    // A project is refused before anything is replaced, also for an entry of the archive's other files.
    const before = [app.config, app.result], entries = files => files.map(f => ({...f})), refused = async (files, name, path, message, whenNull = message) => {
      const file = files.find(f => f.name === name), data = JSON.parse(file.data);
      for (const [bad, reason] of [[without(data, path), message], [withNull(data, path), whenNull]]) {
        file.data = JSON.stringify(bad); el('projectFile').files = [await TE.zipFiles(files)]; await app.importProject();
        assert.equal(el('status').textContent, 'Project import failed: ' + reason); assert(app.config === before[0] && app.result === before[1] && !app.importingProject);
      }
    };
    await refused(entries(minimal(volume)), 'results.json', ['config', 'electrical', 'sourceRange2'], 'Incomplete model: electrical.sourceRange2 is missing.');
    await refused(entries(minimal(volume)), 'model.json', ['electrical', 'sinkRange2'], 'Incomplete model: electrical.sinkRange2 is missing.');
    for (const k of ['selectedIndex', 'view']) await refused(entries(minimal(dc)), 'project.json', [k], `Incomplete project: ${k} is missing.`);
    for (const k of ['status', 'message', 'requestedFrequencies', 'retainedFrequencies']) await refused(entries([...sweepFiles, metadataFile('sweep', 1, 7)]), 'sweep-status.json', [k], `Incomplete sweep status: ${k} is missing.`);
    for (const [name, label, whenNull] of [['project.json', 'project', 'Incomplete Bode options: the object is missing.'], ['sweep-status.json', 'sweep status', 'The Bode settings of project.json and sweep-status.json differ.']])
      await refused(entries([...sweepFiles, metadataFile('sweep', 1, 7)]), name, ['bodeOptions'], `Incomplete ${label}: bodeOptions is missing.`, whenNull);
  });
  await check('Malformed arrays, metadata, JSON properties and unknown boundary rejected', async () => {
    const bad = structuredClone(ac); bad.temperature[0].pop();
    await assert.rejects(() => TE.zipFiles(minimal(bad)).then(TE.readProjectZip), /dimensions/);
    const badC = structuredClone(dc); badC.config.thermal.evil = {kind: 'flux', value: 0};
    await assert.rejects(() => TE.zipFiles(minimal(badC)).then(TE.readProjectZip), /Unknown thermal/);
    await assert.rejects(() => TE.zipFiles([...minimal(dc).filter(f => f.name !== 'project.json'), {name: 'project.json', data: '{"format":"TE_Lab_project","version":99,"kind":"single"}'}]).then(TE.readProjectZip), /Unsupported project/);
    await assert.rejects(() => TE.zipFiles([metadataFile(), {name: 'model.json', data: '{"__proto__":{}}'}, {name: 'results.json', data: '{}'}]).then(TE.readProjectZip), /Unsafe JSON/);
  });
  await check('Deflate-compressed projects import with bounded decompression', async () => {
    const source = new Uint8Array(await (await TE.zipFiles(minimal(dc), {compress: false})).arrayBuffer());
    const sv = new DataView(source.buffer), end = source.length - 22;
    let at = sv.getUint32(end + 16, true), offset = 0;
    const body = [], directory = [];
    for (let i = 0; i < sv.getUint16(end + 10, true); i++) {
      const nl = sv.getUint16(at + 28, true), local = sv.getUint32(at + 42, true), len = sv.getUint32(at + 24, true);
      const data = source.subarray(local + 30 + nl, local + 30 + nl + len);
      const compressed = require('node:zlib').deflateRawSync(data);
      const header = source.slice(local, local + 30 + nl), hv = new DataView(header.buffer);
      hv.setUint16(8, 8, true); hv.setUint32(18, compressed.length, true);
      const cd = source.slice(at, at + 46 + nl), cv = new DataView(cd.buffer);
      cv.setUint16(10, 8, true); cv.setUint32(20, compressed.length, true); cv.setUint32(42, offset, true);
      body.push(header, compressed); directory.push(cd); offset += header.length + compressed.length; at += cd.length;
    }
    const footer = source.slice(end), fv = new DataView(footer.buffer);
    fv.setUint32(12, directory.reduce((n, a) => n + a.length, 0), true); fv.setUint32(16, offset, true);
    const loaded = await TE.readProjectZip(new Blob([...body, ...directory, footer]));
    assert.deepEqual(loaded.result, dc);
  });
  await check('Traversal, duplicate paths, truncated archives and CRC damage rejected', async () => {
    await assert.rejects(() => TE.zipFiles([{name: '../model.json', data: '{}'}]).then(TE.readProjectZip), /Unsafe archive/);
    await assert.rejects(() => TE.zipFiles([{name: 'model.json', data: '{}'}, {name: 'model.json', data: '{}'}]).then(TE.readProjectZip), /Duplicate/);
    await assert.rejects(() => TE.readProjectZip(newZip.slice(0, newZip.size - 5)), /truncated/);
    const good = await TE.zipFiles(minimal(dc), {compress: false}); const bytes = new Uint8Array(await good.arrayBuffer()); bytes[30 + 'project.json'.length] ^= 1;
    await assert.rejects(() => TE.readProjectZip(new Blob([bytes])), /Corrupt/);
    // The same damage in a Deflate entry: the stream fails or the size or checksum disagrees, never a raw TypeError.
    const packed = new Uint8Array(await (await TE.zipFiles(minimal(dc))).arrayBuffer()); packed[30 + 'project.json'.length + 3] ^= 0x55;
    await assert.rejects(() => TE.readProjectZip(new Blob([packed])), /Corrupt archive data|size mismatch|exceeds its declared size/);
  });
  await check('Saved projects are Deflate-compressed, round-trip exactly, and fall back to stored entries', async () => {
    const files = [...await TE.completeResultsFiles(ac, {probe: 2}), metadataFile('single', 0, 2)],
      raw = files.reduce((n, f) => n + new Blob([f.data]).size, 0),
      zip = await TE.zipFiles(files), stored = await TE.zipFiles(files, {compress: false});
    assert(stored.size > raw && zip.size < raw / 2, `compressed ${zip.size} of ${raw} bytes`);
    assert.deepEqual((await TE.readProjectZip(zip)).result, (await TE.readProjectZip(stored)).result);
    assert.deepEqual((await TE.readProjectZip(zip)).result, JSON.parse(JSON.stringify(ac)));
    // Central directory: method 8 for entries that shrink, 0 for those that do not (an empty-ish or random one).
    const methods = async blob => {
      const b = new Uint8Array(await blob.arrayBuffer()), v = new DataView(b.buffer), out = {};
      for (let i = 0; i + 46 <= b.length; i++) if (v.getUint32(i, true) === 0x02014b50) out[new TextDecoder().decode(b.subarray(i + 46, i + 46 + v.getUint16(i + 28, true)))] = v.getUint16(i + 10, true);
      return out;
    };
    const noise = require('node:crypto').randomFillSync(new Uint8Array(4096));
    const mixed = await methods(await TE.zipFiles([{name: 'text.csv', data: '0.5,0.5,0.5\r\n'.repeat(500)}, {name: 'noise.bin', data: new Blob([noise])}, {name: 'tiny.txt', data: 'x'}]));
    assert.deepEqual(mixed, {'text.csv': 8, 'noise.bin': 0, 'tiny.txt': 0});
    assert(Object.values(await methods(stored)).every(m => m === 0));
    // Without CompressionStream the archive is stored and still imports.
    const native = globalThis.CompressionStream;
    try {
      globalThis.CompressionStream = undefined;
      const fallback = await TE.zipFiles(files);
      assert.equal(fallback.size, stored.size);
      assert.deepEqual((await TE.readProjectZip(fallback)).result, JSON.parse(JSON.stringify(ac)));
    } finally { globalThis.CompressionStream = native; }
  });
  // ---- Magnetic field Bz across one layer ----
  const hallBar = ({B = 1, mat = {}, nx = 60, ny = 12, L = 10e-3, W = 1e-3, t = .5e-3, thermal, electrical} = {}) => {
    const c = model(); const flux = () => ({kind: 'flux', value: 0});
    Object.assign(c, {nx, ny, lx: L, ly: W, depth: t, materialMap: Array(nx * ny).fill(0), magneticField: B,
      materials: [{name: 'm', color: '#73d8d0', rho: 5000, Cp: 300, k: 1.5, sigma: 160, beta: 0, alpha: 0, alphaSlope: 0, ...mat}],
      thermal: thermal ?? {left: {kind: 'temperature', value: 300}, right: {kind: 'temperature', value: 300}, top: flux(), bottom: flux()},
      electrical: electrical ?? {kind: 'current', value: {bias: 1e-3, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]}});
    return c;
  };
  const at = (c, x, y) => Math.round(y * c.ny) * (c.nx + 1) + Math.round(x * c.nx);
  const oddInB = (make, f) => (f(TE.runModel(make(1))) - f(TE.runModel(make(-1)))) / 2;
  const close = (a, b, rel, label) => assert(Math.abs(a - b) <= rel * Math.abs(b), `${label}: ${a} vs ${b}`);
  await check('Magnetic field: banded direct solver matches dense elimination on non-symmetric systems', () => {
    let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (const [nx, ny] of [[7, 3], [3, 6]]) {
      const mesh = new TE.VolumeMesh({nx, ny, lx: 1, ly: 1}), K = new Float64Array(16 * mesh.cells.length);
      mesh.cells.forEach((cell, c) => { for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) K[16 * c + 4 * p + q] = (p === q ? 3 : -1) + (p !== q ? 2 * (rnd() - .5) : 0); });
      const fixed = new Map([[0, 1], [mesh.n - 1, -1]]), rhs = Array.from({length: mesh.n}, () => rnd() - .5), x = TE.cellSystem(mesh, K, Array(mesh.n).fill(0), fixed)(rhs, fixed);
      const out = Array(mesh.n).fill(0); // residual K·x − rhs at the free nodes
      mesh.cells.forEach((cell, c) => { for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) out[cell.nodes[p]] += K[16 * c + 4 * p + q] * x[cell.nodes[q]]; });
      for (let i = 0; i < mesh.n; i++) if (!fixed.has(i)) assert(Math.abs(out[i] - rhs[i]) < 1e-12);
    }
  });
  await check('Magnetic field: with Bz = 0 the magnetic code paths stay off and results are unchanged', () => {
    const plain = TE.runModel(hallBar({B: 0, mat: {}})), withCoefficients = TE.runModel(hallBar({B: 0, mat: {hall: -6e-4, nernst: 1e-4, righiLeduc: .01, magnetoresistance: .1}}));
    assert.deepEqual({...withCoefficients, config: null}, {...plain, config: null});
    const s = TE.solverFromConfig(hallBar({B: 0, mat: {hall: -6e-4, nernst: 1e-4, righiLeduc: .01}}));
    assert(!s.hallActive && !s.nernstActive && !s.righiLeducActive);
    assert.deepEqual({...TE.runModel(hallBar({B: 1, mat: {}})), config: null}, {...plain, config: null}); // field without coefficients
  });
  await check('Magnetic field: Hall bar and van der Pauw give R_H·I·B/t', () => {
    const RH = -6.24e-4, bar = TE.runModel(hallBar({mat: {hall: RH}}));
    close(TE.hallVoltage(bar).value, RH * 1e-3 * 1 / .5e-3, 1e-6, 'Hall bar');
    const vdp = B => hallBar({B, nx: 39, ny: 39, L: 5e-3, W: 5e-3, mat: {hall: 3e-4},
      electrical: {kind: 'current', value: {bias: 1e-3, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, .06], sinkRange: [.94, 1]}});
    const c = vdp(1), dV = oddInB(vdp, r => r.voltage[at(c, 1, 0)] - r.voltage[at(c, 0, 1)]);
    close(dV, 3e-4 * 1e-3 * 1 / .5e-3, .01, 'van der Pauw');
  });
  await check('Magnetic field: Nernst, Ettingshausen and Righi–Leduc match their analytic transverse responses', () => {
    const gradient = {left: {kind: 'temperature', value: 310}, right: {kind: 'temperature', value: 290}, top: {kind: 'flux', value: 0}, bottom: {kind: 'flux', value: 0}},
      open = {kind: 'open_circuit', value: 0, sourceSide: 'bottom', sinkSide: 'bottom', sourceRange: [0, .03], sinkRange: [.97, 1]}, g = -20 / 10e-3;
    const nernst = B => hallBar({B, mat: {nernst: 1e-4}, thermal: gradient, electrical: open}), cn = nernst(1);
    close(oddInB(nernst, r => r.voltage[at(cn, .5, 0)] - r.voltage[at(cn, .5, 1)]), 1e-4 * g * 1e-3, 1e-4, 'Nernst');
    const rl = B => hallBar({B, mat: {righiLeduc: .01}, thermal: gradient, electrical: open});
    close(oddInB(rl, r => r.temperature[at(cn, .5, 1)] - r.temperature[at(cn, .5, 0)]), .01 * g * 1e-3, 1e-4, 'Righi–Leduc');
    const ett = B => hallBar({B, mat: {nernst: 1e-4, sigma: 1e5}, electrical: {kind: 'current', value: {bias: .01, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]}});
    let Tm; const dT = oddInB(ett, r => { Tm = (r.temperature[at(cn, .5, 1)] + r.temperature[at(cn, .5, 0)]) / 2; return r.temperature[at(cn, .5, 1)] - r.temperature[at(cn, .5, 0)]; });
    close(dT, Tm * 1e-4 * (.01 / (1e-3 * .5e-3)) * 1e-3 / 1.5, 1e-4, 'Ettingshausen (Bridgman P = TN/κ)');
    // Rotated: vertical bar with the gradient or current along y exercises the x-link transverse terms.
    const vertical = (B, mat, thermal, electrical) => hallBar({B, nx: 12, ny: 60, L: 1e-3, W: 10e-3, mat, thermal, electrical});
    const gy = {bottom: {kind: 'temperature', value: 310}, top: {kind: 'temperature', value: 290}, left: {kind: 'flux', value: 0}, right: {kind: 'flux', value: 0}},
      openY = {kind: 'open_circuit', value: 0, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, .03], sinkRange: [0, .03]}, cv = vertical(1, {}, gy, openY);
    close(oddInB(B => vertical(B, {nernst: 1e-4}, gy, openY), r => r.voltage[at(cv, 0, .5)] - r.voltage[at(cv, 1, .5)]), -1e-4 * g * 1e-3, 1e-4, 'Nernst, gradient along y');
    close(oddInB(B => vertical(B, {righiLeduc: .01}, gy, openY), r => r.temperature[at(cv, 1, .5)] - r.temperature[at(cv, 0, .5)]), -.01 * g * 1e-3, 1e-4, 'Righi–Leduc, gradient along y');
    const upward = {kind: 'current', value: {bias: .01, amplitude: 0, phase: 0}, sourceSide: 'bottom', sinkSide: 'top', sourceRange: [0, 1], sinkRange: [0, 1]},
      ends = {bottom: {kind: 'temperature', value: 300}, top: {kind: 'temperature', value: 300}, left: {kind: 'flux', value: 0}, right: {kind: 'flux', value: 0}};
    const dTx = oddInB(B => vertical(B, {nernst: 1e-4, sigma: 1e5}, ends, upward), r => { Tm = (r.temperature[at(cv, 1, .5)] + r.temperature[at(cv, 0, .5)]) / 2; return r.temperature[at(cv, 1, .5)] - r.temperature[at(cv, 0, .5)]; });
    close(dTx, -Tm * 1e-4 * (.01 / (1e-3 * .5e-3)) * 1e-3 / 1.5, 1e-4, 'Ettingshausen, current along y');
  });
  await check('Magnetic field: Onsager symmetry, energy balance and strong Hall angles', () => {
    const narrow = B => hallBar({B, nx: 20, ny: 20, L: 2e-3, W: 2e-3, mat: {hall: -1e-4, sigma: 7e4},
      electrical: {kind: 'current', value: {bias: 1e-3, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [.2, .5], sinkRange: [.3, .9]}});
    close(TE.runModel(narrow(.5)).terminalVoltage, TE.runModel(narrow(-.5)).terminalVoltage, 1e-12, 'two-terminal R(B) = R(−B)');
    const all = TE.runModel(hallBar({B: 2, nx: 40, ny: 8, L: 5e-3, mat: {sigma: 1e5, beta: .002, alpha: 2e-4, alphaSlope: 2e-7, hall: 5e-5, nernst: 5e-5, righiLeduc: .02, magnetoresistance: .05},
      electrical: {kind: 'current', value: {bias: .02, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]}}));
    assert(Math.abs(all.energyResidual) < 1e-9 * Math.max(1, all.electricalPower * 1e6), 'energy residual ' + all.energyResidual);
    const mr = B => TE.runModel(hallBar({B, mat: {magnetoresistance: .1}})).terminalVoltage; // no Hall: ρ·(1 + m·B²) exactly
    close(mr(2), 1.4 * mr(0), 1e-9, 'magnetoresistance');
    const strong = TE.runModel(hallBar({B: 1, nx: 60, ny: 6, mat: {hall: -1e-4, sigma: 7e4}})); // μB = 7
    close(TE.hallVoltage(strong).value, -1e-4 * 1e-3 / .5e-3, 1e-4, 'Hall voltage at μB = 7');
  });
  await check('Magnetic field: magnetic inputs are validated', () => {
    const issues = c => TE.validateConfig(c).map(i => i.path);
    assert(issues(hallBar({B: 150})).includes('magneticField'));
    assert(issues(hallBar({mat: {hall: NaN}})).includes('materials.0.hall'));
    assert(issues(hallBar({B: 2, mat: {magnetoresistance: -.5}})).includes('materials.0.magnetoresistance')); // 1 + m·B² ≤ 0
    assert(issues({...hallBar(), hallProbes: {plus: {x: 1.2, y: 0}, minus: {x: .5, y: 1}}}).includes('hallProbes.plus'));
    assert(issues({...hallBar(), hallProbes: {plus: {x: .5, y: .5}, minus: {x: .501, y: .5}}}).includes('hallProbes.minus')); // same node
    assert.equal(issues(hallBar()).length, 0);
  });
  await check('Magnetic field: Hall voltage reaches results, Bode rows, reports and CSV', async () => {
    const cfg = {...hallBar({nx: 24, ny: 4, mat: {hall: -6.24e-4}}), mode: 'periodic', frequency: 2, samples: 64,
      electrical: {kind: 'current', value: {bias: 0, amplitude: 1e-3, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]}};
    const r = TE.runModel(cfg), h1 = TE.hallVoltage(r).harmonics[1];
    close(Math.hypot(h1.re, h1.im), 6.24e-4 * 1e-3 / .5e-3, 1e-3, 'AC Hall amplitude');
    const row = TE.bodeRows([r], {quantity: 'hallVoltage', reference: 'drive'})[0];
    close(row.magnitude, 6.24e-4 * 1e-3 / .5e-3, 1e-3, 'Bode Hall magnitude'); assert(Math.abs(Math.abs(row.phase) - 180) < .01 && row.unit === 'V');
    const files = await TE.completeResultsFiles(r, {probe: 0}), report = files.find(f => f.name === 'report.html').data;
    assert(report.includes('Hall voltage V(P+) − V(P−)') && report.includes('Magnetic field Bz (T)') && report.includes('Hall R_H m³/C'));
    assert((await files.find(f => f.name === 'terminal.csv').data.text()).startsWith('sample,time_in_cycle_s,absolute_time_s,voltage_V,current_A,hall_voltage_V'));
    TE.validateProjectBode({...bode, quantity: 'hallVoltage'});
  });
  await check('Cu / BiTe / Cu leg (startup example): cold junction matches the cooler balance; the other examples keep their setups', async () => {
    // Constant properties: α·Tc·I = I²R/2 + I²R_Cu + K(Th − Tc), with the Joule heat of the insulated copper contact
    // and Th the computed hot-junction temperature (the right contact conducts the heat to 300 K).
    const c = TE.defaultModel(); for (const m of c.materials) Object.assign(m, {beta: 0, alphaSlope: 0});
    const r = TE.runModel(c), row = 4 * (c.nx + 1), Tc = r.temperature[row + 4], Th = r.temperature[row + 20];
    const I = 2, a = 2e-4, R = 2e-3 / (1e5 * 1e-6), Rcu = 5e-4 / (TE.libraryCopper.sigma * 1e-6), K = 1.5e-6 / 2e-3;
    close(Tc, (K * Th + I * I * (R / 2 + Rcu)) / (K + a * I), 2e-5, 'cold junction');
    assert(Math.abs(r.temperature[row] - Tc) < .01 && Th > 300 && Th < 300.2 && Math.abs(r.energyResidual) < 1e-8);
    const full = TE.runModel(TE.defaultModel()); // with β and α′: the example as shipped
    assert(Math.min(...full.temperature) > 225 && Math.min(...full.temperature) < 235 && full.terminalVoltage > 0);
    const {app: a2, el: e} = appContext({preset: 'layers'});
    assert.equal(a2.config.description, TE.defaultModel().description);
    for (const p of ['spreading', 'joule', 'nonlinear', 'seebeck']) {
      e('preset').value = p; await a2.loadPreset();
      const m = a2.config;
      assert(m.description?.length > 0, p); assert.equal(m.thermal.left.kind, 'temperature', p); assert.equal(TE.validateConfig(m).length, 0, p);
      assert.equal(m.mode, ['joule', 'nonlinear'].includes(p) ? 'periodic' : 'steady', p);
    }
  });
  await check('Every example displays its own description in the help tooltip', async () => {
    const {app: a, el: e} = appContext({preset: 'layers'}), descriptions = new Set();
    for (const p of ['dc', 'layers', 'spreading', 'joule', 'nonlinear', 'seebeck', 'module', 'rc', 'hall', 'hall-pge', 'film', 'couple', 'pad', 'peltier-leg', 'constriction', 'cube', 'planar-hall']) {
      e('preset').value = p; await a.loadPreset();
      assert.equal(e('preset').value, p, p);
      assert(a.config.description?.length > 0, p);
      assert.equal(e('modelNote').textContent, a.config.description, p);
      assert.equal(e('modelNote').hidden, false, p);
      assert.equal(e('presetHelp').hidden, false, p);
      assert(!descriptions.has(a.config.description), p);
      descriptions.add(a.config.description);
    }
  });
  await check('Ge thin film: corner measurement recovers library resistivity, current reversal and thickness scaling', async () => {
    const {app: a, el: e} = appContext({preset: 'layers'});
    e('preset').value = 'film'; await a.loadPreset();
    const c = a.config, record = JSON.parse(fs.readFileSync(path.join(root, 'lib', 'Ge_p_reference.json'), 'utf8'));
    assert.equal(e('preset').value, 'film');
    assert.deepEqual(JSON.parse(JSON.stringify(c.materials[0])), record.material);
    assert.equal(TE.validateConfig(c).length, 0);
    const r = TE.runModel(c), dv = TE.hallVoltage(r).value,
      inferred = Math.PI / Math.log(2) * dv / r.current * c.depth;
    assert(r.converged && dv > 0);
    close(inferred, 1 / c.materials[0].sigma, .01, 'van der Pauw resistivity');
    a.accept(r);
    assert.equal(e('fourTerminalReadout').hidden, false);
    assert(e('fourTerminalReadout').textContent.includes(a.si(dv, 'V')));
    assert(e('fourTerminalReadout').textContent.includes(a.si(dv / r.current, 'Ω')));
    assert.equal(e('hMetric').textContent, '—'); // zero-field voltage is not labelled Hall
    const report = TE.resultReport(r).html, shown = value => String(Number(value.toPrecision(6)));
    assert(report.includes('<td>Voltage probes ΔV = V(P+) − V(P−) (V)</td><td>' + shown(dv) + '</td>'));
    assert(report.includes('<td>Four-terminal resistance R₄ = ΔV/I (Ω)</td><td>' + shown(dv / r.current) + '</td>'));
    const reversed = structuredClone(c); reversed.electrical.value.bias *= -1;
    close(TE.hallVoltage(TE.runModel(reversed)).value, -dv, 1e-5, 'current reversal');
    const thicker = structuredClone(c); thicker.depth *= 2;
    close(TE.hallVoltage(TE.runModel(thicker)).value, dv / 2, 1e-5, 'thickness scaling');
  });
  await check('Joule heating with contacts: parabola without substrate, cosh fin profile with it', async () => {
    const {app: a2, el: e} = appContext({preset: 'layers'}); e('preset').value = 'dc'; await a2.loadPreset();
    const c = a2.config, q = (.4 / (c.ly * c.depth)) ** 2 / 1e5, L = 2e-3, k = 2, h = c.thermal.bottom.h;
    const mid = r => (r.temperature[c.nx / 2] + r.temperature[c.nx + 1 + c.nx / 2]) / 2 - 300; // mean over the thickness
    const noSubstrate = structuredClone(c); noSubstrate.thermal.bottom.h = 0;
    close(mid(TE.runModel(noSubstrate)), q * L * L / (8 * k), 5e-3, 'parabola');
    const r = TE.runModel(c), m = Math.sqrt(h / (k * c.ly));
    close(mid(r), q * c.ly / h * (1 - 1 / Math.cosh(m * L / 2)), 1.5e-2, 'fin');
    let substrate = 0; const dx = c.lx / c.nx;
    for (let i = 0; i <= c.nx; i++) substrate += h * (r.temperature[i] - 300) * (i === 0 || i === c.nx ? dx / 2 : dx) * c.depth;
    close(substrate / r.electricalPower, 1 - Math.tanh(m * L / 2) / (m * L / 2), 1e-2, 'share of the heat through the substrate');
  });
  await check('Magnetic field: a strong Ettingshausen cooler converges; the second-law limit σN²B²T/κ < 1 is enforced', () => {
    // Current along x in Bz = 1 T pumps heat across y; bottom at 300 K, top insulated. N·B = 200 µV/K with
    // σ = 1E5 S/m and κ = 1.5 W/(m K): figure of merit 0.8 at 300 K. Plain Picard contracts by only 0.8 per
    // iteration here and needs more than 100 of them from 0.5 A on; implicit Ettingshausen flows and mixing need far fewer.
    const flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
    const cooler = (I, B = 1) => ({...TE.defaultModel(), description: undefined, mode: 'steady', nx: 16, ny: 16, lx: 4e-3, ly: 1.6e-3, depth: 1e-3, magneticField: B,
      materials: [{name: 'E', color: '#73d8d0', rho: 7700, Cp: 150, k: 1.5, sigma: 1e5, alpha: 0, beta: 0, alphaSlope: 0, hall: 0, nernst: 2e-4, righiLeduc: 0, magnetoresistance: 0}],
      materialMap: Array(256).fill(0), thermal: {left: flux(), right: flux(), top: flux(), bottom: {kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}},
      electrical: {kind: 'current', value: {bias: I, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]}});
    assert.equal(TE.validateConfig(cooler(1)).length, 0);
    for (const [I, top] of [[-1, 263.33], [.5, 320.83], [1, 343.33], [1.5, 367.5]]) { // below the limit: Z_E·T = 0.8·T/300 K < 1
      const r = TE.runModel(cooler(I));
      close(r.temperature[16 * 17 + 8], top, 1e-4, `top at ${I} A`);
      assert(r.diagnostics.iterations < 80 && Math.abs(r.energyResidual) < 1e-9, `${I} A: ${r.diagnostics.iterations} iterations`);
    }
    // Above 1 the entropy production is no longer positive: rejected before the run, explained after.
    assert(TE.validateConfig(cooler(1, 1.3)).some(i => i.path === 'materials.0.nernst' && /figure of merit/.test(i.message)));
    assert.throws(() => TE.runModel(cooler(4)), /Ettingshausen figure of merit .* ≥ 1/); // no convergence
    assert.throws(() => TE.runModel(cooler(2)), /At 393\.3 K, E has an Ettingshausen figure of merit σN²B²T\/κ = 1\.05 ≥ 1/); // converged past the limit
    // The limit is N²B²T/(ρ′κ): Hall and Seebeck terms cancel, magnetoresistance enters ρ′; B = 0 or N = 0 gives no limit.
    close(TE.ettingshausenMerit(1e-5, 1.5, {nernst: 2e-4}, 300, 1), .8, 1e-12, 'σN²B²T/κ');
    assert.equal(TE.ettingshausenMerit(1e-5, 1.5, {nernst: 2e-4}, 300, 0), 0);
    assert.equal(TE.ettingshausenMerit(1e-5, 1.5, {hall: 1e-4}, 300, 1), 0);
    close(TE.ettingshausenMerit(1e-5, 1.5, {nernst: 2e-4, hall: 1e-4, magnetoresistance: 1}, 300, 1), .4, 1e-12, 'ρ′ = ρ(1 + mB²)');
  });
  await check('Electrical errors in a field, map check, electrode bars, closed report plots, one-point Bode, decades', async () => {
    // A failed banded solve in a field explains itself like the solve without field.
    const hall = {...model(), magneticField: 1}; hall.materials = [{...hall.materials[0], hall: 1e-4}];
    const solver = TE.solverFromConfig(hall), T = solver.initial(), cellSystem = TE.cellSystem;
    TE.cellSystem = () => { throw new Error('Singular linear system: check that the domain is anchored.'); };
    try { assert.throws(() => solver.electric(T, solver.properties(T).p, 0), /^Error: Electrical solve failed .*Move the electrode onto a conductor/); }
    finally { TE.cellSystem = cellSystem; }
    // An invalid Nx or Ny is reported once, without a second error about the material map.
    for (const [nx, ny] of [[1, 1], [2, 0], [200, 200]]) {
      const paths = TE.validateConfig({...model(), nx, ny}).map(i => i.path);
      assert(paths.some(p => p === 'nx' || p === 'ny') && !paths.includes('materialMap'), `${nx} × ${ny}: ${paths}`);
    }
    assert(TE.validateConfig({...model(), materialMap: [0, 0, 0]}).some(i => i.path === 'materialMap')); // a valid mesh still checks it
    // Drawn electrode bars cover exactly the solver's electrode nodes, also for ranges a hair off a node.
    for (const [count, range] of [[10, [.3 + 5e-12, 1]], [10, [.3 + 5e-13, .7 - 5e-13]], [7, [0, 1]], [64, [.45, .55]]]) {
      const c = {...model(), nx: count, ny: 2, materialMap: Array(2 * count).fill(0)}, mesh = TE.solverFromConfig({...c, electrical: {...c.electrical, sourceSide: 'bottom', sourceRange: range, sinkSide: 'top', sinkRange: [0, 1]}}).mesh;
      const nodes = mesh.electrode('bottom', range), [a, b] = TE.electrodeExtent(count, range);
      assert.deepEqual([a, b], [Math.min(...nodes) / count, Math.max(...nodes) / count], JSON.stringify(range));
    }
    assert.equal(TE.electrodeExtent(10, [.31, .39]), null);
    // Report plots of a converged cycle are closed at t = 1/f (0.5 s at 2 Hz), as on the page.
    const voltage = TE.resultReport(ac).figures.find(f => f.name === 'figures/terminal-voltage.svg').data;
    assert(voltage.includes('>0.5</text>') && !voltage.includes('0.492188'), 'closed cycle');
    // A Bode plot with one point shows one frequency tick, mid-axis.
    const one = app.bodeSvg([{frequency: 3, magnitude: 1, phase: 0, unit: 'V'}], 'magnitude', {colors: {text: '#000', grid: '#ccc', line: '#00f', point: '#00f', background: '#fff'}});
    assert.equal((one.match(/>3<\/text>/g) || []).length, 1);
    // Rounding to a power of ten keeps its decade.
    assert.deepEqual([app.fixed(9.99999e-6, 1e-10), app.fixed(-9.9999996e-4, 1e-10), app.fixed(99999.6, 1)], ['1.00000E-5', '-0.0010000000', '1.00000E5']);
  });
  await check('Magnetic field: the Hall bar example loads, validates and shows R_H·I·B/t', async () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'});
    e('preset').value = 'hall'; await a.loadPreset();
    assert.equal(e('preset').value, 'hall'); assert.equal(context.TE.validateConfig(a.config).length, 0);
    const r = context.TE.runModel(a.config);
    close(context.TE.hallVoltage(r).value, -6.24e-4 * 1e-3 * 1 / .0005, 1e-4, 'example Hall voltage');
    a.accept(r);
    assert.equal(e('hMetric').textContent, '-1.248 mV'); assert(e('hNote').textContent.includes('Bz = 1 T'));
  });
  await check('Material library: every lib/ file parses and validates; built-in copies equal their files', () => {
    const lib = path.join(root, 'lib'), files = JSON.parse(fs.readFileSync(path.join(lib, 'index.json'), 'utf8')).files;
    assert(files.length >= 42 && files.includes('Si_n_1e15.json') && files.includes('Ge_p_1e19.json'));
    for (const file of files) {
      const m = app.parseMaterialJson(fs.readFileSync(path.join(lib, file), 'utf8'));
      assert(['hall', 'nernst', 'righiLeduc', 'magnetoresistance'].every(k => Number.isFinite(m[k])), file + ': magnetic coefficients');
      const c = {...model(), magneticField: 1, materials: [m]};
      assert.equal(TE.validateConfig(c).filter(i => i.path.startsWith('materials')).length, 0, file);
    }
    for (const [file, [, copy]] of Object.entries(app.libraryCopies)) {
      const m = app.parseMaterialJson(fs.readFileSync(path.join(lib, file), 'utf8'));
      for (const key of ['name', 'rho', 'Cp', 'k', 'sigma', 'alpha', 'beta', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance', 'color']) assert.equal(copy[key], m[key], file + ' ' + key);
    }
  });
  await check('Magnetic field: coupled effects in a bismuth Hall bar add up as the equations state', () => {
    const bi = app.parseMaterialJson(fs.readFileSync(path.join(root, 'lib', 'Bismuth.json'), 'utf8'));
    const make = mat => hallBar({nx: 64, ny: 8, L: .008, W: .001, mat, B: 1}), c = make(bi), mid = (x, y) => Math.round(y * c.ny) * (c.nx + 1) + Math.round(x * c.nx);
    const fullBi = m => ({...make(m), materials: [m]}), r = TE.runModel(fullBi(bi)), VH = TE.hallVoltage(r).value;
    const dTy = r.temperature[mid(.5, 1)] - r.temperature[mid(.5, 0)], RHIBt = bi.hall * 1e-3 * 1 / .5e-3;
    close(VH, RHIBt + bi.alpha * dTy, 2e-3, 'V_H = R_H·I·B/t + α·ΔT (Ettingshausen error)');
    const dTx = (r.temperature[mid(.5 + 2 / 64, .5)] - r.temperature[mid(.5 - 2 / 64, .5)]) / (4 / 64 * .008), T = (r.temperature[mid(.5, 1)] + r.temperature[mid(.5, 0)]) / 2;
    close(dTy / .001, T * bi.nernst * 1 * 2000 / bi.k + bi.righiLeduc * 1 * dTx, 1e-3, '∂T/∂y = T·N·B·J/κ + S·B·∂T/∂x');
    close(TE.hallVoltage(TE.runModel(fullBi({...bi, nernst: 0}))).value, RHIBt, 1e-4, 'without Nernst, V_H = R_H·I·B/t');
    close(r.electricalPower, r.terminalVoltage * r.current, 1e-12, 'P = U·I'); assert(Math.abs(r.energyResidual) < 1e-12);
  });
  await check('Material library: common metals and alloys are categorized and physically consistent', () => {
    const lib = path.join(root, 'lib'), files = JSON.parse(fs.readFileSync(path.join(lib, 'index.json'), 'utf8')).files,
      groups = ['Metals', 'Alloys', 'Thermoelectrics and semimetals', 'Semiconductors', 'Insulators'], by = {};
    for (const file of files) {
      const r = JSON.parse(fs.readFileSync(path.join(lib, file), 'utf8')), m = r.material;
      assert(groups.includes(r.category), file + ': category'); assert(r.notes.length > 40 && r.sources.length > 0, file + ': notes and sources');
      assert.equal(by[m.name], undefined, 'duplicate name ' + m.name); by[m.name] = m;
      const lorenz = m.k / (m.sigma * 300);
      if (r.category === 'Metals') assert(lorenz > 2e-8 && lorenz < 3.5e-8, file + ': Wiedemann–Franz ratio ' + lorenz);
      if (r.category === 'Alloys') assert(lorenz > 2e-8 && lorenz < 6e-8, file + ': Wiedemann–Franz ratio ' + lorenz);
      if (r.category === 'Insulators') assert(m.sigma <= 1e-12 && m.alpha === 0, file);
      if (r.category === 'Metals') { close(m.righiLeduc, m.sigma * m.hall, 2e-2, file + ' S'); close(m.magnetoresistance, (m.sigma * m.hall) ** 2, 2e-2, file + ' m'); }
    }
    close(by['Chromel (90Ni-10Cr)'].alpha - by['Alumel (Ni95 Al-Mn-Si)'].alpha, 39.83e-6, 2e-3, 'type K at 280 K');
    close(by['Chromel (90Ni-10Cr)'].alpha - by['Constantan (CuNi44)'].alpha, 59.31e-6, 2e-3, 'type E at 280 K');
  });
  await check('Paint material: every library material can be chosen and joins the model on first use', async () => {
    const {context, app: a, el: e} = appContext(), files = JSON.parse(fs.readFileSync(path.join(root, 'lib', 'index.json'), 'utf8')).files;
    vm.runInContext(fs.readFileSync(path.join(root, 'lib', 'catalog.js'), 'utf8'), context);
    for (let i = 0; i < 5; i++) await Promise.resolve(); // the list of the page without lib/: the fallback names, one group
    assert.deepEqual([...a.library.map(m => m.file)], files);
    a.library = files.map(file => ({file, name: context.TE_MATERIAL_CATALOG[file].material.name, category: context.TE_MATERIAL_CATALOG[file].category, color: '#000000'}));
    a.read = () => structuredClone(a.config); // the test DOM has no material cards
    a.palette();
    const html = () => e('paintMaterial').innerHTML, groups = () => [...html().matchAll(/<optgroup label="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(groups(), ['In this model', 'Metals', 'Alloys', 'Thermoelectrics and semimetals', 'Semiconductors', 'Insulators']);
    for (const file of files) assert.equal(html().split(`<option value="${file}">`).length, 2, file);
    // Choosing leaves the model alone; painting adds the material once.
    const before = a.config.materials.length, untouched = JSON.stringify(a.config);
    await a.pickPaint('Silver.json');
    assert.equal(JSON.stringify(a.config), untouched); assert.equal(e('paintMaterial').value, 'Silver.json'); assert(e('paintNote').textContent.includes('when you paint'));
    a.paintCell(0); a.paintCell(1);
    assert.equal(a.config.materials.length, before + 1); assert.equal(a.config.materials[before].name, 'Silver');
    assert.deepEqual([a.config.materialMap[0], a.config.materialMap[1], a.selected, e('paintMaterial').value], [before, before, before, 'm:' + before]);
    // A material the model already has is reused; an edited one is not the library's any more.
    await a.pickPaint('m:0'); assert.equal(a.selected, 0);
    await a.pickPaint('Silver.json'); a.paintCell(2); assert.equal(a.config.materials.length, before + 1); assert.equal(a.selected, before);
    a.config.materials[before].k = 1; await a.pickPaint('Silver.json'); a.fillMaterial();
    assert.equal(a.config.materials.length, before + 2); assert(a.config.materialMap.every(m => m === before + 1));
    // The last of several quick choices counts, whatever finishes first.
    const record = a.libraryRecord, waiting = {};
    a.libraryRecord = file => new Promise(done => { waiting[file] = () => record(file).then(done); });
    const first = a.pickPaint('Iron.json'), second = a.pickPaint('Nickel.json');
    await waiting['Nickel.json'](); await second; await waiting['Iron.json'](); await first;
    assert.equal(a.brush.file, 'Nickel.json'); a.libraryRecord = record;
    // A missing file is reported and the previous choice stays.
    await a.pickPaint('Missing.json'); assert.equal(a.brush.file, 'Nickel.json'); assert(e('status').textContent.includes('Missing.json')); assert.equal(e('paintMaterial').value, 'Nickel.json');
    // At 12 materials the library groups are greyed out and a pending choice cannot be painted.
    while (a.config.materials.length < 12) a.config.materials.push({...a.config.materials[0], name: 'M' + a.config.materials.length});
    a.palette(); assert.equal(html().split(' disabled>').length - 1, 5); assert(!html().includes('"In this model" disabled'));
    const map = JSON.stringify(a.config.materialMap); a.paintCell(0);
    assert.equal(JSON.stringify(a.config.materialMap), map); assert.equal(a.config.materials.length, 12); assert(e('status').textContent.includes('Maximum 12'));
    // Loading another model drops the pending library choice.
    a.fill(); assert.equal(a.brush, null); assert.equal(e('paintMaterial').value, 'm:' + a.selected);
  });
  await check('Material buttons keep the 12-material limit after a run', () => {
    const saved = app.config;
    app.config = {...model(), materials: Array.from({length: 12}, (_, i) => ({...model().materials[0], name: 'M' + i}))};
    app.updateMaterialCap(); app.lock(true); app.lock(false);
    for (const id of ['addMaterial', 'materialFilesButton', 'presetMaterial']) assert.equal(el(id).disabled, true, id);
    app.config = saved; app.updateMaterialCap(); app.lock(true); // below the limit: locked only while running
    for (const id of ['addMaterial', 'materialFilesButton', 'presetMaterial']) assert.equal(el(id).disabled, true, id);
    app.lock(false);
    for (const id of ['addMaterial', 'materialFilesButton', 'presetMaterial']) assert.equal(el(id).disabled, false, id);
  });
  await check('app.js starts; the Example selector shows Custom once the model changes', async () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'});
    assert.equal(context.TE_APP_READY, true); assert.equal(a.presetShown, 'layers');
    // Every example is a complete model as it loads: the page fills nothing in.
    const names = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<select id="preset"[\s\S]*?<\/select>/)[0].matchAll(/value="([^"]+)"/g)].map(m => m[1]).filter(name => name !== 'custom');
    assert.equal(names.length, 17); for (const name of names) { e('preset').value = name; await a.loadPreset(); assert.equal(e('preset').value, name); context.TE.checkEditorModel(a.config);
      // No example is unusual, neither its inputs nor its result; a sweep is checked at its highest frequency.
      const {sweep} = a.config; assert.deepEqual(TE.modelWarnings(a.config), [], name); assert.deepEqual(TE.runModel(sweep.enabled ? {...a.config, frequency: sweep.max, sweep: {...sweep, enabled: false}} : a.config).warnings, [], name); }
    a.dirty(); assert.equal(e('preset').value, 'custom'); // any edit
    e('preset').value = 'rc'; await a.loadPreset(); // examples built from library materials (built-in copies here)
    assert.equal(e('preset').value, 'rc'); assert.equal(a.config.sweep.enabled, true); a.dirty();
    e('preset').value = 'dc'; await a.loadPreset(); // choosing an example loads it and names it
    assert.equal(e('preset').value, 'dc'); assert.equal(a.config.ny, 1);
    e('preset').value = 'module'; a.moduleConfig = () => Promise.reject(new Error('offline'));
    await a.loadPreset(); // a failed load leaves the selector as it was
    assert.equal(e('preset').value, 'dc'); assert(e('status').textContent.startsWith('Could not load the example'));
    const zip = await context.TE.zipFiles([{name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: context.TE.projectVersion, kind: 'model'})},
      {name: 'model.json', data: JSON.stringify(model())}]);
    e('projectFile').files = [zip]; await a.importProject(); // opening a project
    assert.equal(e('preset').value, 'custom'); assert(e('status').textContent.startsWith('Imported project without results'));
  });
  await check('HTML script paths, cache-busting version tags, static IDs and README examples table are consistent', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]); assert.equal(ids.length, new Set(ids).size);
    for (const m of html.matchAll(/<script src="([^"?]+)(?:\?v=[\w.]+)?"/g)) assert(fs.existsSync(path.join(root, m[1])), m[1]); // ?v= busts browser caches
    // Every stylesheet and script tag in index.html must carry the exact same ?v= version as .about and README.md.
    const assetTags = [...html.matchAll(/(?:<script[^>]+src|<link[^>]+href)="([^"]+)"/g)].map(m => m[1]);
    assert.equal(assetTags.length, 22);
    const versions = assetTags.map(u => u.match(/\?v=([\w.]+)$/)?.[1]);
    assert(versions.every(Boolean), 'Every asset URL in index.html must include ?v=');
    assert.equal(new Set(versions).size, 1, 'Mismatched ?v= tags in index.html: ' + versions.join(', '));
    const aboutVersion = html.match(/TE_Lab · v ([\w.]+)/)?.[1];
    assert.equal(aboutVersion, versions[0], '.about version differs from ?v=');
    assert(readme.includes(`assets/core.js?v=${versions[0]}`), 'README.md ?v= example out of sync with index.html');
    // The page title names the program. The header (written in two pieces), the texts, the file names and the stored keys use the same name.
    const program = html.match(/<title>(\w+)<\/title>/)[1], header = html.match(/<h1 class="brand">.*?<span>(.*?)<\/span>/s)[1].replace(/<\/?b>/g, '');
    assert.deepEqual([header, readme.match(/^# (\w+)/)[1]], [program, program]);
    for (const file of ['index.html', 'README.md', 'lib/README.md', 'kernel/kernel.rs', ...fs.readdirSync(path.join(root, 'assets')).map(x => 'assets/' + x)])
      for (const [word] of fs.readFileSync(path.join(root, file), 'utf8').matchAll(/\bTE_[A-Z][a-z]\w*/g)) assert(word === program || word.startsWith(program + '_'), `${file}: ${word} instead of ${program}`);
    // Every built-in example option in #preset (except status-only Custom) must appear in README.md's Examples table.
    const presetSection = html.match(/<select id="preset"[^>]*>(.*?)<\/select>/s)?.[1] ?? '';
    for (const [, val, rawLabel] of presetSection.matchAll(/<option value="([^"]+)"[^>]*>([^<]+)<\/option>/g)) {
      if (val === 'custom') continue;
      const label = rawLabel.replaceAll('&amp;', '&');
      assert(readme.includes(`| ${label} |`), `README.md Examples table missing "${label}"`);
    }
    for (const name of fs.readdirSync(path.join(root, 'assets'))) {
      const code = fs.readFileSync(path.join(root, 'assets', name), 'utf8');
      for (const m of code.matchAll(/app\.\$\('([^']+)'\)/g)) assert(ids.includes(m[1]), 'Missing HTML ID ' + m[1]);
    }
    assert(html.includes('>Save project</button>') && html.includes('>Import project</button>') && !/id="(import|file)"/.test(html)); // no model import/export
    for (const name of ['index.html', ...fs.readdirSync(path.join(root, 'assets')).filter(x => x.endsWith('.js')).map(x => 'assets/' + x)])
      assert(!/Export model|Import model/.test(fs.readFileSync(path.join(root, name), 'utf8')), 'Stale model import/export wording in ' + name);
  });
  await check('Solver-tab equations match the shared report guide', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    for (const section of TE.equationGuide) for (const [, p] of section.html.matchAll(/<p>(.*?)<\/p>/g)) assert(html.includes(p), 'index.html differs: ' + p.slice(0, 60));
  });
  // ---- Terminal current, Hall reporting, runs, library data and exports ----
  await check('Terminal current, power and impedance reach the results, report and CSVs', async () => {
    const t = TE.terminalQuantities(ac); // R = 0.01 Ω, 0.2 A peak: Z = 0.01 Ω, mean power ½·I²·R
    assert(Math.abs(t.impedance.re - .01) < 1e-12 && Math.abs(t.impedance.im) < 1e-12 && Math.abs(t.meanPower - 2e-4) < 1e-12);
    assert.equal(TE.terminalQuantities(dc).impedance, null); assert.equal(TE.terminalQuantities(dc).meanPower, dc.electricalPower);
    setView(); app.accept(ac);
    assert.equal(el('iMetric').textContent, '200 mA'); assert.equal(el('iNote').textContent, '0.00° · mean absorbed power 200 µW');
    assert(el('spectrum').innerHTML.includes('<td>Current I · A</td><td>1ω</td>') && el('spectrum').innerHTML.includes('<td>Impedance Z = U/I · Ω</td>'));
    const v = model(); v.electrical = {...v.electrical, kind: 'voltage', value: {bias: .002, amplitude: 0, phase: 0}};
    app.accept(TE.runModel(v)); // voltage control: the current is the response
    assert.equal(el('iMetric').textContent, '200 mA'); assert.equal(el('iNote').textContent, 'absorbed power U·I 400 µW');
    const o = model(); o.electrical = {...o.electrical, kind: 'open_circuit'}; app.accept(TE.runModel(o));
    assert.equal(el('iNote').textContent, 'Open circuit: no terminal current or power');
    const report = acFiles.find(f => f.name === 'report.html').data;
    assert(report.includes('Terminal current I, entering the source') && report.includes('Impedance Z = U₁/I₁ (Ω)') && report.includes('Mean absorbed power'));
    assert(acFiles.some(f => f.name === 'figures/terminal-current.svg'));
    assert((await acFiles.find(f => f.name === 'terminal_harmonics.csv').data.text()).startsWith('order,frequency_Hz,real_V,imag_V,peak_V,phase_deg,converged,real_A,imag_A,peak_A,current_phase_deg'));
    let csv; app.download = (name, data) => {csv = data;}; app.result = ac; app.exportSpectrum();
    assert(csv.startsWith('harmonic,frequency_Hz,peak_V,phase_deg,real_V,imag_V,converged,completed_cycles,peak_A,current_phase_deg,real_A,imag_A'));
  });
  await check('Hall voltage is reported only when the field acts transversely', async () => {
    const active = c => TE.hallStatus(c).active;
    assert(!active(model()) && TE.hallStatus(model()).reason === 'Bz = 0: no Hall voltage.');
    assert(!active(hallBar({mat: {}})) && !active(hallBar({mat: {magnetoresistance: .1}}))); // no transverse coefficient
    assert(active(hallBar({mat: {hall: -6e-4}})) && active(hallBar({mat: {nernst: 1e-4}})) && active(hallBar({mat: {righiLeduc: .01}})));
    const unpainted = hallBar({mat: {}}); unpainted.materials.push({...unpainted.materials[0], name: 'unused', hall: -6e-4}); assert(!active(unpainted));
    const r = TE.runModel(TE.completeModel(await app.moduleConfig())); app.accept(r); // Bz = 0, probes inside the floating alumina plates
    assert.equal(el('hMetric').textContent, '—'); assert.equal(el('hNote').textContent, 'Bz = 0: no Hall voltage.');
    const report = TE.resultReport(r).html;
    assert(report.includes('Not applicable: Bz = 0: no Hall voltage.') && report.includes('>P+</text>') && report.includes('>P−</text>'));
    const {context, app: a, el: e} = appContext({preset: 'layers'}); e('preset').value = 'hall'; await a.loadPreset();
    a.accept(context.TE.runModel(a.config)); assert(e('hNote').textContent.includes('R_xy = -1.248 Ω'));
  });
  await check('An exhausted cycle budget shows the last cycle as UNCONVERGED, not as an error', async () => {
    const c = model(true); c.maxPeriods = 3; for (const side of ['left', 'right', 'top', 'bottom']) c.thermal[side] = {kind: 'flux', value: 0}; // never periodic
    const messages = [], worker = {self: {postMessage: m => messages.push(structuredClone(m))}};
    vm.runInNewContext(TE.workerSource(), worker); worker.self.onmessage({data: c});
    assert.deepEqual([messages.at(-2).type, messages.at(-1).type, messages.at(-1).unconverged], ['checkpoint', 'error', true]);
    const applyGeometry = app.applyGeometry; app.applyGeometry = () => app.config; app.config = c; app.worker = null;
    globalThis.Worker = class extends EventTarget { postMessage() { setTimeout(() => messages.forEach(data => this.onmessage({data: structuredClone(data)}))); } terminate() {} };
    try {
      app.runSimulation(); await new Promise(resolve => setTimeout(resolve, 20)); // the page replays the worker's messages
      assert.equal(el('badge').textContent, 'UNCONVERGED'); assert.equal(el('badge').className, 'warning');
      assert(app.worker === null && app.result.periods === 3 && !app.result.converged);
      // All edges adiabatic: more cycles cannot help, so the advice names the missing thermal anchor (once).
      const status = el('status').textContent;
      assert(status.includes(TE.anchorHint) && !status.includes('Raise Maximum cycles') && status.indexOf(TE.anchorHint) === status.lastIndexOf(TE.anchorHint), status);
      assert(app.unconvergedAdvice(model(true)).includes('Raise Maximum cycles')); // anchored: more cycles may help
    } finally { app.applyGeometry = applyGeometry; delete globalThis.Worker; }
  });
  await check('Painting and Fill re-run the electrode checks', () => {
    const {app: a, el: e} = appContext({preset: 'layers'}); let validations = 0; a.validateUI = () => validations++;
    a.config = {...model(), materials: [model().materials[0], {...model().materials[0], name: 'Other'}]}; a.selected = 1; a.geomFrame = {left: 0, top: 0, w: 400, h: 100};
    e('geometryCanvas').setPointerCapture = noop; e('geometryCanvas').onpointerdown({pointerId: 1, clientX: 10, clientY: 50});
    assert.deepEqual([a.config.materialMap[0], validations], [1, 0]); // validated once per stroke, when it ends
    e('geometryCanvas').onpointerup(); assert.equal(validations, 1);
    e('geometryCanvas').onpointerup(); assert.equal(validations, 1); // a stroke that painted nothing
    a.selected = 0; a.fillMaterial(); assert.equal(validations, 2);
  });
  await check('Saved views keep only valid choices', () => {
    el('terminalTrace').value = ''; assert.equal(app.captureResultView().terminalTrace, 'voltage');
    el('terminalTrace').value = 'current'; assert.equal(app.captureResultView().terminalTrace, 'current');
    assert.throws(() => TE.validateProjectView(savedView({terminalTrace: 'power'}), dc), /Invalid saved terminalTrace/);
  });
  await check('Bode phase unwrapping continues across gaps; the Bode CSV gives real and imaginary parts', () => {
    const point = (frequency, deg, converged = true) => ({...structuredClone(results[0]), frequency, converged, harmonics: {...results[0].harmonics,
      terminalVoltage: [{re: 0, im: 0}, {re: Math.cos(deg * Math.PI / 180), im: Math.sin(deg * Math.PI / 180)}, {re: 0, im: 0}, {re: 0, im: 0}]}});
    const rows = TE.bodeRows([point(1, 150), point(2, 170), point(3, -170, false), point(4, -150)], {quantity: 'terminalVoltage', reference: 'time', unwrap: true});
    assert.deepEqual(rows.map(r => r.phase === null ? null : Math.round(r.phase)), [150, 170, null, 210]);
    const [head, row] = TE.bodeCsv(TE.bodeRows(results, {quantity: 'impedance'})).split('\n'), cells = row.split(',').map(v => Number(v.replace(/"/g, '')));
    assert(head.endsWith(',status,real_part,imag_part,z_m') && Math.abs(cells.at(-3) - .01) < 1e-12 && Math.abs(cells.at(-2)) < 1e-12);
  });
  await check('Bode Cartesian plots and CSV retain tiny/zero outputs, but exclude invalid references', () => {
    const r = structuredClone(ac); r.harmonics.terminalVoltage[1] = {re: 3e-14, im: -4e-14};
    const options = {reference: 'time', phaseFloor: 1e-12};
    const row = TE.bodeRows([r], options)[0];
    assert.equal(row.phase, null); assert.equal(row.real, 3e-14); assert.equal(row.imag, -4e-14);
    const cells = TE.bodeCsv([row]).split('\n')[1].split(',').map(v => v.replace(/"/g, ''));
    assert.equal(cells[4], ''); assert.equal(Number(cells.at(-3)), 3e-14); assert.equal(Number(cells.at(-2)), -4e-14);
    assert(app.bodeCharts([row], {representation: 'complex'}).every(svg => svg.includes('data-bode-point="0"')));
    r.harmonics.terminalVoltage[1] = {re: 0, im: 0};
    const zero = TE.bodeRows([r], options)[0]; assert.equal(zero.real, 0); assert.equal(zero.imag, 0); assert.equal(zero.phase, null);
    r.harmonics.terminalVoltage[2] = {re: 3, im: 4}; r.config.electrical.value = {bias: 0, amplitude: 2, phase: 90};
    for (const unwrap of [false, true]) {
      const rotated = TE.bodeRows([r], {harmonic: 2, reference: 'drive', normalization: 'power', phaseFloor: 10, unwrap})[0];
      assert.equal(rotated.phase, null); assert(Math.abs(rotated.real + .75) < 1e-15 && Math.abs(rotated.imag + 1) < 1e-15);
    }
    r.config.electrical.value.amplitude = 0;
    const noRef = TE.bodeRows([r], {harmonic: 2, reference: 'drive'})[0];
    assert.equal(noRef.magnitude, 5); assert.equal(noRef.real, null); assert.equal(noRef.imag, null);
    r.converged = false;
    assert.equal(TE.bodeRows([r], {reference: 'time'})[0].real, null);
    const {app: a, el: e} = appContext({bodeQuantity: 'terminalVoltage', bodeHarmonic: '1', bodeRepresentation: 'complex',
      bodeReference: 'time', bodeNormalization: 'raw', bodeScale: 'physical', bodeFloor: '', bodeUnwrap: 'unwrapped'});
    a.sweepResult = structuredClone(sweep); e('bodeQuantity').querySelector = () => ({}); a.drawBode();
    assert(e('bodeFloor').disabled && e('bodeUnwrap').disabled && !e('bodeCsv').disabled);
    assert(e('bodeMagnitude').innerHTML.includes('<svg'), e('bodeNote').textContent);
    e('bodeRepresentation').value = 'polar'; a.drawBode();
    assert(!e('bodeFloor').disabled && !e('bodeUnwrap').disabled && e('bodeCsv').disabled);
  });
  await check('Current arrows follow the phase of the terminal current', () => {
    const c = model(true); c.electrical.value.phase = 90; const r = TE.runModel(c), {theta, basis} = TE.arrowPhase(r, 1);
    assert(basis === 'terminal' && Math.abs(theta + Math.PI / 2) < 1e-9);
    const z = r.harmonics.Jx[1][0], size = Math.hypot(z.re, z.im), shown = z.re * Math.cos(theta) - z.im * Math.sin(theta);
    assert(Math.abs(z.re) < 1e-6 * size && Math.abs(shown - size) < 1e-9 * size); // Re alone would vanish at a 90° drive
    assert.deepEqual(TE.arrowPhase(dc, 0), {theta: 0, basis: 'dc'});
    const open = {method: 'periodic', config: {electrical: {kind: 'open_circuit'}}, harmonics: {current: Array(4).fill({re: 0, im: 0}), Jx: [[], [{re: 0, im: 2}]], Jy: [[], [{re: 0, im: 0}]]}};
    const pattern = TE.arrowPhase(open, 1); assert(pattern.basis === 'pattern' && Math.abs(Math.abs(pattern.theta) - Math.PI / 2) < 1e-12);
  });
  await check('Results and reports name the linear solvers actually used', () => {
    assert(dcFiles.find(f => f.name === 'report.html').data.includes('<td>Linear solvers</td><td>matrix-free CG (electrical), matrix-free CG (thermal)</td>'));
    assert.equal(ac.method, 'BDF2 / nonlinear Picard / matrix-free CG'); // Bz = 0: unchanged
    const r = TE.runModel({...hallBar({nx: 24, ny: 4, mat: {hall: -6.24e-4, righiLeduc: .01}}), mode: 'periodic', frequency: 2, samples: 64,
      electrical: {kind: 'current', value: {bias: 0, amplitude: 1e-3, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]}});
    assert.equal(r.method, 'BDF2 / nonlinear Picard / banded LU (electrical), banded LU (thermal)');
    const report = TE.resultReport(r).html; assert(report.includes('Hall resistance R_xy = V_H₁/I₁ (Ω)') && report.includes('banded LU (electrical), banded LU (thermal)'));
  });
  await check('Material library: catalog.js mirrors the files and serves a page opened from disk', async () => {
    const lib = path.join(root, 'lib'), source = fs.readFileSync(path.join(lib, 'catalog.js'), 'utf8'), sandbox = {};
    vm.runInNewContext(source, sandbox); const files = JSON.parse(fs.readFileSync(path.join(lib, 'index.json'), 'utf8')).files;
    assert.deepEqual(Object.keys(sandbox.TE_MATERIAL_CATALOG), files);
    for (const file of files) assert.equal(JSON.stringify(sandbox.TE_MATERIAL_CATALOG[file]), JSON.stringify(JSON.parse(fs.readFileSync(path.join(lib, file), 'utf8'))), file + ': run python lib/build_catalog.py');
    const {context, app: a} = appContext({preset: 'layers'}); context.location = {protocol: 'file:'}; vm.runInContext(source, context);
    const {material, via} = await a.libraryRecord('Copper.json');
    assert.equal(via, 'catalog'); assert.equal(JSON.stringify(material), JSON.stringify(app.parseMaterialJson(fs.readFileSync(path.join(lib, 'Copper.json'), 'utf8'))));
    assert((await a.moduleConfig()).description.includes('from the lib/catalog.js copies of Bi2Te3.json'));
  });
  await check('Material data: metals rebased to 300 K alike; S and m follow σ·R_H; Si has β and measured Seebeck coefficients', () => {
    const lib = file => app.parseMaterialJson(fs.readFileSync(path.join(root, 'lib', file), 'utf8'));
    // Coefficients referred to 20 °C (aluminum) or to 0 °C (mean over 0–100 °C, the other metals): β = α/(1 + α·(300 K − reference)).
    for (const [file, rho293, tcr, above] of [['Aluminum.json', 2.65e-8, .00429, 6.85], ['Copper.json', 1.69e-8, .0043, 26.85], ['Gold.json', 2.2e-8, .004, 26.85], ['Platinum.json', 1.058e-7, .00392, 26.85]]) {
      const m = lib(file), S = m.sigma * m.hall; // one linear law for both: ρ(300 K)/ρ(20 °C) = (1 + α·(300 K − reference))/(1 + α·(20 °C − reference))
      close(1 / m.sigma, rho293 * (1 + tcr * above) / (1 + tcr * (above - 6.85)), 1e-12, file + ' ρ(300 K)'); close(m.beta, tcr / (1 + tcr * above), 1e-12, file + ' β');
      close(m.righiLeduc, S, 1e-3, file + ' S = σ·R_H'); close(m.magnetoresistance, S * S, 1e-2, file + ' m = (σ·R_H)²');
    }
    // Standard platinum (IEC 60751): ρ(t) ∝ 1 + A·t + B·t², so β(300 K) = (A + 2B·t)/(1 + A·t + B·t²) at t = 26.85 °C.
    const [A, B, t] = [3.9083e-3, -5.775e-7, 26.85]; close(lib('Platinum.json').beta, (A + 2 * B * t) / (1 + A * t + B * t * t), .02, 'platinum thermometer');
    assert.equal(lib('Bismuth.json').nernst, -6.4e-6); // negative in the convention E_y = N·B·∂T/∂x
    assert.equal(lib('Si_n_1e15.json').beta, .008); assert.equal(lib('Si_p_1e15.json').beta, .00733); // lattice mobility T^-2.4, T^-2.2
    // Silicon against the crystals of Geballe and Hull (1955), µV/K: |α| falls by k_B/e per e-fold of the doping, between two crystals along the straight line in ln n.
    const Si = Object.fromEntries(['n_1e15', 'p_1e15', 'n_1e19', 'p_1e19'].map(name => [name, lib(`Si_${name}.json`)])), at = (m, T) => Math.abs(m.alpha + m.alphaSlope * (T - 300)) * 1e6;
    assert.deepEqual(Object.values(Si).map(m => [m.alpha, m.alphaSlope]), [[-.00143, 2e-6], [.00152, -2.7e-6], [-.00047, -1e-7], [.00058, -6e-7]]);
    const micro = (v, digits) => (v < 0 ? '−' : '+') + Math.abs(v * 1e6).toFixed(digits), zero = m => Math.round(300 - m.alpha / m.alphaSlope), readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    for (const [name, m] of Object.entries(Si)) assert(readme.includes(`| \`Si_${name}\` | ${micro(m.alpha, 0)} | ${micro(m.alphaSlope, 1)} |`), 'README.md table: ' + name);
    assert(readme.includes(`zero at ${zero(Si.n_1e15)} K (n) and ${zero(Si.p_1e15)} K (p)`));
    for (const [doping, value] of [[1.75e14, 1609], [2.8e14, 1546], [2.1e15, 1321], [2.05e16, 1205]]) close(at(Si.n_1e15, 300), value + 86.17 * Math.log(doping / 1e15), .035, 'n-type crystal ' + doping);
    close(at(Si.p_1e15, 300), 1539 + 86.17 * Math.log(.81), .002, 'p-type crystal 8.1e14');
    for (const [m, light, heavy] of [[Si.n_1e19, [2.2e18, 729], [2.7e19, 293]], [Si.p_1e19, [1e18, 985], [1.5e19, 492]]]) close(at(m, 300), light[1] + (heavy[1] - light[1]) * Math.log(1e19 / light[0]) / Math.log(heavy[0] / light[0]), .03, m.name);
    // The slope is that of the measured curves at 300 K: 1.75e14 donors/cm³ at 260 and 350 K, 8.1e14 acceptors/cm³ at 257 K, and at 336 K the curve of Kells (1994) for 1e15 acceptors/cm³.
    for (const [m, T, change, tolerance] of [[Si.n_1e15, 260, 1729 - 1617, .025], [Si.n_1e15, 350, 1536 - 1617, .02], [Si.p_1e15, 257.1, 1707 - 1539, .035], [Si.p_1e15, 336, 1459 - 1525, .025]]) close(at(m, T), at(m, 300) + change, tolerance, `${m.name} at ${T} K`);
  });
  await check('Germanium: Seebeck coefficients follow the measured crystals; intrinsic conduction limits the lightly doped presets', () => {
    const record = name => JSON.parse(fs.readFileSync(path.join(root, 'lib', `Ge_${name}.json`), 'utf8')).material, readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8'), kB = 86.17333, // µV/K
      Ge = Object.fromEntries(['n_1e15', 'p_1e15', 'n_1e19', 'p_1e19', 'p_reference'].map(name => [name, record(name)])), at = (m, T = 300) => Math.abs(m.alpha + m.alphaSlope * (T - 300)) * 1e6;
    assert.deepEqual(Object.values(Ge).map(m => [m.alpha, m.alphaSlope]), [[-.00102, 2e-7], [.00095, 0], [-.000315, -2.5e-7], [.00028, 2e-7], [.00044, 1e-7]]);
    const micro = v => v ? (v < 0 ? '−' : '+') + Number(Math.abs(v * 1e6).toFixed(2)) : '0';
    for (const [name, m] of Object.entries(Ge)) assert(readme.includes(`| \`Ge_${name}\` | ${micro(m.alpha)} | ${micro(m.alphaSlope)} |`), 'README.md table: ' + name);
    // Crystals (cm⁻³, |α| in µV/K at 300 K): each preset lies near the straight line in ln n through two of them. Geballe and Hull (1954), that with 1.6e14 corrected for intrinsic conduction; 1.1e19 (and 1.3e15 below): Amith (1965), at 295 K; 5.7e16 and 3.4e18: Ohishi et al. (2016).
    const line = (n, [n1, S1], [n2, S2]) => S1 + (S2 - S1) * Math.log(n / n1) / Math.log(n2 / n1);
    for (const [m, n, a, b, tolerance] of [[Ge.n_1e15, 1e15, [7.8e14, 1062], [6.4e15, 916], .025], [Ge.p_1e15, 1e15, [1.6e14, 1078], [1.5e15, 920], .01], [Ge.n_1e19, 1e19, [2.3e18, 458], [1.1e19, 308], .01],
      [Ge.p_1e19, 1e19, [6e17, 468], [7.1e18, 296], .035], [Ge.p_reference, 8.4e17, [6e17, 468], [7.1e18, 296], .015], [Ge.p_reference, 8.4e17, [5.7e16, 643], [3.4e18, 355], .035]]) close(at(m), line(n, a, b), tolerance, `${m.name}: crystals ${a[0]} and ${b[0]}`);
    close(at(Ge.p_1e19), 281, .01, 'crystal of Ohishi with 1.0e19'); close(at(Ge.n_1e15), 971 + kB * Math.log(1.3), .03, 'crystal of Amith with 1.3e15, brought to the preset with k_B/e per e-fold');
    // The change between T and 300 K, µV/K: crystals with 6.4e15 (n), 1.5e15 (p) and 1.0e19 (p); n-type 1e19 lies between a crystal with 2.3e18 (no change) and a film with 2e19, the reference between the crystals of Ohishi with 5.7e16 and 3.4e18.
    for (const [m, T, step] of [[Ge.n_1e15, 208.4, 943 - 916], [Ge.p_1e15, 215.6, 913 - 920], [Ge.p_1e19, 427, 309 - 281], [Ge.n_1e19, 200, line(1e19, [2.3e18, 0], [2e19, 207 - 243])],
      [Ge.p_reference, 427, line(8.4e17, [5.7e16, 654 - 643], [3.4e18, 375 - 355])]]) assert(Math.abs(at(m, T) - at(m) - step) < 9, `${m.name}: change at ${T} K`);
    // Two-band formula at 1e15 cm⁻³ with n_i of Morin and Maita (1954) and the lattice mobilities; minority carriers without phonon drag.
    const mixed = (m, T) => {
      const N = 1e15, ni2 = 3.1e32 * T ** 3 * Math.exp(-.785 / (8.617333e-5 * T)), major = N / 2 + Math.sqrt(N * N / 4 + ni2), minor = ni2 / major, p = m.alpha > 0,
        b = (4.9e7 * T ** -1.66 / (1.05e9 * T ** -2.33)) ** (p ? 1 : -1), ratio = b * minor / major, minorAlpha = kB * (2 + Math.log((p ? 1e19 : 5e18) * (T / 300) ** 1.5 / minor));
      return {alpha: (at(m, T) - ratio * minorAlpha) / (1 + ratio) / at(m, T), sigma: major / N * (1 + ratio), hall: N / major * (1 - b * ratio) / (1 + ratio) ** 2};
    };
    const change = (m, T, key, digit = 1) => digit * Math.round(100 * Math.abs(mixed(m, T)[key] - 1) / digit);
    for (const text of [`α is about ${change(Ge.p_1e15, 330, 'alpha')} % lower than the linear law at 330 K and ${change(Ge.p_1e15, 350, 'alpha', 10)} % lower at 350 K`, `conductivity is about ${change(Ge.p_1e15, 350, 'sigma', 10)} % higher at 350 K`,
      `conductivity about ${change(Ge.n_1e15, 350, 'sigma')} % higher at 350 K`, `about ${change(Ge.n_1e15, 350, 'hall')} % lower for n-type`]) assert(readme.includes(text), 'README.md: ' + text);
    assert(mixed(Ge.n_1e15, 350).alpha > .94 && mixed(Ge.n_1e15, 350).alpha < .95); // 5 to 6 % lower
    assert(mixed(Ge.p_1e15, 375).alpha > 0 && mixed(Ge.p_1e15, 390).alpha < 0); // change of sign near 380 K
    close(mixed(Ge.p_1e15, 350).hall, .5, .05, 'R_H of p-type at 350 K'); assert(mixed(Ge.p_1e15, 360).hall > 0 && mixed(Ge.p_1e15, 375).hall < 0); // change of sign near 370 K
    assert(mixed(Ge.p_1e15, 320).alpha > .95 && mixed(Ge.n_1e15, 340).alpha > .95); // the limits given in the notes: less than 5 % lost
  });
  await check('Material names have 1 to 200 characters everywhere', () => {
    const long = model(); long.materials[0].name = 'x'.repeat(201);
    assert(TE.validateConfig(long).some(i => i.path === 'materials.0.name')); assert.throws(() => TE.checkEditorModel(long), /200 characters/);
    assert.throws(() => app.parseMaterialJson(JSON.stringify({...model().materials[0], name: 'x'.repeat(201)})), /1–200 characters/);
    long.materials[0].name = 'x'.repeat(200); assert.equal(TE.validateConfig(long).length, 0);
  });
  await check('Startup diagnostics ignore optional scripts (lib/catalog.js)', () => {
    const box = {hidden: true, textContent: ''}, handlers = {}, page = {window: {addEventListener: (type, fn) => {handlers[type] = fn;}}, document: {getElementById: () => box}, navigator: {userAgent: 'test'}};
    vm.runInNewContext(fs.readFileSync(path.join(root, 'assets', 'startup.js'), 'utf8'), page);
    handlers.error({target: {tagName: 'SCRIPT', src: 'lib/catalog.js', hasAttribute: name => name === 'data-optional'}}); assert.equal(box.hidden, true);
    handlers.error({target: {tagName: 'SCRIPT', src: 'assets/core.js', hasAttribute: () => false}}); assert(!box.hidden && box.textContent.includes('assets/core.js'));
    assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /<script src="lib\/catalog\.js\?v=[^"]+" data-optional>/);
  });
  await check('The 3ω example uses 256 steps per period', async () => {
    const {app: a, el: e} = appContext({preset: 'layers'}); e('preset').value = 'nonlinear'; await a.loadPreset();
    assert.equal(e('preset').value, 'nonlinear'); assert.equal(a.config.samples, 256);
  });
  await check('The Hall, p-Ge example: hole Hall voltage between side probes with isothermal side edges', async () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'}); e('preset').value = 'hall-pge'; await a.loadPreset();
    assert.equal(e('preset').value, 'hall-pge'); assert.equal(context.TE.validateConfig(a.config).length, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(a.config.materials)), [JSON.parse(fs.readFileSync(path.join(root, 'lib', 'Ge_p_reference.json'), 'utf8')).material]);
    const c = a.config, r = context.TE.runModel(c), VH = context.TE.hallVoltage(r).value, ideal = -c.materials[0].hall * c.electrical.value.bias * c.magneticField / c.depth;
    close(VH, -42.1875e-6, 1e-5, 'V_H of the example'); close(VH, ideal, .01, 'long bar −R_H·I·B/t'); // narrow contacts: 0.6 % below
    const {plus, minus} = context.TE.hallProbeNodes(c); assert(r.temperature[plus] === 300 && r.temperature[minus] === 300); // isothermal probes
    a.accept(r); assert.equal(e('hMetric').textContent, '-42.19 µV'); assert(e('hNote').textContent.includes('R_xy = -42.19 mΩ'));
  });
  await check('The export menu closes after a choice, on Escape and on a click outside', () => {
    const {context, el: e} = appContext({preset: 'layers'}), menu = e('exportMenu'); menu.contains = () => false;
    menu.hidden = false; menu.listeners.click({target: {closest: () => ({})}}); assert.equal(menu.hidden, true);
    menu.hidden = false; context.document.listeners.keydown({key: 'Enter'}); assert.equal(menu.hidden, false);
    context.document.listeners.keydown({key: 'Escape'}); assert.equal(menu.hidden, true);
    let focused = 0; e('exportMenuButton').focus = () => focused++; menu.contains = () => true; // focus inside the menu
    menu.hidden = false; context.document.listeners.pointerdown({target: {closest: () => ({})}}); assert.equal(menu.hidden, false); // in the menu or on its button
    context.document.listeners.pointerdown({target: {closest: () => null}}); assert.deepEqual([menu.hidden, focused], [true, 0]); // elsewhere: focus stays there
    menu.hidden = false; context.document.listeners.keydown({key: 'Escape'}); assert.deepEqual([menu.hidden, focused], [true, 1]); // Escape: back to the button
  });
  // ---- Import robustness, warnings, exact inputs, export size, accessibility ----
  await check('Log sweeps saved by another JavaScript engine (last-bit differences) import with their saved frequencies', async () => {
    const c = model(true); c.sweep = {enabled: true, min: .1, max: 100, points: 3, spacing: 'log'};
    const points = []; TE.runSweep(c, m => {if (m.type === 'sweepPoint') points.push(m.result); if (m.type === 'sweepError') throw new Error(m.message);});
    const up = x => { const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, x); v.setBigUint64(0, v.getBigUint64(0) + 1n); return v.getFloat64(0); };
    const here = TE.sweepFrequencies(c.sweep), there = here.map((f, i) => i && i < here.length - 1 ? up(f) : f); // interior points 1 ulp apart
    assert.notDeepEqual(there, here);
    const results = points.map((r, i) => ({...structuredClone(r), frequency: there[i], config: {...structuredClone(r.config), frequency: there[i]}}));
    const saved = {config: c, frequencies: there, results, status: 'complete', message: 'Sweep completed.'};
    const files = [...await app.sweepFiles(saved, bode, results[0], 7), metadataFile('sweep', 0, 7)];
    const loaded = await TE.readProjectZip(await TE.zipFiles(files));
    assert.deepEqual(loaded.sweep.frequencies, there); assert.deepEqual(loaded.sweep.results.map(r => r.frequency), there);
    const status = files.find(f => f.name === 'sweep-status.json'), data = JSON.parse(status.data);
    data.requestedFrequencies[1] *= 1 + 1e-9; // beyond rounding: still rejected
    const tampered = files.map(f => f === status ? {...f, data: JSON.stringify(data)} : f);
    await assert.rejects(() => TE.zipFiles(tampered).then(TE.readProjectZip), /Invalid sweep frequency list/);
  });
  await check('Periodic models without a thermal anchor run, but are flagged before and after the run', () => {
    const c = model(true); for (const side of ['left', 'right', 'top', 'bottom']) c.thermal[side] = {kind: 'flux', value: 0};
    assert.equal(TE.validateConfig(c).length, 0); // non-blocking
    assert.deepEqual(TE.modelWarnings(c).map(w => w.path), ['thermal']); assert.equal(TE.modelWarnings(model(true)).length, 0);
    const convection = structuredClone(c); convection.thermal.right = {kind: 'convection', value: 300, h: 10};
    assert.equal(TE.modelWarnings(convection).length, 0); convection.thermal.right.h = 0; assert.equal(TE.modelWarnings(convection).length, 1);
    assert.equal(TE.modelWarnings({...model(), thermal: c.thermal}).length, 0); // steady: a validation error instead
    assert(TE.validateConfig({...model(), thermal: c.thermal}).some(i => i.path === 'thermal'));
    c.maxPeriods = 3; assert.throws(() => TE.runModel(c), e => e.unconverged && e.message.includes(TE.anchorHint));
  });
  await check('Projects need colours as #rrggbb; result depth and Bode options are checked', async () => {
    const project = async (r, meta = metadataFile('single', 0, 2)) => TE.readProjectZip(await TE.zipFiles([...await TE.completeResultsFiles(r, {probe: 2}), meta]));
    for (const color of ['#ABCDEF', 'red', 5]) {
      const bad = structuredClone(dc); bad.config.materials[0].color = color;
      await assert.rejects(() => project(bad), /colours must be written #rrggbb/);
    }
    const deeper = structuredClone(dc); deeper.mesh.depth *= 2;
    await assert.rejects(() => project(deeper), /Result mesh disagrees with model/);
    const meta = {name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: TE.projectVersion, kind: 'single', selectedIndex: 0, view: savedView({probe: 2}), bodeOptions: bode})};
    await assert.rejects(() => project(dc, meta), /no Bode options/);
    await assert.rejects(() => TE.zipFiles([...sweepFiles, {name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: TE.projectVersion, kind: 'sweep', selectedIndex: 0, view: savedView(), bodeOptions: {...bode, quantity: 'bogus'}})}]).then(TE.readProjectZip), /Invalid Bode quantity/);
    assert.equal(app.parseMaterialJson(JSON.stringify({...model().materials[0], color: '#ABCDEF'})).color, '#abcdef');
  });
  await check('A project zipped again inside one folder imports; mixed top-level entries do not', async () => {
    const inFolder = [...dcFiles, metadataFile('single', 0, 2)].map(f => ({...f, name: 'TE_Lab_saved/' + f.name}));
    const loaded = await TE.readProjectZip(await TE.zipFiles([...inFolder, {name: '__MACOSX/TE_Lab_saved/._project.json', data: 'x'}]));
    assert.deepEqual(loaded.result, dc);
    await assert.rejects(() => TE.zipFiles([...inFolder, {name: 'notes.txt', data: 'x'}]).then(TE.readProjectZip), /not a supported project/);
    const sweepInFolder = [...sweepFiles, metadataFile('sweep', 1, 7)].map(f => ({...f, name: 'sweep/' + f.name}));
    assert.deepEqual((await TE.readProjectZip(await TE.zipFiles(sweepInFolder))).sweep, sweep);
  });
  await check('The Example selector names the example actually loaded, even when the browser restored another', () => {
    const {context, app: a, el: e} = appContext({preset: 'hall'}); // e.g. Firefox restoring the last choice on reload
    assert.equal(e('preset').value, 'layers'); assert.equal(a.presetShown, 'layers');
    assert.equal(JSON.stringify(a.config), JSON.stringify(context.TE.defaultModel()));
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    // Workflow order of the rail, its panels and the Alt+number keys; Geometry is shown first.
    const order = ['geometry', 'boundaries', 'materials', 'solver', 'results'];
    assert.deepEqual([...html.matchAll(/<button role="tab" id="tab-(\w+)"[^>]*title="Alt\+(\d)"/g)].map(m => m[1] + m[2]), order.map((n, i) => n + (i + 1)));
    assert.deepEqual([...html.matchAll(/<section id="(\w+)" role="tabpanel"[^>]*class="panel"( hidden)?>/g)].map(m => m[1] + (m[2] ?? '')), order.map((n, i) => n + (i ? ' hidden' : '')));
    assert(html.includes('<select id="preset" autocomplete="off">') && html.includes('<select id="presetMaterial" class="secondary preset-select" autocomplete="off">'));
  });
  await check('DC models keep the periodic settings; inactive fields never block a DC run', () => {
    const inputs = {sourceSide: 'left', sourceStart: '0', sourceEnd: '100', sinkSide: 'right', sinkStart: '0', sinkEnd: '100', electricalKind: 'current',
      bias: '0.2', amplitude: '0', phase: '0', excitationMode: 'steady', magneticField: '0', hallPlusX: '50', hallPlusY: '0', hallMinusX: '50', hallMinusY: '100',
      frequency: '7', samples: '256', maxPeriods: '40'};
    const {app: a, el: e} = appContext({preset: 'layers', ...inputs});
    for (const [id, value] of Object.entries(inputs)) e(id).value = value;
    let c = a.read(); assert.deepEqual([c.mode, c.frequency, c.samples, c.maxPeriods], ['steady', 7, 256, 40]);
    e('frequency').value = ''; e('maxPeriods').value = '2'; c = a.read(); // invalid but inactive: model values kept
    assert.deepEqual([c.frequency, c.maxPeriods], [a.config.frequency, a.config.maxPeriods]);
    e('amplitude').value = '0.1'; e('excitationMode').value = 'periodic'; a.modes(); // active again: strict (the page calls modes() on change)
    assert.throws(() => a.read(), /frequency: value required/);
  });
  await check('Sweep archives hold reports and SVG figures for the selected point only', () => {
    const names = sweepFiles.map(f => f.name);
    assert(names.includes('frequency-001/report.html') && names.some(n => n.startsWith('frequency-001/figures/')));
    assert(!names.includes('frequency-002/report.html') && !names.some(n => n.startsWith('frequency-002/figures/')));
    assert(names.includes('frequency-002/results.json') && names.includes('frequency-002/histories/temperature.csv') && names.includes('report.html'));
    assert(sweepFiles.find(f => f.name === 'frequency-002/README.txt').data.includes('This sweep point has no report.html'));
    assert(JSON.parse(sweepFiles.find(f => f.name === 'frequency-002/manifest.json').data).files.every(n => names.includes('frequency-002/' + n) || n === 'project.json'));
  });
  await check('Unit-scaled inputs (mm, %, µV/K) read back exactly', () => {
    const input = (value = '') => ({value, dataset: {}});
    for (const [si, exponent] of [[1.014e-5, 6], [1.988e-5, 6], [4.21e-7, 6], [.45, 2], [6 / 34, 2], [.005061, 3], [.000175, 3]]) {
      const e = input(); TE.setScaledInput(e, si, exponent); assert.equal(TE.readScaledInput(e, exponent), si);
      TE.setNumberInput(e, TE.readNumberInput(e)); assert.equal(TE.readScaledInput(e, exponent), si); // focus-out normalization
    }
    assert.notEqual(10.14 / 1e6, 1.014e-5); assert.equal(TE.readScaledInput(input('10.14'), 6), 1.014e-5); // typed: no division error
    const edited = input(); TE.setScaledInput(edited, .45, 2); edited.value = '46'; assert.equal(TE.readScaledInput(edited, 2), .46);
    const {app: a} = appContext({preset: 'layers'});
    a.restoreBodeOptions({...bode, x: 1 / 3, y: .123456789012345, representation: 'polar'});
    assert.deepEqual([a.bodeOptions().x, a.bodeOptions().y], [1 / 3, .123456789012345]);
    assert(a.numberAttrs(1.014e-5, 6).includes('data-si-number="0.00001014"'));
  });
  await check('Live regions: polite validation boxes; run progress rewrites the status at most once a second per cycle', async () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    assert(html.includes('<div id="validationSummary" class="validation-summary" role="status" hidden>') && html.includes('<div id="validationWarnings" class="validation-summary validation-warning" role="status" hidden>'));
    const {context, app: a, el: e} = appContext({preset: 'layers'});
    let writes = 0, text = '';
    Object.defineProperty(e('status'), 'textContent', {get: () => text, set: v => {text = v; writes++;}});
    const progress = (cycle, step) => ({type: 'progress', progress: {cycle, maxPeriods: 10, step, samples: 64, error: null}});
    const messages = [...Array.from({length: 30}, (_, i) => progress(1, i + 1)), progress(2, 1)];
    context.Worker = class extends EventTarget { postMessage() { setTimeout(() => messages.forEach(data => this.onmessage({data}))); } terminate() {} };
    a.applyGeometry = () => a.config;
    a.runSimulation(); const start = writes; await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(writes - start, 2, text); assert(text.startsWith('Cycle 2/10')); // cycle 1 once, then cycle 2
    a.cancelSimulation();
  });
  await check('One escape function and one colormap serve the page and the exports', () => {
    assert.equal(app.esc, TE.escapeHtml); assert.equal(app.color, TE.heatColor);
    assert.equal(TE.decodeWorkerMessage({result: {harmonics: {x: {encoding: 'complex128', scalar: true, orders: 1, width: 1, buffer: new Float64Array([1, 2]).buffer}}}}).result.harmonics.x[0].im, 2);
  });
  await check('Fallback material list equals lib/index.json', () => {
    const {app: a} = appContext({preset: 'layers'});
    assert.equal(JSON.stringify(a.libraryFallback), JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'lib', 'index.json'), 'utf8')).files));
  });
  // ---- Bode references, code-page ZIP names, lazy checkpoints, worker messages, DC thermal AC ----
  await check('Bode references: an unconverged point never keeps an inactive reference selectable', () => {
    const {app: a, el: e} = appContext({preset: 'layers'}), open = c => ({...structuredClone(c), electrical: {...structuredClone(c.electrical), kind: 'open_circuit'}});
    a.sweepResult = {config: open(config), frequencies: [2, 4], status: 'stopped', message: '',
      results: results.map((r, i) => ({...structuredClone(r), converged: i === 0, config: open(r.config)}))}; // the second point is unconverged
    const options = ['drive', 'current', 'terminalVoltage', 'left', 'time'].map(value => ({value}));
    Object.assign(e('bodeReference'), {options, value: 'time'}); e('bodeQuantity').value = 'terminalVoltage'; e('bodeQuantity').querySelector = () => ({});
    a.drawBode(); // open circuit: no drive and no terminal current; the left side has no thermal AC
    assert.deepEqual(options.map(o => Boolean(o.disabled)), [true, true, false, true, false]);
    a.sweepResult.results.forEach(r => r.converged = false); a.drawBode(); // nothing converged: nothing to decide on
    assert(options.every(o => !o.disabled));
  });
  await check('A project zipped again by Windows Explorer (code-page folder name, no UTF-8 flag) imports', async () => {
    const files = [...dcFiles, metadataFile('single', 0, 2)].map(f => ({...f, name: 'R_sultats/' + f.name}));
    const recode = async clearFlag => {
      const zip = new Uint8Array(await (await TE.zipFiles(files)).arrayBuffer()), view = new DataView(zip.buffer);
      for (let i = 0; i + 46 < zip.length; i++) {
        const signature = view.getUint32(i, true), [flag, name] = signature === 0x04034b50 ? [6, 30] : signature === 0x02014b50 ? [8, 46] : [];
        if (flag === undefined || zip[i + name] !== 0x52 || zip[i + name + 1] !== 0x5f) continue;
        if (clearFlag) view.setUint16(i + flag, view.getUint16(i + flag, true) & ~0x800, true);
        zip[i + name + 1] = 0x82; // 'é' in code page 437, not valid UTF-8 on its own
      }
      return new Blob([zip]);
    };
    assert.deepEqual((await TE.readProjectZip(await recode(true))).result, dc);
    await assert.rejects(() => recode(false).then(TE.readProjectZip), /not valid UTF-8/); // a name flagged as UTF-8 must be UTF-8
  });
  await check('Checkpoints stay encoded until shown; anything thrown in the worker arrives as text', async () => {
    const c = model(true); c.maxPeriods = 3; for (const side of ['left', 'right', 'top', 'bottom']) c.thermal[side] = {kind: 'flux', value: 0};
    const messages = [], worker = {self: {postMessage: m => messages.push(structuredClone(m))}};
    vm.runInNewContext(TE.workerSource(), worker); worker.self.onmessage({data: c});
    const saved = messages.filter(m => m.type === 'checkpoint'); assert(saved.length >= 2);
    const {context, app: a, el: e} = appContext({preset: 'layers'}), decode = context.TE.decodeWorkerMessage;
    let decoded = 0; context.TE.decodeWorkerMessage = m => (m.type === 'checkpoint' && decoded++, decode(m));
    context.Worker = class extends EventTarget { postMessage() { setTimeout(() => messages.filter(m => m.type !== 'error').forEach(data => this.onmessage({data: structuredClone(data)}))); } terminate() {} };
    a.applyGeometry = () => a.config; a.config = c;
    a.runSimulation(); await new Promise(resolve => setTimeout(resolve, 20));
    const whileRunning = decoded; a.cancelSimulation(); // Stop shows the latest saved cycle (and always stops the clock)
    assert.equal(whileRunning, 0); // received while running, never decoded
    assert.deepEqual([decoded, e('badge').textContent, a.result.periods], [1, 'STOPPED · UNCONVERGED', saved.at(-1).result.periods]);
    for (const thrown of ['plain text', null]) {
      const sent = [], sandbox = vm.createContext({self: {postMessage: m => sent.push(m)}, thrown});
      vm.runInContext(TE.workerSource(), sandbox); vm.runInContext('TE.runModel = () => { throw thrown; };', sandbox);
      sandbox.self.onmessage({data: model()});
      assert.deepEqual(sent.map(m => [m.type, m.message, m.unconverged]), [['error', String(thrown), false]]);
    }
  });
  await check('DC models clear only the thermal AC peaks that would make them periodic', () => {
    const {context, app: a} = appContext({preset: 'layers'}), fields = {};
    const card = side => {
      fields[side] = Object.fromEntries(['kind', 'bias', 'amplitude', 'phase', 'h'].map(key => [key, {value: key === 'kind' ? 'flux' : '0', dataset: {key}, disabled: false}]));
      return {dataset: {side}, querySelector: selector => fields[side][/data-key="(\w+)"/.exec(selector)[1]], querySelectorAll: () => Object.values(fields[side])};
    };
    const cards = ['left', 'right', 'bottom', 'top'].map(card);
    context.document.querySelectorAll = selector => selector === '[data-side]' ? cards : [];
    const c = model(); c.thermal.right = {kind: 'convection', value: {bias: 290, amplitude: 5, phase: 0}, h: 0}; // h = 0: inactive
    Object.assign(fields.left.kind, {value: 'temperature'}); Object.assign(fields.right.kind, {value: 'convection'});
    for (const side of ['left', 'right']) fields[side].amplitude.value = '5'; // as boundaryForm renders a thermal AC peak
    a.config = c; a.fill();
    assert.equal(c.mode, 'steady'); assert.equal(fields.left.amplitude.value, '0'); // active side: cleared, the model stays DC
    assert.equal(fields.right.amplitude.value, '5'); // inactive side: kept, like any disabled field, for when h is raised
  });
  await check('DC results: the selected-time panel is hidden and captions name nodal values, not phasors', () => {
    const {app: a, el: e} = appContext({preset: 'layers', field: 'temperature', representation: 'amplitude'});
    a.accept(dc); a.drawResults();
    assert.equal(e('profileCard').hidden, true);
    assert(e('fieldCaption').textContent.includes('DC · nodal values averaged per cell') && !e('fieldCaption').textContent.includes('phasor'), e('fieldCaption').textContent);
    assert.equal(e('representationHelp').textContent, 'Steady result: signed values.');
    e('profileCaption').textContent = 'untouched'; a.drawProfile(); assert.equal(e('profileCaption').textContent, 'untouched'); // hidden: not drawn
    a.accept(ac); assert.equal(e('profileCard').hidden, false); // periodic: the panel and its time slider
    a.drawResults(); assert(e('fieldCaption').textContent.includes('DC · nodal values averaged per cell')); // the mean of a periodic run is real too
    e('harmonic').value = '1'; a.drawResults(); assert(e('fieldCaption').textContent.includes('1ω · amplitude · complex phasors averaged per cell'), e('fieldCaption').textContent);
    a.accept(dc); a.clearResults(); assert.equal(e('profileCard').hidden, false); // no result: the page as it opens
  });
  await check('Current arrows are greyed out when the displayed component carries no current', () => {
    const {app: a, el: e} = appContext({preset: 'layers', field: 'temperature', representation: 'amplitude'});
    a.accept(dc); a.drawResults(); assert.equal(e('arrows').disabled, false); // DC current
    e('arrows').checked = true;
    a.accept(ac); a.drawResults(); // the mean of an AC run without DC bias carries no current
    assert.deepEqual([e('arrows').disabled, e('arrows').checked], [true, true]); // greyed, the choice kept
    assert(e('vectorNote').textContent.startsWith('No current arrows'), e('vectorNote').textContent);
    e('harmonic').value = '1'; a.drawResults(); assert.equal(e('arrows').disabled, false);
    assert(e('vectorNote').textContent.startsWith('Arrows: current at ωt'), e('vectorNote').textContent);
    e('harmonic').value = '2'; a.drawResults(); assert.equal(e('arrows').disabled, true); // absent from a linear current drive
    a.clearResults(); assert.equal(e('arrows').disabled, true); // no result, nothing to draw
  });
  // ---- Per-arrow noise floor, steps per period, inactive convection ----
  await check('Arrows below the noise floor are hidden one by one; models use 64–1024 steps; inactive convection needs no ambient', () => {
    // A 2ω component just above the floor: one vector at twice the floor is drawn, one at half the floor is not.
    const {app: a, el: e} = appContext({preset: 'layers', field: 'temperature', representation: 'amplitude'});
    const r = structuredClone(ac), floor = TE.arrowNoiseFloor(ac), zero = () => ({re: 0, im: 0});
    r.harmonics.Jx[2] = r.harmonics.Jx[2].map(zero); r.harmonics.Jy[2] = r.harmonics.Jy[2].map(zero);
    r.harmonics.Jx[2][0] = {re: 2 * floor, im: 0}; r.harmonics.Jx[2][1] = {re: floor / 2, im: 0};
    let heads = 0; // each drawn arrow fills one arrowhead
    e('resultCanvas').getContext = () => new Proxy({}, {get: (t, k) => k === 'fill' ? () => heads++ : k === 'measureText' ? () => ({width: 10}) : k in t ? t[k] : noop, set: (t, k, v) => (t[k] = v, true)});
    a.accept(r); e('harmonic').value = '2'; e('arrows').checked = true; a.drawResults();
    assert.deepEqual([e('arrows').disabled, heads], [false, 1]);
    // Model validation follows the editor, project import and the README: 64 to 1024 steps per period.
    const steps = n => TE.validateConfig({...model(true), samples: n}).some(i => i.path === 'samples');
    assert.deepEqual([32, 64, 1024, 2048].map(steps), [true, false, false, true]);
    // Convection with h = 0 exchanges no heat: its ambient is neither checked nor used; with h > 0 it is checked.
    const inactive = model(); inactive.thermal.top = {kind: 'convection', value: {bias: 0, amplitude: 0, phase: 0}, h: 0};
    assert.equal(TE.validateConfig(inactive).length, 0); assert.deepEqual(TE.runModel(inactive).temperature, dc.temperature);
    const active = structuredClone(inactive); active.thermal.top.h = 10;
    assert(TE.validateConfig(active).some(i => i.path === 'thermal.top.value.bias'));
  });
  await check('Inactive Bode fields, sweep validation, 0-node electrodes, material removal, flat-signal plots and magnetic cache', () => {
    // Inactive Bode fields (probe X/Y for terminal quantities, dB reference in physical or complex mode) never block plots or exports.
    const {context, app: a, el: e} = appContext({preset: 'layers', bodeQuantity: 'terminalVoltage', bodeHarmonic: '1', bodeRepresentation: 'complex',
      bodeReference: 'current', bodeNormalization: 'raw', bodeScale: 'physical', bodeDb: '', bodeX: '', bodeY: '150', bodeFloor: '1e-12', bodeUnwrap: 'wrapped'});
    a.sweepResult = structuredClone(sweep);
    e('bodeQuantity').querySelector = () => ({});
    a.drawBode();
    assert(e('bodeMagnitude').innerHTML.includes('<svg') && !e('bodeCsv').disabled, e('bodeNote').textContent);
    const opts = a.bodeOptions();
    assert.deepEqual([opts.x, opts.y, opts.dbReference], [.5, .5, 1]);
    TE.validateProjectBode(opts);
    // Active Bode fields still require valid values.
    e('bodeQuantity').value = 'temperature'; a.drawBode();
    assert.equal(e('bodeNote').textContent, 'Complete Bode numerical inputs.');
    // Editing a Bode number input after restoreBodeOptions clears cached dataset attributes.
    a.restoreBodeOptions({...bode, x: 1 / 3, y: .5, representation: 'polar'});
    e('bodeX').value = '33.3333333333';
    e('bodeX').listeners.input({target: e('bodeX')});
    assert.equal(e('bodeX').dataset.siNumber, undefined);
    // Project validation enforces Bode and model-mode invariants.
    assert.throws(() => TE.validateProjectBode({...bode, quantity: 'impedance', harmonic: 2}), /Impedance uses the fundamental/);
    assert.throws(() => TE.validateProjectBode({...bode, reference: 'time', normalization: 'fundamental'}), /Time reference has no amplitude/);
    assert.throws(() => TE.checkEditorModel({...model(false), mode: 'periodic'}), /Model mode disagrees/);
    // A 0-node electrode reports only the node-coverage error, not a false near-insulator error.
    const zeroNode = model(); zeroNode.electrical.sourceRange = [.11, .12];
    const sourceIssues = TE.validateConfig(zeroNode).filter(i => i.path === 'electrical.sourceRange');
    assert.equal(sourceIssues.length, 1); assert(/at least two boundary nodes/.test(sourceIssues[0].message));
    // Sweep validation highlights sweep inputs, preserves warnings and avoids duplicating base model errors.
    assert.deepEqual([...a.validationTargets('sweep.range')].map(x => x.id), ['sweepMin', 'sweepMax']);
    assert.deepEqual([...a.validationTargets('sweep.points')].map(x => x.id), ['sweepPoints']);
    // Removing a material card succeeds even when a field on the removed card was cleared.
    a.config = {...model(), materials: [model().materials[0], {...model().materials[0], name: 'Second'}], materialMap: [0, 1, 0, 1]};
    const card0 = {dataset: {material: '0'}, querySelectorAll: () => [{dataset: {key: 'name'}, value: 'Edited'}, {dataset: {key: 'rho'}, value: '2500', dataset: {key: 'rho'}}]},
      card1 = {dataset: {material: '1'}, querySelectorAll: () => [{dataset: {key: 'rho'}, value: '', dataset: {key: 'rho'}}]};
    context.document.querySelectorAll = sel => sel === '[data-material]' ? [card0, card1] : [];
    a.removeMaterial(1);
    assert.equal(a.config.materials.length, 1);
    assert.equal(a.config.materials[0].name, 'Edited');
    assert.equal(a.config.materials[0].rho, 2500);
    // The geometry changed: the status line says how many cells were repainted, and with which material.
    assert(e('status').textContent.startsWith('Removed material Second; 2 cells painted with it now use Edited.'), e('status').textContent);
    // Flat signals with 1E-16 numerical noise do not magnify noise into 17-digit axis ticks.
    const noisySvg = a.bodeSvg([{frequency: 1, magnitude: .01, phase: 0, unit: 'Ω'}, {frequency: 10, magnitude: .01 + 1e-18, phase: 0, unit: 'Ω'}], 'magnitude');
    assert(noisySvg.includes('>0.01000</text>'), noisySvg);
    // In a magnetic field, cached electrical solves run only one banded back-solve per call (for base), reusing unit.
    const magSolver = TE.solverFromConfig(hallBar({nx: 8, ny: 4, mat: {hall: -6e-4}})), T0 = magSolver.initial(), p0 = magSolver.properties(T0).p;
    magSolver.electric(T0, p0, 0);
    let backSolves = 0; const origSolve = magSolver.electricCache.solve;
    magSolver.electricCache.solve = (rhs, fixed) => (backSolves++, origSolve(rhs, fixed));
    magSolver.electric(T0.map(v => v + .1), p0, 0);
    assert.equal(backSolves, 1);
    // Mixed temperatures that violate a material law, or that leave the operating range, are not used.
    const lawSolver = TE.solverFromConfig({...model(), materials: [{...model().materials[0], beta: -.01}]}), even = T => Array(lawSolver.mesh.n).fill(T);
    assert.deepEqual([350, 390, 400, 410, -1, NaN].map(T => lawSolver.lawsHold(even(T))), [true, true, false, false, false, false]);
    // Selected-time spatial profile draws the Hall probe markers like the Geometry and Results maps.
    let markers = 0; a.hallMarkers = () => markers++; a.result = ac;
    e('results').hidden = false; e('profileCard').hidden = false; e('profileField').value = 'temperature'; e('profileTime').value = '0';
    a.drawProfile(); assert.equal(markers, 1);
  });
  await check('Weak-field warning, cycle energy balance and the simplified second-law limit', () => {
    // Weak-field warning: non-blocking, only for painted materials, by Hall angle σ|R_H·Bz| or m·Bz².
    const field = (B, extra = {}) => { const c = model(); c.magneticField = B; c.materials = c.materials.map(m => ({...m, sigma: 1e3, hall: 5e-4, magnetoresistance: 0, ...extra})); return c; };
    assert.equal(TE.modelWarnings(field(0)).length, 0); assert.equal(TE.modelWarnings(field(.5)).length, 0); // angle 0.25
    const strong = field(-1); // angle 0.5, either field direction
    assert.equal(TE.validateConfig(strong).length, 0);
    const warned = TE.modelWarnings(strong); assert(warned.length >= 1 && warned.every(w => w.path === 'magneticField' && /Hall angle σ\|R_H·Bz\| = 0\.50/.test(w.message)));
    assert(TE.modelWarnings(field(.5, {magnetoresistance: 1})).every(w => /m·Bz² = 0\.25/.test(w.message) && !/Hall angle/.test(w.message)));
    assert(TE.modelWarnings(field(.5, {magnetoresistance: 1})).length >= 1);
    const unused = field(1); unused.materials.push({...unused.materials[0], name: 'spare', hall: 1}); // not painted
    assert(TE.modelWarnings(unused).every(w => !w.message.startsWith('spare')));
    const both = model(true); for (const side of ['left', 'right', 'top', 'bottom']) both.thermal[side] = {kind: 'flux', value: 0};
    both.magneticField = 1; both.materials = both.materials.map(m => ({...m, sigma: 1e3, hall: 5e-4}));
    assert.deepEqual([...new Set(TE.modelWarnings(both).map(w => w.path))], ['thermal', 'magneticField']);
    // Library at 1 T: bismuth and lightly doped n-Ge are beyond the weak-field range, Bi2Te3 is not.
    const lib = name => JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', name), 'utf8')).material,
      one = name => { const c = model(); c.magneticField = 1; c.materials = [lib(name)]; c.materialMap = c.materialMap.map(() => 0); return TE.modelWarnings(c).length; };
    assert.equal(one('Bismuth.json'), 1); assert.equal(one('Ge_n_1e15.json'), 1); assert.equal(one('Bi2Te3.json'), 0);
    // Cycle energy balance: mean heat out equals mean U·I in a periodic state; steady runs keep heat out − U·I.
    const d = ac.diagnostics;
    assert(ac.converged && Number.isFinite(d.cycleEnergyResidualWatts) && d.cycleMeanPowerWatts > 0);
    assert(Math.abs(d.cycleEnergyResidualWatts) < 1e-5 * d.cycleMeanPowerWatts, `cycle balance ${d.cycleEnergyResidualWatts} W of ${d.cycleMeanPowerWatts} W`);
    close(d.cycleMeanPowerWatts, TE.terminalQuantities(ac).meanPower, 1e-12, 'mean U·I');
    assert(Math.abs(dc.energyResidual) < 1e-10 && ac.energyResidual === undefined);
    // Without a thermal anchor the Joule heat is stored: the cycle balance shows it as −mean U·I.
    const drift = model(true); for (const side of ['left', 'right', 'top', 'bottom']) drift.thermal[side] = {kind: 'flux', value: 0};
    drift.maxPeriods = 3; let last = null;
    assert.throws(() => TE.runModel(drift, () => {}, r => last = r), e => e.unconverged);
    close(last.diagnostics.cycleEnergyResidualWatts, -last.diagnostics.cycleMeanPowerWatts, 1e-6, 'stored Joule heat');
  });
  await check('Constants: defaults.js is built from defaults.json, and the code holds no tolerance or limit of its own', () => {
    const read = name => fs.readFileSync(path.join(root, 'assets', name), 'utf8'), source = JSON.parse(read('defaults.json')), page = {};
    vm.runInNewContext(read('defaults.js'), page);
    assert.equal(JSON.stringify(page.TE_DEFAULTS), JSON.stringify(source), 'Run python assets/build_defaults.py');
    for (const name of Object.keys(source.notes)) assert(!name || name.split('.').reduce((v, key) => v?.[key], source) !== undefined, 'Note without a constant: ' + name);
    assert(Object.isFrozen(TE.defaults.limits.nodes) && Object.isFrozen(TE.defaults.model.thermal.left.value));
    // E notation is how a tolerance or a limit is written. Allowed: SI prefixes, and the inputs of the examples.
    for (const name of fs.readdirSync(path.join(root, 'assets')).filter(n => n.endsWith('.js') && n !== 'defaults.js')) {
      let code = read(name).replace(/\r/g, '');
      if (name === 'ui-model.js') { const start = code.indexOf('  // Thermoelectric module example'); assert(start > 0); code = code.slice(0, start); }
      const found = code.split('\n').filter(line => !/^\s*(\/\/|\*|\/\*)/.test(line) && !/"html": |const prefixes = /.test(line))
        .flatMap(line => line.replace(/'[^']*'/g, "''").match(/(?<![\w.#])\d*\.?\d+e[+-]?\d+(?!\w)/gi) ?? []);
      assert.deepEqual(found, [], 'Move to assets/defaults.json: ' + name);
    }
  });
  await check('Constants: a changed value reaches the validation, the messages, the page and the worker', () => {
    const changed = JSON.parse(JSON.stringify(TE.defaults)); changed.limits.nodes.steady = 200; changed.limits.materials = 1; changed.limits.retainedBytes = 2 ** 20;
    const core = TE.createCore(changed), issues = core.validateConfig(core.defaultModel());
    assert(issues.some(i => /at most 200 nodes; this mesh has 225/.test(i.message)) && issues.some(i => i.message === 'Define between 1 and 1 materials.'));
    assert(core.validateConfig({...model(true), samples: 1024}).some(i => /exceeds the 1 MiB estimate/.test(i.message)));
    assert.equal(TE.validateConfig(TE.defaultModel()).length, 0); // the other core keeps its own constants
    const worker = {messages: [], self: {postMessage(m) {worker.messages.push(m);}}}, original = TE.defaults;
    try { TE.defaults = changed; vm.runInNewContext(TE.workerSource(), worker); } finally { TE.defaults = original; }
    worker.self.onmessage({data: TE.defaultModel()}); assert.match(worker.messages.at(-1).message, /at most 200 nodes/);
    const {el: e, app: a} = appContext({preset: 'layers'});
    assert.equal(e('samples').innerHTML, '<option>64</option><option>128</option><option>256</option><option>512</option><option>1024</option>');
    assert.deepEqual([e('maxPeriods').min, e('maxPeriods').max, e('sweepPoints').min, e('sweepPoints').max], ['3', '1000', '2', '100']);
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), named = [...html.matchAll(/data-limit="([^"]+)"/g)].map(m => m[1]);
    assert(named.length >= 7 && named.every(name => Number.isFinite(name.split('.').reduce((v, key) => v?.[key], TE.defaults.limits))));
  });
  await check('Node limits: 25 000 for steady planar models, 6400 for periodic ones and sweeps', () => {
    assert.deepEqual({...TE.nodeLimits}, {steady: 25000, volume: 500000, periodic: 6400});
    const sized = (nx, ny, periodic = false) => ({...model(periodic), nx, ny, materialMap: Array(nx * ny).fill(0)}),
      meshIssues = c => TE.validateConfig(c).filter(i => i.path === 'nx' || i.path === 'ny');
    assert.equal(TE.validateConfig(sized(192, 128)).length, 0); // 24 897 nodes, steady
    assert(meshIssues(sized(200, 200)).some(i => /at most 25000 nodes; this mesh has 40401/.test(i.message)));
    assert.equal(meshIssues(sized(96, 64, true)).length, 0); // 6305 nodes, periodic
    const ac = meshIssues(sized(100, 64, true)); // 6565 nodes: valid for DC, too large for AC
    assert(ac.some(i => /A periodic \(AC\) model may contain at most 6400 nodes; this mesh has 6565/.test(i.message)));
    assert.equal(TE.validateConfig(sized(100, 64)).length, 0);
    assert(!TE.validateConfig(sized(100, 64, true)).some(i => i.path === 'materialMap')); // the map itself is fine
    // A sweep is periodic: the same mesh is rejected for every frequency.
    assert.throws(() => TE.validateSweep({...sized(100, 64, true), sweep: {min: 1, max: 10, points: 2, spacing: 'log'}}), /at most 6400 nodes/);
    // The retained-data estimate still applies below the node limit.
    assert(TE.validateConfig({...sized(96, 64, true), samples: 256}).some(i => i.path === 'samples' && /256 MiB/.test(i.message)));
    // Remeshing and the mesh itself accept the steady limit and no more.
    assert.equal(TE.remeshConfig(model(), {nx: 192, ny: 128, lx: .003, ly: .002, depth: .001}).materialMap.length, 192 * 128);
    assert.throws(() => TE.remeshConfig(model(), {nx: 200, ny: 200, lx: .003, ly: .002, depth: .001}), /limit is 25000 nodes/);
    assert.throws(() => new TE.VolumeMesh({nx: 200, ny: 200, lx: 1, ly: 1}), /Maximum 25000 nodes/);
    // A steady run well above the former limit: 9801 nodes, with and without the banded solver of a field.
    const big = sized(120, 80), plain = TE.runModel(big);
    assert(Math.abs(plain.energyResidual) < 1e-9 * Math.max(1, Math.abs(plain.electricalPower) * 1e6) && plain.temperature.length === 9801);
    big.magneticField = 1; big.lx = .008; big.materials = [{...big.materials[0], sigma: 160, hall: -6.24e-4}];
    big.electrical.value = {bias: 1e-3, amplitude: 0, phase: 0};
    const hall = TE.runModel(big), probe = 60; // bottom middle to top middle
    close(hall.voltage[probe] - hall.voltage[80 * 121 + probe], -6.24e-4 * 1e-3 * 1 / 1e-3, 1e-3, 'V_H = R_H·I·B/t on 120 × 80');
  });
  await check('Fixed temperatures respect the result range before running; convection ambient is independent', () => {
    for (const value of [.5, 2200]) {
      const c = model(); c.thermal.left.value = value; c.thermal.right.value = value;
      assert(TE.validateConfig(c).some(i => i.path === 'thermal.left.value.bias' && /1–2000 K/.test(i.message)));
    }
    for (const [bias, amplitude] of [[300, 299.5], [1999, 2]]) {
      const c = model(true); c.thermal.left.value = {bias, amplitude}; c.thermal.right.value = {bias, amplitude};
      assert(TE.validateConfig(c).some(i => i.path === 'thermal.left.value.amplitude' && /entire cycle/.test(i.message)));
    }
    const ambient = model(); ambient.thermal.left = {kind: 'convection', h: 1, value: 2500};
    assert.equal(TE.validateConfig(ambient).length, 0);
  });
  await check('Convection ambient outside the solid envelope does not invalidate admissible material laws', () => {
    const c = model(); c.materials[0].beta = -.0005; c.thermal.left = {kind: 'convection', h: 1, value: 2500};
    assert.equal(TE.validateConfig(c).length, 0);
    const r = TE.runModel(c); assert(r.converged && Math.min(...r.temperature) >= 300 && Math.max(...r.temperature) < 302);
    c.thermal.left.value = .5; assert.equal(TE.validateConfig(c).length, 0);
    c.materials[0].beta = .01;
    assert(TE.validateConfig(c).some(i => i.path === 'materials.0.sigma'), 'Material checks remain active at clamped temperatures');
    const runtime = model(); runtime.materials[0].beta = -.0005;
    const s = TE.solverFromConfig(runtime);
    assert.throws(() => s.properties(Array(s.mesh.n).fill(2500)), /operating range|temperature/i);
  });
  await check('Model equality ignores key order while retaining old results only for identical inputs', () => {
    const {app: a, el: e} = appContext({field: 'temperature', representation: 'amplitude'}); a.config = structuredClone(dc.config);
    a.config.materials[0] = Object.fromEntries(Object.entries(a.config.materials[0]).reverse());
    assert(a.sameModel(dc)); a.result = dc; a.retainResults('Stopped before the first checkpoint.');
    assert.equal(a.result, dc); assert.equal(e('badge').textContent, 'PREVIOUS RESULT');
    a.drawResults(); assert.equal(e('resultView3d').hidden, false);
    a.config = structuredClone(a.config); a.config.materials[0].sigma *= 2;
    assert(!a.sameModel(dc)); a.retainResults('Stopped before the first checkpoint.');
    assert.equal(a.result, null); assert(e('status').textContent.includes('different model'));
    assert.equal(e('resultView3d').hidden, true); // the 3D view goes with the result
    assert(TE.sameValue({b: [1, 2], a: {z: 3}}, {a: {z: 3}, b: [1, 2]}));
    assert(!TE.sameValue([1, 2], [2, 1]));
  });
  await check('Busy UI and worker cleanup cover success, Stop, errors, exhausted cycles, sweeps and page exit', () => {
    for (const exit of ['result', 'stop', 'error', 'workerError', 'messageError', 'badResult', 'startError', 'unconverged', 'sweepDone', 'sweepStop', 'sweepError', 'sweepErrors', 'pagehide']) {
      const {app: a, context, el: e} = appContext();
      const c = model(exit === 'unconverged' || exit.startsWith('sweep'));
      if (exit.startsWith('sweep')) c.sweep = {enabled: true, min: 1, max: 2, points: 2, spacing: 'linear'};
      if (exit === 'sweepStop') Object.assign(c.sweep, {max: 5, points: 5});
      if (exit.startsWith('sweep')) context.navigator = {hardwareConcurrency: 4}; // three workers at most
      a.applyGeometry = () => (a.config = c); a.validateUI = noop; a.drawBode = noop;
      const regions = [e('header'), e('tabs'), e('content'), e('logDrawer'), e('logToggle')];
      regions.forEach(r => r.inert = false);
      context.document.querySelectorAll = selector => selector === '.top, .tabs, .content, #logDrawer, #logToggle' ? regions : [];
      let worker;
      const started = [], point = (index, frequency) => ({index, frequency, total: c.sweep.points}),
        at = frequency => { const r = structuredClone(ac); r.frequency = frequency; r.config = {...structuredClone(c), frequency, sweep: {...c.sweep, enabled: false}}; return r; };
      context.Worker = class extends EventTarget {
        constructor() { super(); if (exit === 'startError') throw new Error('Cannot start worker'); worker = this; started.push(this); this.points = []; }
        postMessage(m) { if (m.sweepPoint) this.points.push(m.sweepPoint.index); } terminate() { this.terminated = true; }
      };
      try {
        a.runSimulation();
        if (exit !== 'startError') {
          assert(a.busy && Object.hasOwn(context.document.documentElement.dataset, 'calculating'), exit);
          assert(regions.every(r => r.inert) && !e('cancel').hidden && e('run').disabled, exit);
          const painted = JSON.stringify(c.materialMap); a.selected = 1; a.fillMaterial();
          assert.equal(JSON.stringify(c.materialMap), painted, 'Painting is blocked while busy');
          if (exit === 'result') worker.onmessage({data: {type: 'result', result: structuredClone(dc)}});
          else if (exit === 'stop') a.cancelSimulation();
          else if (exit === 'workerError') worker.onerror({message: 'Failed worker'});
          else if (exit === 'messageError') worker.dispatchEvent(new Event('messageerror'));
          else if (exit === 'badResult') worker.onmessage({data: {type: 'result', result: {}}});
          else if (exit === 'unconverged') {
            worker.onmessage({data: {type: 'checkpoint', result: {...structuredClone(ac), converged: false}}});
            worker.onmessage({data: {type: 'error', unconverged: true, message: 'Cycle budget exhausted'}});
            assert.equal(e('badge').textContent, 'UNCONVERGED');
          } else if (exit === 'sweepDone') {
            // One worker per point; the second frequency is ready first.
            assert.deepEqual(started.map(w => w.points), [[0], [1]]);
            started.forEach((w, i) => w.onmessage({data: {type: 'sweepStart', ...point(i, i + 1)}}));
            assert.equal(e('status').textContent, 'Frequencies: 0/2 computed, running 1, 2 Hz');
            started[1].onmessage({data: {type: 'sweepPoint', result: at(2), ...point(1, 2)}}); assert(a.busy);
            started[0].onmessage({data: {type: 'sweepPoint', result: at(1), ...point(0, 1)}});
            assert.deepEqual(Array.from(a.sweepResult.results, r => r.frequency), [1, 2]); assert.equal(e('badge').textContent, 'SWEEP COMPLETE');
          } else if (exit === 'sweepStop') {
            // Stop keeps the computed points and the last cycle of the running ones, in the order of the frequencies.
            started.forEach((w, i) => w.onmessage({data: {type: 'sweepStart', ...point(i, i + 1)}}));
            started[2].onmessage({data: {type: 'sweepPoint', result: at(3), ...point(2, 3)}});
            assert.deepEqual(started.map(w => w.points), [[0], [1], [2, 3]]);
            started[2].onmessage({data: {type: 'sweepStart', ...point(3, 4)}});
            started[2].onmessage({data: {type: 'checkpoint', result: {...at(4), converged: false}, ...point(3, 4)}});
            started[1].onmessage({data: {type: 'checkpoint', result: {}, ...point(1, 2)}}); // unreadable: left out
            started[0].onmessage({data: {type: 'sweepError', message: 'Failed calculation', ...point(0, 1)}});
            a.cancelSimulation();
            assert.match(e('status').textContent, /^Stopped by user\. Failed before: 1 Hz \(reasons in the log\)\./);
            assert.deepEqual(Array.from(a.sweepResult.results, r => [r.frequency, r.converged]), [[3, true], [4, false]]);
            assert.equal(e('badge').textContent, 'SWEEP STOPPED');
          } else if (exit === 'pagehide') context.windowListeners.pagehide.forEach(fn => fn());
          else if (exit === 'sweepError') {
            // A failed frequency does not end the others.
            started[0].onmessage({data: {type: 'sweepError', message: 'Failed calculation', ...point(0, 1)}}); assert(a.busy);
            assert.equal(e('status').textContent, 'Frequency 1/2 · 1 Hz failed: Failed calculation'); // at once, for the log and for a sweep that is stopped
            started[1].onmessage({data: {type: 'sweepPoint', result: at(2), ...point(1, 2)}});
            assert.deepEqual([e('badge').textContent, a.sweepResult.status, a.sweepResult.results.map(r => r.frequency).join()], ['ERROR', 'stopped', '2']);
            assert(/1 of 2 frequencies \(1 Hz\)\. Failed calculation/.test(e('status').textContent));
          } else if (exit === 'sweepErrors') {
            // The final text replaces that of the last failure at once: the log gets it directly.
            const lines = []; a.log = (level, cat, text) => lines.push([level, cat, text]);
            started[1].onmessage({data: {type: 'sweepError', message: 'Second reason.', ...point(1, 2)}}); assert.equal(lines.length, 0);
            started[0].onmessage({data: {type: 'sweepError', message: 'First reason.', ...point(0, 1)}});
            assert.deepEqual(lines, [['error', 'run', 'Frequency 1/2 · 1 Hz failed: First reason.']]);
            assert(e('status').textContent.startsWith('Calculation failed: 2 of 2 frequencies (1, 2 Hz). 1 Hz: First reason. The log has the other reasons.'), e('status').textContent);
          }
          else worker.onmessage({data: {type: 'error', message: 'Failed calculation'}});
        }
        assert(!a.busy && !a.worker && a.clock === null, exit);
        assert(!Object.hasOwn(context.document.documentElement.dataset, 'calculating') && regions.every(r => !r.inert) && e('cancel').hidden, exit);
        assert(started.every(w => w.terminated), exit);
        if (worker) { const badge = e('badge').textContent; worker.onmessage({data: {type: 'error', message: 'Late message'}}); assert.equal(e('badge').textContent, badge); }
      } finally { if (a.busy || a.worker) a.endCalculation(); }
    }
  });
  await check('Run locks the page before the model is checked; Stop and errors in between leave no trace', async () => {
    const settle = () => new Promise(resolve => setTimeout(resolve, TE.defaults.interface.busyPaintMs + 30));
    const start = () => {
      const {app: a, context, el: e} = appContext({preset: 'layers'}); let checks = 0, workers = 0;
      a.applyGeometry = () => { checks++; return a.config; };
      context.Worker = class extends EventTarget { constructor() { super(); workers++; } postMessage() {} terminate() {} };
      a.startSimulation(); a.startSimulation();
      const busy = () => a.busy && Object.hasOwn(context.document.documentElement.dataset, 'calculating') && !e('cancel').hidden;
      assert(busy() && checks === 0 && workers === 0);
      return {a, e, context, busy, counts: () => [checks, workers]};
    };
    const normal = start(); await settle();
    assert(normal.busy()); assert.deepEqual(normal.counts(), [1, 1]); // the second click did nothing
    normal.a.cancelSimulation(); assert(!normal.busy() && !normal.a.worker && normal.a.clock === null);
    const stopped = start(), kept = structuredClone(dc); stopped.a.result = kept; stopped.a.inputsChanged = true;
    stopped.a.cancelSimulation(); await settle();
    assert(!stopped.busy() && stopped.a.starting === null); assert.deepEqual(stopped.counts(), [0, 0]);
    assert(stopped.a.result === kept && stopped.a.inputsChanged, 'Results and pending edits are untouched');
    assert.match(stopped.e('status').textContent, /before the calculation started/);
    const left = start(); left.context.windowListeners.pagehide.forEach(fn => fn()); await settle();
    assert(!left.busy()); assert.deepEqual(left.counts(), [0, 0]);
    const invalid = start(); invalid.a.applyGeometry = () => { throw new Error('Invalid mesh'); }; await settle();
    assert(!invalid.busy() && !invalid.a.busy); assert.deepEqual(invalid.counts(), [0, 0]);
    assert.equal(invalid.e('badge').textContent, 'ERROR'); assert.equal(invalid.e('status').textContent, 'Invalid mesh');
  });
  await check('Only successful mesh applications enter the project history', () => {
    const {app: a} = appContext(), entries = [];
    a.history = (...entry) => entries.push(entry); a.dirty = noop;
    a.applyGeometry = () => { a.config = model(); };
    a.applyMesh(); assert.equal(entries.length, 1); assert(entries[0][1].includes('4 × 1'));
    a.applyGeometry = () => { throw new Error('Invalid mesh'); };
    a.applyMesh(); assert.equal(entries.length, 1);
  });
  await check('A pending material load cannot change the model or run status during calculation', async () => {
    for (const kind of ['library', 'file']) {
      const {app: a, el: e} = appContext();
      let resolve;
      const loaded = new Promise(done => { resolve = done; }), before = JSON.stringify(a.config);
      let pending;
      if (kind === 'library') {
        a.libraryRecord = () => loaded; e('presetMaterial').value = 'Copper.json';
        pending = e('presetMaterial').onchange();
      } else {
        e('materialFiles').files = [{size: 100, text: () => loaded}];
        pending = a.importMaterialJson();
      }
      a.busy = true; a.worker = {}; e('badge').textContent = 'COMPUTING'; e('status').textContent = 'Running';
      resolve(kind === 'library' ? {material: model().materials[0]} : JSON.stringify(model().materials[0]));
      await pending;
      assert.equal(JSON.stringify(a.config), before, kind);
      assert.equal(e('badge').textContent, 'COMPUTING', kind); assert.equal(e('status').textContent, 'Running', kind);
    }
  });
  await check('Sweep mode hides the entire single-frequency tooltip wrapper, and presets reset sticky Bode impedance', async () => {
    const {app: a, el: e, makeEl} = appContext({preset: 'layers', bodeQuantity: 'terminalVoltage', bodeRepresentation: 'polar'});
    const wrap = makeEl('', 'DIV'); wrap.className = 'field-with-tip';
    wrap.appendChild(e('singleFrequencyLabel'));
    e('excitationMode').value = 'sweep'; a.modes();
    assert.equal(wrap.hidden, true); assert.equal(e('singleFrequencyLabel').hidden, true);
    e('excitationMode').value = 'periodic'; a.modes();
    assert.equal(wrap.hidden, false); assert.equal(e('singleFrequencyLabel').hidden, false);
    e('preset').value = 'rc'; await a.loadPreset();
    assert.equal(e('bodeQuantity').value, 'impedance'); assert.equal(e('bodeRepresentation').value, 'complex');
    e('preset').value = 'joule'; await a.loadPreset();
    assert.equal(e('bodeQuantity').value, 'terminalVoltage'); assert.equal(e('bodeRepresentation').value, 'polar');
    // Open-circuit sweeps also disable impedance and fall back to terminalVoltage.
    const impOpt = {disabled: false, title: ''}, hallOpt = {disabled: false, title: ''};
    e('bodeQuantity').querySelector = s => s.includes('impedance') ? impOpt : hallOpt;
    e('bodeQuantity').value = 'impedance'; e('bodeFloor').value = '1E-12';
    const oc = model(true); oc.electrical.kind = 'open_circuit'; oc.thermal.left = {kind: 'temperature', value: {bias: 300, amplitude: 5, phase: 0}};
    a.sweepResult = {config: {...oc, sweep: {enabled: true, min: 1, max: 2, points: 2, spacing: 'log'}}, frequencies: [1], results: [TE.runModel(oc)], status: 'complete'};
    a.drawBode();
    assert.equal(impOpt.disabled, true); assert.equal(e('bodeQuantity').value, 'terminalVoltage');
  });
  await check('Session log and project history distinguish runs from UI errors, debounce typing, and record imports/saves accurately', async () => {
    const flush = () => new Promise(resolve => queueMicrotask(resolve));
    const {context, app: a, el: e, makeEl} = appContext({preset: 'layers'});
    const historyTexts = () => e('historyList').children.map(li => `${li.children[1].textContent}: ${li.children[2].textContent}`);
    const logItems = () => e('logList').children.map(li => ({cls: li.className, msg: li.children[2].textContent}));
    e('elapsed').textContent = '1.8 s';
    // Non-run notice errors must NOT record a bogus Run entry with stale elapsed time.
    a.notice('Import failed', true); await flush();
    assert(!historyTexts().some(t => t.startsWith('Run:')), 'Non-run error recorded as Run: ' + historyTexts().join(' | '));
    // Actual COMPUTING -> CONVERGED run DOES record Run with elapsed time.
    e('badge').className = ''; e('badge').textContent = 'COMPUTING'; await flush();
    e('badge').textContent = 'CONVERGED'; await flush();
    assert(historyTexts().includes('Run: CONVERGED · 1.8 s'));
    // Failed ZIP export logs as lv-error even while badge remains CONVERGED.
    e('status').textContent = 'Project save failed: Disk full'; await flush();
    assert.equal(logItems().at(-1).cls, 'lv-error');
    // Mid-sweep unconverged point logs as lv-warn while badge is COMPUTING; browsing a point does not inflate warnings.
    e('badge').className = ''; e('badge').textContent = 'COMPUTING'; a.worker = {}; await flush();
    const beforeWarn = Number(e('logCount').textContent || 0);
    e('status').textContent = 'Frequency 1/2 · 1 Hz did not converge in 20 cycles. Kept as unconverged (excluded from Bode); continuing.'; await flush();
    assert.equal(logItems().at(-1).cls, 'lv-warn');
    assert.equal(Number(e('logCount').textContent), beforeWarn + 1);
    a.worker = null; e('badge').textContent = 'SWEEP COMPLETE'; await flush();
    const afterSweepWarn = Number(e('logCount').textContent);
    e('status').textContent = 'Sweep map / report: 1 Hz · unconverged, excluded from Bode'; await flush();
    assert.equal(Number(e('logCount').textContent), afterSweepWarn);
    // Typing in a focused <input> debounces validation logging until commit; transient invalid keystrokes fixed before commit log nothing.
    const numInput = makeEl('lx', 'INPUT'); numInput.type = 'number'; context.document.activeElement = numInput;
    const box = e('validationSummary');
    const li1 = makeEl('', 'LI'); li1.textContent = 'lx — must be positive';
    box.querySelectorAll = s => s === 'li' ? [li1] : [];
    const countBeforeTyping = Number(e('logCount').textContent);
    box.hidden = false; box.innerHTML = '<ul><li>1</li></ul>'; await flush();
    box.innerHTML = '<ul><li>2</li></ul>'; await flush();
    assert.equal(Number(e('logCount').textContent), countBeforeTyping, 'Keystrokes logged prematurely before commit');
    box.hidden = true; box.innerHTML = ''; await flush();
    context.document.listeners.change({target: numInput});
    assert.equal(Number(e('logCount').textContent), countBeforeTyping, 'Transient fixed input logged a false error');
    // Committed invalid value logs exactly once on change.
    box.hidden = false; box.innerHTML = '<ul><li>bad</li></ul>'; await flush();
    context.document.listeners.change({target: numInput});
    assert.equal(Number(e('logCount').textContent), countBeforeTyping + 1);
    context.document.activeElement = null;
    // Model-only project import and consecutive identical-badge project imports all enter Project history.
    const modelZip = await context.TE.zipFiles([{name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: context.TE.projectVersion, kind: 'model'})},
      {name: 'model.json', data: JSON.stringify(model())}]);
    e('projectFile').files = [modelZip]; await a.importProject();
    assert(historyTexts().includes('Import: PROJECT · MODEL ONLY'));
    const singleFiles = await context.TE.completeResultsFiles(dc, {probe: 0});
    singleFiles.push({name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: context.TE.projectVersion, kind: 'single', selectedIndex: 0, view: {field: 'temperature', harmonic: 0, representation: 'amplitude', arrows: false, profileField: 'temperature', terminalTrace: 'voltage', timeFraction: 0, probe: 0, plane: 'xy', section: 0}, bodeOptions: null})});
    const mEntry = singleFiles.find(f => f.name === 'manifest.json');
    if (mEntry) { const d = JSON.parse(mEntry.data); d.files.push('project.json'); mEntry.data = JSON.stringify(d); }
    const resZip = await context.TE.zipFiles(singleFiles);
    e('projectFile').files = [resZip]; await a.importProject();
    e('projectFile').files = [resZip]; await a.importProject();
    assert.equal(historyTexts().filter(t => t === 'Import: PROJECT · CONVERGED').length, 2);
    // Electrode edits name which electrode was edited; thermal-AC runs with DC electrical drive log AC single frequency.
    const settingsEl = makeEl('', 'FIELDSET'); settingsEl.className = 'settings';
    const elec = makeEl('', 'DIV'); elec.className = 'electrode';
    const h3 = makeEl('', 'H3'); h3.textContent = 'SOURCE ELECTRODE';
    elec.querySelector = s => s === 'h3' ? h3 : null;
    const startLabel = makeEl('', 'LABEL'); startLabel.textContent = 'Range start';
    const startInput = makeEl('sourceStart', 'INPUT'); startInput.value = '25';
    settingsEl.appendChild(elec); elec.appendChild(startLabel); startLabel.appendChild(startInput);
    context.document.listeners.change({target: startInput});
    assert(historyTexts().some(t => t.includes('source electrode · Range start = 25')));
    e('excitationMode').value = 'steady'; a.config.mode = 'periodic'; e('frequency').value = '5'; e('samples').value = '64';
    e('status').textContent = 'Solving coupled 3D transport…'; await flush();
    assert(logItems().some(x => x.msg.includes('Run started: AC single frequency 5 Hz, 64 steps/period')));
  });
  await check('Recoverable errors do not taint later sweep selection or successful save messages', async () => {
    const {app: a, el: e} = appContext(), flush = () => new Promise(resolve => queueMicrotask(resolve));
    a.result = structuredClone(ac); a.config = a.result.config;
    a.sweepResult = {config: a.config, results: [a.result], frequencies: [ac.frequency], status: 'complete'};
    a.notice('Project import failed: test', true); await flush();
    const count = Number(e('logCount').textContent);
    a.selectSweepPoint(0); await flush();
    assert.equal(e('badge').textContent, 'SWEEP COMPLETE'); assert.equal(e('badge').className, '');
    assert.equal(Number(e('logCount').textContent), count);
    assert.equal(e('logList').children.at(-1).className, 'lv-info');
    a.sweepResult.status = 'stopped'; a.notice('Bad material JSON', true); a.selectSweepPoint(0); await flush();
    assert.equal(e('badge').textContent, 'SWEEP STOPPED'); assert.equal(e('badge').className, 'warning');
    a.inputsChanged = true; a.notice('Bad material JSON again', true); a.selectSweepPoint(0);
    assert.equal(e('badge').textContent, 'INPUTS CHANGED'); assert.equal(e('badge').className, '');
    a.sweepResult = null; a.inputsChanged = false; a.result.converged = false;
    a.notice('Bad project ZIP', true); a.clearNoticeError();
    assert.equal(e('badge').textContent, 'UNCONVERGED'); assert.equal(e('badge').className, 'warning');
    a.notice('Bad project ZIP again', true); await flush();
    e('status').textContent = 'Project saved with its results.'; await flush();
    assert.equal(e('logList').children.at(-1).className, 'lv-ok', 'Success classification is independent of a stale badge');
  });
  await check('Thin-strip Hall probe labels remain separate in canvas and exported SVG', () => {
    const c = app.jouleContactsConfig();
    const labels = [], recorder = {save: noop, restore: noop, fillRect: noop, strokeRect: noop, strokeText: noop,
      fillText(...args) { labels.push({args, align: this.textAlign}); }};
    app.hallMarkers({ctx: recorder, left: 50, top: 20, w: 400, h: 20}, c);
    assert.deepEqual(labels.map(x => x.align), ['right', 'left']);
    assert(labels[0].args[1] < labels[1].args[1]);
    const html = TE.resultReport(TE.runModel(c)).html;
    const plus = html.match(/<text x="([^"]+)" y="([^"]+)"[^>]*text-anchor="([^"]+)"[^>]*>P\+<\/text>/),
      minus = html.match(/<text x="([^"]+)" y="([^"]+)"[^>]*text-anchor="([^"]+)"[^>]*>P−<\/text>/);
    assert(plus && minus); assert.equal(plus[3], 'end'); assert.equal(minus[3], 'start');
    assert(Number(plus[1]) < Number(minus[1]), 'Exported labels extend away from each other even at the same height');
  });
  await check('Canvas clearing resets sub-1 DPR transforms; Hall markers use contrast halos; extreme aspect ratios clamp cleanly', () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'});
    context.devicePixelRatio = 0.5;
    const calls = [];
    for (const id of ['resultCanvas', 'profileCanvas', 'geometryCanvas']) {
      const c = e(id);
      c.clientWidth = 700; c.clientHeight = 400;
      c.getContext = () => new Proxy({}, {
        get: (_, k) => k === 'measureText' ? () => ({width: 12}) : (...args) => calls.push([id, k, args]),
        set: (_, k, v) => (calls.push([id, 'set:' + k, v]), true)
      });
    }
    const slim = {...model(), lx: .01, ly: 1e-5, electrical: {...model().electrical, value: {bias: 1e-4, amplitude: 0, phase: 0}}}; // 1000:1 thin-film cross section
    const f = a.canvasFrame('resultCanvas', slim);
    assert(f.h >= 20 && f.w > 500, `Expected clamped height >= 20, got ${f.h}`);
    const rcTexts = calls.filter(([id, k]) => id === 'resultCanvas' && k === 'fillText').map(([, , [t]]) => t);
    assert(rcTexts.some(t => t.includes('display aspect scaled')));
    // Only 2 y-axis ticks (0 and ly) plus 2 x/y titles + x ticks: no 5 stacked y-ticks.
    assert(rcTexts.length <= 9, 'Expected intermediate y-ticks omitted on thin strip, got ' + rcTexts.length);
    calls.length = 0;
    a.clearResults('Cleared');
    for (const id of ['resultCanvas', 'profileCanvas']) {
      const idxTransform = calls.findIndex(([cid, k, args]) => cid === id && k === 'setTransform' && args.join(',') === '1,0,0,1,0,0');
      const idxClear = calls.findIndex(([cid, k, args]) => cid === id && k === 'clearRect' && args[2] === e(id).width && args[3] === e(id).height);
      assert(idxTransform >= 0 && idxClear > idxTransform, `clearResults must reset transform before clearRect on ${id}`);
    }
    calls.length = 0;
    a.hallMarkers({ctx: e('geometryCanvas').getContext('2d'), left: 50, top: 20, w: 400, h: 200}, model());
    const strokes = calls.filter(([, k]) => k === 'strokeText').map(([, , [t]]) => t);
    const fills = calls.filter(([, k]) => k === 'fillText').map(([, , [t]]) => t);
    assert.deepEqual(strokes, ['P+', 'P−']); assert.deepEqual(fills, ['P+', 'P−']);
    // Exported SVG also applies a light halo stroke on P+/P− and clamps extreme aspect ratio.
    const slimRes = TE.runModel(slim), report = TE.resultReport(slimRes).html;
    assert(report.includes('paint-order="stroke">P+</text>') && report.includes('(aspect scaled)'));
  });
  await check('Solver speedups: banded LU tracks row upper bounds with pivoting and thermalSolve caches factorizations', () => {
    // Force row swaps across full bandwidth (zero diagonal on earlier rows) and verify exact dense residual.
    const mesh = new TE.VolumeMesh({nx: 5, ny: 4, lx: .005, ly: .004}), K = new Float64Array(16 * mesh.cells.length);
    let seed = 17; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    mesh.cells.forEach((_, c) => {
      for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) K[16 * c + 4 * p + q] = p === q ? (c % 2 === 0 ? 0 : .2) : 2.5 * (rnd() - .5);
    });
    const diag = Array.from({length: mesh.n}, (_, i) => i % 3 === 0 ? 0 : 1.5), fixed = new Map([[0, 2], [mesh.n - 1, -1]]);
    const rhs = Array.from({length: mesh.n}, () => 4 * (rnd() - .5));
    const x = TE.cellSystem(mesh, K, diag, fixed)(rhs, fixed);
    const Ax = diag.map((d, i) => d * x[i]);
    mesh.cells.forEach((cell, c) => { for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) Ax[cell.nodes[p]] += K[16 * c + 4 * p + q] * x[cell.nodes[q]]; });
    for (let i = 0; i < mesh.n; i++) {
      if (fixed.has(i)) assert.equal(x[i], fixed.get(i));
      else assert(Math.abs(Ax[i] - rhs[i]) < 1e-12, `Node ${i} residual ${Math.abs(Ax[i] - rhs[i])}`);
    }
    // Periodic magnetic run with Righi–Leduc and alpha = 0: thermalSolve reuses the cached factorization across Picard & BDF2 steps.
    const rl = model(true); rl.magneticField = 1;
    rl.materials[0] = {...rl.materials[0], righiLeduc: .02, hall: -1e-4};
    let factorizations = 0; const origCellSystem = TE.cellSystem;
    TE.cellSystem = (...args) => { factorizations++; return origCellSystem(...args); };
    let r;
    try { r = TE.runModel(rl); } finally { TE.cellSystem = origCellSystem; }
    // One electrical and one thermal for the steady state at the start, one electrical and two thermal (backward Euler for the first
    // step, BDF2 for the others) for all cycles.
    assert(r.converged && factorizations <= 5, `${factorizations} factorizations`);
    assert(Math.abs(r.diagnostics.cycleEnergyResidualWatts) < 1e-5 * r.diagnostics.cycleMeanPowerWatts);
  });
  await check('Shell interactions: dialog backdrop close, layered Escape dismissal, tab tip closure and URL deep-link startup', () => {
    const {context, app: a, el: e, makeEl} = appContext({preset: 'layers'}, {search: '?tab=solver'});
    // Backdrop click on #shortcutHelp closes it; click on inner dialog child keeps it open.
    const help = e('shortcutHelp'), inner = makeEl('', 'DIV'); help.appendChild(inner);
    help.showModal(); assert.equal(help.open, true);
    help.listeners.click({target: inner}); assert.equal(help.open, true);
    help.listeners.click({target: help}); assert.equal(help.open, false);
    // Layered Escape: open #logDrawer + #exportMenu; first Escape closes #exportMenu only, second closes #logDrawer and focuses #logToggle.
    const drawer = e('logDrawer'), menu = e('exportMenu');
    drawer.hidden = false; menu.hidden = false; menu.contains = () => false;
    let toggleFocused = 0; e('logToggle').focus = () => toggleFocused++;
    const makeKey = key => { const ev = {key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }}; return ev; };
    context.document.listeners.keydown(makeKey('Escape'));
    assert.equal(menu.hidden, true); assert.equal(drawer.hidden, false);
    context.document.listeners.keydown(makeKey('Escape'));
    assert.equal(drawer.hidden, true); assert.equal(toggleFocused, 1);
  });
  await check('Probe noise reads zero, the second-law text matches the library, one cache tag, run messages logged as runs', async () => {
    // Probes at the same potential: the difference is solver rounding and reads 0, on the page and in the report.
    const flat = TE.runModel(TE.defaultModel()), four = TE.fourTerminal(flat);
    assert(Math.abs(TE.hallVoltage(flat).value) < four.floor && four.voltage === 0 && four.resistance === 0);
    assert(TE.resultReport(flat).html.includes('<td>Voltage probes ΔV = V(P+) − V(P−) (V)</td><td>0</td>'));
    const open = TE.defaultModel(); open.electrical.kind = 'open_circuit';
    assert.equal(TE.fourTerminal(TE.runModel(open)).resistance, null);
    // A real difference is untouched, with or without field.
    const hallBar = TE.defaultModel();
    hallBar.materials = hallBar.materials.map(m => ({...m, hall: 1e-6})); hallBar.magneticField = 1;
    const hr = TE.runModel(hallBar);
    assert.equal(TE.fourTerminal(hr).voltage, TE.hallVoltage(hr).value);
    assert(TE.fourTerminal(hr).voltage !== 0);
    // README: no library material reaches the second-law limit within 10 T, the largest field, at 300 K.
    const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8'), merits = {};
    for (const file of JSON.parse(fs.readFileSync(path.join(root, 'lib', 'index.json'), 'utf8')).files) {
      const m = JSON.parse(fs.readFileSync(path.join(root, 'lib', file), 'utf8')).material;
      merits[file] = TE.ettingshausenMerit(1 / m.sigma, m.k, m, 300, TE.defaults.limits.magneticField);
      assert(merits[file] < 1, file);
    }
    assert(readme.includes('No library material comes near it: at 10 T and 300 K the largest value is 0.009, for bismuth'));
    assert.equal(Math.max(...Object.values(merits)), merits['Bismuth.json']); assert.equal(merits['Bismuth.json'].toFixed(3), '0.009');
    // One version tag on every script and stylesheet, the same as the README example and the About box.
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), tags = new Set(html.match(/\?v=[\d.]+/g));
    assert.equal(tags.size, 1);
    const version = [...tags][0].slice(3);
    assert(readme.includes(`assets/core.js?v=${version}`) && html.includes(`TE_Lab · v ${version}<`));
    // The built-in copies named in lib/README are the ones the application carries.
    const libReadme = fs.readFileSync(path.join(root, 'lib', 'README.md'), 'utf8');
    for (const file of Object.keys(app.libraryCopies)) assert(libReadme.includes('`' + file.replace('.json', '') + '`'), file);
    assert(libReadme.includes(`the ${['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][Object.keys(app.libraryCopies).length]} library materials`));
    // Run outcomes that mention a saved cycle or an export are run lines, not project lines.
    const {app: a, el: e} = appContext({preset: 'layers'});
    const logged = async text => {
      e('logList').children.length = 0; e('status').textContent = text;
      await new Promise(resolve => setTimeout(resolve, 0));
      return e('logList').children.at(-1)?.children[1].textContent;
    };
    assert.equal(await logged('Stopped by user. Showing the latest saved complete cycle of this run; harmonics are provisional.'), 'run');
    assert.equal(await logged('Calculation failed: x. Showing the latest saved complete cycle of this run; harmonics are provisional.'), 'run');
    assert.equal(await logged('Project saved with its results. Import project reopens it without recalculation.'), 'project');
    assert.equal(await logged('Sweep map / report: 2 Hz · converged · inputs changed since this sweep; run again to export.'), 'status');
    // The workflow rail names the solver that will run, not the selector.
    const shell = fs.readFileSync(path.join(root, 'assets', 'ui-shell.js'), 'utf8');
    assert(shell.includes("[val('mode')]") && !shell.includes("steady: 'DC'}[val('excitationMode')]"));
    // Card fields are reported by model path, never by a generated tooltip id.
    assert(fs.readFileSync(path.join(root, 'assets', 'ui-model.js'), 'utf8').includes('path: fieldPath(e)'));
    void a;
  });
  await check('Lazy check messages, report noise phases, one sweep validation, final second-law error, one copper', async () => {
    // Range and material checks keep their messages, now built only on failure.
    assert.throws(() => TE.checkRange(2e6, 'voltage'), /voltage is outside the application operating range \(absolute limit 1000000 SI units\)/);
    assert.throws(() => TE.checkRange(.5, 'temperature'), /temperature is outside the application operating range \(1–2000 K\)/);
    assert.equal(TE.checkRange(-3, 'current'), -3);
    const bad = new TE.ThermoelectricMaterial({name: 'Q', rho: 1, Cp: 1, k: 1, sigma: -1, alpha: NaN});
    assert.throws(() => bad.electricalConductivity(300), /^Error: Q: sigma must be positive; its temperature law gives -1\.00 at 300\.0 K\.$/);
    assert.throws(() => bad.seebeck(300), /^Error: Q: alpha must be finite\.$/);
    assert.throws(() => TE.finite(Infinity, 'X'), /^Error: X must be finite\.$/);
    // Report: a harmonic below 1E-9 of the largest one of its quantity is noise, so its phase is blank (as on the page).
    const r = TE.runModel(model(true));
    r.harmonics.terminalVoltage[2] = {re: 1e-14, im: 1e-14};
    const html = TE.resultReport(r).html;
    assert(html.includes('<tr><td>2</td><td>4</td><td>1.41421e-14</td><td>—</td><td>1e-14</td><td>1e-14</td></tr>'), 'noise phase blank');
    assert(/<tr><td>1<\/td><td>2<\/td><td>[^<]+<\/td><td>-?\d/.test(html), 'real 1ω phase shown');
    // A sweep validates the model once, then only the time step of each frequency.
    const sweep = {...model(true), sweep: {enabled: true, min: 1, max: 100, points: 50, spacing: 'log'}}, validate = TE.validateConfig;
    let calls = 0;
    TE.validateConfig = c => (calls++, validate(c));
    try { assert.equal(TE.validateSweep(sweep).length, 50); } finally { TE.validateConfig = validate; }
    assert.equal(calls, 1);
    assert.throws(() => TE.validateSweep({...sweep, sweep: {...sweep.sweep, max: 1e307, points: 2}}),
      e => e.validationIssues?.[0]?.path === 'frequency' && /unrepresentable time step/.test(e.message));
    // A state past the second-law limit is rejected at once: following the block in time would lead there again.
    const flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
    const cooler = {...TE.defaultModel(), description: undefined, mode: 'steady', nx: 16, ny: 16, lx: 4e-3, ly: 1.6e-3, depth: 1e-3, magneticField: 1,
      materials: [{name: 'E', color: '#73d8d0', rho: 7700, Cp: 150, k: 1.5, sigma: 1e5, alpha: 0, beta: 0, alphaSlope: 0, hall: 0, nernst: 2e-4, righiLeduc: 0, magnetoresistance: 0}],
      materialMap: Array(256).fill(0), thermal: {left: flux(), right: flux(), top: flux(), bottom: {kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}},
      electrical: {kind: 'current', value: {bias: 2, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]}};
    const solver = TE.solverFromConfig(cooler), picard = solver.picard;
    let attempts = 0;
    solver.picard = function (...args) { attempts++; return picard.apply(this, args); };
    assert.throws(() => solver.solveSteady(), /Ettingshausen figure of merit .* ≥ 1/);
    assert.equal(attempts, 1);
    // The tightened conjugate-gradient tolerance stops above the rounding level.
    const core = fs.readFileSync(path.join(root, 'assets', 'core.js'), 'utf8');
    assert(core.includes('linearRtol = Math.max(linearRtol / SOLVER.linear.tighteningFactor, SOLVER.linear.tightestTolerance)'));
    assert.equal(TE.defaults.solver.linear.tightestTolerance, 2e-14);
    // Time steps solve for the change of T: a copper block of 10 mm at 100 Hz stores 230 W/K per node and step.
    const insulated = {kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0}, cooledFace = {kind: 'convection', value: {bias: 300, amplitude: 0, phase: 0}, h: 10};
    const block = (size, nx, frequency, amplitude, material, thermal) => ({...TE.defaultModel(), mode: 'periodic', nx, ny: 4, lx: size, ly: size, depth: size, samples: 64, frequency,
      materials: [{name: 'x', color: '#73d8d0', alpha: 0, beta: 0, alphaSlope: 0, ...material}], materialMap: Array(nx * 4).fill(0), thermal: {back: insulated, front: insulated, ...thermal},
      electrical: {...TE.defaultModel().electrical, kind: 'current', value: {bias: 0, amplitude, phase: 0}}});
    const thick = TE.runModel(block(1e-2, 8, 100, 30, {rho: 8960, Cp: 385, k: 401, sigma: 5.96e7}, {left: {kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}, right: insulated, top: insulated, bottom: insulated}));
    assert(thick.converged && thick.diagnostics.heatResidualNormalized < .1, `${thick.diagnostics.heatResidualNormalized}`);
    // A weakly cooled block at 1 kHz: without temperature-dependent properties its mean rise is that of the RMS current.
    const weak = block(1e-3, 6, 1000, .1, {rho: 7900, Cp: 477, k: 14.9, sigma: 1.389e6}, Object.fromEntries(['left', 'right', 'top', 'bottom'].map(side => [side, cooledFace]))), mean = TE.runModel(weak),
      rms = TE.runModel({...weak, mode: 'steady', electrical: {...weak.electrical, value: {bias: .1 / Math.SQRT2, amplitude: 0, phase: 0}}});
    mean.harmonics.temperature[0].forEach((z, i) => assert(Math.abs(z.re - rms.temperature[i]) < 1e-5 * (rms.temperature[i] - 300), `mean rise ${z.re - 300} K, ${rms.temperature[i] - 300} K at the RMS current`));
    // A worker failure without a message still explains itself.
    assert(fs.readFileSync(path.join(root, 'assets', 'ui-worker.js'), 'utf8').includes("'Worker error: ' + (e?.message || "));
    // Built-in examples are validated before they replace the model.
    const {app: a, el: e, context} = appContext({preset: 'layers'}), before = a.config, assertValid = context.TE.assertValidConfig;
    context.TE.assertValidConfig = () => { throw new Error('rejected'); };
    try { e('preset').value = 'spreading'; await a.loadPreset(); } finally { context.TE.assertValidConfig = assertValid; }
    assert.equal(a.config, before); assert.equal(e('badge').textContent, 'ERROR'); assert.match(e('status').textContent, /Could not load the example: rejected/);
    // One copper: the startup and Joule examples use the lib/Copper.json values.
    const copper = app.parseMaterialJson(fs.readFileSync(path.join(root, 'lib', 'Copper.json'), 'utf8')),
      keys = ['name', 'rho', 'Cp', 'k', 'sigma', 'alpha', 'beta', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance', 'color'];
    for (const key of keys) assert.equal(TE.libraryCopper[key], copper[key], key);
    assert.deepEqual(TE.defaultModel().materials[0], {...TE.libraryCopper});
    assert.deepEqual(app.jouleContactsConfig().materials[1], {...TE.libraryCopper});
    assert.equal(app.libraryCopies['Copper.json'][1], TE.libraryCopper);
    // Documentation: report precision.
    assert(fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes('projects and CSV files keep full precision, and report tables show 6 significant digits'));
  });
  await check('Long strips, reproducible checkpoints, key walk on import, one range check per result, extrapolation windows', async () => {
    // A strip longer than the former fixed limit of 4000 conjugate-gradient iterations solves, to rounding.
    const strip = model(); Object.assign(strip, {nx: 4500, ny: 1, lx: .045, ly: 1e-5, materialMap: Array(4500).fill(0)});
    strip.electrical.value.bias = 1e-3;
    const long = TE.runModel(strip), expected = 1e-3 * .045 / (1e5 * 1e-5 * 1e-3);
    assert(Math.abs(long.terminalVoltage / expected - 1) < 1e-10, `strip voltage ${long.terminalVoltage}`);
    // Running out of iterations is reported as such, and the insulator is named only as the likely cause.
    const solver = TE.solverFromConfig(model()), T = solver.initial(), p = solver.properties(T).p, zero = Array(solver.mesh.n).fill(0);
    let limit;
    try { TE.graphSolve(solver.mesh, p.g, zero, zero, new Map([[0, 1], [5, 1], [4, 0], [9, 0]]), {maxIter: 1}); } catch (e) { limit = e; }
    assert(limit?.iterationLimit && /in 1 iterations/.test(limit.message), String(limit?.message));
    assert.match(TE.electricalSolveError(limit).message, /^Electrical solve failed .*ran out of iterations.*likely cause/);
    assert.doesNotMatch(TE.electricalSolveError(limit).message, /Move the electrode/);
    assert.match(TE.electricalSolveError(new Error('x')).message, /Move the electrode onto a conductor/);
    for (const [flag, advice] of [['field', /irregular mixtures.*fewer elements/], ['unresolved', /too much for double precision.*One layer, or thicker ones/]]) {
      const text = TE.electricalSolveError(Object.assign(new Error('x'), {iterationLimit: flag === 'field', [flag]: true})).message;
      assert.match(text, advice); assert.doesNotMatch(text, /Move the electrode|likely cause/);
    }
    // Checkpoints follow the wall clock: taking them must not change the run by a single bit.
    const leg = TE.defaultModel(); Object.assign(leg, {mode: 'periodic', nx: 12, ny: 2, frequency: .5, samples: 64, maxPeriods: 40,
      materialMap: Array.from({length: 24}, (_, i) => i % 12 < 2 || i % 12 >= 10 ? 0 : 1)});
    leg.electrical.value = {bias: 0, amplitude: 1, phase: 0};
    const eager = structuredClone(TE.defaults); eager.solver.periodic.checkpointCostRatio = 0;
    const core = TE.createCore(eager, TE.compiledKernel);
    const periodic = options => core.solverFromConfig(leg).solvePeriodic(.5, {samples: 64, maxPeriods: 40, ...options});
    let saved = 0;
    const quiet = periodic({}), watched = periodic({onCheckpoint: () => { saved++; }, checkpointEvery: 1, checkpointIntervalMs: 0});
    assert(saved >= 2 && quiet.converged && watched.converged, `${saved} checkpoints`);
    assert.deepEqual(watched.temperature, quiet.temperature); assert.deepEqual(watched.harmonics, quiet.harmonics);
    // The same on a mesh whose solves use multigrid, in the kernel and in JavaScript: a checkpoint in every cycle against
    // the final one only.
    const fine = {...leg, nx: 30, ny: 30, materialMap: Array.from({length: 900}, (_, i) => i % 30 < 5 || i % 30 >= 25 ? 0 : 1)};
    const lastCheckpoint = (kernel, limits) => {
      const settings = structuredClone(TE.defaults); Object.assign(settings.solver.periodic, limits); settings.solver.linear.multigrid.jacobiIterations = 5;
      let last, count = 0;
      assert.throws(() => TE.createCore(settings, kernel).solverFromConfig(fine).solvePeriodic(2, {samples: 32, maxPeriods: 4, onCheckpoint: c => { last = c; count++; }}), e => e.unconverged);
      return {last, count};
    };
    for (const kernel of [TE.compiledKernel, null]) {
      const every = lastCheckpoint(kernel, {checkpointEveryCycles: 1, checkpointIntervalMs: 0, checkpointCostRatio: 0}), few = lastCheckpoint(kernel, {checkpointEveryCycles: 99, checkpointIntervalMs: 1e9});
      assert(every.count > few.count, `${every.count} and ${few.count} checkpoints`);
      assert.deepEqual(few.last.temperature, every.last.temperature); assert.deepEqual(few.last.voltage, every.last.voltage);
    }
    // Unsafe property names are rejected at any depth, without a JSON.parse reviver.
    for (const data of ['{"materials":[{"prototype":1}]}', '{"a":{"b":[[{"constructor":{}}]]}}']) {
      await assert.rejects(() => TE.zipFiles([metadataFile(), {name: 'model.json', data}, {name: 'results.json', data: '{}'}]).then(TE.readProjectZip), /Unsafe JSON/);
    }
    assert(!fs.readFileSync(path.join(root, 'assets', 'project.js'), 'utf8').includes('JSON.parse(text.decode(bytes), '));
    // A result is range-checked once on the page, however often it is displayed; a rejected one is never remembered.
    const checkResult = TE.checkResult; let scans = 0;
    TE.checkResult = r => (scans++, checkResult(r));
    try {
      app.checkResult(dc); app.checkResult(dc); assert.equal(scans, 1);
      const bad = {...dc, temperature: dc.temperature.map(() => 5000)};
      assert.throws(() => app.checkResult(bad), /Result rejected/); assert.throws(() => app.checkResult(bad), /Result rejected/); assert.equal(scans, 3);
    } finally { TE.checkResult = checkResult; }
    // The extrapolation of the drift serves runs without a thermal anchor only.
    const extrapolation = TE.cycleExtrapolation; let drifts = 0;
    TE.cycleExtrapolation = states => (drifts++, extrapolation(states));
    try {
      TE.runModel(rc); assert.equal(drifts, 0);
      const adiabatic = model(true); adiabatic.maxPeriods = 10; for (const side of ['left', 'right', 'top', 'bottom']) adiabatic.thermal[side] = {kind: 'flux', value: 0};
      assert.throws(() => TE.runModel(adiabatic), /Periodic state not reached/);
      assert(drifts >= 1);
    } finally { TE.cycleExtrapolation = extrapolation; }
  });
  await check('Export cycleStartTime, warning badges, sweepReport scale note, chart margins, bare referenceTemperature, voltageFloor, Bode h, heatColor NaN, hallProbes validation, startup null guard', async () => {
    // 1. TE.resultReport and terminal.csv agree on the saved cycle start time.
    assert.equal(ac.cycleStartTime, (ac.periods - 1) / ac.frequency);
    assert(TE.resultReport(ac).html.includes(`Saved cycle start (s)</td><td>${ac.cycleStartTime}</td>`));
    assert(TE.resultReport(dc).html.includes('Saved cycle start (s)</td><td>0</td>'));
    const termCsv = await (await TE.completeResultsFiles(ac)).find(f => f.name === 'terminal.csv').data.text();
    assert.equal(Number(termCsv.split(/\r?\n/)[1].split(',')[2]), ac.cycleStartTime);
    // 2. retainResults, finishSweep and importProject style unconverged/stopped badges as warning.
    const {app: a, el: e} = appContext({preset: 'layers', bodeQuantity: 'terminalVoltage', bodeHarmonic: '1',
      bodeRepresentation: 'polar', bodeReference: 'time', bodeNormalization: 'raw', bodeScale: 'physical',
      bodeDb: '1', bodeX: '50', bodeY: '50', bodeFloor: '1e-12', bodeUnwrap: 'wrapped'});
    e('bodeQuantity').querySelector = () => ({});
    e('bodeReference').options = ['drive', 'time'].map(value => ({value}));
    a.checkpoint = structuredClone(ac); a.retainResults('Stopped by user.');
    assert.deepEqual([e('badge').textContent, e('badge').className], ['STOPPED · UNCONVERGED', 'warning']);
    a.activeSweep = {config: sweep.config, frequencies: [2, 4], results: [structuredClone(results[0])]};
    a.finishSweep('Stopped by user.', false);
    assert.deepEqual([e('badge').textContent, e('badge').className], ['SWEEP STOPPED', 'warning']);
    a.activeSweep = {config: sweep.config, frequencies: [2, 4], results: [structuredClone(results[0]), {...structuredClone(results[1]), converged: false}]};
    a.finishSweep('Sweep completed with 1 unconverged point(s).', true);
    assert.deepEqual([e('badge').textContent, e('badge').className], ['SWEEP COMPLETE', 'warning']);
    a.activeSweep = {config: sweep.config, frequencies: [2, 4], results: results.map(r => structuredClone(r))};
    a.finishSweep('Sweep completed.', true);
    assert.deepEqual([e('badge').textContent, e('badge').className], ['SWEEP COMPLETE', '']);
    const unconvAc = {...structuredClone(ac), converged: false, periodicError: 2};
    const unconvZip = await TE.zipFiles([...await TE.completeResultsFiles(unconvAc), {name: 'project.json', data: JSON.stringify({
      format: TE.projectFormat, version: TE.projectVersion, kind: 'single', selectedIndex: 0,
      view: {field: 'temperature', harmonic: 0, representation: 'amplitude', arrows: false, profileField: 'temperature', terminalTrace: 'voltage', timeFraction: 0, probe: 0, plane: 'xy', section: 0}, bodeOptions: null})}]);
    const origFiles = e('projectFile').files;
    try {
      e('projectFile').files = [unconvZip];
      await a.importProject();
      assert.deepEqual([e('badge').textContent, e('badge').className], ['PROJECT · UNCONVERGED', 'warning'], e('status').textContent);
    } finally { e('projectFile').files = origFiles; }
    // 3. sweepReport prints 'dB reference' only when scale === 'db'.
    const physHtml = app.sweepReport(sweep, results[0], {...bode, representation: 'polar', scale: 'physical'}).html;
    assert(physHtml.includes('Graphs use physical units.') && !physHtml.includes('dB reference'));
    const dbHtml = app.sweepReport(sweep, results[0], {...bode, representation: 'polar', scale: 'db', dbReference: 2}).html;
    assert(dbHtml.includes('Graphs use the dB scale (reference: 2 in module units).'));
    // 4. app.chart handles empty input, uses symmetric padding near 1e-9 relative spans, and widens L/R for long ticks.
    a.chart('probeChart', [], [], 'Empty');
    assert(e('probeChart').innerHTML.includes('No values to display.'));
    a.chart('probeChart', [0, 1], [300 - 1e-8, 300 + 1e-8], 'Flat');
    assert(!e('probeChart').innerHTML.includes('299.9999999'));
    a.chart('probeChart', [0, 333333], [300 - 1e-6, 300 + 1e-6], 'Temperature · K');
    const tinySvg = e('probeChart').innerHTML;
    assert(!tinySvg.includes('from 300 to 300') && /<text x="(\d+)" y="11"/.test(tinySvg));
    const leftMargin = Number(tinySvg.match(/<text x="(\d+)" y="11"/)[1]);
    assert(leftMargin > 68, `expected widened left margin for long tick, got ${leftMargin}`);
    // 5. parseMaterialJson checks the format of the wrapper, and referenceTemperature on both wrapped and bare objects.
    const baseMat = {...model().materials[0]};
    assert.equal(app.parseMaterialJson(JSON.stringify({...baseMat, referenceTemperature: 300})).name, baseMat.name);
    assert.throws(() => app.parseMaterialJson(JSON.stringify({...baseMat, referenceTemperature: 400})), /300 K/);
    const wrapped = extra => app.parseMaterialJson(JSON.stringify({format: 'TE_2D_material', version: 1, material: baseMat, ...extra}));
    assert.equal(wrapped({}).name, baseMat.name);
    for (const bad of [{referenceTemperature: 400}, {material: {...baseMat, referenceTemperature: 400}}]) assert.throws(() => wrapped(bad), /300 K/);
    for (const bad of [{format: undefined}, {format: 'TE_9_material'}, {version: undefined}, {version: 2}, {version: '1'}]) assert.throws(() => wrapped(bad), /Unsupported material file/);
    for (const bad of [{format: 'TE_9_material', version: 1}, {format: 'TE_2D_material', version: 2}, {version: 1}]) assert.throws(() => app.parseMaterialJson(JSON.stringify({...baseMat, ...bad})), /Unsupported material file/);
    for (const bad of [{material: null}, {material: undefined, ...baseMat}]) assert.throws(() => wrapped(bad), /Expected a material object/);
    // 6. terminalQuantities.voltageFloor blanks noise voltage harmonic phases in exportSpectrum and terminal_harmonics.csv.
    const noisyV = structuredClone(ac);
    noisyV.harmonics = structuredClone(ac.harmonics);
    noisyV.harmonics.terminalVoltage = [{re: 1, im: 0}, {re: 10, im: 0}, {re: 1e-13, im: 1e-13}, {re: 0, im: 0}];
    assert(TE.terminalQuantities(noisyV).voltageFloor > 1e-13);
    let specCsv; a.download = (name, data) => {specCsv = data;}; a.result = noisyV; a.exportSpectrum();
    assert.equal(specCsv.split('\n')[3].split(',')[3], '');
    const thCsv = await (await TE.completeResultsFiles(noisyV)).find(f => f.name === 'terminal_harmonics.csv').data.text();
    assert.equal(thCsv.split(/\r?\n/)[3].split(',')[5], '');
    // 7. TE.bodeRows flags convection reference with undefined h as inactive.
    const undefConv = results.map(r => {
      const copy = structuredClone(r);
      copy.config.thermal.top = {kind: 'convection', value: {bias: 300, amplitude: 1, phase: 0}};
      return copy;
    });
    assert(TE.bodeRows(undefConv, {reference: 'top'}).every(row => row.reason === 'Convection reference is inactive (h = 0).'));
    // 8. TE.heatColor handles NaN and undefined without throwing and preserves endpoint clamping.
    assert.match(TE.heatColor(NaN), /^rgb\(\d+,\d+,\d+\)$/);
    assert.match(TE.heatColor(undefined), /^rgb\(\d+,\d+,\d+\)$/);
    assert.equal(TE.heatColor(-Infinity), TE.heatColor(0));
    assert.equal(TE.heatColor(Infinity), TE.heatColor(1));
    // 9. TE.validateConfig validates hallProbes even when electrical is missing or non-object.
    const noElec = model(); delete noElec.electrical;
    noElec.hallProbes = {plus: {x: .5, y: .5}, minus: {x: .5, y: .5}};
    const noElecIssues = TE.validateConfig(noElec);
    assert(noElecIssues.some(i => i.path === 'electrical') && noElecIssues.some(i => i.path === 'hallProbes.minus'));
    // 10. startup.js load listener does not throw when #startupError is missing.
    const handlers = {}, startupPage = {window: {addEventListener: (type, fn) => {handlers[type] = fn;}}, document: {getElementById: () => null}, navigator: {userAgent: 'test'}};
    vm.runInContext(fs.readFileSync(path.join(root, 'assets', 'startup.js'), 'utf8'), vm.createContext(startupPage));
    assert.doesNotThrow(() => handlers.load());
  });
  // ---- TE_Lab: the resolved thickness ----
  const reference = JSON.parse(fs.readFileSync(path.join(__dirname, 'te3d_reference.json'), 'utf8')),
    flatten = v => Array.isArray(v) ? v.flatMap(flatten) : [v],
    biggest = v => flatten(v).reduce((m, x) => Math.max(m, Math.abs(x)), 0),
    // Largest deviation of a from b relative to the largest value of b.
    deviation = (a, b) => { const A = flatten(a), B = flatten(b); assert.equal(A.length, B.length); return B.reduce((m, x, i) => Math.max(m, Math.abs(x - A[i])), 0) / Math.max(biggest(B), 1e-300); },
    // The same model repeated over nz layers of one total thickness.
    layered = (c, nz) => ({...TE.completeModel(structuredClone(c)), nz, materialMap: Array.from({length: nz}, () => c.materialMap).flat()}),
    zeroFlux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0}),
    fixedAt = bias => ({kind: 'temperature', value: {bias, amplitude: 0, phase: 0}, h: 0}),
    allSides = make => Object.fromEntries(TE.sides.map(side => [side, make(side)])),
    // A box of one material, current from the left face to the right face.
    box = (extra = {}, mat = {}) => {
      const c = {...TE.completeModel(model()), nx: 8, ny: 6, nz: 4, lx: 2e-3, ly: 1e-3, depth: 1e-3, thermal: {...allSides(zeroFlux), left: fixedAt(300), right: fixedAt(300)}, ...extra};
      c.materials = [{...c.materials[0], hall: 0, nernst: 0, righiLeduc: 0, magnetoresistance: 0, ...mat}];
      c.materialMap ??= []; if (c.materialMap.length !== TE.cellCount(c)) c.materialMap = Array(TE.cellCount(c)).fill(0);
      return c;
    };
  await check('One layer reproduces TE_3D: frozen results of the parent program', () => {
    assert.equal(reference.program, 'TE_3D'); assert.equal(reference.cases.length, 9);
    // The frozen results stop at the tolerance of their own iterations: they are up to 3e-9 (T, U, J), 3e-7 (q) and 5e-9
    // (harmonics) away from the exact discrete solution. A component of a flux is measured against the whole vector: one
    // that vanishes by symmetry holds rounding noise only.
    const limits = {Jx: 5e-9, Jy: 5e-9, qx: 5e-7, qy: 5e-7}, vector = {Jx: ['Jx', 'Jy'], Jy: ['Jx', 'Jy'], qx: ['qx', 'qy'], qy: ['qx', 'qy']};
    for (const {name, model: old, result} of reference.cases) {
      const r = TE.runModel(TE.completeModel(structuredClone(old))), parts = z => Array.isArray(z) ? z.map(parts) : typeof z === 'object' ? [z.re, z.im] : z,
        size = (values, key) => Math.max(1e-300, ...(vector[key] ?? [key]).map(k => biggest(parts(values[k]))));
      for (const [key, value] of Object.entries(result)) {
        if (key === 'periods') { assert(r.periods <= value, `${name}: ${r.periods} cycles`); continue; }
        if (key === 'harmonics') {
          for (const [field, orders] of Object.entries(value)) orders.forEach((v, n) => {
            const own = r.harmonics[field][n], pair = Array.isArray(own) ? own.map(z => [z.re, z.im]) : [own.re, own.im],
              scale = size(r.harmonics, field);
            assert(flatten(v).every((x, i) => Math.abs(x - flatten(pair)[i]) <= 1e-8 * scale), `${name}: ${field} ${n}ω`);
          });
          continue;
        }
        // The frozen module carries the error of its Jacobi solver, 1.2e-5 in the potential of the alumina. The next check
        // compares the module with the banded LU instead.
        const own = flatten(r[key]), error = flatten(value).reduce((m, x, i) => Math.max(m, Math.abs(x - own[i])), 0) / size(r, key);
        assert(error <= (name === 'thermoelectric module' ? 2e-5 : limits[key] ?? 5e-9), `${name}: ${key} deviates by ${error}`);
      }
    }
  });
  await check('Thermoelectric module: multigrid agrees with the banded LU, also inside the insulators', () => {
    const c = TE.completeModel(structuredClone(reference.cases.find(c => c.name === 'thermoelectric module').model)), core = TE.createCore(TE.defaults);
    core.graphSolve = (mesh, g, diagonal, rhs, fixed) => {
      const {nodes: P, from, to} = mesh.topology, K = new Float64Array(P * P * mesh.cells.length);
      mesh.cells.forEach((cell, c) => cell.links.forEach((k, i) => { for (const [a, b] of [[from[i], to[i]], [to[i], from[i]]]) { K[P * (P * c + a) + a] += g[k]; K[P * (P * c + a) + b] -= g[k]; } }));
      return core.cellSystem(mesh, K, diagonal, fixed)(rhs, fixed);
    };
    const own = TE.runModel(c), exact = core.runModel(c);
    for (const key of ['temperature', 'voltage', 'terminalVoltage']) assert(deviation(own[key], exact[key]) < 1e-9, `${key}: ${deviation(own[key], exact[key])}`);
  });
  await check('Uniform conditions along z: any number of layers gives the planar result', () => {
    for (const {name, model: old} of reference.cases.filter(c => c.model.mode !== 'periodic')) {
      const a = TE.runModel(TE.completeModel(structuredClone(old))), b = TE.runModel(layered(old, 3)), plane = a.temperature.length;
      for (let k = 0; k < 4; k++) assert(deviation(b.temperature.slice(k * plane, (k + 1) * plane), a.temperature) < 1e-8, `${name}: T in plane ${k}`);
      close(b.terminalVoltage, a.terminalVoltage, 1e-7, name + ': U');
      assert(Math.abs(b.current - a.current) <= 1e-7 * Math.max(Math.abs(a.current), 1e-9), name + ': I');
      assert(biggest(b.Jz) <= 1e-6 * Math.max(biggest(b.Jx), biggest(b.Jy), 1e-6), name + ': no current across the layers');
    }
  });
  await check('Periodic volume: the harmonics equal those of the planar model', () => {
    const c = {...model(true), nx: 6}; c.materialMap = Array(6).fill(0); c.materials = [{...c.materials[0], beta: .004, alpha: 1e-4}];
    const a = TE.runModel(TE.completeModel(c)), b = TE.runModel(layered(c, 2));
    assert(b.converged && b.harmonics.Jz.length === 4 && b.harmonics.qz[1].length === 12);
    for (const n of [0, 1, 2, 3]) for (const part of ['re', 'im'])
      assert(Math.abs(b.harmonics.terminalVoltage[n][part] - a.harmonics.terminalVoltage[n][part]) < 1e-8 * a.harmonics.terminalVoltage[1].re, `U ${n}ω ${part}`);
    assert(Math.abs(b.diagnostics.cycleEnergyResidualWatts) < 1e-5 * b.diagnostics.cycleMeanPowerWatts);
    TE.checkProjectResult(b);
  });
  await check('Rotating a volume, its contacts and its field rotates the solution', () => {
    // Rotation about x: y → z, z → −y. Every term of the field-dependent laws takes part.
    const mat = {sigma: 1e5, beta: .002, alpha: 2e-4, alphaSlope: 2e-7, hall: 5e-6, nernst: 5e-5, righiLeduc: .02, magnetoresistance: .05},
      a = box({nx: 6, ny: 5, nz: 4, magneticFieldX: .7, magneticFieldY: -1.1, magneticField: 1.6}, mat);
    a.materials.push({...a.materials[0], sigma: 3e4, hall: -8e-6}); a.materialMap = a.materialMap.map((_, i) => i % 7 === 3 ? 1 : 0);
    a.electrical = {kind: 'current', value: {bias: .05, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'top', sourceRange: [0, .6], sourceRange2: [.25, 1], sinkRange: [.5, 1], sinkRange2: [0, .5]};
    a.thermal = {...allSides(zeroFlux), bottom: fixedAt(300), front: {kind: 'convection', value: {bias: 310, amplitude: 0, phase: 0}, h: 500}};
    const b = {...a, ny: a.nz, nz: a.ny, ly: a.depth, depth: a.ly, magneticFieldY: -a.magneticField, magneticField: a.magneticFieldY};
    b.materialMap = Array.from({length: TE.cellCount(b)}, (_, cell) => { const [i, j, k] = TE.cellPosition(b, cell); return a.materialMap[((a.nz - 1 - j) * a.ny + k) * a.nx + i]; });
    b.thermal = {left: a.thermal.left, right: a.thermal.right, back: a.thermal.bottom, front: a.thermal.top, top: a.thermal.back, bottom: a.thermal.front};
    b.electrical = {...a.electrical, sourceRange: [0, .75], sourceRange2: [0, .6], sinkSide: 'front', sinkRange: [.5, 1], sinkRange2: [.5, 1]};
    for (const c of [a, b]) assert.deepEqual(TE.validateConfig(c), []);
    const ra = TE.runModel(a), rb = TE.runModel(b), to = i => { const [x, y, z] = TE.nodePosition(a, i); return TE.nodeIndex(b, x, a.nz - z, y); };
    close(rb.terminalVoltage, ra.terminalVoltage, 1e-8, 'U');
    ra.temperature.forEach((T, i) => assert(Math.abs(T - rb.temperature[to(i)]) < 1e-7, `T at node ${i}`));
    ra.voltage.forEach((V, i) => assert(Math.abs(V - rb.voltage[to(i)]) < 1e-8 * biggest(ra.voltage), `V at node ${i}`));
    assert(biggest(ra.temperature.map(T => T - 300)) > .01 && biggest(ra.Jz) > .05 * biggest(ra.Jx), 'the case is three-dimensional');
    // Heat leaving through the six faces equals the absorbed power.
    assert(Math.abs(ra.energyResidual) < 1e-8 * Math.max(ra.electricalPower, 1e-4), 'energy residual ' + ra.energyResidual);
  });
  await check('Cube with six faces at 300 K and uniform Joule heat: ΔT = 0.05621·q·a²/k at the center', () => {
    const rise = n => {
      const c = box({nx: n, ny: n, nz: n, lx: 1e-3, ly: 1e-3, depth: 1e-3, thermal: allSides(() => fixedAt(300))});
      c.electrical = {...c.electrical, kind: 'current', value: {bias: 1, amplitude: 0, phase: 0}};
      return TE.runModel(c).temperature[TE.probeNode(c, {x: .5, y: .5, z: .5})] - 300;
    }, exact = .0562128 * ((1 / 1e-6) ** 2 / 1e5) * 1e-6 / 2;
    const coarse = rise(6), fine = rise(12);
    close(fine, exact, .02, '12 × 12 × 12');
    close((4 * fine - coarse) / 3, exact, 2e-3, 'extrapolated to zero cell size'); // second-order scheme
  });
  await check('Field in any direction: Hall fields E = R_H·B × J, and magnetoresistance only across the field', () => {
    const RH = 3e-6, J = 1e-3 / 1e-6, bar = (B, mat) => TE.runModel(box({nx: 40, ny: 6, nz: 6, lx: 8e-3, magneticFieldX: B[0], magneticFieldY: B[1], magneticField: B[2],
      electrical: {...model().electrical, value: {bias: 1e-3, amplitude: 0, phase: 0}}}, mat)),
      across = (r, a, b) => r.voltage[TE.probeNode(r.config, {x: .5, y: .5, z: .5, ...a})] - r.voltage[TE.probeNode(r.config, {x: .5, y: .5, z: .5, ...b})];
    const r = bar([2, .8, 1.5], {hall: RH});
    close(across(r, {y: 0}, {y: 1}), RH * 1.5 * J * 1e-3, 1e-3, 'E_y = R_H·Bz·Jx');
    close(across(r, {z: 1}, {z: 0}), RH * .8 * J * 1e-3, 1e-3, 'E_z = −R_H·By·Jx');
    const U = B => bar(B, {magnetoresistance: .1}).terminalVoltage, U0 = U([0, 0, 0]);
    close(U([2, 0, 0]), U0, 1e-9, 'field along the current'); close(U([0, 2, 0]), 1.4 * U0, 1e-9, 'field along y'); close(U([0, 0, 2]), 1.4 * U0, 1e-9, 'field along z');
  });
  await check('Banded LU and BiCGStab, with multigrid and with ILU, give the same volume solution', () => {
    const c = box({nx: 10, ny: 7, nz: 6, magneticFieldX: 3, magneticFieldY: -4, magneticField: 2}, {beta: .002, alpha: 2e-4, hall: 5e-6, nernst: 5e-5, righiLeduc: .02, magnetoresistance: .05}),
      withMultigrid = values => { const changed = structuredClone(TE.defaults); Object.assign(changed.solver.linear.multigrid, values); return TE.createCore(changed); };
    assert(TE.usesDirectSolver(c) && TE.linearSolvers(c).includes('banded LU'));
    const direct = TE.runModel(c), incomplete = withMultigrid({maximumBicgstab: 0}); // no multigrid iteration: ILU at once
    for (const [label, core] of [['multigrid', withMultigrid({})], ['ILU', incomplete]]) {
      core.directWork = 0; assert(core.linearSolvers(c).includes('multigrid-BiCGStab'));
      const iterative = core.runModel(c);
      for (const key of ['temperature', 'voltage', ...TE.cellFields(c)]) assert(deviation(iterative[key], direct[key]) < 1e-6, `${label}, ${key}: ${deviation(iterative[key], direct[key])}`);
    }
    // Strong Hall angles along one axis. The coarse levels follow the anisotropy, so multigrid alone solves the first
    // model; on the second it stalls and ILU takes over. An impossible pivot limit makes any use of ILU an error.
    const strong = (nx, ny, nz, angle) => { const m = box({nx, ny, nz, magneticField: 1}); m.materials[0].hall = angle / m.materials[0].sigma; return m; },
      settings = structuredClone(TE.defaults); settings.solver.linear.bicgstab.smallestPivot = Number.MAX_VALUE;
    const alone = TE.createCore(settings), exact = withMultigrid({}), fallback = withMultigrid({});
    alone.directWork = fallback.directWork = 0; exact.directWork = Infinity;
    const moderate = strong(12, 10, 9, 10), hard = strong(16, 14, 12, 30);
    assert(deviation(alone.runModel(moderate).voltage, exact.runModel(moderate).voltage) < 1e-6);
    assert.throws(() => alone.runModel(hard), /incomplete factorization/);
    assert(deviation(fallback.runModel(hard).voltage, exact.runModel(hard).voltage) < 1e-6);
    assert(TE.usesDirectSolver({nx: 60, ny: 60, nz: 1}) && !TE.usesDirectSolver({nx: 156, ny: 156, nz: 1}), 'planar models: by the work of the factorization');
  });
  await check('Flat arrays: material laws over many nodes, link properties and the mesh views', () => {
    const laws = {number: 3, constant: {type: 'linear', value: 3, slope: 0}, linear: {type: 'linear', value: 3, slope: .01, reference: 310}, inverse: {type: 'inverseLinear', value: 3, slope: .002}, own: T => 1 + T / 100},
      T = [250, 300, 333.3, 410], out = new Float64Array(4);
    for (const [name, k] of Object.entries(laws)) {
      const m = new TE.ThermoelectricMaterial({name: 'M', rho: 1, Cp: 1, k, sigma: 1, alpha: 0});
      m.evaluateAt('k', T, [3, 0, 2, 1], out); assert.deepEqual([...out], T.map(t => m.thermalConductivity(t)), name);
    }
    const falling = new TE.ThermoelectricMaterial({name: 'M', rho: 1, Cp: 1, k: {type: 'linear', value: 1, slope: -.02}, sigma: 1, alpha: {type: 'linear', value: 0, slope: -1e-6}});
    assert.throws(() => falling.evaluateAt('k', T, [0, 3], out), /M: k must be positive/);
    falling.evaluateAt('alpha', T, [3], out); assert(out[3] < 0); // only the Seebeck coefficient may be negative
    const c = box({nx: 5, ny: 3, nz: 2}, {beta: .003, alpha: 1e-4, alphaSlope: 1e-7}); c.materials.push({...c.materials[0], k: 7, rho: 900}); c.materialMap = c.materialMap.map((_, i) => i % 2);
    const s = TE.solverFromConfig(c), {mesh} = s, state = Array.from({length: mesh.n}, (_, i) => 290 + 3 * i % 40), {p, cap} = s.properties(state), heat = Array(mesh.n).fill(0);
    assert.equal(mesh.links.length, mesh.linkCount); assert.equal(mesh.cells.length, 30);
    mesh.links.forEach((e, l) => {
      const a = s.materials[e.m], mean = f => (a[f](state[e.a]) + a[f](state[e.b])) / 2;
      assert.deepEqual([p.rho[l], p.alpha[l], p.k[l]], [mean('electricalResistivity'), mean('seebeck'), e.A / e.L * (a.thermalConductivity(state[e.a]) + a.thermalConductivity(state[e.b])) / 2]);
      assert(mesh.cells[e.cell].links.includes(l) && mesh.cells[e.cell].nodes.includes(e.a) && mesh.cells[e.cell].nodes.includes(e.b));
    });
    mesh.cells.forEach(cell => cell.nodes.forEach(i => heat[i] += c.materials[cell.m].rho * c.materials[cell.m].Cp * cell.volume / 8));
    assert(deviation([...cap], heat) < 1e-14);
    // Results stay plain arrays: projects and worker messages are checked for them.
    const r = TE.runModel(c); for (const key of ['temperature', 'voltage', ...TE.cellFields(c)]) assert(Array.isArray(r[key]), key);
  });
  for (const [engine, kernel] of [['compiled kernel', TE.compiledKernel], ['JavaScript', null]]) await check(`Multigrid conjugate gradients against banded LU, ${engine}: conductivity jumps, thin cells, weak anchors, reuse`, () => {
    const changed = structuredClone(TE.defaults); Object.assign(changed.solver.linear.multigrid, {jacobiIterations: 0, directUnknowns: 20}); // multigrid from the first iteration
    const core = TE.createCore(changed, kernel); core.directWork = Infinity;
    let seed = 5; const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    for (const [nx, ny, nz, lx, ly, depth, jump, anchor] of [[13, 10, 8, 1e-3, 1e-3, 1e-3, 1e8, 'faces'], [12, 11, 9, 4e-3, 4e-3, 1e-6, 1, 'faces'], [31, 22, 1, 2e-3, 1e-3, 1e-3, 1e6, 'faces'],
      [9, 14, 7, 1e-3, 1e-5, 1e-3, 1e4, 'patch'], [16, 6, 6, 2e-2, 1e-3, 1e-3, 1e2, 'convection'], [40, 1, 1, 1e-2, 1e-3, 1e-3, 1e3, 'faces']]) {
      const mesh = new core.VolumeMesh({nx, ny, nz, lx, ly, depth}), label = `${nx}×${ny}×${nz}, ${anchor}`, {nodes: P, from, to} = mesh.topology,
        sigma = mesh.cells.map(() => jump ** random()), g = mesh.links.map(e => sigma[e.cell] * e.A / e.L), size = biggest(g), fixed = new Map(), diagonal = Array(mesh.n).fill(0);
      if (anchor === 'faces') { mesh.sides.left.forEach(s => fixed.set(s.node, 301)); mesh.sides.right.forEach(s => fixed.set(s.node, 300)); }
      else if (anchor === 'patch') mesh.sides.bottom.slice(0, 3).forEach(s => fixed.set(s.node, 1));
      else mesh.sides.left.forEach(s => { diagonal[s.node] = 1e-3 * size; });
      const solve = g => {
        const K = new Float64Array(P * P * mesh.cells.length), rhs = diagonal.map((d, i) => 300 * d + 1e-3 * size * Math.sin(i));
        mesh.cells.forEach((cell, c) => cell.links.forEach((k, i) => { for (const [a, b] of [[from[i], to[i]], [to[i], from[i]]]) { K[P * (P * c + a) + a] += g[k]; K[P * (P * c + a) + b] -= g[k]; } }));
        const own = [...core.graphSolve(mesh, g, diagonal, rhs, fixed, {maxIter: 60})], exact = [...core.cellSystem(mesh, K, diagonal, fixed)(rhs, fixed)];
        // The LU works on summed rows: in a cell much thinner than wide it loses digits itself.
        assert(deviation(own, exact) < (depth < 1e-3 * lx ? 1e-6 : 1e-7), `${label}: ${deviation(own, exact)}`);
      };
      // The second matrix is within the reuse limit of the first, the third is not.
      solve(g); solve(g.map((v, l) => v * (1 + .1 * Math.sin(l)))); solve(g.map((v, l) => v * 10 ** Math.sin(l)));
    }
  });
  await check('Compiled kernel: built from the present source, really used, and equal to the JavaScript solvers', () => {
    const source = fs.readFileSync(path.join(root, 'kernel', 'kernel.rs'), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(TE.compiledKernel.source, require('crypto').createHash('sha256').update(source).digest('hex'), 'kernel.rs has changed: run python kernel/build.py');
    assert.doesNotMatch(Buffer.from(TE.compiledKernel.module, 'base64').toString('latin1'), /[\\/]kernel\.rs|[A-Za-z]:\\[ -~]{8}|\/(home|Users)\/[ -~]{4}/, 'assets/kernel.js depends on the folder in which it was built');
    assert(TE.kernel.available() && !TE.createCore(TE.defaults).kernel.available());
    const hall = {beta: .002, alpha: 2e-4, hall: 5e-6, nernst: 5e-5, righiLeduc: .02}, wave = {bias: .5, amplitude: 1, phase: 0},
      cases = {volume: box({nx: 18, ny: 14, nz: 12}, {beta: .002, alpha: 2e-4}), 'planar in a field': box({nx: 24, ny: 20, nz: 1, magneticField: 3}, hall), 'volume in a field': box({magneticFieldX: 3, magneticField: 2}, hall),
        periodic: box({nx: 12, ny: 10, nz: 3, mode: 'periodic', frequency: 1, samples: 64, maxPeriods: 200}, {beta: .002, alpha: 2e-4})};
    cases.periodic.electrical = {...cases.periodic.electrical, value: wave};
    for (const [name, c] of Object.entries(cases)) {
      const core = TE.createCore(TE.defaults, TE.compiledKernel), {solve, band} = core.kernel; let used = 0;
      core.kernel.solve = (...args) => { const x = solve(...args); used += Boolean(x); return x; };
      core.kernel.band = (...args) => { const x = band(...args); used += Boolean(x); return x; };
      const own = core.runModel(c), plain = TE.createCore(TE.defaults).runModel(c); assert(used > 0, name);
      for (const key of ['temperature', 'voltage']) assert(deviation(own[key], plain[key]) < 1e-9, `${name}, ${key}: ${deviation(own[key], plain[key])}`);
    }
  });
  await check('Compiled kernel: a factorization whose memory was overwritten is repeated; a failure falls back to JavaScript', () => {
    const core = TE.createCore(TE.defaults, TE.compiledKernel), mesh = new core.VolumeMesh({nx: 6, ny: 5, nz: 1, lx: 1e-3, ly: 1e-3, depth: 1e-3}), {nodes: P, from, to} = mesh.topology,
      fixed = new Map(mesh.sides.left.map(s => [s.node, 300])), rhs = Array.from({length: mesh.n}, (_, i) => Math.sin(i)), none = Array(mesh.n).fill(0);
    const system = (core, factor, purpose) => {
      const K = new Float64Array(P * P * mesh.cells.length);
      mesh.cells.forEach((cell, c) => cell.links.forEach((k, i) => { const g = factor * (1 + .5 * Math.sin(k)); for (const [a, b] of [[from[i], to[i]], [to[i], from[i]]]) { K[P * (P * c + a) + a] += g; K[P * (P * c + a) + b] -= 1.1 * g; } }));
      return core.cellSystem(mesh, K, none, fixed, purpose);
    };
    const plain = TE.createCore(TE.defaults), expected = [...system(plain, 1)(rhs, fixed)], first = system(core, 1, 'thermal'), agrees = (x, what) => assert(deviation([...x], expected) < 1e-12, what);
    agrees(first(rhs, fixed), 'first use'); system(core, 5, 'electrical')(rhs, fixed); agrees(first(rhs, fixed), 'after a system of another purpose');
    system(core, 7, 'thermal')(rhs, fixed); agrees(first(rhs, fixed), 'after a system of the same purpose');
    assert.equal(core.kernel.band(mesh, 'too large', 1e5, 1e4, 1), null); assert(!core.kernel.available()); // 8 GB: beyond the memory
    agrees(first(rhs, fixed), 'after the kernel has stopped'); assert.equal(core.kernel.solve(mesh, none, none, rhs, fixed, {}), null);
    // A module that does not start, and a browser without WebAssembly.
    const c = box(), reference = plain.runModel(c), broken = TE.createCore(TE.defaults, {source: '', module: 'AAAA'});
    assert.deepEqual(broken.runModel(c).temperature, reference.temperature); assert(!broken.kernel.available());
    const send = extra => { const messages = [], scope = {self: {postMessage: m => messages.push(m)}, ...extra}; vm.runInNewContext(TE.workerSource(), scope); scope.self.onmessage({data: c}); return messages.at(-1); };
    const same = message => { assert.equal(message.type, 'result'); return [...TE.decodeWorkerMessage(structuredClone(message)).result.temperature]; };
    assert.deepEqual(same(send({WebAssembly: undefined, atob})), [...reference.temperature]);
    assert(TE.workerSource().includes(TE.compiledKernel.module)); assert(deviation(same(send({atob})), reference.temperature) < 1e-12);
  });
  await check('Planar model in a field beyond the work of a direct solve: BiCGStab equals the banded LU', () => {
    const c = box({nx: 40, ny: 30, nz: 1, magneticField: 5}, {beta: .002, alpha: 2e-4, hall: 5e-6, nernst: 5e-5, righiLeduc: .02}), iterative = TE.createCore(TE.defaults, TE.compiledKernel);
    iterative.directWork = 0; const a = iterative.runModel(c), b = TE.runModel(c);
    for (const key of ['temperature', 'voltage']) assert(deviation(a[key], b[key]) < 1e-8, `${key}: ${deviation(a[key], b[key])}`);
  });
  await check('Periodic runs with several slow thermal modes converge within a few cycles', () => {
    const c = TE.defaultModel(); Object.assign(c, {mode: 'periodic', nx: 12, ny: 1, samples: 64, maxPeriods: 60, frequency: 200, materialMap: Array.from({length: 12}, (_, i) => i < 2 || i > 9 ? 0 : 1)});
    c.electrical.value = {bias: .5, amplitude: 1, phase: 0};
    for (const side of ['left', 'right']) c.thermal[side] = {kind: 'temperature', value: 300};
    const r = TE.runModel(c); assert(r.converged && r.periods <= 12, `${r.periods} cycles`);
    assert(Math.abs(r.diagnostics.cycleEnergyResidualWatts) < 1e-5 * r.diagnostics.cycleMeanPowerWatts);
  });
  await check('A 1 µm film resolved through its thickness gives the one-layer result', async () => {
    const c = await app.filmConfig(), film = TE.remeshConfig(c, {nx: 38, ny: 38, nz: 6, lx: c.lx, ly: c.ly, depth: c.depth}),
      one = TE.fourTerminal(TE.runModel(c)).voltage, resolved = TE.fourTerminal(TE.runModel(film)).voltage;
    assert(Math.abs(resolved / one - 1) < 1e-6 && Math.abs(one - 264.5e-6) < 3e-6, `${one} V, ${resolved} V`);
  });
  await check('Back and front faces: total flux and convection on one layer, temperature and contacts only in a volume', () => {
    // One layer loses h·A·(T − Ta) through each face: uniform temperature q·t/(2h) above ambient.
    const one = box({nz: 1, thermal: {...allSides(zeroFlux), back: {kind: 'convection', value: {bias: 300, amplitude: 0, phase: 0}, h: 200}, front: {kind: 'convection', value: {bias: 300, amplitude: 0, phase: 0}, h: 200}}}),
      r = TE.runModel(one), P = r.electricalPower;
    for (const T of r.temperature) close(T - 300, P / (2 * 200 * 2e-3 * 1e-3), 1e-6, 'fin temperature');
    const flux = box({nz: 1}); flux.thermal.front = {kind: 'flux', value: {bias: -5e3, amplitude: 0, phase: 0}, h: 0}; flux.electrical = {...flux.electrical, value: {bias: 0, amplitude: 0, phase: 0}};
    close(biggest(TE.runModel(flux).temperature) - 300, 5e3 / 1e-3 * (2e-3) ** 2 / (8 * 2), 1e-6, 'heated face: q·L²/(8k)');
    const issues = c => TE.validateConfig(c).map(i => i.message).join('\n');
    assert.match(issues(box({nz: 1, magneticFieldX: 1})), /Nz ≥ 2/);
    const hot = box({nz: 1}); hot.thermal.back = fixedAt(300); assert.match(issues(hot), /Nz ≥ 2/);
    const face = box({nz: 1}); face.electrical = {...face.electrical, sourceSide: 'front'}; assert.match(issues(face), /Nz ≥ 2/);
    // Fixed temperatures of faces that meet must agree; in a volume a face electrode needs a valid second range.
    const meet = box(); meet.thermal.front = fixedAt(310); assert(issues(meet).length > 0);
    const range = box(); range.electrical = {...range.electrical, sourceRange2: [.8, .2]};
    assert(TE.validateConfig(range).some(i => i.path.startsWith('electrical.sourceRange2')));
    assert.deepEqual(TE.validateConfig(box()), []);
    // Volumes accept up to 500 000 nodes, sweeps and AC models 6400.
    assert.equal(TE.validateConfig(box({nx: 78, ny: 78, nz: 78})).length, 0); // 493 039 nodes
    assert(TE.validateConfig(box({nx: 79, ny: 79, nz: 79})).some(i => i.path === 'nz' && /at most 500000 nodes/.test(TE.validateConfig(box({nx: 79, ny: 79, nz: 79}))[0].message)));
  });
  await check('Spreading resistance of a square pad on a block', () => {
    const c = app.padConfig(); c.materials = c.materials.map(m => ({...m, alpha: 0, alphaSlope: 0, beta: 0}));
    const R = n => { const f = TE.remeshConfig(c, {nx: 8 * n, ny: 8 * n, nz: 4 * n, lx: c.lx, ly: c.ly, depth: c.depth}); f.electrical.value = {bias: 1e-3, amplitude: 0, phase: 0}; return TE.runModel(f).terminalVoltage / 1e-3; };
    const sigma = c.materials[0].sigma, one = R(1), two = R(3); // the pad covers whole cells: 2 and 6 per side
    assert(one < two && Math.abs(two - 7.2e-3) < 1e-4, `R = ${two}`);
    // A finite block with a full back contact lies below the half-space value 0.434/(σ·s), and above the bare column.
    assert(two < .434 / (sigma * 5e-4) && two > 1e-3 / (sigma * 4e-6));
  });
  await check('Sections map drawn cells and nodes to the volume; contacts and probes are drawn where they are', () => {
    const c = box({nx: 5, ny: 4, nz: 3}); c.electrical = {...c.electrical, sourceSide: 'front', sourceRange: [.2, .6], sourceRange2: [.25, .75], sinkSide: 'left', sinkRange: [0, 1], sinkRange2: [0, .4]};
    for (const [plane, index, sizes, first, last] of [['xy', 1, [5, 4, 3], 20, 39], ['xz', 2, [5, 3, 4], 10, 54], ['yz', 4, [4, 3, 5], 4, 59]]) {
      const v = TE.section(c, plane, index);
      assert.deepEqual([v.nx, v.ny, v.layers], sizes); assert.equal(v.cells.length, sizes[0] * sizes[1]);
      assert.deepEqual([v.cells[0], v.cells.at(-1)], [first, last], plane);
      const at = v.locate(v.node(2, 1)); assert.deepEqual([at.i, at.j, at.inside], [2, 1, true]);
    }
    const marks = (plane, index) => JSON.parse(JSON.stringify(TE.electrodeMarks(c, TE.section(c, plane, index))));
    assert.deepEqual(marks('xy', 2).map(m => [m.name, m.kind]), [['source', 'face']]);
    assert.deepEqual(marks('xy', 0).map(m => [m.name, m.kind, m.edge]), [['sink', 'edge', 'left']]);
    assert.equal(marks('xz', 1).find(m => m.name === 'source').edge, 'top'); // the front face is up in xz and yz
    assert.equal(marks('yz', 0).find(m => m.name === 'sink').kind, 'face');
    // A planar model has the one section of TE_3D.
    const flat = TE.section(model(), 'yz', 3); assert.deepEqual([flat.plane, flat.layers, flat.cells.length], ['xy', 1, 4]);
  });
  await check('Faces are named by their normals: −X, +X, −Y, +Y, −Z and +Z everywhere', async () => {
    assert.deepEqual(TE.sides.map(TE.faceName), ['−X', '+X', '−Y', '+Y', '−Z', '+Z']);
    assert.deepEqual(TE.sides.map(s => TE.faceNormal(s) + (TE.isHighFace(s) ? '+' : '−')), ['x−', 'x+', 'y−', 'y+', 'z−', 'z+']);
    const c = box({nx: 4, ny: 5, nz: 3}); Object.assign(c.electrical, {sourceSide: 'front', sourceRange: [0, .5], sourceRange2: [.2, .8]});
    assert.deepEqual(JSON.parse(JSON.stringify(TE.electrodeRectangle(c, 'source'))), {side: 'front', normal: 'z', high: true, extents: {x: [0, .5], y: [.2, .8]}});
    // A display word for a direction is either gone or not about the block (the left mouse button, a right-hand side).
    const old = /\b(left|right|top|bottom|front|back)(?=[ -](?:face|side|edge|end|plate|electrode|lead|junction|half|corner|contact|boundar)|\s*[→·])/i;
    const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<[^>]*>/g, '\n'); assert.doesNotMatch(page, old);
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), old);
    const {app: a, el: e} = appContext({preset: 'layers'});
    for (const p of ['layers', 'spreading', 'joule', 'nonlinear', 'seebeck', 'hall', 'hall-pge', 'dc', 'pad', 'couple', 'peltier-leg', 'constriction', 'cube', 'planar-hall']) { e('preset').value = p; await a.loadPreset(); assert.doesNotMatch(a.config.description ?? '', old, p); }
    assert.match(e('thermalCards').innerHTML, /<h3>−X FACE<\/h3>[^]*<h3>\+Z FACE<\/h3>/); assert.doesNotMatch(e('thermalCards').innerHTML.replace(/<[^>]*>/g, ' '), old);
    // Validation speaks of the same faces, while the stored keys stay those of TE_3D.
    const conflict = box({nx: 4, ny: 4, nz: 3}); conflict.thermal.left = {kind: 'temperature', value: 300, h: 0}; conflict.thermal.top = {kind: 'temperature', value: 310, h: 0};
    assert(TE.validateConfig(conflict).some(m => /−X and \+Y faces meet/.test(m.message ?? m))); assert.deepEqual(Object.keys(TE.completeModel(model()).thermal).sort(), [...TE.sides].sort());
  });
  await check('3D view: +X toward the user, +Y right, +Z up; visible faces, cut and proportions', () => {
    const {app: a} = appContext({preset: 'layers'}), near = (u, v) => u.forEach((x, i) => assert(Math.abs(x - v[i]) < 1e-12, `${u} ≠ ${v}`)),
      cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const front = a.cameraVectors({az: 0, el: 0}); near(front.toward, [1, 0, 0]); near(front.right, [0, 1, 0]); near(front.up, [0, 0, 1]);
    near(a.cameraVectors({az: 0, el: 90}).toward, [0, 0, 1]); near(a.cameraVectors({az: 90, el: 0}).toward, [0, 1, 0]);
    for (const [az, el] of [[28, 24], [-130, -50], [77, 90]]) { const v = a.cameraVectors({az, el}); near(cross(v.right, v.up), v.toward); } // no mirror image
    // First view: +X points down and to the left on the screen, +Y to the right, +Z up.
    const v = a.cameraVectors(a.camera); assert(v.toward.every(x => x > 0) && v.right[0] < 0 && v.up[0] < 0 && v.right[1] > .8 && v.up[2] > .8 && Math.abs(v.right[2]) < 1e-12);
    const c = box({nx: 6, ny: 5, nz: 4}), faces = (t, cut) => JSON.parse(JSON.stringify(a.visibleFaces(a.keptCells(c, t, cut), t).map(f => [f.axis, f.high, f.plane, f.layer])));
    assert.deepEqual(faces([1, 1, 1]), [[0, true, 6, 5], [1, true, 5, 4], [2, true, 4, 3]]);
    assert.deepEqual(faces([-1, 1, 0]), [[0, false, 0, 0], [1, true, 5, 4]]);
    // The cut face shows the cells of the section, from either side.
    assert.deepEqual(faces([1, 1, 1], {w: 'z', index: 1})[2], [2, true, 2, 1]); assert.deepEqual(faces([1, 1, -1], {w: 'z', index: 1})[2], [2, false, 1, 1]);
    const film = {...c, depth: 1e-7}, shape = a.blockShape(film), [x, y] = ['x', 'y'].map(k => TE.axisLength(film, k));
    near(shape.drawn, [x / Math.max(x, y), y / Math.max(x, y), .14]); assert.deepEqual([...shape.thickened], ['z']);
  });
  await check('3D view in the page: drawn on the three tabs, turned by pointer and keys', async () => {
    const {app: a, el: e} = appContext({preset: 'layers'}); e('preset').value = 'pad'; await a.loadPreset();
    for (const name of ['geometry', 'boundaries', 'result']) e(name + 'Cut').closest = () => ({});
    const texts = [], ctx = e('geometryCanvas3d').getContext('2d'); ctx.fillText = t => texts.push(t);
    const draw = () => { texts.length = 0; a.renderViews3d(); return texts; };
    for (const id of ['geometry', 'boundaries', 'results']) e(id).hidden = true;
    e('geometry').hidden = false; draw(); for (const t of ['X', 'Y', 'Z', 'source', 'sink', 'P+', 'P−']) assert(texts.includes(t), t);
    e('geometry').hidden = true; e('boundaries').hidden = false; a.read = () => a.config; draw();
    for (const t of ['−X', '+X', '−Y', '+Y', '−Z', '+Z', 'T = 300 K']) assert(texts.includes(t), t);
    const text = (kind, value, h, mode = 'steady') => a.faceConditions({mode, thermal: {...allSides(zeroFlux), right: {kind, value, h}}}).right;
    assert.deepEqual([text('flux', {bias: 0, amplitude: 5}, 0), text('convection', {bias: 300, amplitude: 0}, 0), text('convection', {bias: 300, amplitude: 0}, 10), text('temperature', {bias: 300, amplitude: 2}, 0, 'periodic')],
      ['insulated', 'insulated', 'h = 10, 300 K', 'T = 300 ± 2 K']); // the AC part counts only in a periodic model
    const canvas = e('boundariesCanvas3d').listeners, key = k => canvas.keydown({key: k, preventDefault: noop}), at = () => [a.camera.az, a.camera.el];
    key('ArrowRight'); key('ArrowDown'); assert.deepEqual(at(), [18, 34]); key('Home'); assert.deepEqual(at(), [28, 24]);
    canvas.pointerdown({clientX: 0, clientY: 0}); canvas.pointermove({clientX: -20, clientY: 400}); assert.deepEqual(at(), [38, 90]); // no further than from above
    canvas.pointerup({}); canvas.pointermove({clientX: 99, clientY: 0}); assert.deepEqual(at(), [38, 90]);
    a.turnView(170, 0); assert.equal(a.camera.az, -152);
  });
  await check('Steady volumes: the iteration with mixing gives the plain solution, and the stable one near thermal runaway', () => {
    const pad = TE.completeModel(app.padConfig()), r = TE.runModel(pad), s = TE.solverFromConfig(pad), plain = s.picard(null, null, 0, {initial: s.initial(), mixing: false}), {iterations} = s.lastNonlinearDiagnostics;
    assert(r.diagnostics.iterations <= 10 && iterations > 2 * r.diagnostics.iterations, `${r.diagnostics.iterations} iterations, ${iterations} without mixing`);
    assert(Math.max(...plain.map((v, i) => Math.abs(v - r.temperature[i]))) < 1e-6);
    // Where the mixed temperatures leave the range of a material law, the iteration takes the plain step.
    s.lawsHold = () => false; s.picard(null, null, 0, {initial: s.initial()}); assert.equal(s.lastNonlinearDiagnostics.iterations, iterations);
    // σ grows with temperature under a fixed voltage: two steady states, a cool stable one and a hot unstable one.
    const c = box({nx: 6, ny: 4, nz: 2}), fixed = () => ({kind: 'temperature', value: 300, h: 0});
    Object.assign(c, {lx: .002, ly: .001, depth: .001}); Object.assign(c.materials[0], {k: 2, sigma: 1e4, beta: -.003, alpha: 0, alphaSlope: 0});
    c.thermal = {...TE.completeModel(c).thermal, left: fixed(), right: fixed(), bottom: {kind: 'flux', value: 0, h: 0}, top: {kind: 'flux', value: 0, h: 0}};
    let last = 300;
    for (const U of [.3, .45, .5, .508, .512]) {
      const sample = {...c, electrical: {...c.electrical, kind: 'voltage', value: U, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1], sourceRange2: [0, 1], sinkRange2: [0, 1]}},
        T = Math.max(...TE.runModel(sample).temperature);
      assert(T > last && T < 620, `${U} V: ${T} K after ${last} K`); last = T; // the hot state would cool with rising voltage
    }
  });
  await check('One layer at ZT above 1: a short-circuited leg and a circulating current converge, steady and periodic', () => {
    const {'Bi2Te3.json': p, 'Bi2Te3_n_type.json': n} = TE.defaults.fallbackMaterials, face = (kind, bias, amplitude = 0) => ({kind, value: {bias, amplitude, phase: 0}, h: 0}),
      leg = nz => ({...TE.completeModel(model()), nx: 20, ny: 4, nz, materials: [p, n], materialMap: Array(80 * nz).fill(0), thermal: {...TE.completeModel(model()).thermal, left: face('flux', -5e4), right: face('temperature', 500)},
        electrical: {...TE.completeModel(model()).electrical, kind: 'voltage', value: {bias: 0, amplitude: 0, phase: 0}}}),
      one = TE.runModel(leg(1)), two = TE.runModel(leg(2));
    assert(Math.abs(Math.max(...one.temperature) - Math.max(...two.temperature)) < 1e-6 && Math.abs(one.current / two.current - 1) < 1e-8);
    const film = {...leg(1), mode: 'periodic', nx: 8, ny: 2, frequency: .003, materialMap: Array.from({length: 16}, (_, i) => i < 8 ? 0 : 1)};
    Object.assign(film, {thermal: {...film.thermal, left: face('temperature', 450, 5), right: face('temperature', 350)}, electrical: {...film.electrical, kind: 'open_circuit'}});
    assert(TE.runModel(film).converged);
    // −3 A with 0.3 W drawn from the cold side has no stable state: the run must stop, not return the unstable one.
    const cold = TE.defaultModel(); cold.electrical.value = {bias: -3, amplitude: 0, phase: 0}; cold.thermal.left = face('flux', .3 / (cold.ly * cold.depth));
    assert.throws(() => TE.runModel(cold), /Copper: sigma must be positive; its temperature law gives/);
  });
  await check('3D view: a new result is not drawn in the colours of the previous one', async () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'}); a.validateUI = noop;
    for (const id of ['geometry', 'boundaries']) e(id).hidden = true;
    e('resultCut').closest = () => ({});
    for (const [id, value] of Object.entries({resultPlane: 'xy', field: 'temperature', harmonic: '0', representation: 'amplitude', profileField: 'temperature', profileTime: '0', terminalTrace: 'voltage'})) e(id).value = value;
    let drawn = 0; const original = a.drawBlock; a.drawBlock = (...args) => { drawn++; return original(...args); };
    const run = n => context.TE.runModel(context.TE.completeModel(box({nx: n, ny: 4, nz: 3})));
    a.result = run(4); e('results').hidden = false; a.drawResults(); a.renderViews3d(); assert.equal(drawn, 1);
    a.result = run(5); a.probe = 0; a.renderViews3d(); assert.equal(drawn, 1); // its map is not drawn yet
    a.drawResults(); a.renderViews3d(); assert.equal(drawn, 2);
  });
  await check('Opening an example removes the previous results and view settings; the Materials step counts the materials used', async () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'});
    e('preset').value = 'joule'; await a.loadPreset();
    const ac = {...a.config, nx: 4, ny: 2, materialMap: Array(8).fill(0)}, r = context.TE.runModel(context.TE.completeModel(ac));
    const chosen = {field: 'voltage', harmonic: '2', representation: 'phase', profileField: 'voltage', profileTime: '7', terminalTrace: 'current',
      bodeHarmonic: '3', bodeReference: 'time', bodeNormalization: 'power', bodeUnwrap: 'unwrapped', bodeScale: 'db', bodeX: '10'};
    const opened = {field: 'temperature', harmonic: '0', representation: 'amplitude', profileField: 'temperature', profileTime: '0', terminalTrace: 'voltage',
      bodeHarmonic: '1', bodeReference: 'drive', bodeNormalization: 'raw', bodeUnwrap: 'wrapped', bodeScale: 'physical', bodeX: '50'};
    const values = () => Object.fromEntries(Object.keys(opened).map(id => [id, String(e(id).value)]));
    const fill = () => { a.accept(r); a.sweepResult = {results: [r], frequencies: [r.frequency], status: 'complete'}; a.checkpoint = r;
      e('bodeCard').hidden = false; e('elapsed').textContent = '3.0 s'; e('arrows').checked = true; for (const [id, v] of Object.entries(chosen)) e(id).value = v; };
    // Both kinds of example: built from library files, and built from the default model.
    for (const p of ['film', 'spreading']) {
      fill(); e('preset').value = p; await a.loadPreset();
      assert.deepEqual([a.result, a.sweepResult, a.checkpoint, a.inputsChanged, e('bodeCard').hidden, e('arrows').checked, e('elapsed').textContent, e('vMetric').textContent, e('badge').textContent],
        [null, null, null, false, true, false, '', '—', 'READY'], p);
      assert.deepEqual(values(), opened); assert.equal(e('preset').value, p); assert.equal(e('resultEmpty').hidden, false);
      assert.match(e('status').textContent, /^Example loaded: .*Run it to compute its response\.$/);
    }
    // A failed load keeps everything.
    fill(); const film = a.filmConfig; a.filmConfig = () => Promise.reject(new Error('offline'));
    e('preset').value = 'film'; await a.loadPreset(); a.filmConfig = film;
    assert.equal(a.result, r); assert.equal(a.checkpoint, r); assert.equal(e('field').value, 'voltage'); assert.equal(e('preset').value, 'spreading');
  });
  await check('Volume in the page: section controls, painting through layers, probe and Page keys', async () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'}); a.validateUI = noop;
    e('preset').value = 'pad'; await a.loadPreset();
    assert.equal(e('preset').value, 'pad'); assert.equal(a.config.nz, 12); assert.deepEqual([e('geometryPlane').value, e('geometryLayer').value], ['xz', '13']); // opens across the pad
    a.config = context.TE.completeModel({...structuredClone(a.config), materials: [...a.config.materials, {...a.config.materials[0], name: 'Other'}]}); a.selected = 1;
    const painted = () => a.config.materialMap.filter(m => m === 1).length;
    e('geometryPlane').value = 'xy'; e('paintThrough').checked = false; a.paintCell(TE.section(a.config, 'xy', 6).cell(3, 3)); assert.equal(painted(), 1);
    e('paintThrough').checked = true; a.paintCell(TE.section(a.config, 'xy', 6).cell(3, 3)); assert.equal(painted(), 12);
    e('geometryPlane').value = 'yz'; a.paintCell(TE.section(a.config, 'yz', 0).cell(9, 0)); assert.equal(painted(), 36);
    const small = {...a.config, nx: 8, ny: 8, nz: 4, materials: a.config.materials.slice(0, 1), materialMap: Array(256).fill(0)};
    for (const [id, value] of Object.entries({resultPlane: 'xy', field: 'temperature', harmonic: '0', representation: 'amplitude', profileField: 'temperature', profileTime: '0', terminalTrace: 'voltage'})) e(id).value = value;
    const r = context.TE.runModel(small); a.accept(r);
    assert.equal(e('resultSection').hidden, false); assert.match(e('resultLayerText').textContent, /layer \d+ of 4/);
    assert.equal(e('resultLayerIndex').textContent, String(e('resultLayer').value)); // the number above the handle
    const view = context.TE.section(small, 'xy', Number(e('resultLayer').value) - 1), before = context.TE.nodePosition(small, a.probe);
    assert(view.locate(a.probe).inside);
    e('resultCanvas').listeners.keydown({key: 'PageUp', preventDefault: noop});
    assert.notEqual(context.TE.nodePosition(small, a.probe)[2], before[2]);
    // One layer again: no section controls.
    e('preset').value = 'layers'; await a.loadPreset(); assert.equal(e('geometrySection').hidden, true);
  });
  await check('Exports of a volume: z columns, Jz and qz, three sections through the probe', async () => {
    const c = box({nx: 5, ny: 4, nz: 3}, {hall: 5e-6}); c.magneticFieldY = 1;
    const r = TE.runModel(c), files = await TE.completeResultsFiles(r, {probe: TE.probeNode(c, {x: .4, y: .5, z: 1})}),
      text = async name => { const d = files.find(f => f.name === name).data; return typeof d === 'string' ? d : d.text(); },
      nodes = (await text('nodes.csv')).trim().split(/\r?\n/), cells = (await text('cells.csv')).trim().split(/\r?\n/);
    assert(nodes[0].includes('z_m') && nodes.length === 1 + 6 * 5 * 4 && cells[0].endsWith('k,z_center_m') && cells.length === 1 + 60);
    for (const plane of ['xy', 'xz', 'yz']) assert(files.some(f => f.name.startsWith('figures/temperature') && f.name.endsWith(`-${plane}.svg`)), plane);
    assert(files.some(f => /Jz/.test(f.name)) && !dcFiles.some(f => /Jz|-xy\.svg/.test(f.name)));
    const report = await text('report.html'); assert(report.includes('TE_Lab') && report.includes('5 × 4 × 3'));
  });
  await check('Projects: a volume round trip', async () => {
    assert.deepEqual([TE.projectFormat, TE.projectVersion, TE.modelVersion], ['TE_Lab_project', 4, 4]);
    const c = box({nx: 5, ny: 4, nz: 3}), r = TE.runModel(c), probe = TE.probeNode(c, {x: .4, y: .5, z: 1}),
      project = await TE.readProjectZip(await TE.zipFiles([...await TE.completeResultsFiles(r, {probe}), {name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: 4, kind: 'single', selectedIndex: 0, view: savedView({probe}), bodeOptions: null})}]));
    assert.deepEqual(project.result, r); assert.equal(project.view.probe, probe);
  });
  await check('3D examples: the couple and the contact pad reach the values they state', async () => {
    const couple = TE.completeModel(await app.coupleConfig()), r = TE.runModel(couple), planar = TE.runModel(TE.completeModel(await app.moduleConfig()));
    assert.deepEqual(TE.validateConfig(couple), []); assert.equal(TE.nodeCount(couple), 10920);
    assert.equal(r.terminalVoltage.toFixed(3), '0.086'); assert.equal(r.electricalPower.toFixed(2), '0.34');
    const top = (res, z) => res.temperature[TE.probeNode(res.config, {x: .5, y: 1, z})];
    assert.equal(top(r, .5).toFixed(1), '236.7'); assert.equal(top(planar, 0).toFixed(1), '236.3');
    const pad = TE.completeModel(app.padConfig()), p = TE.runModel(pad), T = (x, y, z) => p.temperature[TE.probeNode(pad, {x, y, z})];
    assert.equal(T(.5, .5, 1).toFixed(1), '286.8'); assert.equal(T(0, 0, 1).toFixed(1), '297.7');
    assert.equal(T(.5, .5, 0), 300);
  });
  await check('Benchmarks: Peltier leg, electrical constriction, Joule-heated cube and planar Hall effect against their references', async () => {
    const largest = values => values.reduce((m, v) => Math.max(m, v), -Infinity), smallest = values => values.reduce((m, v) => Math.min(m, v), Infinity),
      at = (r, field, x, y, z) => r[field][TE.probeNode(r.config, {x, y, z})];
    // Jaegle (2008) and COMSOL: 212.26 K and 49.1 mV. A heat load on the cold end follows the balance of the leg.
    const leg = TE.completeModel(await app.peltierLegConfig()), cooled = TE.runModel(leg);
    assert.equal(smallest(cooled.temperature).toFixed(2), '212.26'); assert.equal((cooled.terminalVoltage * 1e3).toFixed(1), '49.1');
    assert.equal(cooled.config.materials[1].sigma, 1.1e5); assert.deepEqual([leg.nx, leg.ny, leg.nz], [4, 4, 60]);
    const cold = (I, load) => { const L = 5.8e-3, A = 1e-6, K = 1.6 * A / L, R = L / (1.1e5 * A); return (I * I * R / 2 + K * 273.15 + load) / (2e-4 * I + K); };
    close(cold(.7, 0), 212.26, 2e-5, 'balance of the leg');
    for (const [I, load] of [[.7, .01], [.8, 0], [.85, 0]]) {
      const c = structuredClone(leg); c.electrical.value.bias = I; c.thermal.front.value.bias = -load / 1e-6;
      close(smallest(TE.runModel(c).temperature), cold(I, load), 1e-4, `cold end at ${I} A with ${load} W`);
    }
    // Kohlrausch: ΔT + β·ΔT²/2 = σU²/(8k), whatever the shape of the conductor.
    const neck = TE.completeModel(app.constrictionConfig()), {sigma, k} = neck.materials[0], G = sigma * neck.electrical.value.bias ** 2 / (8 * k);
    assert.equal(G.toFixed(6), '62.500000'); assert.equal(neck.materialMap.filter((m, cell) => m === 0 && cell % neck.nx === neck.nx / 2).length, 16, 'cells of the neck');
    const heated = TE.runModel(neck), rise = r => largest(r.temperature) - 300;
    assert.equal(rise(heated).toFixed(2), '62.47'); close(at(heated, 'temperature', .5, .5, .5) - 300, rise(heated), 1e-9, 'hottest in the middle of the neck');
    const variant = change => { const c = structuredClone(neck); change(c); return TE.runModel(c); };
    const bar = variant(c => { c.materialMap.fill(0); }), hot = variant(c => { c.materials[0].beta = .01; }), vacuum = variant(c => { c.materials[1].k = 1e-6; });
    close(rise(bar), G, 1e-6, 'plain bar'); close(rise(vacuum), G, 1e-6, 'no heat through the wall'); close(rise(hot), 50, 1e-3, 'β = 0.01');
    assert(bar.current > 4 * heated.current, 'the shape sets the current');
    // Cube: the series, summed here, and second-order convergence to it.
    let sum = 0; for (let l = 1; l < 80; l += 2) for (let m = 1; m < 80; m += 2) for (let n = 1; n < 80; n += 2) sum += (-1) ** ((l + m + n - 3) / 2) / (l * m * n * (l * l + m * m + n * n));
    const cube = TE.completeModel(app.cubeConfig()), exact = 64 / Math.PI ** 5 * sum * 1e9 * 1e-6 / 2, center = r => at(r, 'temperature', .5, .5, .5) - 300;
    assert.equal(exact.toFixed(2), '28.11');
    const fine = center(TE.runModel(cube)), coarse = center(TE.runModel(TE.remeshConfig(cube, {nx: 10, ny: 10, nz: 10, lx: cube.lx, ly: cube.ly, depth: cube.depth})));
    assert.equal(fine.toFixed(2), '28.00'); close((4 * fine - coarse) / 3, exact, 2e-4, 'extrapolated cube');
    // Planar Hall voltage in the plane, even in B; the ordinary Hall voltage across the thickness is odd.
    const planar = TE.completeModel(await app.planarHallConfig()), g = planar.materials[0], B = planar.magneticFieldX, I = planar.electrical.value.bias;
    close(B * Math.SQRT2, .5, 1e-12, '|B|'); assert.equal(planar.magneticField, 0);
    const expected = -g.magnetoresistance * B * B * I / (g.sigma * planar.depth), hall = r => at(r, 'voltage', .5, .5, 1) - at(r, 'voltage', .5, .5, 0);
    assert.equal((expected * 1e6).toFixed(1), '-114.8');
    for (const [sx, sy] of [[1, 1], [-1, -1], [1, -1]]) {
      const r = TE.runModel({...planar, magneticFieldX: sx * B, magneticFieldY: sy * B});
      close(TE.hallVoltage(r).value, sx * sy * expected, 2e-4, 'planar Hall voltage'); close(hall(r), sy * g.hall * B * I / planar.ly, 1e-4, 'ordinary Hall voltage');
    }
    assert(Math.abs(TE.hallVoltage(TE.runModel({...planar, magneticFieldX: 2 * B, magneticFieldY: 0})).value) < 1e-9 * Math.abs(expected), 'no planar voltage with the field along the bar');
  });
  await check('Expected values stated by the narrow-contact, Joule 2ω and 3ω examples', async () => {
    const {context, app: a, el: e} = appContext({preset: 'layers'}), example = async name => { e('preset').value = name; await a.loadPreset(); return JSON.parse(JSON.stringify(a.config)); },
      size = z => Math.hypot(z.re, z.im);
    // Heat equation along x between ends at 300 K, driven at 2ω: complex cosh and tanh of z = κL/2 = m(1 + i).
    const response = (c, I) => {
      const {rho, Cp, k, sigma} = c.materials[0], w = 4 * Math.PI * c.frequency * rho * Cp, q = (I / (c.ly * c.depth)) ** 2 / (2 * sigma), m = Math.sqrt(w / (2 * k)) * c.lx / 2,
        ch = [Math.cosh(m) * Math.cos(m), Math.sinh(m) * Math.sin(m)], sh = [Math.sinh(m) * Math.cos(m), Math.cosh(m) * Math.sin(m)],
        over = ([a1, b1], [a2, b2]) => [(a1 * a2 + b1 * b2) / (a2 * a2 + b2 * b2), (b1 * a2 - a1 * b2) / (a2 * a2 + b2 * b2)],
        amplitude = ([re, im]) => ({size: q / w * Math.hypot(1 - re, im), phase: (Math.atan2(-im, 1 - re) - Math.PI / 2) * 180 / Math.PI});
      return {dc: q * c.lx ** 2 / (8 * k), middle: amplitude(over([1, 0], ch)), mean: amplitude(over(over(sh, ch), [m, m]))};
    };
    const joule = await example('joule'), j = response(joule, 1), rj = TE.runModel(joule), node = TE.probeNode(joule, {x: .5, y: .5, z: .5});
    assert.deepEqual([j.dc.toFixed(4), j.middle.size.toFixed(3), j.middle.phase.toFixed(0)], ['0.3125', '0.192', '-54']);
    const second = rj.harmonics.temperature[2][node];
    close(rj.harmonics.temperature[0][node].re - 300, j.dc, 1e-4, 'DC rise'); close(size(second), j.middle.size, 7e-3, '2ω amplitude');
    assert.equal(size(second).toFixed(3), '0.191'); assert(Math.abs(Math.atan2(second.im, second.re) * 180 / Math.PI - j.middle.phase) < .5);
    const nonlinear = await example('nonlinear'), n = response(nonlinear, .2), V3 = .2 * (nonlinear.lx / (1e5 * nonlinear.ly * nonlinear.depth)) * .01 * n.mean.size / 2;
    assert.deepEqual([(n.mean.size * 1e3).toFixed(2), (V3 * 1e9).toFixed(1)], ['5.16', '51.6']);
    const third = nx => size(TE.runModel(TE.remeshConfig(nonlinear, {nx, ny: 1, nz: 1, lx: nonlinear.lx, ly: nonlinear.ly, depth: nonlinear.depth})).harmonics.terminalVoltage[3]);
    assert.equal((third(12) * 1e9).toFixed(1), '51.0'); close(third(48), V3, 2e-3, '3ω voltage on a finer mesh');
    // Narrow contact: the balance of both halves in 1D, and the constriction of the copper from conformal mapping.
    const narrow = await example('spreading'), wide = structuredClone(narrow), r = TE.runModel(narrow); wide.electrical.sourceRange = [0, 1];
    assert.equal((r.terminalVoltage * 1e3).toFixed(2), '1.11'); assert.equal(r.temperature[TE.probeNode(narrow, {x: .5, y: .5, z: .5})].toFixed(2), '299.99'); assert.equal(r.temperature[TE.probeNode(narrow, {x: 1, y: .5, z: .5})].toFixed(2), '300.53');
    const I = .1, area = 1e-6, half = 1e-3, copper = TE.libraryCopper, Rc = half / (copper.sigma * area), Rb = half / (1e5 * area), Kc = copper.k * area / half, Kb = 1.5 * area / half, H = 1e4 * area, da = 2e-4 - copper.alpha,
      A11 = Kc + Kb + da * I, A22 = H + Kb - 2e-4 * I, b1 = Kc * 300 + I * I * (Rc + Rb) / 2, b2 = H * 300 + I * I * Rb / 2, D = A11 * A22 - Kb * Kb, Tj = (b1 * A22 + Kb * b2) / D, Tx = (A11 * b2 + Kb * b1) / D;
    assert.equal(Tj.toFixed(2), '299.99'); assert.equal(Tx.toFixed(2), '300.53');
    close(r.terminalVoltage, I * (Rc + Rb) + 2e-4 * (Tx - Tj) + copper.alpha * (Tj - 300), 1e-3, 'terminal voltage');
    const extra = scale => { const mesh = {nx: 12 * scale, ny: 8 * scale, nz: 1, lx: narrow.lx, ly: narrow.ly, depth: narrow.depth}; return TE.runModel(TE.remeshConfig(narrow, mesh)).terminalVoltage - TE.runModel(TE.remeshConfig(wide, mesh)).terminalVoltage; },
      constriction = I * Math.log(1 / Math.sin(Math.PI / 4)) / (Math.PI * copper.sigma * narrow.depth), extras = [1, 2, 4].map(extra);
    assert.equal((constriction * 1e6).toFixed(2), '0.19'); assert.deepEqual(extras.map(v => (v * 1e6).toFixed(2)), ['0.11', '0.15', '0.17']);
    close(2 * extras[2] - extras[1], constriction, .02, 'constriction of the narrow contact, extrapolated');
  });
  // ---- Insulating layers, thin films, time steps, heat through the faces ----
  const libFile = name => JSON.parse(fs.readFileSync(path.join(root, 'lib', name + '.json'), 'utf8')).material,
    signal = (bias, amplitude = 0) => ({bias, amplitude, phase: 0}),
    faces = given => ({...allSides(zeroFlux), ...given}),
    // The startup leg between copper contacts, on a mesh that keeps its regions.
    leg = (extra = {}, nx = 12) => { const c = TE.defaultModel(); return Object.assign(TE.remeshConfig(c, {nx, ny: 1, nz: 1, lx: c.lx, ly: c.ly, depth: c.depth}), extra); };
  await check('A conductor between insulating layers: potential and current follow from the series resistances, a warning beyond the resolved contrast', () => {
    for (const kernel of [TE.compiledKernel, null]) for (const [kind, contrast] of [['voltage', 1e11], ['voltage', 1e13], ['voltage', 1e15], ['current', 1e13]]) {
      const sigma = 4e7 / contrast, R = (3e-3 / 4e7 + 2e-3 / sigma) / 2e-6, c = box({nx: 30, ny: 6, nz: 1, lx: 5e-3, ly: 2e-3}); // metal, insulator, metal, insulator, metal: 1 mm each, 2 mm² across
      c.materials = [{...c.materials[0], k: 300, sigma: 4e7}, {...c.materials[0], name: 'Insulator', sigma}]; c.materialMap = c.materialMap.map((_, i) => Math.floor(i % 30 / 6) % 2);
      c.electrical = {...c.electrical, kind, value: signal(kind === 'voltage' ? 1 : 1 / R)};
      const r = TE.createCore(TE.defaults, kernel).runModel(c), middle = r.voltage[3 * 31 + 15], label = `${kind} control, contrast ${contrast}: ${middle} V of ${r.terminalVoltage} V, ${r.current * R} A·Ω`;
      assert(Math.abs(middle - .5) < 1e-4 && Math.abs(r.terminalVoltage - 1) < 1e-6 && Math.abs(r.current * R - 1) < 1e-6, label);
      assert.deepEqual(TE.modelWarnings(c).map(w => w.message), contrast > 1e14 ? [TE.leakageMessage] : [], label);
    }
  });
  await check('Conductors insulated from both contacts take the potential of their surroundings, in every solver, with and without a field', () => {
    // Equal small magnetoresistances switch the solvers of a field on and change no potential: B = 1 T has the exact solution of B = 0.
    const cores = [TE.compiledKernel, null].flatMap(kernel => [Infinity, 0].map(work => [`${kernel ? 'compiled' : 'JavaScript'}, direct up to ${work}`, Object.assign(TE.createCore(TE.defaults, kernel), {directWork: work})])),
      mapped = (nx, map, sigmas, ranges) => {
        const c = box({nx, ny: map.length / nx, nz: 1, lx: nx * 1e-4, ly: map.length / nx * 1e-4, materialMap: map, thermal: faces({left: fixedAt(300)})});
        return {...c, materials: sigmas.map((sigma, i) => ({...c.materials[0], name: `m${i}`, sigma, alpha: 0, beta: 0, k: 200, magnetoresistance: 1e-6})), electrical: {...c.electrical, kind: 'voltage', value: signal(1e-3), ...ranges}};
      },
      solve = (c, test) => { for (const [name, core] of cores) for (const magneticField of [0, 1]) test(core.runModel({...c, magneticField}), `${name}, ${magneticField} T`, 1 + 1e-6 * magneticField ** 2); };
    // Unequal layers: metal, insulator, metal, insulator, metal.
    const widths = [10, 8, 10, 5, 4], row = widths.flatMap((n, i) => Array(n).fill(i % 2)), nx = row.length;
    for (const ratio of [1e11, 1e14, 1e18]) {
      const c = mapped(nx, Array(4).fill(row).flat(), [4e7, 4e7 / ratio]), R = row.map(m => 1e-4 / c.materials[m].sigma / (c.ly * c.depth)), total = R.reduce((a, b) => a + b);
      solve(c, (r, label, factor) => {
        assert(Math.abs(r.current * total * factor / 1e-3 - 1) < 1e-6, `${label}, ratio ${ratio}: ${r.current * total / 1e-3} of the current`);
        for (let i = 0, left = 0; i <= nx; left += R[i++]) assert(Math.abs(r.voltage[2 * (nx + 1) + i] / 1e-3 - (1 - left / total)) < 1e-6, `${label}, ratio ${ratio}, node ${i}: ${r.voltage[2 * (nx + 1) + i]} V`);
      });
    }
    // A copper plate on alumina beside a strip that carries the current: half the voltage, by symmetry.
    for (const [nx, strip, gap, plate, rim] of [[30, 2, 3, 2, 5], [16, 2, 1, 2, 3], [24, 4, 1, 3, 2]]) {
      const ny = strip + gap + plate + 1, on = (i, j) => j < strip ? 0 : j >= strip + gap && j < strip + gap + plate && i >= rim && i < nx - rim ? 1 : 2,
        c = mapped(nx, Array.from({length: nx * ny}, (_, k) => on(k % nx, Math.floor(k / nx))), [1e5, 5.8e7, 1e-12], {sourceRange: [0, strip / ny], sinkRange: [0, strip / ny]});
      solve(c, (r, label) => { for (let i = rim; i <= nx - rim; i++) assert(Math.abs(r.voltage[(strip + gap) * (nx + 1) + i] / 1e-3 - .5) < 1e-6, `${label}, plate of ${nx} × ${ny}: ${r.voltage[(strip + gap) * (nx + 1) + i]} V`); });
    }
    // Irregular islands: the solvers agree. A solution that is still off by more than the limit after the corrections is refused.
    const islands = mapped(24, Array.from({length: 24 * 14}, (_, k) => (k * k * 7 + k * 13) % 11 < 3 ? 0 : 1), [1e6, 1e-10]); let first;
    solve(islands, (r, label, factor) => { first ??= r; assert(deviation(r.voltage, first.voltage) < 1e-6 && Math.abs(r.current * factor / first.current - 1) < 1e-6, `${label}: ${deviation(r.voltage, first.voltage)}, ${r.current} A`); });
    // Its message names the solver that did the work.
    const changed = structuredClone(TE.defaults); changed.solver.linear.correction.refusal = 0;
    const strict = Object.assign(TE.createCore(changed, null), {directWork: 0});
    for (const [magneticField, cause] of [[0, 'The conductances differ too much'], [1, 'The iterative solver for models in a magnetic field']]) {
      const s = strict.solverFromConfig({...islands, magneticField}); s.openCurrents = 0;
      assert.throws(() => s.solveSteady(), new RegExp('^Error: Electrical solve failed \\(The solver did not find the potentials\\.\\) ' + cause));
    }
  });
  await check('Insulated pads: several materials, thin films, covered and stacked pads, in every solver, steady and periodic', () => {
    // A model that is symmetric about its middle, with a temperature that is antisymmetric there (but for the small heat of the
    // current): the middle of every pad is at half the terminal voltage.
    const materials = [[5.8e7, 1.8e-6], [1e-12, 0], [1.1e5, 2e-4], [1e4, 4e-4]].map(([sigma, alpha], i) => ({...box().materials[0], name: `m${i}`, sigma, alpha, beta: 0, alphaSlope: 0, k: 50, hall: 0, nernst: 0, righiLeduc: 0, magnetoresistance: 1e-6})),
      wave = (bias, phase) => ({...fixedAt(bias), value: {bias, amplitude: 3, phase}}),
      run = (label, size, paint, nodes, {electrical, ...extra} = {}) => {
        const {nx, ny, nz} = size, base = box({...size, thermal: faces({left: fixedAt(310), right: fixedAt(300)}), materialMap: Array.from({length: nx * ny * nz}, (_, n) => paint(n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny))), ...extra});
        base.materials = materials; base.electrical = {...base.electrical, kind: 'open_circuit', sourceRange: [0, 2 / ny], sinkRange: [0, 2 / ny], ...electrical};
        for (const [kernel, work, magneticField] of [[TE.compiledKernel, Infinity, 0], [null, Infinity, 0], [TE.compiledKernel, Infinity, 1], [null, Infinity, 1], [TE.compiledKernel, 0, 1]]) {
          const r = Object.assign(TE.createCore(TE.defaults, kernel), {directWork: work}).runModel({...base, magneticField}), name = `${label}, ${kernel ? 'compiled' : 'JavaScript'}, direct up to ${work}, ${magneticField} T`,
            [V, U] = r.time ? [r.voltage, r.terminalVoltage] : [[r.voltage], [r.terminalVoltage]], span = biggest(V);
          V.forEach((v, s) => { for (const [j, k] of nodes) { const middle = v[(k * (ny + 1) + j) * (nx + 1) + nx / 2]; assert(Math.abs(middle - U[s] / 2) < 1e-5 * span, `${name}: ${middle} V of ${U[s]} V`); } });
          if (!r.time) assert(r.diagnostics.iterations <= 4, `${name}: ${r.diagnostics.iterations} iterations`);
        }
      };
    // A strip carries the contacts. Beside it: a leg between copper pads and a copper bar; a covered pad; a pad above another one.
    const nx = 24, ny = 14, wide = {nx, ny, lx: .012, ly: .007}, inside = (i, rim) => i >= rim && i < nx - rim,
      leg = (i, j) => j < 2 ? 0 : (j === 4 || j === 5) && inside(i, 3) ? (inside(i, 9) ? 3 : 0) : (j === 8 || j === 9) && inside(i, 4) ? 0 : 1,
      pad = (i, j) => j >= 4 && j < 8 && inside(i, 4);
    run('leg and bar, 1 mm', {...wide, nz: 1, depth: 1e-3}, leg, [[4, 0], [8, 0]]);
    run('leg and bar, 0.1 µm', {...wide, nz: 3, depth: 1e-7}, leg, [[4, 0], [8, 3]]);
    run('covered pad, 30 nm', {...wide, nz: 3, depth: 3e-8}, (i, j, k) => j < 2 || pad(i, j) && k === 0 ? 0 : 1, [[5, 0]]);
    run('stacked pads, 0.3 µm', {...wide, nz: 3, depth: 3e-7}, (i, j, k) => j < 2 ? 0 : pad(i, j) && k !== 1 ? (k ? 0 : 2) : 1, [[5, 0], [5, 3]]);
    // A line between the contacts, and below it a wide plate inside the insulator, in layers of 1 µm.
    const line = [6 / 14, 8 / 14], top = [.8, 1];
    run('plate below a line, 5 µm', {nx: 14, ny: 14, nz: 5, lx: 2.8e-4, ly: 1.4e-4, depth: 5e-6}, (i, j, k) => k === 2 && i > 0 && i < 13 && j > 0 && j < 13 || k === 4 && (j === 6 || j === 7) ? 0 : 1, [[2, 2], [7, 2], [12, 3]],
      {electrical: {sourceRange: line, sinkRange: line, sourceRange2: top, sinkRange2: top}});
    run('periodic', {nx: 12, ny: 9, nz: 1, lx: 6e-3, ly: 4.5e-3, depth: 1e-3}, (i, j) => j < 2 ? 0 : j === 3 && i >= 2 && i < 10 ? (i >= 4 && i < 8 ? 3 : 0) : j === 5 && i >= 3 && i < 9 ? 0 : 1, [[3, 0], [5, 0]],
      {mode: 'periodic', frequency: .5, samples: 64, thermal: faces({left: wave(305, 0), right: wave(295, 180)}), electrical: {kind: 'voltage', value: signal(1e-5)}});
  });
  // The exact solution. y·(V(a) − V(b) + e) is the current of a link. The nodes are taken out one by one (star to mesh):
  // conductances are only added and multiplied, so nothing cancels, whatever their ratio.
  const exact = ({n, x, linkA, linkB}, conductance, e, source, sink, U) => {
    const Y = Array.from({length: n}, () => new Float64Array(n)), E = Y.map(row => row.slice()), V = new Float64Array(n), left = new Set(V.keys()),
      add = (a, b, y, e) => { const sum = Y[a][b] + y, mean = E[a][b] + (e - E[a][b]) * y / sum; Y[a][b] = Y[b][a] = sum; E[a][b] = mean; E[b][a] = -mean; };
    conductance.forEach((y, k) => add(linkA[k], linkB[k], y, e[k]));
    const stars = [...V.keys()].filter(i => !source.includes(i) && !sink.includes(i)).sort((a, b) => x[a] - x[b]).map(node => {
      left.delete(node); const around = [...left].filter(i => Y[node][i]), sum = around.reduce((s, i) => s + Y[node][i], 0);
      around.forEach((a, p) => { for (const b of around.slice(p + 1)) add(a, b, Y[node][a] * Y[node][b] / sum, E[a][node] + E[node][b]); });
      return () => { V[node] = around.reduce((s, i) => s + Y[node][i] / sum * (V[i] - E[node][i]), 0); };
    });
    let unit = 0, driven = 0; for (const a of source) for (const b of sink) { unit += Y[a][b]; driven += Y[a][b] * E[a][b]; }
    const voltage = U ?? -driven / unit; for (const i of source) V[i] = voltage;
    stars.reverse().forEach(find => find()); return {V, voltage, unit, current: unit * voltage + driven};
  };
  // Random boxes of four materials in the last, insulating one, beside a strip of the first one between the contacts.
  const mixture = seed => {
    const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, below = n => Math.floor(random() * n), one = list => list[below(list.length)]; random(); random(); random();
    const [nx, ny, nz] = [6 + below(7), 5 + below(5), 1 + below(3)], all = [5.8e7, 1e6, 1e5, 1e3, 1, 1e-3, 1e-6, 1e-9, 1e-12], sigmas = [one(all.slice(0, 3)), one(all), one(all), one([1e-6, 1e-9, 1e-12, 1e-14])],
      c = box({nx, ny, nz, lx: nx * 1e-3, ly: ny * 1e-3, depth: nz * one([1e-3, 1e-4, 1e-6, 1e-8]), thermal: faces({left: fixedAt(300), right: fixedAt(300)}), materialMap: Array(nx * ny * nz).fill(3)});
    for (let boxes = 12; boxes--;) {
      const from = [below(nx), 1 + below(ny - 1), below(nz)], to = [from[0] + below(6), from[1] + below(5), from[2] + below(2)], m = below(4);
      c.materialMap.forEach((_, n) => { if ([n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny)].every((i, d) => i >= from[d] && i <= to[d])) c.materialMap[n] = m; });
    }
    c.materialMap = c.materialMap.map((m, n) => Math.floor(n / nx) % ny ? m : 0);
    c.materials = sigmas.map((sigma, i) => ({...c.materials[0], name: `m${i}`, sigma, alpha: (i - 1) * 1e-4, beta: i === 1 ? .004 : 0, k: 50, magnetoresistance: 1e-9}));
    c.electrical = {...c.electrical, kind: one(['open_circuit', 'voltage']), value: signal(1e-3), sourceRange: [0, 1 / ny], sinkRange: [0, 1 / ny]}; return c;
  };
  const cores = [[TE.compiledKernel, Infinity, 0], [null, Infinity, 0], [TE.compiledKernel, Infinity, 1], [null, Infinity, 1], [null, 0, 1]].map(([kernel, work, magneticField]) =>
    [`${kernel ? 'compiled' : 'JavaScript'}, direct up to ${work}, ${magneticField} T`, Object.assign(TE.createCore(TE.defaults, kernel), {directWork: work}), magneticField]);
  // Compares an electrical solution with the exact one.
  const agrees = (r, right, label) => {
    const span = biggest([...right.V, right.voltage]), off = r.V.reduce((most, v, n) => Math.max(most, Math.abs(v - right.V[n])), 0) / span; assert(off < 3e-7, `${label}: potentials off by ${off}`);
    assert(Math.abs(r.terminalVoltage - right.voltage) < 1e-8 * span && Math.abs(r.current - right.current) < 1e-8 * right.unit * span, `${label}: ${r.terminalVoltage} V, ${r.current} A, not ${right.voltage} V, ${right.current} A`);
  };
  await check('Random mixtures of conductors and insulators: every solver finds the exact potentials, also after a change of temperature', () => {
    const compare = (label, c, temperatures) => {
      const plain = TE.solverFromConfig(c), {mesh, source, sink} = plain, states = temperatures.map(at => {
        const T = Float64Array.from(mesh.x, (x, i) => at(x / c.lx, mesh.y[i] / c.ly, (mesh.z?.[i] ?? 0) / c.depth)), {p} = plain.properties(T);
        return [T, exact(mesh, p.g, p.alpha.map((a, k) => a * (T[mesh.linkA[k]] - T[mesh.linkB[k]])), source, sink, c.electrical.kind === 'voltage' ? 1e-3 : undefined)];
      });
      for (const [name, core, magneticField] of cores) {
        const solver = core.solverFromConfig({...c, magneticField});
        states.forEach(([T, right], i) => agrees(solver.electric(T, solver.properties(T).p, 0), right, `${label}, ${name}, temperature ${i + 1}`));
      }
    };
    for (const seed of [9, 21, 41, 55, 67, 78, 98, 99, 131, 163, 178, 199, 212, 226, 345, 346, 477, 536]) compare(`mixture ${seed}`, mixture(seed), [0, 5].map(swing => (x, y) => 310 - 10 * x + swing * Math.sin(4 * x + 3 * y)));
    // Layers of 10 nm whose conductivities follow the temperature: the changes that a pad causes around it are computed anew,
    // and what the corrections with the old ones have shown about the error no longer counts.
    for (const seed of [1696, 2835]) {
      const c = mixture(seed); for (const m of c.materials) m.beta = m.sigma > 1e6 ? .004 : m.sigma > 1e-3 ? -.004 : -.015;
      compare(`film ${seed}`, c, [[5, 3, 2], [12, -9, -4], [40, 8, 4]].map(([a, b, d]) => (x, y, z) => 300 + a * x + b * y + d * z));
    }
  });
  await check('Enclosed conductors: what counts as one, and how many solves their potentials take', () => {
    const plate = {nx: 12, ny: 10, nz: 1, lx: .012, ly: .01, depth: 1e-3}, film = {...plate, nz: 3, depth: 3e-8}, area = (i, j, [a, b, c, d]) => i >= a && i < b && j >= c && j < d,
      solver = (size, paint, sigmas, betas = []) => {
        const {nx, ny, nz} = size, c = box({...size, thermal: faces({left: fixedAt(300), right: fixedAt(300)}), materialMap: Array.from({length: nx * ny * nz}, (_, n) => { const [i, j, k] = [n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny)]; return j ? paint(i, j, k) : 0; })});
        c.materials = sigmas.map((sigma, i) => ({...c.materials[0], name: `m${i}`, sigma, beta: betas[i] ?? 0, k: 50})); c.electrical = {...c.electrical, kind: 'voltage', value: signal(1e-3), sourceRange: [0, .1], sinkRange: [0, .1]};
        return TE.solverFromConfig(c);
      },
      solve = (s, kelvin) => { // at one temperature; returns the number of solves
        const T = Float64Array.from(s.mesh.x, () => kelvin), {p} = s.properties(T), graphSolve = TE.graphSolve; let solves = 0, r;
        TE.graphSolve = (...a) => { solves++; return graphSolve(...a); }; try { r = s.electric(T, p, 0); } finally { TE.graphSolve = graphSolve; }
        agrees(r, exact(s.mesh, p.g, p.g.map(() => 0), s.source, s.sink, 1e-3), `${s.conductors.length} conductors at ${kelvin} K`); return solves;
      },
      core = [5, 7, 5, 7], frame = [3, 9, 3, 9], left = [3, 5, 4, 6], gap = [5, 6, 4, 6], right = [6, 8, 4, 6];
    // Nodes of each conductor: the columns of a film are none; a frame of poorer material counts if it conducts 10⁴ times better
    // than what is around it; two pads with a poorer bridge are two conductors, of which one contains the other.
    for (const [name, size, paint, sigmas, nodes] of [
      ['film', film, () => 0, [5.8e7], []], ['covered film', film, (i, j, k) => k ? 1 : 0, [5.8e7, 1e-12], []], ['covered pad', film, (i, j, k) => k === 1 && area(i, j, [4, 8, 4, 7]) ? 0 : 1, [5.8e7, 1e-12], [40]],
      ['pad in a conducting frame', plate, (i, j) => area(i, j, core) ? 0 : area(i, j, frame) ? 1 : 2, [5.8e7, 1e-3, 1e-14], [9, 49]], ['pad in an insulating frame', plate, (i, j) => area(i, j, core) ? 0 : area(i, j, frame) ? 1 : 2, [5.8e7, 1e-9, 1e-12], [9]],
      ['pad in a poor frame', plate, (i, j) => area(i, j, core) ? 0 : area(i, j, frame) ? 1 : 2, [5.8e7, 1e-7, 1e-13], [9, 49]], ['poor pad with the insulator above it', film, (i, j, k) => !k && area(i, j, [4, 8, 4, 7]) ? 1 : 2, [5.8e7, 1e-3, 1e-12], [80]],
      ['two pads with a bridge', plate, (i, j) => area(i, j, left) || area(i, j, right) ? 0 : area(i, j, gap) ? 1 : 2, [5.8e7, 1e-3, 1e-14], [18, 9]]]) {
      const s = solver(size, paint, sigmas); solve(s, 300); assert.deepEqual(s.conductors.map(c => c.nodes.length), nodes, name);
      // The node that is held lies in the pad, not in the insulator that belongs to it.
      if (name.startsWith('poor pad')) assert(s.mesh.z[s.conductors[0].node] < 1.5 * size.depth / size.nz, `node at ${s.mesh.z[s.conductors[0].node]} m`);
    }
    // Three pads between two insulators. A new temperature leaves constant conductances and the unit solution as they are. When
    // the resistivity of one insulator grows 100 times, the changes that a pad causes around it are computed anew.
    const pads = (i, j) => area(i, j, core) || area(i, j, [2, 4, 3, 5]) || area(i, j, [8, 11, 2, 4]) ? 0 : i < 6 ? 1 : 2, constant = solver(plate, pads, [5.8e7, 1e-9, 1e-9]), first = solve(constant, 300), {electricCache} = constant;
    assert(solve(constant, 350) < first && constant.electricCache === electricCache);
    const changing = solver(plate, pads, [5.8e7, 1e-9, 1e-9], [0, 1]); for (const kelvin of [300, 301, 350, 400, 401]) { const solves = solve(changing, kelvin); assert(solves <= 8, `${solves} solves at ${kelvin} K`); }
  });
  await check('Elements far wider than thick: a note in advance, a message instead of wrong potentials, and one layer solves the model', () => {
    const c = mixture(92), film = nz => ({...c, nz, lx: .01 * c.nx, ly: .01 * c.ny, depth: nz * 1e-9, materialMap: c.materialMap.slice(0, c.nx * c.ny * nz)}), notes = model => TE.modelWarnings(model).map(w => [w.path, /1E7 times the shortest one.*A thin film needs only one layer/.test(w.message)]);
    assert.deepEqual([notes(film(2)), notes(film(1)), notes(c)], [[['depth', true]], [], []]);
    const [compiled, plain, , , iterative] = cores.map(([, core, magneticField]) => () => core.runModel({...film(2), magneticField}));
    for (const run of [compiled, plain]) assert.throws(run, /^Error: Electrical solve failed \(The solver did not find the potentials\.\) The conductances differ too much.*One layer, or thicker ones, then help/);
    assert.throws(iterative, /^Error: Electrical solve failed .*The iterative solver for models in a magnetic field fails for some irregular mixtures.*Use fewer elements/);
    for (const [name, core, magneticField] of cores) {
      const s = core.solverFromConfig({...film(1), magneticField}), T = Float64Array.from(s.mesh.x, () => 300), {p} = s.properties(T); agrees(s.electric(T, p, 0), exact(s.mesh, TE.solverFromConfig(film(1)).properties(T).p.g, p.alpha.map(() => 0), s.source, s.sink, 1e-3), `one layer, ${name}`);
    }
  });
  await check('Peltier couple between copper-clad ceramic plates in air: the potentials are exact, also in the outer copper', () => {
    const [nx, ny, nz] = [14, 15, 3], c = box({nx, ny, nz, lx: 7e-4, ly: 7.5e-4, depth: 1.5e-4, thermal: faces({bottom: fixedAt(300)}), materialMap: Array.from({length: nx * ny * nz}, (_, n) => {
      const i = n % nx, j = Math.floor(n / nx) % ny, layer = Math.min(j, ny - 1 - j), side = Math.min(i, nx - 1 - i); // rows from the outer plates, columns from the sides
      return layer < 1 ? 0 : layer < 3 ? 1 : Math.floor(n / nx / ny) !== 1 ? 2 : layer < 5 ? ((j > 7 ? side >= 1 : side < 6) ? 0 : 2) : side < 1 || side > 5 ? 2 : i < 7 ? 3 : 4;
    })});
    c.materials = [[5.8e7, 1.8e-6, 400], [1e-12, 0, 180], [1e-14, 0, .026], [1.1e5, 2e-4, 1.6], [1.1e5, -2e-4, 1.6]].map(([sigma, alpha, k], i) => ({...c.materials[0], name: `m${i}`, sigma, alpha, k, magnetoresistance: 1e-9}));
    c.electrical = {...c.electrical, kind: 'voltage', value: signal(.01), sourceRange: [3 / ny, 5 / ny], sinkRange: [3 / ny, 5 / ny], sourceRange2: [1 / 3, 2 / 3], sinkRange2: [1 / 3, 2 / 3]};
    const plain = TE.solverFromConfig(c), {mesh, source, sink} = plain, T = Float64Array.from(mesh.y, y => 300 - 20 * y / c.ly), {p} = plain.properties(T), right = exact(mesh, p.g, p.alpha.map((a, k) => a * (T[mesh.linkA[k]] - T[mesh.linkB[k]])), source, sink, .01);
    for (const [name, core, magneticField] of cores) { const s = core.solverFromConfig({...c, magneticField}); agrees(s.electric(T, s.properties(T).p, 0), right, name); assert.deepEqual(s.conductors.map(c => c.nodes.length), [120, 120]); }
  });
  await check('Floating plate of two materials in a film: the currents that run around inside it do not disturb its potential', () => {
    // Seebeck voltages drive them, and they are many orders of magnitude larger than the currents around the plate.
    for (const [label, [nx, ny, nz], [width, height], [plate, part], materials, [along, across]] of [
      ['poor plug in a plate', [10, 7, 4], [5e-7, 5e-8], [[2, 8, 3, 7, 0], [5, 7, 4, 6]], [[3.7e7, -1.7e-6], [.01, 5e-4], [1e-12, 0]], [20, 0]],
      ['two metals, 5 K through the film', [8, 7, 4], [2e-4, 1e-8], [[1, 7, 2, 5, 1], [3, 5, 2, 5]], [[3.7e7, -1.7e-6], [5.8e7, 1.8e-6], [1e-14, 0]], [40, 5]]]) {
      const within = (i, j, [a, b, c, d]) => i >= a && i < b && j >= c && j < d, c = box({nx, ny, nz, lx: nx * width, ly: ny * width, depth: nz * height, thermal: faces({left: fixedAt(300), right: fixedAt(300 + along)}), materialMap: Array.from({length: nx * ny * nz}, (_, n) => {
        const [i, j, k] = [n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny)]; return !j ? 0 : !within(i, j, plate) || k !== plate[4] ? 3 : within(i, j, part) ? 2 : 1; })});
      c.materials = [[5.8e7, 1.8e-6], ...materials].map(([sigma, alpha], i) => ({...c.materials[0], name: `m${i}`, sigma, alpha, k: 50, magnetoresistance: 1e-9})); c.electrical = {...c.electrical, kind: 'voltage', value: signal(1e-5), sourceRange: [0, 1 / ny], sinkRange: [0, 1 / ny]};
      const plain = TE.solverFromConfig(c), {mesh, source, sink} = plain, T = Float64Array.from(mesh.x, (x, i) => 300 + along * x / c.lx - across * mesh.z[i] / c.depth), {p} = plain.properties(T), right = exact(mesh, p.g, p.alpha.map((a, k) => a * (T[mesh.linkA[k]] - T[mesh.linkB[k]])), source, sink, 1e-5);
      for (const [name, core, magneticField] of cores) { const s = core.solverFromConfig({...c, magneticField}); agrees(s.electric(T, s.properties(T).p, 0), right, `${label}, ${name}`); }
    }
  });
  await check('Comb of leads in a cross-section, far wider than thick: a solution that would be refused does not hide a better one', () => {
    // Metal films joined by short bridges of a semiconductor, insulator between them. In a field the banded LU first finds
    // potentials with a small error but large open currents.
    const rows = ['000000000001', '111111111111', '100000000000', '111121111111', '000000000001', '112111111111', '100000000000'], ny = rows.length, height = 5e-8;
    for (const [split, metal, insulator, bridge, shape] of [[3, 5.8e7, 1e-12, 1e4, 10 ** 3.5], [4, 3.7e7, 1e-12, 100, 4e3], [3, 3.7e7, 1e-16, 1e4, 1e4]]) {
      const nx = 12 * split, c = box({nx, ny, nz: 1, lx: nx * height * shape, ly: ny * height, thermal: faces({left: fixedAt(300)}), materialMap: rows.flatMap(row => Array.from({length: nx}, (_, i) => +row[Math.floor(i / split)]))});
      c.materials = [[metal, 2e-6], [insulator, 0], [bridge, 2e-4]].map(([sigma, alpha], i) => ({...c.materials[0], name: `m${i}`, sigma, alpha, k: 50, magnetoresistance: 1e-9}));
      c.electrical = {...c.electrical, kind: 'voltage', value: signal(1e-3), sourceRange: [0, 1 / ny], sinkRange: [2 / ny, 3 / ny]};
      const plain = TE.solverFromConfig(c), {mesh, source, sink} = plain, T = Float64Array.from(mesh.x, (x, i) => 300 + 5 * x / c.lx + 3 * mesh.y[i] / c.ly), {p} = plain.properties(T), right = exact(mesh, p.g, p.alpha.map((a, k) => a * (T[mesh.linkA[k]] - T[mesh.linkB[k]])), source, sink, 1e-3);
      for (const [name, core, magneticField] of cores) { const s = core.solverFromConfig({...c, magneticField}); agrees(s.electric(T, s.properties(T).p, 0), right, `${nx} elements, ${name}`); }
    }
  });
  await check('A solve corrects starting values that are wrong inside an insulator, where the residual does not show it', () => {
    // A metal strip and an insulator, both from contact to contact: the potential is linear in x.
    const c = box({nx: 16, ny: 12, nz: 1, thermal: faces({left: fixedAt(300)}), materialMap: Array.from({length: 192}, (_, n) => n < 16 ? 0 : 1)}, {sigma: 5.8e7, magnetoresistance: 1e-9});
    c.materials.push({...c.materials[0], name: 'Insulator', sigma: 1e-12});
    for (const [name, core, magneticField] of cores) {
      const s = core.solverFromConfig({...c, magneticField}), T = s.initial(); s.electric(T, s.properties(T).p, 0);
      const right = Array.from(s.mesh.x, x => 1 - x / c.lx), start = Float64Array.from(right, (V, i) => V + (s.mesh.y[i] > c.ly / 2 && V > 0 && V < 1 ? .001 * Math.sin(7 * i) : 0)),
        V = s.resumed(s.electricCache, new Float64Array(s.mesh.n), s.source.map(i => [i, 1]), start);
      assert(deviation([...V], right) < 1e-8, `${name}: ${deviation([...V], right)}`);
    }
    // A solver whose first solution holds a false current into a pad, which is then off by 0.07 V or more. Its corrections may remove
    // hardly any of it: that they change little does not mean that little is wrong. Or they are right but noisy: the later ones
    // only remove noise and change little, and that does not make the first solution right.
    const pad = 7 * 17 + 8, padded = {...c, materialMap: c.materialMap.map((m, n) => n % 16 > 4 && n % 16 < 11 && n > 80 && n < 128 ? 0 : m), materials: [1e6, 1].map((sigma, i) => ({...c.materials[i], sigma}))};
    for (const [name, core] of cores.slice(0, 2)) for (const [kind, drive, spoil] of [['stalled', {}, change => change.map(v => 1e-6 * v)], ['noisy', {kind: 'voltage', value: signal(1)}, change => { const noise = .002 * biggest([...change]); return change.map((v, i) => v && v + noise * Math.sin(7 * i)); }]]) {
      const {graphSolve} = core, driven = {...padded, electrical: {...c.electrical, ...drive}}, solver = core.solverFromConfig(driven), T = solver.initial(), {p} = solver.properties(T), spoiled = core.solverFromConfig(driven), right = solver.electric(T, p, 0).V;
      let wrong; core.graphSolve = (mesh, g, diagonal, rhs, fixed, options) => {
        if (options.atMost) return spoil(graphSolve(mesh, g, diagonal, rhs, fixed, options));
        return wrong = graphSolve(mesh, g, diagonal, rhs.map((current, i) => i === pad ? .003 : current), fixed, options);
      };
      try {
        if (kind === 'stalled') assert.throws(() => spoiled.electric(T, p, 0), /The solver did not find the potentials/, name);
        else { const {V} = spoiled.electric(T, p, 0); assert(Math.abs(V[pad] - right[pad]) < 1e-5 * right[pad], `${name}: ${V[pad]} V, not ${right[pad]} V`); }
      } finally { core.graphSolve = graphSolve; }
      assert(Math.abs(wrong[pad] - right[pad]) > .01, `${name}: ${wrong[pad]} V, not ${right[pad]} V`);
    }
  });
  await check('Poor conductors inside an insulator: the potentials stay exact while the temperatures and the conductivities change', () => {
    // A strip between the contacts, glass above it, and in the glass boxes that conduct 10⁵ to 10⁹ times better. Their potentials
    // hardly show in the open currents. The temperature swings at the left contact.
    const enclosed = ([nx, ny, nz], [dx, dy, dz], boxes, materials, U) => {
      const c = box({nx, ny, nz, lx: nx * dx, ly: ny * dy, depth: nz * dz, thermal: faces({left: fixedAt(300), right: fixedAt(320)}), materialMap: Array.from({length: nx * ny * nz}, (_, n) => {
        const at = [n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny)]; return at[1] ? boxes.some(([from, to]) => at.every((i, d) => i >= from[d] && i < to[d])) ? 1 : 2 : 0; })});
      c.materials = materials.map((m, i) => ({...c.materials[0], name: `m${i}`, k: 50, magnetoresistance: 1e-9, ...m}));
      c.electrical = {...c.electrical, kind: U ? 'voltage' : 'open_circuit', value: signal(U), sourceRange: [0, 1 / ny], sinkRange: [0, 1 / ny]}; return c;
    }, swing = Array.from({length: 6}, (_, i) => Math.sin(.4 * i)), warm = (x, s) => 300 + 20 * (x + s * (1 - x));
    for (const [label, c, states] of [
      ['two pads', enclosed([6, 9, 7], [1e-3, 3.3e-4, 1e-3], [[[1, 4, 4], [4, 5, 7]], [[4, 7, 4], [6, 9, 7]]], [{sigma: 1e8, beta: .0039}, {sigma: 1e-5}, {sigma: 1e-14}], 1e-3), swing.map(s => x => warm(x, s))],
      ['one pad, open circuit', enclosed([14, 9, 7], [1e-3, 2.3e-4, 6.8e-4], [[[12, 4, 3], [14, 7, 6]]], [{sigma: 1e5, beta: .0039, alpha: -1.5e-5}, {sigma: 1e-5}, {sigma: 7e-14}], 0), swing.map(s => x => warm(x, s))],
      // A pad that does not conduct at 300 K, where the first solve looks for the enclosed conductors.
      ['pad with a steep law', enclosed([12, 8, 1], [1e-4, 1e-4, 1e-4], [[[3, 3, 0], [10, 7, 1]]], [{sigma: 5.8e7, alpha: 1.8e-6}, {sigma: {type: 'linear', value: 1e-10, slope: 1e3}, alpha: 4e-4}, {sigma: 1e-12}], 1e-3), [() => 300, x => 300 + 100 * x]]]) {
      const plain = TE.solverFromConfig(c), {mesh, source, sink} = plain, solvers = cores.map(([name, core, magneticField]) => [name, core.solverFromConfig({...c, magneticField})]);
      states.forEach((temperature, i) => {
        const T = Float64Array.from(mesh.x, x => temperature(x / c.lx)), {p} = plain.properties(T), right = exact(mesh, p.g, p.alpha.map((a, k) => a * (T[mesh.linkA[k]] - T[mesh.linkB[k]])), source, sink, c.electrical.value.bias || undefined);
        for (const [name, solver] of solvers) agrees(solver.electric(T, solver.properties(T).p, 0), right, `${label}, ${name}, temperature ${i + 1}`);
        // A solve that is refused after a new search for conductors must not harm the next one, at the temperatures of the last.
        if (i && label === 'pad with a steep law') cores.forEach(([name, core], n) => {
          const solver = solvers[n][1], {graphSolve, cellSystem} = core, cold = new Float64Array(mesh.n).fill(300), held = solver.conductors.length;
          core.graphSolve = core.cellSystem = () => { throw new Error('refused by the check'); };
          try { assert.throws(() => solver.electric(cold, solver.properties(cold).p, 0), /refused by the check/); } finally { Object.assign(core, {graphSolve, cellSystem}); }
          assert(held === 1 && !solver.conductors.length, name + ' has searched the conductors again');
          agrees(solver.electric(T, solver.properties(T).p, 0), right, `${label}, ${name}, after a refused solve`);
        });
      });
    }
  });
  await check('BiCGStab in a field: many metal grains in a poor conductor, and strong heating at large Hall angles, against the banded LU', () => {
    const [iterative, direct] = [0, Infinity].map(directWork => Object.assign(TE.createCore(TE.defaults, null), {directWork}));
    // About 200 copper cells at random places. They are held as conductors, one more solve for each, only where BiCGStab fails.
    for (const [sigma, held] of [[.1, true], [10, true], [1000, false]]) {
      let a = 24; const random = () => (a = a * 48271 % 2147483647) / 2147483647, n = 28, c = box({nx: n, ny: n, nz: 1, lx: n * 1e-4, ly: n * 1e-4, depth: 1e-4, magneticField: 1, thermal: faces({left: fixedAt(310), right: fixedAt(300)}),
        materialMap: Array.from({length: n * n}, (_, i) => i < n ? 0 : random() < .25 && i >= 2 * n ? 1 : 2)}, {sigma: 1.1e5, alpha: 2e-4, hall: 1e-6});
      c.materials.push({...c.materials[0], name: 'Copper', sigma: 5.8e7, alpha: 1.8e-6, hall: -5e-11}, {...c.materials[0], name: 'Matrix', sigma, alpha: 0, hall: 0}); c.electrical = {...c.electrical, kind: 'voltage', value: signal(1e-3), sourceRange: [0, 1 / n], sinkRange: [0, 1 / n]};
      const [r, right] = [iterative, direct].map(core => {
        const s = core.solverFromConfig(c), T = Float64Array.from(s.mesh.x, x => 310 - 10 * x / c.lx), result = s.electric(T, s.properties(T).p, 0);
        assert.equal(s.conductors.length > 0, held && core === iterative, `matrix of ${sigma} S/m: ${s.conductors.length} grains held`); return result;
      });
      assert(deviation([...r.V], [...right.V]) < 1e-8 && Math.abs(r.current / right.current - 1) < 1e-8, `matrix of ${sigma} S/m: ${deviation([...r.V], [...right.V])}, ${r.current} A, not ${right.current} A`);
    }
    // The noise of the potentials must not hold up the nonlinear iteration.
    for (const [nx, ny, angle, share] of [[18, 9, 30, 1], [24, 12, 30, .5]]) {
      const d = TE.defaultModel(), c = TE.completeModel(TE.remeshConfig(d, {nx, ny, nz: 4, lx: d.lx, ly: d.ly, depth: d.depth})); c.magneticField = 1; c.electrical.value.bias *= share;
      for (const m of c.materials) if (m.sigma < 1e6) m.hall = angle / m.sigma;
      const [r, right] = [iterative, direct].map(core => core.runModel(c)); assert(r.diagnostics.iterations <= right.diagnostics.iterations + 2 && deviation(r.temperature, right.temperature) < 1e-9, `Hall angle ${angle}: ${r.diagnostics.iterations} iterations, not ${right.diagnostics.iterations}; ${deviation(r.temperature, right.temperature)}`);
    }
  });
  await check('Glass inside a metal film in a field: its potential lies between those of the metal around it', () => {
    const nx = 6, ny = 8, nz = 2, glass = (i, j, k) => i >= 2 && i < nx - 1 && j >= 2 && j < ny - 1 && k > 0;
    for (const kernel of [TE.compiledKernel, null]) for (const field of [[1, 1, 1], [-1.6, 1, -1.3]]) {
      const c = box({nx, ny, nz, lx: nx * 2e-4, ly: ny * 2e-4, depth: 1e-5, magneticFieldX: field[0], magneticFieldY: field[1], magneticField: field[2], materialMap: Array.from({length: nx * ny * nz}, (_, n) => Number(glass(n % nx, Math.floor(n / nx) % ny, Math.floor(n / nx / ny))))},
        {k: 8, sigma: 625000, alpha: -7e-5, hall: -4.91e-7, magnetoresistance: .094});
      c.materials.push({...c.materials[0], name: 'Glass', sigma: 1e-12, alpha: 0, hall: 0, magnetoresistance: 0}); c.electrical = {...c.electrical, kind: 'current', value: signal(1e-3), sinkRange: [0, .5]};
      const r = TE.createCore(TE.defaults, kernel).runModel(c), within = [], around = [];
      r.voltage.forEach((V, n) => { const i = n % (nx + 1), j = Math.floor(n / (nx + 1)) % (ny + 1), k = Math.floor(n / (nx + 1) / (ny + 1)); (i > 2 && i < nx - 1 && j > 2 && j < ny - 1 && k > 1 ? within : around).push(V); });
      assert(within.length === 8 && Math.max(...within) <= Math.max(...around) && Math.min(...within) >= Math.min(...around), `${field} T: ${within} V`);
    }
  });
  await check('Current-density map of a good conductor in series with a poor one: the terminal current, also with Seebeck voltages', () => {
    const c = box({nx: 12, ny: 4, nz: 1, thermal: faces({left: fixedAt(300), right: fixedAt(320)})}, {sigma: 5e7, alpha: 1e-5, k: 200});
    c.materials.push({...c.materials[0], name: 'Poor', sigma: 5e-5}); c.materialMap = c.materialMap.map((_, i) => Number(Math.floor(i % 12 / 4) === 1)); c.electrical = {...c.electrical, kind: 'voltage', value: signal(1)};
    for (const kernel of [TE.compiledKernel, null]) {
      const r = TE.createCore(TE.defaults, kernel).runModel(c), expected = r.current / (c.ly * c.depth);
      r.Jx.forEach((J, i) => assert(Math.abs(J / expected - 1) < 1e-5, `cell ${i}: ${J} of ${expected} A/m²`));
    }
  });
  await check('Thin films of several layers, with and without a field: the heat balance closes in the compiled and in the JavaScript solver', () => {
    for (const kernel of [TE.compiledKernel, null]) for (const name of ['Copper', 'Bi2Te3']) for (const magneticField of [0, 1]) {
      const material = libFile(name), c = box({nx: 10, ny: 6, lx: .02, ly: .01, depth: 1e-7, magneticField, thermal: faces({left: fixedAt(310), right: fixedAt(300)})});
      c.materials = [material]; c.electrical = {...c.electrical, kind: 'open_circuit'};
      const r = TE.createCore(TE.defaults, kernel).runModel(c), T = (310 + 300) / 2, U = -(material.alpha + material.alphaSlope * (T - 300)) * 10;
      assert(Math.max(...r.temperature) === 310 && Math.min(...r.temperature) === 300, `${Math.max(...r.temperature)} K`);
      if (!magneticField) assert(Math.abs(r.terminalVoltage / U - 1) < 1e-9, `${name}: ${r.terminalVoltage} V, not ${U} V`);
    }
    // Layers of 20 nm: the rounding of T alone leaves more heat open at a node than flows along the film.
    for (const kernel of [TE.compiledKernel, null]) {
      const c = box({nx: 20, ny: 4, nz: 5, lx: .02, ly: .004, depth: 1e-7, thermal: faces({left: fixedAt(300), right: fixedAt(320)})}, {k: 400, sigma: 5.8e7, alpha: 0, beta: 0});
      c.electrical = {...c.electrical, kind: 'voltage', value: signal(0)};
      const r = TE.createCore(TE.defaults, kernel).runModel(c);
      assert(r.diagnostics.iterations <= 4, `${r.diagnostics.iterations} iterations`);
      r.temperature.forEach((T, n) => assert(Math.abs(T - 300 - n % 21) < 1e-9, `node ${n}: ${T} K`));
    }
    // Heated by its own current, a film is as warm at any thickness: the rounding of the potential must not reach the temperature.
    const directWork = TE.directWork;
    try {
      for (const [core, work] of [[TE, directWork], [TE, 0], [TE.createCore(TE.defaults, null), directWork]]) for (const [name, density] of [['Copper', 1e8], ['Bi2Te3', 1e6]]) {
        core.directWork = work;
        const [thick, thin] = [1e-4, 1e-8].map(depth => {
          const c = box({nx: 8, ny: 6, lx: .02, ly: .01, depth, magneticField: 1, thermal: faces({left: fixedAt(300), right: fixedAt(300)})}); c.materials = [libFile(name)];
          c.electrical = {...c.electrical, kind: 'current', value: signal(density * .01 * depth)};
          return core.runModel(c);
        });
        assert(Math.max(...thick.temperature) > 301 && Math.abs(thin.energyResidual) < 1e-9 * thin.electricalPower, `${name}: ${thin.energyResidual} W`);
        assert(deviation(thin.temperature, thick.temperature) < 1e-9 && Math.abs(thin.terminalVoltage / thick.terminalVoltage - 1) < 1e-9, `${name}: ${deviation(thin.temperature, thick.temperature)}`);
      }
    } finally { TE.directWork = directWork; }
  });
  await check('Cycle jumps: the time steps next to a jump start from the right cycle', () => {
    // With the state after the jump as a reference, the first guess of the next cycle lay 200 K off, where copper has no conductivity.
    const c = leg({mode: 'periodic', frequency: 1, samples: 64, maxPeriods: 200}, 6);
    c.electrical = {...c.electrical, kind: 'voltage', value: signal(-.05, .01)};
    const [jumps, cycles] = [true, false].map(extrapolate => TE.solverFromConfig(c).solvePeriodic(1, {samples: 64, maxPeriods: 200, extrapolate}));
    assert(jumps.converged && cycles.converged && jumps.diagnostics.cycleExtrapolations > 0 && jumps.periods < cycles.periods, `${jumps.periods} and ${cycles.periods} cycles`);
    assert(deviation(jumps.harmonics.temperature[0].map(z => z.re), cycles.harmonics.temperature[0].map(z => z.re)) < 1e-8);
  });
  await check('Property laws: warnings name the temperature where they apply; a material that is only in the list does not block the model', () => {
    const at = (name, left, right, extra) => ({...leg(extra), materials: [libFile(name)], materialMap: Array(12).fill(0), thermal: faces({left: fixedAt(left), right: fixedAt(right)})}),
      warnings = c => { assert.deepEqual(TE.validateConfig(c), []); return TE.modelWarnings(c).map(w => w.message); };
    assert.match(warnings(at('Si_n_1e15', 180, 200)).at(-1), /^Si n-type, 1e15 cm-3: at 180 K the linear resistivity law gives 25 times the conductivity at 300 K, and it diverges at 175 K\./);
    assert.deepEqual([...warnings(at('Si_n_1e15', 200, 300)), ...warnings(at('Copper', 200, 200))], []); // 5 times
    // The Hall angle is judged at the temperatures of the model, not at 300 K.
    assert.match(warnings(at('Si_n_1e15', 200, 210, {magneticField: 2})).join(), /Hall angle σ\|R_H·Bz\| = 1\.3 at 200 K/);
    assert.match(warnings(at('Ge_n_1e15', 300, 300, {magneticField: 1})).join(), /= 0\.39 at 300 K/);
    assert.deepEqual([...warnings(at('Si_n_1e15', 300, 300, {magneticField: 2})), ...warnings(at('Ge_n_1e15', 450, 450, {magneticField: 1}))], []);
    assert.deepEqual([{...leg(), thermal: faces({left: {kind: 'convection', value: 400, h: 10}, right: {kind: 'convection', value: 350, h: 0}})}, {...leg(), thermal: faces({})},
      {...leg({mode: 'periodic'}), thermal: faces({top: {kind: 'temperature', value: signal(300, 20), h: 0}, left: {kind: 'convection', value: 900, h: 10}})}].map(TE.prescribedTemperatures), [[400, 400], [300], [280, 320]]);
    // Silicon has no resistivity left at 160 K: harmless in the list, refused in the mesh.
    const cold = leg({thermal: faces({left: fixedAt(160), right: fixedAt(150)})}), listed = {...cold, materials: [...cold.materials, libFile('Si_n_1e15')]};
    assert.deepEqual(TE.validateConfig(listed), []); assert.deepEqual(TE.runModel(listed).temperature, TE.runModel(cold).temperature);
    assert.deepEqual(TE.validateConfig({...listed, materialMap: listed.materialMap.with(5, 2)}).map(v => v.path), ['materials.2.sigma']);
    assert.deepEqual(TE.validateConfig({...listed, materials: [...cold.materials, {...libFile('Copper'), sigma: -1}]}).map(v => v.path), ['materials.2.sigma']);
    // A law without a valid value at 300 K: in the list it changes nothing.
    for (const type of ['linear', 'inverseLinear']) {
      const strange = {...cold, materials: [...cold.materials, {...libFile('Copper'), sigma: {type, value: 5e4, slope: type === 'linear' ? 100 : .01, reference: 900}}]};
      assert.deepEqual(TE.validateConfig(strange), []); assert.deepEqual(TE.modelWarnings(strange), TE.modelWarnings(cold)); assert.deepEqual(TE.runModel(strange).temperature, TE.runModel(cold).temperature);
      assert.deepEqual(TE.validateConfig({...strange, materialMap: strange.materialMap.with(5, 2)}).map(v => v.path), ['materials.2.sigma']);
    }
  });
  await check('Remeshing counts the elements that covered several materials; an electrode reaches the node that a rounded percentage means', () => {
    const c = leg(), mixed = nx => TE.mixedCells(c, TE.remeshConfig(c, {nx, ny: 1, nz: 1, lx: c.lx, ly: c.ly, depth: c.depth}));
    assert.deepEqual([24, 36, 48].map(mixed), [0, 0, 0]); assert([2, 3, 9, 10, 15, 20].every(nx => mixed(nx) > 0), [2, 3, 9, 10, 15, 20].map(mixed).join());
    const {context, app: a, el: e} = appContext({preset: 'layers'}); let nx = 20; Object.assign(a, {dirty: noop, history: noop, config: structuredClone(c)});
    a.applyGeometry = () => { a.config = context.TE.remeshConfig(a.config, {nx, ny: 1, nz: 1, lx: c.lx, ly: c.ly, depth: c.depth}); };
    a.applyMesh(); assert.match(e('status').textContent, new RegExp(`${mixed(20)} elements cover more than one material of the old mesh and took the one at their centre`));
    nx = 40; a.applyMesh(); assert.match(e('status').textContent, /The material regions keep their shares of the block\.$/);
    assert.deepEqual([[0, .3333], [.3334, 1], [0, .33], [.4, .6]].map(range => TE.electrodeExtent(12, range)), [[0, 4 / 12], [5 / 12, 1], [0, 3 / 12], [5 / 12, 7 / 12]]);
    assert.deepEqual(TE.electrodeExtent(720, [.1667, .3333]), [120 / 720, 240 / 720]);
    assert.deepEqual([[0, .33333], [.33334, 1], [0, .333], [.333333333, 1]].map(range => TE.electrodeExtent(12, range)), [[0, 4 / 12], [5 / 12, 1], [0, 3 / 12], [4 / 12, 1]]);
    assert.deepEqual([[5e-6, .5], [1.5e-6, .5]].map(range => TE.electrodeExtent(10, range)), [[.1, .5], [.1, .5]]); // 0.0005 % and 0.00015 %
    // Two contacts typed next to each other on one side with two decimals: a node between them belongs to the one that its rounded
    // position names. Exactly halfway it belongs to none.
    for (let count = 2; count <= 200; count++) for (let i = 1; i < count; i++) {
      const end = Math.floor(1e4 * i / count), rest = 1e4 * i % count / count;
      assert.deepEqual([[0, end / 1e4], [(end + 1) / 1e4, 1]].map(range => TE.onElectrode(count, range)(i)), [rest < .5, rest > .5], `node ${i} of ${count}`);
    }
    for (const [end, start] of [[.3333, .3334], [.33333, .33334], [.0833, .0834]]) {
      const pair = box({nz: 1, ny: 12}); Object.assign(pair.electrical, {sinkSide: 'left', sourceRange: [0, end], sinkRange: [start, 1]});
      assert(!TE.validateConfig(pair).some(error => /overlap/.test(error.message)), `0 to ${end}`);
    }
    // The report names the nodes where they differ from the typed range.
    const pad = box({nz: 1, ny: 12}); pad.electrical = {...pad.electrical, sourceRange: [.4, .6], sinkRange: [.25, 1]};
    const report = TE.resultReport(TE.runModel(pad)).html; assert(report.includes('y 40% to 60% (mesh nodes 41.6667% to 58.3333%)') && report.includes('y 25% to 100%') && !report.includes('y 25% to 100% ('));
  });
  await check('Heat through the faces: Peltier and Joule heat of a leg, the energy balance, projects', () => {
    const c = box({nx: 4, ny: 2, nz: 1, lx: 1e-3}, {k: 2, alpha: 2e-4}), sum = r => Object.values(r.faceHeat).reduce((s, v) => s + v, 0), near = (a, b) => assert(Math.abs(a - b) < 1e-12, `${a} W, not ${b} W`);
    const r = TE.runModel(c); near(r.faceHeat.left, -2e-4 * 300 * .2 + .5 * .04 * .01); near(r.faceHeat.right, 2e-4 * 300 * .2 + .5 * .04 * .01); // ∓αTI + ½I²R, with 0.2 A and 0.01 Ω
    near(sum(r), r.electricalPower + r.energyResidual); assert.deepEqual([r.faceHeat.top, r.faceHeat.back], [0, 0]);
    // An electrode next to other fixed faces: the Peltier heat crosses its own face only, also at the common nodes.
    const block = TE.runModel({...c, thermal: faces({left: fixedAt(300), right: fixedAt(300), top: fixedAt(300), bottom: fixedAt(300)})}), heat = block.faceHeat;
    near(heat.right - heat.left, 2 * 2e-4 * 300 * .2); near(heat.top, heat.bottom); near(sum(block), block.electricalPower + block.energyResidual);
    const half = TE.runModel({...block.config, electrical: {...block.config.electrical, sourceRange: [0, .5], sinkRange: [0, .5]}}).faceHeat; near(half.right - half.left, 2 * 2e-4 * 300 * .2);
    // Two fixed faces share the heat of their common edge.
    const corner = TE.runModel({...c, electrical: {...c.electrical, kind: 'open_circuit'}, thermal: faces({left: fixedAt(300), bottom: fixedAt(300), right: {kind: 'convection', value: signal(350), h: 500}})}); near(sum(corner), corner.electricalPower + corner.energyResidual);
    assert(corner.faceHeat.left > 0 && corner.faceHeat.bottom > 0 && corner.faceHeat.right < 0);
    const ac = TE.runModel({...c, mode: 'periodic', electrical: {...c.electrical, value: signal(.1, .2)}}); near(sum(ac), ac.diagnostics.cycleMeanPowerWatts + ac.diagnostics.cycleEnergyResidualWatts);
    const {faceHeat, ...without} = r, {back, ...five} = faceHeat; TE.checkProjectResult(r); TE.checkProjectResult(ac);
    // Only complete results open: the message names the missing entry.
    for (const heat of [undefined, null, [], {}]) assert.throws(() => TE.checkProjectResult({...without, faceHeat: heat}), /^Error: Incomplete result: faceHeat(\.left)? is missing\.$/);
    assert.throws(() => TE.checkProjectResult(without), /^Error: Incomplete result: faceHeat is missing\.$/); assert.throws(() => TE.checkProjectResult({...r, faceHeat: five}), /^Error: Incomplete result: faceHeat\.back is missing\.$/);
    for (const bad of [{...faceHeat, top: '0'}, {...faceHeat, front: NaN}]) assert.throws(() => TE.checkProjectResult({...r, faceHeat: bad}), /heat through the faces/);
    const {app: a, el: e} = appContext({preset: 'layers'}); a.accept(r); const note = e('diagnosticsNote').textContent;
    assert(note.includes('Energy balance: heat out − U·I = ') && note.includes('(U·I 4E-4 W)') && note.includes('Heat leaving through the faces: −X -11.8 mW, +X 12.2 mW.'), note);
    assert(TE.resultReport(r).html.includes('Heat leaving through a face'));
  });
  await check('Small differences, noise and mixed inputs are named: report digits, harmonics, Bode phase, Hall voltage, impedance, drift', () => {
    // 0.1 mK across the sample: scale, axis and probe need more digits than a table.
    const fine = TE.resultReport(TE.runModel({...box({nz: 1, thermal: faces({left: fixedAt(300.0001), right: fixedAt(300)})}), electrical: {...box().electrical, kind: 'open_circuit'}}), {probe: 4});
    assert(fine.html.includes('>300.0001</text>') && /Probe temperature \(K\)<\/td><td>300\.0000\d/.test(fine.html));
    // An AC current without bias heats at 0 and 2ω, and flows at ω: the other maps show noise.
    const joule = TE.runModel({...box({nz: 1, nx: 4, ny: 2}), mode: 'periodic', electrical: {...box().electrical, value: signal(0, .2)}});
    assert.deepEqual([0, 1, 2, 3].map(n => Boolean(TE.mapNoise(joule, 'temperature', n))), [false, true, false, true]);
    assert.deepEqual([0, 1, 2, 3].map(n => Boolean(TE.mapNoise(joule, 'J', n))), [true, false, true, true]); assert.equal(TE.mapNoise(dc, 'J', 0), '');
    const still = structuredClone(joule); for (const key of TE.vectorKeys(still.config, 'J')) for (const map of still.harmonics[key]) for (const z of map) z.re = z.im = 0;
    assert.deepEqual([0, 1, 2, 3].map(n => TE.mapNoise(still, 'J', n)), ['', '', '', '']); // an exact zero is not noise
    assert(TE.resultReport(joule).html.includes('may be numerical noise: below 1e-9 of the largest harmonic of this field'));
    assert.deepEqual([TE.bodePhaseFloor('temperature', 1e-12), TE.bodePhaseFloor('temperature', 1), TE.bodePhaseFloor('terminalVoltage', 1e-12)], [TE.defaults.display.phaseMap.absolute.temperature, 1, 1e-12]);
    // Hall voltage and probe difference use one rule: a voltage below the resolution of the electrical solve is zero in both.
    const bar = TE.runModel(hallBar({mat: {hall: -6e-4}, nx: 20, ny: 4})), quiet = {...bar, voltage: bar.voltage.map((_, i) => bar.terminalVoltage / 2 * (1 + i * 1e-16))};
    assert.equal(TE.hallSummary(bar).voltage.re, TE.fourTerminal(bar).voltage); assert(Math.abs(TE.hallSummary(bar).voltage.re) > 0);
    assert(TE.hallVoltage(quiet).value !== 0); assert.deepEqual([TE.hallSummary(quiet).voltage.re, TE.fourTerminal(quiet).voltage], [0, 0]);
    // U₁/I₁ is the impedance of the element only without a thermal AC input.
    const input = (side, value, h) => ({...joule.config, thermal: {...joule.config.thermal, [side]: {kind: h === undefined ? 'temperature' : 'convection', value, h: h ?? 0}}});
    assert.deepEqual([joule.config, input('left', signal(300, 1)), input('top', signal(300, 1), 5), input('top', signal(300, 1), 0)].map(c => Boolean(TE.impedanceNote(c))), [false, true, true, false]);
    // The notes appear in the report and on the page: in the table of the spectrum, at the Bode plot and below the map.
    const {app: a, el: e} = appContext({preset: 'layers', field: 'J', harmonic: '2', representation: 'amplitude', bodeQuantity: 'impedance', bodeHarmonic: '1', bodeReference: 'current', bodeNormalization: 'raw', bodeRepresentation: 'polar', bodeScale: 'physical', bodeFloor: '1e-12', bodeUnwrap: 'wrapped'}),
      both = TE.runModel(input('left', signal(300, 1))), text = TE.impedanceNote(both.config); e('bodeQuantity').querySelector = () => ({});
    for (const [r, shown] of [[both, true], [joule, false]]) {
      assert.equal(TE.resultReport(r).html.includes(text), shown); a.accept(r); assert.equal(e('spectrum').innerHTML.includes('also contains the voltage of the thermal AC input'), shown);
      a.sweepResult = {config: {...r.config, sweep: {enabled: true, spacing: 'log'}}, frequencies: [r.frequency], results: [r], status: 'complete'}; a.drawBode(); assert.equal(e('bodeNote').textContent.includes(text), shown, e('bodeNote').textContent); a.sweepResult = null;
    }
    a.drawResults(); assert(e('fieldCaption').textContent.endsWith(TE.mapNoise(joule, 'J', 2)), e('fieldCaption').textContent);
    assert(TE.resultReport(bar).html.includes('ΔV and R₄ include the Seebeck voltage when the probes differ in temperature.'));
    const faint = structuredClone(joule); faint.harmonics.temperature[2].fill({re: 1e-9, im: 0}); // below the noise of the temperature
    assert.deepEqual([joule, faint].map(r => TE.bodeRows([r], {quantity: 'temperature', harmonic: 2, reference: 'current', normalization: 'raw', phaseFloor: 1e-12, x: .5, y: .5, z: .5})[0].phase === null), [false, true]);
    // Without a thermal anchor a model is accepted where Peltier heat makes the swing and the Joule heat of a cycle is far smaller:
    // the page and the report name the drift. Where the drift itself is what changes, no harmonic is right: refused, however small it is.
    const free = (alpha, peak, frequency) => { const c = {...box({nz: 1, nx: 4, ny: 2, thermal: faces({})}), mode: 'periodic', frequency, electrical: {...box().electrical, value: signal(0, peak)}}; c.materials = c.materials.map(m => ({...m, alpha})); return TE.runModel(c); };
    assert.throws(() => free(0, .05, 1e5), e => e.unconverged && e.message.includes(TE.anchorHint));
    const drifting = free(2e-4, 1e-3, 100), first = r => Math.max(...r.harmonics.temperature[1].map(z => Math.hypot(z.re, z.im))) / r.config.electrical.value.amplitude;
    assert(Math.abs(first(free(2e-4, 1e-4, 100)) / first(drifting) - 1) < 1e-3, 'the 1ω temperature is proportional to the current');
    assert(drifting.converged && drifting.diagnostics.cycleMeanPowerWatts > 0); a.accept(drifting); assert(e('diagnosticsNote').textContent.includes(TE.driftNote)); assert(TE.resultReport(drifting).html.includes(TE.driftNote));
    a.accept(joule); assert(!e('diagnosticsNote').textContent.includes(TE.driftNote)); assert(!TE.resultReport(joule).html.includes(TE.driftNote));
  });
  await check('A periodic run is accepted by what its cycle shows: the mean temperature, however small the signal and high the frequency', () => {
    // An AC current heats a bar between two faces at 300 K: the mean rise is that of the DC current of the same RMS value.
    // At a high frequency it takes many cycles to build up, each of which changes less than any fixed tolerance.
    const bar = (extra, value) => ({...box({nx: 12, ny: 2, nz: 1, lx: 1.2e-3, ly: 2e-4, depth: 1e-4}), ...extra, electrical: {...box().electrical, value}}), rise = T => T[6] - 300;
    for (const peak of [.01, 1e-4]) {
      const exact = rise(TE.runModel(bar({}, signal(peak / Math.SQRT2))).temperature);
      for (const frequency of [1, 1e4, 1e8]) {
        const r = TE.runModel(bar({mode: 'periodic', frequency}, signal(0, peak))), found = rise(r.harmonics.temperature[0].map(z => z.re));
        assert(r.converged && r.periods <= 10 && Math.abs(found / exact - 1) < (peak === .01 ? 1e-4 : 1e-2), `${peak} A at ${frequency} Hz: ${found} K of ${exact} K in ${r.periods} cycles`);
      }
    }
    // A small signal on a DC bias responds in proportion to it: the steps and the electrical solutions are then solved more exactly.
    const biased = (amplitude, frequency, samples = 64) => TE.runModel({...TE.defaultModel(), mode: 'periodic', frequency, samples, electrical: {...TE.defaultModel().electrical, value: signal(2, amplitude)}});
    // Below the rounding, the error stays under the one that the warning gives.
    for (const [amplitude, frequency, samples] of [[2e-6, 20, 64], [1e-7, 1, 64], [1e-9, 1e3, 256]]) {
      const small = biased(amplitude, frequency, samples), large = biased(2e-3, frequency, samples), scale = amplitude / 2e-3, first = small.harmonics.temperature[1];
      const error = Math.max(...first.map((z, i) => Math.hypot(z.re - scale * large.harmonics.temperature[1][i].re, z.im - scale * large.harmonics.temperature[1][i].im))) / Math.max(...first.map(z => Math.hypot(z.re, z.im)));
      const swing = small.warnings.find(w => /swing/.test(w.message)), stated = swing ? Number(/up to about ([\d.E+-]+) %/.exec(swing.message)[1]) / 100 : 1e-4;
      assert.equal(!!swing, amplitude === 1e-9);
      assert(small.converged && small.periods <= 15 && error < stated, `2 A and ${amplitude} A at ${frequency} Hz: 1ω off by ${error} after ${small.periods} cycles`);
    }
    // Heat transfer so strong that the face takes the temperature outside: no rounding of it blocks the heat balance.
    const strong = h => TE.runModel({...bar({}, signal(.01)), thermal: faces({left: fixedAt(300), right: {kind: 'convection', value: signal(310), h}})});
    for (const h of [1e12, 1e18]) assert(Math.abs(strong(h).temperature[12] - 310) < 1e-6);
  });
  // Steady states of a bar with constant properties, from its left to its right end: k·T″ + J²/σ = 0, and each end gives off the
  // Peltier heat α·J·T of the current that leaves it. The nodal temperatures of the numerical solution are then exact.
  const bar = {k: 1.5, sigma: 1e5, length: 2e-3},
    barModel = (alpha, nz, ends, electrical, extra = {}) => {
      const c = box({nx: 10, ny: 2, nz, lx: bar.length, ly: 1e-3, depth: 1e-3, thermal: faces(ends), ...extra}, {k: bar.k, sigma: bar.sigma, alpha, rho: 7000, Cp: 200, beta: 0, alphaSlope: 0});
      return {...c, electrical: {...c.electrical, ...electrical}};
    },
    // T1: temperature of the left end, slope: that of T there.
    profile = (T1, slope, J) => x => T1 + slope * x - J * J * x * x / (2 * bar.sigma * bar.k),
    offBy = (r, x, exact) => Math.max(...(r.time ? r.harmonics.temperature[0].map(z => z.re) : r.temperature).map((T, i) => Math.abs(T - exact(x[i]))));
  await check('Bar cooled by convection at its ends: every steady state is found and exact, up to the largest current that has one', () => {
    // Above that current the Peltier heat of the hot end grows faster with its temperature than convection and conduction take it away.
    const {k, sigma, length: L} = bar; let followed = 0;
    for (const merit of [1, 3]) for (const h of [1, 10, 100]) {
      const alpha = Math.sqrt(merit * k / (sigma * 300)), limit = Math.sqrt(2 * h * k / L + h * h) / alpha, air = {kind: 'convection', value: signal(300), h},
        run = (nz, kind, value) => {
          const s = TE.solverFromConfig(barModel(alpha, nz, {left: air, right: air}, {kind, value: signal(value)})), {follow} = s;
          s.follow = (...args) => { followed++; return follow.apply(s, args); }; return [s.solveSteady(), s.mesh.x];
        };
      for (const share of [.2, .4, .6, .75]) {
        const J = share * limit, heat = J * J * L / sigma,
          T1 = ((alpha * J - h) * (300 * h * L / k + heat * L / (2 * k)) - 600 * h - heat) / (((alpha * J) ** 2 - h * h) * L / k - 2 * h), exact = profile(T1, ((alpha * J + h) * T1 - 300 * h) / k, J);
        for (const nz of [1, 2]) for (const [kind, value] of [['current', J * 1e-6], ['voltage', J * L / sigma + alpha * (exact(L) - T1)]]) {
          const [r, x] = run(nz, kind, value), off = offBy(r, x, exact); assert(off < 1e-7, `ZT ${merit}, h = ${h}, ${share} of the largest current, ${kind} control, ${nz} layers: ${off} K off`);
        }
      }
      for (const nz of [1, 2]) assert.throws(() => run(nz, 'current', 1.05 * limit * 1e-6), /^Error: No steady state found: followed in time, the block is at [\d.E–-]+ K and still changes by up to [\d.E-]+ K\/s\. /);
    }
    assert(followed > 12, `${followed} runs followed the block in time`); // the 12 without a steady state, and some that find theirs so
  });
  await check('Unstable steady states are not returned: a bar cooled beyond its largest current, a plate with a hot channel', () => {
    // Heat q is drawn from the left end, the right end is at 300 K, and the current flows to the left. From J = k/(α·L) on, the
    // least warming of the left end adds more Peltier heat than conduction takes away. An exact steady state exists there too.
    const {k, sigma, length: L} = bar, alpha = Math.sqrt(k / (sigma * 300));
    for (const [share, draw, stable] of [[.5, .2, true], [.9, .8, true], [1.2, 2.2, false], [1.5, 3, false], [2, 5, false]]) {
      const J = -share * k / (alpha * L), q = draw * k * 300 / L, T1 = (300 - q * L / k + J * J * L * L / (2 * sigma * k)) / (1 - share), exact = profile(T1, (alpha * J * T1 + q) / k, J);
      assert(T1 > 300 && Math.abs(exact(L) - 300) < 1e-9);
      for (const [nz, mode, limit] of [[1, 'steady', 1e-7], [2, 'steady', 1e-7], [1, 'periodic', 2e-3]]) {
        const c = barModel(alpha, nz, {left: {...zeroFlux(), value: signal(q)}, right: fixedAt(300)}, {kind: 'current', value: signal(J * 1e-6, mode === 'periodic' ? -J * 1e-9 : 0)}, {mode, frequency: 1e3, samples: 64, maxPeriods: 20}), label = `${share} of the largest current, ${mode}, ${nz} layers`;
        if (stable) { const off = offBy(TE.runModel(c), TE.solverFromConfig(c).mesh.x, exact); assert(off < limit, `${label}: ${off} K off`); }
        else assert.throws(() => TE.runModel(c), e => mode === 'steady' ? e.message.startsWith('No steady state found: followed in time') : e.message.endsWith(TE.unsteadyHint), label);
      }
    }
    // A plate under a fixed current whose conductivity grows with temperature, cooled over its two faces: warmer by u than the air, its
    // current gathers in a channel across y once γu/(1 − γu) > 1 + π²·k·d/(2h·Ly²), from 473 K on. The even plate stays a steady state.
    const air = {kind: 'convection', value: signal(300), h: 50}, plate = (I, extra = {}) => {
      const c = box({nx: 4, ny: 12, nz: 1, lx: .01, ly: .05, depth: 1e-3, frequency: 100, samples: 64, thermal: faces({back: air, front: air}), ...extra}, {k: 2, sigma: 1e4, beta: -.003, alpha: 0, alphaSlope: 0, rho: 5000, Cp: 500});
      return {...c, electrical: {...c.electrical, kind: 'current', value: signal(I, extra.mode ? I / 1000 : 0)}};
    }, warm = TE.runModel(plate(27)).temperature;
    assert(Math.max(...warm) - Math.min(...warm) < 1e-6 && Math.abs(warm[0] - 455.5) < .1, `${warm[0]} K`);
    assert.throws(() => TE.runModel(plate(33)), /^Error: No stable steady state found: followed in time, the block comes to rest at 489 K, but the calculation does not settle there: small differences in temperature probably grow\. /);
    // Such an even state is also periodic, and its channel would grow over many cycles: the run gives it with a warning.
    const warned = I => { const r = TE.runModel(plate(I, {mode: 'periodic'})); assert(r.converged); return r.warnings.filter(w => w.message === TE.unsteadyHint).length; };
    assert.deepEqual([warned(27), warned(33)], [0, 1]);
    assert.equal(appContext().app.unconvergedAdvice(plate(33), 'Periodic state not reached. ' + TE.unsteadyHint), ''); // more cycles would not help
  });
  await check('Periodic runs start from the steady state under the mean heat of a cycle: fewer cycles, also for the smallest signals', () => {
    // The mean heat: that of the bias, and the Joule heat of the AC part. At constant temperatures it is the mean over the time steps.
    const c = TE.defaultModel(); Object.assign(c, {mode: 'periodic', frequency: 20, samples: 64}); c.thermal.left = {kind: 'convection', value: signal(320, 5), h: 500};
    for (const [kind, value] of [['current', signal(1, .7)], ['voltage', signal(-.01, .02)], ['open_circuit', signal(1, 1)]]) {
      const s = TE.solverFromConfig({...c, electrical: {...c.electrical, kind, value}}); s.frequency = 20;
      const T = Float64Array.from(s.mesh.x, (x, i) => 300 + (40 + 10 * s.mesh.y[i] / c.ly) * x / c.lx), over = f => { const sum = Array(T.length).fill(0); for (let j = 0; j < 64; j++) f(j / 64 / 20).forEach((v, i) => sum[i] += v / 64); return sum; };
      for (const heat of [t => s.balance(T, t).source, t => s.thermal(t).rhs]) { const off = deviation(Array.from(heat(null)), over(heat)); assert(off < 1e-9, `${kind}: ${off}`); }
    }
    // Without it, a run starts at 300 K. Both reach the same periodic state.
    const model = {...TE.defaultModel(), mode: 'periodic', frequency: 2e4, samples: 64}; model.electrical.value = signal(2, .2);
    const [near, far] = [false, true].map(at300K => { const s = TE.solverFromConfig(model); if (at300K) s.steadyState = T => T; return s.solvePeriodic(2e4, {samples: 64, maxPeriods: 100}); });
    assert(near.periods <= 6 && far.periods >= near.periods + 3, `${near.periods} cycles, ${far.periods} from 300 K`);
    for (const n of [0, 1]) assert(deviation(near.harmonics.temperature[n].map(z => [z.re, z.im]), far.harmonics.temperature[n].map(z => [z.re, z.im])) < 1e-5, `${n}ω`);
    // In lightly doped silicon beside a good conductor, in a field, 3.4 µV change the temperatures by 1e-9 K. The first jump leaves
    // out the strong thermoelectric feedback and does not halve the distance: the jumps must go on until the run can end.
    const small = box({nx: 5, ny: 1, nz: 2, lx: 1.6e-3, ly: 3.2e-4, depth: 6.4e-4, mode: 'periodic', frequency: 21538, samples: 64, maxPeriods: 30, magneticField: 10, materialMap: [1, 0, 0, 2, 1, 1, 0, 0, 2, 1],
      thermal: faces({right: fixedAt(300), top: {kind: 'convection', value: signal(300), h: 106}})});
    small.materials = ['Si_n_1e15', 'Bi2Te3', 'Stainless_304'].map(libFile); small.electrical = {...small.electrical, kind: 'voltage', value: signal(0, 3.4245e-6)};
    assert(TE.runModel(small).converged);
  });
  await check('Limits and unusual values: 10 T, the largest drive, and warnings for sizes, materials, conditions and results', () => {
    const c = leg({thermal: faces({left: fixedAt(300), right: fixedAt(300)})}), {usual} = TE.defaults.limits, paths = x => TE.modelWarnings(x).map(w => w.path), issues = x => TE.validateConfig(x).map(i => i.path),
      text = x => { assert.deepEqual(TE.validateConfig(x), []); return TE.modelWarnings(x).map(w => w.message).join('\n'); }, material = (extra, i = 1) => ({...c, materials: c.materials.map((m, j) => j === i ? {...m, ...extra} : m)});
    assert.deepEqual(TE.modelWarnings(c), []);
    // Refused: a field above 10 T, also as the sum of its components, and a drive that no result may have.
    const volume = {...c, nz: 2, materialMap: [...c.materialMap, ...c.materialMap]};
    assert.deepEqual([10, -10, 10.01, -11].map(magneticField => issues({...c, magneticField})), [[], [], ['magneticField'], ['magneticField']]);
    assert.deepEqual([issues({...volume, magneticFieldX: 6, magneticField: 8}), issues({...volume, magneticFieldX: 7, magneticFieldY: 1, magneticField: 8}), issues({...volume, magneticFieldY: 12, magneticField: 1})], [[], ['magneticField'], ['magneticFieldY']]);
    // A field of 10 T may be tilted in every direction, with components typed with three decimals or more.
    for (let angle = 0; angle <= 90; angle += 1.5) for (const digits of [3, 4, 10, 15]) { const [x, z] = [Math.sin, Math.cos].map(f => Number((10 * f(angle * Math.PI / 180)).toFixed(digits))); assert.deepEqual(issues({...volume, magneticFieldX: x, magneticField: z}), [], `${x}, ${z} T`); }
    assert.deepEqual(issues({...volume, magneticFieldX: 5.774, magneticFieldY: -5.774, magneticField: 5.774}), []);
    assert.match(TE.validateConfig({...volume, magneticFieldX: 6, magneticField: 8.002})[0].message, /\|B\| is 10\.002 T\.$/);
    const drive = (kind, bias, amplitude = 0, mode = 'steady') => issues({...c, mode, electrical: {...c.electrical, kind, value: signal(bias, amplitude)}});
    assert.deepEqual([drive('current', 1e6), drive('current', -2e6), drive('voltage', 2e6), drive('current', 6e5, 6e5), drive('current', 6e5, 6e5, 'periodic')], [[], ['electrical.value.bias'], ['electrical.value.bias'], [], ['electrical.value.amplitude']]);
    // Sizes: elements below 1 nm and blocks above 1 m, not those at the limit. With one layer the thickness counts too.
    const size = (lx, ly, depth) => TE.modelWarnings({...c, lx, ly, depth}).filter(w => !/shortest one/.test(w.message)).map(w => w.path);
    assert.deepEqual([size(12e-9, 1e-9, 1e-9), size(1, 1, 1), size(6e-9, 1e-6, 1e-6), size(1e-6, 1e-6, 5e-10), size(1e-3, 1.5, 1e-3)], [[], [], ['lx'], ['depth'], ['ly']]);
    // Every property has a usual range; a value outside is named with its unit and runs. No library material is unusual.
    const properties = ['rho', 'Cp', 'k', 'sigma', 'beta', 'alpha', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance'];
    assert.deepEqual(Object.keys(usual.material), properties);
    for (const key of properties) for (const limit of usual.material[key]) {
      const outside = material({[key]: limit * (limit > 0 && limit === usual.material[key][0] ? .5 : 2)}), named = TE.modelWarnings(outside).filter(w => / is unusual \(usual: /.test(w.message));
      assert.deepEqual(named.map(w => w.path), ['materials.1.' + key]); assert(named[0].message.startsWith('BiTe: '), named[0].message);
    }
    // α and α′ in the units of their fields.
    assert.match(text(material({alpha: 5e-3, alphaSlope: -2e-5})), /α = 5000 µV\/K is unusual \(usual: -3000 to 3000 µV\/K\)[^]*α′ = -20 µV\/K² is unusual \(usual: -10 to 10 µV\/K²\)/);
    for (const file of fs.readdirSync(path.join(root, 'lib')).filter(f => f.endsWith('.json') && f !== 'index.json')) assert.deepEqual(TE.modelWarnings({...c, materials: [libFile(file.slice(0, -5))], materialMap: Array(12).fill(0)}), [], file);
    // 1E20 S/m, the example of the user: it runs between contacts of the same material, with every reason to doubt it.
    const crazy = {...material({sigma: 1e20}), materialMap: Array(12).fill(1), electrical: {...c.electrical, value: signal(.1)}};
    assert.match(text(crazy), /σ = 1E20 S\/m is unusual \(usual: 1E-20 to 1E8 S\/m\)[^]*ZT = σα²T\/k is [^]*Wiedemann–Franz/); assert(TE.runModel(crazy).warnings.length >= 3);
    // Beside other materials the electrode is refused: the message names the conductor, not only the electrode.
    assert(TE.validateConfig({...material({sigma: 1e20}), materialMap: Array.from({length: 12}, (_, i) => +(i > 3 && i < 8))}).some(i => /against 1E20 S\/m in BiTe/.test(i.message)) === (1e20 * TE.defaults.resolution.conductivityContrast > c.materials[0].sigma));
    const nameless = {...material({sigma: 1e24, name: undefined}), materialMap: Array.from({length: 12}, (_, i) => +(i > 3 && i < 8))}; assert(TE.validateConfig(nameless).some(i => /against 1E24 S\/m in Material 2,/.test(i.message)), JSON.stringify(TE.validateConfig(nameless)));
    assert.match(text(material({k: 1e-8})), /k of Copper is 4\.01E10 times k of BiTe/);
    // Conditions, inactive ones excepted. A sweep is judged at its highest frequency.
    const side = (value, extra) => paths({...c, thermal: faces({left: fixedAt(300), right: {kind: 'convection', value: signal(value), ...extra}})});
    assert.deepEqual([side(300, {h: 2e5}), side(900, {h: 10}), side(900, {h: 0}), side(300, {h: 1e5})], [['thermal.right.h'], ['thermal.right.value.bias'], [], []]);
    // The laws of a material are judged up to 2000 K, whatever the ambient is.
    const furnace = {...material({beta: -5e-4}), thermal: faces({left: {kind: 'convection', value: signal(3000), h: 1}, right: {kind: 'convection', value: signal(300), h: 50}})}; assert.deepEqual(TE.prescribedTemperatures(furnace), [2000, 2000, 300, 300]); assert.deepEqual(paths(furnace), ['thermal.left.value.bias']);
    assert.deepEqual(paths({...c, thermal: faces({left: fixedAt(150), top: {kind: 'flux', value: signal(-2e7), h: 0}})}), ['thermal.left.value.bias', 'thermal.top.value.bias']);
    const fine = {...c, mode: 'periodic', lx: 1.2e-6, ly: 1e-6, depth: 1e-6}; assert.deepEqual([paths({...fine, frequency: 1e6}), paths({...fine, frequency: 2e6}), paths({...fine, frequency: 1, sweep: {enabled: true, min: 1, max: 2e6, points: 2, spacing: 'log'}})], [[], ['frequency'], ['frequency']]);
    // The mesh against the thermal wave, and the conductor against the skin depth (copper, 1 mm: 4.4 kHz).
    assert.match(text({...c, mode: 'periodic', frequency: 1e3}), /Copper: at 1000 Hz a temperature wave fades over .* = 1\.92E-4 m, and the elements are 2\.5E-4 m long/);
    const skin = frequency => TE.modelWarnings({...c, mode: 'periodic', frequency}).filter(w => /skin depth/.test(w.message)).length; assert.deepEqual([skin(4e3), skin(5e3)], [0, 1]);
    // A Hall angle of 2.5 needs 3 elements across; the thickness, along the field, does not count.
    const bar = (ny, nz = 1) => ({...c, ny, nz, materials: [{...c.materials[1], hall: 2.5e-5}], materialMap: Array(12 * ny * nz).fill(0), magneticField: 1}), coarse = x => TE.modelWarnings(x).filter(w => /too coarse for a Hall angle of 2\.5: use at least 3 elements/.test(w.message)).length;
    assert.deepEqual([bar(2), bar(3), bar(3, 2)].map(coarse), [1, 0, 0]);
    // After the run the computed temperatures and currents count, those of each material for its own laws.
    const air = {kind: 'convection', value: signal(300), h: 100}, hot = TE.runModel({...material({beta: 0, alpha: 0, alphaSlope: 0}), thermal: faces({left: air, right: air}), electrical: {...c.electrical, value: signal(1.7)}}); assert.deepEqual(paths(hot.config), []);
    assert.deepEqual(hot.warnings.map(w => w.path), ['temperature']); assert.match(hot.warnings[0].message, /^A computed temperature = \d+ K is unusual \(usual: 200 to 500 K\)\./);
    const thin = TE.runModel({...c, lx: 3e-7, ly: 1e-6, depth: 1e-6, electrical: {...c.electrical, value: signal(.02)}}); assert.deepEqual(thin.warnings.map(w => w.path), ['J']);
    const sign = material({alpha: 1e-6, alphaSlope: -1e-7}), shifted = T => TE.runModel({...sign, thermal: faces({left: fixedAt(T), right: fixedAt(T)}), electrical: {...c.electrical, value: signal(.01)}}).warnings.map(w => w.path);
    assert.deepEqual([shifted(300), shifted(320)], [[], []]); assert.match(TE.runModel({...sign, thermal: faces({left: fixedAt(300), right: fixedAt(330)})}).warnings[0].message, /changes its sign at 310 K/);
    // A temperature swing near the rounding of double precision.
    const faint = peak => TE.runModel({...c, mode: 'periodic', frequency: 1, electrical: {...c.electrical, value: signal(0, peak)}}); assert.deepEqual([faint(1e-3), faint(1e-9)].map(r => r.warnings.map(w => w.path)), [[], ['electrical.value.amplitude']]);
  });
  await check('Warnings go into every result, the page, the report and the saved projects, and come back with them', async () => {
    const c = model(true); c.materials[0].sigma = 2e8; c.materials[0].k = 2000; let checkpoint; const r = TE.runModel(c, noop, x => checkpoint = x), message = 'Reference: σ = 2E8 S/m is unusual (usual: 1E-20 to 1E8 S/m). Check the value and its unit.';
    assert.deepEqual([r, checkpoint ?? r].map(x => x.warnings.map(w => [w.path, w.message])[0]), Array(2).fill(['materials.0.sigma', message]));
    // Saved and opened again, the results give the same warnings. A result without them, or with others than texts, is refused.
    const files = await TE.completeResultsFiles(r, {probe: 0}), meta = {name: 'project.json', data: JSON.stringify({format: TE.projectFormat, version: TE.projectVersion, kind: 'single', selectedIndex: 0, view: savedView(), bodeOptions: null})};
    const opened = await TE.readProjectZip(await TE.zipFiles([...files, meta])); assert.deepEqual(opened.result.warnings, r.warnings);
    const {warnings, ...without} = r; assert.throws(() => TE.checkProjectResult(without), /^Error: Incomplete result: warnings is missing\.$/);
    for (const bad of [{}, ['text'], [{path: 'x'}], [{path: 'x', message: 5}]]) assert.throws(() => TE.checkProjectResult({...r, warnings: bad}), /warnings/);
    assert(files.find(f => f.name === 'README.txt').data.includes('CHECK THIS MODEL:\n- ' + message)); assert(TE.resultReport(r).html.includes('<p>Check this result:</p><ul><li>' + message));
    // The page shows them with the result and removes them with it. Names of materials are text, not HTML.
    const {app: a, el: e} = appContext({preset: 'layers'}), box = e('resultWarnings'), named = structuredClone(r); named.warnings[0].message = '<b>x</b>';
    a.accept(r); assert(!box.hidden && box.innerHTML.includes(message)); a.accept(named); assert(box.innerHTML.includes('<li>&lt;b&gt;x&lt;/b&gt;</li>'));
    a.accept(TE.runModel(model())); assert(box.hidden && box.innerHTML === ''); a.accept(r); a.clearResults(); assert(box.hidden && box.innerHTML === '');
    // Without results the README.txt of the project lists them.
    let zip; a.applyGeometry = () => ({...c, materials: structuredClone(c.materials)}); a.validateUI = noop; a.download = (name, data) => { zip = data; }; await a.exportModelProject();
    const loaded = await TE.readProjectZip(zip); assert.equal(loaded.result, null); assert.equal(loaded.config.materials[0].sigma, 2e8); assert(Buffer.from(await zip.arrayBuffer()).includes('README.txt'));
    assert.equal(TE.warningText(TE.modelWarnings(c)).split('\n')[2], '- ' + message); assert.equal(TE.warningText([]), '');
  });
  console.log(failures ? `\n${failures} regression check(s) FAILED, ${checks} passed.` : `\n${checks} regression checks passed.`);
})().catch(e => {console.error(e); process.exitCode = 1;});
