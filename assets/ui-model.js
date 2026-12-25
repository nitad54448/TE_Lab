(function (app) {
  'use strict';
  const {limits: LIMITS, physics: PHYSICS, sweep: SWEEP, resolution: RESOLUTION} = TE.defaults;
  // Limits shown by the page: the choices and ranges of the inputs, and the figures quoted in its notes
  // (<span data-limit="nodes.steady">), with a no-break space between thousands in long numbers.
  app.showLimits = function showLimits() {
    app.$('samples').innerHTML = LIMITS.samplesPerPeriod.options.map(n => `<option>${n}</option>`).join('');
    for (const [id, range] of [['maxPeriods', LIMITS.cycles], ['sweepPoints', LIMITS.sweepPoints]]) {
      app.$(id).min = String(range.minimum);
      app.$(id).max = String(range.maximum);
    }
    document.querySelectorAll('[data-limit]').forEach(e => {
      const value = e.dataset.limit.split('.').reduce((v, key) => v[key], LIMITS);
      e.textContent = value < TE.defaults.display.number.inputPlainMaximum ? String(value) : String(value).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
    });
  };
  app.showLimits();
  // exponent ≠ 0: value is in SI units and shown scaled by 10^exponent (mm, %, µV/K); TE.readScaledInput
  // returns the SI value exactly while the display is unchanged (see TE.setScaledInput).
  app.numberAttrs = function numberAttrs(value, exponent = 0) {
    const shown = exponent ? TE.shiftDecimal(String(value), exponent) : value,
      display = app.esc(TE.formatInputNumber(shown));
    return `value="${display}" data-raw-number="${app.esc(shown)}" data-display-number="${display}"` +
      (exponent ? ` data-si-number="${app.esc(value)}" data-si-display="${display}" data-exponent="${exponent}"` : '');
  };
  app.input = function input(label, key, value, unit = '', exponent = 0) {
    return `<label>${label}<span>${unit}</span><input data-key="${key}" type="number" step="any" required ${['rho', 'Cp', 'k', 'sigma', 'h'].includes(key) ? 'min="0"' : ''} ${app.numberAttrs(value, exponent)}></label>`;
  };
  app.materialsForm = function materialsForm() {
    const canRemove = app.config.materials.length > 1;
    app.$('materialCards').innerHTML = app.config.materials.map((m, i) => `<div class="material-card" role="group" aria-label="Material ${i + 1}" data-material="${i}" style="--material-color:${TE.materialColor(m.color)}"><div class="name-row"><label>Material ${i + 1}<input data-key="name" maxlength="${LIMITS.materialNameLength}" value="${app.esc(m.name)}"></label><label>Color<input type="color" data-key="color" value="${TE.materialColor(m.color)}"></label><button type="button" class="remove-material" data-remove="${i}" title="Remove material" aria-label="Remove material ${i + 1}" ${canRemove ? '' : 'disabled'}>✕</button></div><div class="grid2">${app.input('Density', 'rho', m.rho, 'kg/m³')}${app.input('Heat capacity', 'Cp', m.Cp, 'J/kg K')}${app.input('Thermal conductivity', 'k', m.k, 'W/m K')}${app.input('Electrical conductivity', 'sigma', m.sigma, 'S/m')}${app.input('Resistivity slope β', 'beta', m.beta, '1/K')}${app.input('Seebeck α₃₀₀', 'alpha', m.alpha, 'µV/K', 6)}${app.input('Seebeck slope α′', 'alphaSlope', m.alphaSlope, 'µV/K²', 6)}${app.input('Hall coefficient R_H', 'hall', m.hall, 'm³/C')}${app.input('Nernst coefficient N', 'nernst', m.nernst, 'V/(K·T)')}${app.input('Righi–Leduc S', 'righiLeduc', m.righiLeduc, '1/T')}${app.input('Magnetoresistance m', 'magnetoresistance', m.magnetoresistance, '1/T²')}</div></div>`).join('');
    app.palette();
    if (app.updateMaterialCap) app.updateMaterialCap();
  };
  // The library as option groups by category, for "Paint material" (Geometry) and "Add from library…" (Materials).
  app.library = []; // {file, name, category, color}, filled by app.js from lib/
  app.libraryOptions = function libraryOptions(disabled = false) {
    const order = ['Metals', 'Alloys', 'Thermoelectrics and semimetals', 'Semiconductors', 'Insulators'],
      rank = c => c === 'Other' ? order.length + 1 : order.includes(c) ? order.indexOf(c) : order.length,
      categories = [...new Set(app.library.map(m => m.category))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    return categories.map(c => `<optgroup label="${app.esc(c)}"${disabled ? ' disabled' : ''}>${app.library.filter(m => m.category === c)
      .sort((a, b) => a.name.localeCompare(b.name)).map(m => `<option value="${app.esc(m.file)}">${app.esc(m.name)}</option>`).join('')}</optgroup>`).join('');
  };
  // The paint selector (the model's materials, then the library) and the colour legend under the grid.
  // app.brush is a library material chosen for painting that is not in the model yet: app.useBrush adds it.
  app.brush = null;
  app.brushToken = 0;
  app.palette = function palette() {
    const materials = app.config.materials, select = app.$('paintMaterial'), full = materials.length >= LIMITS.materials;
    select.innerHTML = `<optgroup label="In this model">${materials.map((m, i) => `<option value="m:${i}">${app.esc(m.name)}</option>`).join('')}</optgroup>` + app.libraryOptions(full);
    select.value = app.brush ? app.brush.file : 'm:' + app.selected;
    app.$('paintColor').style.setProperty('--swatch', TE.materialColor((app.brush?.material ?? materials[app.selected])?.color));
    app.$('paintNote').textContent = app.brush ? 'From the library: added to the model when you paint with it.'
      : full ? `The model holds the maximum of ${LIMITS.materials} materials. Remove one to paint with another from the library.` : '';
    app.$('palette').innerHTML = materials.map(m => `<li class="swatch" style="--swatch:${TE.materialColor(m.color)}"><i></i>${app.esc(m.name)}</li>`).join('');
  };
  // Choice in the paint selector: "m:3" is a material of the model, anything else a file of the library.
  // Choosing does not change the model. A slow file never overrides a later choice.
  app.pickPaint = async function pickPaint(value) {
    if (app.busy || app.worker || app.importingProject) return;
    const token = ++app.brushToken;
    try {
      let brush = null;
      if (value.startsWith('m:')) app.selected = Number(value.slice(2));
      else {
        const {material} = await app.libraryRecord(value);
        if (token !== app.brushToken || app.busy || app.worker || app.importingProject) return;
        brush = {file: value, material};
      }
      app.brush = brush;
    } catch (e) {
      if (token === app.brushToken && !app.busy) app.notice(e.message, true);
    } finally {
      if (token === app.brushToken) app.palette();
    }
  };
  app.sameMaterial = (a, b) => ['name', 'rho', 'Cp', 'k', 'sigma', 'alpha', 'beta', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance']
    .every(key => a[key] === b[key]);
  // Makes app.selected the material to paint with. A library material enters the model here, on its first
  // use, unless the model already has it unchanged. False: it could not be added (the reason is shown).
  app.useBrush = function useBrush() {
    const brush = app.brush;
    if (!brush) return true;
    try {
      const config = app.read();
      let index = config.materials.findIndex(m => app.sameMaterial(m, brush.material));
      const added = index < 0;
      if (added) {
        TE.assert(config.materials.length < LIMITS.materials, `Maximum ${LIMITS.materials} materials.`);
        index = config.materials.push({...brush.material}) - 1;
      }
      app.config = config;
      app.selected = index;
      app.brush = null;
      app.materialsForm();
      if (added) app.history?.('Edit', `Added library material ${brush.material.name}`);
      return true;
    } catch (e) {
      app.notice(e.message, true);
      return false;
    }
  };
  app.boundaryForm = function boundaryForm() {
    const range = (name, label, id, values) => `<label data-range="${id}">${label} start <span>%</span><input id="${name}Start${id}" type="number" ${app.numberAttrs(values[0], 2)} min="0" max="100"></label><label data-range="${id}">${label} end <span>%</span><input id="${name}End${id}" type="number" ${app.numberAttrs(values[1], 2)} min="0" max="100"></label>`;
    app.$('electrodes').innerHTML = ['source', 'sink'].map(name => {
      const e = app.config.electrical;
      return `<div class="electrode" data-electrode="${name}" role="group" aria-label="${name === 'source' ? 'Source' : 'Sink'} electrode"><h3>${name.toUpperCase()} ELECTRODE</h3><div class="grid3"><label>Face<select id="${name}Side">${TE.sides.map(side => `<option value="${side}" ${side === e[name + 'Side'] ? 'selected' : ''}>${TE.faceName(side)}</option>`).join('')}</select></label>${range(name, 'Range', '', e[name + 'Range'])}<i class="grid-gap" data-range="2" aria-hidden="true"></i>${range(name, 'Second range', '2', e[name + 'Range2'])}</div></div>`;
    }).join('');
    app.$('thermalCards').innerHTML = TE.sides.map(side => { const b = app.config.thermal[side]; return `<div class="thermal-card" role="group" aria-label="${TE.faceName(side)} face, thermal boundary" data-side="${side}"><h3>${TE.faceName(side)} FACE</h3><label>Condition<select data-key="kind">${['temperature', 'flux', 'convection'].map(k => `<option value="${k}" ${b.kind === k ? 'selected' : ''}>${{
      temperature: 'Temperature · K',
      flux: 'Outward total flux · W/m²',
      convection: 'Convection · ambient K'
    }[k]}</option>`).join('')}</select></label><div class="grid3">${app.input('DC value', 'bias', b.value.bias)}${app.input('AC peak', 'amplitude', b.value.amplitude)}${app.input('Phase', 'phase', b.value.phase, '°')}${app.input('Convection h', 'h', b.h, 'W/m² K')}</div></div>`; }).join('');
  };
  app.fill = function fill() {
    app.brush = null; // another model: paint with its first material
    app.brushToken++;
    app.$('modelNote').textContent = app.config.description;
    app.$('modelNote').hidden = !app.config.description;
    app.$('presetHelp').hidden = !app.config.description;
    app.materialsForm();
    app.boundaryForm();
    const v = app.config.electrical.value, {plus, minus} = app.config.hallProbes, sweep = {...SWEEP, ...app.config.sweep};
    for (const [id, value, exponent] of [['lx', app.config.lx, 3], ['ly', app.config.ly, 3], ['depth', app.config.depth, 3],
      ['hallPlusX', plus.x, 2], ['hallPlusY', plus.y, 2], ['hallPlusZ', plus.z, 2], ['hallMinusX', minus.x, 2], ['hallMinusY', minus.y, 2], ['hallMinusZ', minus.z, 2]]) TE.setScaledInput(app.$(id), value, exponent);
    for (const [id, value] of Object.entries({
      nx: app.config.nx,
      ny: app.config.ny,
      nz: app.config.nz,
      electricalKind: app.config.electrical.kind,
      bias: v.bias,
      amplitude: v.amplitude,
      phase: v.phase,
      mode: app.config.mode,
      frequency: app.config.frequency,
      samples: app.config.samples,
      maxPeriods: app.config.maxPeriods,
      magneticFieldX: app.config.magneticFieldX,
      magneticFieldY: app.config.magneticFieldY,
      magneticField: app.config.magneticField
    })) {
      if (app.$(id).type === 'number') TE.setNumberInput(app.$(id), value);else app.$(id).value = value;
    }
    app.$('excitationMode').value = sweep.enabled ? 'sweep' : app.config.mode === 'steady' || !v.amplitude ? 'steady' : 'periodic';
    // A steady model ignores thermal AC: clear the peaks that would make it periodic. An inactive convection
    // side (h = 0) keeps its displayed values, as every disabled field does, for when h is raised again.
    if (app.config.mode === 'steady') document.querySelectorAll('[data-side]').forEach(card => {
      const b = app.config.thermal[card.dataset.side];
      if (b && (b.kind !== 'convection' || b.h > 0)) TE.setNumberInput(card.querySelector('[data-key="amplitude"]'), 0);
    });
    for (const [id, value] of Object.entries({
      sweepMin: sweep.min,
      sweepMax: sweep.max,
      sweepPoints: sweep.points
    })) TE.setNumberInput(app.$(id), value);
    app.$('sweepSpacing').value = sweep.spacing;
    app.modes();
    app.centerSection();
    app.drawGeometry();
    app.meshPreview();
    app.validateUI();
  };
  // A newly loaded volume is shown at its middle layer.
  app.centerSection = function centerSection() {
    const layers = TE.section(app.config, app.$('geometryPlane').value || 'xy').layers;
    app.$('geometryLayer').max = String(layers);
    app.$('geometryLayer').value = String(1 + Math.floor(layers / 2));
    app.sectionView('geometry', app.config);
  };
  // Ignore fields whose boundary condition makes them inactive. Leave their
  // displayed values intact so switching back can restore the user's inputs.
  app.readBoundaryNumber = function readBoundaryNumber(element, inactiveValue = 0) {
    return element.disabled ? inactiveValue : TE.readNumberInput(element);
  };
  app.read = function read() {
    const c = JSON.parse(JSON.stringify(app.config)),
      volume = app.volumeInput();
    c.materials = [...document.querySelectorAll('[data-material]')].map(card => {
      const m = {};
      card.querySelectorAll('[data-key]').forEach(e => {
        TE.assert(e.value.trim() !== '', 'Complete material fields.');
        const key = e.dataset.key, exponent = Number(e.dataset.exponent ?? 0);
        m[key] = ['name', 'color'].includes(key) ? e.value : exponent ? TE.readScaledInput(e, exponent) : TE.readNumberInput(e);
      });
      return m;
    });
    for (const card of document.querySelectorAll('[data-side]')) {
      const v = {};
      card.querySelectorAll('[data-key]').forEach(e => {
        v[e.dataset.key] = e.dataset.key === 'kind' ? e.value : app.readBoundaryNumber(e, e.dataset.key === 'bias' ? PHYSICS.referenceTemperature : 0);
      });
      c.thermal[card.dataset.side] = {
        kind: v.kind,
        value: {
          bias: v.bias,
          amplitude: v.amplitude,
          phase: v.phase
        },
        h: v.h
      };
    }
    c.electrical = {
      kind: app.$('electricalKind').value,
      value: {
        bias: app.readBoundaryNumber(app.$('bias')),
        amplitude: app.readBoundaryNumber(app.$('amplitude')),
        phase: app.readBoundaryNumber(app.$('phase'))
      }
    };
    for (const name of ['source', 'sink']) {
      c.electrical[name + 'Side'] = app.$(name + 'Side').value;
      c.electrical[name + 'Range'] = [app.scaledNum(name + 'Start', 2), app.scaledNum(name + 'End', 2)];
      c.electrical[name + 'Range2'] = volume ? [app.scaledNum(name + 'Start2', 2), app.scaledNum(name + 'End2', 2)] : [0, 1];
    }
    c.sweep = app.$('excitationMode').value === 'sweep' ? {
      enabled: true,
      min: app.num('sweepMin'),
      max: app.num('sweepMax'),
      points: app.num('sweepPoints'),
      spacing: app.$('sweepSpacing').value
    } : {
      enabled: false
    };
    // The controls of a resolved thickness are hidden with one layer: their values are then the neutral ones.
    c.magneticFieldX = volume ? app.num('magneticFieldX') : 0;
    c.magneticFieldY = volume ? app.num('magneticFieldY') : 0;
    c.magneticField = app.num('magneticField');
    c.hallProbes = {
      plus: {x: app.scaledNum('hallPlusX', 2), y: app.scaledNum('hallPlusY', 2), z: volume ? app.scaledNum('hallPlusZ', 2) : .5},
      minus: {x: app.scaledNum('hallMinusX', 2), y: app.scaledNum('hallMinusY', 2), z: volume ? app.scaledNum('hallMinusZ', 2) : .5}
    };
    c.mode = TE.inferSimulationMode(c);
    // DC models keep the periodic settings, so a later switch to AC restores them. In DC these fields are
    // inactive and never block a run: an empty or out-of-range entry keeps the model's (or default) value.
    const periodic = c.mode === 'periodic', defaults = TE.defaultModel(),
      kept = (id, ok, ...fallbacks) => {
        if (periodic) return app.num(id);
        let value;
        try {
          value = app.num(id);
        } catch {}
        return [value, ...fallbacks].find(ok);
      };
    c.frequency = c.sweep.enabled ? c.sweep.min : kept('frequency', v => Number.isFinite(v) && v > 0, app.config.frequency, defaults.frequency);
    c.samples = kept('samples', v => LIMITS.samplesPerPeriod.options.includes(v), app.config.samples, defaults.samples);
    c.maxPeriods = kept('maxPeriods', v => Number.isInteger(v) && v >= LIMITS.cycles.minimum && v <= LIMITS.cycles.maximum, app.config.maxPeriods, defaults.maxPeriods);
    return c;
  };
  // The thickness is resolved (Nz ≥ 2) in the mesh fields, applied or not.
  app.volumeInput = () => Number(app.$('nz').value) > 1;
  // Shows the controls that act only with a resolved thickness, and names the direction of each electrode range.
  // Hidden fields keep their entries, so that a return to Nz ≥ 2 restores them.
  app.volumeControls = function volumeControls() {
    const volume = app.volumeInput(),
      show = (e, visible) => {
        const field = e.closest?.('.field-with-tip') ?? e.closest?.('label') ?? e;
        field.hidden = !visible;
        e.disabled = !visible;
      };
    for (const id of ['magneticFieldX', 'magneticFieldY', 'hallPlusZ', 'hallMinusZ', 'sourceStart2', 'sourceEnd2', 'sinkStart2', 'sinkEnd2']) show(app.$(id), volume);
    document.querySelectorAll('.grid-gap').forEach(e => e.hidden = !volume);
    app.$('hallProbeGrid').className = volume ? 'grid3' : 'grid2';
    app.$('probeNote').textContent = `Hall voltage probes: V_H = V(P+) − V(P−). Positions in % of the block along x${volume ? ', y and z' : ' and y'}.`;
    for (const name of ['source', 'sink']) {
      const axes = TE.faceAxes(app.$(name + 'Side').value);
      for (const [id, axis] of [['Start', axes[0]], ['End', axes[0]], ['Start2', axes[1]], ['End2', axes[1]]]) {
        const unit = document.querySelector(`[data-electrode="${name}"] label:has(#${name + id}) span, [data-electrode="${name}"] .field-with-tip:has(#${name + id}) label span`);
        if (unit) unit.textContent = `% · ${axis}`;
      }
    }
  };
  app.modes = function modes() {
    app.volumeControls();
    const dc = app.$('excitationMode').value === 'steady',
      open = app.$('electricalKind').value === 'open_circuit';
    // DC disables the AC fields without erasing them, so switching back to AC restores them.
    // Disabled fields are read as 0 (readBoundaryNumber), so DC still solves without electrical AC.
    app.$('bias').disabled = open;
    app.$('amplitude').disabled = dc || open;
    app.$('phase').disabled = dc || open || Number(app.$('amplitude').value) === 0;
    const thermal = {};
    document.querySelectorAll('[data-side]').forEach(card => {
      const kind = card.querySelector('[data-key="kind"]').value,
        h = card.querySelector('[data-key="h"]'),
        a = card.querySelector('[data-key="amplitude"]'),
        bias = card.querySelector('[data-key="bias"]'),
        phase = card.querySelector('[data-key="phase"]');
      h.disabled = kind !== 'convection';
      const inactiveConvection = kind === 'convection' && h.value.trim() !== '' && Number(h.value) === 0;
      bias.disabled = inactiveConvection;
      // Thermal AC is independent of the electrical DC/AC selector.
      a.disabled = inactiveConvection;
      phase.disabled = inactiveConvection || Number(a.value) === 0;
      thermal[card.dataset.side] = {
        kind,
        h: Number(h.value),
        value: {
          amplitude: Number(a.value)
        }
      };
    });
    const mode = TE.inferSimulationMode({
      electrical: {
        kind: app.$('electricalKind').value,
        value: {
          amplitude: dc ? 0 : Number(app.$('amplitude').value)
        }
      },
      thermal
    });
    app.$('mode').value = mode;
    app.$('solverMethod').textContent = mode === 'steady' ? 'DC stationary' : 'Periodic';
    app.$('periodicSettings').hidden = mode === 'steady';
    app.$('periodicNote').hidden = mode === 'steady';
    for (const id of ['frequency', 'samples', 'maxPeriods']) app.$(id).disabled = mode === 'steady';
    const sweep = app.$('excitationMode').value === 'sweep',
      freqLabel = app.$('singleFrequencyLabel'),
      freqWrap = freqLabel.closest?.('.field-with-tip');
    app.$('sweepSettings').hidden = !sweep;
    freqLabel.hidden = sweep;
    if (freqWrap) freqWrap.hidden = sweep;
    app.$('frequency').disabled = sweep || mode === 'steady';
    for (const id of ['sweepMin', 'sweepMax', 'sweepPoints', 'sweepSpacing']) app.$(id).disabled = !sweep;
    // A sweep needs an AC excitation; without one, say so instead of naming a periodic method whose settings are hidden.
    if (sweep) app.$('solverMethod').textContent = mode === 'steady' ? 'Frequency sweep · needs a nonzero AC peak' : 'Periodic · frequency sweep';
  };
  // Section of a volume drawn by the material grid (name 'geometry') or by the result maps ('result'). Reads the
  // section controls, keeps them inside the model c, and hides them for a planar model, which is its own section.
  app.sectionView = function sectionView(name, c) {
    const layer = app.$(name + 'Layer'),
      view = TE.section(c, app.$(name + 'Plane').value || 'xy', (Number(layer.value) || 1) - 1);
    app.$(name + 'Section').hidden = !TE.isVolume(c);
    layer.max = String(view.layers);
    layer.value = String(view.index + 1);
    // The layer number stands above the slider handle, whose centre travels 8 px inside either end of the track.
    const index = app.$(name + 'LayerIndex'), at = view.layers > 1 ? view.index / (view.layers - 1) : 0;
    index.textContent = String(view.index + 1);
    index.style.left = `calc(8px + ${at} * (100% - 16px))`;
    const text = `${view.w} = ${app.fmt(view.position * 1000)} mm · layer ${view.index + 1} of ${view.layers}`;
    app.$(name + 'LayerText').textContent = text;
    layer.setAttribute('aria-valuetext', text);
    return view;
  };
  app.paintAt = function paintAt(e) {
    if (app.busy || app.worker || app.importingProject || !app.geomFrame) return;
    const rect = app.$('geometryCanvas').getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top,
      f = app.geomFrame;
    if (x < f.left || x >= f.left + f.w || y < f.top || y >= f.top + f.h) return;
    const view = app.sectionView('geometry', app.config),
      i = Math.floor((x - f.left) / f.w * view.nx),
      j = view.ny - 1 - Math.floor((y - f.top) / f.h * view.ny);
    app.paintCell(view.cell(i, j));
  };
  // Shared by pointer strokes and the keyboard cell cursor of the material grid.
  app.paintCell = function paintCell(k) {
    if (app.busy || app.worker || app.importingProject || !app.useBrush()) return;
    // "Paint all layers" paints the whole line of cells behind the one clicked.
    const c = app.config, axis = {xy: 2, xz: 1, yz: 0}[app.$('geometryPlane').value] ?? 2,
      stride = [1, c.nx, c.nx * c.ny][axis],
      cells = TE.isVolume(c) && app.$('paintThrough').checked
        ? Array.from({length: [c.nx, c.ny, c.nz][axis]}, (_, l) => k + (l - TE.cellPosition(c, k)[axis]) * stride) : [k];
    if (cells.every(cell => c.materialMap[cell] === app.selected)) return;
    for (const cell of cells) c.materialMap[cell] = app.selected;
    app.paintChanged = true; // validated once when the stroke ends
    app.dirty();
    // Coalesce redraws while dragging: at most one full canvas redraw per frame.
    if (!app.geometryFrame) app.geometryFrame = requestAnimationFrame(() => {
      app.geometryFrame = 0;
      app.drawGeometry();
    });
  };
  app.validationTargets = function validationTargets(path) {
    const direct = {
      lx: 'lx',
      ly: 'ly',
      depth: 'depth',
      nx: 'nx',
      ny: 'ny',
      nz: 'nz',
      mode: 'mode',
      frequency: 'frequency',
      samples: 'samples',
      maxPeriods: 'maxPeriods',
      'electrical.kind': 'electricalKind',
      'electrical.value.bias': 'bias',
      'electrical.value.amplitude': 'amplitude',
      'electrical.value.phase': 'phase',
      magneticFieldX: 'magneticFieldX',
      magneticFieldY: 'magneticFieldY',
      magneticField: 'magneticField',
      'sweep.min': 'sweepMin',
      'sweep.max': 'sweepMax',
      'sweep.points': 'sweepPoints',
      'sweep.spacing': 'sweepSpacing'
    };
    if (direct[path]) return [app.$(direct[path])];
    if (path === 'sweep.range') return [app.$('sweepMin'), app.$('sweepMax')];
    if (path === 'sweep') return ['sweepMin', 'sweepMax', 'sweepPoints', 'sweepSpacing'].map(app.$);
    const probe = path.match(/^hallProbes\.(plus|minus)$/);
    if (probe) return probe[1] === 'plus' ? ['hallPlusX', 'hallPlusY', 'hallPlusZ'].map(app.$) : ['hallMinusX', 'hallMinusY', 'hallMinusZ'].map(app.$);
    if (path === 'hallProbes') return ['hallPlusX', 'hallPlusY', 'hallPlusZ', 'hallMinusX', 'hallMinusY', 'hallMinusZ'].map(app.$);
    const material = path.match(/^materials\.(\d+)\.(\w+)$/);
    if (material) return [...document.querySelectorAll(`[data-material="${material[1]}"] [data-key="${material[2]}"]`)];
    const thermal = path.match(/^thermal\.(left|right|top|bottom|back|front)\.(?:value\.)?(\w+)$/);
    if (thermal) return [...document.querySelectorAll(`[data-side="${thermal[1]}"] [data-key="${thermal[2]}"]`)];
    const electrode = path.match(/^electrical\.(source|sink)(Side|Range2?)$/);
    if (electrode) return electrode[2] === 'Side' ? [app.$(electrode[1] + 'Side')] : [app.$(electrode[1] + 'Start' + electrode[2].slice(5)), app.$(electrode[1] + 'End' + electrode[2].slice(5))];
    return [];
  };
  // The name a user sees for a field: its card (material, thermal side, electrode) and its label text.
  // Empty when the label cannot be read; the validation summary then falls back to the model path.
  app.fieldLabel = function fieldLabel(e) {
    try {
      const label = e.labels?.[0] ?? e.closest?.('label'),
        name = label?.childNodes ? [...label.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() : '';
      if (!name) return '';
      const card = e.closest?.('[data-material]'), side = e.closest?.('[data-side]'), electrode = e.closest?.('.electrode');
      const where = card ? `Material ${Number(card.dataset.material) + 1}`
        : side ? `${TE.faceName(side.dataset.side)} face`
        : electrode ? electrode.getAttribute?.('aria-label') ?? '' : '';
      return !where || name.startsWith(where) ? name : `${where} · ${name}`;
    } catch { return ''; }
  };
  app.validateUI = function validateUI() {
    const controls = [...document.querySelectorAll('.settings input,.settings select')];
    controls.forEach(e => {
      e.setCustomValidity('');
      e.removeAttribute('aria-invalid');
      e.removeAttribute('aria-describedby');
      e.removeAttribute('title');
      e.classList.remove('unusual');
    });
    const issues = [];
    // Card fields are named by their model path (materials.1.nernst, thermal.left.value.bias), like the
    // issues of TE.validateConfig, never by an element id: the tooltips give some of them generated ids.
    const fieldPath = e => {
      const key = e.dataset.key, card = e.closest?.('[data-material]'), side = e.closest?.('[data-side]');
      if (key && card) return `materials.${card.dataset.material}.${key}`;
      if (key && side) return `thermal.${side.dataset.side}.${key === 'h' ? 'h' : 'value.' + key}`;
      return e.id || key;
    };
    for (const e of controls.filter(e => e.type === 'number' && !e.disabled)) {
      try {
        TE.readNumberInput(e);
      } catch {
        issues.push({
          path: fieldPath(e),
          message: 'Enter a finite numerical value.',
          elements: [e]
        });
      }
    }
    let warnings = [];
    if (!issues.length) {
      try {
        let draft = app.read();
        const g = app.geometryInput();
        if (app.countsOK(g) && TE.nodeCount(g) <= TE.nodeLimit('steady', g)) draft = TE.remeshConfig(draft, {
          ...g,
          lx: app.config.lx,
          ly: app.config.ly,
          depth: app.config.depth
        });
        Object.assign(draft, g);
        const baseIssues = TE.validateConfig(draft);
        issues.push(...(draft.sweep.enabled ? baseIssues.filter(e => e.path !== 'frequency') : baseIssues));
        if (!issues.length) warnings = TE.modelWarnings(draft);
        if (draft.sweep.enabled) {
          try {
            TE.validateSweep(draft);
          } catch (e) {
            if (e.validationIssues) {
              for (const item of e.validationIssues) {
                const path = item.path === 'frequency' ? 'sweep.range' : item.path;
                if (!issues.some(x => x.path === path && x.message === item.message)) issues.push({path, message: item.message});
              }
            } else {
              const path = /minimum|maximum|too close/.test(e.message) ? 'sweep.range' : /points|retained data/.test(e.message) ? 'sweep.points' : /spacing/.test(e.message) ? 'sweep.spacing' : /AC excitation/.test(e.message) ? 'electrical.value.amplitude' : 'sweep';
              issues.push({path, message: e.message});
            }
          }
        }
      } catch (e) {
        issues.push({
          path: 'model',
          message: e.message
        });
      }
    }
    // Each listed issue names its field by the visible label and links to it; the field points back at
    // its line of the summary (aria-describedby), so the message is read with the field, not only in a title.
    const listed = TE.defaults.interface.listedIssues, labels = [];
    app.validationIssueTargets = [];
    issues.forEach((issue, index) => {
      const targets = (issue.elements || app.validationTargets(issue.path)).filter(Boolean);
      app.validationIssueTargets.push(targets.find(e => !e.disabled) ?? targets[0] ?? null);
      labels.push(targets[0] ? app.fieldLabel(targets[0]) : '');
      for (const e of targets) {
        e.setCustomValidity(issue.message);
        e.setAttribute('aria-invalid', 'true');
        e.title = issue.message;
        if (index < listed) e.setAttribute('aria-describedby', [e.getAttribute?.('aria-describedby'), 'validationIssue' + index].filter(Boolean).join(' '));
      }
    });
    // The field of a warning keeps its value; it is only marked. In a sweep the highest frequency is the one judged.
    if (!issues.length) warnings.forEach((warning, index) => {
      for (const e of app.validationTargets(warning.path === 'frequency' && app.$('excitationMode').value === 'sweep' ? 'sweep.max' : warning.path).filter(Boolean)) {
        e.classList.add('unusual');
        e.title = [e.title, warning.message].filter(Boolean).join('\n');
        e.setAttribute('aria-describedby', [e.getAttribute?.('aria-describedby'), 'validationWarning' + index].filter(Boolean).join(' '));
      }
    });
    // Both boxes are polite live regions: rewrite them only when their text changes, so assistive
    // technology announces a new problem once rather than on every keystroke.
    const show = (id, html) => {
      const box = app.$(id);
      box.hidden = !html;
      if (box.dataset.shown !== html) {
        box.innerHTML = html;
        box.dataset.shown = html;
      }
    };
    show('validationSummary', issues.length ? '<strong>Correct these inputs before applying, exporting or running:</strong><ul>' + issues.slice(0, listed).map((e, i) => `<li id="validationIssue${i}">${labels[i] ? `<a href="#" data-issue="${i}">${app.esc(labels[i])}</a>` : `<b>${app.esc(e.path)}</b>`} — ${app.esc(e.message)}</li>`).join('') + '</ul>' + (issues.length > listed ? `<small>${issues.length - listed} more issue(s) are highlighted in the form.</small>` : '') : '');
    show('validationWarnings', !issues.length && warnings.length ? '<strong>Check before running (nothing is blocked):</strong><ul>' + warnings.map((w, i) => `<li id="validationWarning${i}">${app.esc(w.message)}</li>`).join('') + '</ul>' : '');
    for (const id of ['run', 'save']) app.$(id).disabled = Boolean(app.busy || app.worker || app.exporting) || issues.length > 0;
    let pending = false,
      signature = null;
    try {
      const g = app.geometryInput();
      pending = app.meshChanged(g);
      signature = JSON.stringify(g);
    } catch {}
    const apply = app.$('applyGrid');
    apply.disabled = Boolean(app.busy || app.worker) || issues.length > 0 || !pending;
    apply.classList.toggle('mesh-pending', !apply.disabled);
    if (!pending) {
      app.lastMeshEdit = null;
      apply.classList.remove('mesh-flash');
    } else if (!apply.disabled && signature !== app.lastMeshEdit) {
      app.lastMeshEdit = signature;
      apply.classList.remove('mesh-flash');
      void apply.offsetWidth;
      apply.classList.add('mesh-flash');
    }
    return issues.length === 0;
  };
  app.geometryInput = function geometryInput() {
    return {
      nx: app.num('nx'),
      ny: app.num('ny'),
      nz: app.num('nz'),
      lx: app.scaledNum('lx', 3),
      ly: app.scaledNum('ly', 3),
      depth: app.scaledNum('depth', 3)
    };
  };
  app.meshChanged = function meshChanged(g) {
    return g.nx !== app.config.nx || g.ny !== app.config.ny || g.nz !== TE.layers(app.config) || ['lx', 'ly', 'depth'].some(key => Math.abs(g[key] - app.config[key]) > RESOLUTION.meshDimension);
  };
  app.countsOK = g => [g.nx, g.ny, g.nz].every(Number.isInteger) && g.nx >= 2 && g.ny >= 1 && g.nz >= 1;
  // "24 × 8" for one layer, "24 × 8 × 6" for a volume.
  app.countsText = g => [g.nx, g.ny, ...(TE.isVolume(g) ? [g.nz] : [])].join(' × ');
  app.meshPreview = function meshPreview() {
    try {
      const g = app.geometryInput(),
        valid = app.countsOK(g),
        limit = TE.nodeLimit('steady', g);
      app.$('meshSummary').textContent = valid ? `${app.countsText(g)} = ${TE.cellCount(g)} elements / ${TE.nodeCount(g)} nodes` : 'Enter whole-number counts: Nx ≥ 2, Ny ≥ 1 and Nz ≥ 1.';
      const large = valid && TE.nodeCount(g) > limit, changed = app.meshChanged(g),
        mixed = valid && !large && changed ? TE.mixedCells(app.config, TE.remeshConfig(app.config, g)) : 0;
      app.$('meshPending').textContent = large ? `Too large: maximum ${limit} nodes.`
        : changed ? 'Pending change — Apply mesh, Run simulation or Save project will apply it.' + (mixed ? ` ${mixed} new elements cover more than one material and will take the one at their centre.` : '') : 'Mesh is up to date.';
    } catch {
      app.$('meshSummary').textContent = 'Enter valid dimensions and element counts.';
      app.$('meshPending').textContent = '';
    }
  };
  app.applyGeometry = function applyGeometry() {
    const c = app.read(),
      g = app.geometryInput(),
      candidate = TE.remeshConfig(c, g);
    TE.assertValidConfig(candidate);
    if (candidate.sweep.enabled) TE.validateSweep(candidate);
    app.config = candidate;
    app.drawGeometry();
    app.meshPreview();
    app.validateUI();
    return app.config;
  };
  app.applyMesh = () => {
    if (app.busy) return;
    try {
      const before = app.config;
      app.applyGeometry();
      const mixed = TE.mixedCells(before, app.config);
      app.dirty();
      app.history?.('Edit', `Apply mesh ${app.countsText(app.config)}`);
      app.$('status').textContent = `Mesh applied: ${app.countsText(app.config)} = ${TE.cellCount(app.config)} elements, ${TE.nodeCount(app.config)} nodes. ${mixed ? `${mixed} elements cover more than one material of the old mesh and took the one at their centre: inspect the material regions.` : 'The material regions keep their shares of the block.'}`;
    } catch (e) {
      app.notice(e.message, true);
    }
  };
  app.fillMaterial = () => {
    if (app.busy || !app.useBrush()) return;
    app.config.materialMap.fill(app.selected);
    app.drawGeometry();
    app.dirty();
    app.validateUI(); // the electrode checks depend on the material map
    app.history?.('Edit', `Filled domain with ${app.config.materials[app.selected]?.name || 'selected material'}`);
  };
  app.updateMaterialCap = () => {
    const atLimit = app.config.materials.length >= LIMITS.materials;
    if (app.$('addMaterial')) app.$('addMaterial').disabled = atLimit;
    if (app.$('presetMaterial')) app.$('presetMaterial').disabled = atLimit;
    if (app.$('materialFilesButton')) app.$('materialFilesButton').disabled = atLimit;
  };
  app.removeMaterial = (index) => {
    if (app.busy) return;
    if (app.config.materials.length <= 1) return;
    try {
      try {
        app.config = app.read();
      } catch {
        document.querySelectorAll('[data-material]').forEach(card => {
          const i = Number(card.dataset.material), m = app.config.materials[i];
          if (!m || i === index) return;
          card.querySelectorAll('[data-key]').forEach(e => {
            const key = e.dataset.key, exponent = Number(e.dataset.exponent ?? 0);
            try {
              if (['name', 'color'].includes(key)) m[key] = e.value;
              else if (e.value.trim() !== '') m[key] = exponent ? TE.readScaledInput(e, exponent) : TE.readNumberInput(e);
            } catch {}
          });
        });
      }
      const removed = app.config.materials[index]?.name || `Material ${index + 1}`;
      app.config.materials.splice(index, 1);
      let repainted = 0;
      for (let k = 0; k < app.config.materialMap.length; k++) {
        const m = app.config.materialMap[k];
        if (m === index) {
          app.config.materialMap[k] = 0;
          repainted++;
        } else if (m > index) app.config.materialMap[k] = m - 1;
      }
      if (app.selected === index) app.selected = 0;
      else if (app.selected > index) app.selected--;
      app.materialsForm();
      app.drawGeometry();
      app.dirty();
      app.validateUI();
      // Cells painted with the removed material now use material 1: say so, since the geometry changed.
      const replacement = app.config.materials[0]?.name || 'Material 1',
        summary = `Removed material ${removed}` + (repainted ? `; ${repainted} cell${repainted === 1 ? '' : 's'} painted with it now use ${replacement}.` : '.');
      app.$('status').textContent = summary + (repainted ? ' Inspect the material map on the Geometry tab.' : '');
      app.history?.('Edit', summary);
    } catch (e) {
      app.notice(e.message, true);
    }
  };
  app.addMaterial = () => {
    if (app.busy) return;
    try {
      app.config = app.read();
      TE.assert(app.config.materials.length < LIMITS.materials, `Maximum ${LIMITS.materials} materials.`);
      const {material, colors} = TE.defaults.newMaterial;
      app.config.materials.push({...material, color: colors[app.config.materials.length % colors.length]});
      app.materialsForm();
      app.dirty();
      app.validateUI();
      app.history?.('Edit', `Added material ${material.name}`);
    } catch (e) {
      app.notice(e.message, true);
    }
  };
  // Material files use SI units, including alpha in V/K and alphaSlope in V/K². A file holds the material in a
  // wrapper that names the format, or the bare material object.
  const MATERIAL_FORMAT = 'TE_2D_material', MATERIAL_VERSION = 1;
  app.parseMaterialJson = function parseMaterialJson(text) {
    const data = JSON.parse(text);
    TE.assert(data && typeof data === 'object' && !Array.isArray(data), 'Expected a material JSON object.');
    const wrapped = ['format', 'version', 'material'].some(key => Object.hasOwn(data, key));
    TE.assert(!wrapped || data.format === MATERIAL_FORMAT && data.version === MATERIAL_VERSION,
      `Unsupported material file: expected "format": "${MATERIAL_FORMAT}", "version": ${MATERIAL_VERSION}.`);
    TE.assert(data.referenceTemperature === undefined || data.referenceTemperature === PHYSICS.referenceTemperature,
      `Material properties must be referenced to ${PHYSICS.referenceTemperature} K.`);
    const source = wrapped ? data.material : data;
    TE.assert(source && typeof source === 'object' && !Array.isArray(source), 'Expected a material object.');
    TE.assert(source.referenceTemperature === undefined || source.referenceTemperature === PHYSICS.referenceTemperature,
      `Material properties must be referenced to ${PHYSICS.referenceTemperature} K.`);
    TE.assert(typeof source.name === 'string' && source.name.trim().length > 0 && source.name.length <= LIMITS.materialNameLength,
      `Material name must contain 1–${LIMITS.materialNameLength} characters.`);
    const material = {name: source.name.trim()};
    for (const key of ['rho', 'Cp', 'k', 'sigma', 'alpha', 'beta', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance']) {
      const value = source[key] === undefined && ['beta', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance'].includes(key) ? 0 : source[key];
      TE.assert(typeof value === 'number' && Number.isFinite(value), `Material ${key} must be a finite number in SI units.`);
      if (['rho', 'Cp', 'k', 'sigma'].includes(key)) TE.assert(value > 0, `Material ${key} must be positive.`);
      material[key] = value;
    }
    TE.assert(source.color === undefined || /^#[0-9a-f]{6}$/i.test(source.color), 'Material color must use #RRGGBB.');
    material.color = TE.materialColor(source.color);
    return material;
  };
  app.importMaterialJson = async () => {
    const input = app.$('materialFiles');
    const file = input.files[0];
    if (!file) return;
    try {
      TE.assert(!app.worker && !app.importingProject, 'Wait until the current operation finishes.');
      TE.assert(file.size <= LIMITS.materialFileBytes, `Material JSON must be at most ${TE.sizeText(LIMITS.materialFileBytes)}.`);
      const material = app.parseMaterialJson(await file.text());
      if (app.busy || app.worker || app.importingProject) return;
      const config = app.read();
      TE.assert(config.materials.length < LIMITS.materials, `Maximum ${LIMITS.materials} materials.`);
      config.materials.push(material);
      app.config = config;
      app.materialsForm();
      app.drawGeometry();
      app.dirty();
      app.validateUI();
      app.history?.('Edit', `Imported material ${material.name}`);
    } catch (error) {
      if (!app.busy) app.notice(error.message, true);
    } finally {
      input.value = '';
    }
  };
  // Thermoelectric module example: one n/p Bi2Te3 couple between alumina plates, cut through the
  // middle of the legs. Cells are 0.2 mm (x) × 0.1 mm (y): legs 1.4 × 1.6 mm, copper 0.3 mm,
  // alumina 0.6 mm, air gap 1 mm. Material indices: 0 p, 1 n, 2 copper, 3 alumina, 4 air.
  app.moduleLayout = function moduleLayout() {
    const lead = 3, leg = 7, gap = 5, ceramic = 6, copper = 3, height = 16,
      nx = 2 * lead + 2 * leg + gap,
      ny = 2 * ceramic + 2 * copper + height,
      P = 0, N = 1, CU = 2, CERAMIC = 3, AIR = 4,
      map = Array(nx * ny).fill(AIR),
      fill = (i0, i1, j0, j1, m) => {
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) map[j * nx + i] = m;
      };
    const nStart = lead, pStart = lead + leg + gap, strap = ceramic, legBottom = ceramic + copper, legTop = legBottom + height;
    fill(0, nx, 0, ceramic, CERAMIC);
    fill(0, nx, ny - ceramic, ny, CERAMIC);
    fill(0, nStart + leg, strap, legBottom, CU); // left lead under the n leg
    fill(pStart, nx, strap, legBottom, CU); // right lead under the p leg
    fill(nStart, pStart + leg, legTop, legTop + copper, CU); // top strap joining the legs
    fill(nStart, nStart + leg, legBottom, legTop, N);
    fill(pStart, pStart + leg, legBottom, legTop, P);
    return {nx, ny, lx: 5e-3, ly: 3.4e-3, map, contact: [strap / ny, legBottom / ny]};
  };
  // Library materials used by the examples (files of lib/). Each entry has a
  // role check and a built-in copy that mirrors the library file. The module, couple, RC, film, Peltier-leg
  // and planar Hall examples read the files and use a copy only when a file is missing, invalid or unsuitable
  // (legs need the right Seebeck sign, copper must conduct, plates and gaps must insulate); the other examples
  // with a library material always use the copy.
  const COPIES = TE.defaults.fallbackMaterials, {conductorMinimum, insulatorMaximum} = TE.defaults.materialRoles,
    insulates = m => m.sigma < insulatorMaximum;
  app.libraryCopies = Object.fromEntries(Object.entries({
    'Ge_p_reference.json': m => m.sigma > 0 && m.hall > 0, // also the material of the Hall, p-Ge example
    'Ge_n_1e15.json': m => m.hall < 0 && m.magnetoresistance > 0, // the planar Hall effect needs a magnetoresistance
    'Bi2Te3.json': m => m.alpha > 0,
    'Bi2Te3_n_type.json': m => m.alpha < 0,
    'Copper.json': m => m.sigma > conductorMinimum, // TE.libraryCopper, shared with the startup and Joule examples
    'Alumina.json': insulates,
    'Air.json': insulates
  }).map(([file, suits]) => [file, [suits, COPIES[file]]]));
  // Reads one library material. Served over HTTP, the file in lib/ is read (an invalid file is reported,
  // never replaced). Opened from disk, browsers block reading lib/, so the record comes from
  // lib/catalog.js, the offline snapshot that build_catalog.py writes next to index.json.
  app.libraryRecord = async function libraryRecord(file) {
    const catalog = globalThis.TE_MATERIAL_CATALOG,
      offline = globalThis.location?.protocol === 'file:';
    if (!offline) {
      let text = null;
      try {
        const res = await fetch('lib/' + file, {cache: 'no-cache'});
        if (res.ok) text = await res.text();
      } catch {}
      if (text !== null) return {material: app.parseMaterialJson(text), via: 'file'};
    }
    TE.assert(catalog && Object.hasOwn(catalog, file), `Could not load lib/${file}. ${offline ? 'Run python lib/build_catalog.py to rebuild lib/catalog.js, or use Add material json.' : 'Check that the file exists in lib/.'}`);
    return {material: app.parseMaterialJson(JSON.stringify(catalog[file])), via: 'catalog'};
  };
  // Returns the materials in the order given and a description of where each came from.
  app.loadLibraryMaterials = async function loadLibraryMaterials(files) {
    const loaded = await Promise.all(files.map(async file => {
      const [ok, fallback] = app.libraryCopies[file];
      try {
        const {material, via} = await app.libraryRecord(file);
        if (!ok(material)) throw new Error();
        return {material, file, via};
      } catch {
        return {material: {...fallback}, file: null, via: null};
      }
    }));
    const library = loaded.filter(v => v.via === 'file').map(v => 'lib/' + v.file),
      snapshot = loaded.filter(v => v.via === 'catalog').map(v => v.file),
      builtIn = loaded.filter(v => !v.via).map(v => v.material.name),
      parts = [];
    if (library.length) parts.push('from ' + library.join(', '));
    if (snapshot.length) parts.push('from the lib/catalog.js copies of ' + snapshot.join(', '));
    if (builtIn.length) parts.push('from built-in copies of ' + builtIn.join(', '));
    return {materials: loaded.map(v => v.material), source: parts.join('; ')};
  };
  app.moduleMaterials = async function moduleMaterials() {
    const result = await app.loadLibraryMaterials(['Bi2Te3.json', 'Bi2Te3_n_type.json', 'Copper.json', 'Alumina.json', 'Air.json']),
      [p, n] = result.materials;
    if (p.color.toLowerCase() === n.color.toLowerCase()) n.color = [COPIES['Bi2Te3_n_type.json'], COPIES['Bi2Te3.json']].find(m => m.color !== p.color.toLowerCase()).color;
    return result;
  };
  app.moduleConfig = async function moduleConfig(loaded = null) {
    const {materials, source} = loaded ?? await app.moduleMaterials(),
      {nx, ny, lx, ly, map, contact} = app.moduleLayout(),
      flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
    return {
      ...TE.defaultModel(),
      description: 'Thermoelectric module: one Bi2Te3 n/p couple between alumina plates, cut through the middle of the legs (planar section, thickness 1.4 mm). ' +
        'Current enters the copper lead at −X, runs along +y through the n leg, crosses the strap and returns along −y through the p leg to the lead at +X: the legs are electrically in series and thermally in parallel. ' +
        'Default: Peltier cooler at 4 A DC. The −Y plate sits on a 300 K heat sink and the +Y plate is insulated, so the +Y plate cools to its no-load limit. ' +
        'Try: current arrows on the Results map; more current (cooling improves up to an optimum, then Joule heating wins); a heat load as a negative flux on +Y (positive = outward); a negative current to reverse the heat flow; ' +
        'a generator with −Y at 350 K, +Y at 300 K and open circuit (Seebeck voltage). A real module repeats this couple (e.g. 127 times): voltage and heat pumping scale with the number of couples. ' +
        'Idealized: no contact resistance, no radiation or convection in the air gap, insulated −X and +X faces, Bi2Te3 properties that do not change with temperature. Material properties ' + source + '.',
      mode: 'steady',
      nx,
      ny,
      lx,
      ly,
      depth: 1.4e-3,
      frequency: .5,
      materials,
      materialMap: map,
      thermal: {left: flux(), right: flux(), top: flux(), bottom: {kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}},
      electrical: {kind: 'current', value: {bias: 4, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [...contact], sinkRange: [...contact]}
    };
  };
  // The same couple in 3D: square legs 1.4 × 1.4 mm, with 0.4 mm of air behind and in front of them. The layout of
  // moduleLayout holds in the seven middle layers; the outer two on each side have ceramic plates and air only.
  app.coupleConfig = async function coupleConfig() {
    const loaded = await app.moduleMaterials(),
      {source} = loaded,
      base = await app.moduleConfig(loaded),
      margin = 2, leg = 7, nz = 2 * margin + leg, CERAMIC = 3, AIR = 4,
      outer = base.materialMap.map(m => m === CERAMIC ? CERAMIC : AIR),
      across = [margin / nz, (margin + leg) / nz];
    return {
      ...base,
      description: '3D thermoelectric couple: the Bi2Te3 n/p couple of the module example with its real square legs, 1.4 mm × 1.4 mm × 1.6 mm, between alumina plates 2.2 mm deep, with 0.4 mm of air on the −Z and +Z sides of the legs. ' +
        'Current enters the copper lead at −X, runs along +y through the n leg, crosses the strap and returns along −y through the p leg to the lead at +X. Peltier cooler at 4 A DC, −Y plate on a 300 K heat sink, all other faces insulated. The Bi2Te3 properties do not change with temperature. ' +
        'Expected: 86 mV and 0.34 W, and a +Y plate at 236.7 K without load, 0.4 K above the planar module example, because the air beside the legs conducts a little heat past them. ' +
        'Try: the sections xz (through the legs) and yz (across one leg) on the Results map; convection on the −Z and +Z faces; a heat load as a negative flux on +Y; an air gap filled with alumina. Material properties ' + source + '.',
      nz,
      depth: nz * 2e-4,
      materialMap: Array.from({length: nz}, (_, k) => k < margin || k >= margin + leg ? outer : base.materialMap).flat(),
      electrical: {...base.electrical, sourceRange2: [...across], sinkRange2: [...across]}
    };
  };
  // Contact pad on a block: the current spreads in all three directions, which a planar model cannot show.
  app.padConfig = function padConfig() {
    const base = TE.defaultModel(), n = 24, nz = 12, pad = [.375, .625],
      flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
    return {
      ...base,
      description: '3D contact pad: 0.5 A DC enters a 2 mm × 2 mm × 1 mm block of p-type BiTe through a 0.5 mm × 0.5 mm contact at the middle of its +Z face and leaves through the whole −Z face, which is held at 300 K. ' +
        'Positive current entering a p-type material absorbs the Peltier heat αT·I under the pad: this spot cooler reaches 286.8 K there, while the corners of the +Z face stay at 297.7 K. ' +
        'The current spreads in all three directions, which a planar model cannot show. Without the Seebeck effect (set α₃₀₀ and α′ to 0) the resistance is a spreading resistance: 0.434/(σs) = 8.7 mΩ for a square pad of side s on a half-space, 7.2 mΩ for this block and mesh, and about 8.1 mΩ in the limit of fine meshes (the field is singular at the pad edge, so convergence is slow). ' +
        'Try: the sections xz and yz with current arrows on the Results map; a second source range of 0 to 100 % (the pad becomes a strip, a planar problem, and cools to 292.6 K only); an AC current to see how deep the thermal wave penetrates (use a coarser mesh); a field Bx or By with a Hall coefficient.',
      mode: 'steady', nx: n, ny: n, nz, lx: .002, ly: .002, depth: .001,
      materials: [{...base.materials[1]}],
      materialMap: Array(n * n * nz).fill(0),
      hallProbes: {plus: {x: .5, y: .5, z: 1}, minus: {x: 0, y: .5, z: 1}},
      thermal: {left: flux(), right: flux(), bottom: flux(), top: flux(), back: {kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}, front: flux()},
      electrical: {kind: 'current', value: {bias: .5, amplitude: 0, phase: 0}, sourceSide: 'front', sinkSide: 'back', sourceRange: [...pad], sourceRange2: [...pad], sinkRange: [0, 1], sinkRange2: [0, 1]},
      sweep: {enabled: false}
    };
  };
  // Benchmarks: volumes whose result is known, from an exact solution or from a published calculation. The regression
  // suite compares each of them with its reference; README lists the references.
  const insulatedFaces = given => ({...Object.fromEntries(TE.sides.map(side => [side, {kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0}])), ...given}),
    heldAt = kelvin => ({kind: 'temperature', value: {bias: kelvin, amplitude: 0, phase: 0}, h: 0}),
    // Constant excitation between two whole faces.
    betweenFaces = (kind, bias, sourceSide, sinkSide) => ({kind, value: {bias, amplitude: 0, phase: 0}, sourceSide, sinkSide,
      sourceRange: [0, 1], sourceRange2: [0, 1], sinkRange: [0, 1], sinkRange2: [0, 1]});
  // Peltier leg of Jaegle (2008), also the Thermoelectric Leg model of COMSOL. Cells of 0.25 × 0.25 × 0.1 mm.
  app.peltierLegConfig = async function peltierLegConfig() {
    const {materials, source} = await app.loadLibraryMaterials(['Copper.json', 'Bi2Te3.json']),
      n = 4, cap = 1, leg = 58, nz = leg + 2 * cap;
    return {
      ...TE.defaultModel(),
      description: 'Benchmark, Peltier leg: example 1 of M. Jaegle (COMSOL Conference 2008), also the verification model “Thermoelectric Leg” of COMSOL. ' +
        'A p-type Bi2Te3 leg, 1 mm × 1 mm × 5.8 mm, between two copper contacts 0.1 mm thick carries 0.7 A DC from the +Z face to the −Z face. The −Z face is held at 0 °C (273.15 K) and 0 V, all other faces are insulated. ' +
        'Published: 212.26 K at the cold end, 60.9 K below the base, and 49.1 mV. TE_Lab: 212.26 K and 49.09 mV. ' +
        'The geometry is 3D but the fields vary along z only, so the balance of a leg applies: α·Tc·I = I²R/2 + (273.15 K − Tc)/R_th gives 212.26 K too. ' +
        'The copper is that of the library, not that of the paper; it changes the cold end by less than 0.01 K. ' +
        'Try: a heat load of 10 mW, a flux of −10000 W/m² on +Z (the cold end rises to 236.3 K, with 44.3 mV); 0.8 A, the optimum current (211.6 K); 0.85 A (warmer again, because Joule heat wins). ' +
        'Material properties ' + source + '.',
      mode: 'steady', nx: n, ny: n, nz, lx: 1e-3, ly: 1e-3, depth: nz * 1e-4,
      materials,
      materialMap: Array.from({length: nz}, (_, k) => Array(n * n).fill(k < cap || k >= cap + leg ? 0 : 1)).flat(),
      thermal: insulatedFaces({back: heldAt(273.15)}),
      electrical: betweenFaces('current', .7, 'front', 'back')
    };
  };
  // Electrical constriction: two metal blocks joined by a square neck through a wall of air. Cells of 0.1 mm.
  app.constrictionConfig = function constrictionConfig() {
    const nx = 30, n = 20, wall = 2, neck = 4,
      within = (i, cells, width) => Math.abs(i + .5 - cells / 2) < width / 2;
    return {
      ...TE.defaultModel(),
      description: 'Benchmark, electrical constriction (F. Kohlrausch 1900; the theory of electric contacts): 0.1 V DC across two metal blocks (σ = 10⁶ S/m, k = 20 W/(m K)), each 1.4 mm × 2 mm × 2 mm, ' +
        'which touch only through a neck 0.4 mm × 0.4 mm wide and 0.2 mm long in a wall of air. The −X and +X faces are held at 300 K, the other faces are insulated. ' +
        'When both ends have one temperature and no heat leaves elsewhere, the largest temperature rise depends on the voltage alone, not on the shape of the conductor: ΔT = σU²/(8k) = 62.5 K, in the middle of the neck. ' +
        'TE_Lab: 62.47 K; the air conducts a little heat past the neck, which takes 0.03 K. ' +
        'Try: a wider neck of 0.8 mm × 0.8 mm (the current rises from 30 A to 67 A, but ΔT stays 62.49 K); the wall painted with metal (a plain bar: 133 A and 62.50 K); ' +
        'β = 0.01 K⁻¹, for which the rule reads ΔT + β·ΔT²/2 = σU²/(8k) and gives 50 K (computed 49.98 K). The current does depend on the mesh, because its density is singular at the edges of the neck: 28.5 A with cells half as large.',
      mode: 'steady', nx, ny: n, nz: n, lx: nx * 1e-4, ly: n * 1e-4, depth: n * 1e-4,
      materials: [{name: 'Metal (illustrative)', rho: 8000, Cp: 500, k: 20, sigma: 1e6, beta: 0, alpha: 0, alphaSlope: 0, color: '#73d8d0'}, {...COPIES['Air.json']}],
      materialMap: Array.from({length: nx * n * n}, (_, cell) => {
        const i = cell % nx, j = Math.floor(cell / nx) % n, k = Math.floor(cell / (nx * n));
        return within(i, nx, wall) && !(within(j, n, neck) && within(k, n, neck)) ? 1 : 0;
      }),
      thermal: insulatedFaces({left: heldAt(300), right: heldAt(300)}),
      electrical: betweenFaces('voltage', .1, 'left', 'right')
    };
  };
  // Cube with uniform Joule heat and all six faces at one temperature: an exact series.
  app.cubeConfig = function cubeConfig() {
    const n = 20;
    return {
      ...TE.defaultModel(),
      description: 'Benchmark, Joule-heated cube: 10 A DC flows from the −X face to the +X face of a 1 mm cube (σ = 10⁵ S/m, k = 2 W/(m K)) whose six faces are held at 300 K. ' +
        'The Joule heat is uniform, q = J²/σ = 10⁹ W/m³, and leaves in all three directions. The series solution of the heat equation (see H. S. Carslaw and J. C. Jaeger, Conduction of Heat in Solids) gives ' +
        'ΔT = 0.05621·q·a²/k = 28.11 K at the center. TE_Lab: 28.00 K on this mesh of 20 × 20 × 20 cells (0.38 % low). ' +
        'Try: the mesh. 10 cells per side give 27.69 K and 40 give 28.08 K: the error falls four times when the cells are halved, as it must with a second-order scheme, and extrapolation gives 28.11 K. ' +
        'With the −Z and +Z faces insulated the cube becomes a long square bar, 0.07367·q·a²/k = 36.84 K (computed 36.76 K); with −Y and +Y insulated too, a plate, q·a²/(8k) = 62.5 K.',
      mode: 'steady', nx: n, ny: n, nz: n, lx: 1e-3, ly: 1e-3, depth: 1e-3,
      materials: [{name: 'Resistive material', rho: 2000, Cp: 500, k: 2, sigma: 1e5, beta: 0, alpha: 0, alphaSlope: 0, color: '#73d8d0'}],
      materialMap: Array(n ** 3).fill(0),
      thermal: Object.fromEntries(TE.sides.map(side => [side, heldAt(300)])),
      electrical: betweenFaces('current', 10, 'left', 'right')
    };
  };
  // Planar Hall effect: a field in the plane of the bar, at 45° to the current. Only a volume accepts such a field.
  app.planarHallConfig = async function planarHallConfig() {
    const {materials, source} = await app.loadLibraryMaterials(['Ge_n_1e15.json']),
      nx = 40, n = 8, component = .5 * Math.SQRT1_2;
    return {
      ...TE.defaultModel(),
      description: 'Benchmark, planar Hall effect (C. Goldberg and R. E. Davis 1954): 1 mA DC along an 8 mm × 1 mm × 1 mm bar of n-type germanium in a field of 0.5 T that lies in the xy plane, at 45° to the current (Bx = By = 0.354 T, Bz = 0). ' +
        'Magnetoresistance raises the resistivity across the field but not along it, so the electric field turns away from the current, and a voltage appears in the plane of B and I: ' +
        'V(P+) − V(P−) = −ρ·m·Bx·By·I/Lz = −114.8 µV between the −Y and +Y faces, shown as the Hall voltage. TE_Lab: −114.8 µV. ' +
        'The ordinary Hall voltage appears across the thickness: V(+Z) − V(−Z) = R_H·By·I/Ly = −2.207 mV. ' +
        'Try: reverse both components (the planar voltage keeps its sign, the ordinary one changes it); reverse By alone (both change sign); the whole field along x or along y (no planar voltage); probes at the middle of +Z and −Z, to read the ordinary Hall voltage. ' +
        'The model is isotropic; in real germanium the effect depends on the direction of the current in the crystal. Material properties ' + source + '.',
      mode: 'steady', nx, ny: n, nz: n, lx: 8e-3, ly: 1e-3, depth: 1e-3,
      magneticFieldX: component, magneticFieldY: component, magneticField: 0,
      hallProbes: {plus: {x: .5, y: 0, z: .5}, minus: {x: .5, y: 1, z: .5}},
      materials,
      materialMap: Array(nx * n * n).fill(0),
      thermal: insulatedFaces({left: heldAt(300), right: heldAt(300)}),
      electrical: betweenFaces('current', 1e-3, 'left', 'right')
    };
  };
  // RC example: a thermoelectric element whose impedance is a resistor R0 in series with R_TE ∥ C_TE.
  // 1D stack along x (Ny = 1), cross-section 1 mm × 1 mm, cells of 0.05 mm:
  // heat sink at 300 K (source) | Bi2Te3 0.2 mm (R0, R_th) | copper 1 mm (heat capacity) | insulated end (sink).
  app.rcConfig = async function rcConfig() {
    const {materials, source} = await app.loadLibraryMaterials(['Bi2Te3.json', 'Copper.json']),
      layer = 4,
      block = 20,
      nx = layer + block,
      flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
    return {
      ...TE.defaultModel(),
      description: 'RC circuit from thermoelectricity: 0.1 A AC is driven through a 0.2 mm Bi2Te3 layer on a 300 K heat sink and a 1 mm copper block (1 mm × 1 mm cross-section, 1D). ' +
        'Peltier heat αT·I charges the heat capacity of the copper through the thermal resistance of the layer, and the Seebeck voltage α·ΔT reads the temperature back, so the impedance is Z = R0 + R_TE/(1 + iωτ): ' +
        'a resistor R0 = L/(σA) in series with R_TE = α²T·R_th and C_TE = C_th/(α²T), where R_th = L/(kA), C_th is the copper heat capacity (plus one third of the layer’s) and τ = R_th·C_th. ' +
        'Expected: R0 ≈ 1.84 mΩ, R_TE ≈ 1.50 mΩ (R_TE/R0 ≈ ZT of the layer), C_TE ≈ 294 F, corner frequency ≈ 0.36 Hz. After the sweep, the Bode plots show Impedance as Real/Imaginary parts: Re falls from R0 + R_TE to R0 and −Im peaks at R_TE/2 at the corner frequency. ' +
        'Thicker Bi2Te3 raises R0 and R_TE; a longer copper block raises C_TE and lowers the corner frequency; a larger cross-section divides all impedances. See README for the derivation. Material properties ' + source + '.',
      mode: 'periodic',
      nx,
      ny: 1,
      lx: 1.2e-3,
      ly: 1e-3,
      depth: 1e-3,
      frequency: .003,
      samples: 64,
      maxPeriods: 400,
      materials,
      materialMap: Array.from({length: nx}, (_, i) => i < layer ? 0 : 1),
      thermal: {left: {kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}, right: flux(), top: flux(), bottom: flux()},
      electrical: {kind: 'current', value: {bias: 0, amplitude: .1, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]},
      sweep: {enabled: true, min: .003, max: 30, points: 13, spacing: 'log'}
    };
  };
  // Joule heating with contacts: a resistive strip between two copper contact pads held at 300 K, lying
  // on a 300 K substrate through a thermal contact conductance h (bottom side, convection). Side view of
  // a film: x along the strip, y across its thickness t = 0.1 mm, depth = width 1 mm; Ny = 1 (1D fin).
  // h = 0 gives the parabola q·L²/(8k); h > 0 the fin profile θ∞[1 − cosh(x/L_H)/cosh(L/(2L_H))].
  app.jouleContactsConfig = function jouleContactsConfig() {
    const pad = 5, strip = 40, nx = strip + 2 * pad,
      fixed = () => ({kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}),
      base = TE.defaultModel();
    return {
      ...base,
      description: 'Joule heating with contacts: 0.4 A DC through a 2 mm resistive strip (σ = 10⁵ S/m, k = 2 W/(m K)), 0.1 mm thick and 1 mm wide, between two 0.25 mm copper contacts held at 300 K. ' +
        'The strip lies on a 300 K substrate through a thermal contact conductance h = 1000 W/(m² K) (−Y face, convection), so the Joule heat q = J²/σ = 1.6·10⁸ W/m³ leaves both through the contacts and through the substrate. ' +
        'The profile is that of a fin: θ(x) = θ∞[1 − cosh(x/L_H)/cosh(L/(2L_H))], with x from the middle of the strip, the healing length L_H = √(k·t/h) = 0.45 mm and the plateau θ∞ = q·t/h = 16 K. ' +
        'Expected maximum rise 12.6 K (computed 12.6 K on the −Y face, 12.9 K on the +Y face); 44 % of the heat leaves through the contacts, 56 % through the substrate. ' +
        'Try: h = 0 on −Y (no substrate: the parabola q·L²/(8k) = 40 K); a larger h (shorter L_H: a flat plateau at q·t/h, set by the substrate alone); ' +
        'convection on the −X and +X faces (contacts with a finite thermal conductance: the ends rise above 300 K); flux 0 on both ends (thermally floating contacts).',
      mode: 'steady',
      nx,
      ny: 1,
      lx: nx * 5e-5,
      ly: 1e-4,
      depth: 1e-3,
      materials: [{name: 'Resistive strip', rho: 2000, Cp: 500, k: 2, sigma: 1e5, beta: 0, alpha: 0, alphaSlope: 0, color: '#73d8d0'}, {...base.materials[0]}],
      materialMap: Array.from({length: nx}, (_, i) => i < pad || i >= nx - pad ? 1 : 0),
      thermal: {left: fixed(), right: fixed(), top: {kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0},
        bottom: {kind: 'convection', value: {bias: 300, amplitude: 0, phase: 0}, h: 1000}},
      electrical: {kind: 'current', value: {bias: .4, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]},
      sweep: {enabled: false}
    };
  };
  // Hall measurement on p-type Ge (the settings of a saved project): 1 mA DC between narrow contacts at
  // the middle of the top and bottom edges of a 4 mm × 10 mm plate, 0.175 mm thick, in Bz = 1 T; Hall
  // probes at mid-height on the side edges, which are held at 300 K (isothermal Hall voltage).
  app.hallPGeConfig = function hallPGeConfig() {
    const fixed = () => ({kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0}),
      flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
    return {
      ...TE.defaultModel(),
      description: 'Hall measurement on p-type germanium (Ge-p, reference: 8.4·10¹⁷ cm⁻³ acceptors, R_H = +7.43·10⁻⁶ m³/C). ' +
        '1 mA DC enters through a 0.4 mm contact at the middle of the +Y face and leaves through one at the middle of the −Y face of a 4 mm × 10 mm plate, 0.175 mm thick, in Bz = 1 T (along +Z). ' +
        'The Hall probes sit at mid-length on the side faces, P+ on +X and P− on −X. Holes drifting along −y are pushed toward the −X face, so V_H = V(P+) − V(P−) = −R_H·I·B/t = −42.5 µV for a long bar; ' +
        'the narrow contacts barely short the Hall field at mid-length, and the computed V_H is −42.2 µV. The −X and +X faces are held at 300 K, so no Ettingshausen temperature difference reaches the probes (isothermal Hall voltage). ' +
        'Try: reverse the field or the current (V_H changes sign); widen the contacts to the full face (they short the Hall field: −41.1 µV); move a probe off mid-length (a misalignment offset appears; isolate the Hall signal with [V(+B) − V(−B)]/2); ' +
        'an AC drive for a lock-in measurement. The notes in lib/Ge_p_reference.json say where the material values come from.',
      mode: 'steady',
      nx: 20,
      ny: 50,
      lx: .004,
      ly: .01,
      depth: .000175,
      magneticField: 1,
      hallProbes: {plus: {x: 1, y: .5}, minus: {x: 0, y: .5}},
      materials: [{...COPIES['Ge_p_reference.json']}],
      materialMap: Array(20 * 50).fill(0),
      thermal: {left: fixed(), right: fixed(), bottom: flux(), top: flux()},
      electrical: {kind: 'current', value: {bias: .001, amplitude: 0, phase: 0}, sourceSide: 'top', sourceRange: [.45, .55], sinkSide: 'bottom', sinkRange: [.45, .55]},
      sweep: {enabled: false}
    };
  };
  // A square van der Pauw geometry places all four terminals on the perimeter.
  app.filmConfig = async function filmConfig() {
    const {materials, source} = await app.loadLibraryMaterials(['Ge_p_reference.json']),
      fixed = () => ({kind: 'temperature', value: {bias: 300, amplitude: 0, phase: 0}, h: 0});
    return {
      ...TE.defaultModel(),
      description: 'Four-point resistivity of a Ge thin film: a homogeneous 4 mm square, 1 µm thick. Material properties ' + source + '. ' +
        'A 10 µA DC current enters at the corner x = y = 0 and leaves at the other end of the −Y face through contacts each 1/38 of the side length. ' +
        'Ideal voltage probes P+ and P− sample the two ends of the +Y face without drawing current. Bz = 0; the four lateral faces are held at 300 K to minimize thermal offsets. ' +
        'This is a square van der Pauw measurement with perimeter contacts. In Results, read ΔV = V(P+) − V(P−) and R₄ = ΔV/I. ' +
        'For this symmetric square with small corner contacts, sheet resistance R□ ≈ (π/ln 2)|R₄| = 4.5324|R₄|, and resistivity ρ ≈ R□ × depth. ' +
        'The library conductivity predicts ρ ≈ 1.199 × 10⁻⁴ Ω m, R□ ≈ 119.9 Ω/sq, R₄ ≈ 26.45 Ω and ΔV ≈ 264.5 µV. ' +
        'Finite contact size and mesh resolution introduce a small error. These formulas assume a homogeneous square and these corner positions; moving probes or changing the shape requires the corresponding geometry correction. ' +
        'Try the potential map and current arrows, reverse the current, or vary thickness (ΔV scales inversely with thickness).',
      mode: 'steady', nx: 38, ny: 38, lx: .004, ly: .004, depth: 1e-6, magneticField: 0,
      materials, materialMap: Array(38 * 38).fill(0),
      hallProbes: {plus: {x: 0, y: 1}, minus: {x: 1, y: 1}},
      thermal: {left: fixed(), right: fixed(), bottom: fixed(), top: fixed()},
      electrical: {kind: 'current', value: {bias: 1e-5, amplitude: 0, phase: 0}, sourceSide: 'bottom', sinkSide: 'bottom', sourceRange: [0, 1 / 38], sinkRange: [37 / 38, 1]},
      sweep: {enabled: false}
    };
  };
  // The Example selector names the loaded example until the model changes; then it shows Custom
  // (a status-only entry). Choosing any example, including the same one, loads it again.
  app.showPreset = value => {
    app.presetShown = value;
    app.$('preset').value = value;
  };
  app.loadPreset = async () => {
    if (app.exporting) { app.$('preset').value = app.presetShown; return; }
    if (app.busy || app.worker || app.importingProject) return;
    // An edited model ("Custom") is not replaced without asking: with the list closed, each arrow key
    // press selects the next example, which would otherwise discard the edits at once.
    if (app.presetShown === 'custom' && typeof globalThis.confirm === 'function' &&
        !globalThis.confirm('Load this example? It replaces the current model, including your edits.')) {
      app.$('preset').value = app.presetShown;
      return;
    }
    const token = ++app.presetToken,
      p = app.$('preset').value,
      presetLabel = app.$('preset').selectedOptions?.[0]?.textContent ?? p,
      applyPresetBode = name => {
        // The current of the pad and of the Peltier leg runs across the thickness: show the sections along it.
        for (const id of ['geometryPlane', 'resultPlane']) app.$(id).value = ['pad', 'peltier-leg'].includes(name) ? 'xz' : 'xy';
        app.centerSection();
        app.drawGeometry();
        app.$('bodeQuantity').value = name === 'rc' ? 'impedance' : 'terminalVoltage';
        app.$('bodeRepresentation').value = name === 'rc' ? 'complex' : 'polar';
      },
      // An example replaces everything: the inputs, and the results and view settings of the model before it.
      open = config => {
        app.config = config;
        app.selected = 0;
        app.checkpoint = null;
        app.clearResults('No results yet: run the example to compute its response.');
        app.resetResultView();
        app.$('elapsed').textContent = '';
        app.fill();
        app.dirty();
        app.showPreset(p);
        // The RC example is about the terminal impedance (Real/Imaginary); other examples reset Bode defaults.
        applyPresetBode(p);
        app.notice(`Example loaded: ${presetLabel}. Run it to compute its response.`);
        app.history?.('Load', 'Example: ' + presetLabel);
      },
      build = {dc: app.jouleContactsConfig, module: app.moduleConfig, rc: app.rcConfig, 'hall-pge': app.hallPGeConfig, film: app.filmConfig, couple: app.coupleConfig, pad: app.padConfig,
        'peltier-leg': app.peltierLegConfig, constriction: app.constrictionConfig, cube: app.cubeConfig, 'planar-hall': app.planarHallConfig}[p];
    if (build) {
      try {
        const config = TE.completeModel(await build());
        // Ignore a slow library load if another preset, a run or an import started meanwhile.
        if (token !== app.presetToken) return;
        if (app.worker || app.importingProject || app.exporting) {
          app.$('preset').value = app.presetShown;
          return;
        }
        TE.assertValidConfig(config);
        open(config);
      } catch (e) {
        if (token !== app.presetToken) return;
        app.$('preset').value = app.presetShown;
        app.notice('Could not load the example: ' + e.message, true);
      }
      return;
    }
    // The other examples start from TE.defaultModel(), the Cu / BiTe / Cu leg of 'layers', and set
    // explicitly everything they change: mode, geometry, materials, thermal sides and drive.
    const c = TE.defaultModel(),
      fixed = T => ({kind: 'temperature', value: {bias: T, amplitude: 0, phase: 0}, h: 0}),
      flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
    if (p !== 'layers') c.description = {
      spreading: 'Current spreading: 0.1 A DC enters through the middle half of the −X face of a 2 mm by 1 mm sample, with copper on the −X side and BiTe on the +X side. ' +
        'The −X face is held at 300 K, the +X face exchanges heat with a 300 K environment by convection, and the −Y and +Y faces are insulated. ' +
        'Expected: 1.11 mV, made of 1.00 mV across the resistance of the BiTe and 0.11 mV of Seebeck voltage, because Peltier heat warms the +X face to 300.53 K and cools the junction to 299.99 K (a 1D balance gives 1.109 mV and the same temperatures). ' +
        'The narrow contact itself adds only I·ln[1/sin(π/4)]/(π·σ·t) = 0.19 µV in the copper, σ and t being its conductivity and thickness (0.11 µV on this coarse mesh, 0.17 µV on 48 × 32 cells): copper hides a constriction that would matter in BiTe. ' +
        'Inspect the potential map and current arrows to see how current spreads from the narrow contact, and the temperature map for Joule and thermoelectric effects.',
      joule: 'Homogeneous Joule heating: a zero-bias sinusoidal current of 1 A peak flows through a 1 mm by 1 mm resistive sample with constant electrical conductivity and zero Seebeck coefficient. ' +
        'The −X and +X faces are held at 300 K and the −Y and +Y faces are insulated. Since heating is proportional to current squared, the temperature has a DC rise and a 2ω response. ' +
        'Expected at the middle, with the mean heat q = J²/(2σ) = 5·10⁶ W/m³: a DC rise of q·L²/(8k) = 0.3125 K and a 2ω amplitude of |q/(i2ωρCp)·[1 − 1/cosh(κL/2)]| = 0.192 K, κ² = i2ωρCp/k, at a phase of −54° (computed 0.3125 K, 0.191 K and −54°). At low frequency the 2ω amplitude would equal the DC rise. ' +
        'Compare the DC and 2ω temperature maps and change the excitation frequency to explore thermal inertia.',
      nonlinear: 'Nonlinear resistance: a zero-bias sinusoidal current of 0.2 A peak flows through a 1 mm by 1 mm resistive sample whose resistivity increases with temperature (β = 0.01 K⁻¹). ' +
        'The −X and +X faces are held at 300 K and the −Y and +Y faces are insulated. Joule heating modulates the resistance at 2ω, mixing with the 1ω current to generate a 3ω terminal voltage, the signal of the 3ω method for wires (L. Lu, W. Yi and D. L. Zhang 2001). ' +
        'Expected: V3ω = I·R·β·θ/2 = 51.6 nV, where θ = 5.16 mK is the 2ω temperature amplitude averaged over the length, next to 2 mV at 1ω (computed 51.0 nV on this mesh, 51.5 nV with 48 elements along x). ' +
        'Inspect the terminal harmonics and vary the current or frequency. This example uses 256 time steps per period to better resolve 3ω.',
      seebeck: 'Open-circuit Seebeck voltage: a homogeneous 1 mm by 1 mm thermoelectric sample has its −X face held at 300 K and its +X face at 350 K, with insulated −Y and +Y faces. ' +
        'No terminal current flows. The Seebeck coefficient is 200 µV/K, giving a source-minus-sink voltage of 10 mV for this 50 K temperature difference with ideal zero-Seebeck leads. ' +
        'Inspect the temperature and potential maps, then reverse the temperature difference to reverse the voltage.'
    }[p];
    if (p === 'spreading') {
      // Copper and BiTe halves on 12 × 8 cells; 0.1 A DC enters through the middle half of the left edge.
      Object.assign(c, {mode: 'steady', nx: 12, ny: 8, lx: .002, ly: .001, materialMap: Array.from({length: 96}, (_, i) => i % 12 < 6 ? 0 : 1)});
      c.thermal = {left: fixed(300), right: {kind: 'convection', value: {bias: 300, amplitude: 0, phase: 0}, h: 10000}, bottom: flux(), top: flux()};
      c.electrical.value = {bias: .1, amplitude: 0, phase: 0};
      c.electrical.sourceRange = [.25, .75];
    }
    if (['joule', 'nonlinear', 'seebeck'].includes(p)) {
      Object.assign(c, {mode: p === 'seebeck' ? 'steady' : 'periodic', nx: 12, ny: 6, lx: .001, ly: .001});
      c.materials = [{
        name: p === 'seebeck' ? 'Thermoelectric material' : 'Resistive material',
        rho: 2000,
        Cp: 500,
        k: 2,
        sigma: 1e5,
        beta: p === 'nonlinear' ? .01 : 0,
        alpha: p === 'seebeck' ? 2e-4 : 0,
        alphaSlope: 0,
        color: '#73d8d0'
      }];
      c.materialMap = Array(c.nx * c.ny).fill(0);
      c.thermal = {left: fixed(300), right: fixed(p === 'seebeck' ? 350 : 300), bottom: flux(), top: flux()};
      c.electrical.value = {bias: 0, amplitude: p === 'nonlinear' ? .2 : p === 'seebeck' ? 0 : 1, phase: 0};
      if (p === 'seebeck') c.electrical.kind = 'open_circuit';
    }
    // BDF2 shifts harmonic n by about (2πn/N)²/3: 0.7 % at 3ω with 128 steps, 0.2 % with 256.
    if (p === 'nonlinear') c.samples = 256;
    if (p === 'hall') {
      Object.assign(c, {
        description: 'Hall bar: 1 mA DC along an 8 mm × 1 mm bar of n-type semiconductor, 0.5 mm thick (depth), in Bz = 1 T (along +Z). ' +
          'Electrons (R_H = −6.24·10⁻⁴ m³/C, n = 10²² m⁻³, mobility 0.1 m²/Vs) are pushed toward the −Y face, so the Hall voltage between the probes at mid-length is ' +
          'V_H = V(P+) − V(P−) = R_H·I·B/t = −1.248 mV. Try: reverse the field or the current (V_H changes sign); shorten the bar (the current contacts short the Hall voltage); ' +
          'move a probe off-centre (a misalignment offset appears; isolate the Hall signal with [V(+B) − V(−B)]/2); raise B (V_H stays linear while the two-terminal resistance rises: geometric magnetoresistance); ' +
          'add a Nernst coefficient with a temperature difference between the ends (Nernst voltage). Material values are illustrative.',
        mode: 'steady', nx: 64, ny: 8, lx: .008, ly: .001, depth: .0005, magneticField: 1,
        hallProbes: {plus: {x: .5, y: 0}, minus: {x: .5, y: 1}}
      });
      c.materials = [{name: 'n-type semiconductor (illustrative)', rho: 2330, Cp: 700, k: 150, sigma: 160, beta: 0, alpha: 0, alphaSlope: 0, hall: -6.24e-4, nernst: 0, righiLeduc: 0, magnetoresistance: 0, color: '#73d8d0'}];
      c.materialMap = Array(64 * 8).fill(0);
      c.thermal = {left: fixed(300), right: fixed(300), top: flux(), bottom: flux()};
      c.electrical = {kind: 'current', value: {bias: 1e-3, amplitude: 0, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]};
    }
    // Completed and checked like the library-based examples above before it replaces the model.
    Object.assign(c, TE.completeModel(c));
    try {
      TE.assertValidConfig(c);
    } catch (e) {
      app.$('preset').value = app.presetShown;
      app.notice('Could not load the example: ' + e.message, true);
      return;
    }
    open(c);
  };
})(globalThis.TEApp);
