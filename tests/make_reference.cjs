/* Writes tests/te3d_reference.json: results of the parent program TE_3D (planar model) for a set of models.
   The regression suite runs the same models in TE_Lab with one layer (Nz = 1) and compares.
   Run only to renew the reference: node tests/make_reference.cjs <path to a TE_3D checkout> */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const parent = path.resolve(process.argv[2] ?? path.join(__dirname, '..', '..', 'TE_3D'));
const context = vm.createContext({console, structuredClone, document: {getElementById: () => null}});
context.window = context.globalThis = context;
for (const name of ['core.js', 'ui-state.js', 'ui-model.js']) vm.runInContext(fs.readFileSync(path.join(parent, 'assets', name), 'utf8'), context, {filename: name});
const {TE, TEApp: app} = context;
const version = fs.readFileSync(path.join(parent, 'index.html'), 'utf8').match(/TE-3D · v ([\w.]+)/)[1];
const fixed = T => ({kind: 'temperature', value: {bias: T, amplitude: 0, phase: 0}, h: 0}),
  flux = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0}),
  current = (bias, amplitude = 0) => ({kind: 'current', value: {bias, amplitude, phase: 0}, sourceSide: 'left', sinkSide: 'right', sourceRange: [0, 1], sinkRange: [0, 1]});
const block = extra => ({...TE.default2D(), nx: 12, ny: 6, lx: .001, ly: .001, materialMap: Array(72).fill(0),
  materials: [{name: 'Block', rho: 2000, Cp: 500, k: 2, sigma: 1e5, beta: 0, alpha: 0, alphaSlope: 0, color: '#73d8d0'}],
  thermal: {left: fixed(300), right: fixed(300), bottom: flux(), top: flux()}, ...extra});
const magnetic = {name: 'Magnetic', rho: 2000, Cp: 500, k: 2, sigma: 1e5, beta: .002, alpha: 2e-4, alphaSlope: 2e-7, hall: 5e-6, nernst: 5e-5, righiLeduc: .02, magnetoresistance: .05, color: '#73d8d0'};

(async () => {
  const spreading = TE.default2D();
  Object.assign(spreading, {nx: 12, ny: 8, lx: .002, ly: .001, materialMap: Array.from({length: 96}, (_, i) => i % 12 < 6 ? 0 : 1)});
  spreading.thermal = {left: fixed(300), right: {kind: 'convection', value: {bias: 300, amplitude: 0, phase: 0}, h: 10000}, bottom: flux(), top: flux()};
  spreading.electrical = {...current(.1), sourceRange: [.25, .75]};
  const rc = {...await app.rcConfig(), sweep: {enabled: false}, frequency: .3};
  const models = {
    'thermoelectric leg': TE.default2D(),
    'narrow contact': spreading,
    'joule contacts': app.jouleContactsConfig(),
    'thermoelectric module': await app.moduleConfig(),
    'Hall, p-Ge': app.hallPGeConfig(),
    'every magnetic effect': block({materials: [magnetic], magneticField: 1, electrical: current(.05)}),
    'Joule 2 omega': block({mode: 'periodic', samples: 64, electrical: current(0, 1)}),
    'nonlinear resistance, magnetic, AC': block({mode: 'periodic', samples: 64, nx: 6, ny: 3, materialMap: Array(18).fill(0), materials: [magnetic], magneticField: 1, electrical: current(.02, .1)}),
    'RC impedance': rc
  };
  const cases = Object.entries(models).map(([name, model]) => {
    const r = TE.run2D(model), pick = keys => Object.fromEntries(keys.map(k => [k, r[k]])), small = r.mesh.x.length < 200;
    delete model.description;
    const result = r.method === 'steady' ? pick(['terminalVoltage', 'current', 'temperature', 'voltage', ...small ? ['Jx', 'Jy', 'qx', 'qy'] : []])
      : {periods: r.periods, harmonics: Object.fromEntries(['terminalVoltage', 'current', 'temperature', 'voltage', 'Jx', 'qy'].map(k => [k, r.harmonics[k].map(row => Array.isArray(row) ? row.map(z => [z.re, z.im]) : [row.re, row.im])]))};
    return {name, model, result};
  });
  const file = path.join(__dirname, 'te3d_reference.json');
  fs.writeFileSync(file, JSON.stringify({program: 'TE_3D', version, cases}) + '\n');
  console.log(`${cases.length} reference cases from TE_3D v${version}, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
})();
