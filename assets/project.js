/* Offline project reader. Only JSON data is read; archived HTML is never executed. */
(function (TE) {
  'use strict';
  const {limits: LIMITS, resolution: RESOLUTION} = TE.defaults, limit = LIMITS.projectArchiveBytes, jsonLimit = LIMITS.projectJsonBytes;
  TE.projectLimits = Object.freeze({archiveBytes: limit, jsonBytes: jsonLimit});
  const text = new TextDecoder('utf-8', {fatal: true}), singleByte = new TextDecoder('windows-1252');
  const crcTable = Uint32Array.from({length: 256}, (_, i) => {
    for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1;
    return i >>> 0;
  });
  const assert = TE.assert;
  // Entry names are UTF-8 when flag bit 11 is set. Without it the ZIP standard means code page 437, which
  // Windows Explorer writes for folder names with accents; many other tools write UTF-8 without the flag.
  // Try UTF-8, then read the bytes one to one: only the ASCII project names are looked up, so any other
  // name just has to decode the same way each time.
  const entryName = (bytes, flags) => {
    try {
      return text.decode(bytes);
    } catch {
      assert(!(flags & 0x800), 'Invalid archive filename: not valid UTF-8.');
      return singleByte.decode(bytes);
    }
  };
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  // Rejects property names that could reach a prototype, at any depth. A walk over the parsed objects,
  // not a JSON.parse reviver: the reviver is called for every number, which made a large results.json
  // five times slower to read. Numbers are skipped here; the stack is explicit, so depth cannot overflow.
  const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
  const checkKeys = root => {
    const stack = [root];
    while (stack.length) {
      const value = stack.pop();
      if (value === null || typeof value !== 'object') continue;
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) if (typeof value[i] === 'object' && value[i] !== null) stack.push(value[i]);
      } else for (const key of Object.keys(value)) {
        assert(!unsafeKeys.has(key), 'Unsafe JSON property.');
        if (typeof value[key] === 'object' && value[key] !== null) stack.push(value[key]);
      }
    }
    return root;
  };
  const same = (a, b) => {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
  };
  TE.sameValue = same;
  // Project file format version written by exports and required on import. A file holds everything that
  // Save project writes: a missing entry is an error, never filled in.
  TE.projectFormat = 'TE_Lab_project';
  TE.projectVersion = 4;
  // Null counts as missing, except where the program writes it: an error that is not known yet, no Bode settings.
  const nullable = ['periodicError', 'temperatureCycleError', 'terminalHarmonicError', 'bodeOptions'];
  const requireKeys = (o, keys, label, path = '') => {
    assert(object(o), `Incomplete ${label}: ${path || 'the object'} is missing.`);
    for (const key of keys) assert(Object.hasOwn(o, key) && (o[key] !== null || nullable.includes(key)), `Incomplete ${label}: ${path ? path + '.' : ''}${key} is missing.`);
  };
  const checkComplete = c => {
    const need = (o, keys, path) => requireKeys(o, keys, 'model', path), signal = ['bias', 'amplitude', 'phase'];
    need(c, ['description', 'mode', 'nx', 'ny', 'nz', 'lx', 'ly', 'depth', 'materials', 'materialMap', 'thermal', 'electrical', 'hallProbes', 'sweep',
      'magneticFieldX', 'magneticFieldY', 'magneticField', 'frequency', 'samples', 'maxPeriods']);
    need(c.thermal, TE.sides, 'thermal');
    for (const side of TE.sides) {
      need(c.thermal[side], ['kind', 'value', 'h'], 'thermal.' + side);
      need(c.thermal[side].value, signal, `thermal.${side}.value`);
    }
    need(c.electrical, ['kind', 'value', 'sourceSide', 'sinkSide', 'sourceRange', 'sinkRange', 'sourceRange2', 'sinkRange2'], 'electrical');
    need(c.electrical.value, signal, 'electrical.value');
    need(c.hallProbes, ['plus', 'minus'], 'hallProbes');
    for (const name of ['plus', 'minus']) need(c.hallProbes[name], ['x', 'y', 'z'], 'hallProbes.' + name);
    need(c.sweep, c.sweep?.enabled ? ['enabled', 'min', 'max', 'points', 'spacing'] : ['enabled'], 'sweep');
    assert(Array.isArray(c.materials), 'Incomplete model: materials is not a list.');
    c.materials.forEach((m, i) => need(m, ['name', 'rho', 'Cp', 'k', 'sigma', 'beta', 'alpha', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance', 'color'], `materials[${i}]`));
  };
  TE.checkEditorModel = c => {
    assert(object(c) && c.version === TE.modelVersion, `Unsupported model version: expected "version": ${TE.modelVersion}.`);
    checkComplete(c);
    TE.assertValidConfig(c);
    assert(c.frequency > 0, 'The model frequency must be positive, also for DC.');
    assert(c.mode === TE.inferSimulationMode(c), 'Model mode disagrees with its excitation.');
    assert(c.materials.every(m => ['rho', 'Cp', 'k', 'sigma', 'alpha'].every(k => typeof m[k] === 'number')), 'The editor requires scalar material reference values.');
    assert(LIMITS.samplesPerPeriod.options.includes(c.samples), 'Unsupported editor time-step count.');
    assert(c.materials.every(m => typeof m.name === 'string' && m.name.trim().length > 0 && m.name.length <= LIMITS.materialNameLength), `Invalid material name: use 1 to ${LIMITS.materialNameLength} characters.`);
    assert(typeof c.description === 'string' && c.description.length <= LIMITS.descriptionLength, 'Invalid model description.');
    assert(c.materials.every(m => m.color === TE.materialColor(m.color)), 'Material colours must be written #rrggbb, in lower case.');
    if (c.sweep.enabled) TE.validateSweep(c);
    return c;
  };
  TE.checkProjectResult = r => {
    assert(object(r) && object(r.config), 'Missing computed result or saved model.');
    TE.checkEditorModel(r.config);
    const c = r.config, nodes = TE.nodeCount(c), cells = TE.cellCount(c), periodic = c.mode === 'periodic', fields = ['temperature', 'voltage', ...TE.cellFields(c)];
    const need = (keys, path) => requireKeys(path ? r[path] : r, keys, 'result', path);
    need(['method', 'converged', 'convention', 'mesh', ...fields, 'current', 'terminalVoltage', 'faceHeat', 'warnings', 'diagnostics',
      ...(periodic ? ['samples', 'frequency', 'periods', 'periodicError', 'time', 'finalTemperature', 'cycleStartTime', 'harmonics'] : ['electricalPower', 'energyResidual', 'freeResidualWatts'])]);
    need(['nx', 'ny', 'nz', 'lx', 'ly', 'depth', 'x', 'y', 'z', 'materialMap'], 'mesh');
    need(TE.sides, 'faceHeat');
    need(['heatResidualNormalized', 'heatResidualWatts', ...(periodic ? ['temperatureCycleError', 'terminalHarmonicError', 'cycleEnergyResidualWatts', 'cycleMeanPowerWatts', 'harmonicVoltageAtol', 'harmonicCurrentAtol', 'harmonicRtol', 'cycleExtrapolations'] : ['iterations', 'updateKelvin'])], 'diagnostics');
    if (periodic) need([...fields, 'current', 'terminalVoltage'], 'harmonics');
    assert(typeof r.method === 'string' && (periodic ? r.method.startsWith(TE.periodicMethod + ' / ') : r.method === 'steady'), 'Result method does not match its model.');
    assert(typeof r.converged === 'boolean', 'Invalid convergence flag.');
    const finite = (v, label) => assert(typeof v === 'number' && Number.isFinite(v), 'Invalid ' + label + '.');
    const vector = (v, length, label) => {
      assert(Array.isArray(v) && v.length === length, 'Incorrect dimensions for ' + label + '.');
      v.forEach(x => finite(x, label));
    };
    for (const key of ['nx', 'ny', 'nz', 'lx', 'ly', 'depth']) assert(r.mesh[key] === c[key], 'Result mesh disagrees with model.');
    vector(r.mesh.x, nodes, 'mesh x'); vector(r.mesh.y, nodes, 'mesh y'); vector(r.mesh.z, nodes, 'mesh z');
    assert(same(r.mesh.materialMap, c.materialMap), 'Result materials disagree with model.');
    for (let i = 0; i < nodes; i++) {
      const p = TE.nodePoint(c, i);
      assert(Math.abs(r.mesh.x[i] - p.x) <= c.lx * RESOLUTION.importedCoordinate && Math.abs(r.mesh.y[i] - p.y) <= c.ly * RESOLUTION.importedCoordinate &&
        Math.abs(r.mesh.z[i] - p.z) <= c.depth * RESOLUTION.importedCoordinate, 'Incorrect mesh coordinates.');
    }
    const widths = Object.fromEntries(fields.map(key => [key, TE.isNodal(key) ? nodes : cells]));
    assert(TE.isVolume(c) || r.Jz === undefined && r.qz === undefined, 'A planar result has no z components.');
    if (periodic) {
      assert(r.samples === c.samples && r.frequency === c.frequency, 'Result sampling disagrees with model.');
      assert(Number.isInteger(r.periods) && r.periods >= 1 && r.periods <= c.maxPeriods, 'Invalid completed-cycle count.');
      assert(r.periodicError === null || Number.isFinite(r.periodicError) && r.periodicError >= 0, 'Invalid periodic error.');
      assert(!r.converged || r.periodicError !== null && r.periodicError <= 1, 'Converged result has an invalid cycle error.');
      vector(r.time, r.samples, 'time');
      r.time.forEach((t, i) => assert(Math.abs(t - i / (r.samples * r.frequency)) <= RESOLUTION.importedTime / r.frequency, 'Invalid time sampling.'));
      vector(r.finalTemperature, nodes, 'final temperature');
      r.finalTemperature.forEach(v => TE.checkRange(v, 'temperature'));
      finite(r.cycleStartTime, 'cycle start time'); assert(r.cycleStartTime >= 0, 'Invalid cycle start time.');
      for (const [key, width] of Object.entries(widths)) {
        assert(Array.isArray(r[key]) && r[key].length === r.samples, 'Incorrect sample count for ' + key + '.');
        r[key].forEach(row => vector(row, width, key));
      }
      vector(r.current, r.samples, 'current'); vector(r.terminalVoltage, r.samples, 'terminal voltage');
      const complex = z => { assert(object(z), 'Invalid complex value.'); finite(z.re, 'real component'); finite(z.im, 'imaginary component'); };
      for (const [key, width] of Object.entries({...widths, current: 0, terminalVoltage: 0})) {
        const hs = r.harmonics[key];
        assert(Array.isArray(hs) && hs.length === 4, 'Expected DC through 3ω for ' + key + '.');
        hs.forEach(row => {
          if (width) { assert(Array.isArray(row) && row.length === width, 'Incorrect harmonic dimensions.'); row.forEach(complex); }
          else complex(row);
        });
      }
      assert(Object.keys(r.harmonics).every(k => Object.hasOwn({...widths, current: 0, terminalVoltage: 0}, k)), 'Unknown harmonic field.');
    } else {
      for (const [key, width] of Object.entries(widths)) vector(r[key], width, key);
      finite(r.current, 'current'); finite(r.terminalVoltage, 'terminal voltage');
      finite(r.energyResidual, 'energy residual'); finite(r.electricalPower, 'electrical power'); finite(r.freeResidualWatts, 'heat residual');
    }
    for (const side of TE.sides) finite(r.faceHeat[side], 'heat through the faces');
    assert(Array.isArray(r.warnings) && r.warnings.every(w => object(w) && [w.path, w.message].every(v => typeof v === 'string' && v && v.length <= LIMITS.descriptionLength)), 'Invalid warnings.');
    for (const key of ['heatResidualNormalized', 'heatResidualWatts']) { finite(r.diagnostics[key], key); assert(r.diagnostics[key] >= 0, 'Negative residual.'); }
    if (periodic) {
      for (const key of ['temperatureCycleError', 'terminalHarmonicError']) assert(r.diagnostics[key] === null || Number.isFinite(r.diagnostics[key]) && r.diagnostics[key] >= 0, 'Invalid cycle diagnostic.');
      for (const key of ['cycleEnergyResidualWatts', 'cycleMeanPowerWatts', 'harmonicVoltageAtol', 'harmonicCurrentAtol', 'harmonicRtol', 'cycleExtrapolations']) finite(r.diagnostics[key], key);
    } else for (const key of ['iterations', 'updateKelvin']) finite(r.diagnostics[key], key);
    TE.checkResult(r);
    return r;
  };
  TE.readProjectZip = async blob => {
    assert(blob && blob.size >= 22 && blob.size <= limit, `Project ZIP must be between 22 bytes and ${TE.sizeText(limit)}.`);
    const tail = new Uint8Array(await blob.slice(Math.max(0, blob.size - 65557)).arrayBuffer());
    const tv = new DataView(tail.buffer);
    let end = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50 && i + 22 + tv.getUint16(i + 20, true) === tail.length) {end = i; break;}
    assert(end >= 0, 'ZIP end directory is missing or truncated.');
    const count = tv.getUint16(end + 10, true), size = tv.getUint32(end + 12, true), offset = tv.getUint32(end + 16, true);
    assert(tv.getUint16(end + 4, true) === 0 && tv.getUint16(end + 6, true) === 0 && tv.getUint16(end + 8, true) === count, 'Multi-disk ZIP is unsupported.');
    assert(count > 0 && count < 65535 && size <= LIMITS.projectDirectoryBytes && offset + size === blob.size - tail.length + end, 'Invalid or unsupported ZIP directory.');
    const directory = new Uint8Array(await blob.slice(offset, offset + size).arrayBuffer()), dv = new DataView(directory.buffer);
    const entries = new Map(); let p = 0;
    for (let i = 0; i < count; i++) {
      assert(p + 46 <= size && dv.getUint32(p, true) === 0x02014b50, 'Invalid ZIP entry.');
      const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true),
        compressed = dv.getUint32(p + 20, true), length = dv.getUint32(p + 24, true),
        nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
      assert(p + 46 + nl + xl + cl <= size && dv.getUint16(p + 34, true) === 0, 'Invalid ZIP entry dimensions.');
      const name = entryName(directory.subarray(p + 46, p + 46 + nl), flags);
      assert(name && !name.startsWith('/') && !/[\\:\x00-\x1f]/.test(name) && !name.split('/').some(s => s === '..' || s === '.'), 'Unsafe archive filename.');
      assert(!entries.has(name), 'Duplicate archive filename: ' + name);
      assert(!(flags & 1) && [0, 8].includes(method) && length !== 0xffffffff && local + 30 <= offset && compressed <= offset - local - 30, 'Encrypted, ZIP64 or unsupported archive entry.');
      entries.set(name, {name, flags, method, crc, compressed, length, local});
      p += 46 + nl + xl + cl;
    }
    assert(p === size, 'ZIP directory size mismatch.');
    // A project unzipped and zipped again as a folder has every entry under one top-level folder (plus
    // macOS __MACOSX/ metadata). Read it as if it were at the root.
    let folder = '';
    if (!entries.has('project.json')) {
      const tops = new Set([...entries.keys()].filter(n => !n.startsWith('__MACOSX/')).map(n => n.includes('/') ? n.slice(0, n.indexOf('/') + 1) : n));
      const [top] = tops;
      if (tops.size === 1 && top.endsWith('/') && entries.has(top + 'project.json')) folder = top;
    }
    const has = name => entries.has(folder + name);
    let jsonBytes = 0;
    const read = async name => {
      const e = entries.get(folder + name); assert(e, 'Missing archive data: ' + name);
      jsonBytes += e.length;
      assert(e.length > 0 && jsonBytes <= jsonLimit, `Project JSON exceeds the ${TE.sizeText(jsonLimit)} import limit.`);
      const header = new Uint8Array(await blob.slice(e.local, e.local + 30).arrayBuffer()), h = new DataView(header.buffer);
      assert(h.getUint32(0, true) === 0x04034b50 && h.getUint16(6, true) === e.flags && h.getUint16(8, true) === e.method, 'ZIP local header mismatch.');
      const nl = h.getUint16(26, true), xl = h.getUint16(28, true), start = e.local + 30 + nl + xl;
      assert(start + e.compressed <= offset, 'ZIP data extends beyond the archive body.');
      assert(entryName(new Uint8Array(await blob.slice(e.local + 30, e.local + 30 + nl).arrayBuffer()), e.flags) === e.name, 'ZIP filename mismatch.');
      if (!(e.flags & 8)) assert(h.getUint32(14, true) === e.crc && h.getUint32(18, true) === e.compressed && h.getUint32(22, true) === e.length, 'ZIP local size or checksum mismatch.');
      let payload = blob.slice(start, start + e.compressed), bytes;
      if (e.method === 0) { assert(e.length === e.compressed, 'Stored ZIP size mismatch.'); bytes = new Uint8Array(await payload.arrayBuffer()); }
      else {
        assert(typeof DecompressionStream === 'function', 'This browser cannot read compressed ZIPs. Update the browser, or open the project in a current Chrome, Edge, Firefox or Safari.');
        let stream;
        try { stream = payload.stream().pipeThrough(new DecompressionStream('deflate-raw')); }
        catch { throw new Error('This browser cannot read compressed ZIPs. Update the browser, or open the project in a current Chrome, Edge, Firefox or Safari.'); }
        const reader = stream.getReader(), chunks = []; let total = 0;
        try { while (true) { const {done, value} = await reader.read(); if (done) break; total += value.length; assert(total <= e.length, 'Decompressed ZIP data exceeds its declared size.'); chunks.push(value); } }
        // A damaged Deflate stream fails inside the browser with a TypeError: report it as corrupt data.
        catch (error) { await reader.cancel().catch(() => {}); throw error?.name === 'TypeError' ? new Error('Corrupt archive data: ' + name) : error; }
        assert(total === e.length, 'Decompressed ZIP size mismatch.');
        bytes = new Uint8Array(total); let at = 0; for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
      }
      let crc = 0xffffffff; for (let i = 0, n = bytes.length; i < n; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
      assert(((crc ^ 0xffffffff) >>> 0) === e.crc, 'Corrupt archive data: ' + name);
      try {
        return checkKeys(JSON.parse(text.decode(bytes)));
      } catch (error) { throw new Error('Invalid project JSON in ' + name + ': ' + error.message); }
    };
    assert(has('project.json'), 'This ZIP is not a supported project: project.json is missing. Save projects with Save project.');
    const metadata = await read('project.json');
    assert(object(metadata) && metadata.format === TE.projectFormat && metadata.version === TE.projectVersion && ['model', 'single', 'sweep'].includes(metadata.kind), `Unsupported project: only ${TE.projectFormat} files of version ${TE.projectVersion} can be opened.`);
    if (metadata.kind === 'model') {
      // Project without results: the model, materials, boundaries and solver settings, ready to run.
      assert(!has('results.json') && !has('sweep-model.json'), 'Project kind disagrees with archive data.');
      return {config: TE.checkEditorModel(await read('model.json')), result: null, sweep: null, selected: 0, view: null, bodeOptions: null};
    }
    requireKeys(metadata, ['selectedIndex', 'view', 'bodeOptions'], 'project');
    const isSweep = metadata.kind === 'sweep';
    assert(isSweep === has('sweep-model.json'), 'Project kind disagrees with archive data.');
    let result, sweep = null, selected = metadata.selectedIndex;
    assert(Number.isInteger(selected) && selected >= 0 && (isSweep || selected === 0), 'Invalid selected result.');
    if (isSweep) {
      const config = TE.checkEditorModel(await read('sweep-model.json')), status = await read('sweep-status.json');
      requireKeys(status, ['status', 'message', 'requestedFrequencies', 'retainedFrequencies', 'bodeOptions'], 'sweep status');
      TE.validateProjectBode(metadata.bodeOptions);
      assert(same(status.bodeOptions, metadata.bodeOptions), 'The Bode settings of project.json and sweep-status.json differ.');
      assert(config.sweep.enabled, 'Invalid sweep model.');
      // Log-spaced frequencies come from Math.exp/Math.log, whose last bit differs between JavaScript engines.
      // The saved list must match this engine's within rounding; it is then used as saved, because the
      // saved points were computed at exactly those frequencies.
      const expected = TE.validateSweep(config), frequencies = status.requestedFrequencies,
        close = (f, g) => typeof f === 'number' && Number.isFinite(f) && Math.abs(f - g) <= RESOLUTION.importedFrequency * Math.abs(g);
      assert(Array.isArray(frequencies) && frequencies.length === expected.length && frequencies.every((f, i) => close(f, expected[i]) && (!i || f > frequencies[i - 1])) && Array.isArray(status.retainedFrequencies) && status.retainedFrequencies.length > 0 && status.retainedFrequencies.length <= frequencies.length, 'Invalid sweep frequency list.');
      assert(['stopped', 'complete'].includes(status.status), 'Invalid sweep status.');
      assert(typeof status.message === 'string' && status.message.length <= LIMITS.descriptionLength, 'Invalid sweep message.');
      assert(TE.estimateRetainedBytes(config, status.retainedFrequencies.length) <= TE.retainedMemoryLimit, 'Sweep exceeds retained-data memory limit.');
      // The points of a sweep run at the same time: a stopped one can lack any of them.
      const results = [];
      for (let i = 0, at = -1; i < status.retainedFrequencies.length; i++) {
        at = frequencies.indexOf(status.retainedFrequencies[i], at + 1);
        assert(at >= 0, 'Retained sweep frequencies must be points of the requested sweep, in its order.');
        const prefix = 'frequency-' + String(i + 1).padStart(3, '0') + '/';
        const r = TE.checkProjectResult(await read(prefix + 'results.json'));
        assert(r.method !== 'steady' && r.frequency === frequencies[at] && same(r.config, {...config, mode: 'periodic', frequency: frequencies[at], sweep: {...config.sweep, enabled: false}}), 'Sweep point does not match the saved sweep model.');
        results.push(r);
      }
      // A completed sweep may contain points that exhausted their cycle budget (kept as unconverged).
      assert(status.status !== 'complete' || results.length === frequencies.length, 'Incomplete data marked as a completed sweep.');
      assert(Number.isInteger(selected) && selected >= 0 && selected < results.length, 'Invalid selected sweep point.');
      result = results[selected];
      sweep = {config, frequencies, results, status: status.status, message: status.message};
    } else {
      const config = TE.checkEditorModel(await read('model.json'));
      result = TE.checkProjectResult(await read('results.json'));
      assert(same(config, result.config), 'Saved model does not match computed result.');
      assert(metadata.bodeOptions === null, 'A single result has no Bode options.');
    }
    const view = metadata.view;
    TE.validateProjectView(view, result);
    return {config: sweep ? sweep.config : result.config, result, sweep, selected, view, bodeOptions: metadata.bodeOptions};
  };
  TE.validateProjectView = (view, r) => {
    requireKeys(view, ['field', 'harmonic', 'representation', 'arrows', 'profileField', 'terminalTrace', 'timeFraction', 'probe', 'plane', 'section'], 'saved view');
    const fields = ['temperature', 'voltage', 'J', ...TE.cellFields(r.config)],
      choices = {field: fields, profileField: fields, plane: Object.keys(TE.sectionPlanes), representation: ['amplitude', 'phase', 'real', 'imaginary'], terminalTrace: ['voltage', 'current']};
    for (const [key, values] of Object.entries(choices)) assert(values.includes(view[key]), 'Invalid saved ' + key + '.');
    assert(Number.isInteger(view.harmonic) && view.harmonic >= 0 && view.harmonic <= 3, 'Invalid saved harmonic.');
    assert(Number.isInteger(view.probe) && view.probe >= 0 && view.probe < r.mesh.x.length, 'Invalid saved probe.');
    assert(Number.isFinite(view.timeFraction) && view.timeFraction >= 0 && view.timeFraction < 1, 'Invalid saved time selection.');
    assert(Number.isInteger(view.section) && view.section >= 0 && view.section < TE.axisCells(r.config, TE.sectionPlanes[view.plane][2]), 'Invalid saved section.');
    assert(typeof view.arrows === 'boolean', 'Invalid saved arrows selection.');
  };
  TE.validateProjectBode = o => {
    requireKeys(o, ['quantity', 'harmonic', 'reference', 'normalization', 'phaseFloor', 'unwrap', 'x', 'y', 'z', 'scale', 'dbReference', 'representation'], 'Bode options');
    const choices = {quantity: ['terminalVoltage', 'current', 'impedance', 'hallVoltage', 'temperature', 'voltage', 'Jx', 'Jy', 'Jz', 'qx', 'qy', 'qz'], reference: ['drive', 'current', 'terminalVoltage', ...TE.sides, 'time'], normalization: ['raw', 'fundamental', 'power'], scale: ['physical', 'db']};
    for (const [key, values] of Object.entries(choices)) assert(values.includes(o[key]), 'Invalid Bode ' + key + '.');
    assert([1, 2, 3].includes(o.harmonic) && typeof o.unwrap === 'boolean', 'Invalid Bode harmonic/phase mode.');
    for (const key of ['x', 'y', 'z']) assert(Number.isFinite(o[key]) && o[key] >= 0 && o[key] <= 1, 'Invalid Bode probe.');
    assert(Number.isFinite(o.phaseFloor) && o.phaseFloor >= 0 && Number.isFinite(o.dbReference) && o.dbReference > 0, 'Invalid Bode threshold/reference.');
    assert(['polar', 'complex'].includes(o.representation), 'Invalid Bode representation.');
    assert(o.quantity !== 'impedance' || o.harmonic === 1, 'Impedance uses the fundamental (1ω).');
    assert(o.quantity === 'impedance' || o.reference !== 'time' || o.normalization === 'raw', 'Time reference has no amplitude for normalization.');
  };
})(globalThis.TE);
