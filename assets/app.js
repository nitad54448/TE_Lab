(function (app) {
  'use strict';
  app.notice = function notice(text, error = false) {
    app.$('badge').textContent = error ? 'ERROR' : 'READY';
    app.$('badge').className = error ? 'error' : '';
    app.$('status').textContent = text;
  };
  app.dirty = function dirty() {
    if (app.worker) return;
    app.editRevision++;
    app.presetToken++;
    app.showPreset('custom'); // the model no longer matches the loaded example
    // Exports stay disabled until a new result is displayed, including while browsing sweep points.
    app.setExports(false);
    if (app.result) app.inputsChanged = true;
    app.$('badge').textContent = app.result ? 'INPUTS CHANGED' : 'READY';
    app.$('badge').className = '';
    if (app.result) app.$('status').textContent = 'Inputs changed. Run again to update the displayed result.';
  };
  app.tab = function tab(name) {
    if (app.busy || !['geometry', 'boundaries', 'materials', 'solver', 'results'].includes(name)) return;
    document.querySelectorAll('.tabs [role=tab]').forEach(t => {
      const active = t.dataset.tab === name;
      t.setAttribute('aria-selected', active);
      t.tabIndex = active ? 0 : -1;
    });
    document.querySelectorAll('.panel').forEach(p => p.hidden = p.id !== name);
    requestAnimationFrame(() => {
      if (name === 'geometry') app.drawGeometry();
      if (name === 'boundaries') app.drawView3d();
      if (name === 'results') {
        app.drawResults();
        app.drawProfile();
        app.drawBode();
      }
    });
  };
  // Tabs inside a workflow step (Geometry, Boundaries); id: the panel to show. Each step keeps its choice.
  app.subtab = function subtab(id) {
    if (app.busy) return;
    for (const t of app.$('subtab-' + id).closest('[role=tablist]').querySelectorAll('[role=tab]')) {
      const active = t.dataset.subtab === id;
      t.setAttribute('aria-selected', active);
      t.tabIndex = active ? 0 : -1;
      app.$(t.dataset.subtab).hidden = !active;
    }
    // The grid had no size while hidden, and a scrollbar that comes or goes changes the width of the 3D view.
    requestAnimationFrame(() => {
      app.drawGeometry();
      app.drawView3d();
    });
  };
  document.querySelectorAll('[role=tab]').forEach(t => {
    const select = t => t.dataset.subtab ? app.subtab(t.dataset.subtab) : app.tab(t.dataset.tab);
    t.onclick = () => select(t);
    t.onkeydown = e => {
      if (app.busy) return;
      const tabs = [...t.closest('[role=tablist]').querySelectorAll('[role=tab]')],
        i = tabs.indexOf(t),
        rail = !t.dataset.subtab; // the tabs inside a step are horizontal: there Up and Down scroll the page
      let next;
      if (e.key === 'ArrowRight' || (rail && e.key === 'ArrowDown')) next = tabs[(i + 1) % tabs.length];
      if (e.key === 'ArrowLeft' || (rail && e.key === 'ArrowUp')) next = tabs[(i + tabs.length - 1) % tabs.length];
      if (e.key === 'Home') next = tabs[0];
      if (e.key === 'End') next = tabs.at(-1);
      if (next) {
        e.preventDefault?.();
        select(next);
        next.focus();
      }
    };
  });
  app.$('geometryCanvas').onpointerdown = e => {
    app.paint = true;
    app.$('geometryCanvas').setPointerCapture(e.pointerId);
    app.paintAt(e);
  };
  app.$('geometryCanvas').onpointermove = e => {
    if (app.paint) app.paintAt(e);
  };
  // The electrode checks depend on the painted materials: validate once per stroke.
  const endPaint = () => {
    app.paint = false;
    if (!app.paintChanged) return;
    app.paintChanged = false;
    app.validateUI();
    app.history?.('Edit', `Painted cells with ${app.config.materials[app.selected]?.name || 'selected material'}`);
  };
  app.$('geometryCanvas').onpointerup = endPaint;
  app.$('geometryCanvas').onpointercancel = endPaint;
  // Page Up and Page Down on a focused grid or map step through the sections of a volume.
  app.pageSection = function pageSection(name, e, view) {
    const step = {PageUp: 1, PageDown: -1}[e.key];
    if (!step || view.layers < 2) return false;
    e.preventDefault?.();
    app.$(name + 'Layer').value = String(Math.min(view.layers, Math.max(1, view.index + 1 + step)));
    return true;
  };
  for (const id of ['geometryPlane', 'geometryLayer']) app.$(id).addEventListener('input', app.drawGeometry);
  // Keyboard painting: a cell cursor moved with the arrow keys; Space or Enter paints the cell, Shift
  // paints while moving. The first key only shows the cursor (top-left cell), it does not move it.
  const geometryCanvas = app.$('geometryCanvas');
  geometryCanvas.addEventListener('keydown', e => {
    if (app.busy || app.worker || app.importingProject || e.ctrlKey || e.altKey || e.metaKey) return;
    const c = app.config,
      view = app.sectionView('geometry', c),
      paintKey = e.key === ' ' || e.key === 'Enter',
      move = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[e.key];
    if (app.pageSection('geometry', e, view)) { app.drawGeometry(); return; }
    if (!paintKey && !move && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault?.();
    const fresh = !app.geomCursor;
    let {i, j} = app.geomCursor ?? {i: 0, j: view.ny - 1};
    if (!fresh && move) { i += move[0]; j += move[1]; }
    if (!fresh && e.key === 'Home') i = 0;
    if (!fresh && e.key === 'End') i = view.nx - 1;
    i = Math.min(view.nx - 1, Math.max(0, i));
    j = Math.min(view.ny - 1, Math.max(0, j));
    app.geomCursor = {i, j};
    if (paintKey || (e.shiftKey && !fresh)) app.paintCell(view.cell(i, j));
    app.drawGeometry();
    const note = app.$('geometryCell');
    note.hidden = false;
    note.textContent = `Cell ${i + 1}, ${j + 1} of ${view.nx} × ${view.ny} (counted along +${view.u} and +${view.v})${TE.isVolume(c) ? ` · section ${view.w}, layer ${view.index + 1} of ${view.layers}` : ''} · ${c.materials[c.materialMap[view.cell(i, j)]]?.name ?? ''}`;
  });
  geometryCanvas.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter' || e.key === 'Shift' || e.key.startsWith('Arrow')) endPaint(); });
  geometryCanvas.addEventListener('focus', () => app.drawGeometry());
  geometryCanvas.addEventListener('blur', () => { endPaint(); app.drawGeometry(); });
  app.$('paintMaterial').onchange = () => app.pickPaint(app.$('paintMaterial').value);
  // A line of the validation summary leads to its field, on whichever tab it is.
  app.$('validationSummary').addEventListener('click', e => {
    const link = e.target.closest?.('[data-issue]');
    if (!link) return;
    e.preventDefault?.();
    const target = app.validationIssueTargets?.[Number(link.dataset.issue)];
    if (!target?.isConnected) return;
    const panel = target.closest('.panel'), subpanel = target.closest('.subpanel');
    if (panel?.hidden) app.tab(panel.id);
    if (subpanel?.hidden) app.subtab(subpanel.id);
    target.focus();
  });
  app.$('applyGrid').onclick = app.applyMesh;
  app.$('fill').onclick = app.fillMaterial;
  app.$('addMaterial').onclick = app.addMaterial;
  app.$('materialFilesButton').onclick = () => app.$('materialFiles').click();
  app.$('materialFiles').onchange = app.importMaterialJson;
  app.$('presetMaterial').onchange = async () => {
    const select = app.$('presetMaterial');
    const file = select.value;
    if (!file) return;
    try {
      TE.assert(!app.worker && !app.importingProject, 'Wait until the current operation finishes.');
      const {materials: most} = TE.defaults.limits, room = c => TE.assert(c.materials.length < most, `Maximum ${most} materials.`);
      room(app.read());
      const {material} = await app.libraryRecord(file);
      // A run/import may have started while the file was loading; leave its locked UI alone.
      if (app.busy || app.worker || app.importingProject) return;
      const config = app.read();
      room(config);
      config.materials.push(material);
      app.config = config;
      app.materialsForm();
      app.drawGeometry();
      app.dirty();
      app.validateUI();
      app.history?.('Edit', `Added library material ${material.name}`);
    } catch (e) {
      if (!app.busy) app.notice(e.message, true);
    } finally {
      select.value = '';
    }
  };
  app.$('materials').addEventListener('click', e => {
    const btn = e.target.closest('.remove-material');
    if (btn) app.removeMaterial(Number(btn.dataset.remove));
  });
  app.$('resultCanvas').onclick = e => {
    if (app.busy || !app.result || !app.resultFrame) return;
    const r = app.$('resultCanvas').getBoundingClientRect(),
      f = app.resultFrame,
      view = app.sectionView('result', app.result.config),
      x = (e.clientX - r.left - f.left) / f.w,
      y = 1 - (e.clientY - r.top - f.top) / f.h;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    app.moveProbe(Math.round(x * view.nx), Math.round(y * view.ny));
    app.drawResults();
  };
  // Keyboard probe: the arrow keys move it node by node (Shift: several nodes), Home and End along the row.
  app.$('resultCanvas').addEventListener('keydown', e => {
    if (app.busy || !app.result || e.ctrlKey || e.altKey || e.metaKey) return;
    const view = app.sectionView('result', app.result.config),
      step = e.shiftKey ? TE.defaults.interface.probeFastStep : 1,
      move = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step], Home: [-view.nx, 0], End: [view.nx, 0]}[e.key];
    if (app.pageSection('result', e, view)) { app.showSection(); return; }
    if (!move) return;
    e.preventDefault?.();
    const at = view.locate(app.probe);
    app.moveProbe(at.i + move[0], at.j + move[1]);
    app.drawResults();
  });
  // A moved section carries the probe with it; a new plane passes through the probe.
  app.showSection = function showSection() {
    if (app.busy || !app.result) return;
    const view = app.sectionView('result', app.result.config), at = view.locate(app.probe);
    app.moveProbe(at.i, at.j, view.nodeLayer);
    app.drawResults();
    app.drawProfile();
  };
  app.$('resultLayer').addEventListener('input', app.showSection);
  app.$('resultPlane').addEventListener('input', () => {
    if (app.busy || !app.result) return;
    app.sectionThroughProbe();
    app.drawResults();
    app.drawProfile();
  });
  for (const id of ['field', 'harmonic', 'representation', 'arrows', 'terminalTrace']) app.$(id).onchange = app.drawResults;
  for (const id of ['profileField', 'profileTime']) app.$(id).addEventListener('input', app.drawProfile);
  app.$('excitationMode').addEventListener('change', app.modes);
  app.$('run').onclick = app.startSimulation;
  app.$('cancel').onclick = app.cancelSimulation;
  // Sweep selections always refer to the saved computed model.

  app.$('sweepPoint').onchange = () => app.selectSweepPoint(Number(app.$('sweepPoint').value));
  for (const id of ['bodeQuantity', 'bodeHarmonic', 'bodeRepresentation', 'bodeReference', 'bodeNormalization', 'bodeScale', 'bodeDb', 'bodeX', 'bodeY', 'bodeZ', 'bodeFloor', 'bodeUnwrap']) app.$(id).addEventListener('input', e => {
    if (e?.target?.dataset) for (const k of ['rawNumber', 'displayNumber', 'siNumber', 'siDisplay']) delete e.target.dataset[k];
    app.drawBode();
  });
  for (const id of ['bodeMagnitude', 'bodePhase']) app.$(id).onclick = e => {
    const node = e.target.closest('[data-bode-point]');
    if (node) app.selectSweepPoint(Number(node.dataset.bodePoint));
  };
  app.$('bodeCsv').onclick = () => {
    try {
      app.download('TE_Lab_bode.csv', TE.bodeCsv(TE.bodeRows(app.sweepResult.results, app.bodeOptions())), 'text/csv');
    } catch (e) {
      app.$('bodeNote').textContent = e.message;
    }
  };
  app.$('save').onclick = app.saveProject;
  app.$('exportMenuButton').onclick = () => {
    const open = app.$('exportMenu').hidden;
    app.$('exportMenu').hidden = !open;
    app.$('exportMenuButton').setAttribute('aria-expanded', String(open));
  };
  // Choosing an export, or pressing Escape, closes the menu; focus returns to its button when it was inside.
  // A click anywhere else closes it too and leaves focus where the user clicked.
  const closeExportMenu = ({restoreFocus = true} = {}) => {
    const menu = app.$('exportMenu');
    if (menu.hidden) return false;
    const refocus = restoreFocus && menu.contains(document.activeElement);
    menu.hidden = true;
    app.$('exportMenuButton').setAttribute('aria-expanded', 'false');
    if (refocus) app.$('exportMenuButton').focus();
    return true;
  };
  app.$('exportMenu').addEventListener('click', e => {
    if (e.target.closest('button')) closeExportMenu();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && closeExportMenu()) e.preventDefault?.();
  });
  document.addEventListener('pointerdown', e => {
    if (!e.target?.closest?.('#exportMenu, #exportMenuButton')) closeExportMenu({restoreFocus: false});
  });
  app.$('exportPdf').onclick = app.exportPdf;
  app.$('exportZip').onclick = app.exportZip;
  app.$('exportResults').onclick = app.exportResults;
  app.$('exportCsv').onclick = app.exportSpectrum;
  app.$('importProject').onclick = () => app.$('projectFile').click();
  app.$('projectFile').onchange = app.importProject;
  app.$('preset').onchange = app.loadPreset;
  document.querySelectorAll('.settings').forEach(e => {
    e.addEventListener('input', event => {
      if (app.busy) return;
      // The colour bar of a material card follows its colour picker at once.
      if (event.target.type === 'color') event.target.closest('.material-card')?.style.setProperty('--material-color', TE.materialColor(event.target.value));
      if (event.target.type === 'number') {
        for (const key of ['rawNumber', 'displayNumber', 'siNumber', 'siDisplay']) delete event.target.dataset[key];
      }
      app.modes();
      app.dirty();
      app.meshPreview();
      app.validateUI();
    });
    e.addEventListener('change', () => {
      if (app.busy) return;
      app.modes();
      try {
        app.config = app.read();
        app.palette();
        app.drawGeometry();
      } catch {}
      app.dirty();
      app.meshPreview();
      app.validateUI();
    });
  });
  // Normalize completed numeric edits, retaining the full raw number behind the display.
  document.addEventListener('focusout', e => {
    if (e.target.matches('input[type=number]') && e.target.value.trim() !== '') {
      try {
        TE.setNumberInput(e.target, TE.readNumberInput(e.target));
        if (e.target.closest?.('#bodeCard')) app.drawBode();
        else {
          app.meshPreview();
          app.validateUI();
        }
      } catch {}
    }
  });
  window.addEventListener('resize', () => {
    clearTimeout(app.timer);
    app.timer = setTimeout(() => {
      app.drawGeometry();
      app.drawResults();
      app.drawProfile();
      app.drawBode();
    }, TE.defaults.interface.resizeDelayMs);
  });

  // Used only when neither lib/catalog.js nor lib/index.json can be read; must equal lib/index.json.
  app.libraryFallback = ["Air.json", "Alumel.json", "Alumina.json", "Aluminum.json", "Aluminum_nitride.json", "Bi2Te3.json", "Bi2Te3_n_type.json", "Bismuth.json", "Borosilicate_glass.json", "Brass_70_30.json", "Chromel.json", "Constantan.json", "Copper.json", "FR4.json", "Fused_silica.json", "Ge_n_1e15.json", "Ge_n_1e19.json", "Ge_p_1e15.json", "Ge_p_1e19.json", "Ge_p_reference.json", "Gold.json", "Iron.json", "Lead.json", "Manganin.json", "Molybdenum.json", "Nichrome_80_20.json", "Nickel.json", "Palladium.json", "PbTe.json", "Platinum.json", "Polyimide.json", "PTFE.json", "Si_n_1e15.json", "Si_n_1e19.json", "Si_p_1e15.json", "Si_p_1e19.json", "Silver.json", "Solder_Sn63Pb37.json", "Stainless_304.json", "Tin.json", "Tungsten.json", "Zinc.json"];
  const initPresets = async () => {
    const catalog = globalThis.TE_MATERIAL_CATALOG ?? null;
    let files = catalog ? Object.keys(catalog) : app.libraryFallback;
    // Opened from disk, browsers block reading lib/: the list then comes from lib/catalog.js.
    if (globalThis.location?.protocol !== 'file:') try {
      const res = await fetch('lib/index.json', {cache: 'no-cache'});
      if (res.ok) {
        const listed = (await res.json()).files;
        if (Array.isArray(listed)) files = listed;
      }
    } catch {}
    const select = app.$('presetMaterial');
    app.library = files.map(file => {
      const record = catalog && Object.hasOwn(catalog, file) ? catalog[file] : null;
      return {
        file,
        name: typeof record?.material?.name === 'string' ? record.material.name : file.replace('.json', '').replace(/_/g, ' '),
        category: typeof record?.category === 'string' && record.category ? record.category : 'Other',
        color: TE.materialColor(record?.material?.color)
      };
    });
    if (select) select.innerHTML += app.libraryOptions();
    app.palette(); // the paint selector offers the same list
  };
  initPresets();

  // Name the example that is actually loaded: browsers (Firefox) may restore an earlier selection on reload.
  app.showPreset(app.defaultPreset);
  // Likewise for Current arrows: no result yet, so no current to draw, whatever state was restored.
  app.$('arrows').disabled = true;
  app.fill();
  globalThis.TE_APP_READY = true;

  // Deep link parameters (?tab=geometry&run=1): run after remaining shell/log scripts finish loading.
  const applyUrlParams = () => {
    const search = globalThis.location?.search;
    if (!globalThis.TE_APP_READY || !search || typeof URLSearchParams !== 'function') return;
    const params = new URLSearchParams(search),
      targetTab = params.get('tab');
    if (['geometry', 'boundaries', 'materials', 'solver', 'results'].includes(targetTab)) app.tab(targetTab);
    if (params.get('run') === '1') app.startSimulation();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyUrlParams, {once: true});
  else applyUrlParams();
})(globalThis.TEApp);
