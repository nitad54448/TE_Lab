/* Full-page smoke tests using an installed Chromium browser and Node 24; no npm dependencies. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const browser = process.env.TE_BROWSER || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'
].find(file => fs.existsSync(file));
assert(browser, 'Set TE_BROWSER to an installed Chrome, Edge or Chromium executable.');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let checks = 0;
const passed = label => { checks++; console.log('PASS', label); };
async function until(fn, label, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await delay(25); }
  throw new Error('Timed out: ' + label);
}

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'te-lab-browser-test-'));
  const server = http.createServer((request, response) => {
    try {
      const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (name !== '/' && name !== '/index.html' && !/^\/(assets|lib)\/[\w.-]+$/.test(name)) { response.writeHead(404).end(); return; }
      const file = path.join(root, name === '/' ? 'index.html' : name.slice(1));
      const types = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css'};
      response.writeHead(200, {'Content-Type': (types[path.extname(file)] || 'text/plain') + ';charset=utf-8', 'Cache-Control': 'public,max-age=86400'});
      response.end(fs.readFileSync(file));
    } catch { response.writeHead(404).end(); }
  });
  let child, socket, send;
  const pending = new Map();
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    let diagnostics = '', endpoint, launchError;
    child = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--disable-extensions', '--remote-debugging-port=0', '--user-data-dir=' + profile,
      ...process.argv.slice(2), 'about:blank'], {windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']});
    child.stderr.on('data', chunk => {
      diagnostics = (diagnostics + chunk).slice(-10000);
      endpoint = diagnostics.match(/DevTools listening on (ws:\/\/\S+)/)?.[1] ?? endpoint;
    });
    child.on('error', error => { launchError = error; });
    await until(() => {
      if (launchError) throw launchError;
      if (child.exitCode !== null) throw new Error('Browser exited: ' + diagnostics.slice(-2000));
      return endpoint;
    }, 'browser startup', 20000);
    socket = new WebSocket(endpoint);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, {once: true}); socket.addEventListener('error', reject, {once: true}); });
    let sequence = 0;
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data), call = pending.get(message.id);
      if (!call) return;
      pending.delete(message.id); clearTimeout(call.timer);
      if (message.error) call.reject(new Error(message.error.message)); else call.resolve(message.result);
    });
    send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(new Error('Protocol timeout: ' + method)); }, 25000);
      pending.set(id, {resolve, reject, timer}); socket.send(JSON.stringify({id, method, params, sessionId}));
    });
    const open = async (query = '') => {
      const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
      const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
      const command = (method, params) => send(method, params, sessionId);
      await command('Page.enable');
      await command('Page.addScriptToEvaluateOnNewDocument', {source: `
        globalThis.__smoke = {errors: [], requests: [], workers: 0, hold: false};
        addEventListener('error', e => __smoke.errors.push(e.message || 'Script load failed'));
        addEventListener('unhandledrejection', e => __smoke.errors.push(String(e.reason)));
        Storage.prototype.getItem = function () { throw new DOMException('Storage blocked', 'SecurityError'); };
        Storage.prototype.setItem = function () { throw new DOMException('Storage blocked', 'SecurityError'); };
        const nativeFetch = fetch, NativeWorker = Worker;
        globalThis.fetch = (url, options) => {
          if (String(url).startsWith('lib/')) __smoke.requests.push({url, cache: options?.cache});
          return nativeFetch(url, options);
        };
        globalThis.Worker = class extends NativeWorker {
          constructor(...args) {
            if (__smoke.failStart) throw new Error('Test worker startup failure');
            super(...args); __smoke.workers++; __smoke.lastWorker = this;
          }
          postMessage(data) {
            if (__smoke.hold) __smoke.pending = {worker: this, data};
            else super.postMessage(data);
          }
        };
        __smoke.release = () => {
          const p = __smoke.pending; __smoke.pending = null;
          NativeWorker.prototype.postMessage.call(p.worker, p.data);
        };
      `});
      const evaluate = async expression => {
        const result = await command('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
      };
      await command('Page.navigate', {url: origin + '/' + query});
      await until(() => evaluate('document.readyState === "complete" && Boolean(globalThis.TE_APP_READY)'), 'full page startup');
      const click = async selector => {
        const point = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
        await command('Input.dispatchMouseEvent', {type: 'mousePressed', button: 'left', clickCount: 1, ...point});
        await command('Input.dispatchMouseEvent', {type: 'mouseReleased', button: 'left', clickCount: 1, ...point});
      };
      const input = (selector, value) => evaluate(`(() => {const e=document.querySelector(${JSON.stringify(selector)}); e.value=${JSON.stringify(String(value))}; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      return {evaluate, command, click, input};
    };
    const page = await open(), {evaluate, click, input, command} = page;
    // The calculation starts shortly after the click, once the busy cursor is drawn.
    const run = async () => { await click('#run'); await until(() => evaluate('TEApp.starting === null'), 'start of the calculation'); };
    const noErrors = async p => assert.deepEqual(await p.evaluate('__smoke.errors'), []);
    const idle = () => evaluate(`!TEApp.busy && !TEApp.worker && TEApp.clock === null && !('calculating' in document.documentElement.dataset) && !document.querySelector('main').matches('[aria-busy="true"]') && [...document.querySelectorAll('.top,.tabs,.content,#logDrawer,#logToggle')].every(e=>!e.inert) && getComputedStyle(document.documentElement).cursor !== 'wait'`);
    const labelsCorrect = () => evaluate(`[...document.querySelectorAll('.field-with-tip')].every(w=>{const c=w.querySelector('input,select'),l=w.querySelector('label'); return l.control===c && c.labels.length===1 && !w.querySelector('.tip').closest('label');})`);
    assert(await evaluate('typeof TETheme.colors === "function" && typeof TEApp.updateShell === "function" && typeof TEApp.log === "function" && document.querySelectorAll(".tip").length > 0'));
    assert(await labelsCorrect());
    assert.equal(await evaluate('document.querySelector("[role=tab][aria-selected=true]").id'), 'tab-geometry');
    await click('#tab-materials');
    const slope = await evaluate('document.querySelector("[data-material] [data-key=alphaSlope]").id');
    await click(`label[for="${slope}"]`);
    assert.equal(await evaluate('document.activeElement.id'), slope);
    await click('.material-card .field-with-tip .tip');
    assert(await evaluate('Boolean(document.querySelector(".tip[aria-expanded=true]"))'));
    await command('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape'});
    assert(await evaluate('!document.querySelector(".tip[aria-expanded=true]")'));
    await click('#addMaterial'); await until(labelsCorrect, 'rebuilt material labels');
    const materialCount = await evaluate('TEApp.config.materials.length');
    await input('#presetMaterial', 'Ge_p_reference.json');
    await until(() => evaluate(`TEApp.config.materials.length === ${materialCount + 1}`), 'library fetch');
    assert(await evaluate('__smoke.requests.length >= 2 && __smoke.requests.every(r=>r.cache === "no-cache")'));
    passed('full script startup, native label associations, rebuilt tooltips and library cache policy');

    await command('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'dark'}]});
    await until(() => evaluate('document.documentElement.dataset.theme === "dark"'), 'dark system theme');
    await command('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'light'}]});
    await until(() => evaluate('document.documentElement.dataset.theme === "light"'), 'light system theme without storage');
    await noErrors(page);
    passed('blocked local storage and system theme changes');

    await click('#tab-boundaries');
    await input('[data-side="right"] [data-key="bias"]', 2200);
    assert(await evaluate('document.getElementById("run").disabled && document.getElementById("validationSummary").textContent.includes("1–2000 K")'));
    await input('[data-side="right"] [data-key="bias"]', 300);
    await click('#tab-geometry'); await click('#subtab-geometryMesh'); await input('#nx', 26); await click('#applyGrid');
    assert.equal(await evaluate('[...document.querySelectorAll("#historyList li")].filter(e=>e.textContent.includes("Apply mesh 26 × 8")).length'), 1);
    assert(await evaluate('document.getElementById("applyGrid").disabled'));
    passed('prescribed-temperature validation and successful mesh history');

    await click('#subtab-geometryDomain'); // shows the Fill button that is clicked below while the page is locked
    // The busy cursor must be on screen before the model is checked: that work blocks repainting.
    await evaluate(`(() => { __smoke.framesBusy = 0; __smoke.framesAtCheck = null;
      const watch = () => { if (getComputedStyle(document.documentElement).cursor === 'wait') __smoke.framesBusy++; if (__smoke.framesAtCheck === null) requestAnimationFrame(watch); };
      const native = TEApp.applyGeometry; TEApp.applyGeometry = () => { __smoke.framesAtCheck = __smoke.framesBusy; TEApp.applyGeometry = native; return native(); };
      requestAnimationFrame(watch); __smoke.hold = true; })()`);
    await run();
    assert(await evaluate('__smoke.framesAtCheck') >= 1, 'The busy cursor is painted before the model is checked');
    assert(await evaluate(`TEApp.busy && document.querySelector('main').getAttribute('aria-busy')==='true' && [...document.querySelectorAll('.top,.tabs,.content,#logDrawer,#logToggle')].every(e=>e.inert) && getComputedStyle(document.documentElement).cursor==='wait' && getComputedStyle(document.getElementById('cancel')).cursor==='wait' && document.activeElement.id==='cancel'`));
    const before = await evaluate('JSON.stringify({config:TEApp.config,theme:document.documentElement.dataset.theme,tab:document.querySelector("[aria-selected=true]").id})');
    await click('#fill'); await click('#subtab-geometryMesh'); await click('#tab-boundaries');
    assert.equal(await evaluate('document.getElementById("geometryDomain").hidden'), false);
    for (const key of ['t', 'l', '?']) await command('Input.dispatchKeyEvent', {type: 'keyDown', key});
    await command('Input.dispatchKeyEvent', {type: 'keyDown', key: '2', modifiers: 1});
    assert.equal(await evaluate('JSON.stringify({config:TEApp.config,theme:document.documentElement.dataset.theme,tab:document.querySelector("[aria-selected=true]").id})'), before);
    assert(await evaluate('document.getElementById("logDrawer").hidden && !document.getElementById("shortcutHelp").open'));
    await click('#cancel'); assert(await idle());
    passed('busy cursor, inert editing/navigation, blocked shortcuts and usable Stop');

    await run(); await evaluate('__smoke.release()');
    await until(idle, 'worker completion');
    assert.equal(await evaluate('document.getElementById("badge").textContent'), 'CONVERGED');
    for (const failure of ['startup', 'message', 'worker']) {
      await evaluate(`__smoke.failStart=${failure === 'startup'}`); await run();
      if (failure === 'message') await evaluate('__smoke.lastWorker.dispatchEvent(new MessageEvent("messageerror"))');
      if (failure === 'worker') await evaluate('__smoke.lastWorker.dispatchEvent(new ErrorEvent("error", {message:"Test worker failure"}))');
      assert(await idle(), failure + ': ' + await evaluate(`JSON.stringify({busy:TEApp.busy,worker:!!TEApp.worker,clock:TEApp.clock,root:document.documentElement.dataset,cursor:getComputedStyle(document.documentElement).cursor,inert:[...document.querySelectorAll('.top,.tabs,.content,#logDrawer,#logToggle')].map(e=>[e.className||e.id,e.inert]),badge:document.getElementById('badge').textContent,status:document.getElementById('status').textContent,errors:__smoke.errors})`));
      assert.equal(await evaluate('document.getElementById("badge").textContent'), 'ERROR');
    }
    await evaluate('__smoke.failStart=false'); await run();
    await evaluate('dispatchEvent(new PageTransitionEvent("pagehide", {persisted:true}))');
    assert(await idle());
    passed('completion, worker startup/message/runtime failures and page-exit cleanup');

    await evaluate(`(() => {
      const c=TE.defaultModel(); Object.assign(c,{mode:'periodic',nx:4,ny:1,materialMap:[0,0,0,0],samples:64,frequency:1,maxPeriods:100});
      c.materials=[{name:'Browser test',rho:2000,Cp:500,k:2,sigma:1e5,beta:0,alpha:0,alphaSlope:0,hall:0,nernst:0,righiLeduc:0,magnetoresistance:0,color:'#73d8d0'}];
      c.electrical.value={bias:0,amplitude:.2,phase:0};
      for(const side of ['left','right'])c.thermal[side]={kind:'temperature',value:{bias:300,amplitude:0,phase:0},h:0};
      c.sweep={enabled:true,min:1,max:2,points:2,spacing:'linear'};
      TEApp.config=c; TEApp.fill(); __smoke.hold=false;
    })()`);
    await run(); await until(idle, 'two-frequency sweep');
    assert(await evaluate('TEApp.sweepResult.results.length === 2 && document.getElementById("badge").textContent === "SWEEP COMPLETE"'));
    // In Sweep mode on the Solver tab, the entire single-frequency tooltip wrapper is hidden (no orphaned "?" or input).
    await click('#tab-solver');
    assert(await evaluate('document.getElementById("singleFrequencyLabel").closest(".field-with-tip").offsetParent === null && document.getElementById("frequency").offsetParent === null'));
    // Opening the log drawer with L and pressing Escape closes it and restores focus to #logToggle; backdrop click closes #shortcutHelp.
    await command('Input.dispatchKeyEvent', {type: 'keyDown', key: 'l', text: 'l'});
    assert(await evaluate('!document.getElementById("logDrawer").hidden'));
    await command('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape'});
    assert(await evaluate('document.getElementById("logDrawer").hidden && document.activeElement.id === "logToggle"'));
    await click('#helpButton');
    assert(await evaluate('document.getElementById("shortcutHelp").open'));
    await command('Input.dispatchMouseEvent', {type: 'mousePressed', button: 'left', clickCount: 1, x: 5, y: 5});
    await command('Input.dispatchMouseEvent', {type: 'mouseReleased', button: 'left', clickCount: 1, x: 5, y: 5});
    assert(await evaluate('!document.getElementById("shortcutHelp").open'));
    await noErrors(page);
    passed('real AC sweep completion, hidden single-frequency wrapper, Escape log close and backdrop dialog close');

    await click('#tab-results');
    await input('#bodeReference', 'time'); await input('#bodeFloor', 1); await input('#bodeRepresentation', 'complex');
    assert(await evaluate(`document.getElementById('bodeFloor').disabled && document.getElementById('bodeUnwrap').disabled &&
      document.querySelectorAll('#bodeMagnitude circle[data-bode-point]').length === 2 && document.querySelectorAll('#bodePhase circle[data-bode-point]').length === 2`));
    await evaluate(`TEApp.notice('Project import failed: test recovery', true)`);
    const warningCount = await evaluate('document.getElementById("logCount").textContent');
    await input('#sweepPoint', 0);
    assert(await evaluate('document.getElementById("badge").textContent === "SWEEP COMPLETE" && !document.getElementById("badge").classList.contains("error")'));
    await evaluate(`(() => {
      const zipFiles = TE.zipFiles;
      TE.zipFiles = files => new Promise((resolve, reject) => {
        __smoke.releaseSave = async () => { TE.zipFiles = zipFiles; try {resolve(await zipFiles(files));} catch (e) {reject(e);} };
      });
      TEApp.download = (name, blob) => {__smoke.savedZip = blob;};
      __smoke.saving = TEApp.saveProject();
    })()`);
    await until(() => evaluate('Boolean(__smoke.releaseSave)'), 'pending ZIP save');
    assert(await evaluate('TEApp.exporting && document.getElementById("save").disabled && document.getElementById("preset").disabled && document.getElementById("exportZip").disabled && document.getElementById("status").textContent.startsWith("Preparing ")'));
    await evaluate('TEApp.validateUI()'); assert(await evaluate('document.getElementById("save").disabled'));
    await evaluate('__smoke.releaseSave(); __smoke.saving');
    assert(await evaluate('__smoke.savedZip instanceof Blob && !TEApp.exporting && !document.getElementById("save").disabled && !document.getElementById("preset").disabled'));
    assert.equal(await evaluate('document.getElementById("logCount").textContent'), warningCount);
    await noErrors(page);
    passed('Cartesian Bode below the phase threshold, error recovery and locked asynchronous project saves');

    const autorun = await open('?run=1&tab=geometry');
    await until(() => autorun.evaluate('Boolean(TEApp.result) && !TEApp.busy && !TEApp.worker'), 'URL autorun');
    assert(await autorun.evaluate('__smoke.workers === 1 && document.getElementById("badge").textContent === "CONVERGED" && !("calculating" in document.documentElement.dataset)'));
    await noErrors(autorun);
    const invalidTab = await open('?tab=unknown');
    assert(await invalidTab.evaluate('!document.getElementById("geometry").hidden'));
    await noErrors(invalidTab);
    passed('worker-based URL autorun and invalid-tab fallback');

    // ---- Accessibility: landmarks and names, keyboard painting and probe, validation links, shortcut switch, reflow ----
    const a11y = await open(), ev = a11y.evaluate;
    const key = async (k, modifiers = 0) => {
      await a11y.command('Input.dispatchKeyEvent', {type: 'keyDown', key: k, modifiers});
      await a11y.command('Input.dispatchKeyEvent', {type: 'keyUp', key: k, modifiers});
    };
    assert(await ev(`document.querySelector('main').classList.contains('content') && !document.querySelector('main header, main aside') && document.querySelector('label[for=presetMaterial]').control.id === 'presetMaterial'`));
    assert(await ev(`[...document.querySelectorAll('.material-card')].every((c, i) => c.getAttribute('role') === 'group' && c.getAttribute('aria-label') === 'Material ' + (i + 1) && c.querySelector('.remove-material').getAttribute('aria-label') === 'Remove material ' + (i + 1))`));
    assert.deepEqual(await ev(`[...document.querySelectorAll('.thermal-card, .electrode')].map(c => c.getAttribute('role') + ':' + c.getAttribute('aria-label'))`),
      ['group:Source electrode', 'group:Sink electrode', ...['−X', '+X', '−Y', '+Y', '−Z', '+Z'].map(face => `group:${face} face, thermal boundary`)]);
    // Paint selector: labelled, it offers the model's materials and every library file; focus survives the rebuild.
    await ev(`TEApp.tab('geometry')`);
    assert.equal(await ev(`document.querySelector('label[for=paintMaterial]').control.id`), 'paintMaterial');
    assert(await ev(`TEApp.library.length >= 42 && TEApp.library.every(m => m.category !== 'Other' && [...document.getElementById('paintMaterial').options].some(o => o.value === m.file && o.textContent === m.name))`));
    await ev(`(() => { const s = document.getElementById('paintMaterial'); s.focus(); s.value = 'm:1'; s.dispatchEvent(new Event('change', {bubbles: true})); })()`);
    assert.deepEqual(await ev(`[document.activeElement.id, document.activeElement.value, TEApp.selected, document.querySelectorAll('#palette .swatch').length === TEApp.config.materials.length]`), ['paintMaterial', 'm:1', 1, true]);
    // Keyboard painting: the first key shows the cursor on the top-left cell, Space paints it, Shift+Right paints the next.
    const corner = await ev(`(TEApp.config.ny - 1) * TEApp.config.nx`);
    await ev(`TEApp.config.materialMap[${corner}] = 0, TEApp.config.materialMap[${corner + 1}] = 0, document.getElementById('geometryCanvas').focus()`);
    await key('ArrowRight');
    assert.deepEqual(await ev(`[TEApp.geomCursor.i, TEApp.config.materialMap[${corner}]]`), [0, 0]);
    await key(' ');
    await key('ArrowRight', 8);
    assert.deepEqual(await ev(`[TEApp.geomCursor.i, TEApp.config.materialMap[${corner}], TEApp.config.materialMap[${corner + 1}], document.getElementById('preset').value]`), [1, 1, 1, 'custom']);
    assert(await ev(`!document.getElementById('geometryCell').hidden && document.getElementById('geometryCell').textContent.startsWith('Cell 2, ')`));
    // A library material joins the model, with its card, when it is first painted.
    const cards = await ev(`document.querySelectorAll('.material-card').length`);
    await a11y.input('#paintMaterial', 'Constantan.json');
    await until(() => ev(`TEApp.brush?.file === 'Constantan.json'`), 'library material for painting');
    assert.deepEqual(await ev(`[document.querySelectorAll('.material-card').length, document.getElementById('paintMaterial').value]`), [cards, 'Constantan.json']);
    await ev(`document.getElementById('geometryCanvas').focus()`); await key(' ');
    assert.deepEqual(await ev(`[document.querySelectorAll('.material-card').length, TEApp.config.materials.at(-1).name, TEApp.config.materialMap[${corner + 1}], document.getElementById('paintMaterial').selectedOptions[0].textContent]`),
      [cards + 1, 'Constantan (CuNi44)', cards, 'Constantan (CuNi44)']);
    // An edited model is not replaced by an example without confirmation.
    await ev(`globalThis.__asked = 0; globalThis.__answer = false; globalThis.confirm = () => (__asked++, __answer)`);
    await a11y.input('#preset', 'joule');
    assert.deepEqual(await ev(`[__asked, document.getElementById('preset').value, TEApp.config.materialMap[${corner}]]`), [1, 'custom', 1]);
    await ev(`__answer = true`); await a11y.input('#preset', 'layers');
    await until(() => ev(`document.getElementById('preset').value === 'layers'`), 'confirmed example load');
    // Validation: the summary names the field by its label, links to it, and the field points back at its line.
    await a11y.input('[data-material="0"] [data-key="rho"]', '-5');
    await ev(`TEApp.tab('solver')`);
    assert.deepEqual(await ev(`(() => { const a = document.querySelector('#validationSummary a'), f = document.querySelector('[data-material="0"] [data-key="rho"]'); return [a.textContent, f.getAttribute('aria-describedby'), document.getElementById('validationIssue0').contains(a)]; })()`), ['Material 1 · Density', 'validationIssue0', true]);
    await a11y.click('#validationSummary a');
    assert(await ev(`!document.getElementById('materials').hidden && document.activeElement === document.querySelector('[data-material="0"] [data-key="rho"]')`));
    await a11y.input('#preset', 'layers');
    await until(() => ev(`document.getElementById('validationSummary').hidden && !document.getElementById('run').disabled`), 'valid model restored');
    // Keyboard probe on the result map.
    await ev(`TEApp.runSimulation()`);
    await until(() => ev('Boolean(TEApp.result) && !TEApp.busy && !TEApp.worker'), 'run for the probe');
    await ev(`TEApp.tab('results')`); await delay(100);
    const probe = await ev(`(document.getElementById('resultCanvas').focus(), TEApp.probe)`), readout = await ev(`document.getElementById('probeReadout').textContent`);
    await key('ArrowRight');
    assert.deepEqual(await ev(`[TEApp.probe, document.getElementById('probeReadout').textContent !== ${JSON.stringify(readout)}, document.getElementById('resultSummary').textContent.startsWith('Colour scale from ')]`), [probe + 1, true, true]);
    // Single-key shortcuts can be switched off; modifier shortcuts are unaffected.
    await ev(`document.activeElement.blur(), document.getElementById('singleKeys').click()`);
    await key('l');
    assert(await ev(`document.getElementById('logDrawer').hidden && TEApp.singleKeys() === false`));
    await ev(`document.getElementById('singleKeys').click()`);
    await key('l');
    assert(await ev(`!document.getElementById('logDrawer').hidden`));
    await key('l');
    // 400 % zoom (320 × 256 CSS px): the page scrolls as a whole, without a horizontal scrollbar.
    await a11y.command('Emulation.setDeviceMetricsOverride', {width: 320, height: 256, deviceScaleFactor: 1, mobile: false});
    for (const [tab, subtab] of [['materials'], ['geometry', 'geometryDomain'], ['geometry', 'geometryMesh'], ['boundaries', 'boundariesElectrodes'], ['boundaries', 'boundariesField'], ['boundaries', 'boundariesThermal'], ['solver'], ['results']]) {
      await ev(`TEApp.tab('${tab}')`); if (subtab) await ev(`TEApp.subtab('${subtab}')`); await delay(50);
      assert.deepEqual(await ev(`[getComputedStyle(document.querySelector('.scroll')).overflowY, document.documentElement.scrollHeight > innerHeight, document.documentElement.scrollWidth <= innerWidth]`), ['visible', true, true], 'reflow on ' + (subtab ?? tab));
    }
    await noErrors(a11y);
    passed('accessibility: landmarks, names, keyboard painting and probe, validation links, shortcut switch and reflow');

    // ---- Tabs inside Geometry and Boundaries: one panel at a time, keyboard, validation links, pending mesh, canvas size ----
    const sub = await open(), at2 = sub.evaluate;
    const state = step => at2(`[...document.querySelectorAll('#${step} [role=tab]')].map(t => { const p = document.getElementById(t.getAttribute('aria-controls')); return [p.id, t.getAttribute('aria-selected') === 'true', t.tabIndex === 0, p.offsetParent !== null, p.getAttribute('aria-labelledby') === t.id]; })`);
    const only = (ids, id) => ids.map(name => [name, name === id, name === id, name === id, true]);
    const geometry = ['geometryDomain', 'geometryMesh'], boundaries = ['boundariesElectrodes', 'boundariesField', 'boundariesThermal'];
    const press = async (k, modifiers = 0) => { await sub.command('Input.dispatchKeyEvent', {type: 'keyDown', key: k, modifiers}); await delay(50); };
    assert.deepEqual(await state('geometry'), only(geometry, 'geometryDomain'));
    assert(await at2(`document.getElementById('geometryMesh').textContent.includes('The maximum is 25\u00a0000 nodes for planar DC models, 500\u00a0000 for DC volumes and 6400 for AC models.') && [...document.querySelectorAll('[data-limit]')].every(e => e.textContent)`));
    await sub.click('#subtab-geometryDomain'); await press('ArrowRight');
    assert.deepEqual(await state('geometry'), only(geometry, 'geometryMesh'));
    assert.equal(await at2('document.activeElement.id'), 'subtab-geometryMesh');
    assert.equal(await at2(`document.getElementById('tab-geometry').getAttribute('aria-selected') + document.getElementById('geometryView3d').checkVisibility()`), 'truetrue');
    // A pending mesh edit marks its tab. The grid, redrawn while hidden, has its real size when it is shown again.
    const flagged = () => at2(`document.querySelector('#subtab-geometryMesh .step-flag').checkVisibility()`);
    assert.equal(await flagged(), false); await sub.input('#nx', 30); assert.equal(await flagged(), true);
    await sub.click('#applyGrid'); assert.equal(await flagged(), false);
    await press('Home'); // focus is on Apply mesh, not on a tab: nothing moves
    assert.deepEqual(await state('geometry'), only(geometry, 'geometryMesh'));
    await sub.click('#subtab-geometryDomain'); await delay(80);
    assert(await at2(`(() => { const c = document.getElementById('geometryCanvas'); return c.clientWidth > 0 && c.width === Math.floor(c.clientWidth * devicePixelRatio) && c.height === Math.floor(c.clientHeight * devicePixelRatio); })()`));
    // Alt+number still means the workflow steps, and each step keeps its own tab.
    await sub.click('#subtab-geometryMesh'); await press('2', 1);
    assert.equal(await at2('document.activeElement.id'), 'tab-boundaries');
    assert.deepEqual(await state('boundaries'), only(boundaries, 'boundariesElectrodes'));
    await at2(`document.getElementById('subtab-boundariesElectrodes').focus()`); await press('ArrowLeft');
    assert.deepEqual(await state('boundaries'), only(boundaries, 'boundariesThermal'));
    // Up and Down belong to the page there: they do not change the tab. On the rail they do.
    assert.deepEqual(await at2(`['ArrowDown', 'ArrowUp'].map(key => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true})))`), [true, true]);
    assert.deepEqual(await state('boundaries'), only(boundaries, 'boundariesThermal'));
    await at2(`document.getElementById('tab-boundaries').focus()`); await press('ArrowDown');
    assert.equal(await at2('document.activeElement.id'), 'tab-materials'); await press('ArrowUp');
    assert.equal(await at2('document.activeElement.id'), 'tab-boundaries');
    // A line of the validation summary opens the step and the tab that hold its field.
    await sub.input('#magneticField', 1000); await sub.click('#tab-geometry');
    assert.deepEqual(await state('geometry'), only(geometry, 'geometryMesh'));
    await sub.click('#validationSummary a');
    assert.deepEqual(await state('boundaries'), only(boundaries, 'boundariesField'));
    assert.equal(await at2('document.activeElement.id'), 'magneticField');
    await noErrors(sub);
    passed('tabs inside Geometry and Boundaries: keyboard, pending mesh, canvas size and validation links');

    // ---- Volume: controls that follow Nz, a 3D example run in the worker, sections, Jz, project round trip ----
    const volume = await open(), vol = volume.evaluate, shown = id => vol(`document.getElementById('${id}').offsetParent !== null`);
    await vol(`globalThis.confirm = () => true`);
    await vol(`TEApp.tab('boundaries')`);
    const volumeControls = async (visible, when) => {
      for (const [subtab, ids] of [['boundariesElectrodes', ['sourceStart2', 'sinkEnd2']], ['boundariesField', ['magneticFieldX', 'magneticFieldY', 'hallPlusZ']]]) {
        await volume.click('#subtab-' + subtab);
        for (const id of ids) assert.equal(await shown(id), visible, id + when);
      }
    };
    await volumeControls(false, ' with one layer'); assert(await shown('magneticField'));
    await volume.input('#preset', 'pad');
    await until(() => vol(`TEApp.config.nz === 12 && document.getElementById('preset').value === 'pad'`), '3D example');
    await volumeControls(true, ' in a volume');
    await vol(`TEApp.tab('geometry')`);
    assert(await shown('geometryPlane') && await shown('paintThrough'));
    await volume.click('#run');
    await until(() => vol('Boolean(TEApp.result) && !TEApp.busy && !TEApp.worker'), 'volume run', 60000);
    await vol(`TEApp.tab('results')`); await delay(100);
    assert(await vol(`document.getElementById('badge').textContent === 'CONVERGED' && TEApp.result.temperature.length === 8125 && TEApp.result.Jz.length === 6912`));
    await volume.input('#field', 'Jz');
    const layerText = await vol(`document.getElementById('resultLayerText').textContent`);
    for (const plane of ['xy', 'yz', 'xz']) {
      await volume.input('#resultPlane', plane);
      assert(await vol(`document.getElementById('fieldCaption')?.textContent.startsWith('Section ${plane} at ') ?? document.getElementById('results').textContent.includes('Section ${plane} at ')`), plane);
    }
    // The layer number stands above the slider handle and follows it.
    const indexAt = value => vol(`(() => { const s = document.getElementById('resultLayer'); s.value = ${value}; s.dispatchEvent(new Event('input', {bubbles: true}));
      const n = document.getElementById('resultLayerIndex'), a = n.getBoundingClientRect(), b = s.getBoundingClientRect(); return [n.textContent, Math.round((a.x + a.width / 2 - b.x - 8) / (b.width - 16) * 100), a.bottom <= b.top + 6]; })()`);
    assert.deepEqual(await indexAt(1), ['1', 0, true]); assert.deepEqual(await indexAt(24), ['24', 100, true]);
    await vol(`document.getElementById('resultCanvas').focus()`);
    await volume.command('Input.dispatchKeyEvent', {type: 'keyDown', key: 'PageDown'});
    assert.notEqual(await vol(`document.getElementById('resultLayerText').textContent`), layerText);
    // The saved project opens again as the same volume with its results.
    assert.deepEqual(await vol(`(async () => {
      let saved; TEApp.download = (name, blob) => { saved = [name, blob]; }; await TEApp.saveProject();
      const p = await TE.readProjectZip(saved[1]); return [saved[0].startsWith('TE_Lab_'), p.result.config.nz, p.result.Jz.length, JSON.stringify(p.result.temperature) === JSON.stringify(TEApp.result.temperature)];
    })()`), [true, 12, 6912, true]);
    // One layer cannot hold a contact on its +Z face: the mesh is not applied and the summary says why.
    await vol(`TEApp.tab('geometry')`); await volume.input('#nz', 1);
    assert(await vol(`document.getElementById('applyGrid').disabled && TEApp.config.nz === 12 && /Source electrode · Face.*Nz ≥ 2/.test(document.getElementById('validationSummary').textContent)`));
    // The couple has edge contacts only: one layer takes its middle section, and the volume controls disappear.
    await volume.input('#preset', 'couple');
    await until(() => vol(`TEApp.config.nz === 11 && !document.getElementById('run').disabled`), 'couple example');
    await volume.click('#subtab-geometryMesh'); await volume.input('#nz', 1); await volume.click('#applyGrid');
    await volume.click('#subtab-geometryDomain');
    assert(await shown('geometryCanvas')); assert.equal(await vol('TEApp.config.materialMap.length'), 850); assert.equal(await shown('geometryPlane'), false);
    await noErrors(volume);
    passed('volume: controls that follow Nz, a 3D example in the worker, sections, Jz and a project round trip');

    // ---- Unusual values: marked and listed before the run, stored with the result and with the saved project ----
    const odd = await open(), eye = odd.evaluate;
    await eye(`globalThis.confirm = () => true; globalThis.marked = () => [...document.querySelectorAll('.unusual')].map(e => e.dataset.key ?? e.id); globalThis.seen = id => document.getElementById(id).getClientRects().length > 0`);
    assert.deepEqual(await eye(`[marked(), seen('validationWarnings'), seen('resultWarnings')]`), [[], false, false]);
    await eye(`TEApp.tab('materials')`); for (const [key, value] of [['alpha', 0], ['alphaSlope', 0], ['sigma', '1e20']]) await odd.input(`[data-material="1"] [data-key="${key}"]`, value);
    const sigma = `document.querySelector('[data-material="1"] [data-key="sigma"]')`;
    assert.deepEqual((await eye(`marked()`)).sort(), ['k', 'sigma']);
    assert(await eye(`seen('validationWarnings') && !document.getElementById('run').disabled && ${sigma}.title.includes('σ = 1E20 S/m is unusual') && document.getElementById(${sigma}.getAttribute('aria-describedby')).textContent.includes('σ = 1E20 S/m') && getComputedStyle(${sigma}).borderColor !== getComputedStyle(document.querySelector('[data-material="0"] [data-key="sigma"]')).borderColor`));
    const runOdd = async () => { await eye(`TEApp.runSimulation()`); await until(() => eye('Boolean(TEApp.result) && !TEApp.busy && !TEApp.worker'), 'run with unusual values'); await eye(`TEApp.tab('results')`); await delay(100); };
    await runOdd();
    // The Results step shows the list of the result once, not that of the inputs again; the other steps show the latter.
    const stored = await eye(`TEApp.result.warnings.map(w => w.message)`); assert.equal(stored.length, 2);
    assert.deepEqual(await eye(`[seen('resultWarnings'), seen('validationWarnings'), [...document.querySelectorAll('#resultWarnings li')].map(e => e.textContent)]`), [true, false, stored]);
    await eye(`TEApp.tab('solver')`); assert(await eye(`seen('validationWarnings')`));
    assert.deepEqual(await eye(`(async () => {
      let zip; TEApp.download = (name, blob) => { zip = blob; }; await TEApp.saveProject(); document.getElementById('preset').value = 'layers'; await TEApp.loadPreset();
      const cleared = [marked().length, seen('validationWarnings'), document.getElementById('resultWarnings').hidden], d = new DataTransfer(); d.items.add(new File([zip], 'project.zip')); document.getElementById('projectFile').files = d.files; await TEApp.importProject();
      return [cleared, TEApp.result.warnings.map(w => w.message), document.getElementById('resultWarnings').hidden, marked().length];
    })()`), [[0, false, true], stored, false, 2]);
    // 10 T is the largest field; a sweep marks its highest frequency.
    await odd.input('#preset', 'layers'); await until(() => eye(`marked().length === 0 && !document.getElementById('run').disabled`), 'usual model');
    await odd.input('#magneticField', '10.5'); assert(await eye(`document.getElementById('run').disabled && document.getElementById('magneticField').getAttribute('aria-invalid') === 'true' && document.getElementById('validationSummary').textContent.includes('at most 10 T')`));
    await odd.input('#magneticField', '10'); assert(await eye(`!document.getElementById('run').disabled`));
    await odd.input('#preset', 'rc'); await until(() => eye(`TEApp.config.sweep.enabled && marked().length === 0`), 'sweep example');
    await odd.input('#sweepMax', '1e7'); assert(await eye(`marked().includes('sweepMax') && !marked().includes('frequency')`), JSON.stringify(await eye(`marked()`)));
    await noErrors(odd);
    passed('unusual values: marked fields, warnings before the run, in Results and in a saved project; 10 T; the highest frequency of a sweep');

    // ---- 3D view: drawn on three tabs, one shared direction, buttons, drag, keys and cut ----
    const view = await open(), see = view.evaluate, frame = () => delay(80);
    await see(`globalThis.confirm = () => true`);
    await view.input('#preset', 'pad');
    await until(() => see(`TEApp.config.nz === 12 && document.getElementById('preset').value === 'pad'`), 'example for the 3D view');
    // Fingerprint of a canvas; an empty one has a single colour.
    const picture = id => see(`(() => { const c = document.getElementById('${id}'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, colours = new Set(); let h = 0;
      for (let i = 0; i < d.length; i += 4) { const v = (d[i] << 24 | d[i + 1] << 16 | d[i + 2] << 8 | d[i + 3]) | 0; h = (h * 31 + v) | 0; if (colours.size < 50) colours.add(v); } return [h, colours.size]; })()`);
    const camera = () => see('[TEApp.camera.az, TEApp.camera.el]'), pressed = () => see(`document.querySelector('.panel:not([hidden]) [data-view3d][aria-pressed=true]')?.dataset.view3d ?? null`);
    await see(`TEApp.tab('geometry')`); await frame();
    const home = await picture('geometryCanvas3d'); assert(home[1] > 5); assert.equal(await pressed(), 'home');
    for (const [name, direction] of [['x', [0, 0]], ['y', [90, 0]], ['z', [0, 90]], ['home', [28, 24]]]) {
      await view.click(`#geometry [data-view3d=${name}]`); await frame();
      assert.deepEqual([await camera(), await pressed()], [direction, name]);
    }
    assert.deepEqual(await picture('geometryCanvas3d'), home);
    await see(`document.getElementById('geometryCut').click()`); await frame();
    assert.notDeepEqual(await picture('geometryCanvas3d'), home);
    await see(`document.getElementById('geometryCanvas3d').focus()`);
    for (const k of ['ArrowRight', 'ArrowDown']) await view.command('Input.dispatchKeyEvent', {type: 'keyDown', key: k});
    await frame();
    assert.deepEqual([await camera(), await pressed()], [[18, 34], null]);
    // The other tabs show the same direction; dragging turns it, and an edited boundary is redrawn at once.
    await see(`TEApp.tab('boundaries')`); await frame();
    const at = await see(`(() => { const c = document.getElementById('boundariesCanvas3d'); c.scrollIntoView({block: 'center'}); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const mouse = (type, x, y) => view.command('Input.dispatchMouseEvent', {type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1});
    await mouse('mousePressed', ...at); await mouse('mouseMoved', at[0] - 40, at[1] - 20); await mouse('mouseReleased', at[0] - 40, at[1] - 20); await frame();
    assert.deepEqual(await camera(), [38, 24]);
    const unedited = await picture('boundariesCanvas3d');
    await view.input('[data-side=right] [data-key=bias]', 1234); await frame();
    assert.notDeepEqual(await picture('boundariesCanvas3d'), unedited);
    await view.input('[data-side=right] [data-key=bias]', 0);
    assert.equal(await see(`document.getElementById('resultView3d').hidden`), true);
    await view.click('#run');
    await until(() => see('Boolean(TEApp.result) && !TEApp.busy && !TEApp.worker'), 'run for the 3D view', 60000);
    await see(`TEApp.tab('results')`); await frame();
    const cut = await picture('resultCanvas3d'); assert(cut[1] > 20);
    // The map and the 3D view: side by side with one size, on a narrow page one above the other. The drawing has the size of its canvas.
    const pair = () => see(`['resultCanvas', 'resultCanvas3d'].map(id => { const c = document.getElementById(id), r = c.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, c.width / devicePixelRatio].map(Math.round); })`);
    const atWidth = async width => { await view.command('Emulation.setDeviceMetricsOverride', {width, height: 900, deviceScaleFactor: 1, mobile: false}); await delay(200); await frame(); return pair(); };
    for (const width of [1440, 1200, 1000]) {
      const [map, block] = await atWidth(width), beside = width > 1180;
      assert.deepEqual(map.slice(2), block.slice(2), 'sizes at ' + width); assert.equal(map[2], map[4]);
      assert.deepEqual([map[1] === block[1], block[0] > map[0] + map[2]], [beside, beside], 'places at ' + width);
      assert(await see(`document.documentElement.scrollHeight <= innerHeight`), 'one scrollbar at ' + width);
    }
    await view.command('Emulation.clearDeviceMetricsOverride'); await delay(200); await frame();
    await see(`document.getElementById('resultCut').click()`); await frame();
    assert.notDeepEqual(await picture('resultCanvas3d'), cut);
    // Opening an example removes the results. The Materials step counts the materials painted in the block.
    const materials = () => see(`document.querySelector('[data-summary="materials"]').textContent`);
    await view.input('#preset', 'layers');
    await until(() => see(`document.getElementById('preset').value === 'layers'`), 'example after a run'); await frame();
    assert.deepEqual(await see(`[TEApp.result, document.getElementById('resultView3d').hidden, document.getElementById('badge').textContent, document.querySelector('[data-summary="results"]').textContent]`), [null, true, 'READY', 'no result yet']);
    // So does a run that fails. The 3D view goes with them, and comes back with the next result, as large as the map.
    const runAt = async amps => {
      await view.input('#bias', amps); await view.click('#run');
      await until(() => see('!TEApp.busy && !TEApp.worker'), `run at ${amps} A`); await frame();
      return see(`[Boolean(TEApp.result), !document.getElementById('resultView3d').hidden, document.getElementById('resultEmpty').textContent.startsWith('No result: the last run failed') && !document.getElementById('resultEmpty').hidden]`);
    };
    assert.deepEqual([await runAt(1), await runAt(60), await runAt(1)], [[true, true, false], [false, false, true], [true, true, false]]);
    const [map, block] = await pair(); assert.deepEqual(map.slice(2), block.slice(2));
    assert.equal(await materials(), '2 used · 300 K');
    await see(`TEApp.fillMaterial()`); assert.equal(await materials(), '1 of 2 used · 300 K');
    // The Solver step: the method and its settings first, the numerical model below them, on one page.
    await see(`TEApp.tab('solver')`);
    assert(await see(`(() => { const [method, model] = ['solverMethod', 'solverModel'].map(id => document.getElementById(id)); return !document.querySelector('#solver [role=tab]') && method.checkVisibility() && model.checkVisibility() && method.getBoundingClientRect().bottom <= model.getBoundingClientRect().top; })()`));
    // Panels and texts take the whole width of the page, and a value of the results stays on one line.
    const width = name => see(`(() => { const p = document.getElementById('${name}'); return [...p.querySelectorAll('.card, .note, .info-block, .legend-note, .solver-method, .equation')].filter(e => e.checkVisibility() && getComputedStyle(e.parentElement).display === 'block')
      .filter(e => { const s = getComputedStyle(e.parentElement); return e.getBoundingClientRect().width < e.parentElement.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 1; }).map(e => e.id || e.className); })()`);
    assert.deepEqual(await width('solver'), []);
    await see(`(async () => { document.getElementById('preset').value = 'planar-hall'; await TEApp.loadPreset(); TEApp.runSimulation(); while (TEApp.busy || TEApp.worker) await new Promise(r => setTimeout(r, 20)); TEApp.tab('results'); })()`);
    assert.equal(await see(`(() => { const e = document.querySelector('#tab-boundaries small'); return e.scrollWidth > e.clientWidth ? 'cut: ' + e.textContent : e.textContent; })()`), 'DC · B (0.354, 0.354, 0) T');
    assert.deepEqual(await width('results'), []);
    assert(await see(`[...document.querySelectorAll('.metrics strong')].every(e => e.checkVisibility() && e.getClientRects().length === 1 && e.getBoundingClientRect().height < 1.5 * parseFloat(getComputedStyle(e).fontSize))`), 'values on one line');
    // Projects: save and import give back the model, the results, the view and the Bode settings, and leave nothing of the model before.
    await see(`globalThis.confirm = () => true; globalThis.pass = async (name, before) => {
      const $ = id => document.getElementById(id), set = (id, v) => { $(id).value = v; for (const t of ['input', 'change']) $(id).dispatchEvent(new Event(t, {bubbles: true})); };
      const load = async p => { $('preset').value = p; await TEApp.loadPreset(); }, run = async () => { TEApp.runSimulation(); while (TEApp.busy || TEApp.worker) await new Promise(r => setTimeout(r, 20)); };
      const save = async () => { let zip; TEApp.download = (n, blob) => { zip = blob; }; await TEApp.saveProject(); return zip; };
      const open = async zip => { const d = new DataTransfer(); d.items.add(new File([zip], 'project.zip')); $('projectFile').files = d.files; await TEApp.importProject(); };
      const state = () => ({model: TEApp.read(), result: TEApp.result, sweep: TEApp.sweepResult, view: TEApp.result && TEApp.captureResultView(), bode: TEApp.bodeOptions()});
      TEApp.tab('results'); await load(name); const model = state(), modelZip = await save();
      await run(); for (const [id, v] of Object.entries({field: 'voltage', profileField: 'qx', harmonic: '2', representation: 'phase', terminalTrace: 'current', profileTime: 5, bodeQuantity: 'temperature', bodeX: 20, bodeUnwrap: 'unwrapped'})) if (!$(id).disabled) set(id, v);
      if (TE.isVolume(TEApp.config)) set('resultPlane', 'yz'); if (TEApp.sweepResult) set('sweepPoint', '1');
      TEApp.moveProbe(1, 0); const full = JSON.parse(JSON.stringify(state())), fullZip = await save();
      if (!TEApp.sweepResult) full.bode = null;
      await load(before); await run(); set('bodeScale', 'db'); set('bodeHarmonic', '3'); await open(modelZip); const a = TE.sameValue(state(), {...model, bode: {...state().bode, scale: 'physical', harmonic: 1}});
      await load(before); await run(); await open(fullZip); const back = JSON.parse(JSON.stringify(state())); if (!TEApp.sweepResult) back.bode = null;
      return [a, TE.sameValue(back, full), $('status').textContent.startsWith('Imported project')];
    }; 0`);
    for (const [name, before] of [['hall', 'joule'], ['joule', 'pad'], ['pad', 'rc'], ['rc', 'pad']])
      assert.deepEqual(await see(`pass('${name}', '${before}')`), [true, true, true], 'project of ' + name);
    await noErrors(view);
    passed('projects: DC, AC, volume and sweep saved and opened again without a difference');
    passed('3D view: three tabs, viewing directions, drag, keys, cut, live boundary labels and its place beside the map; new examples, failed runs, Solver page');
    console.log(`\n${checks} browser smoke checks passed.`);
  } finally {
    if (socket?.readyState === WebSocket.OPEN) try { await send('Browser.close'); } catch {}
    for (const call of pending.values()) { clearTimeout(call.timer); call.reject(new Error('Browser test finished')); }
    socket?.close();
    await new Promise(resolve => server.close(resolve));
    // Only the exact temporary profile created above is removed. The helper processes of the browser end after it and hold
    // files of the profile until then.
    if (child && child.exitCode === null) await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(3000)]);
    if (child && child.exitCode === null) child.kill();
    assert(path.dirname(path.resolve(profile)) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('te-lab-browser-test-'), 'Unexpected temporary profile path');
    let refusal;
    await until(() => {
      try { fs.rmSync(profile, {recursive: true, force: true}); } catch (error) { refusal = error; }
      return !fs.existsSync(profile);
    }, 'removal of the profile', 20000).catch(() => console.error('Could not remove temporary browser profile: ' + refusal?.message));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
