// Linear solvers of TE_Lab, compiled to WebAssembly: conjugate gradients with the Jacobi and the multigrid
// preconditioner (TE.graphSolve and TE.multigrid in assets/core.js) and the banded LU (factorizeBand). The methods, the
// order of the operations and the acceptance tests are those of the JavaScript, which remains the reference and the
// fallback. Build with python kernel/build.py.
//
// SIMD works on two doubles at a time. Relaxed operations are not used: results do not depend on the processor.
// Vectors live on the box grid of the nodes with one layer of unused nodes on every side. A fixed node has a zero in
// place of the inverse diagonal, and its search direction stays 0, so that no loop needs a list of nodes.
#![no_std]
#![allow(static_mut_refs, non_upper_case_globals)]
use core::arch::wasm32::*;
use core::ptr::{copy_nonoverlapping, null_mut, write_bytes};
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}
type P = *mut f64;
extern "C" {
    static __heap_base: u8;
}
// Memory is handed out in sequence and released all at once, when another mesh takes over (reset). Running out of it is a trap:
// JavaScript then continues without the kernel.
static mut TOP: usize = 0;
#[no_mangle]
pub unsafe extern "C" fn reset() {
    TOP = 0;
}
#[no_mangle]
pub unsafe extern "C" fn alloc(bytes: usize) -> *mut u8 {
    if TOP == 0 {
        TOP = (&__heap_base as *const u8 as usize + 63) & !63;
    }
    let p = TOP;
    let Some(end) = p.checked_add(bytes).and_then(|v| v.checked_add(63)) else { unreachable() };
    TOP = end & !63;
    let (need, have) = ((TOP >> 16) + 1, memory_size(0)); // pages of 64 KiB
    if need > have && memory_grow(0, need - have) == usize::MAX {
        unreachable();
    }
    write_bytes(p as *mut u8, 0, bytes);
    p as *mut u8
}
unsafe fn vec(n: usize) -> P {
    match n.checked_mul(8) {
        Some(bytes) => alloc(bytes) as P,
        None => unreachable(),
    }
}
#[inline(always)]
unsafe fn ld(p: P) -> v128 {
    v128_load(p as *const v128)
}
#[inline(always)]
unsafe fn st(p: P, v: v128) {
    v128_store(p as *mut v128, v)
}
#[inline(always)]
fn mul(a: v128, b: v128) -> v128 {
    f64x2_mul(a, b)
}
#[inline(always)]
fn add(a: v128, b: v128) -> v128 {
    f64x2_add(a, b)
}
#[inline(always)]
fn sub(a: v128, b: v128) -> v128 {
    f64x2_sub(a, b)
}
#[inline(always)]
fn hsum(a: v128) -> f64 {
    f64x2_extract_lane::<0>(a) + f64x2_extract_lane::<1>(a)
}
#[inline(always)]
fn sqrt(v: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(v)))
}

// Most grids of a hierarchy. Each one has about half the nodes of the last, or fewer: no mesh within the node limits comes near.
const LEVELS: usize = 24;
#[derive(Clone, Copy)]
struct Level {
    count: [usize; 3], // nodes per direction, without the outer layer
    h: [f64; 3],       // spacings
    sy: usize,         // strides along y and z
    sz: usize,
    len: usize,   // of a vector
    nodes: usize, // free ones
    // Stencil: entry s couples a node to the one at distance off[s] (step[s] in nodes per direction). slot: entry of a step.
    width: usize,
    middle: usize,
    off: [isize; 27],
    step: [[i8; 3]; 27],
    slot: [i8; 27],
    free: *mut u8,
    x: P,
    b: P,
    r: P,
    // Towards the coarser level: directions coarsened, coarse number of each node per direction, nodes removed there.
    along: [bool; 3],
    map: [*mut i32; 3],
    rem: [*mut u8; 3],
}
// Matrices of a hierarchy, and the conductances it was built for.
#[derive(Clone, Copy)]
struct Values {
    a: [P; LEVELS],   // matrix, one vector per stencil entry
    inv: [P; LEVELS], // inverse diagonal
    w: [P; LEVELS],   // interpolation weights, one vector per corner of the coarse cell
    rounding: [P; LEVELS], // of the entries of each row
    direct: P,        // dense LU factors of the coarsest matrix
    gx: P,
    gy: P,
    gz: P,
    anchor: P,
    used: bool,
}
// A mesh with one set of fixed nodes: work vectors of the conjugate gradients, and two hierarchies.
pub struct Grid {
    hard: bool, // the last solve needed multigrid: start with it
    nlevels: usize,
    n: usize,
    compact: P, // exchange with JavaScript: one value per node, without the outer layer
    cond: P,    // the same for the conductances of the links
    gx: P,      // conductance of the edge from each node along x, y and z
    gy: P,
    gz: P,
    diag: P,
    d: P,
    dinv: P,
    anchor: P,
    x: P,
    rhs: P,
    b: P,
    r: P,
    z: P,
    p: P,
    ap: P,
    first: usize,
    last: usize,
    volume: bool,
    levels: [Level; LEVELS],
    values: [Values; 2],
    oldest: usize,
}

impl Level {
    #[inline(always)]
    fn at(&self, i: usize, j: usize, k: usize) -> usize {
        (i + 1) + (j + 1) * self.sy + (k + 1) * self.sz
    }
}
unsafe fn make_level(count: [usize; 3], h: [f64; 3], star: bool) -> Level {
    let (sy, sz) = (count[0] + 2, (count[0] + 2) * (count[1] + 2));
    let len = sz * (count[2] + 2);
    let mut l = Level {
        count,
        h,
        sy,
        sz,
        len,
        nodes: 0,
        width: 0,
        middle: 0,
        off: [0; 27],
        step: [[0; 3]; 27],
        slot: [-1; 27],
        free: alloc(len),
        x: vec(len),
        b: null_mut(),
        r: vec(len),
        along: [false; 3],
        map: [null_mut(); 3],
        rem: [null_mut(); 3],
    };
    for c in -1i8..=1 {
        for b in -1i8..=1 {
            for a in -1i8..=1 {
                let reach = a.abs() + b.abs() + c.abs();
                let ok = if star {
                    reach <= 1
                } else {
                    (a == 0 || count[0] > 1) && (b == 0 || count[1] > 1) && (c == 0 || count[2] > 1)
                };
                if ok {
                    l.slot[((a + 1) + 3 * (b + 1) + 9 * (c + 1)) as usize] = l.width as i8;
                    l.step[l.width] = [a, b, c];
                    l.off[l.width] = a as isize + b as isize * sy as isize + c as isize * sz as isize;
                    l.width += 1;
                }
            }
        }
    }
    l.middle = (l.width - 1) / 2;
    l
}
// mask: 1 at a free node, 0 at a fixed one. strong: a direction is coarsened when its coupling exceeds this fraction of the strongest.
#[no_mangle]
pub unsafe extern "C" fn create(
    nx: usize,
    ny: usize,
    nz: usize,
    hx: f64,
    hy: f64,
    hz: f64,
    mask: *const u8,
    volume: u32,
    strong: f64,
    direct_unknowns: usize,
    hard: u32,
) -> *mut Grid {
    let g = alloc(core::mem::size_of::<Grid>()) as *mut Grid;
    let gr = &mut *g;
    gr.volume = volume != 0;
    gr.hard = hard != 0;
    gr.n = nx * ny * nz;
    let mut l = make_level([nx, ny, nz], [hx, hy, hz], true);
    for k in 0..nz {
        for j in 0..ny {
            for i in 0..nx {
                let f = *mask.add(i + nx * (j + ny * k));
                *l.free.add(l.at(i, j, k)) = f;
                l.nodes += f as usize;
            }
        }
    }
    let len = l.len;
    gr.compact = vec(gr.n);
    let cells = (nx - 1) * (ny - 1) * if gr.volume { nz - 1 } else { 1 };
    gr.cond = vec(cells * if gr.volume { 12 } else { 4 });
    gr.gx = vec(len);
    gr.gy = vec(len);
    gr.gz = vec(len);
    gr.diag = vec(len);
    gr.d = vec(len);
    gr.dinv = vec(len);
    gr.anchor = vec(len);
    gr.x = vec(len);
    gr.rhs = vec(len);
    gr.b = vec(len);
    gr.r = vec(len);
    gr.p = vec(len);
    gr.ap = vec(len);
    l.b = gr.r;
    gr.z = l.x;
    gr.first = l.at(0, 0, 0);
    gr.last = l.at(nx - 1, ny - 1, nz - 1) + 1;
    gr.levels[0] = l;
    gr.nlevels = 1;
    loop {
        let q = gr.nlevels - 1;
        let f = &mut gr.levels[q];
        if f.nodes <= direct_unknowns || f.count.iter().all(|&n| n <= 1) || q + 1 == LEVELS {
            break;
        }
        let mut strength = [0f64; 3];
        let mut strongest = 0f64;
        for d in 0..3 {
            if f.count[d] > 1 {
                strength[d] = 1.0 / (f.h[d] * f.h[d]);
            }
            if strength[d] > strongest {
                strongest = strength[d];
            }
        }
        let mut count = [0usize; 3];
        let mut h = f.h;
        for d in 0..3 {
            let n = f.count[d];
            let along = strength[d] > 0.0 && strength[d] >= strong * strongest;
            f.along[d] = along;
            if along {
                h[d] *= 2.0;
            }
            f.map[d] = alloc(4 * (n + 2)) as *mut i32;
            f.rem[d] = alloc(n + 2);
            for i in 0..n {
                *f.map[d].add(i) = if along { i >> 1 } else { i } as i32;
                *f.rem[d].add(i) = (along && i & 1 == 1) as u8;
            }
            if *f.rem[d].add(n - 1) == 1 && n > 2 {
                *f.rem[d].add(n - 1) = 0;
                *f.map[d].add(n - 1) = (n >> 1) as i32;
            }
            count[d] = *f.map[d].add(n - 1) as usize + 1;
        }
        let f = *f;
        let mut c = make_level(count, h, false);
        c.b = vec(c.len);
        for k in 0..f.count[2] {
            for j in 0..f.count[1] {
                for i in 0..f.count[0] {
                    if *f.rem[0].add(i) | *f.rem[1].add(j) | *f.rem[2].add(k) == 0 && *f.free.add(f.at(i, j, k)) == 1 {
                        *c.free.add(c.at(
                            *f.map[0].add(i) as usize,
                            *f.map[1].add(j) as usize,
                            *f.map[2].add(k) as usize,
                        )) = 1;
                        c.nodes += 1;
                    }
                }
            }
        }
        gr.levels[q + 1] = c;
        gr.nlevels += 1;
    }
    g
}
#[no_mangle]
pub unsafe extern "C" fn compact_values(g: *mut Grid) -> P {
    (*g).compact
}
#[no_mangle]
pub unsafe extern "C" fn conductances(g: *mut Grid) -> P {
    (*g).cond
}
unsafe fn expand(g: &Grid, to: P) {
    let l = &g.levels[0];
    let mut s = 0;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let o = l.at(0, j, k);
            for i in 0..l.count[0] {
                *to.add(o + i) = *g.compact.add(s);
                s += 1;
            }
        }
    }
}
#[no_mangle]
pub unsafe extern "C" fn load_diag(g: *mut Grid) {
    expand(&*g, (*g).diag)
}
#[no_mangle]
pub unsafe extern "C" fn load_rhs(g: *mut Grid) {
    expand(&*g, (*g).rhs)
}
// Free nodes: starting value; fixed nodes: their value.
#[no_mangle]
pub unsafe extern "C" fn load_x(g: *mut Grid) {
    expand(&*g, (*g).x)
}
#[no_mangle]
pub unsafe extern "C" fn read_x(g: *mut Grid) {
    let g = &*g;
    let l = &g.levels[0];
    let mut s = 0;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            copy_nonoverlapping(g.x.add(l.at(0, j, k)), g.compact.add(s), l.count[0]);
            s += l.count[0];
        }
    }
}
// Merge the parallel links of the cells into one conductance per grid edge. Order of the links in a cell, as in TE.VolumeMesh:
// from[i] is a corner (bits x, y, z), axis[i] the direction.
#[no_mangle]
pub unsafe extern "C" fn load_cond(g: *mut Grid, links: usize, from: *const u8, axis: *const u8) {
    let g = &mut *g;
    let l = &g.levels[0];
    let ga = [g.gx, g.gy, g.gz];
    for a in ga {
        write_bytes(a, 0, l.len);
    }
    let mut base = [null_mut::<f64>(); 12];
    for i in 0..links {
        let f = *from.add(i) as usize;
        base[i] = ga[*axis.add(i) as usize].add((f & 1) + (f >> 1 & 1) * l.sy + (f >> 2) * l.sz);
    }
    let mut c = g.cond as *const f64;
    for k in 0..if g.volume { l.count[2] - 1 } else { 1 } {
        for j in 0..l.count[1] - 1 {
            let o = l.at(0, j, k);
            for i in 0..l.count[0] - 1 {
                for q in 0..links {
                    *base[q].add(o + i) += *c.add(q);
                }
                c = c.add(links);
            }
        }
    }
}
// D, D⁻¹, the anchor of each row and the right-hand side with the fixed values. Returns 0 if a free node has no positive finite D.
#[no_mangle]
pub unsafe extern "C" fn assemble(g: *mut Grid) -> i32 {
    let g = &mut *g;
    let l = &g.levels[0];
    let (sy, sz) = (l.sy, l.sz);
    let (gx, gy, gz, f) = (g.gx, g.gy, g.gz, l.free);
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let o = l.at(0, j, k);
            for n in o..o + l.count[0] {
                if *f.add(n) == 0 {
                    *g.dinv.add(n) = 0.0;
                    *g.d.add(n) = 0.0;
                    *g.b.add(n) = 0.0;
                    *g.anchor.add(n) = 0.0;
                    continue;
                }
                let e = [
                    (*gx.add(n), n + 1),
                    (*gx.add(n - 1), n - 1),
                    (*gy.add(n), n + sy),
                    (*gy.add(n - sy), n - sy),
                    (*gz.add(n), n + sz),
                    (*gz.add(n - sz), n - sz),
                ];
                let mut d = *g.diag.add(n);
                let mut anchor = d;
                let mut b = *g.rhs.add(n);
                for (v, m) in e {
                    d += v;
                    if v != 0.0 && *f.add(m) == 0 {
                        anchor += v;
                        b += v * *g.x.add(m);
                    }
                }
                if !(d > 0.0 && d < f64::INFINITY) {
                    return 0;
                }
                *g.d.add(n) = d;
                *g.dinv.add(n) = 1.0 / d;
                *g.b.add(n) = b;
                *g.anchor.add(n) = anchor;
            }
        }
    }
    1
}
// r = rhs − diag·x − Σ g·(x − x'), from differences; returns Σ r²/D.
unsafe fn true_residual(g: &Grid) -> f64 {
    let l = &g.levels[0];
    let (sy, sz) = (l.sy, l.sz);
    let (gx, gy, gz, x) = (g.gx, g.gy, g.gz, g.x);
    let mut s = 0.0;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let o = l.at(0, j, k);
            for n in o..o + l.count[0] {
                if *l.free.add(n) == 0 {
                    *g.r.add(n) = 0.0;
                    continue;
                }
                let v = *x.add(n);
                let r = *g.rhs.add(n)
                    - *g.diag.add(n) * v
                    - *gx.add(n) * (v - *x.add(n + 1))
                    - *gx.add(n - 1) * (v - *x.add(n - 1))
                    - *gy.add(n) * (v - *x.add(n + sy))
                    - *gy.add(n - sy) * (v - *x.add(n - sy))
                    - *gz.add(n) * (v - *x.add(n + sz))
                    - *gz.add(n - sz) * (v - *x.add(n - sz));
                *g.r.add(n) = r;
                s += r * r * *g.dinv.add(n);
            }
        }
    }
    s
}
// p ← D⁻¹r + β·p, then Ap and p·Ap in the same pass: p is updated one plane (one row in a planar model) ahead of the product.
unsafe fn direction_product(g: &Grid, beta: f64) -> f64 {
    let l = &g.levels[0];
    let flat = l.count[2] == 1;
    let (sy, sz) = (l.sy, l.sz);
    let ahead = if flat { sy } else { sz };
    let (gx, gy, gz, p, r, di, d, ap) = (g.gx, g.gy, g.gz, g.p, g.r, g.dinv, g.d, g.ap);
    let vb = f64x2_splat(beta);
    let up = |a: usize, b: usize| {
        let mut n = a;
        while n + 2 <= b {
            st(p.add(n), add(mul(ld(di.add(n)), ld(r.add(n))), mul(vb, ld(p.add(n)))));
            n += 2;
        }
        if n < b {
            *p.add(n) = *di.add(n) * *r.add(n) + beta * *p.add(n);
        }
    };
    let end = g.last;
    let (lo, hi) = (g.first, g.last);
    up(lo, (lo + ahead).min(hi));
    let mut s = f64x2_splat(0.0);
    let mut n = lo;
    let zero = f64x2_splat(0.0);
    while n + 2 <= hi {
        let m = n + ahead;
        if m + 2 <= end {
            st(p.add(m), add(mul(ld(di.add(m)), ld(r.add(m))), mul(vb, ld(p.add(m)))));
        } else if m < end {
            *p.add(m) = *di.add(m) * *r.add(m) + beta * *p.add(m);
        }
        let v = ld(p.add(n));
        let mut t = mul(ld(d.add(n)), v);
        t = sub(t, add(mul(ld(gx.add(n)), ld(p.add(n + 1))), mul(ld(gx.add(n - 1)), ld(p.add(n - 1)))));
        t = sub(t, add(mul(ld(gy.add(n)), ld(p.add(n + sy))), mul(ld(gy.add(n - sy)), ld(p.add(n - sy)))));
        if !flat {
            t = sub(t, add(mul(ld(gz.add(n)), ld(p.add(n + sz))), mul(ld(gz.add(n - sz)), ld(p.add(n - sz)))));
        }
        t = v128_andnot(t, f64x2_eq(ld(d.add(n)), zero)); // nothing at the fixed nodes
        st(ap.add(n), t);
        s = add(s, mul(v, t));
        n += 2;
    }
    let mut sum = hsum(s);
    while n < hi {
        let v = *p.add(n);
        let mut t = *d.add(n) * v
            - *gx.add(n) * *p.add(n + 1)
            - *gx.add(n - 1) * *p.add(n - 1)
            - *gy.add(n) * *p.add(n + sy)
            - *gy.add(n - sy) * *p.add(n - sy)
            - *gz.add(n) * *p.add(n + sz)
            - *gz.add(n - sz) * *p.add(n - sz);
        if *d.add(n) == 0.0 {
            t = 0.0;
        }
        *ap.add(n) = t;
        sum += v * t;
        n += 1;
    }
    sum
}
// Ap from differences; p·Ap.
unsafe fn product_differences(g: &Grid) -> f64 {
    let l = &g.levels[0];
    let flat = l.count[2] == 1;
    let (sy, sz) = (l.sy, l.sz);
    let (gx, gy, gz, p, d, ap, dg) = (g.gx, g.gy, g.gz, g.p, g.d, g.ap, g.diag);
    let mut s = f64x2_splat(0.0);
    let mut sum = 0.0;
    let zero = f64x2_splat(0.0);
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let mut n = l.at(0, j, k);
            let e = n + l.count[0];
            while n + 2 <= e {
                let v = ld(p.add(n));
                let mut t = mul(ld(dg.add(n)), v);
                t = add(
                    t,
                    add(mul(ld(gx.add(n)), sub(v, ld(p.add(n + 1)))), mul(ld(gx.add(n - 1)), sub(v, ld(p.add(n - 1))))),
                );
                t = add(
                    t,
                    add(
                        mul(ld(gy.add(n)), sub(v, ld(p.add(n + sy)))),
                        mul(ld(gy.add(n - sy)), sub(v, ld(p.add(n - sy)))),
                    ),
                );
                if !flat {
                    t = add(
                        t,
                        add(
                            mul(ld(gz.add(n)), sub(v, ld(p.add(n + sz)))),
                            mul(ld(gz.add(n - sz)), sub(v, ld(p.add(n - sz)))),
                        ),
                    );
                }
                t = v128_andnot(t, f64x2_eq(ld(d.add(n)), zero));
                st(ap.add(n), t);
                s = add(s, mul(v, t));
                n += 2;
            }
            while n < e {
                let v = *p.add(n);
                let mut t = *dg.add(n) * v
                    + *gx.add(n) * (v - *p.add(n + 1))
                    + *gx.add(n - 1) * (v - *p.add(n - 1))
                    + *gy.add(n) * (v - *p.add(n + sy))
                    + *gy.add(n - sy) * (v - *p.add(n - sy))
                    + *gz.add(n) * (v - *p.add(n + sz))
                    + *gz.add(n - sz) * (v - *p.add(n - sz));
                if *d.add(n) == 0.0 {
                    t = 0.0;
                }
                *ap.add(n) = t;
                sum += v * t;
                n += 1;
            }
        }
    }
    sum + hsum(s)
}
// x += a·p, r −= a·Ap; returns Σ r²/D.
unsafe fn advance(g: &Grid, a: f64) -> f64 {
    let (x, r, p, ap, di) = (g.x, g.r, g.p, g.ap, g.dinv);
    let va = f64x2_splat(a);
    let mut s = f64x2_splat(0.0);
    let mut n = g.first;
    while n + 2 <= g.last {
        st(x.add(n), add(ld(x.add(n)), mul(va, ld(p.add(n)))));
        let v = sub(ld(r.add(n)), mul(va, ld(ap.add(n))));
        st(r.add(n), v);
        s = add(s, mul(mul(v, v), ld(di.add(n))));
        n += 2;
    }
    let mut sum = hsum(s);
    if n < g.last {
        *x.add(n) += a * *p.add(n);
        let v = *r.add(n) - a * *ap.add(n);
        *r.add(n) = v;
        sum += v * v * *di.add(n);
    }
    sum
}
unsafe fn dot(g: &Grid, a: P, b: P) -> f64 {
    let mut s = f64x2_splat(0.0);
    let mut n = g.first;
    while n + 2 <= g.last {
        s = add(s, mul(ld(a.add(n)), ld(b.add(n))));
        n += 2;
    }
    let mut v = hsum(s);
    if n < g.last {
        v += *a.add(n) * *b.add(n);
    }
    v
}
// The largest of |a|.
unsafe fn largest(g: &Grid, a: P) -> f64 {
    let mut m = f64x2_splat(0.0);
    let mut n = g.first;
    while n + 2 <= g.last {
        m = f64x2_max(m, f64x2_abs(ld(a.add(n))));
        n += 2;
    }
    if n < g.last {
        m = f64x2_max(m, f64x2_splat(f64_abs(*a.add(n))));
    }
    f64x2_extract_lane::<0>(f64x2_max(m, i64x2_shuffle::<1, 0>(m, m)))
}

// ---- multigrid ----
#[inline(always)]
unsafe fn row_sub4(t: P, a: [P; 4], x: [P; 4], m: usize) {
    let mut i = 0;
    while i + 2 <= m {
        let s = add(
            add(mul(ld(a[0].add(i)), ld(x[0].add(i))), mul(ld(a[1].add(i)), ld(x[1].add(i)))),
            add(mul(ld(a[2].add(i)), ld(x[2].add(i))), mul(ld(a[3].add(i)), ld(x[3].add(i)))),
        );
        st(t.add(i), sub(ld(t.add(i)), s));
        i += 2;
    }
    if i < m {
        *t.add(i) -= *a[0].add(i) * *x[0].add(i)
            + *a[1].add(i) * *x[1].add(i)
            + *a[2].add(i) * *x[2].add(i)
            + *a[3].add(i) * *x[3].add(i);
    }
}
#[inline(always)]
unsafe fn row_sub1(t: P, a: P, x: P, m: usize) {
    let mut i = 0;
    while i + 2 <= m {
        st(t.add(i), sub(ld(t.add(i)), mul(ld(a.add(i)), ld(x.add(i)))));
        i += 2;
    }
    if i < m {
        *t.add(i) -= *a.add(i) * *x.add(i);
    }
}
// t −= Σ A_s·x_s over the stencil entries [from, to) except `skip`, for one row starting at node o.
#[inline(always)]
unsafe fn row_terms(l: &Level, a: P, x: P, t: P, o: usize, from: usize, to: usize, skip: usize) {
    let m = l.count[0];
    let mut pa = [null_mut(); 4];
    let mut px = [null_mut(); 4];
    let mut q = 0;
    for s in from..to {
        if s == skip || s == l.middle {
            continue;
        }
        pa[q] = a.add(s * l.len + o);
        px[q] = x.offset(o as isize + l.off[s]);
        q += 1;
        if q == 4 {
            row_sub4(t, pa, px, m);
            q = 0;
        }
    }
    for e in 0..q {
        row_sub1(t, pa[e], px[e], m);
    }
}
unsafe fn smooth_down(l: &Level, a: P, inv: P) {
    let m = l.count[0];
    let chain = if m > 1 { l.middle - 1 } else { usize::MAX };
    let x = l.x;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let o = l.at(0, j, k);
            let t = x.add(o);
            copy_nonoverlapping(l.b.add(o), t, m);
            row_terms(l, a, x, t, o, 0, l.middle, chain);
            if m > 1 {
                let c = a.add(chain * l.len + o);
                let mut last = 0.0;
                for i in 0..m {
                    last = (*t.add(i) - *c.add(i) * last) * *inv.add(o + i);
                    *t.add(i) = last;
                }
            } else {
                *t *= *inv.add(o);
            }
        }
    }
}
unsafe fn smooth_up(l: &Level, a: P, inv: P, tmp: P) {
    let m = l.count[0];
    let chain = if m > 1 { l.middle + 1 } else { usize::MAX };
    let x = l.x;
    for k in (0..l.count[2]).rev() {
        for j in (0..l.count[1]).rev() {
            let o = l.at(0, j, k);
            copy_nonoverlapping(l.b.add(o), tmp, m);
            row_terms(l, a, x, tmp, o, 0, l.width, chain);
            if m > 1 {
                let c = a.add(chain * l.len + o);
                let mut last = 0.0;
                for i in (0..m).rev() {
                    last = (*tmp.add(i) - *c.add(i) * last) * *inv.add(o + i);
                    *x.add(o + i) = last;
                }
            } else {
                *x.add(o) = *tmp * *inv.add(o);
            }
        }
    }
}
// Finest level, symmetric seven-point matrix given by the edge conductances.
unsafe fn star_down(g: &Grid) {
    let l = &g.levels[0];
    let (gx, gy, gz, inv, x, b) = (g.gx, g.gy, g.gz, g.dinv, l.x, l.b);
    let (sy, sz, m) = (l.sy, l.sz, l.count[0]);
    let flat = l.count[2] == 1;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let o = l.at(0, j, k);
            let e = o + m;
            let mut n = o;
            while n + 2 <= e {
                let mut t = add(ld(b.add(n)), mul(ld(gy.add(n - sy)), ld(x.add(n - sy))));
                if !flat {
                    t = add(t, mul(ld(gz.add(n - sz)), ld(x.add(n - sz))));
                }
                st(x.add(n), mul(t, ld(inv.add(n))));
                n += 2;
            }
            if n < e {
                *x.add(n) =
                    (*b.add(n) + *gy.add(n - sy) * *x.add(n - sy) + *gz.add(n - sz) * *x.add(n - sz)) * *inv.add(n);
            }
            let mut last = 0.0;
            for n in o..e {
                last = *x.add(n) + *gx.add(n - 1) * *inv.add(n) * last;
                *x.add(n) = last;
            }
        }
    }
}
unsafe fn star_up(g: &Grid) {
    let l = &g.levels[0];
    let (gx, gy, gz, inv, x, b) = (g.gx, g.gy, g.gz, g.dinv, l.x, l.b);
    let (sy, sz, m) = (l.sy, l.sz, l.count[0]);
    let flat = l.count[2] == 1;
    let t0 = l.r; // r is free here: used as a row buffer
    for k in (0..l.count[2]).rev() {
        for j in (0..l.count[1]).rev() {
            let o = l.at(0, j, k);
            let e = o + m;
            let mut n = o;
            while n + 2 <= e {
                let mut t = add(
                    ld(b.add(n)),
                    add(mul(ld(gy.add(n - sy)), ld(x.add(n - sy))), mul(ld(gy.add(n)), ld(x.add(n + sy)))),
                );
                if !flat {
                    t = add(t, add(mul(ld(gz.add(n - sz)), ld(x.add(n - sz))), mul(ld(gz.add(n)), ld(x.add(n + sz)))));
                }
                t = add(t, mul(ld(gx.add(n - 1)), ld(x.add(n - 1))));
                st(t0.add(n - o), mul(t, ld(inv.add(n))));
                n += 2;
            }
            if n < e {
                *t0.add(n - o) = (*b.add(n)
                    + *gy.add(n - sy) * *x.add(n - sy)
                    + *gy.add(n) * *x.add(n + sy)
                    + *gz.add(n - sz) * *x.add(n - sz)
                    + *gz.add(n) * *x.add(n + sz)
                    + *gx.add(n - 1) * *x.add(n - 1))
                    * *inv.add(n);
            }
            let mut last = 0.0;
            let mut n = e;
            while n > o {
                n -= 1;
                last = *t0.add(n - o) + *gx.add(n) * *inv.add(n) * last;
                *x.add(n) = last;
            }
        }
    }
}
// Residual after the sweep down (only the couplings to later nodes remain), restricted row by row to the coarse right-hand side.
unsafe fn restrict(g: &Grid, l: &Level, c: &Level, a: P, w: P, star: bool) {
    write_bytes(c.b, 0, c.len);
    let m = l.count[0];
    let r = l.r;
    let x = l.x;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let o = l.at(0, j, k);
            if star {
                let (gx, gy, gz) = (g.gx, g.gy, g.gz);
                let mut i = 0;
                while i < m {
                    let n = o + i;
                    if i + 2 <= m {
                        st(
                            r.add(i),
                            add(
                                mul(ld(gx.add(n)), ld(x.add(n + 1))),
                                add(mul(ld(gy.add(n)), ld(x.add(n + l.sy))), mul(ld(gz.add(n)), ld(x.add(n + l.sz)))),
                            ),
                        );
                        i += 2;
                    } else {
                        *r.add(i) =
                            *gx.add(n) * *x.add(n + 1) + *gy.add(n) * *x.add(n + l.sy) + *gz.add(n) * *x.add(n + l.sz);
                        i += 1;
                    }
                }
            } else {
                write_bytes(r, 0, m);
                row_terms(l, a, x, r, o, l.middle + 1, l.width, usize::MAX);
            }
            let (cj, ck) = (*l.map[1].add(j) as usize, *l.map[2].add(k) as usize);
            for bk in 0..=*l.rem[2].add(k) as usize {
                for bj in 0..=*l.rem[1].add(j) as usize {
                    let bits = bj << 1 | bk << 2;
                    let cb = c.b.add(c.at(0, cj + bj, ck + bk));
                    let w0 = w.add(bits * l.len + o);
                    if l.along[0] {
                        let w1 = w.add((bits | 1) * l.len + o);
                        let mut i = 0;
                        let mut q = 0;
                        while i + 2 <= m && *l.map[0].add(i + 1) as usize == q {
                            let v = ld(r.add(i));
                            *cb.add(q) += hsum(mul(ld(w0.add(i)), v));
                            *cb.add(q + 1) += hsum(mul(ld(w1.add(i)), v));
                            i += 2;
                            q += 1;
                        }
                        while i < m {
                            let q = *l.map[0].add(i) as usize;
                            let v = *r.add(i);
                            *cb.add(q) += *w0.add(i) * v;
                            *cb.add(q + 1) += *w1.add(i) * v;
                            i += 1;
                        }
                    } else {
                        let mut i = 0;
                        while i + 2 <= m {
                            st(cb.add(i), add(ld(cb.add(i)), mul(ld(w0.add(i)), ld(r.add(i)))));
                            i += 2;
                        }
                        if i < m {
                            *cb.add(i) += *w0.add(i) * *r.add(i);
                        }
                    }
                }
            }
        }
    }
}
unsafe fn prolong(l: &Level, c: &Level, w: P) {
    let m = l.count[0];
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            let o = l.at(0, j, k);
            let x = l.x.add(o);
            let (cj, ck) = (*l.map[1].add(j) as usize, *l.map[2].add(k) as usize);
            for bk in 0..=*l.rem[2].add(k) as usize {
                for bj in 0..=*l.rem[1].add(j) as usize {
                    let bits = bj << 1 | bk << 2;
                    let cx = c.x.add(c.at(0, cj + bj, ck + bk));
                    let w0 = w.add(bits * l.len + o);
                    if l.along[0] {
                        let w1 = w.add((bits | 1) * l.len + o);
                        let mut i = 0;
                        let mut q = 0;
                        while i + 2 <= m && *l.map[0].add(i + 1) as usize == q {
                            let (u, v) = (
                                v128_load64_splat(cx.add(q) as *const u64),
                                v128_load64_splat(cx.add(q + 1) as *const u64),
                            );
                            st(x.add(i), add(ld(x.add(i)), add(mul(ld(w0.add(i)), u), mul(ld(w1.add(i)), v))));
                            i += 2;
                            q += 1;
                        }
                        while i < m {
                            let q = *l.map[0].add(i) as usize;
                            *x.add(i) += *w0.add(i) * *cx.add(q) + *w1.add(i) * *cx.add(q + 1);
                            i += 1;
                        }
                    } else {
                        let mut i = 0;
                        while i + 2 <= m {
                            st(x.add(i), add(ld(x.add(i)), mul(ld(w0.add(i)), ld(cx.add(i)))));
                            i += 2;
                        }
                        if i < m {
                            *x.add(i) += *w0.add(i) * *cx.add(i);
                        }
                    }
                }
            }
        }
    }
}
unsafe fn solve_direct(l: &Level, m: P) {
    let n = l.nodes;
    let mut q = 0;
    let y = l.r;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            for i in 0..l.count[0] {
                let o = l.at(i, j, k);
                if *l.free.add(o) == 1 {
                    *y.add(q) = *l.b.add(o);
                    q += 1;
                }
            }
        }
    }
    for i in 0..n {
        let row = m.add(i * n);
        let mut s = *y.add(i);
        for j in 0..i {
            s -= *row.add(j) * *y.add(j);
        }
        *y.add(i) = s;
    }
    for i in (0..n).rev() {
        let row = m.add(i * n);
        let mut s = *y.add(i);
        for j in i + 1..n {
            s -= *row.add(j) * *y.add(j);
        }
        *y.add(i) = s / *row.add(i);
    }
    q = 0;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            for i in 0..l.count[0] {
                let o = l.at(i, j, k);
                if *l.free.add(o) == 1 {
                    *l.x.add(o) = *y.add(q);
                    q += 1;
                }
            }
        }
    }
}
unsafe fn cycle(g: &Grid, v: &Values) {
    let top = g.nlevels - 1;
    if top == 0 {
        return solve_direct(&g.levels[0], v.direct);
    }
    for q in 0..top {
        let l = &g.levels[q];
        if q == 0 {
            star_down(g);
        } else {
            smooth_down(l, v.a[q], v.inv[q]);
        }
        restrict(g, l, &g.levels[q + 1], v.a[q], v.w[q], q == 0);
    }
    solve_direct(&g.levels[top], v.direct);
    for q in (0..top).rev() {
        let l = &g.levels[q];
        prolong(l, &g.levels[q + 1], v.w[q]);
        if q == 0 {
            star_up(g);
        } else {
            smooth_up(l, v.a[q], v.inv[q], l.r);
        }
    }
}
unsafe fn build(g: &mut Grid, v: usize) {
    let top = g.nlevels - 1;
    if !g.values[v].used {
        for q in 0..=top {
            let l = g.levels[q];
            g.values[v].a[q] = vec(l.width * l.len);
            g.values[v].inv[q] = vec(l.len);
            g.values[v].rounding[q] = vec(l.len);
            if q < top {
                g.values[v].w[q] = vec(8 * l.len);
            }
        }
        let n = g.levels[top].nodes;
        g.values[v].direct = vec(n * n);
        let len = g.levels[0].len;
        g.values[v].gx = vec(len);
        g.values[v].gy = vec(len);
        g.values[v].gz = vec(len);
        g.values[v].anchor = vec(len);
        g.values[v].used = true;
    }
    let g = &*g;
    let v = &g.values[v];
    let l = &g.levels[0];
    let len = l.len;
    for (to, from) in [(v.gx, g.gx), (v.gy, g.gy), (v.gz, g.gz), (v.anchor, g.anchor)] {
        copy_nonoverlapping(from, to, len);
    }
    // Rows of the finest level, without the couplings to fixed nodes.
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            for i in 0..l.count[0] {
                let n = l.at(i, j, k);
                if *l.free.add(n) == 0 {
                    continue;
                }
                for s in 0..l.width {
                    let o = l.off[s];
                    let val = if s == l.middle {
                        *g.d.add(n)
                    } else {
                        let m = (n as isize + o) as usize;
                        if *l.free.add(m) == 0 {
                            0.0
                        } else {
                            let low = n.min(m);
                            -*(if l.step[s][0] != 0 {
                                g.gx
                            } else if l.step[s][1] != 0 {
                                g.gy
                            } else {
                                g.gz
                            })
                            .add(low)
                        }
                    };
                    *v.a[0].add(s * len + n) = val;
                }
            }
        }
    }
    for n in 0..len {
        *v.rounding[0].add(n) = f64::EPSILON * *v.a[0].add(l.middle * len + n);
    }
    for q in 0..=top {
        let l = &g.levels[q];
        if q > 0 {
            let f = &g.levels[q - 1];
            interpolate(f, v.a[q - 1], v.w[q - 1], v.rounding[q - 1]);
            galerkin(f, l, v.a[q - 1], v.w[q - 1], v.a[q], v.rounding[q - 1], v.rounding[q]);
        }
        for n in 0..l.len {
            let d = *v.a[q].add(l.middle * l.len + n);
            *v.inv[q].add(n) = if *l.free.add(n) == 1 && d != 0.0 { 1.0 / d } else { 0.0 }; // 0 as in the dense LU
        }
    }
    // Dense LU factors of the coarsest matrix. As in core.js: a pivot that is only the rounding of the matrix takes
    // its node out, and the value there stays 0.
    let l = &g.levels[top];
    let n = l.nodes;
    let m = v.direct;
    write_bytes(m, 0, n * n);
    let pos = l.r;
    let mut q = 0;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            for i in 0..l.count[0] {
                let o = l.at(i, j, k);
                if *l.free.add(o) == 1 {
                    *pos.add(o) = q as f64;
                    q += 1;
                }
            }
        }
    }
    q = 0;
    for k in 0..l.count[2] {
        for j in 0..l.count[1] {
            for i in 0..l.count[0] {
                let o = l.at(i, j, k);
                if *l.free.add(o) == 0 {
                    continue;
                }
                for s in 0..l.width {
                    let c = (o as isize + l.off[s]) as usize;
                    if *l.free.add(c) == 1 {
                        *m.add(q * n + *pos.add(c) as usize) = *v.a[top].add(s * l.len + o);
                    }
                }
                q += 1;
            }
        }
    }
    let own = l.r; // the diagonal of the matrix
    for k in 0..n {
        *own.add(k) = *m.add(k * n + k);
    }
    for k in 0..n {
        let pivot = *m.add(k * n + k);
        if !(pivot > n as f64 * f64::EPSILON * *own.add(k)) {
            *m.add(k * n + k) = f64::INFINITY;
        }
        for i in k + 1..n {
            let f = *m.add(i * n + k) / *m.add(k * n + k);
            *m.add(i * n + k) = f;
            if f != 0.0 {
                for j in k + 1..n {
                    *m.add(i * n + j) -= f * *m.add(k * n + j);
                }
            }
        }
    }
}
unsafe fn interpolate(f: &Level, a: P, w: P, rounding: P) {
    let len = f.len;
    write_bytes(w, 0, 8 * len);
    for bits in 0..=3u32 {
        for k in 0..f.count[2] {
            for j in 0..f.count[1] {
                let tjk = (*f.rem[1].add(j) as usize) << 1 | (*f.rem[2].add(k) as usize) << 2;
                if tjk.count_ones() > bits || tjk.count_ones() + 1 < bits {
                    continue;
                }
                for i in 0..f.count[0] {
                    let t = tjk | *f.rem[0].add(i) as usize;
                    let n = f.at(i, j, k);
                    if t.count_ones() != bits || *f.free.add(n) == 0 {
                        continue;
                    }
                    if t == 0 {
                        *w.add(n) = 1.0;
                        continue;
                    }
                    let (mut own, mut nb, mut least, mut worst) = (0.0, 0.0, f64::INFINITY, (0, 0, 0));
                    let mut acc = [0f64; 8];
                    for s in 0..f.width {
                        let v = *a.add(s * len + n);
                        if v == 0.0 {
                            continue;
                        }
                        let st = f.step[s];
                        let (px, py, pz) = (
                            if t & 1 != 0 { st[0] } else { 0 },
                            if t & 2 != 0 { st[1] } else { 0 },
                            if t & 4 != 0 { st[2] } else { 0 },
                        );
                        if px == 0 && py == 0 && pz == 0 {
                            own += v;
                            continue;
                        }
                        nb -= v;
                        let m = (n as isize + px as isize + py as isize * f.sy as isize + pz as isize * f.sz as isize)
                            as usize;
                        let set = (px > 0) as usize | ((py > 0) as usize) << 1 | ((pz > 0) as usize) << 2;
                        let tm = t & !((px != 0) as usize | ((py != 0) as usize) << 1 | ((pz != 0) as usize) << 2);
                        let mut e = tm;
                        loop {
                            acc[e | set] -= v * *w.add(e * len + m);
                            if e == 0 {
                                break;
                            }
                            e = (e - 1) & tm;
                        }
                        let diagonal = *a.add(f.middle * len + m);
                        if diagonal < least {
                            (least, worst) = (diagonal, (m, set, tm));
                        }
                    }
                    let mut sum = if own > nb { own } else { nb };
                    // As in core.js: couplings that are nothing but rounding. The neighbour that conducts worst gives its value.
                    if sum <= f.width as f64 * *rounding.add(n) && least < f64::INFINITY {
                        let (m, set, tm) = worst;
                        acc = [0f64; 8];
                        let mut e = tm;
                        loop {
                            acc[e | set] = *w.add(e * len + m);
                            if e == 0 {
                                break;
                            }
                            e = (e - 1) & tm;
                        }
                        sum = 1.0;
                    }
                    let mut e = t;
                    loop {
                        *w.add(e * len + n) = if sum > 0.0 { acc[e] / sum } else { 0.0 };
                        if e == 0 {
                            break;
                        }
                        e = (e - 1) & t;
                    }
                }
            }
        }
    }
}
unsafe fn galerkin(f: &Level, c: &Level, a: P, w: P, ca: P, rounding: P, coarse_rounding: P) {
    let len = f.len;
    write_bytes(ca, 0, c.width * c.len);
    write_bytes(coarse_rounding, 0, c.len);
    for k in 0..f.count[2] {
        for j in 0..f.count[1] {
            for i in 0..f.count[0] {
                let n = f.at(i, j, k);
                if *f.free.add(n) == 0 {
                    continue;
                }
                let (ci, cj, ck) = (*f.map[0].add(i), *f.map[1].add(j), *f.map[2].add(k));
                let t = *f.rem[0].add(i) as usize | (*f.rem[1].add(j) as usize) << 1 | (*f.rem[2].add(k) as usize) << 2;
                let mut sum = [0f64; 27];
                for s in 0..f.width {
                    let v = *a.add(s * len + n);
                    if v == 0.0 {
                        continue;
                    }
                    let st = f.step[s];
                    let (mi, mj, mk) = (
                        (i as isize + st[0] as isize) as usize,
                        (j as isize + st[1] as isize) as usize,
                        (k as isize + st[2] as isize) as usize,
                    );
                    let m = (n as isize + f.off[s]) as usize;
                    let at = (*f.map[0].add(mi) - ci
                        + 1
                        + 3 * (*f.map[1].add(mj) - cj + 1)
                        + 9 * (*f.map[2].add(mk) - ck + 1)) as usize;
                    let tm = *f.rem[0].add(mi) as usize
                        | (*f.rem[1].add(mj) as usize) << 1
                        | (*f.rem[2].add(mk) as usize) << 2;
                    let mut e = tm;
                    loop {
                        let q = at + (e & 1) + 3 * (e >> 1 & 1) + 9 * (e >> 2);
                        let u = *w.add(e * len + m);
                        if u != 0.0 {
                            sum[q] += v * u;
                        }
                        if e == 0 {
                            break;
                        }
                        e = (e - 1) & tm;
                    }
                }
                let mut e = t;
                loop {
                    let wi = *w.add(e * len + n);
                    if wi != 0.0 {
                        let (bx, by, bz) = (e & 1, e >> 1 & 1, e >> 2);
                        let row = c.at(ci as usize + bx, cj as usize + by, ck as usize + bz);
                        let shift = bx + 3 * by + 9 * bz;
                        *coarse_rounding.add(row) += wi.abs() * *rounding.add(n);
                        for q in shift..27 {
                            if sum[q] != 0.0 {
                                let s = c.slot[q - shift];
                                if s >= 0 {
                                    *ca.add(s as usize * c.len + row) += wi * sum[q];
                                }
                            }
                        }
                    }
                    if e == 0 {
                        break;
                    }
                    e = (e - 1) & t;
                }
            }
        }
    }
}
// A stored hierarchy whose conductances and anchors all changed by nearly the same factor, or a new one.
unsafe fn hierarchy(g: &mut Grid, drift: f64) -> usize {
    for v in 0..2 {
        if !g.values[v].used {
            continue;
        }
        let o = &g.values[v];
        let (mut lo, mut hi) = (f64::INFINITY, 0f64);
        let mut ok = true;
        'scan: for (now, then) in [(g.gx, o.gx), (g.gy, o.gy), (g.gz, o.gz), (g.anchor, o.anchor)] {
            for n in g.first..g.last {
                let (a, b) = (*now.add(n), *then.add(n));
                if a == 0.0 && b == 0.0 {
                    continue;
                }
                let q = a / b;
                if q < lo {
                    lo = q;
                }
                if q > hi {
                    hi = q;
                }
                if !(hi <= drift * lo) {
                    ok = false;
                    break 'scan;
                }
            }
        }
        if ok {
            return v;
        }
    }
    let v = if !g.values[0].used {
        0
    } else if !g.values[1].used {
        1
    } else {
        let o = g.oldest;
        g.oldest = 1 - o;
        o
    };
    build(g, v);
    v
}
// The complete solve. Returns 1 if it converged, 2 if it ran out of iterations and 0 if it broke down. JavaScript then repeats
// it and words the error, if there is one; a correction of currents also uses the result of 2.
#[no_mangle]
pub unsafe extern "C" fn solve(
    g: *mut Grid,
    rtol: f64,
    smallest: f64,
    limit: u32,
    jacobi: u32,
    maximum: u32,
    easy: u32,
    reduction: f64,
    settled: f64,
    drift: f64,
    spread: f64,
    doubtful_maximum: u32,
) -> i32 {
    let g = &mut *g;
    let mut bdb = 0.0;
    for n in g.first..g.last {
        bdb += *g.b.add(n) * *g.b.add(n) * *g.dinv.add(n);
    }
    if bdb == 0.0 {
        for n in g.first..g.last {
            if *g.levels[0].free.add(n) == 1 {
                *g.x.add(n) = 0.0;
            }
        }
        return 1;
    }
    let size = sqrt(bdb);
    let target = rtol * if size > smallest { size } else { smallest };
    let mut norm = sqrt(true_residual(g));
    if !(norm < f64::INFINITY && target < f64::INFINITY) {
        return 0;
    }
    // As in TE.graphSolve: an error in a conductor enclosed by far poorer ones hardly shows in the weighted residual.
    // Links between two fixed nodes are not part of the system.
    let (mut least, mut most, mut anchors) = (f64::INFINITY, 0f64, 0f64);
    let l = &g.levels[0];
    for n in g.first..g.last {
        let own = *l.free.add(n) == 1;
        if own {
            let (d, anchor) = (*g.d.add(n), *g.anchor.add(n));
            if d > most && d > spread * anchor {
                most = d;
            }
            anchors += anchor;
        }
        for (v, m) in [(*g.gx.add(n), n + 1), (*g.gy.add(n), n + l.sy), (*g.gz.add(n), n + l.sz)] {
            if v > 0.0 && v < least && (own || *l.free.add(m) == 1) {
                least = v;
            }
        }
    }
    let doubtful = most > spread * if anchors < least { anchors } else { least };
    let mut it = 0u32;
    if !g.hard && !doubtful {
        let stop = limit.min(jacobi);
        let mut beta = 0.0;
        let mut rz = norm * norm;
        while norm > target && it < stop {
            it += 1;
            let den = direction_product(g, beta);
            if !(den > 0.0 && den < f64::INFINITY) {
                return 0;
            }
            let next = advance(g, rz / den);
            beta = next / rz;
            rz = next;
            norm = sqrt(if rz > 0.0 { rz } else { 0.0 });
        }
    }
    if (norm > target || doubtful) && it < limit {
        let before = it;
        let stop = limit.min(it + if doubtful { doubtful_maximum } else { maximum });
        let v = hierarchy(g, drift);
        let (ended, n) = multigrid_cg(g, v, &mut it, stop, target, rtol, reduction, if settled > rtol { settled } else { rtol });
        norm = n;
        g.hard = it - before > easy;
        if ended != 1 {
            return ended;
        }
    }
    if norm <= target {
        1
    } else {
        2
    }
}
unsafe fn multigrid_cg(
    g: &Grid,
    v: usize,
    it: &mut u32,
    stop: u32,
    target: f64,
    rtol: f64,
    reduction: f64,
    settled: f64,
) -> (i32, f64) {
    let v = &g.values[v];
    let mut last = f64::INFINITY;
    let pos = |v: f64| if v > 0.0 { sqrt(v) } else { 0.0 };
    let energy = || {
        let e = rtol * pos(dot(g, g.x, g.b));
        if e > target {
            e
        } else {
            target
        }
    };
    // z is about the error of each value. As in TE.graphSolve: neither norm sees an error inside poor material.
    let steady = || largest(g, g.z) <= settled * largest(g, g.x);
    loop {
        let mut norm = sqrt(true_residual(g));
        if !(norm < f64::INFINITY) {
            return (0, norm);
        }
        cycle(g, v);
        let mut rz = dot(g, g.r, g.z);
        if norm <= target && pos(rz) <= energy() && steady() {
            return (1, norm);
        }
        if !(norm <= last * reduction) {
            if norm > target {
                norm = target;
            }
            return (1, norm);
        }
        last = norm;
        copy_nonoverlapping(g.z.add(g.first), g.p.add(g.first), g.last - g.first);
        loop {
            if *it >= stop {
                return (2, norm);
            }
            *it += 1;
            let den = product_differences(g);
            if !(den > 0.0 && den < f64::INFINITY) {
                return (0, norm);
            }
            let w = sqrt(advance(g, rz / den));
            cycle(g, v);
            let next = dot(g, g.r, g.z);
            let beta = next / rz;
            rz = next;
            if w <= target && pos(rz) <= energy() && steady() {
                break;
            }
            let vb = f64x2_splat(beta);
            let mut n = g.first;
            while n + 2 <= g.last {
                st(g.p.add(n), add(ld(g.z.add(n)), mul(vb, ld(g.p.add(n)))));
                n += 2;
            }
            if n < g.last {
                *g.p.add(n) = *g.z.add(n) + beta * *g.p.add(n);
            }
        }
    }
}
// v − v is 0 for a finite value and NaN otherwise.
unsafe fn all_finite(a: P, n: usize) -> bool {
    let mut s = f64x2_splat(0.0);
    let mut i = 0;
    while i + 2 <= n {
        let v = ld(a.add(i));
        s = add(s, sub(v, v));
        i += 2;
    }
    let mut t = hsum(s);
    if i < n {
        t += *a.add(i) - *a.add(i);
    }
    t == 0.0
}
// ---- banded LU with partial pivoting, stored as in bandedSystem ----
// Returns 1, 0 for a singular matrix, or −1 for one with a nonfinite entry.
#[no_mangle]
pub unsafe extern "C" fn band_factor(a: P, n: usize, kl: usize, width: usize, piv: *mut i32, upper: *mut i32) -> i32 {
    if !all_finite(a, n * width) {
        return -1;
    }
    for k in 0..n {
        let last = (k + kl).min(n - 1);
        let row = |r: usize| a.offset((r * width) as isize - r as isize + kl as isize);
        let kb = row(k);
        let mut p = k;
        let mut best = f64_abs(*kb.add(k));
        for r in k + 1..=last {
            let v = f64_abs(*row(r).add(k));
            if v > best {
                best = v;
                p = r;
            }
        }
        if !(best > 0.0 && best < f64::INFINITY) {
            return 0;
        }
        *piv.add(k) = p as i32;
        if p != k {
            let end = (*upper.add(k)).max(*upper.add(p)) as usize;
            let pb = row(p);
            for c in k..=end {
                let t = *kb.add(c);
                *kb.add(c) = *pb.add(c);
                *pb.add(c) = t;
            }
            let u = *upper.add(k);
            *upper.add(k) = *upper.add(p);
            *upper.add(p) = u;
        }
        let uk = *upper.add(k) as usize;
        let pivot = *kb.add(k);
        for r in k + 1..=last {
            let rb = row(r);
            let f = *rb.add(k) / pivot;
            *rb.add(k) = f;
            if f != 0.0 {
                if uk as i32 > *upper.add(r) {
                    *upper.add(r) = uk as i32;
                }
                let vf = f64x2_splat(f);
                let mut c = k + 1;
                while c + 4 <= uk + 1 {
                    st(rb.add(c), sub(ld(rb.add(c)), mul(vf, ld(kb.add(c)))));
                    st(rb.add(c + 2), sub(ld(rb.add(c + 2)), mul(vf, ld(kb.add(c + 2)))));
                    c += 4;
                }
                while c <= uk {
                    *rb.add(c) -= f * *kb.add(c);
                    c += 1;
                }
            }
        }
    }
    1
}
#[inline(always)]
fn f64_abs(v: f64) -> f64 {
    if v < 0.0 {
        -v
    } else {
        v
    }
}
#[no_mangle]
pub unsafe extern "C" fn band_solve(a: P, n: usize, kl: usize, width: usize, piv: *const i32, upper: *const i32, b: P) {
    let row = |r: usize| a.offset((r * width) as isize - r as isize + kl as isize);
    for k in 0..n {
        let p = *piv.add(k) as usize;
        if p != k {
            let t = *b.add(k);
            *b.add(k) = *b.add(p);
            *b.add(p) = t;
        }
        let bk = *b.add(k);
        if bk != 0.0 {
            for r in k + 1..=(k + kl).min(n - 1) {
                *b.add(r) -= *row(r).add(k) * bk;
            }
        }
    }
    for k in (0..n).rev() {
        let kb = row(k);
        let uk = *upper.add(k) as usize;
        let mut s = f64x2_splat(0.0);
        let mut c = k + 1;
        while c + 2 <= uk + 1 {
            s = add(s, mul(ld(kb.add(c)), ld(b.add(c))));
            c += 2;
        }
        let mut v = *b.add(k) - hsum(s);
        while c <= uk {
            v -= *kb.add(c) * *b.add(c);
            c += 1;
        }
        *b.add(k) = v / *kb.add(k);
    }
}
